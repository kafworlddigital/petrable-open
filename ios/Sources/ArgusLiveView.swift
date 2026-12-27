import SwiftUI

struct ArgusLiveView: View {
    let knowledge: ArgusKnowledge
    var feature: ArgusFeature?
    @AppStorage("argusFreeAdviser") private var adviserID = ArgusFreeAdviser.longcat.rawValue
    @AppStorage("argusPendingHelp") private var pendingData = Data()
    @AppStorage("argusLastHelp") private var answerData = Data()
    @AppStorage("argusLastRejectedHelp") private var rejectedJobID = ""
    @State private var question = ArgusHelpQuestion.feature
    @State private var connected = false
    @State private var busy = false
    @State private var message = "Connect to check the existing private Argus host."
    @State private var client: ArgusLiveClient?

    private var pending: ArgusPendingHelp? { try? JSONDecoder().decode(ArgusPendingHelp.self, from: pendingData) }
    private var answer: ArgusHelpAnswer? { try? JSONDecoder().decode(ArgusHelpAnswer.self, from: answerData) }
    private var adviser: ArgusFreeAdviser { ArgusFreeAdviser(rawValue: adviserID) ?? .longcat }

    var body: some View {
        List {
            #if DEBUG
            if ProcessInfo.processInfo.environment["PETRABLE_ARGUS_FIXTURE"] == "1" {
                Text("Cloud test build · not an installed release")
                    .font(.caption.weight(.semibold))
            }
            #endif
            Section {
                HStack {
                    Label(connected ? "Argus connected" : "Argus disconnected", systemImage: connected ? "checkmark.circle" : "network.slash")
                        .accessibilityIdentifier("argusLiveStatus")
                    Spacer()
                    Button("Connect") { Task { await connect() } }
                        .disabled(busy).accessibilityIdentifier("argusConnect")
                }
                Text(message).font(.caption).foregroundStyle(Theme.textSecondary).lineLimit(2)
            }
            Section(feature?.title ?? "Petrable help") {
                Picker("Free adviser", selection: $adviserID) {
                    ForEach(ArgusFreeAdviser.allCases) { Text($0.title).tag($0.rawValue) }
                }.disabled(busy || pending != nil).accessibilityIdentifier("argusAdviser")
                Picker("Question", selection: $question) {
                    ForEach(ArgusHelpQuestion.allCases) { Text($0.title).tag($0) }
                }.disabled(busy || pending != nil)
                if pending != nil {
                    Button("Resume saved request") { Task { await ask() } }
                        .disabled(busy || !connected).accessibilityIdentifier("argusResume")
                } else {
                    Button("Ask \(adviser.title)") { Task { await ask() } }
                        .disabled(busy || !connected).accessibilityIdentifier("argusAsk")
                }
                if busy { ProgressView("Checking Argus…") }
            }
            if let answer {
                Section("Saved answer") {
                    Text(answer.answer).lineLimit(4).accessibilityIdentifier("argusLiveAnswer")
                    NavigationLink("Read full answer") {
                        List {
                            Section { Text(answer.answer).textSelection(.enabled) }
                            Section("Model and verification") {
                                Text(answer.model)
                                Text(answer.checked).font(.caption)
                                Text("Guidance only. No source change, test, installation or action was performed.")
                            }.foregroundStyle(Theme.textSecondary)
                        }
                        .petrableWorkspaceCanvas()
                        .navigationTitle("Argus answer")
                        .navyToolbarBackground()
                        .darkNavigationChromeWhenAvailable()
                    }.accessibilityIdentifier("argusFullAnswer")
                }
            }
            Section {
                DisclosureGroup("Privacy and connection details") {
                    Text("The Mac and existing private network must be online. Your projects remain usable when Argus is offline.")
                    Text(message)
                    Text("Sends this feature's bundled technical guide. The existing Argus host also supplies its filtered technical catalogue. No project, prompt, brand, contact or account records are included. Current prices and the exact model are checked on every call; a failed check stops the request.")
                }.font(.subheadline).accessibilityIdentifier("argusPrivacyDetails")
                DisclosureGroup("About updates") {
                    Text("Source updates go through private GitHub checks and feature-preservation checks. An answer here does not install an update. Device installation still needs the existing Mac connection.")
                }.font(.subheadline)
            }
        }
        .petrableWorkspaceCanvas()
        .navigationTitle("Live Argus")
        .navyToolbarBackground()
        .darkNavigationChromeWhenAvailable()
        .accessibilityIdentifier("argusLiveView")
    }

    @MainActor private func connect() async {
        busy = true
        defer { busy = false }
        do {
            let connection: ArgusLiveClient
            #if DEBUG
            if ProcessInfo.processInfo.environment["PETRABLE_ARGUS_FIXTURE"] == "1" {
                connection = try ArgusFixtureTransport.client()
            } else { connection = try configuredClient() }
            #else
            connection = try configuredClient()
            #endif
            _ = try await connection.status()
            client = connection
            connected = true
            message = "Connected. Questions use the named free adviser."
        } catch {
            connected = false
            message = (error as? ArgusConnectionError)?.localizedDescription ?? ArgusConnectionError.unavailable.localizedDescription
        }
    }

    private func configuredClient() throws -> ArgusLiveClient {
        let raw = Bundle.main.object(forInfoDictionaryKey: "PetrableArgusBaseURL") as? String ?? ""
        return try ArgusLiveClient(base: ArgusLiveClient.validatedBase(raw))
    }

    @MainActor private func ask() async {
        guard !busy, let client, connected else { return }
        busy = true
        defer { busy = false }
        do {
            var saved = pending ?? ArgusPendingHelp(payload: ArgusHelpRequest(knowledge: knowledge, feature: feature, question: question, adviser: adviser))
            // Freeze the exact request BEFORE network access. A timeout/reload
            // resumes this key and payload rather than starting a second call.
            pendingData = try JSONEncoder().encode(saved)
            var job = try await client.submit(saved)
            guard job.kind == "ask", job.target == "petrable" else { throw ArgusConnectionError.unverified }
            saved.jobID = job.id
            pendingData = try JSONEncoder().encode(saved)
            for _ in 0..<9 {
                if ["succeeded", "failed", "blocked", "interrupted"].contains(job.status) { break }
                try await Task.sleep(nanoseconds: 5_000_000_000)
                job = try await client.job(job.id)
            }
            if ["failed", "blocked", "interrupted"].contains(job.status) {
                pendingData = Data()
                throw ArgusConnectionError.stopped
            }
            guard job.status == "succeeded" else { throw ArgusConnectionError.pending }
            let verified: ArgusHelpAnswer
            do { verified = try job.verifiedAnswer(for: saved) }
            catch {
                // Terminal evidence cannot become fresh through Resume. Keep a
                // small failure reference and unlock a deliberate new question;
                // retain indeterminate requests above for idempotent recovery.
                rejectedJobID = job.id
                pendingData = Data()
                throw error
            }
            answerData = try JSONEncoder().encode(verified)
            pendingData = Data()
            message = "Free model verified. Your answer is saved."
        } catch {
            message = (error as? ArgusConnectionError)?.localizedDescription ?? ArgusConnectionError.unavailable.localizedDescription
        }
    }
}
