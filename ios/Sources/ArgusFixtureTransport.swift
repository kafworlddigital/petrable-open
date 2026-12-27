#if DEBUG
import Foundation

/// Native UI acceptance exercises the real client using this in-process
/// synthetic HTTP fixture. It never proves live cloud inference or installation.
final class ArgusFixtureTransport: URLProtocol {
    private static let jobID = "11111111-1111-4111-8111-111111111111"
    override class func canInit(with request: URLRequest) -> Bool { request.url?.host == "localhost" }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    static func client() throws -> ArgusLiveClient {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [ArgusFixtureTransport.self]
        return try ArgusLiveClient(base: URL(string: "http://localhost:8792")!, session: URLSession(configuration: configuration))
    }
    override func startLoading() {
        var status = 200
        let body: [String: Any]
        switch request.url?.path {
        case "/api/v1/status": body = ["protocol": 1, "ownerJobsAvailable": true]
        case "/api/v1/session": body = ["csrf": String(repeating: "s", count: 43)]
        case "/api/v1/jobs":
            // Test the exact POST boundary and grounded request, not a view
            // that swaps directly to a fabricated success label.
            let data: Data
            if let direct = request.httpBody { data = direct }
            else if let stream = request.httpBodyStream {
                stream.open(); defer { stream.close() }
                var collected = Data(), buffer = [UInt8](repeating: 0, count: 1024)
                while stream.hasBytesAvailable {
                    let count = stream.read(&buffer, maxLength: buffer.count)
                    if count <= 0 { break }
                    collected.append(buffer, count: count)
                    if collected.count > 20000 { break }
                }
                data = collected
            } else { data = Data() }
            let value = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
            let payload = value?["payload"] as? [String: Any]
            if request.httpMethod != "POST" || value?["kind"] as? String != "ask" ||
                payload?["target"] as? String != "petrable" ||
                payload?["providerId"] as? String != ArgusFreeAdviser.longcat.rawValue ||
                !(payload?["request"] as? String ?? "").contains("Petrable-only help") ||
                request.value(forHTTPHeaderField: "X-KAF-CSRF") != String(repeating: "s", count: 43) ||
                UUID(uuidString: request.value(forHTTPHeaderField: "Idempotency-Key") ?? "") == nil {
                status = 400; body = ["error": "Synthetic request contract failed"]
            } else {
                let checked = ISO8601DateFormatter().string(from: Date())
                body = ["id": Self.jobID, "kind": "ask", "target": "petrable", "status": "succeeded", "result": [
                    "answer": "Synthetic acceptance: open the wand menu and choose Reverse Engineer. Your original builder state is retained.",
                    "model": ArgusFreeAdviser.longcat.model, "providerId": ArgusFreeAdviser.longcat.rawValue,
                    "target": "petrable", "applied": false,
                    "runtimeReceipt": ["provider": ArgusFreeAdviser.longcat.rawValue, "model": ArgusFreeAdviser.longcat.model,
                        "responseModel": "longcat-2.5-preview-free", "checked": checked, "done": true, "doneReason": "stop",
                        "toolsUsed": 0, "paidAPIUsed": false, "fallbackUsed": false, "modelDownloadRequested": false,
                        "modelCostGuard": ["checked": checked, "inputOutputCacheZero": true, "endpointMatched": true, "organisationMatched": true]]]]
            }
        default: status = 404; body = ["error": "Unexpected synthetic route"]
        }
        let response = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "application/json"])!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: (try? JSONSerialization.data(withJSONObject: body)) ?? Data())
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}
#endif
