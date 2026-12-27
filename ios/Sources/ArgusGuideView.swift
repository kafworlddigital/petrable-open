import SwiftUI

struct ArgusGuideView: View {
    private enum SectionChoice: String, CaseIterable, Identifiable {
        case features = "Features", tools = "Testing tools", coverage = "Coverage"
        var id: String { rawValue }
    }
    @State private var section = SectionChoice.features
    @State private var query = ""
    @State private var surface = ArgusToolSurface.all
    private let knowledge = ArgusKnowledge.bundled()

    var body: some View {
        Group {
            switch knowledge {
            case .success(let manifest): content(manifest)
            case .failure(let error):
                ContentUnavailableView("App guide unavailable", systemImage: "book.closed",
                                       description: Text(error.localizedDescription))
            }
        }
        .petrableWorkspaceCanvas()
        .navigationTitle("Argus app guide")
        .navyToolbarBackground()
        .darkNavigationChromeWhenAvailable()
        .accessibilityIdentifier("argusGuide")
    }

    private func content(_ manifest: ArgusKnowledge) -> some View {
        guideList(manifest)
        #if os(iOS)
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: searchPrompt)
        #else
            .searchable(text: $query, prompt: searchPrompt)
        #endif
    }

    private var searchPrompt: String {
        section == .tools ? "Find a testing tool" : "Find a feature or topic"
    }

    private var isSearching: Bool {
        !query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private func guideList(_ manifest: ArgusKnowledge) -> some View {
        List {
            Section {
                VStack(alignment: .leading, spacing: 3) {
                    Label("On-device guide · no AI calls", systemImage: "book")
                        .font(.subheadline.weight(.semibold))
                    Text("Find features, instructions and testing references.")
                        .font(.caption).foregroundStyle(Theme.textSecondary)
                }
                NavigationLink {
                    ArgusLiveView(knowledge: manifest)
                } label: {
                    Label("Live Argus", systemImage: "network")
                }.accessibilityIdentifier("openLiveArgus")
                Picker("Explore", selection: $section) {
                    ForEach(SectionChoice.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                .accessibilityIdentifier("argusSections")
            }
            switch section {
            case .features: features(manifest)
            case .tools: tools(manifest)
            case .coverage: coverage(manifest)
            }
        }
    }

    @ViewBuilder private func features(_ manifest: ArgusKnowledge) -> some View {
        if isSearching {
            let matches = manifest.matchingFeatures(query)
            Section("\(matches.count) matching features") {
                if matches.isEmpty {
                    ContentUnavailableView("No matching feature", systemImage: "magnifyingglass",
                                           description: Text("Try model, reverse engineering, brand or history."))
                }
                ForEach(matches) { feature in
                    ArgusFeatureLink(feature: feature, knowledge: manifest)
                }
            }
        } else {
            Section("How Petrable works") {
                ForEach(ArgusFeatureCategory.allCases) { category in
                    NavigationLink {
                        ArgusFeatureCategoryPage(category: category, knowledge: manifest)
                    } label: {
                        Label(category.title, systemImage: category.symbol)
                    }
                    .accessibilityIdentifier("argus-category-\(category.id)")
                }
            }
        }
    }

    @ViewBuilder private func tools(_ manifest: ArgusKnowledge) -> some View {
        let matches = manifest.matchingTools(query, surface: surface)
        Section {
            Picker("Surface", selection: $surface) {
                ForEach(ArgusToolSurface.allCases) { Text($0.rawValue).tag($0) }
            }
            .accessibilityIdentifier("argusSurfacePicker")
            DisclosureGroup("About these references") {
                Text("Official guides and access notes. Opening a reference does not connect a service, run a test or upload a project.")
                    .font(.caption).foregroundStyle(Theme.textSecondary)
            }
        }
        if !isSearching && surface == .all {
            Section("Browse testing tools") {
                ForEach(ArgusToolCategory.allCases) { category in
                    NavigationLink {
                        ArgusToolCategoryPage(category: category, knowledge: manifest)
                    } label: {
                        Label(category.title, systemImage: category.symbol)
                    }
                    .accessibilityIdentifier("argus-tool-category-\(category.id)")
                }
            }
        } else {
            Section("\(matches.count) references") {
                if matches.isEmpty {
                    ContentUnavailableView("No matching tool", systemImage: "magnifyingglass",
                                           description: Text("Try another surface or a shorter search."))
                }
                ForEach(matches) { tool in
                    ArgusToolLink(tool: tool, categories: manifest.testingCategories)
                }
            }
        }
    }

    @ViewBuilder private func coverage(_ manifest: ArgusKnowledge) -> some View {
        Section("App knowledge") {
            LabeledContent("Version", value: manifest.knowledgeVersion)
            Text("\(manifest.features.count) features · \(manifest.tools.count) references · \(manifest.testingCategories.count) disciplines")
                .font(.subheadline)
            Text("Source map, not evidence that every action or test has run.")
                .font(.caption).foregroundStyle(Theme.textSecondary)
            DisclosureGroup("Coverage and model policy") {
                Text(manifest.purpose)
                Text(manifest.coverageNote)
                Text(manifest.modelPolicy)
                Text("This guide does not monitor your activity, change source, choose a model or control other apps.")
            }.font(.subheadline).foregroundStyle(Theme.textSecondary)
            DisclosureGroup("Other app contexts") {
                ForEach(manifest.hosts) { host in
                    VStack(alignment: .leading, spacing: 5) {
                        Text(host.title).font(.headline)
                        Text(host.purpose).font(.subheadline)
                        Text(host.stage).font(.caption)
                        Text("Context dated \(host.asOf)").font(.caption)
                    }.padding(.vertical, 5)
                }
            }.foregroundStyle(Theme.textSecondary)
        }
        if isSearching {
            let matches = manifest.testingCategories.filter {
                ArgusSearch.matches(query, text: $0.title + " " + $0.family)
            }
            Section("\(matches.count) matching disciplines") {
                if matches.isEmpty {
                    ContentUnavailableView("No matching discipline", systemImage: "magnifyingglass")
                }
                ForEach(matches) { category in
                    ArgusDisciplineLink(category: category, knowledge: manifest)
                }
            }
        } else {
            Section {
                NavigationLink {
                    ArgusDisciplineFamiliesPage(knowledge: manifest)
                } label: {
                    Label("Testing disciplines", systemImage: "list.bullet.rectangle")
                }
                .accessibilityIdentifier("argusDisciplineFamilies")
            }
        }
    }
}

private struct ArgusFeatureLink: View {
    let feature: ArgusFeature
    let knowledge: ArgusKnowledge
    var body: some View {
        NavigationLink {
            ArgusFeatureDetail(feature: feature, knowledge: knowledge)
        } label: {
            Text(feature.title)
        }.accessibilityIdentifier("argus-feature-\(feature.id)")
    }
}

private struct ArgusFeatureCategoryPage: View {
    let category: ArgusFeatureCategory
    let knowledge: ArgusKnowledge
    private var features: [ArgusFeature] { ArgusNavigation.features(knowledge.features, in: category) }
    var body: some View {
        List {
            if category == .skills {
                ForEach(ArgusNavigation.skillGroups(features, preferredOrder: Skills.groups)) { group in
                    NavigationLink(group.title) {
                        ArgusFeatureList(title: group.title, features: group.features, knowledge: knowledge)
                    }.accessibilityIdentifier("argus-skill-group-\(group.id)")
                }
            } else {
                ForEach(features) { feature in
                    ArgusFeatureLink(feature: feature, knowledge: knowledge)
                }
            }
        }
        .petrableWorkspaceCanvas()
        .navigationTitle(category.title)
        .navyToolbarBackground()
        .darkNavigationChromeWhenAvailable()
    }
}

private struct ArgusFeatureList: View {
    let title: String
    let features: [ArgusFeature]
    let knowledge: ArgusKnowledge
    var body: some View {
        List(features) { ArgusFeatureLink(feature: $0, knowledge: knowledge) }
            .petrableWorkspaceCanvas()
            .navigationTitle(title)
            .navyToolbarBackground()
            .darkNavigationChromeWhenAvailable()
    }
}

private struct ArgusToolLink: View {
    let tool: ArgusToolReference
    let categories: [ArgusTestingCategory]
    var body: some View {
        NavigationLink {
            ArgusToolDetail(tool: tool, categories: categories)
        } label: {
            Text(tool.title)
        }.accessibilityIdentifier("argus-tool-\(tool.id)")
    }
}

private struct ArgusToolCategoryPage: View {
    let category: ArgusToolCategory
    let knowledge: ArgusKnowledge
    private var tools: [ArgusToolReference] { knowledge.tools.filter { category.includes($0) } }
    var body: some View {
        List {
            if category == .data {
                Section("Data, AI & research") {
                    ForEach(tools.filter { !ArgusToolCategory.isOther($0) }) { tool in
                        ArgusToolLink(tool: tool, categories: knowledge.testingCategories)
                    }
                }
                let other = tools.filter { ArgusToolCategory.isOther($0) }
                if !other.isEmpty {
                    Section("Other references") {
                        ForEach(other) { tool in
                            ArgusToolLink(tool: tool, categories: knowledge.testingCategories)
                        }
                    }
                }
            } else {
                ForEach(tools) { tool in
                    ArgusToolLink(tool: tool, categories: knowledge.testingCategories)
                }
            }
        }
        .petrableWorkspaceCanvas()
        .navigationTitle(category.title)
        .navyToolbarBackground()
        .darkNavigationChromeWhenAvailable()
    }
}

private struct ArgusDisciplineFamiliesPage: View {
    let knowledge: ArgusKnowledge
    var body: some View {
        List {
            Section {
                Text("A planning map, not a claim these tests have run. Tools and platforms need their own evidence.")
                    .font(.caption).foregroundStyle(Theme.textSecondary)
            }
            ForEach(ArgusNavigation.families(knowledge.testingCategories)) { family in
                NavigationLink(family.title) {
                    ArgusDisciplineCategoryPage(family: family, knowledge: knowledge)
                }
            }
        }
        .petrableWorkspaceCanvas()
        .navigationTitle("Testing disciplines")
        .navyToolbarBackground()
        .darkNavigationChromeWhenAvailable()
    }
}

private struct ArgusDisciplineCategoryPage: View {
    let family: ArgusDisciplineFamily
    let knowledge: ArgusKnowledge
    var body: some View {
        List(family.categories) { category in
            ArgusDisciplineLink(category: category, knowledge: knowledge)
        }
        .petrableWorkspaceCanvas()
        .navigationTitle(family.title)
        .navyToolbarBackground()
        .darkNavigationChromeWhenAvailable()
    }
}

private struct ArgusDisciplineLink: View {
    let category: ArgusTestingCategory
    let knowledge: ArgusKnowledge
    var body: some View {
        NavigationLink(category.title) {
            List {
                Section("Discipline") {
                    Text(category.title)
                    Text(category.family).font(.caption).foregroundStyle(Theme.textSecondary)
                }
                Section("Mapped references") {
                    let tools = knowledge.tools.filter { $0.categoryIDs.contains(category.id) }
                    if tools.isEmpty {
                        Text("No tool is mapped to this discipline yet.")
                            .foregroundStyle(Theme.textSecondary)
                    }
                    ForEach(tools) { tool in
                        ArgusToolLink(tool: tool, categories: knowledge.testingCategories)
                    }
                }
            }
            .petrableWorkspaceCanvas()
            .navigationTitle(category.title)
            .navyToolbarBackground()
            .darkNavigationChromeWhenAvailable()
        }
        .accessibilityIdentifier("argus-discipline-\(category.id)")
    }
}

private struct ArgusFeatureDetail: View {
    let feature: ArgusFeature
    let knowledge: ArgusKnowledge
    var body: some View {
        List {
            Section(feature.screen) { Text(feature.summary) }
            Section("How to use it") {
                ForEach(Array(feature.steps.enumerated()), id: \.offset) { index, step in
                    HStack(alignment: .top, spacing: 12) {
                        Text("\(index + 1)").font(.subheadline.monospacedDigit()).foregroundStyle(Theme.blue)
                        Text(step).accessibilityIdentifier("argus-step-\(feature.id)-\(index)")
                    }.padding(.vertical, 4)
                }
            }
            Section("What happens") { Text(feature.effect) }
            Section {
                NavigationLink {
                    ArgusLiveView(knowledge: knowledge, feature: feature)
                } label: {
                    Label("Ask Argus about this feature", systemImage: "network")
                }.accessibilityIdentifier("askArgusFeature")
            }
            Section("Access and side effects") { Text(feature.permission) }
            Section("Knowledge coverage") {
                Text(feature.runtimeVerified ? "Runtime evidence recorded" : "Source mapped; full action verification remains incomplete.")
                Text(feature.sourceEvidence).font(.caption.monospaced()).textSelection(.enabled)
            }.foregroundStyle(Theme.textSecondary)
        }
        .petrableWorkspaceCanvas()
        .navigationTitle(feature.title)
        .navyToolbarBackground()
        .darkNavigationChromeWhenAvailable()
        .accessibilityIdentifier("argusFeatureDetail")
    }
}

private struct ArgusToolDetail: View {
    let tool: ArgusToolReference
    let categories: [ArgusTestingCategory]
    var body: some View {
        List {
            Section { Text(tool.purpose) }
            Section("Access") {
                Text(tool.status)
                Text(tool.cost).font(.subheadline).foregroundStyle(Theme.textSecondary)
                Text("Use owned synthetic fixtures or an explicitly authorised target. This guide does not start security scans.")
                    .font(.caption).foregroundStyle(Theme.textSecondary)
            }
            Section("Testing disciplines") {
                ForEach(categories.filter { tool.categoryIDs.contains($0.id) }) { Text($0.title) }
            }
            if let url = tool.referenceURL {
                Section {
                    Link(destination: url) { Label("Open official guide", systemImage: "arrow.up.right") }
                        .accessibilityIdentifier("argusOfficialGuideLink")
                }
            }
        }
        .petrableWorkspaceCanvas()
        .navigationTitle(tool.title)
        .navyToolbarBackground()
        .darkNavigationChromeWhenAvailable()
        .accessibilityIdentifier("argusToolDetail")
    }
}
