# Petrable

**Build a website in your browser. Keep the HTML.**

[**Open the app ↗**](https://kafworlddigital.github.io/petrable-open/ai/)　·　[**20-second film**](https://kafworlddigital.github.io/petrable-open/watch.html?v=app16)　·　[**One-minute tour**](https://kafworlddigital.github.io/petrable-open/watch.html?tour&v=app16)　·　[**Screenshots**](#screenshots)　·　[**Mac and iPhone**](#mac-and-iphone)

Describe a one-page site and watch the preview change as you refine it. The AI runs on your device. Download the finished page as a single file you can open offline, edit or host yourself.

Petrable builds on [Rilable](https://github.com/rbrown101010/rilable), Riley Brown’s open-source iPhone app for building apps. The web edition is free to use, with no account or API key.

[![The Petrable web app with two prompts and the resulting site for The Late Fees, a jazz band playing a library gig.](media/ai-edit.png)](https://kafworlddigital.github.io/petrable-open/ai/)

## Try it

[Open Browser AI](https://kafworlddigital.github.io/petrable-open/ai/). **Side B Records** is a sample shop. Type your idea below the conversation and press the arrow. The first build loads about **247 MB** of model and runtime files. The browser tries to cache them for next time.

Prefer a smaller download? [Instant build](https://kafworlddigital.github.io/petrable-open/) uses built-in layouts and sample copy. You can also [save the offline builder](https://github.com/kafworlddigital/petrable-open/releases/latest/download/Petrable.html).

## Mac and iPhone

For the experience in the films, open the [web app](https://kafworlddigital.github.io/petrable-open/ai/) in Safari.

| Device | Keep the web app handy | Build the native app |
| --- | --- | --- |
| Mac | In Safari on macOS Sonoma or later, choose [File → Add to Dock](https://support.apple.com/en-us/104996). | [macOS project](DEVELOPMENT.md#apple-projects) for Apple silicon, macOS 14 or later |
| iPhone | Choose [Share → Add to Home Screen](https://support.apple.com/guide/iphone/iphea86e5236/ios). Enable **Open as Web App** if offered, then tap **Add**. | [iOS project](DEVELOPMENT.md#apple-projects) targeting iOS 17 or later |

The **native apps** have their own interface. This repository includes the Swift source and [native screenshots](DEVELOPMENT.md#apple-projects). Build them on a Mac with Xcode. The sample configuration supports an offline demo. Live native generation requires a separate backend. There’s no signed Mac installer or App Store download in this release.

## Screenshots

A fictional jazz band called The Late Fees needs a website. Here are the two prompts from the films.

> Build a website for a jazz band called The Late Fees with a booking button.

[![First AI draft with an orange record sleeve and a Book now button.](media/ai-draft.png)](https://kafworlddigital.github.io/petrable-open/ai/)

> Rewrite it for a midnight gig in a library. Make it blue.

The result is **Jazz Night in the Library**, pictured at the top. The model missed the start time. To fix it, type **Change headline to Midnight Jazz at the Library**. Petrable applies that exact edit while keeping the other details in place.

These captures show the web app at phone width, from the opening screen to the first draft and the rewrite.

<a href="media/mobile-side.png"><img src="media/mobile-side.png" width="30%" alt="The Side B Records starting page"></a>　<a href="media/mobile-draft.png"><img src="media/mobile-draft.png" width="30%" alt="First draft for The Late Fees"></a>　<a href="media/mobile.png"><img src="media/mobile.png" width="30%" alt="The library gig after the AI rewrite"></a>

[First prompt](media/desktop.png) · [Model running](media/generating.png) · [Phone preview on desktop](media/responsive.png) · [Exported site](media/export.png) · [Film gallery](https://kafworlddigital.github.io/petrable-open/watch.html?v=app16#screenshots)

## What the AI does

[Liquid AI’s LFM2.5 350M](https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF) writes the copy and picks a layout. Petrable supplies responsive components and applies precise edits such as changing a colour or price. The first draft took about 11 seconds on the PC we recorded. The rewrite took about four. Timing and results vary, and devices with limited memory may struggle.

Your prompts stay on your device. Check facts and prices before sharing. A booking form prepares a message. A shopping bag calculates a total. Neither connects to a live service. Use **Code** to edit the HTML and **Download site** to keep your work before closing the tab.

The code is MIT. The model has [separate terms](portable/ai/LFM-LICENSE.txt) including a commercial-use revenue threshold.

## Run local AI

**Generate and edit custom site code on your computer** with [Node.js 24 or newer](https://nodejs.org/) and [Ollama](https://ollama.com/). Petrable has no subscription, API key or usage fee on this path.

Download and extract the [local builder ZIP](https://github.com/kafworlddigital/petrable-open/releases/latest/download/Petrable-Local.zip), or clone this repository. Start Ollama, open a terminal in the extracted folder and run these commands. The first command downloads roughly 9 GB once. Skip it if you have the model already.

```sh
ollama pull qwen2.5-coder:14b
node portable/server.mjs
```

Open the address printed in the terminal. Look for **Local AI**. If it says **Instant build**, start Ollama and click that label to check again. Stop the server with Ctrl+C. The local builder needs no npm install.

Pick **New site** and try this prompt.

> Build a rehearsal studio called Amp Room. Give it a bright yellow background, a big black headline and a pair of plus and minus buttons. Show the hours and total at £25 an hour, starting at two hours. Allow one to eight hours.

Then ask for £30 an hour. Click plus. Three hours should cost £90.

We ran this kind of change with Qwen 2.5 Coder 14B on a Windows PC with a 16 GB RTX 5060 Ti. One build took 21 seconds and the price edit took 2.7 seconds. These are observations from one run. Your hardware, prompt and model output will affect both speed and quality.

The local AI editor accepts up to 20,000 characters of HTML. Review generated code before using or sharing it.

## Make it yours

Fork Petrable, change it and show us what you build. Please credit Riley Brown’s Rilable and Petrable by KAF World Digital. Keep the copyright and licence notices when redistributing the code. If you find a bug, share a small example with fictional data and a regression test when you can.

[Development and testing](DEVELOPMENT.md) · [MIT licence](LICENSE) · [Downloads](https://github.com/kafworlddigital/petrable-open/releases/latest)

## Credits

Thank you to [Riley Brown](https://github.com/rbrown101010) for sharing [Rilable](https://github.com/rbrown101010/rilable) under the MIT licence. [Lovable](https://lovable.dev/) inspired the prompt-to-website workflow. Petrable is an independent project.

Codex and Claude built Petrable with direction and review by Keith Fleishman at [KAF World Digital](https://kafworlddigital.com/). Both films use one public Browser AI session with an original instrumental made with Sound. We edited the cursor, framing and pacing for clarity. The short film compresses the wait. The tour keeps the generation times from that session.
