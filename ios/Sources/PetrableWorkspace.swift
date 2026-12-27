import SwiftUI

struct PetrableWorkspace: View {
    private enum Workspace { case build, demos, inspector }
    @StateObject private var projects = ProjectsViewModel()
    @State private var selection = Workspace.build
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        Group {
            #if os(macOS)
            tabs
            #else
            VStack(spacing: 0) {
                tabs.frame(maxWidth: .infinity, maxHeight: .infinity)
                HStack(spacing: 8) {
                    workspaceButton(.build, title: "Build", icon: "hammer", identifier: "workspace-build")
                    workspaceButton(.demos, title: "Demo Toolkit", icon: "square.grid.2x2", identifier: "workspace-demos")
                    workspaceButton(.inspector, title: "Inspector", icon: "stethoscope", identifier: "workspace-inspector")
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 8)
            }
            .background(Theme.hero.ignoresSafeArea(edges: .bottom))
            #endif
        }
        .onReceive(DeepLinkRouter.shared.$pendingProjectId) { id in
            if id != nil { selection = .build }
        }
        .onReceive(DeepLinkRouter.shared.$pendingHome) { pending in
            if pending { selection = .build }
        }
    }

    private var tabs: some View {
        TabView(selection: $selection) {
            HomeView(vm: projects)
                .petrableTabChrome()
                .tabItem { Label("Build", systemImage: "hammer") }
                .accessibilityIdentifier("buildWorkspace")
                .tag(Workspace.build)
            DemoToolkitView(isVisible: selection == .demos && scenePhase == .active)
                .petrableTabChrome()
                .tabItem { Label("Demo Toolkit", systemImage: "square.grid.2x2") }
                .accessibilityIdentifier("demoWorkspace")
                .tag(Workspace.demos)
            InspectorWorkspaceView(projects: projects, isVisible: selection == .inspector && scenePhase == .active)
                .petrableTabChrome()
                .tabItem { Label("Inspector", systemImage: "stethoscope") }
                .accessibilityIdentifier("inspectorWorkspace")
                .tag(Workspace.inspector)
        }
        .tint(Theme.lime)
        #if !os(macOS)
        .toolbar(.hidden, for: .tabBar)
        #endif
    }

    #if !os(macOS)
    private func workspaceButton(_ workspace: Workspace, title: String, icon: String, identifier: String) -> some View {
        Button { selection = workspace } label: {
            VStack(spacing: 4) {
                Image(systemName: icon).font(.system(size: 20, weight: .semibold))
                Text(title).font(.system(size: 11, weight: .semibold))
            }
            .foregroundStyle(selection == workspace ? Theme.lime : Theme.onHero)
            .frame(maxWidth: .infinity, minHeight: 54)
            .background(selection == workspace ? Color.white.opacity(0.12) : .clear,
                        in: RoundedRectangle(cornerRadius: 14))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(title)
        .accessibilityIdentifier(identifier)
        .accessibilityAddTraits(selection == workspace ? .isSelected : [])
    }
    #endif
}

private extension View {
    @ViewBuilder
    func petrableTabChrome() -> some View {
        #if os(macOS)
        self
        #else
        // Keep the native tab lifecycle and selection, with one consistent
        // accessible navigation surface outside each canvas's colour scheme.
        self.toolbar(.hidden, for: .tabBar)
        #endif
    }
}
