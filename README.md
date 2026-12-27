# Petrable

**Describe a website. Keep the code.**

[**Build with AI ↗**](https://kafworlddigital.github.io/petrable-open/ai/)　·　[**Instant build**](https://kafworlddigital.github.io/petrable-open/)　·　[**20-second trailer**](https://kafworlddigital.github.io/petrable-open/watch.html)　·　[**One-minute tour**](https://kafworlddigital.github.io/petrable-open/watch.html?tour)　·　[**Screenshots**](#screenshots)

[![Petrable showing Side B Records in the live browser builder. The prompt box is at the bottom left.](media/desktop.png)](https://kafworlddigital.github.io/petrable-open/)

**Codex and Claude built Petrable together.** Keith Fleishman directed the project and reviewed the results at [KAF World Digital](https://kafworlddigital.com/).

## Build with AI in your browser

[Open Browser AI](https://kafworlddigital.github.io/petrable-open/ai/), type a brief and send it. No account, installation or API key. Try a second prompt to change the emphasis.

> Build a jazz club called Velvet Echo in Leeds with an evening programme and a reservation button.

> Rewrite the introduction and headline to focus on Sunday saxophone sessions.

[![A real Browser AI session showing two prompts and the generated Velvet Echo site](media/ai-edit.png)](https://kafworlddigital.github.io/petrable-open/ai/)

The first AI build fetches roughly **240–247 MB** of model and runtime files. Wi-Fi is a good idea. The browser tries to cache the model for future visits. The AI runs on your device, and the app keeps your prompts here. A small model can miss details or invent facts. Review the result before sharing it.

[Liquid AI’s LFM2.5 350M](https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF) generates a headline, introduction, section content and a layout choice. Petrable turns those choices into a responsive page with built-in components. Ask for a rewrite, make direct edits to the colour or prices, then download the HTML. You can also open **Code** to make manual changes. For custom application logic use [local AI](#run-local-ai).

The code is MIT. The model has a [separate licence](portable/ai/LFM-LICENSE.txt) with a commercial-use revenue threshold. If your device struggles, **Use instant** offers built-in designs with no model download.

## From record shop to bakery

[Open Petrable](https://kafworlddigital.github.io/petrable-open/) on your phone or computer. This link opens **Instant build**, the lightweight mode shown in the films. Type your idea into the box below the sample shop. No install, account, API key or subscription. Here’s the prompt from both films.

> Build a bakery called Golden Hour in Brighton with a menu and a booking button

[![The result of the Golden Hour brief in Petrable. The page has a hand-drawn croissant, a Brighton location and a menu.](media/bakery.png)](https://kafworlddigital.github.io/petrable-open/)

Try **Make it blue**, then type **Change headline to The first batch is ready**. Open the menu, try the phone preview and choose **Download site**. You get a self-contained HTML file with the styles and interactions inside. Open it offline or put it on your own static host.

## Screenshots

These are browser captures at phone width. The same builder runs on desktop, where the conversation sits alongside the preview.

<a href="media/mobile-side.png"><img src="media/mobile-side.png" width="34%" alt="Side B Records in a 390 pixel wide browser"></a>　<a href="media/mobile.png"><img src="media/mobile.png" width="34%" alt="Golden Hour in the same phone viewport"></a>

[Desktop workspace](media/desktop.png) · [Desktop result](media/bakery.png) · [Phone preview on desktop](media/responsive.png) · [Films and gallery](https://kafworlddigital.github.io/petrable-open/watch.html#screenshots)

## How it stays free

**Instant build** runs entirely in the tab. A small text classifier helps choose the layout. The builder combines your details with built-in sections, illustrations and sample copy. Try a portfolio, café, small shop or event. Give it a name, a town and a colour. Use **New site** to start over, **Undo** to return, or **Code** to customise the HTML. [Download the whole builder](https://github.com/kafworlddigital/petrable-open/releases/latest/download/Petrable.html) for offline use.

**Other ways to use AI** · In the lightweight version, click **Instant build** to check for a compatible language model already available in your browser. If available, **Rewrite with AI** revises your draft’s headline and introduction on your device. For free-form code generation and more complex interactions, use [local AI](#run-local-ai) below.

**What to expect** · Instant build handles common one-page briefs and a limited set of edits. Unusual requests may get a generic layout. Review sample copy, products and prices. Bookings prepare a message. Bags calculate totals. No payments, reservations, hosting or accounts are connected. History lives in this tab until you reload or close it. Download your work to keep it.

**Try the £19 test** · On the opening screen choose **Replay £19 edit**, **Add to bag**, then **Bag (1)**. The replay applies two changes captured from a Qwen run. Both the record and the bag should say £19. The bag resets whenever the preview reloads.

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

[Apple developer sources and native screenshots](DEVELOPMENT.md#apple-projects) are separate from the browser experience. This release ships the browser builder.

From a clone, run `npm test` to check the local builder or `npm start` to launch it. Neither command requires installing packages.

[Run the tests and see the limits](DEVELOPMENT.md) · [Read the MIT licence](LICENSE) · [Watch the full tour](https://kafworlddigital.github.io/petrable-open/watch.html?tour)

Fork it, change it and show us what you build. Please credit Petrable and KAF World Digital, and retain the copyright and licence notices when redistributing the code. If you find a bug, send the smallest example that reproduces it and a regression test when you can. Use fictional data.

## Credits

Delivered by **Codex and Claude**, with human direction and review by **Keith Fleishman**. The promo films use an original instrumental made with Sound. Both films show Instant build. The jazz club screenshot above shows a separate live Browser AI session. The cursor and timing were edited for clarity. The long tour includes the saved price edit.

Petrable builds on [Rilable by Riley Brown](https://github.com/rbrown101010/rilable), released under MIT. [Lovable](https://lovable.dev/) inspired the prompt-to-website workflow. Petrable is an independent project.
