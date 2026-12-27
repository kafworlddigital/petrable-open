import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// The existing private protocol, scoped to Petrable. No API keys, records,
/// arbitrary prompts, global model changes, builds or execution travel here.
enum ArgusFreeAdviser: String, Codable, CaseIterable, Identifiable {
    case longcat = "opencode-go-longcat", beam = "opencode-go-beam"
    var id: String { rawValue }
    var title: String { self == .longcat ? "LongCat · free" : "Beam · free" }
    var model: String { self == .longcat ? "opencode-go/longcat-2.5-preview-free" : "opencode-go/beam-free" }
}

enum ArgusHelpQuestion: String, Codable, CaseIterable, Identifiable {
    case feature, demo, protection
    var id: String { rawValue }
    var title: String {
        switch self {
        case .feature: return "How do I use this?"
        case .demo: return "Plan a testing demo"
        case .protection: return "Explain safe changes"
        }
    }
    func request(knowledge: ArgusKnowledge, feature: ArgusFeature?) -> String {
        let goal: String
        switch self {
        case .feature: goal = "Explain the supplied Petrable feature, steps, prerequisites and effects."
        case .demo: goal = "Suggest a short testing demo using Petrable's existing tools and synthetic fixtures. Distinguish references from connected engines."
        case .protection: goal = "Explain what an update must preserve, and the difference between guidance, cloud checks and installation."
        }
        let selected = feature ?? knowledge.features.first { $0.id == "skill.reverse-engineer" } ?? knowledge.features[0]
        // Only bundled, source-mapped technical descriptions; never user drafts,
        // generated code, connections, brand records, account or CRM content.
        let steps: String = selected.steps.prefix(6).map { step -> String in String(step.prefix(180)) }.joined(separator: " ")
        let lines: [String] = [
            "Petrable-only help. \(goal) Give concise British English guidance. No actions or changes are requested.",
            "Knowledge \(knowledge.knowledgeVersion); source mapping, not complete runtime verification.",
            String(knowledge.purpose.prefix(450)),
            "Feature: \(selected.title). Screen: \(selected.screen).",
            String(selected.summary.prefix(600)),
            "Steps: " + steps,
            "Effect: " + String(selected.effect.prefix(350)),
            "Access: " + String(selected.permission.prefix(350)),
            "Preserve the existing model picker, all 25 skills, Build, Demo Toolkit, Inspector, theme, prompts and records.",
            "Testing catalogue: \(knowledge.tools.count) references, \(knowledge.testingCategories.count) categories; opening a reference is not executing a test.",
            "KAF Store is the separate private app catalogue and Argus host. Relo CRM owns its own contacts and workflows. No records from either are supplied."
        ]
        let context: String = lines.joined(separator: "\n")
        return String(context.prefix(4000))
    }
}

struct ArgusHelpRequest: Codable, Equatable {
    let target: String
    let request: String
    let providerId: String
    let conversationId: String
    init(knowledge: ArgusKnowledge, feature: ArgusFeature?, question: ArgusHelpQuestion, adviser: ArgusFreeAdviser) {
        target = "petrable"
        request = question.request(knowledge: knowledge, feature: feature)
        providerId = adviser.rawValue
        conversationId = UUID().uuidString.lowercased()
    }
}

struct ArgusPendingHelp: Codable {
    let requestKey: String
    let payload: ArgusHelpRequest
    var jobID: String?
    init(payload: ArgusHelpRequest) {
        requestKey = UUID().uuidString.lowercased()
        self.payload = payload
    }
}

struct ArgusHelpAnswer: Codable {
    let answer: String
    let model: String
    let checked: String
    let jobID: String
}

struct ArgusProtocolStatus: Decodable {
    let protocolVersion: Int
    let ownerJobsAvailable: Bool?
    enum CodingKeys: String, CodingKey {
        case protocolVersion = "protocol", ownerJobsAvailable
    }
}

struct ArgusHelpJob: Decodable {
    let id: String
    let kind: String
    let target: String?
    let status: String
    let result: ResultBody?
    struct ResultBody: Decodable {
        let answer: String
        let model: String
        let providerId: String
        let applied: Bool
        let target: String?
        let runtimeReceipt: Receipt
    }
    struct Receipt: Decodable {
        let provider: String
        let model: String
        let responseModel: String
        let checked: String
        let done: Bool
        let doneReason: String
        let toolsUsed: Int
        let paidAPIUsed: Bool
        let fallbackUsed: Bool
        let modelDownloadRequested: Bool
        let modelCostGuard: CostGuard
    }
    struct CostGuard: Decodable {
        let checked: String
        let inputOutputCacheZero: Bool
        let endpointMatched: Bool
        let organisationMatched: Bool
    }
    func verifiedAnswer(for pending: ArgusPendingHelp, now: Date = Date()) throws -> ArgusHelpAnswer {
        guard status == "succeeded", kind == "ask", target == "petrable",
              pending.jobID == id, let result,
              let selected = ArgusFreeAdviser(rawValue: pending.payload.providerId),
              result.target == "petrable", !result.applied,
              result.model == selected.model, result.providerId == selected.rawValue,
              !result.answer.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              result.answer.utf8.count <= 16000
        else { throw ArgusConnectionError.unverified }
        let r = result.runtimeReceipt, cost = r.modelCostGuard
        guard r.provider == selected.rawValue, r.model == selected.model,
              r.responseModel == selected.model.replacingOccurrences(of: "opencode-go/", with: ""),
              r.done, r.doneReason == "stop", r.toolsUsed == 0,
              !r.paidAPIUsed, !r.fallbackUsed, !r.modelDownloadRequested,
              cost.inputOutputCacheZero, cost.endpointMatched, cost.organisationMatched,
              let checked = Self.date(cost.checked), let completed = Self.date(r.checked),
              abs(now.timeIntervalSince(checked)) <= 900,
              abs(now.timeIntervalSince(completed)) <= 900,
              completed.timeIntervalSince(checked) >= -2
        else { throw ArgusConnectionError.unverified }
        return ArgusHelpAnswer(answer: result.answer, model: result.model, checked: r.checked, jobID: id)
    }
    private static func date(_ value: String) -> Date? {
        let formatter = ISO8601DateFormatter()
        if let value = formatter.date(from: value) { return value }
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.date(from: value)
    }
}

enum ArgusConnectionError: LocalizedError {
    case configuration, unavailable, unverified, stopped, pending
    var errorDescription: String? {
        switch self {
        case .configuration: return "The private Argus connection has not been configured for this installation. The app guide still works."
        case .unavailable: return "Argus is unreachable. Keep the Mac and its existing private network online, then reconnect. No model fallback was used."
        case .unverified: return "The answer did not verify the selected free model, current zero prices and no actions. It was withheld."
        case .stopped: return "Argus stopped this request. No paid fallback or source change was made."
        case .pending: return "The request is saved. Resume it to read the same job; do not send it again."
        }
    }
}

final class ArgusPrivateSessionDelegate: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil) // Cookies and technical context never follow redirects.
    }
}

final class ArgusLiveClient {
    let base: URL
    private let session: URLSession
    private var csrf: String?
    static func validatedBase(_ raw: String) throws -> URL {
        guard let parts = URLComponents(string: raw),
              parts.user == nil, parts.password == nil, parts.query == nil, parts.fragment == nil,
              parts.path.isEmpty || parts.path == "/",
              let host = parts.host?.lowercased(),
              (parts.scheme == "https" && host == "argus.example.invalid" && (parts.port == nil || parts.port == 443)) ||
              (parts.scheme == "http" && ["127.0.0.1", "localhost"].contains(host) && parts.port == 8792),
              let url = parts.url
        else { throw ArgusConnectionError.configuration }
        return url
    }
    init(base: URL, session: URLSession? = nil) throws {
        self.base = try Self.validatedBase(base.absoluteString)
        if let session { self.session = session }
        else {
            let configuration = URLSessionConfiguration.ephemeral
            configuration.timeoutIntervalForRequest = 15
            configuration.timeoutIntervalForResource = 20
            configuration.urlCache = nil
            self.session = URLSession(configuration: configuration, delegate: ArgusPrivateSessionDelegate(), delegateQueue: nil)
        }
    }
    private func send<T: Decodable>(_ route: String, method: String = "GET", body: Data? = nil, key: String? = nil) async throws -> T {
        var request = URLRequest(url: base.appendingPathComponent("api/v1/" + route))
        request.httpMethod = method
        request.httpBody = body
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if method == "POST" {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.setValue(csrf, forHTTPHeaderField: "X-KAF-CSRF")
            request.setValue(key, forHTTPHeaderField: "Idempotency-Key")
        }
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse, (200...202).contains(http.statusCode),
              data.count <= 256 * 1024 else { throw ArgusConnectionError.unavailable }
        return try JSONDecoder().decode(T.self, from: data)
    }
    func status() async throws -> ArgusProtocolStatus {
        let result: ArgusProtocolStatus = try await send("status")
        guard result.protocolVersion == 1 else { throw ArgusConnectionError.unverified }
        return result
    }
    func submit(_ pending: ArgusPendingHelp) async throws -> ArgusHelpJob {
        guard pending.payload.target == "petrable",
              ArgusFreeAdviser(rawValue: pending.payload.providerId) != nil,
              !pending.payload.request.isEmpty, pending.payload.request.count <= 4000,
              UUID(uuidString: pending.requestKey) != nil
        else { throw ArgusConnectionError.unverified }
        if let id = pending.jobID { return try await job(id) }
        if csrf == nil {
            struct Session: Decodable { let csrf: String }
            let value: Session = try await send("session")
            guard value.csrf.count >= 32, value.csrf.count <= 128 else { throw ArgusConnectionError.unverified }
            csrf = value.csrf
        }
        struct Envelope: Encodable { let kind = "ask"; let payload: ArgusHelpRequest }
        return try await send("jobs", method: "POST", body: JSONEncoder().encode(Envelope(payload: pending.payload)), key: pending.requestKey)
    }
    func job(_ id: String) async throws -> ArgusHelpJob {
        guard UUID(uuidString: id) != nil else { throw ArgusConnectionError.unverified }
        return try await send("jobs/" + id)
    }
}
