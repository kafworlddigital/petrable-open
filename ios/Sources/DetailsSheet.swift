import SwiftUI

/// "Details" for a build: the generated files, tap into any to read the code.
struct DetailsSheet: View {
    @ObservedObject var vm: ProjectViewModel
    @State private var showHistory = false

    var body: some View {
        NavigationStack {
            ZStack {
                Theme.bg.ignoresSafeArea()
                VStack(spacing: 0) {
                    Picker("", selection: $showHistory) {
                        Text("Files").tag(false)
                        Text("History").tag(true)
                    }
                    .pickerStyle(.segmented)
                    .padding(.horizontal, 16)
                    .padding(.top, 8)

                    if showHistory {
                        historyList
                    } else {
                        filesList
                    }
                }
            }
            .navigationTitle(vm.project.map { "\($0.name) · Build" } ?? "Build")
            .navyToolbarBackground()
            .darkNavigationChromeWhenAvailable()
        }
        .desktopSheetFrame()
        .preferredColorScheme(.dark)
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
    }

    private var filesList: some View {
        Group {
            if vm.files.isEmpty {
                VStack(spacing: 12) {
                    Image(systemName: "doc.text")
                        .font(.system(size: 34))
                        .foregroundStyle(Theme.textSecondary)
                    Text("No files yet")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(Theme.textSecondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                ScrollView {
                    VStack(spacing: 10) {
                        ForEach(vm.files) { file in
                            NavigationLink {
                                CodeDetailView(file: file)
                            } label: {
                                fileRow(file)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(16)
                }
            }
        }
    }

    private var historyList: some View {
        Group {
            if vm.versions.isEmpty {
                VStack(spacing: 12) {
                    Image(systemName: "clock.arrow.circlepath")
                        .font(.system(size: 34))
                        .foregroundStyle(Theme.textSecondary)
                    Text("No versions yet")
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundStyle(Theme.textSecondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
                ScrollView {
                    VStack(spacing: 10) {
                        Text("Restores saved source files. Rebuild to update the preview or installed app.")
                            .font(.footnote)
                            .foregroundStyle(Theme.textSecondary)
                        ForEach(vm.versions) { version in
                            versionRow(version)
                        }
                    }
                    .padding(16)
                }
            }
        }
    }

    private func versionRow(_ version: Version) -> some View {
        HStack(spacing: 12) {
            Image(systemName: "clock.arrow.circlepath")
                .font(.system(size: 15))
                .foregroundStyle(Theme.lime)
                .frame(width: 38, height: 38)
                .background(Theme.lime.opacity(0.13), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            VStack(alignment: .leading, spacing: 3) {
                Text("Version \(version.version)")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(Theme.textPrimary)
                Text("\(version.date.formatted(date: .abbreviated, time: .shortened)) · \(version.fileCount) files")
                    .font(.system(size: 12))
                    .foregroundStyle(Theme.textSecondary)
            }
            Spacer()
            Button {
                Haptics.tap()
                vm.revert(to: version)
            } label: {
                Text("Restore source")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(Theme.blue)
                    .padding(.horizontal, 12)
                    .padding(.vertical, 7)
                    .background(Theme.blue.opacity(0.14), in: Capsule())
            }
            .buttonStyle(.plain)
        }
        .padding(12)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private func fileRow(_ file: ProjectFile) -> some View {
        HStack(spacing: 12) {
            Image(systemName: "doc.text.fill")
                .font(.system(size: 15))
                .foregroundStyle(Theme.blue)
                .frame(width: 38, height: 38)
                .background(Theme.blue.opacity(0.13), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            VStack(alignment: .leading, spacing: 3) {
                Text(file.path)
                    .font(.system(size: 15, weight: .semibold, design: .monospaced))
                    .foregroundStyle(Theme.textPrimary)
                    .lineLimit(1)
                Text("\(file.language) · \(file.lineCount) lines")
                    .font(.system(size: 12))
                    .foregroundStyle(Theme.textSecondary)
            }
            Spacer()
            Image(systemName: "chevron.right")
                .font(.system(size: 12, weight: .bold))
                .foregroundStyle(Theme.textSecondary.opacity(0.6))
        }
        .padding(12)
        .background(Theme.surface, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }
}

struct CodeDetailView: View {
    let file: ProjectFile

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()
            ScrollView([.vertical, .horizontal]) {
                Text(file.content)
                    .font(.system(size: 12, design: .monospaced))
                    .foregroundStyle(Theme.textPrimary.opacity(0.9))
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(16)
                    .textSelection(.enabled)
            }
        }
        .navigationTitle(file.path)
        .darkNavigationChromeWhenAvailable()
    }
}
