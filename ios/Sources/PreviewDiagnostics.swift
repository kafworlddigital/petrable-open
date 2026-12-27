import Combine
import CoreFoundation
import Foundation

/// Metadata captured only while an InspectablePreview is on screen. Never persisted or sent.
struct PreviewEvent: Identifiable {
    enum Kind: String {
        case console
        case javascriptError = "javascript-error"
        case network
    }

    let id = UUID()
    let timestamp = Date()
    let kind: Kind
    let level: String?
    let transport: String?
    let method: String?
    let status: Int?
    let durationMs: Int?
    let host: String?

    var summary: String {
        switch kind {
        case .console: return "Console · \(level ?? "log")"
        case .javascriptError: return "JavaScript error occurred"
        case .network: return "\(method ?? "GET") · \(status.map(String.init) ?? "0")"
        }
    }

    var detail: String {
        switch kind {
        case .console: return "Message contents are not collected."
        case .javascriptError: return "Error text and stack traces are not collected."
        case .network:
            let destination = host.flatMap { $0.isEmpty ? nil : $0 } ?? "No HTTP hostname"
            return "\(destination) · \(durationMs ?? 0) ms · \(transport ?? "fetch")"
        }
    }
}

@MainActor
final class PreviewDiagnostics: ObservableObject {
    enum CaptureState: String {
        case inactive, loading, capturing, suppressed, unavailable
    }

    static let maximumEvents = 200
    @Published private(set) var events: [PreviewEvent] = []
    @Published private(set) var captureState: CaptureState = .inactive
    @Published private(set) var rejectedEventCount = 0
    private var activeSession: UUID?

    var isCapturing: Bool { captureState == .capturing }

    var statusText: String {
        switch captureState {
        case .inactive: return "Preview capture is off"
        case .loading: return "Opening an isolated preview"
        case .capturing: return "Capturing this web page only · up to 200 events"
        case .suppressed: return "Capture paused outside the original preview origin"
        case .unavailable: return "Capture unavailable for this page"
        }
    }

    /// Clear the in-memory list. Increment the preview's reloadToken as well to
    /// reset its JavaScript budget and create a fresh, private WebKit session.
    func reset() {
        events.removeAll(keepingCapacity: true)
        rejectedEventCount = 0
    }

    func beginSession(_ id: UUID) {
        activeSession = id
        reset()
        captureState = .loading
    }

    func endSession(_ id: UUID) {
        guard activeSession == id else { return }
        activeSession = nil
        captureState = .inactive
    }

    func setState(_ state: CaptureState, session: UUID) {
        guard activeSession == session else { return }
        if captureState != state { captureState = state }
    }

    /// Only the coordinator calls this after checking the main frame and origin.
    /// Exact key sets reject extra text, URLs, request bodies and nested objects.
    @discardableResult
    func receive(_ body: Any, session: UUID) -> Bool {
        guard activeSession == session,
              captureState != .suppressed,
              let value = body as? [String: Any],
              value.count <= 9,
              integer(value["v"], in: 1...1) != nil,
              let incomingSession = value["session"] as? String,
              incomingSession.utf8.count == 36,
              incomingSession == session.uuidString,
              let kind = value["kind"] as? String,
              kind.utf8.count <= 16 else {
            reject()
            return false
        }
        let common: Set<String> = ["v", "session", "kind"]
        if kind == "ready", Set(value.keys) == common {
            if captureState != .capturing { captureState = .capturing }
            return true
        }
        guard events.count < Self.maximumEvents else { return false }
        let event: PreviewEvent
        switch kind {
        case "console":
            guard Set(value.keys) == common.union(["level"]),
                  let level = value["level"] as? String,
                  ["log", "debug", "info", "warn", "error"].contains(level) else {
                reject(); return false
            }
            event = PreviewEvent(kind: .console, level: level, transport: nil,
                                 method: nil, status: nil, durationMs: nil, host: nil)
        case "javascript-error":
            guard Set(value.keys) == common else { reject(); return false }
            event = PreviewEvent(kind: .javascriptError, level: nil, transport: nil,
                                 method: nil, status: nil, durationMs: nil, host: nil)
        case "network":
            guard Set(value.keys) == common.union(["transport", "method", "status", "durationMs", "host"]),
                  let transport = value["transport"] as? String,
                  ["fetch", "xhr"].contains(transport),
                  let method = value["method"] as? String,
                  ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "CONNECT", "TRACE", "OTHER"].contains(method),
                  let status = integer(value["status"], in: 0...599),
                  let duration = integer(value["durationMs"], in: 0...600_000),
                  let host = value["host"] as? String,
                  validHost(host) else {
                reject(); return false
            }
            event = PreviewEvent(kind: .network, level: nil, transport: transport,
                                 method: method, status: status, durationMs: duration, host: host)
        default:
            reject(); return false
        }
        events.append(event)
        return true
    }

    private func integer(_ value: Any?, in bounds: ClosedRange<Int>) -> Int? {
        guard let number = value as? NSNumber,
              CFGetTypeID(number) != CFBooleanGetTypeID() else { return nil }
        let raw = number.doubleValue
        guard raw.isFinite, raw.rounded(.towardZero) == raw,
              raw >= Double(bounds.lowerBound), raw <= Double(bounds.upperBound) else { return nil }
        return Int(raw)
    }

    private func validHost(_ host: String) -> Bool {
        guard host.utf8.count <= 253 else { return false }
        if host.isEmpty { return true }
        return host.range(of: "^[a-z0-9.\\-:\\[\\]]+$", options: .regularExpression) != nil
    }

    private func reject() {
        // Bound even malformed-message accounting; no rejected payload is retained.
        if rejectedEventCount < Self.maximumEvents { rejectedEventCount += 1 }
    }
}
