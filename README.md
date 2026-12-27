# Petrable

**Describe a website. Keep the code.**

[**Build with AI ↗**](https://kafworlddigital.github.io/petrable-open/ai/)　·　[**20-second trailer**](https://kafworlddigital.github.io/petrable-open/watch.html?v=16ai)　·　[**One-minute tour**](https://kafworlddigital.github.io/petrable-open/watch.html?tour&v=16ai)　·　[**Screenshots**](#screenshots)　·　[**Run locally**](#run-local-ai)

Turn a brief into a one-page site, ask for changes and download the HTML. Free to use. The AI runs in your browser without an account, installation or API key.

[![Browser AI turns a jazz band's website into Jazz Night in the Library. The two prompts and model replies are visible beside the live preview.](media/ai-edit.png)](https://kafworlddigital.github.io/petrable-open/ai/)

**Codex and Claude built Petrable together.** Keith Fleishman directed the project and reviewed the results at [KAF World Digital](https://kafworlddigital.com/).

## Build with AI in your browser

[Open Browser AI](https://kafworlddigital.github.io/petrable-open/ai/). You'll see **Side B Records**, a sample shop. Type your own idea into the box below the conversation and press the arrow. The first AI build loads about **247 MB** of model and runtime files. Wi-Fi helps. Petrable tries to cache the model for next time.

## Screenshots

These are the two prompts from both films. Try them in order, or start with your own.

> Build a website for a jazz band called The Late Fees with a booking button.

[![The first AI draft for The Late Fees, with an orange record sleeve and a Book now button.](media/ai-draft.png)](https://kafworlddigital.github.io/petrable-open/ai/)

> Rewrite it for a midnight gig in a library. Make it blue.

The second prompt produced **Jazz Night in the Library**, the blue design at the top of this page. Here's the same session at phone width, from sample shop to first draft to rewrite.

<a href="media/mobile-side.png"><img src="media/mobile-side.png" width="30%" alt="The Side B Records starting page"></a>　<a href="media/mobile-draft.png"><img src="media/mobile-draft.png" width="30%" alt="First draft for The Late Fees"></a>　<a href="media/mobile.png"><img src="media/mobile.png" width="30%" alt="The library gig after the AI rewrite"></a>

[First prompt](media/desktop.png) · [Model running](media/generating.png) · [Phone preview on desktop](media/responsive.png) · [Downloaded page](media/export.png) · [Full gallery](https://kafworlddigital.github.io/petrable-open/watch.html?v=16ai#screenshots)

Choose **Download site** to keep a self-contained HTML file. In the tour we opened that file with the browser offline. The booking form prepares a message. It doesn't make a reservation.

## What the AI does

[Liquid AI’s LFM2.5 350M](https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF) writes a headline, introduction and section content and picks a layout on your device. Petrable builds the responsive page with built-in components and handles changes like colours and prices. Open **Code** to edit the HTML. For custom application logic use [local AI](#run-local-ai).

The first draft took about 11 seconds on the PC we recorded. The rewrite took about four. Speed and results vary. The model picked up the library but left out midnight, so check the details before sharing. The app keeps prompts on your device. The code is MIT. The model has a [separate licence](portable/ai/LFM-LICENSE.txt) with a commercial-use revenue threshold.

## How it stays free

[**Instant build**](https://kafworlddigital.github.io/petrable-open/) is a lighter option if you'd like to skip the model download. It runs entirely in the tab. A small text classifier helps choose the layout. The builder combines your details with built-in sections, illustrations and sample copy. Try a portfolio, café, small shop or event. Give it a name, a town and a colour. Use **New site** to start over, **Undo** to return, or **Code** to customise the HTML. [Download the whole builder](https://github.com/kafworlddigital/petrable-open/releases/latest/download/Petrable.html) for offline use.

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

[Run the tests and see the limits](DEVELOPMENT.md) · [Read the MIT licence](LICENSE) · [Watch the full tour](https://kafworlddigital.github.io/petrable-open/watch.html?tour&v=16ai)

Fork it, change it and show us what you build. Please credit Petrable and KAF World Digital, and retain the copyright and licence notices when redistributing the code. If you find a bug, send the smallest example that reproduces it and a regression test when you can. Use fictional data.

## Credits

Delivered by **Codex and Claude**, with human direction and review by **Keith Fleishman**. The promo films use an original instrumental made with Sound. Both films and the screenshots come from one session on the public Browser AI link. We edited the cursor, zoom and pacing for clarity. The trailer compresses the waits. The tour shows the generation times from that run.

Petrable builds on [Rilable by Riley Brown](https://github.com/rbrown101010/rilable), released under MIT. [Lovable](https://lovable.dev/) inspired the prompt-to-website workflow. Petrable is an independent project.
