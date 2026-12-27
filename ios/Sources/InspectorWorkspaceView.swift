import SwiftUI

struct InspectorWorkspaceView: View {
    @ObservedObject var projects: ProjectsViewModel
    let isVisible: Bool
    @State private var selectedProjectID: String?

    var body: some View {
        NavigationSplitView {
            Group {
                if let error = projects.connectionError {
                    ContentUnavailableView("Builds unavailable", systemImage: "wifi.exclamationmark", description: Text(error))
                } else if !projects.loaded {
                    ProgressView("Loading builds…")
                } else if projects.projects.isEmpty {
                    ContentUnavailableView("No builds yet", systemImage: "hammer", description: Text("Create an app in Build, or try an offline exercise in Demo Toolkit."))
                } else {
                    List(projects.projects, selection: $selectedProjectID) { project in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(project.name).font(.headline)
                            Text("\(project.isMobile ? "iOS" : "Web") · \(project.statusLabel)")
                                .font(.subheadline).foregroundStyle(Theme.textSecondary)
                        }
                        .tag(project.id)
                        .padding(.vertical, 4)
                    }
                    .petrableWorkspaceCanvas()
                }
            }
            .petrableWorkspaceCanvas()
            .navigationTitle("Inspector")
            .navyToolbarBackground()
            .darkNavigationChromeWhenAvailable()
        } detail: {
            if let selectedProjectID {
                ProjectInspectorView(projectId: selectedProjectID, isVisible: isVisible)
                    .id(selectedProjectID)
            } else {
                ContentUnavailableView("Choose a build", systemImage: "stethoscope", description: Text("Inspect build state, source and logs. Web preview capture is optional."))
            }
        }
        .petrableWorkspaceCanvas()
    }
}

private struct ProjectInspectorView: View {
    let isVisible: Bool
    @StateObject private var project: ProjectViewModel
    @StateObject private var diagnostics = PreviewDiagnostics()
    @State private var section = "Build"
    @State private var capture = false
    @State private var reloadToken = 0

    init(projectId: String, isVisible: Bool) {
        self.isVisible = isVisible
        _project = StateObject(wrappedValue: ProjectViewModel(projectId: projectId))
    }

    var body: some View {
        VStack(spacing: 0) {
            Picker("Inspect", selection: $section) {
                ForEach(["Build", "Source", "Logs", "Preview"], id: \.self) { Text($0).tag($0) }
            }
            .pickerStyle(.segmented)
            .padding()
            Group {
                switch section {
                case "Source": source
                case "Logs": logs
                case "Preview": preview
                default: overview
                }
            }.frame(maxWidth: .infinity, maxHeight: .infinity)
                .petrableWorkspaceCanvas()
        }
        .petrableWorkspaceCanvas()
        .navigationTitle(project.project?.name ?? "Build details")
        .navyToolbarBackground()
        .darkNavigationChromeWhenAvailable()
        .onChange(of: section) { _, value in
            if value != "Preview" { capture = false }
        }
        .onChange(of: isVisible) { _, visible in
            if !visible { capture = false }
        }
        .onDisappear { capture = false }
    }

    private var overview: some View {
        List {
            if let item = project.project {
                Section("Reported by the build service") {
                    LabeledContent("Platform", value: item.isMobile ? "Native iOS" : "Web")
                    LabeledContent("Stage", value: item.statusLabel)
                    LabeledContent("Build version", value: String(Int(item.version)))
                    LabeledContent("Last update", value: Date(timeIntervalSince1970: item.updatedAt / 1000).formatted())
                    if let detail = item.statusDetail { Text(detail) }
                    if let error = item.error, !error.isEmpty {
                        Text(error).foregroundStyle(Theme.red).textSelection(.enabled)
                    }
                }
                Section("Verification") {
                    Text("A build status is not a passed test or a verified device launch. This Inspector has not run an external device test.")
                    if item.isMobile {
                        Text("Native network, storage and crash inspection require an instrumented app. A simulator stream alone does not provide them.")
                    }
                }.foregroundStyle(Theme.textSecondary)
            } else {
                Text("Build details are unavailable.").foregroundStyle(Theme.textSecondary)
            }
        }
    }

    private var source: some View {
        List {
            if project.files.isEmpty { Text("No source files available.").foregroundStyle(Theme.textSecondary) }
            ForEach(project.files) { file in
                DisclosureGroup {
                    ScrollView(.horizontal) {
                        Text(file.content)
                            .font(.system(size: 12, design: .monospaced))
                            .textSelection(.enabled)
                    }.frame(maxHeight: 350)
                } label: {
                    Label("\(file.path) · \(file.lineCount) lines", systemImage: "doc.text")
                        .font(.subheadline)
                }
            }
        }
    }

    private var logs: some View {
        List {
            Section {
                Text("Existing build-service logs. No additional device logs or chat prompts are captured here.")
                    .font(.caption).foregroundStyle(Theme.textSecondary)
            }
            ForEach(project.messages.filter { $0.role == "log" }) { message in
                VStack(alignment: .leading, spacing: 5) {
                    Text(Date(timeIntervalSince1970: message.creationTime / 1000), style: .time)
                        .font(.caption).foregroundStyle(Theme.textSecondary)
                    Text(message.content).font(.system(.subheadline, design: .monospaced)).textSelection(.enabled)
                }
            }
        }
    }

    @ViewBuilder private var preview: some View {
        if project.project?.isMobile == true {
            ContentUnavailableView("Native capture needs instrumentation", systemImage: "iphone", description: Text("Use Build to open the simulator stream. This web Inspector cannot read the native app's requests or storage."))
        } else if let raw = project.project?.previewUrl,
                  let url = URL(string: raw), url.scheme == "https", url.host != nil {
            VStack(spacing: 0) {
                Toggle("Capture web metadata locally", isOn: $capture).padding()
                if capture && isVisible {
                    InspectablePreview(content: .url(url), diagnostics: diagnostics, reloadToken: reloadToken)
                        .frame(minHeight: 220)
                    HStack {
                        Text(diagnostics.statusText).font(.caption).foregroundStyle(Theme.textSecondary)
                        Spacer()
                        Button("Reload") { reloadToken += 1 }
                    }.padding(.horizontal)
                    PreviewEventList(diagnostics: diagnostics).frame(maxHeight: 260)
                } else {
                    ContentUnavailableView("Capture is off", systemImage: "hand.raised", description: Text("Enable it to inspect console levels, JavaScript error counts and request metadata. Message text, paths, headers and bodies are excluded."))
                }
            }
        } else {
            ContentUnavailableView("No web preview", systemImage: "globe", description: Text("A reachable HTTPS preview is required for web inspection."))
        }
    }
}

struct PreviewEventList: View {
    @ObservedObject var diagnostics: PreviewDiagnostics

    var body: some View {
        List {
            Section {
                Text("Local session metadata only. No console text, URL paths, headers or request bodies are recorded.")
                    .font(.caption).foregroundStyle(Theme.textSecondary)
                Text(diagnostics.statusText).font(.caption).foregroundStyle(Theme.textSecondary)
            }
            if diagnostics.events.isEmpty {
                Text("No events captured yet. Interact with the preview to collect evidence.")
                    .foregroundStyle(Theme.textSecondary)
            }
            ForEach(diagnostics.events) { event in
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(event.summary).font(.subheadline).bold()
                        Spacer()
                        Text(event.timestamp, style: .time).font(.caption).foregroundStyle(Theme.textSecondary)
                    }
                    Text(event.detail).font(.caption.monospaced()).foregroundStyle(Theme.textSecondary)
                }
            }
        }
        .petrableWorkspaceCanvas()
    }
}
