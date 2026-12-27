# Building Petrable

## Browser edition

Open `portable/Petrable.html` directly for the offline demonstration. Follow the [local AI instructions](README.md#run-local-ai) for generation. The portable server binds to an ephemeral port on 127.0.0.1, checks request origins and accepts one build at a time. It talks only to Ollama on the same computer. The server does not install or start models. The model is distributed separately under its own terms.

The quick colour and headline controls make deterministic edits. The public demo replays a captured model edit on the included shop. The local AI button calls the model. The code editor and undo are available in both modes. An undo restores source, so transient page state such as the contents of the bag starts over.

The preview runs generated JavaScript. Review the code before opening exports or hosting them. Use only non-sensitive data. A valid document and a successful render cannot guarantee that a model implements every requirement.

## Apple projects

On a Mac with Xcode, XcodeGen and an installed iOS simulator, run these commands in a fresh clone.

```sh
cd ios
cp -n AppConfig.example.swift Sources/AppConfig.swift
xcodegen generate
open Forge.xcodeproj
```

Choose **Forge** and an iPhone simulator for iOS, or **KeithableMac** and My Mac for macOS. For an unsigned local Mac build from the same folder, run the following.

```sh
xcodebuild -project Forge.xcodeproj -scheme KeithableMac -configuration Release -destination 'generic/platform=macOS' CODE_SIGNING_ALLOWED=NO build
```

The template has a non-routable placeholder. Try **Demo Toolkit → Catch a regression**. Apply the discount, turn on corrected behaviour and apply it again. The exercise deliberately shows £60 first and £80 after correction. Reset restores £100. Run the **OfflineQAToolkitUITest** class for the six offline cases. Other live tours may create cloud resources. Choose your own bundle identifiers and signing details before running on a physical device.

### Optional backend

The Apple project includes the original single-user backend for development. It is independent of the portable server. It does **not** include a hosted account, a publicly accessible AI service, native build workers or a configured live adviser.

Keep this backend private. The project, proxy and integration endpoints were designed for one operator and lack multi-user access controls. Do not expose a deployment or attach secrets until you have added authentication, per-user authorisation, quotas and appropriate isolation. Review generated code before running it. Never put API keys in Swift files or generated websites. Use your own private configuration for any development deployment.

The server checks its configuration without making a paid probe. The switcher maps menu choices to provider preferences. A label cannot guarantee the exact model or price a provider will serve. Only supply free-only credentials. The hosted integrations may impose quotas, charge for infrastructure or require separate accounts. OpenRouter accepts explicit free model IDs. Cerebras is off unless the operator verifies a hard no-spend account and sets `PETRABLE_CEREBRAS_FREE_ONLY=true`. Voice uses Groq only.

| Path | Attempt limit when alternatives exist | Total time per model request |
| --- | --- | --- |
| Fast build | 30 seconds | 180 seconds |
| Balanced build | 60 seconds | 180 seconds |
| Smart build | 90 seconds | 180 seconds |
| Generated app text chat | 15 seconds | 55 seconds |

A single remaining configuration at the start of a build gets up to 120 seconds. The smaller token retry shares its original deadline. Optional review and sandbox startup are separate steps. A web edit is saved as live only after the preview returns the expected HTML.

## Regression tests

Node 24 or newer and Swift are required for the full portable suite. From the repository root in a POSIX shell, run the following.

```sh
npm ci --prefix backend --ignore-scripts --no-audit --no-fund
backend/node_modules/.bin/tsc --noEmit -p backend/convex
node scripts/check-petrable-preservation.mjs
export PETRABLE_DEMO_FIXTURES="$(mktemp -d)"
swiftc ios/Sources/DemoScenario.swift tests/SwiftDemoContract/main.swift -o "$PETRABLE_DEMO_FIXTURES/contract"
"$PETRABLE_DEMO_FIXTURES/contract"
node --test tests/*.test.mjs
```

The standalone tests run without Swift or an npm install using `node --test tests/portable.test.mjs`. For the browser checks, make Playwright, Chromium and WebKit available and run `node --test tests/portable.browser.mjs`. Set `CHROME_CHANNEL=chrome` to use installed Chrome.

The release checks exercised local Qwen builds, Chrome and WebKit, native macOS compilation and six iPhone simulator cases on iOS 26.5. Hosted provider timeouts, malformed output, web uploads and rollback used controlled substitutes. Physical-device signing, production hosting and live third-party accounts were outside these checks.

