# Building Petrable

## Generative browser edition

From the project root, build the optional site with Node 24 or newer.

```sh
npm ci --prefix portable/ai --ignore-scripts
npm run bundle
npm run build:ai
```

Serve `dist` with a static HTTP server and visit `/ai/` on localhost. For other hosts use HTTPS. Serve .mjs as JavaScript and .wasm as application/wasm. The build copies the version-locked wllama runtime, compatibility build and notices into the output. The offline builder keeps its original network policy.

The first AI submission fetches the publisher’s immutable LFM2.5-350M Q4_K_M revision from Hugging Face. This file request contains no prompt. The browser verifies the download using the pinned integrity value and tries to store it in Cache Storage. Clearing site data removes the cached model. Hosting the code does not host an inference API. The model uses WebAssembly on the visitor’s device and speed varies significantly. A low-memory browser can fail to load it.

Structured answers select one of three layouts and provide text. The renderer owns HTML, styles and interactions. The optional rewrite changes the introduction and headline. Explicit colour edits and supported controls remain deterministic. A malformed generation gets one shorter AI attempt. If both fail the current page and prompt are kept. Switching to Instant build is a deliberate user choice.

Run `npm test` for the renderer and response checks. With Playwright, Chromium and WebKit available, run `npm run test:ai` after the build. The automated failure and cancellation tests block the actual download. For a live check, submit an unfamiliar brief in a fresh browser. Disconnect after generation, ask for a rewrite, check that the content changed, and open the downloaded HTML offline.

See [model terms](portable/ai/LFM-LICENSE.txt) and [notices](portable/ai/NOTICES.txt).

## Checking a media release

Capture both films and the gallery in a fresh browser on the public AI link. Keep the prompt, loading state, first response and follow-up visible. Test the HTML export offline. Review both finished cuts and record the approved PNG and MP4 SHA-256 values in `media/launch-media.json`. Keep the model download and any timing edits clear in the captions.

`npm test` checks the README screenshots and exercises failure cases with a small simulated player. Check the real player, poster, gallery and films against the reviewed files before and after publishing.

```sh
node scripts/check-launch-media.mjs media/launch-media.json --pages ../path-to-gh-pages
node scripts/check-launch-media.mjs media/launch-media.json --live-readme
```

The second command reads the public main branch and both GitHub Pages player links. Separately play each cut, follow the build link and check the release downloads.

## Browser edition

Open `portable/Petrable.html` directly. All the resources for Instant build are inside. The prompt and the resulting HTML stay in the tab. The public HTTPS version adds a link to the tour.

* Edit `portable/brief.js` for the layout classifier and intent rules. Its nearest-centroid classifier uses word and character features from a small set of original examples. Low-confidence cases fall back to the renderer’s own matching rules.
* Edit `portable/instant.js` for the page renderer and follow-up edits. A generated page carries structured site data. After a manual code change, the renderer declines to overwrite the edited source. Continue in Code, or undo the manual change to resume structured edits.
* Run `npm run bundle` to refresh the embedded modules, then `npm test`. The test command rejects an outdated bundle. Edit the workspace UI outside the generated script block in `portable/Petrable.html`.
* **Instant build** checks the [browser Prompt API](https://developer.chrome.com/docs/ai/prompt-api) only on request. **Rewrite with AI** appears on generated drafts when the browser reports an already available text model. The writer accepts two plain text fields, stops after 20 seconds and preserves the current page on errors. Browser tests use a controlled stand-in for this optional API.

Follow the [local AI instructions](README.md#run-local-ai) for full code generation. The portable server binds to an ephemeral port on 127.0.0.1, checks request origins and accepts one build at a time. It talks only to Ollama on the same computer. The server does not install or start models. The model is distributed separately under its own terms.

The quick colour and headline controls make deterministic edits. The browser version replays a captured model edit on the included shop. The local AI button calls the model. The code editor and undo are available in both modes. An undo restores source, so transient page state such as the contents of the bag starts over.

The preview runs generated JavaScript. Review the code before opening exports or hosting them. Use only non-sensitive data. A valid document and a successful render cannot guarantee that a model implements every requirement.

## Apple projects

These are native Swift apps. The screenshots below show development builds with sample settings. The [web app](https://kafworlddigital.github.io/petrable-open/ai/) in the films runs separately in the browser. To add it to the Dock or Home Screen, see [Mac and iPhone](README.md#mac-and-iphone).

The native projects target Apple silicon Macs running macOS 14 or later and iPhones running iOS 17 or later. We compiled an unsigned Mac release and ran six offline tests in the iPhone 17 simulator on iOS 26.5. We haven’t verified a physical iPhone installation or tested every supported OS version.

<img src="media/iphone.png" width="30%" alt="Petrable on the iPhone simulator"> <img src="media/models.png" width="30%" alt="Model picker"> <img src="media/checkout.png" width="30%" alt="Offline checkout test with a corrected £80 total">

![Native macOS builder workspace](media/mac.png)

The model switcher follows the chosen provider preference, skips unavailable options and can try another eligible route if the generated site fails checks or a request times out. The offline Demo Toolkit works with the sample configuration.

Use a fresh clone of this repository. The local web ZIP does not include these projects. Install Xcode and XcodeGen on a Mac, then run these commands. Allow Xcode to resolve the ConvexMobile Swift package.

```sh
cd ios
cp -n AppConfig.example.swift Sources/AppConfig.swift
xcodegen generate
open Forge.xcodeproj
```

* For Mac, choose **KeithableMac → My Mac** in Xcode and click Run.
* For an iPhone simulator, install the iOS runtime, select **Forge** and choose an iPhone simulator.
* To try a physical iPhone, set your own bundle identifier and signing team in **Signing & Capabilities**. Follow [Apple’s device setup](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices), including Developer Mode, then choose the connected device and run **Forge**.

For an unsigned local Mac build from the same folder, run the following.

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

The standalone tests run without Swift or an npm install using `npm test`. For the browser checks, make Playwright, Chromium and WebKit available and run `node --test tests/portable.browser.mjs`. Set `CHROME_CHANNEL=chrome` to use installed Chrome.

The release checks exercised local Qwen builds, Chrome and WebKit, native macOS compilation and six iPhone simulator cases on iOS 26.5. Hosted provider timeouts, malformed output, web uploads and rollback used controlled substitutes. Physical-device signing, production hosting and live third-party accounts were outside these checks.
