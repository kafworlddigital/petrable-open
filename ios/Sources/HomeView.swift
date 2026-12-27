import SwiftUI

struct HomeView: View {
    @ObservedObject var vm: ProjectsViewModel
    @StateObject private var voice = VoiceRecorder()
    @State private var prompt = ""
    @State private var platform = "web"
    @AppStorage("selectedModel") private var selectedModel = "free-smart"
    @AppStorage("agentMode") private var agentMode = false
    @StateObject private var inbox = IdeaInbox.shared
    @State private var showInbox = false
    @State private var showRemix = false
    @State private var selectedSkills: Set<String> = []
    @State private var showAddModel = false
    @State private var showBrand = false
    @State private var creating = false
    @State private var path: [String] = []
    @State private var showDrawer = false
    @State private var showToolsSheet = false
    @State private var showArgusGuide = false
    @FocusState private var promptFocused: Bool
    @Namespace private var toggleNamespace

    private let drawerSpring = Animation.spring(response: 0.38, dampingFraction: 0.86)
    private var homeContentMaxWidth: CGFloat {
        #if os(macOS)
        920
        #else
        .infinity
        #endif
    }
    private var drawerWidth: CGFloat {
        #if os(macOS)
        340
        #else
        304
        #endif
    }

    var body: some View {
        NavigationStack(path: $path) {
            ZStack {
                LovableBloom().onAppear { demoRun() }
                VStack(spacing: 0) {
                    topBar
                    Spacer(minLength: 24)
                    connectPill
                    greeting
                    platformToggle
                    readinessBanner
                    composerCard
                    Spacer(minLength: 48)
                    HStack(spacing: 6) {
                        Image(systemName: "sparkles")
                            .font(.system(size: 11, weight: .medium))
                        Text("Runs on free AI models")
                            .font(.system(size: 13, weight: .medium))
                        Text("·")
                        Button {
                            Haptics.tap()
                            promptFocused = false
                            showArgusGuide = true
                        } label: {
                            Label("Argus", systemImage: "book")
                                .font(.system(size: 13, weight: .semibold))
                                .foregroundStyle(Theme.onHero)
                        }
                        .buttonStyle(.plain)
                        .accessibilityIdentifier("openArgusShortcut")
                    }
            .foregroundStyle(Theme.heroMuted)
                    .padding(.bottom, 12)
                }
                .frame(maxWidth: homeContentMaxWidth)
                #if os(macOS)
                .padding(.horizontal, 34)
                #endif

                drawerOverlay
            }
            .hiddenNavigationBarWhenAvailable()
            .navigationDestination(for: String.self) { id in
                ChatView(projectId: id)
            }
        }
        .tint(.white)
        .sheet(isPresented: $showToolsSheet) {
            ToolConnectionsSheet(status: vm.systemStatus) { selectedPlatform in
                platform = selectedPlatform
                showToolsSheet = false
                promptFocused = true
            }
        }
        .sheet(isPresented: $showAddModel) {
            AddModelSheet(vm: vm)
        }
        .sheet(isPresented: $showArgusGuide) {
            NavigationStack {
                ArgusGuideView()
                    .toolbar {
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Done") { showArgusGuide = false }
                                .accessibilityIdentifier("argusDoneButton")
                        }
                    }
            }
            .desktopSheetFrame()
        }
        .sheet(isPresented: $showBrand) {
            BrandSheet(vm: vm)
        }
        .sheet(isPresented: $showRemix) {
            RemixSheet(vm: vm)
        }
        .sheet(isPresented: $showInbox) {
            IdeaInboxSheet(inbox: inbox) { idea in
                prompt = idea.text
                platform = idea.platform
                selectedSkills = Set((idea.skill ?? "").split(separator: ",").map(String.init))
                selectedModel = idea.model
                agentMode = idea.agent
                showInbox = false
                submit()
            }
        }
        .onOpenURL(perform: handleDeepLink)
        .onReceive(DeepLinkRouter.shared.$pendingProjectId) { id in
            guard let id else { return }
            DeepLinkRouter.shared.clearPendingProject()
            if path.last != id { path = [id] }
        }
        .onReceive(DeepLinkRouter.shared.$pendingHome) { go in
            guard go else { return }
            DeepLinkRouter.shared.clearPendingHome()
            path = []
        }
    }

    // MARK: - Drawer

    @ViewBuilder
    private var drawerOverlay: some View {
        if showDrawer {
            Color.black.opacity(0.55)
                .ignoresSafeArea()
                .transition(.opacity)
                .onTapGesture { closeDrawer() }
                .zIndex(1)
            HStack(spacing: 0) {
                ProjectsDrawer(
                    onSelect: { id in
                        closeDrawer()
                        DeepLinkRouter.shared.openProject(id)
                    },
                    onNewBuild: {
                        closeDrawer()
                        promptFocused = true
                    }
                )
                .frame(width: drawerWidth)
                Spacer(minLength: 0)
            }
            .transition(.move(edge: .leading))
            .zIndex(2)
        }
    }

    private func closeDrawer() {
        withAnimation(drawerSpring) { showDrawer = false }
    }

    // MARK: - Pieces

    private var topBar: some View {
        HStack {
            CircleIconButton(systemName: "line.3.horizontal", onDark: true) {
                Haptics.tap()
                promptFocused = false
                withAnimation(drawerSpring) { showDrawer = true }
            }
            .accessibilityIdentifier("menuButton")
            Spacer()
            Menu {
                Button { Haptics.tap(); showRemix = true } label: {
                    Label("Remix an app…", systemImage: "arrow.triangle.merge")
                }
                Button { Haptics.tap(); showInbox = true } label: {
                    Label(inbox.items.isEmpty ? "Idea inbox" : "Idea inbox · \(inbox.items.count)", systemImage: "tray.full")
                }
                Button { Haptics.tap(); showBrand = true } label: {
                    Label("My brand", systemImage: "tag")
                }
                Button { Haptics.tap(); showAddModel = true } label: {
                    Label("Add model…", systemImage: "plus.circle")
                }
                Button { Haptics.tap(); showArgusGuide = true } label: {
                    Label("Argus app guide", systemImage: "book")
                }
                .accessibilityIdentifier("openArgusGuide")
                Divider()
                Button { Haptics.tap(); agentMode.toggle() } label: {
                    if agentMode {
                        Label("Agent mode: on", systemImage: "checkmark")
                    } else {
                        Label("Agent mode: off", systemImage: "wand.and.rays")
                    }
                }
            } label: {
                Image(systemName: "wrench.and.screwdriver")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(Theme.onHero)
                    .frame(width: 38, height: 38)
                    .background(Color.white.opacity(0.12), in: Circle())
            }
            .accessibilityIdentifier("toolboxMenu")
        }
        .overlay(
            HStack(spacing: 9) {
                Image("LogoMark")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 28, height: 28)
                Text("Petrable")
                    .font(.system(size: 27, weight: .bold, design: .serif))
                    .foregroundStyle(.white)
            }
        )
        .padding(.horizontal, 16)
        .padding(.top, 6)
    }

    private var connectPill: some View {
        Button {
            Haptics.tap()
            showToolsSheet = true
        } label: {
            HStack(spacing: 10) {
                HStack(spacing: -5) {
                    toolBadge(systemName: "sparkles")
                    toolBadge(systemName: "terminal")
                    toolBadge(systemName: "globe")
                }
                Text("Connect all your tools")
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(Theme.onHero)
                Image(systemName: "arrow.right")
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundStyle(Theme.heroMuted)
            }
            .padding(.horizontal, 14)
            .frame(height: 52)
            .background(Theme.panel.opacity(0.94), in: Capsule())
            .overlay(Capsule().strokeBorder(.white.opacity(0.12), lineWidth: 1))
        }
        .buttonStyle(PressableButtonStyle())
        .accessibilityIdentifier("connectToolsButton")
    }

    private func toolBadge(systemName: String) -> some View {
        Image(systemName: systemName)
            .font(.system(size: 11, weight: .bold))
            .foregroundStyle(.white)
            .frame(width: 24, height: 24)
            .background(Color.white.opacity(0.14), in: Circle())
            .overlay(Circle().strokeBorder(.white.opacity(0.24), lineWidth: 1))
    }

    private var greeting: some View {
        Text("Got an idea, \(AppConfig.userName)?")
            .font(.system(size: 30, weight: .semibold, design: .serif))
            .foregroundStyle(.white)
            .padding(.top, 20)
    }

    private var platformToggle: some View {
        HStack(spacing: 4) {
            platformButton("Web", icon: "globe", value: "web")
            platformButton("Mobile", icon: "iphone", value: "mobile")
        }
        .padding(4)
        .background(Theme.panel.opacity(0.94), in: Capsule())
        .overlay(Capsule().strokeBorder(.white.opacity(0.12), lineWidth: 1))
        .padding(.top, 16)
    }

    private func platformButton(_ label: String, icon: String, value: String) -> some View {
        Button {
            Haptics.tap()
            withAnimation(.spring(response: 0.35, dampingFraction: 0.74)) {
                platform = value
            }
        } label: {
            HStack(spacing: 7) {
                Image(systemName: icon)
                    .font(.system(size: 13, weight: .semibold))
                Text(label)
                    .font(.system(size: 15, weight: .semibold))
            }
            .foregroundStyle(platform == value ? .white : Theme.onHero.opacity(0.70))
            .padding(.horizontal, 20)
            .frame(height: 38)
            .background {
                if platform == value {
                    Capsule()
                        .fill(.white.opacity(0.16))
                        .matchedGeometryEffect(id: "platform-pill", in: toggleNamespace)
                }
            }
            .contentShape(Capsule())
        }
        .buttonStyle(PressableButtonStyle())
        .accessibilityIdentifier("platform-\(value)")
    }

    private var composerCard: some View {
        VStack(alignment: .leading, spacing: 18) {
            TextField(
                "",
                text: $prompt,
                prompt: Text("Ask Petrable to build anything…")
                    .foregroundStyle(Theme.heroMuted),
                axis: .vertical
            )
            .font(.system(size: 17))
            .foregroundStyle(Theme.onHero)
            .tint(Theme.blue)
            .lineLimit(1...5)
            .focused($promptFocused)
            .accessibilityIdentifier("promptField")

            HStack(spacing: 10) {
                Menu {
                    Button {
                        Haptics.tap()
                        pasteIntoPrompt()
                    } label: {
                        Label("Paste", systemImage: "doc.on.clipboard")
                    }
                    Button {
                        Haptics.tap()
                        platform = "mobile"
                        prompt = "Make a polished iPhone app for "
                        promptFocused = true
                    } label: {
                        Label("iPhone App", systemImage: "iphone")
                    }
                    Button {
                        Haptics.tap()
                        platform = "web"
                        prompt = "Make a polished web app for "
                        promptFocused = true
                    } label: {
                        Label("Web App", systemImage: "globe")
                    }
                    Button {
                        Haptics.tap()
                        prompt = "Make a simple todo app with projects, due dates, search and a polished native design"
                        platform = "mobile"
                        promptFocused = true
                    } label: {
                        Label("Todo App Example", systemImage: "checklist")
                    }
                    Button {
                        Haptics.tap()
                        selectedSkills = ["reverse-engineer"]
                        platform = "web"
                        prompt = "Reverse engineer this site and rebuild it: "
                        promptFocused = true
                    } label: {
                        Label("Reverse Engineer a Site", systemImage: "wand.and.stars")
                    }
                    Button {
                        Haptics.tap()
                        selectedSkills = ["debrand"]
                        platform = "web"
                        prompt = "Use this site's brand (colours, fonts, tokens) for my build: "
                        promptFocused = true
                    } label: {
                        Label("Debrand a Site", systemImage: "paintpalette")
                    }
                    Button {
                        Haptics.tap()
                        showBrand = true
                    } label: {
                        Label("Set my brand…", systemImage: "tag")
                    }
                    Button {
                        Haptics.tap()
                        agentMode.toggle()
                    } label: {
                        if agentMode {
                            Label("Agent mode: on", systemImage: "checkmark")
                        } else {
                            Label("Agent mode: off", systemImage: "wand.and.rays")
                        }
                    }
                    Button {
                        Haptics.tap()
                        let text = prompt.trimmingCharacters(in: .whitespaces)
                        guard !text.isEmpty else { return }
                        inbox.add(QueuedIdea(text: text, platform: platform, skill: selectedSkillCSV, model: selectedModel, agent: agentMode))
                        prompt = ""
                    } label: {
                        Label("Save idea to inbox", systemImage: "tray.and.arrow.down")
                    }
                    Button {
                        Haptics.tap()
                        showInbox = true
                    } label: {
                        Label(inbox.items.isEmpty ? "Idea inbox" : "Idea inbox · \(inbox.items.count)", systemImage: "tray.full")
                    }
                    Button {
                        Haptics.tap()
                        showRemix = true
                    } label: {
                        Label("Remix an app…", systemImage: "arrow.triangle.merge")
                    }
                } label: {
                    Image(systemName: "plus")
                        .font(.system(size: 21, weight: .semibold))
                        .foregroundStyle(Theme.onHero)
                        .frame(width: 44, height: 44)
                        .contentShape(Rectangle())
                }
                .accessibilityIdentifier("homePlusMenu")

                Spacer()

                Menu {
                    Section("Free models") {
                        ForEach(FreeModels.options, id: \.key) { option in
                            Button {
                                Haptics.tap()
                                selectedModel = option.key
                            } label: {
                                if selectedModel == option.key {
                                    Label(option.name, systemImage: "checkmark")
                                } else {
                                    Text(option.name)
                                }
                            }
                            .accessibilityIdentifier("model-option-\(option.key)")
                        }
                    }
                    if !vm.providers.isEmpty {
                        Section("Your models") {
                            ForEach(vm.providers) { provider in
                                Button {
                                    Haptics.tap()
                                    selectedModel = provider.modelKey
                                } label: {
                                    if selectedModel == provider.modelKey {
                                        Label(provider.name, systemImage: "checkmark")
                                    } else {
                                        Text(provider.name)
                                    }
                                }
                            }
                        }
                    }
                    Section {
                        Button {
                            Haptics.tap()
                            showAddModel = true
                        } label: {
                            Label("Add model…", systemImage: "plus.circle")
                        }
                    }
                } label: {
                    HStack(spacing: 6) {
                        Text(modelLabel)
                            .font(.system(size: 15, weight: .medium))
                            .foregroundStyle(Theme.onHero)
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                        Image(systemName: "chevron.down")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(Theme.heroMuted)
                    }
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
                .accessibilityIdentifier("modelMenu")

                Menu {
                    ForEach(Skills.groups, id: \.self) { group in
                        Section(group) {
                            ForEach(Skills.options.filter { $0.group == group }, id: \.key) { option in
                                Button {
                                    Haptics.tap()
                                    if selectedSkills.contains(option.key) {
                                        selectedSkills.remove(option.key)
                                    } else {
                                        selectedSkills.insert(option.key)
                                    }
                                } label: {
                                    if selectedSkills.contains(option.key) {
                                        Label(Skills.displayName(option), systemImage: "checkmark")
                                    } else {
                                        Text(Skills.displayName(option))
                                    }
                                }
                                .accessibilityIdentifier("skill-option-\(option.key)")
                            }
                        }
                    }
                    if !selectedSkills.isEmpty {
                        Section {
                            Button {
                                Haptics.tap()
                                selectedSkills.removeAll()
                            } label: {
                                Label("Clear skills", systemImage: "xmark.circle")
                            }
                        }
                    }
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "wand.and.stars")
                            .font(.system(size: 17, weight: .semibold))
                            .foregroundStyle(selectedSkills.isEmpty ? Theme.heroMuted : Theme.lime)
                        if !selectedSkills.isEmpty {
                            #if os(macOS)
                            Text(skillSummary)
                                .font(.system(size: 17, weight: .medium))
                                .foregroundStyle(Theme.onHero)
                                .lineLimit(1)
                            #else
                            Text("\(selectedSkills.count)")
                                .font(.system(size: 13, weight: .semibold))
                                .foregroundStyle(Theme.onHero)
                            #endif
                        }
                        Image(systemName: "chevron.down")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(Theme.heroMuted)
                    }
                    .frame(minWidth: 44, minHeight: 44)
                    .contentShape(Rectangle())
                }
                .accessibilityIdentifier("skillMenu")
                .accessibilityValue(selectedSkillCSV ?? "none")

                VoiceButton(voice: voice) { text in
                    prompt = prompt.isEmpty ? text : prompt + " " + text
                }

                Button(action: submit) {
                    ZStack {
                        Circle()
                            .fill(canSubmit ? Theme.lime : Color.white.opacity(0.08))
                            .frame(width: 44, height: 44)
                            .overlay(
                                Circle()
                                    .strokeBorder(canSubmit ? Color.clear : Color.white.opacity(0.12), lineWidth: 1)
                            )
                        if creating {
                            ProgressView().tint(canSubmit ? .black : .white)
                        } else {
                            Image(systemName: "arrow.up")
                                .font(.system(size: 18, weight: .bold))
                                .foregroundStyle(canSubmit ? .black : Theme.heroMuted)
                        }
                    }
                }
                .buttonStyle(PressableButtonStyle())
                .disabled(!canSubmit)
                .accessibilityIdentifier("sendButton")
            }
        }
        .padding(.horizontal, 18)
        .padding(.top, 16)
        .padding(.bottom, 14)
        .background(Theme.panel.opacity(0.94), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .strokeBorder(.white.opacity(0.12), lineWidth: 1)
        )
        .padding(.horizontal, 16)
        .padding(.top, 16)
    }

    private func pasteIntoPrompt() {
        guard let pasted = Clipboard.pasteText()?.trimmingCharacters(in: .whitespacesAndNewlines),
              !pasted.isEmpty else {
            Haptics.error()
            return
        }
        prompt = prompt.isEmpty ? pasted : prompt + " " + pasted
        promptFocused = true
    }

    private var canSubmit: Bool {
        !prompt.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !creating && !selectedPlatformBlocked
    }

    private var modelLabel: String {
        if selectedModel.hasPrefix("custom:") {
            return String(selectedModel.dropFirst("custom:".count))
        }
        return FreeModels.shortName(for: selectedModel)
    }

    private var skillSummary: String {
        if selectedSkills.count == 1, let key = selectedSkills.first, let name = Skills.name(for: key) {
            return name
        }
        return "Skills · \(selectedSkills.count)"
    }

    /// Comma-separated skill keys, in registry order (skill chaining).
    private var selectedSkillCSV: String? {
        guard !selectedSkills.isEmpty else { return nil }
        return Skills.options.map { $0.key }.filter { selectedSkills.contains($0) }.joined(separator: ",")
    }

    private var selectedPlatformBlocked: Bool {
        platform == "mobile" && vm.systemStatus.missingMobileBuilder
    }

    @ViewBuilder
    private var readinessBanner: some View {
        if selectedPlatformBlocked {
            HStack(alignment: .top, spacing: 12) {
                Image(systemName: "iphone.slash")
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(Theme.amber)
                    .frame(width: 28, height: 28)
                    .background(Theme.amber.opacity(0.14), in: Circle())

                VStack(alignment: .leading, spacing: 4) {
                    Text("Set up an iPhone builder")
                        .font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(Theme.textPrimary)
                    Text("Start the Mac worker to compile native iPhone apps with Xcode.")
                        .font(.system(size: 13, weight: .medium))
                        .foregroundStyle(Theme.textSecondary)
                        .fixedSize(horizontal: false, vertical: true)
                }

                Spacer(minLength: 0)
            }
            .padding(14)
            .background(Theme.surface.opacity(0.92), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .strokeBorder(Theme.amber.opacity(0.28), lineWidth: 1)
            )
            .padding(.horizontal, 16)
            .padding(.top, 12)
            .transition(.opacity.combined(with: .move(edge: .top)))
        }
    }

    private func demoRun() {
        guard ProcessInfo.processInfo.arguments.contains("-demo") else { return }
        let phrase = "Build a landing page announcing the release of my short story"
        let words = phrase.split(separator: " ")
        for (i, w) in words.enumerated() {
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.4 + Double(i) * 0.26) {
                prompt = prompt.isEmpty ? String(w) : prompt + " " + w
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.4 + Double(words.count) * 0.26 + 1.1) {
            submit()
        }
    }

    private func submit() {
        let text = prompt.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, !creating, !selectedPlatformBlocked else {
            Haptics.error()
            return
        }
        creating = true
        Haptics.tap()
        Task {
            if let id = await vm.create(prompt: text, platform: platform, model: selectedModel, skill: selectedSkillCSV, agent: agentMode) {
                prompt = ""
                promptFocused = false
                path.append(id)
            } else {
                Haptics.error()
            }
            creating = false
        }
    }

    private func handleDeepLink(_ url: URL) {
        // Delegate to the shared router (also registered at the app root);
        // pending id/home are consumed by the onReceive handlers above.
        DeepLinkRouter.shared.handle(url)
    }
}

// MARK: - Tool connections

private struct ToolConnectionsSheet: View {
    @Environment(\.dismiss) private var dismiss
    let status: SystemStatus
    let onStart: (String) -> Void

    private func label(_ ready: Bool?, missing: String) -> String {
        guard let ready else { return "Unknown" }
        return ready ? "Configured" : missing
    }

    private var connections: [ToolConnection] {
        [
            ToolConnection(
                name: "Free AI",
                detail: "The default free model chain handles builds, edits and repairs.",
                status: label(status.aiGatewayReady, missing: "Needs setup"),
                icon: "sparkles",
                color: status.aiGatewayReady == true ? Theme.green : Theme.amber
            ),
            ToolConnection(
                name: "Daytona",
                detail: "Web previews need a model and a Daytona sandbox.",
                status: label(status.webBuildsReady, missing: "Needs setup"),
                icon: "globe",
                color: status.webBuildsReady == true ? Theme.blue : Theme.amber
            ),
            ToolConnection(
                name: "iPhone builds",
                detail: "Native apps need a model and a Mac worker or Chorus.",
                status: label(status.mobileBuildsReady, missing: "Needs setup"),
                icon: "desktopcomputer",
                color: status.mobileBuildsReady == true ? Theme.green : Theme.amber
            ),
            ToolConnection(
                name: "Groq Voice",
                detail: "Groq transcribes recorded prompts with your server key.",
                status: label(status.voiceReady, missing: "Optional"),
                icon: "waveform",
                color: status.voiceReady == true ? Theme.green : Color(red: 0.80, green: 0.48, blue: 1.00)
            ),
            ToolConnection(
                name: "Free AI Proxy",
                detail: "Generated apps call the keyless proxy for free AI without exposing any key.",
                status: label(status.aiGatewayReady, missing: "Optional"),
                icon: "sparkles",
                color: status.aiGatewayReady == true ? Theme.green : Color(red: 0.22, green: 0.62, blue: 1.00)
            ),
        ]
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    statusPanel

                    VStack(spacing: 10) {
                        ForEach(connections) { connection in
                            connectionRow(connection)
                        }
                    }

                    VStack(spacing: 12) {
                        startButton(title: "Start web build", icon: "globe", platform: "web")
                        startButton(title: "Start iPhone build", icon: "iphone", platform: "mobile")
                    }
                    .padding(.top, 2)
                }
                .padding(.horizontal, 18)
                .padding(.top, 20)
                .padding(.bottom, 26)
            }
            .background(Theme.hero.ignoresSafeArea())
            .navigationTitle("Tool connections")
            .navyToolbarBackground()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Done") { dismiss() }
                        .foregroundStyle(Theme.onHero)
                }
            }
        }
            .darkNavigationChromeWhenAvailable()
            .desktopSheetFrame(width: 640, height: 720)
    }

    private var statusPanel: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top, spacing: 13) {
                Image(systemName: status == .unknown ? "questionmark.circle.fill" : "checkmark.seal.fill")
                    .font(.system(size: 28, weight: .semibold))
                    .foregroundStyle(status == .unknown ? Theme.amber : Theme.green)
                    .frame(width: 40, height: 40)
                    .background((status == .unknown ? Theme.amber : Theme.green).opacity(0.16), in: Circle())

                VStack(alignment: .leading, spacing: 6) {
                    Text(status == .unknown ? "Status unavailable" : "Connected through Convex")
                        .font(.system(size: 22, weight: .bold, design: .serif))
                        .foregroundStyle(Theme.textPrimary)
                    Text(status.buildSummary)
                        .font(.system(size: 15, weight: .medium))
                        .foregroundStyle(Theme.textSecondary)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }

            HStack(spacing: 8) {
                Image(systemName: "lock.shield.fill")
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(Theme.heroMuted)
                Text(AppConfig.convexDeploymentURL.replacingOccurrences(of: "https://", with: ""))
                    .font(.system(size: 13, weight: .semibold, design: .monospaced))
                    .lineLimit(1)
                    .minimumScaleFactor(0.72)
                    .foregroundStyle(Color(red:201/255,green:212/255,blue:234/255))
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 12)
            .frame(height: 38)
            .background(Theme.panel.opacity(0.9), in: Capsule())
            .overlay(Capsule().strokeBorder(Theme.stroke, lineWidth: 1))
        }
        .padding(16)
        .background(Theme.surface.opacity(0.96), in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 24, style: .continuous)
                .strokeBorder(Theme.stroke, lineWidth: 1)
        )
    }

    private func connectionRow(_ connection: ToolConnection) -> some View {
        HStack(spacing: 13) {
            Image(systemName: connection.icon)
                .font(.system(size: 17, weight: .semibold))
                .foregroundStyle(connection.color)
                .frame(width: 38, height: 38)
                .background(connection.color.opacity(0.15), in: Circle())

            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 8) {
                    Text(connection.name)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(Theme.textPrimary)
                    Text(connection.status)
                        .font(.system(size: 11, weight: .bold))
                        .foregroundStyle(connection.color)
                        .padding(.horizontal, 7)
                        .frame(height: 22)
                        .background(connection.color.opacity(0.13), in: Capsule())
                }
                Text(connection.detail)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundStyle(Theme.textSecondary)
                    .fixedSize(horizontal: false, vertical: true)
            }

            Spacer(minLength: 0)
        }
        .padding(14)
        .background(Theme.card.opacity(0.95), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .strokeBorder(Theme.stroke, lineWidth: 1)
        )
    }

    private func startButton(title: String, icon: String, platform: String) -> some View {
        let blocked = platform == "mobile" && status.missingMobileBuilder
        return Button {
            Haptics.tap()
            onStart(platform)
        } label: {
            HStack(spacing: 10) {
                Image(systemName: icon)
                    .font(.system(size: 15, weight: .bold))
                Text(title)
                    .font(.system(size: 16, weight: .bold))
                Spacer(minLength: 0)
                Image(systemName: "arrow.right")
                    .font(.system(size: 14, weight: .bold))
            }
            .foregroundStyle(blocked ? Theme.textSecondary : .black)
            .padding(.horizontal, 16)
            .frame(height: 54)
            .background(blocked ? Theme.surfaceLight.opacity(0.65) : .white, in: Capsule())
            .overlay(
                Capsule()
                    .strokeBorder(blocked ? Theme.amber.opacity(0.28) : .clear, lineWidth: 1)
            )
        }
        .buttonStyle(PressableButtonStyle())
        .disabled(blocked)
        .accessibilityIdentifier("toolConnections-\(platform)")
    }
}

private struct ToolConnection: Identifiable {
    let name: String
    let detail: String
    let status: String
    let icon: String
    let color: Color

    var id: String { name }
}

// MARK: - Left drawer

struct ProjectsDrawer: View {
    @StateObject private var vm = ProjectsViewModel()
    let onSelect: (String) -> Void
    let onNewBuild: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 10) {
                Image("LogoMark")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 24, height: 24)
                Text("Your builds")
                    .font(.system(size: 22, weight: .bold, design: .serif))
                    .foregroundStyle(.white)
            }
            .padding(.horizontal, 20)
            .padding(.top, 16)
            .padding(.bottom, 14)

            Button {
                Haptics.tap()
                onNewBuild()
            } label: {
                HStack(spacing: 12) {
                    Image(systemName: "plus")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundStyle(.black)
                        .frame(width: 32, height: 32)
                        .background(Theme.lime, in: Circle())
                    Text("New build")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(.white)
                    Spacer()
                }
                .padding(.horizontal, 20)
                .padding(.vertical, 8)
                .contentShape(Rectangle())
            }
            .buttonStyle(PressableButtonStyle())

            Rectangle()
                .fill(Color.white.opacity(0.07))
                .frame(height: 1)
                .padding(.horizontal, 20)
                .padding(.vertical, 8)

            if vm.loaded && vm.projects.isEmpty {
                Text("No builds yet.")
                    .font(.system(size: 15))
                    .foregroundStyle(Theme.heroMuted)
                    .padding(20)
            } else {
                ScrollView {
                    LazyVStack(spacing: 2) {
                        ForEach(vm.projects) { project in
                            Button {
                                Haptics.tap()
                                onSelect(project.id)
                            } label: {
                                drawerRow(project)
                            }
                            .buttonStyle(PressableButtonStyle())
                            .accessibilityIdentifier("drawer-\(project.name)")
                            .contextMenu {
                                Button(role: .destructive) {
                                    vm.delete(project)
                                } label: {
                                    Label("Delete build", systemImage: "trash")
                                }
                            }
                        }
                    }
                    .padding(.top, 4)
                    #if os(macOS)
            .padding(.bottom, 46)
#else
            .padding(.bottom, 30)
#endif
                }
            }

            Spacer(minLength: 0)
        }
        .frame(maxHeight: .infinity, alignment: .top)
        .background(
            Theme.hero
                .clipShape(.rect(bottomTrailingRadius: 28, topTrailingRadius: 28))
                .ignoresSafeArea()
                .shadow(color: .black.opacity(0.6), radius: 24, x: 8)
        )
    }

    private func drawerRow(_ project: Project) -> some View {
        HStack(spacing: 12) {
            OrbIcon(seed: project.id, size: 40)
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(project.name)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(Theme.onHero)
                        .lineLimit(1)
                    if project.isMobile {
                        Image(systemName: "iphone")
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundStyle(Theme.lime)
                    }
                }
                HStack(spacing: 6) {
                    Circle().fill(statusColor(project)).frame(width: 6, height: 6)
                    Text(project.isBusy ? (project.statusDetail ?? "Working…") : project.statusLabel)
                        .font(.system(size: 13))
                        .foregroundStyle(Theme.heroMuted)
                        .lineLimit(1)
                }
            }
            Spacer()
            Image(systemName: "chevron.right")
                .font(.system(size: 11, weight: .semibold))
                .foregroundStyle(Theme.heroMuted.opacity(0.7))
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 9)
        .contentShape(Rectangle())
    }

    private func statusColor(_ project: Project) -> Color {
        if project.isLive { return Theme.green }
        if project.isError { return Theme.red }
        return Theme.amber
    }
}

// MARK: - Add model

private struct AddModelSheet: View {
    @ObservedObject var vm: ProjectsViewModel
    @Environment(\.dismiss) private var dismiss

    @State private var name = ""
    @State private var url = ""
    @State private var model = ""
    @State private var keyEnv = ""
    @State private var tier = "balanced"
    @State private var saving = false
    @State private var error: String?

    private var canSave: Bool {
        !name.trimmingCharacters(in: .whitespaces).isEmpty &&
        url.trimmingCharacters(in: .whitespaces).lowercased().hasPrefix("https://") &&
        !model.trimmingCharacters(in: .whitespaces).isEmpty &&
        !saving
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Model") {
                    TextField("Name (shown in the menu)", text: $name)
                    TextField("Endpoint URL (https://…/chat/completions)", text: $url)
                    TextField("Model id (e.g. my-org/my-model)", text: $model)
                }
                Section("Key") {
                    TextField("Approved key name (optional)", text: $keyEnv)
                    Text("Leave blank for a keyless endpoint. For an authenticated model, use a key name already approved for this endpoint by the build service. Never enter the secret itself here.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                Section("Fallback tier") {
                    Picker("Tier", selection: $tier) {
                        Text("Fast").tag("fast")
                        Text("Balanced").tag("balanced")
                        Text("Smart").tag("smart")
                    }
                    .pickerStyle(.segmented)
                }
                if let error {
                    Section { Text(error).foregroundStyle(.red).font(.footnote) }
                }
                if !vm.providers.isEmpty {
                    Section("Connected") {
                        ForEach(vm.providers) { provider in
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(provider.name).font(.system(size: 15, weight: .semibold))
                                    Text(provider.model).font(.footnote).foregroundStyle(.secondary).lineLimit(1)
                                }
                                Spacer()
                                Button(role: .destructive) {
                                    vm.removeProvider(provider)
                                } label: {
                                    Image(systemName: "trash")
                                }
                                .buttonStyle(.borderless)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Add model")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(saving ? "Saving…" : "Save") { save() }.disabled(!canSave)
                }
            }
        }
    }

    private func save() {
        saving = true
        error = nil
        Task {
            let ok = await vm.addProvider(
                name: name.trimmingCharacters(in: .whitespaces),
                url: url.trimmingCharacters(in: .whitespaces),
                model: model.trimmingCharacters(in: .whitespaces),
                keyEnv: keyEnv.trimmingCharacters(in: .whitespaces).uppercased(),
                tier: tier
            )
            saving = false
            if ok { dismiss() } else { error = "Could not save — check the fields and try again." }
        }
    }
}

// MARK: - Brand memory

private struct BrandSheet: View {
    @ObservedObject var vm: ProjectsViewModel
    @Environment(\.dismiss) private var dismiss

    @State private var url = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                if let brand = vm.brand {
                    Section("Current brand") {
                        if let source = brand.source {
                            Text(source).font(.footnote).foregroundStyle(.secondary)
                        }
                        Text(brand.tokens)
                            .font(.system(size: 12, design: .monospaced))
                            .lineLimit(6)
                        Button(role: .destructive) {
                            vm.clearBrand()
                        } label: {
                            Text("Remove brand")
                        }
                    }
                }
                Section("Learn from a URL") {
                    TextField("https://example.com", text: $url)
                    Text("Petrable reads the site's colours, fonts and shapes, then applies them to every app you build.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                if let error {
                    Section { Text(error).foregroundStyle(.red).font(.footnote) }
                }
            }
            .navigationTitle("My brand")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Done") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(busy ? "Learning…" : "Learn") { learn() }
                        .disabled(busy || !url.lowercased().hasPrefix("http"))
                }
            }
        }
    }

    private func learn() {
        busy = true
        error = nil
        Task {
            let ok = await vm.learnBrand(url: url.trimmingCharacters(in: .whitespaces))
            busy = false
            if ok { url = "" } else { error = "Couldn't read that site — check the URL." }
        }
    }
}

// MARK: - Idea inbox

private struct IdeaInboxSheet: View {
    @ObservedObject var inbox: IdeaInbox
    var onBuild: (QueuedIdea) -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Group {
                if inbox.items.isEmpty {
                    VStack(spacing: 12) {
                        Image(systemName: "tray")
                            .font(.system(size: 34))
                            .foregroundStyle(.secondary)
                        Text("No saved ideas")
                            .font(.system(size: 16, weight: .semibold))
                            .foregroundStyle(.secondary)
                        Text("Use “Save idea to inbox” to stash a prompt for later.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 32)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    List {
                        ForEach(inbox.items) { idea in
                            VStack(alignment: .leading, spacing: 4) {
                                Text(idea.text)
                                    .font(.system(size: 15, weight: .semibold))
                                    .lineLimit(2)
                                Text("\(idea.platform) · \(idea.model)")
                                    .font(.footnote)
                                    .foregroundStyle(.secondary)
                            }
                            .contentShape(Rectangle())
                            .onTapGesture { onBuild(idea) }
                        }
                        .onDelete { indexSet in
                            indexSet.map { inbox.items[$0].id }.forEach(inbox.remove)
                        }
                    }
                }
            }
            .navigationTitle("Idea inbox")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Done") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    if !inbox.items.isEmpty {
                        Button("Clear") { inbox.clear() }
                    }
                }
            }
        }
    }
}

private extension View {
    /// Rich, browsable picker list on iOS; default style elsewhere.
    @ViewBuilder func appPickerStyle() -> some View {
        #if os(iOS)
        self.pickerStyle(.navigationLink)
        #else
        self
        #endif
    }
}

// MARK: - Remix

private struct RemixSheet: View {
    @ObservedObject var vm: ProjectsViewModel
    @Environment(\.dismiss) private var dismiss

    @State private var targetId: String?
    @State private var sourceId: String?
    @State private var instruction = ""
    @State private var busy = false
    @State private var error: String?

    private var sortedProjects: [Project] {
        vm.projects.sorted { $0.updatedAt > $1.updatedAt }
    }

    /// Emoji + name + a prompt snippet, so apps with the same name are
    /// still distinguishable ("New App" × many).
    private func appLabel(_ project: Project) -> String {
        let trimmed = project.prompt.trimmingCharacters(in: .whitespacesAndNewlines)
        let snippet = trimmed.isEmpty ? project.statusLabel : String(trimmed.prefix(38))
        return "\(project.emoji) \(project.name) · \(snippet)"
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Into this app (target)") {
                    Picker("Target", selection: $targetId) {
                        Text("Choose…").tag(String?.none)
                        ForEach(sortedProjects) { project in
                            Text(appLabel(project)).tag(String?.some(project.id))
                        }
                    }
                    .appPickerStyle()
                }
                Section("From this app (reference)") {
                    Picker("Reference", selection: $sourceId) {
                        Text("Choose…").tag(String?.none)
                        ForEach(sortedProjects) { project in
                            Text(appLabel(project)).tag(String?.some(project.id))
                        }
                    }
                    .appPickerStyle()
                }
                Section("What to bring across") {
                    TextField("e.g. the calendar view and its styling", text: $instruction, axis: .vertical)
                        .lineLimit(2...4)
                }
                if let error {
                    Section { Text(error).foregroundStyle(.red).font(.footnote) }
                }
            }
            .navigationTitle("Remix")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(busy ? "Remixing…" : "Remix") { run() }
                        .disabled(busy || targetId == nil || sourceId == nil || targetId == sourceId
                                  || instruction.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
    }

    private func run() {
        guard let target = targetId, let source = sourceId else { return }
        busy = true
        error = nil
        Task {
            let ok = await vm.remix(
                targetId: target,
                sourceId: source,
                instruction: instruction.trimmingCharacters(in: .whitespaces)
            )
            busy = false
            if ok { dismiss() } else { error = "Couldn't start the remix — try again." }
        }
    }
}
