import Foundation

func check(_ condition: @autoclosure () -> Bool, _ message: String) {
    if !condition() { fatalError(message) }
}

let scenarios = DemoScenario.library
check(scenarios.count == 3, "All three offline QA scenarios must be available")
check(Set(scenarios.map(\.id)).count == scenarios.count, "Scenario IDs must be unique")
check(QATool.library.allSatisfy { $0.url.scheme == "https" }, "Tool references must use HTTPS")
check(QATool.library.contains { $0.id == "devices" && $0.status.contains("Preview") }, "Device-platform preview status must be explicit")
check(QATool.library.filter { $0.id == "agent" || $0.id == "crashes" }.allSatisfy { $0.status.lowercased().contains("not connected") }, "Documentation must not claim a live connection")
let destination = ProcessInfo.processInfo.environment["PETRABLE_DEMO_FIXTURES"] ?? NSTemporaryDirectory() + "petrable-demo-fixtures"
try FileManager.default.createDirectory(atPath: destination, withIntermediateDirectories: true)
for scenario in scenarios {
    check(scenario.steps.count == 3, "Each exercise needs a repeatable checklist")
    check(scenario.html.contains("connect-src 'none'"), "Offline demos must disallow network connections")
    check(scenario.html.contains("form-action 'none'"), "Offline demos must disallow form submission")
    check(!scenario.html.contains("https://"), "Offline exercise must not depend on remote resources")
    try scenario.html.write(toFile: destination + "/" + scenario.id + ".html", atomically: true, encoding: .utf8)
}
print("Swift demo contracts passed; actual bundled HTML emitted for behaviour tests")
