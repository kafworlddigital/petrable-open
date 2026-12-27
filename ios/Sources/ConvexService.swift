import Combine
import ConvexMobile
import Foundation

final class ConvexService {
    static let shared = ConvexService()
    let client: ConvexClient

    private init() {
        client = ConvexClient(deploymentUrl: AppConfig.convexDeploymentURL)
    }
}

@MainActor
final class ProjectsViewModel: ObservableObject {
    @Published var projects: [Project] = []
    @Published var providers: [Provider] = []
    @Published var brand: Brand?
    @Published var systemStatus = SystemStatus.unknown
    @Published var loaded = false
    @Published var connectionError: String?
    private var cancellables = Set<AnyCancellable>()

    init() {
        let client = ConvexService.shared.client

        client
            .subscribe(to: "providers:list", yielding: [Provider].self)
            .replaceError(with: [])
            .receive(on: DispatchQueue.main)
            .sink { [weak self] in self?.providers = $0 }
            .store(in: &cancellables)

        client
            .subscribe(to: "brand:get", yielding: Brand?.self)
            .replaceError(with: nil)
            .receive(on: DispatchQueue.main)
            .sink { [weak self] in self?.brand = $0 }
            .store(in: &cancellables)

        client
            .subscribe(to: "projects:list", yielding: [Project].self)
            .receive(on: DispatchQueue.main)
            .sink(receiveCompletion: { [weak self] completion in
                if case .failure = completion {
                    self?.connectionError = "The build service could not be reached. Offline exercises remain available in Demo Toolkit."
                    self?.loaded = true
                }
            }, receiveValue: { [weak self] projects in
                self?.projects = projects
                self?.loaded = true
                self?.connectionError = nil
            })
            .store(in: &cancellables)

        client
            .subscribe(to: "system:status", yielding: SystemStatus.self)
            .replaceError(with: .unknown)
            .receive(on: DispatchQueue.main)
            .sink { [weak self] status in
                self?.systemStatus = status
            }
            .store(in: &cancellables)
    }

    func create(prompt: String, platform: String, model: String, skill: String? = nil, agent: Bool = false) async -> String? {
        do {
            let id: String = try await ConvexService.shared.client
                .mutation("projects:create", with: [
                    "prompt": prompt, "platform": platform, "model": model,
                    "skill": skill ?? "", "agent": agent,
                ])
            return id
        } catch {
            print("Forge: create failed: \(error)")
            return nil
        }
    }

    func delete(_ project: Project) {
        Task {
            do {
                try await ConvexService.shared.client
                    .mutation("projects:remove", with: ["id": project.id])
            } catch {
                print("Forge: delete failed: \(error)")
            }
        }
    }

    func remix(targetId: String, sourceId: String, instruction: String) async -> Bool {
        do {
            try await ConvexService.shared.client.action("builder:remix", with: [
                "targetId": targetId, "sourceId": sourceId, "instruction": instruction,
            ])
            return true
        } catch {
            print("Forge: remix failed: \(error)")
            return false
        }
    }

    func addProvider(name: String, url: String, model: String, keyEnv: String, tier: String) async -> Bool {
        do {
            let _: String = try await ConvexService.shared.client
                .mutation("providers:add", with: [
                    "name": name, "url": url, "model": model, "keyEnv": keyEnv, "tier": tier,
                ])
            return true
        } catch {
            print("Forge: addProvider failed: \(error)")
            return false
        }
    }

    func removeProvider(_ provider: Provider) {
        Task {
            try? await ConvexService.shared.client
                .mutation("providers:remove", with: ["id": provider.id])
        }
    }

    func learnBrand(url: String) async -> Bool {
        do {
            let _: BrandLearned = try await ConvexService.shared.client
                .action("brand:learn", with: ["url": url])
            return true
        } catch {
            print("Forge: learnBrand failed: \(error)")
            return false
        }
    }

    func clearBrand() {
        Task {
            try? await ConvexService.shared.client.mutation("brand:clear")
        }
    }
}

@MainActor
final class ProjectViewModel: ObservableObject {
    @Published var project: Project?
    @Published var messages: [Message] = []
    @Published var files: [ProjectFile] = []
    @Published var versions: [Version] = []
    let projectId: String
    private var cancellables = Set<AnyCancellable>()

    init(projectId: String) {
        self.projectId = projectId
        let client = ConvexService.shared.client

        client
            .subscribe(to: "projects:get", with: ["id": projectId], yielding: Project?.self)
            .replaceError(with: nil)
            .receive(on: DispatchQueue.main)
            .sink { [weak self] in self?.project = $0 }
            .store(in: &cancellables)

        client
            .subscribe(to: "messages:list", with: ["projectId": projectId], yielding: [Message].self)
            .replaceError(with: [])
            .receive(on: DispatchQueue.main)
            .sink { [weak self] in self?.messages = $0 }
            .store(in: &cancellables)

        client
            .subscribe(to: "files:list", with: ["projectId": projectId], yielding: [ProjectFile].self)
            .replaceError(with: [])
            .receive(on: DispatchQueue.main)
            .sink { [weak self] in self?.files = $0 }
            .store(in: &cancellables)

        client
            .subscribe(to: "versions:list", with: ["projectId": projectId], yielding: [Version].self)
            .replaceError(with: [])
            .receive(on: DispatchQueue.main)
            .sink { [weak self] in self?.versions = $0 }
            .store(in: &cancellables)
    }

    func revert(to version: Version) {
        Task {
            try? await ConvexService.shared.client
                .mutation("versions:revert", with: ["versionId": version.id])
        }
    }

    func send(_ text: String) async -> Bool {
        do {
            try await ConvexService.shared.client
                .mutation("messages:send", with: ["projectId": projectId, "content": text])
            return true
        } catch {
            print("Forge: send failed: \(error)")
            return false
        }
    }

    func setModel(_ model: String) {
        Task {
            try? await ConvexService.shared.client
                .mutation("projects:setModel", with: ["id": projectId, "model": model])
        }
    }

    /// Wakes the sandbox if it auto-stopped while the project sat idle.
    func wake() {
        Task {
            try? await ConvexService.shared.client
                .mutation("projects:wake", with: ["id": projectId])
        }
    }

    func retry() {
        Task {
            try? await ConvexService.shared.client
                .mutation("projects:retry", with: ["id": projectId])
        }
    }
}
