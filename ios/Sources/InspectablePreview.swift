import SwiftUI
import WebKit

enum PreviewContent: Hashable {
    case url(URL)
    case html(String)
}

/// Construct this view only after the user opts in. It instruments the main web
/// page, never native apps or a simulator hosted inside a cross-origin iframe.
@MainActor
struct InspectablePreview: View {
    let content: PreviewContent
    @ObservedObject var diagnostics: PreviewDiagnostics
    let reloadToken: Int

    var body: some View {
        IsolatedInspectableWebView(content: content, diagnostics: diagnostics)
            .id(SessionKey(content: content, reloadToken: reloadToken))
    }

    private struct SessionKey: Hashable {
        let content: PreviewContent
        let reloadToken: Int
    }
}

@MainActor
private struct IsolatedInspectableWebView {
    let content: PreviewContent
    let diagnostics: PreviewDiagnostics

    func makeCoordinator() -> Coordinator { Coordinator(content: content, diagnostics: diagnostics) }

    private func makeWebView(coordinator: Coordinator) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.mediaTypesRequiringUserActionForPlayback = .all
        #if !os(macOS)
        config.allowsInlineMediaPlayback = false
        #endif
        coordinator.install(on: config.userContentController)
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = coordinator
        webView.allowsBackForwardNavigationGestures = false
        #if !os(macOS)
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        #endif
        coordinator.start(webView)
        return webView
    }

    @MainActor
    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        private static let handlerName = "petrablePreviewMetadata"
        private let content: PreviewContent
        private let diagnostics: PreviewDiagnostics
        private let session = UUID()
        private var withinPreview = true
        private var bridgeReady = false
        private var scriptAvailable = false
        private var stopped = false
        private weak var webView: WKWebView?

        init(content: PreviewContent, diagnostics: PreviewDiagnostics) {
            self.content = content
            self.diagnostics = diagnostics
        }

        func install(on controller: WKUserContentController) {
            guard let resource = Bundle.main.url(forResource: "preview-inspector", withExtension: "js")
                    ?? Bundle.main.url(forResource: "preview-inspector", withExtension: "js", subdirectory: "Resources"),
                  let script = try? String(contentsOf: resource, encoding: .utf8) else { return }
            var config: [String: Any] = ["session": session.uuidString, "handler": Self.handlerName]
            switch content {
            case .url(let url):
                guard let origin = Self.origin(url) else { return }
                config["origin"] = origin
                config["localHTML"] = false
            case .html:
                config["origin"] = "null"
                config["localHTML"] = true
            }
            guard let data = try? JSONSerialization.data(withJSONObject: config),
                  let json = String(data: data, encoding: .utf8) else { return }
            let source = "(function(){const __PETRABLE_PREVIEW_INSPECTOR_CONFIG__ = \(json);\n\(script)\n})();"
            controller.add(self, name: Self.handlerName)
            controller.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            scriptAvailable = true
        }

        func start(_ webView: WKWebView) {
            self.webView = webView
            // Avoid publishing observable state during a SwiftUI representable update.
            DispatchQueue.main.async { [weak self, weak webView] in
                guard let self, let webView, !self.stopped else { return }
                self.diagnostics.beginSession(self.session)
                switch self.content {
                case .url(let url):
                    guard Self.origin(url) != nil else {
                        self.diagnostics.setState(.unavailable, session: self.session)
                        return
                    }
                    webView.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData))
                case .html(let html):
                    // Seeded local demos stay offline. The policy precedes all caller HTML.
                    let policy = "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; frame-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'\">"
                    webView.loadHTMLString(policy + html, baseURL: nil)
                }
            }
        }

        func stop(_ webView: WKWebView) {
            stopped = true
            webView.stopLoading()
            webView.navigationDelegate = nil
            webView.configuration.userContentController.removeScriptMessageHandler(forName: Self.handlerName)
            webView.configuration.userContentController.removeAllUserScripts()
            let diagnostics = diagnostics
            let session = session
            DispatchQueue.main.async { diagnostics.endSession(session) }
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard !stopped, withinPreview, message.name == Self.handlerName,
                  message.frameInfo.isMainFrame, allowsFrame(message.frameInfo) else { return }
            if diagnostics.receive(message.body, session: session),
               let body = message.body as? [String: Any], body["kind"] as? String == "ready" {
                bridgeReady = true
            }
        }

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let target = navigationAction.targetFrame else {
                decisionHandler(.cancel) // Never open a new window or external app.
                return
            }
            guard target.isMainFrame else { decisionHandler(.allow); return }
            let destination = navigationAction.request.url
            if let destination, let current = webView.url, destination != current,
               Self.withoutFragment(destination) == Self.withoutFragment(current) {
                decisionHandler(.allow) // An anchor change keeps the current document's hooks.
                return
            }
            switch content {
            case .html:
                guard destination?.absoluteString == "about:blank" else { decisionHandler(.cancel); return }
                withinPreview = true
            case .url(let original):
                guard let destination, Self.origin(destination) != nil else {
                    decisionHandler(.cancel)
                    return
                }
                withinPreview = Self.origin(destination) == Self.origin(original)
            }
            bridgeReady = false
            diagnostics.setState(withinPreview ? .loading : .suppressed, session: session)
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse,
                     decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
            if navigationResponse.isForMainFrame, case .url(let original) = content {
                // Redirects can change origin without a fresh navigation-action callback.
                withinPreview = navigationResponse.response.url.flatMap(Self.origin) == Self.origin(original)
                if !withinPreview { diagnostics.setState(.suppressed, session: session) }
            }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            guard withinPreview else { return }
            diagnostics.setState(scriptAvailable && bridgeReady ? .capturing : .unavailable, session: session)
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            if withinPreview { diagnostics.setState(.unavailable, session: session) }
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            if withinPreview { diagnostics.setState(.unavailable, session: session) }
        }

        private func allowsFrame(_ frame: WKFrameInfo) -> Bool {
            switch content {
            case .url(let original):
                guard let frameURL = frame.request.url else { return false }
                return Self.origin(frameURL) == Self.origin(original)
            case .html:
                return frame.securityOrigin.host.isEmpty &&
                    ["", "about"].contains(frame.securityOrigin.protocol)
            }
        }

        private static func origin(_ url: URL) -> String? {
            guard let scheme = url.scheme?.lowercased(), ["http", "https"].contains(scheme),
                  let host = url.host?.lowercased(), !host.isEmpty else { return nil }
            let hostname = host.contains(":") && !host.hasPrefix("[") ? "[\(host)]" : host
            let defaultPort = scheme == "https" ? 443 : 80
            let port = url.port.flatMap { $0 == defaultPort ? nil : ":\($0)" } ?? ""
            return "\(scheme)://\(hostname)\(port)"
        }

        private static func withoutFragment(_ url: URL) -> URL? {
            guard var components = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return nil }
            components.fragment = nil
            return components.url
        }
    }
}

#if os(macOS)
extension IsolatedInspectableWebView: NSViewRepresentable {
    func makeNSView(context: Context) -> WKWebView { makeWebView(coordinator: context.coordinator) }
    func updateNSView(_ nsView: WKWebView, context: Context) {}
    static func dismantleNSView(_ nsView: WKWebView, coordinator: Coordinator) { coordinator.stop(nsView) }
}
#else
extension IsolatedInspectableWebView: UIViewRepresentable {
    func makeUIView(context: Context) -> WKWebView { makeWebView(coordinator: context.coordinator) }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
    static func dismantleUIView(_ uiView: WKWebView, coordinator: Coordinator) { coordinator.stop(uiView) }
}
#endif
