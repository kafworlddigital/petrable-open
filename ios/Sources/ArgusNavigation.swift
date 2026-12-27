import Foundation

/// Presentation-only grouping. Every source entry retains a reachable destination.
enum ArgusFeatureCategory: String, CaseIterable, Identifiable {
    case build, skills, projects, demos, inspector, argus
    var id: String { rawValue }
    var title: String {
        switch self {
        case .build: return "Build"
        case .skills: return "Skills"
        case .projects: return "Projects & history"
        case .demos: return "Demos"
        case .inspector: return "Inspector"
        case .argus: return "Argus"
        }
    }
    var symbol: String {
        switch self {
        case .build: return "hammer"
        case .skills: return "wand.and.stars"
        case .projects: return "clock.arrow.circlepath"
        case .demos: return "square.grid.2x2"
        case .inspector: return "stethoscope"
        case .argus: return "network"
        }
    }
}

enum ArgusToolCategory: String, CaseIterable, Identifiable {
    case apple, android, web, security, xr, data
    var id: String { rawValue }
    var title: String {
        switch self {
        case .apple: return "Apple"
        case .android: return "Android"
        case .web: return "Chrome & web"
        case .security: return "Security"
        case .xr: return "AR & VR"
        case .data: return "Data, AI & research"
        }
    }
    var symbol: String {
        switch self {
        case .apple: return "laptopcomputer.and.iphone"
        case .android: return "smartphone"
        case .web: return "globe"
        case .security: return "lock.shield"
        case .xr: return "viewfinder"
        case .data: return "chart.bar.xaxis"
        }
    }
    func includes(_ tool: ArgusToolReference) -> Bool {
        switch self {
        case .apple: return ArgusToolSurface.apple.includes(tool)
        case .android: return ArgusToolSurface.android.includes(tool)
        case .web: return ArgusToolSurface.chrome.includes(tool)
        case .security: return ArgusToolSurface.security.includes(tool)
        case .xr: return ArgusToolSurface.xr.includes(tool)
        case .data: return Self.hasDataTag(tool) || Self.isOther(tool)
        }
    }
    static func hasDataTag(_ tool: ArgusToolReference) -> Bool {
        tool.platforms.contains { ["data", "ai", "research"].contains($0.lowercased()) }
    }
    static func isOther(_ tool: ArgusToolReference) -> Bool {
        !hasDataTag(tool) && ![Self.apple, .android, .web, .security, .xr].contains { $0.includes(tool) }
    }
}

struct ArgusSkillGroup: Identifiable {
    let title: String
    let features: [ArgusFeature]
    var id: String { title }
}

struct ArgusDisciplineFamily: Identifiable {
    let title: String
    let categories: [ArgusTestingCategory]
    var id: String { title }
}

enum ArgusNavigation {
    static func category(for feature: ArgusFeature) -> ArgusFeatureCategory {
        let id = feature.id
        if id.hasPrefix("skill.") { return .skills }
        if id == "build.projects" || id.hasPrefix("chat.") || id.hasPrefix("details.") { return .projects }
        if id.hasPrefix("demo.") { return .demos }
        if id.hasPrefix("inspector.") { return .inspector }
        if id.hasPrefix("build.") || id.hasPrefix("workspace.") { return .build }
        return .argus // New or uncategorised features stay reachable.
    }

    static func features(_ features: [ArgusFeature], in category: ArgusFeatureCategory) -> [ArgusFeature] {
        features.filter { self.category(for: $0) == category }
    }

    static func skillGroups(_ features: [ArgusFeature], preferredOrder: [String]) -> [ArgusSkillGroup] {
        let grouped = Dictionary(grouping: features) { feature -> String in
            let components = feature.screen.components(separatedBy: "/").map {
                $0.trimmingCharacters(in: .whitespacesAndNewlines)
            }
            if let known = preferredOrder.first(where: { group in
                (components + feature.aliases).contains { $0.caseInsensitiveCompare(group) == .orderedSame }
            }) { return known }
            return components.last(where: { !$0.isEmpty && $0 != "Build" && $0 != "Skills" }) ?? "Other skills"
        }
        let extras = grouped.keys.filter { !preferredOrder.contains($0) }.sorted()
        return (preferredOrder + extras).compactMap { name in
            guard let values = grouped[name], !values.isEmpty else { return nil }
            return ArgusSkillGroup(title: name, features: values)
        }
    }

    static func families(_ categories: [ArgusTestingCategory]) -> [ArgusDisciplineFamily] {
        let groups = Dictionary(grouping: categories) { category in
            let family = category.family.trimmingCharacters(in: .whitespacesAndNewlines)
            return family.isEmpty ? "Other disciplines" : family
        }
        return groups.keys.sorted().map { ArgusDisciplineFamily(title: $0, categories: groups[$0, default: []]) }
    }
}
