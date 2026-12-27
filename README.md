# Petrable

**Build a website with local AI. Take the code with you.**

[**Try Petrable in your browser**](https://kafworlddigital.github.io/petrable-open/)　·　[**Watch 20 seconds**](https://kafworlddigital.github.io/petrable-open/watch.html)　·　[**See the one-minute tour**](https://kafworlddigital.github.io/petrable-open/watch.html?tour)　·　[**Download the local builder**](https://github.com/kafworlddigital/petrable-open/releases/latest/download/Petrable-Local.zip)

[![Petrable editing Side B Records with a local model. A large vinyl record sits next to the Add to bag button.](media/desktop.png)](https://kafworlddigital.github.io/petrable-open/)

**Codex and Claude delivered Petrable together.** Keith Fleishman directed the project, shaped the design and reviewed the work at [KAF World Digital](https://kafworlddigital.com/).

Try a small test. A record costs £24. Put it on sale for £19. **Does the shopping bag charge the right price?**

1. [Open the sample shop](https://kafworlddigital.github.io/petrable-open/) and choose **Replay £19 edit**. This replays the two code changes from a real local model run.
2. Press **Add to bag**, then **Bag (1)**. Check the £19 total. Try another record or remove one.
3. Switch to **Code**, make your own change and press **Apply code**. Undo it, try the phone view or **Download site**. Open the downloaded HTML in your browser.

The shop is a working sample with a simulated bag. It takes no payments. Each preview reload starts a fresh bag. [Save the entire offline demo](https://github.com/kafworlddigital/petrable-open/releases/latest/download/Petrable.html) to try it without an internet connection.

## Run local AI

The browser demo works without an account. **New prompts and AI edits run on your computer** with [Node.js 24 or newer](https://nodejs.org/) and [Ollama](https://ollama.com/). Petrable has no subscription, API key or usage fee on this path.

Download and extract the [local builder ZIP](https://github.com/kafworlddigital/petrable-open/releases/latest/download/Petrable-Local.zip), or clone this repository. Start Ollama, open a terminal in the extracted folder and run these commands. The first command downloads roughly 9 GB once. Skip it if you have the model already.

```sh
ollama pull qwen2.5-coder:14b
node portable/server.mjs
```

Open the address printed in the terminal. Look for **Local AI**. If it says **Offline demo**, start Ollama and click that label to check again. Stop the server with Ctrl+C. The local builder needs no npm install.

Pick **New site** and try this prompt.

> Build a rehearsal studio called Amp Room. Give it a bright yellow background, a big black headline and a pair of plus and minus buttons. Show the hours and total at £25 an hour, starting at two hours. Allow one to eight hours.

Then ask for £30 an hour. Click plus. Three hours should cost £90.

We ran this kind of change with Qwen 2.5 Coder 14B on a Windows PC with a 16 GB RTX 5060 Ti. One build took 21 seconds and the price edit took 2.7 seconds. These are observations from one run. Your hardware, prompt and model output will affect both speed and quality.

**What fits** · Landing pages, portfolios, calculators, interactive prototypes and small shops with a demo bag. One self-contained HTML file, inline CSS and JavaScript, up to 20,000 characters for AI edits. History stays in this tab. Download work you want to keep before closing it. Review generated code before using or sharing it.

## Inside the builder

| Local browser edition | Apple developer edition |
| --- | --- |
| One local model. Prompts go to Ollama on your computer. | SwiftUI for iOS and macOS. The source includes a separate Convex backend and optional services. |
| Small changes use exact replacements. An ambiguous patch gets one full rewrite attempt. | The model switcher follows a preferred provider, skips unavailable routes and tries another eligible provider when a website is broken or an attempt times out. |
| Download a standalone website. Preview code runs in a sandboxed frame. | The offline Demo Toolkit works with the sample configuration. Live generation needs your own backend and provider setup. |

[![Phone preview of the same shop, with the revised £19 price](media/responsive.png)](https://kafworlddigital.github.io/petrable-open/watch.html?tour)

## Apple source

[Build the iOS and macOS projects](DEVELOPMENT.md#apple-projects) with Xcode. These are developer builds. This release does not include a signed installer or an App Store build.

<img src="media/iphone.png" width="30%" alt="Petrable on the iPhone simulator"> <img src="media/models.png" width="30%" alt="Model picker"> <img src="media/checkout.png" width="30%" alt="Offline checkout test with a corrected £80 total">

![Native macOS builder workspace](media/mac.png)

The Apple screenshots show the native workspace and an iPhone 17 simulator with sample settings. The browser edition has its own layout.

## Make it yours

From a clone, run `npm test` to check the local builder or `npm start` to launch it. Neither command requires installing packages.

[Run the tests and see the limits](DEVELOPMENT.md) · [Read the MIT licence](LICENSE) · [Watch the full tour](https://kafworlddigital.github.io/petrable-open/watch.html?tour)

Fork it, change it and show us what you build. Please credit Petrable and KAF World Digital, and retain the copyright and licence notices when redistributing the code. If you find a bug, send the smallest example that reproduces it and a regression test when you can. Use fictional data.

## Credits

Delivered by **Codex and Claude**, with human direction and review by **Keith Fleishman**. The promo films use an original instrumental made with Sound. The footage shows a local AI edit, with time compressed for the films. The starter shop was designed for this demo.

Petrable builds on [Rilable by Riley Brown](https://github.com/rbrown101010/rilable), released under MIT. [Lovable](https://lovable.dev/) inspired the prompt-to-website workflow. Petrable is an independent project.
