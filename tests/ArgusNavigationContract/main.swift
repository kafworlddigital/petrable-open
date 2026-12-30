import Foundation

var checks = 0
func require(_ value: @autoclosure () -> Bool, _ reason: String) {
    checks += 1
    if !value() { fatalError(reason) }
}
guard CommandLine.arguments.count == 2 else { fatalError("Pass the bundled knowledge manifest path") }
let knowledge = try ArgusKnowledge.decode(Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])))
let preferredGroups = ["Rebuild", "Design", "Add-ons", "Research & Data", "Docs & Media", "Stacks", "Quality"]

require(knowledge.features.count == 57, "The accepted 57 mapped features must remain available")
require(ArgusFeatureCategory.allCases.map(\.rawValue) == ["build", "skills", "projects", "demos", "inspector", "argus"],
        "The default guide must have six stable category destinations")
let featureGroups = ArgusFeatureCategory.allCases.map { ArgusNavigation.features(knowledge.features, in: $0) }
require(featureGroups.allSatisfy { !$0.isEmpty }, "All six guide destinations must contain mapped features")
let groupedFeatures = featureGroups.flatMap { $0 }.map(\.id)
require(groupedFeatures.count == knowledge.features.count && Set(groupedFeatures) == Set(knowledge.features.map(\.id)),
        "Every feature must appear exactly once in the category tree")
for feature in knowledge.features {
    require(knowledge.matchingFeatures(feature.title).contains { $0.id == feature.id },
            "Global feature search must retain a direct result for " + feature.id)
}
require(knowledge.matchingFeatures("reverse engineering").contains { $0.id == "skill.reverse-engineer" },
        "The original reverse-engineering search must remain available")
require(ArgusNavigation.category(for: knowledge.features.first { $0.id == "build.projects" }!) == .projects,
        "Saved projects must remain beside conversation and version history")
for id in ["chat.follow-up", "chat.preview", "chat.rebuild", "chat.copy", "chat.github", "details.files", "details.history"] {
    require(ArgusNavigation.features(knowledge.features, in: .projects).contains { $0.id == id },
            "Projects and history must retain " + id)
}

let skills = ArgusNavigation.features(knowledge.features, in: .skills)
let skillGroups = ArgusNavigation.skillGroups(skills, preferredOrder: preferredGroups)
require(skills.count == 25 && skillGroups.count == 7, "All 25 skills must use the seven existing skill families")
require(skillGroups.map(\.title) == preferredGroups, "Known skill family order must be retained")
require(skillGroups.allSatisfy { $0.features.count <= 5 }, "A skill family must remain a short list")
let groupedSkills = skillGroups.flatMap(\.features).map(\.id)
require(groupedSkills.count == 25 && Set(groupedSkills) == Set(skills.map(\.id)), "Grouping must not hide or duplicate a skill")

func feature(_ id: String, screen: String = "Future area", aliases: [String] = []) -> ArgusFeature {
    ArgusFeature(id: id, title: "Future feature", screen: screen, summary: "Synthetic navigation fixture",
                 steps: ["Open the feature."], effect: "Shows a fixture", permission: "No external effects",
                 aliases: aliases, sourceEvidence: "tests/ArgusNavigationContract/main.swift", runtimeVerified: false)
}
let futureFeature = feature("future.action")
require(ArgusNavigation.category(for: futureFeature) == .argus, "An unknown feature must keep a reachable fallback destination")
let futureSkill = feature("skill.future", screen: "Build / Skills / New family")
let aliasSkill = feature("skill.alias", screen: "Build / Skills", aliases: ["design"])
let ungroupedSkill = feature("skill.other", screen: "Build / Skills")
let futureGroups = ArgusNavigation.skillGroups([futureSkill, aliasSkill, ungroupedSkill], preferredOrder: preferredGroups)
require(futureGroups.first { $0.title == "New family" }?.features.first?.id == futureSkill.id,
        "An unfamiliar skill family must remain reachable")
require(futureGroups.first { $0.title == "Design" }?.features.first?.id == aliasSkill.id,
        "Existing category aliases must still group skills")
require(futureGroups.first { $0.title == "Other skills" }?.features.first?.id == ungroupedSkill.id,
        "An uncategorised skill must remain reachable")

require(knowledge.tools.count == 29 && ArgusToolCategory.allCases.count == 6,
        "All 29 references must remain behind six default tool categories")
let groupedTools = ArgusToolCategory.allCases.flatMap { category in knowledge.tools.filter { category.includes($0) } }
require(Set(groupedTools.map(\.id)) == Set(knowledge.tools.map(\.id)), "The tool category tree must reach every reference")
require(knowledge.matchingTools("").count == 29, "All-surfaces search must retain every reference")
for tool in knowledge.tools {
    require(knowledge.matchingTools(tool.title).contains { $0.id == tool.id }, "Tool search must retain " + tool.id)
    if ArgusToolCategory.hasDataTag(tool) {
        require(ArgusToolCategory.data.includes(tool), "Data, AI and research references need a default category")
    }
}
for surface in ArgusToolSurface.allCases {
    require(Set(knowledge.matchingTools("", surface: surface).map(\.id)) ==
            Set(knowledge.tools.filter { surface.includes($0) }.map(\.id)), "Existing surface filtering must remain intact")
}
let futureTool = ArgusToolReference(id: "future", title: "Future reference", purpose: "Synthetic navigation fixture",
                                   platforms: ["Future platform"], categoryIDs: [1], url: "https://developer.apple.com/documentation",
                                   cost: "No operation", status: "Reference only")
require(ArgusToolCategory.isOther(futureTool) && ArgusToolCategory.data.includes(futureTool),
        "Unrecognised references must remain in Other references")

let families = ArgusNavigation.families(knowledge.testingCategories)
let disciplines = families.flatMap(\.categories).map(\.id)
require(knowledge.testingCategories.count == 84 && families.count > 1, "Coverage must retain all 84 disciplines behind family pages")
require(disciplines.count == 84 && Set(disciplines) == Set(knowledge.testingCategories.map(\.id)),
        "Family navigation must neither lose nor duplicate a discipline")
let otherFamily = ArgusNavigation.families([ArgusTestingCategory(id: 999, title: "Future discipline", family: "  ")])
require(otherFamily.first?.title == "Other disciplines" && otherFamily.first?.categories.first?.id == 999,
        "An uncategorised discipline must remain reachable")
print("\(checks) navigation, global search and complete feature/reference/discipline checks passed; portable synthetic evidence only")
