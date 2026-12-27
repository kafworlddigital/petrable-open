import Foundation

/// Host-owned, versioned technical knowledge. Loading/searching this guide has
/// no network, model, recording, maintenance or credential side effects.
struct ArgusKnowledge: Codable {
    let schemaVersion: Int
    let appID: String
    let knowledgeVersion: String
    let purpose: String
    let coverageNote: String
    let modelPolicy: String
    let modelKeys: [String]
    let features: [ArgusFeature]
    let tools: [ArgusToolReference]
    let testingCategories: [ArgusTestingCategory]
    let hosts: [ArgusHostReference]

    static func decode(_ data: Data) throws -> ArgusKnowledge {
        guard data.count <= 100 * 1024 else { throw KnowledgeError.invalidManifest }
        let value = try JSONDecoder().decode(Self.self, from: data)
        guard value.schemaVersion == 1, value.appID == "petrable",
              !value.features.isEmpty, !value.tools.isEmpty,
              Set(value.features.map(\.id)).count == value.features.count,
              Set(value.tools.map(\.id)).count == value.tools.count,
              Set(value.hosts.map(\.id)).count == value.hosts.count,
              Set(value.testingCategories.map(\.id)).count == value.testingCategories.count,
              value.tools.allSatisfy({ tool in
                  tool.referenceURL != nil && !tool.categoryIDs.isEmpty &&
                  tool.categoryIDs.allSatisfy { id in value.testingCategories.contains { $0.id == id } }
              }),
              value.features.allSatisfy({ !$0.id.isEmpty && !$0.steps.isEmpty && !$0.sourceEvidence.hasPrefix("/") })
        else { throw KnowledgeError.invalidManifest }
        return value
    }

    static func bundled() -> Result<ArgusKnowledge, Error> {
        Result {
            guard let url = Bundle.main.url(forResource: "petrable-knowledge", withExtension: "json")
            else { throw KnowledgeError.missingManifest }
            return try decode(Data(contentsOf: url))
        }
    }

    func matchingFeatures(_ query: String) -> [ArgusFeature] {
        features.filter { ArgusSearch.matches(query, text: $0.searchText) }
    }

    func matchingTools(_ query: String, surface: ArgusToolSurface = .all) -> [ArgusToolReference] {
        tools.filter { surface.includes($0) && ArgusSearch.matches(query, text: $0.searchText) }
    }

    enum KnowledgeError: LocalizedError {
        case missingManifest, invalidManifest
        var errorDescription: String? {
            "The bundled app guide is unavailable. Your existing projects and tools are unchanged."
        }
    }
}

struct ArgusFeature: Codable, Identifiable {
    let id: String
    let title: String
    let screen: String
    let summary: String
    let steps: [String]
    let effect: String
    let permission: String
    let aliases: [String]
    let sourceEvidence: String
    let runtimeVerified: Bool

    var searchText: String {
        ([title, screen, summary, effect] + aliases + steps).joined(separator: " ")
    }
}

struct ArgusToolReference: Codable, Identifiable {
    let id: String
    let title: String
    let purpose: String
    let platforms: [String]
    let categoryIDs: [Int]
    let url: String
    let cost: String
    let status: String

    private static let officialHosts: Set<String> = [
        "developer.chrome.com", "developer.android.com", "source.android.com", "developers.google.com", "developer.apple.com",
        "perfetto.dev", "firebase.google.com", "mas.owasp.org", "www.zaproxy.org", "portswigger.net",
        "nmap.org", "github.com", "mobsf.github.io", "frida.re", "www.mitmproxy.org", "mitmproxy.org",
        "www.wireshark.org", "google.github.io", "semgrep.dev", "trivy.dev", "inspect.aisi.org.uk",
        "www.tensorflow.org", "psychopy.org", "www.psychopy.org", "docs.scipy.org", "www.cvat.ai",
        "web-platform-tests.org", "www.w3.org", "playwright.dev", "appium.io", "docs.pact.io",
        "schemathesis.readthedocs.io", "docs.pytest.org", "hypothesis.readthedocs.io", "stryker-mutator.io",
        "docs.cocotb.org", "www.quality-ai.com", "tools.quality-ai.com", "www.datagaps.com",
        "www.synthesized.io", "saucelabs.com", "www.testmuai.com", "www.testbirds.com", "www.keysight.com",
        "leapwork.com", "www.leapwork.com", "www.tricentis.com", "www.accelq.com", "learn.microsoft.com",
        "docs.opencv.org", "rizin.re"
    ]

    var referenceURL: URL? {
        guard let parts = URLComponents(string: url), parts.scheme == "https",
              let host = parts.host, Self.officialHosts.contains(host.lowercased()),
              parts.user == nil, parts.password == nil,
              parts.port == nil || parts.port == 443
        else { return nil }
        return parts.url
    }

    var searchText: String { ([title, purpose, cost] + platforms).joined(separator: " ") }
}

struct ArgusTestingCategory: Codable, Identifiable {
    let id: Int
    let title: String
    let family: String
}

struct ArgusHostReference: Codable, Identifiable {
    let id: String
    let title: String
    let purpose: String
    let stage: String
    let asOf: String
}

enum ArgusToolSurface: String, CaseIterable, Identifiable {
    case all = "All surfaces", apple = "Apple", android = "Android", chrome = "Chrome / web"
    case xr = "AR / VR", research = "Research", security = "Security"
    var id: String { rawValue }

    func includes(_ tool: ArgusToolReference) -> Bool {
        let tags = tool.platforms.map { $0.lowercased() }
        switch self {
        case .all: return true
        case .apple: return tags.contains { ["apple", "ios", "ipados", "macos", "visionos"].contains($0) }
        case .android: return tags.contains("android")
        case .chrome: return tags.contains { ["chrome", "web", "browser"].contains($0) }
        case .xr: return tags.contains { ["xr", "ar", "vr", "visionos", "webxr", "openxr"].contains($0) }
        case .research: return tags.contains("research")
        case .security: return tool.categoryIDs.contains { (40...54).contains($0) }
        }
    }
}

enum ArgusSearch {
    private static func tokens(_ text: String) -> [String] {
        text.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "en_GB"))
            .components(separatedBy: CharacterSet.alphanumerics.inverted).filter { !$0.isEmpty }
    }

    static func matches(_ query: String, text: String) -> Bool {
        let needle = tokens(query)
        let haystack = tokens(text)
        return needle.allSatisfy { term in haystack.contains { $0.hasPrefix(term) } }
    }
}
