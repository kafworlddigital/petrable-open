import Foundation

var checks = 0
func require(_ value: @autoclosure () -> Bool, _ reason: String) {
    checks += 1
    if !value() { fatalError(reason) }
}
func denied(_ reason: String, _ operation: () throws -> Void) {
    checks += 1
    do { try operation(); fatalError("Accepted: " + reason) } catch {}
}
let manifest = try ArgusKnowledge.decode(Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])))
for raw in ["https://evil.invalid", "https://argus.example.invalid.evil.invalid", "https://argus.example.invalid/store", "https://u:p@argus.example.invalid", "https://argus.example.invalid?key=secret", "http://argus.example.invalid", "http://localhost:8000", "file:///tmp/socket"] {
    denied("off-scope or credential-bearing endpoint") { _ = try ArgusLiveClient.validatedBase(raw) }
}
for raw in ["https://argus.example.invalid", "http://127.0.0.1:8792", "http://localhost:8792/"] {
    _ = try ArgusLiveClient.validatedBase(raw)
    checks += 1
}
for feature in manifest.features {
    for question in ArgusHelpQuestion.allCases {
        let text = question.request(knowledge: manifest, feature: feature)
        require(text.count <= 4000 && text.contains(feature.title), "Every mapped feature must have bounded live grounding")
        require(text.contains("No actions or changes are requested"), "Question must not authorise an action")
    }
}
let original = ArgusPendingHelp(payload: ArgusHelpRequest(knowledge: manifest, feature: manifest.features[0], question: .feature, adviser: .longcat))
var pending = try JSONDecoder().decode(ArgusPendingHelp.self, from: JSONEncoder().encode(original))
require(pending.requestKey == original.requestKey && pending.payload == original.payload, "Resume must retain the exact request, identity and model")
let jobID = UUID().uuidString.lowercased()
pending.jobID = jobID
let timestamp = ISO8601DateFormatter().string(from: Date())
let cost: [String: Any] = ["checked": timestamp, "inputOutputCacheZero": true, "endpointMatched": true, "organisationMatched": true]
let receipt: [String: Any] = ["provider": "opencode-go-longcat", "model": "opencode-go/longcat-2.5-preview-free", "responseModel": "longcat-2.5-preview-free", "checked": timestamp, "done": true, "doneReason": "stop", "toolsUsed": 0, "paidAPIUsed": false, "fallbackUsed": false, "modelDownloadRequested": false, "modelCostGuard": cost]
let result: [String: Any] = ["answer": "Use the existing wand menu.", "model": "opencode-go/longcat-2.5-preview-free", "providerId": "opencode-go-longcat", "applied": false, "target": "petrable", "runtimeReceipt": receipt]
let job: [String: Any] = ["id": jobID, "kind": "ask", "target": "petrable", "status": "succeeded", "result": result]
func decode(_ value: [String: Any]) throws -> ArgusHelpJob {
    try JSONDecoder().decode(ArgusHelpJob.self, from: JSONSerialization.data(withJSONObject: value))
}
let accepted = try decode(job).verifiedAnswer(for: pending)
require(accepted.answer == "Use the existing wand menu.", "Valid exact free receipt must return guidance")
for (key, value) in [("model", "paid/model" as Any), ("providerId", "codex" as Any), ("applied", true as Any), ("target", "relo" as Any), ("answer", "" as Any)] {
    var altered = result; altered[key] = value
    var changed = job; changed["result"] = altered
    denied("invalid result " + key) { _ = try decode(changed).verifiedAnswer(for: pending) }
}
for (key, value) in [("paidAPIUsed", true as Any), ("fallbackUsed", true as Any), ("toolsUsed", 1 as Any), ("responseModel", "other-model" as Any), ("done", false as Any), ("checked", "2000-01-01T00:00:00Z" as Any)] {
    var altered = receipt; altered[key] = value
    var changedResult = result; changedResult["runtimeReceipt"] = altered
    var changed = job; changed["result"] = changedResult
    denied("unverified runtime " + key) { _ = try decode(changed).verifiedAnswer(for: pending) }
}
for key in ["inputOutputCacheZero", "endpointMatched", "organisationMatched", "checked"] {
    var altered = cost
    if key == "checked" { altered[key] = "2000-01-01T00:00:00Z" } else { altered[key] = false }
    var changedReceipt = receipt; changedReceipt["modelCostGuard"] = altered
    var changedResult = result; changedResult["runtimeReceipt"] = changedReceipt
    var changed = job; changed["result"] = changedResult
    denied("invalid price evidence " + key) { _ = try decode(changed).verifiedAnswer(for: pending) }
}
var mismatched = pending; mismatched.jobID = UUID().uuidString.lowercased()
denied("another job's receipt") { _ = try decode(job).verifiedAnswer(for: mismatched) }
print("\(checks) actual Argus grounding, endpoint, persistence and receipt checks passed; synthetic contract evidence only")
