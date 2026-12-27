import Foundation

/// TEMPLATE — copy this file to `ios/Sources/AppConfig.swift` (which is
/// ignored by Git). The sample uses an offline placeholder. Configure your
/// own deployment using the Info.plist keys below.
enum AppConfig {
    /// Your Convex deployment URL (CONVEX_URL in backend/.env.local after
    /// running `npx convex dev --once`). Looks like
    /// "https://your-deployment.convex.cloud".
    static let convexDeploymentURL = value(
        for: "PetrableConvexDeploymentURL",
        fallback: "https://petrable.invalid"
    )

    /// Shown in the home-screen greeting: "Got an idea, <name>?"
    static let userName = value(for: "PetrableUserName", fallback: "Builder")

    private static func value(for key: String, fallback: String) -> String {
        guard let configured = Bundle.main.object(forInfoDictionaryKey: key) as? String else {
            return fallback
        }
        let trimmed = configured.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? fallback : trimmed
    }
}
