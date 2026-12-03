# Arctic Scout

**Ride a Finnish night train to Lapland. Arrive with your competitor research.**

Arctic Scout is a 3D browser game wrapped around an AI market-research agent. You tell it what you're building, buy a train ticket from Helsinki to Rovaniemi, and while the train travels north, AI agents sitting in the carriage search the web, read competitors' pricing pages and write your report. Research takes minutes, so instead of a loading spinner you get a train ride: walk around, chat with fellow passengers who might be your first customers, take a sauna, eat a karjalanpiirakka. When the train reaches the Arctic Circle, your report is waiting at the station.

Built at the NS27 Arctic Express hackathon (3 December 2026), main track **Keenable × CREEM**.

## How it works

### Ticket class = research depth (and the price)

| Class | Price | What your agents do | Model |
|---|---|---|---|
| **Eco** | Free | Quick web scan, top 5 competitors with links | Claude Haiku 5.5 |
| **Extra Comfort** | €5 | Deep research across 5 searches, up to 8 competitors, their pricing pages read, strengths/weaknesses, market notes | Claude Sonnet 5.5 |
| **Extra Plus** | €10 | Everything above, plus clarifying questions, funding news, competitor **pricing history**, gaps, positioning, a recommended pricing plan you can **launch in CREEM in one click**, and a launch-ready landing page | Claude Opus 5.5 |

The class names are the real VR (Finnish railways) classes.

### Where Keenable and CREEM come in

- **Keenable** is how the agents see the web. Every agent task is a Keenable search (`/v1/search`); pricing pages are read with Keenable fetch (`/v1/fetch`); Extra Plus uses Keenable's **Time Machine** (`/v1/time-machine/fetch`) to compare competitors' pricing pages with how they looked a year ago. Without a Time Machine key it falls back to searching recent news about price changes. Funding news uses the `published_after` filter.
- **CREEM** sells the tickets and launches the founder's own pricing:
  - Extra Comfort and Extra Plus are CREEM products; buying one opens a CREEM checkout, and the ride starts when the checkout is completed (confirmed by looking up the checkout, with a webhook endpoint as well).
  - At arrival, Extra Plus turns the AI's recommended pricing tiers into **real CREEM products with live checkout links** for the founder's own startup.

### The journey

1. **Helsinki, track 9.** You start on the platform outside the train and walk aboard through the glowing yellow door. The doors close and the train leaves.
2. **The ride north.** Explore the train while your agents work (below).
3. **Rovaniemi, −25 °C.** The doors open onto deep snow. Your report isn't handed to you: it's in **your mailbox by the road**, in a row of family mailboxes the way it's done in the Finnish countryside. Walk out, find the glowing box with the flag up, and press **E** or **O** to open it.
4. **Dress for it.** Pick up a winter jacket and boots from the rack in the restaurant car. Without them you walk slower in the snow, the screen shivers and frost creeps in (one piece of gear halves the cold). If you're really stuck, a "Too cold? Open report now" button appears after 30 seconds.

### On the train

- **Your agents** (Aino the search agent, Matti the pricing scout, Liisa the review reader, Juha the news watcher, Sanna the strategist) sit in the seats with glowing laptops. Speech bubbles and the feed show what each one finds. In Extra Plus they stand up, walk over and ask you clarifying questions.
- **Fellow passengers are potential buyers.** Claude plays three personas who walk up and ask what a real customer would ask ("How much would you charge me?"). Reply by typing; they answer in character with a buying-intent score and the price they'd pay. Their verdicts become the **passenger panel** in your report.
- **Four carriages:** sauna & avanto (throw löyly on the kiuas, look at the ice bath), Eco, Extra / Extra Plus, and the restaurant car with Finnish food (karjalanpiirakka, korvapuusti, salmiakki, Fazer Blue, glögi, ruisreikäleipä, leipäjuusto with cloudberry jam, lonkero).
- **The journey is the progress bar.** The landscape turns from green to snow to polar night with aurora, and the minimap shows the train moving up Finland past Tampere and Oulu and over the Arctic Circle. The ride follows the real research: it never arrives before the report is ready.
- **Train disruptions.** If the connection drops or an API fails, the train stops, a *LIIKENNEHÄIRIÖ* (traffic disruption) banner appears and the conductor announces it. Then it continues north.
- **The conductor speaks** (ElevenLabs narration, or the browser voice without a key; 🔊 toggles it).
- Easter eggs: a sleeping passenger, a grumpy regular, and more.

## Run it locally

Requirements: Node.js 20+.

```bash
npm install
cp .env.example .env    # then fill in the keys below
npm run dev             # game on http://localhost:5173, API on :8787
```

Controls: **WASD / arrows** to walk, **E** to talk or interact, **O** to open your mailbox.

### Keys (`.env`)

| Variable | Needed for | Without it |
|---|---|---|
| `ANTHROPIC_API_KEY` | AI reports, clarifying questions, passenger chats, landing page | Works with simple non-AI summaries and canned passenger replies |
| `KEENABLE_API_KEY` | Higher limits and Time Machine | Uses Keenable's keyless public endpoints (1,000 requests/hour) |
| `CREEM_API_KEY` | Paid tickets and "Launch in CREEM" | Paid classes are available through the **Judge pass** button only |
| `CREEM_PRODUCT_COMFORT`, `CREEM_PRODUCT_PLUS` | The two ticket products | Run `npm run creem:setup` to create them in your CREEM test store |
| `ELEVENLABS_API_KEY` | Conductor and passenger voices (ElevenLabs, model `eleven_flash_v2_5`; pick voices with `ELEVENLABS_VOICE_CONDUCTOR` / `ELEVENLABS_VOICE_CHATTER`) | The browser's built-in voice is used |

**Getting a CREEM test key with no signup:** `curl -X POST https://test-api.creem.io/v1/sandboxes -H "User-Agent: arctic-scout"` returns a `creem_test_` key for a sandbox store (valid 7 days; claim it at creem.io/claim to keep it). Put it in `CREEM_API_KEY`, then run `npm run creem:setup`.

Test card for the CREEM checkout: `4111 1111 1111 1111`, any future date, any CVC.

Other settings: `PRODUCT_NAME` (the name shown in the game), `JUDGE_PASS` (show the skip-payment button, default on), `MIN_RIDE_SECONDS` and `RIDE_SECONDS_ECO|COMFORT|PLUS` (typical ride length per class).

## Deploy

One Node service serves both the game and the API:

```bash
npm install && npm run build && npm start   # serves on $PORT
```

Use an always-on host (Render, Railway, Fly.io, a VM). Serverless hosting is not a good fit: research runs for minutes in the background and journeys are kept in the server's memory. Set the same environment variables as in `.env`, and set `APP_URL` to the public URL so CREEM can send buyers back after checkout.

## Project layout

```
server/
  index.js        Express API: journeys, CREEM checkout/webhook, chat, landing page, static hosting
  research.js     the research pipeline per ticket class (Keenable + Claude)
  passengers.js   simulated buyer personas and their chats
  keenable.js     Keenable search / fetch / Time Machine client
  creem.js        CREEM checkouts, products, webhook signature check
  llm.js          Claude calls (model per class)
  landing.js      landing page generator
scripts/creem-setup.js   creates the ticket products in your CREEM store
src/
  main.js         game loop, HUD, dialogs, minimap, disruptions, voice
  world.js        the 3D train, carriages, characters, scenery (Three.js)
  report.js       the arrival report
```

## Built with

[Three.js](https://threejs.org/), [Vite](https://vitejs.dev/), [Express](https://expressjs.com/), the [Anthropic SDK](https://github.com/anthropics/anthropic-sdk-typescript), [Keenable](https://keenable.ai/) and [CREEM](https://creem.io/). All code was written during the hackathon.
