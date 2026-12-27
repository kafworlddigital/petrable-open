import SwiftUI

struct DemoToolkitView: View {
    let isVisible: Bool
    var body: some View {
        NavigationStack {
            List {
                Section {
                    Text("Ready-to-run QA exercises with synthetic data. Each reset starts a fresh, isolated preview.")
                        .foregroundStyle(Theme.textSecondary)
                }
                Section("Offline exercises") {
                    ForEach(DemoScenario.library) { scenario in
                        NavigationLink {
                            DemoPlayerView(scenario: scenario, isVisible: isVisible)
                        } label: {
                            Label {
                                VStack(alignment: .leading, spacing: 5) {
                                    Text(scenario.title).font(.headline)
                                    Text(scenario.summary).font(.subheadline).foregroundStyle(Theme.textSecondary)
                                }.padding(.vertical, 6)
                            } icon: { Image(systemName: scenario.icon).foregroundStyle(Theme.blue) }
                        }
                        .accessibilityIdentifier("demo-\(scenario.id)")
                    }
                }
                Section("Google QA tools") {
                    ForEach(QATool.library) { tool in
                        Link(destination: tool.url) {
                            VStack(alignment: .leading, spacing: 5) {
                                HStack {
                                    Text(tool.title).font(.headline)
                                    Spacer()
                                    Image(systemName: "arrow.up.right")
                                }
                                Text(tool.purpose).font(.subheadline).foregroundStyle(Theme.textSecondary)
                                Text(tool.status).font(.caption).foregroundStyle(Theme.textSecondary)
                            }.padding(.vertical, 6)
                        }
                    }
                    Text("Official references checked 20 October 2026. Opening documentation does not connect a service or run a test.")
                        .font(.caption).foregroundStyle(Theme.textSecondary)
                }
                Section("Explore testing") {
                    NavigationLink {
                        ArgusGuideView()
                    } label: {
                        Label("Argus app guide and testing directory", systemImage: "book")
                    }
                    .accessibilityIdentifier("demoArgusGuideLink")
                }
            }
            .petrableWorkspaceCanvas()
            .navigationTitle("Demo Toolkit")
            .navyToolbarBackground()
            .darkNavigationChromeWhenAvailable()
        }
        .environment(\.colorScheme, .light)
    }
}

private struct DemoPlayerView: View {
    let scenario: DemoScenario
    let isVisible: Bool
    @StateObject private var diagnostics = PreviewDiagnostics()
    @State private var resetToken = 0
    @State private var completed = Set<Int>()
    @State private var showEvidence = false

    var body: some View {
        VStack(spacing: 0) {
            Group {
                if isVisible {
                    InspectablePreview(content: .html(scenario.html), diagnostics: diagnostics, reloadToken: resetToken)
                } else {
                    Text("Preview paused").foregroundStyle(Theme.textSecondary)
                }
            }.frame(minHeight: 260)
            VStack(alignment: .leading, spacing: 10) {
                Text("Rehearsal checklist · manual observations")
                    .font(.headline)
                ForEach(Array(scenario.steps.enumerated()), id: \.offset) { index, step in
                    Button {
                        if completed.contains(index) { completed.remove(index) }
                        else { completed.insert(index) }
                    } label: {
                        Label(step, systemImage: completed.contains(index) ? "checkmark.circle.fill" : "circle")
                            .font(.subheadline).multilineTextAlignment(.leading)
                            .foregroundStyle(completed.contains(index) ? Theme.green : Color.primary)
                    }.buttonStyle(.plain)
                }
                Button("Inspect local metadata (\(diagnostics.events.count))") { showEvidence = true }
                    .accessibilityIdentifier("demoEvidenceButton")
            }
            .padding()
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Theme.card)
        }
        .petrableWorkspaceCanvas()
        .navigationTitle(scenario.title)
        .navyToolbarBackground()
        .darkNavigationChromeWhenAvailable()
        .toolbar {
            Button("Reset", systemImage: "arrow.counterclockwise") {
                completed.removeAll()
                resetToken += 1
            }.accessibilityIdentifier("resetDemoButton")
        }
        .sheet(isPresented: $showEvidence) {
            NavigationStack {
                PreviewEventList(diagnostics: diagnostics)
                    .navigationTitle("Local metadata")
                    .toolbar { Button("Done") { showEvidence = false } }
            }
            .frame(minWidth: 300, minHeight: 300)
        }
    }
}
