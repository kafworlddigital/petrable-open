import Foundation

var assertions = 0
func check(_ condition: @autoclosure () -> Bool, _ message: String) {
    assertions += 1
    if !condition() { fatalError(message) }
}
func reject(_ object: [String: Any], _ message: String) throws {
    let data = try JSONSerialization.data(withJSONObject: object)
    do {
        _ = try ArgusKnowledge.decode(data)
        fatalError(message)
    } catch {
        assertions += 1
    }
}

let fixturePath = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "ios/Sources/Resources/petrable-knowledge.json"
let data = try Data(contentsOf: URL(fileURLWithPath: fixturePath))
let knowledge = try ArgusKnowledge.decode(data)
check(knowledge.appID == "petrable", "Wrong receiving host")
check(knowledge.modelKeys.count == 8 && Set(knowledge.modelKeys).count == 8, "Existing model choices must stay mapped")
check(knowledge.features.filter { $0.id.hasPrefix("skill.") }.count == 25, "All existing skills must stay mapped")
check(Set(knowledge.testingCategories.map(\.id)) == Set(1...84), "The testing catalogue must have all 84 categories")
check(knowledge.features.allSatisfy { !$0.runtimeVerified }, "Source knowledge must not invent runtime approval")
check(knowledge.tools.allSatisfy { $0.status == "Official reference; not connected" }, "Documentation cannot claim a working connection")
check(Set(knowledge.hosts.map(\.id)) == Set(["petrable", "kaf-store", "relo-crm"]), "Cross-app technical context must keep host identities")
check(!knowledge.matchingFeatures("reverse engineering").isEmpty, "Natural reverse engineering search needs aliases")
check(!knowledge.matchingFeatures("MODEL").isEmpty, "Search must ignore letter case")
check(knowledge.matchingFeatures("    ").count == knowledge.features.count, "Blank search should show the inventory")
check(knowledge.matchingFeatures("noSuchFeatureC4E76").isEmpty, "Unknown features must stay unknown")
check(ArgusSearch.matches("cafe", text: "Café"), "Search should handle accents")
check(!ArgusSearch.matches("model delete", text: "model picker"), "Every search term must match")
for surface in ArgusToolSurface.allCases {
    check(!knowledge.matchingTools("", surface: surface).isEmpty, "Missing significant surface: \(surface.rawValue)")
}
let perfetto = knowledge.matchingTools("Perfetto")
check(perfetto.count == 1 && perfetto[0].title.contains("Perfetto"), "Tool search should find an actual reference")
check(knowledge.tools.allSatisfy { $0.referenceURL != nil }, "Only reviewed official HTTPS hosts are allowed")

var object = try JSONSerialization.jsonObject(with: data) as! [String: Any]
object["schemaVersion"] = 999
try reject(object, "Unknown manifest schema must fail closed")
object = try JSONSerialization.jsonObject(with: data) as! [String: Any]
object["appID"] = "other-host"
try reject(object, "A different host's manifest cannot be silently loaded")
object = try JSONSerialization.jsonObject(with: data) as! [String: Any]
var tools = object["tools"] as! [[String: Any]]
tools[0]["categoryIDs"] = [999]
object["tools"] = tools
try reject(object, "Unknown test-category links must fail")
for url in ["http://developer.apple.com/", "https://developer.apple.com@evil.invalid/", "https://localhost./", "https://127.0.0.1/", "https://developer.apple.com.evil.invalid/", "https://developer.apple.com:8443/", "file:///tmp/x", "javascript:alert(1)"] {
    object = try JSONSerialization.jsonObject(with: data) as! [String: Any]
    tools = object["tools"] as! [[String: Any]]
    tools[0]["url"] = url
    object["tools"] = tools
    try reject(object, "Unsafe or unreviewed reference must fail: \(url)")
}
print("Argus knowledge contracts passed: \(assertions) assertions; local data/search only; no provider or network calls")
