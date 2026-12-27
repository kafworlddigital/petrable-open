import Foundation
import Combine

struct Project: Decodable, Identifiable, Equatable {
    let id: String
    let creationTime: Double
    let name: String
    let emoji: String
    let prompt: String
    let status: String
    let statusDetail: String?
    let platform: String?
    let model: String?
    let sandboxId: String?
    let previewUrl: String?
    let appUrl: String?
    let installUrl: String?
    let version: Double
    let error: String?
    let updatedAt: Double

    enum CodingKeys: String, CodingKey {
        case id = "_id"
        case creationTime = "_creationTime"
        case name, emoji, prompt, status, statusDetail, platform, model, sandboxId
        case previewUrl, appUrl, installUrl, version, error, updatedAt
    }

    static let busyStatuses: Set<String> = [
        "queued", "generating", "sandbox", "uploading", "starting", "waking",
        "updating", "building", "signing", "mac_queued", "mac_building",
    ]

    var isBusy: Bool { Project.busyStatuses.contains(status) }
    var isLive: Bool { status == "live" }
    var isError: Bool { status == "error" }
    var isMobile: Bool { platform == "mobile" }

    var statusLabel: String {
        switch status {
        case "live": return "Live"
        case "error": return "Failed"
        case "queued": return "Queued"
        case "generating": return "Generating"
        case "sandbox": return "Sandbox"
        case "uploading": return "Uploading"
        case "starting": return "Starting"
        case "waking": return "Waking"
        case "updating": return "Updating"
        case "building": return "Building"
        case "signing": return "Signing"
        case "mac_queued": return "Queued for Mac"
        case "mac_building": return "Building on Mac"
        default: return status.capitalized
        }
    }

    /// 0-based build step for the progress indicator, out of `buildStepCount`.
    var buildStep: Int {
        switch status {
        case "queued": return 0
        case "generating", "updating": return 1
        case "sandbox", "waking": return 2
        case "uploading": return 3
        case "starting", "mac_queued", "mac_building": return 4
        default: return 0
        }
    }
    static let buildStepCount = 5
}

struct Message: Decodable, Identifiable, Equatable {
    let id: String
    let creationTime: Double
    let role: String
    let content: String

    enum CodingKeys: String, CodingKey {
        case id = "_id"
        case creationTime = "_creationTime"
        case role, content
    }
}

/// A prompt saved locally to build later (offline idea inbox).
struct QueuedIdea: Codable, Identifiable, Equatable {
    var id = UUID()
    var text: String
    var platform: String
    var skill: String?
    var model: String
    var agent: Bool
    var createdAt = Date()
}

@MainActor
final class IdeaInbox: ObservableObject {
    static let shared = IdeaInbox()
    @Published var items: [QueuedIdea] = []
    private let key = "petrable.ideaInbox"

    init() {
        if let data = UserDefaults.standard.data(forKey: key),
           let saved = try? JSONDecoder().decode([QueuedIdea].self, from: data) {
            items = saved
        }
    }

    func add(_ idea: QueuedIdea) {
        items.insert(idea, at: 0)
        save()
    }

    func remove(id: UUID) {
        items.removeAll { $0.id == id }
        save()
    }

    func clear() {
        items = []
        save()
    }

    private func save() {
        if let data = try? JSONEncoder().encode(items) {
            UserDefaults.standard.set(data, forKey: key)
        }
    }
}

/// A saved snapshot in a project's version history (mirrors convex/versions.ts).
struct Version: Decodable, Identifiable, Equatable {
    let id: String
    let version: Int
    let createdAt: Double
    let fileCount: Int

    enum CodingKeys: String, CodingKey {
        case id = "_id"
        case version, createdAt, fileCount
    }

    var date: Date { Date(timeIntervalSince1970: createdAt / 1000) }
}

struct ProjectFile: Decodable, Identifiable, Equatable {
    let id: String
    let path: String
    let content: String

    enum CodingKeys: String, CodingKey {
        case id = "_id"
        case path, content
    }

    var lineCount: Int { content.components(separatedBy: "\n").count }

    var language: String {
        switch (path as NSString).pathExtension.lowercased() {
        case "html": return "HTML"
        case "js": return "JavaScript"
        case "css": return "CSS"
        case "json": return "JSON"
        case "md": return "Markdown"
        default: return "Text"
        }
    }
}

/// House brand learned from a URL (mirrors convex/brand.ts).
struct Brand: Decodable, Equatable {
    let tokens: String
    let source: String?
    let updatedAt: Double
}

struct BrandLearned: Decodable, Equatable {
    let tokens: String
}

/// Result of pushing a project to GitHub (mirrors convex/github.ts).
struct GitHubSyncResult: Decodable, Equatable {
    let url: String
    let repo: String
    let files: Int
}

/// A user-added model provider (mirrors convex/providers.ts). The API key
/// lives server-side in the env var named by `keyEnv`; the app never holds it.
struct Provider: Decodable, Identifiable, Equatable {
    let id: String
    let creationTime: Double
    let name: String
    let url: String
    let model: String
    let keyEnv: String
    let tier: String

    enum CodingKeys: String, CodingKey {
        case id = "_id"
        case creationTime = "_creationTime"
        case name, url, model, keyEnv, tier
    }

    /// Model-menu key the project stores for this provider.
    var modelKey: String { "custom:\(name)" }
}

struct SystemStatus: Decodable, Equatable {
    let webBuildsReady: Bool?
    let mobileBuildsReady: Bool?
    let voiceReady: Bool?
    let aiGatewayReady: Bool?

    static let unknown = SystemStatus(
        webBuildsReady: nil,
        mobileBuildsReady: nil,
        voiceReady: nil,
        aiGatewayReady: nil
    )

    // If only the default model is missing, a custom provider may still work.
    var missingMobileBuilder: Bool { aiGatewayReady == true && mobileBuildsReady == false }

    var buildSummary: String {
        guard let webBuildsReady, let mobileBuildsReady else {
            return "Petrable has not received the server settings. Check your connection."
        }
        if webBuildsReady && mobileBuildsReady { return "Web and iPhone builds are configured." }
        if webBuildsReady { return "Web builds are configured. Set up an iPhone builder for native apps." }
        if mobileBuildsReady { return "iPhone builds are configured. Connect Daytona for web previews." }
        if aiGatewayReady == true { return "Connect Daytona for websites or an iPhone builder for native apps." }
        return "Check the default free model or choose a custom provider in the composer."
    }
}
