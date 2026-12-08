# Solana Market Pulse

**Data by Coingecko API**

A small, dark dashboard for **Solana**: one screen that shows what is moving on Solana DEXs, a daily brief with a shareable PNG card, and a read-only wallet view. Every market number comes from the **Coingecko API** (Pro / Analyst plan).

**Live demo:** https://solana-market-pulse.vercel.app

**Track:** Analytics, Data & Media · Coingecko × Superteam **Long Tail** hackathon

> **Built during the hackathon window (1 to 15 Dec 2026).** No mock data anywhere: every number on screen comes from a live Coingecko endpoint, or, for wallet balances, the public Solana RPC.

## What it does

| View | What you get |
|---|---|
| **Pulse** | SOL price card (price, 24h/7d change, 24h range, volume, market cap, sparkline), Solana meme-coin category stats, ecosystem breadth (how many Solana ecosystem tokens above $100M are up or down), **trending pools** (1h / 6h / 24h) and **newest pools** tables (price, % change, volume, liquidity, buys/sells), and a candlestick + volume **chart for any selected pool** (1m / 5m / 15m / 1H / 1D) with hover tooltip. Every pool links to its token mint on Solscan. |
| **Daily Brief** | One button builds a short, **rule-based** factual brief (no LLM, no predictions, no advice) and renders a shareable **1200×675 PNG card** (SOL, top 3 trending pools, biggest volume, newest notable pool). Copy the text or download the PNG. |
| **Wallet** | Read-only wallet lookup: paste any Solana address, or use **Connect Phantom** if the extension is installed (it only reads your public address and **never** asks you to sign or send anything). Shows SOL and SPL token balances from the public Solana RPC, priced with Coingecko onchain token prices. |
| **Powered by** | A panel → endpoint map with live call and cache-hit counters, plus a first-API-call snippet. |

"Newest notable pool" = the pool with the most liquidity among the latest 20 new pools (this filters out empty, just-seeded pools).

## How it uses Solana

- **Solana onchain pools and tokens through the Coingecko API:** trending pools, newest pools and pool candles come from `/onchain/networks/solana/...`, and wallet token prices come from `/onchain/networks/solana/tokens/multi/{addresses}`.
- **Public Solana RPC, read-only:** the wallet view calls `getBalance` and `getTokenAccountsByOwner` (SPL Token and Token-2022 programs) on `https://api.mainnet-beta.solana.com`. The app never asks for a signature and never sends a transaction.
- **Solscan links:** every pool row links to its base token mint on Solscan.

## Coingecko endpoints used

Base: `https://pro-api.coingecko.com/api/v3` · header `x-cg-pro-api-key`

| Panel | Endpoint |
|---|---|
| SOL price card | `/simple/price`, `/coins/solana`, `/coins/solana/market_chart?days=1` |
| Meme-coin stats | `/coins/categories` (`solana-meme-coins`) |
| Ecosystem breadth | `/coins/markets?category=solana-ecosystem` |
| Trending pools | `/onchain/networks/solana/trending_pools` (`duration`, `include=base_token,quote_token,dex`) |
| Newest pools | `/onchain/networks/solana/new_pools` |
| Pool chart | `/onchain/networks/solana/pools/{pool}/ohlcv/{minute\|hour\|day}` |
| Wallet pricing | `/onchain/networks/solana/tokens/multi/{addresses}` |
| Daily brief + PNG card | combines the endpoints above with fixed rules |
| Health | `/ping` |

## Attribution

Following the [Coingecko attribution guide](https://brand.coingecko.com/resources/attribution-guide) and the Long Tail builder kit, **"Data by Coingecko API"** is shown:
- in the footer of every tab (linked to https://www.coingecko.com/en/api)
- on the Daily Brief tab, under the brief text and under the card preview
- on the Wallet tab, under the lookup form
- on the Powered by tab
- on the downloaded PNG brief card and as the last line of the brief text

## Run it locally with your own key

Requires Node.js 20.12 or newer.

```bash
git clone <this repo> && cd solana-market-pulse
npm install
cp .env.example .env        # then edit .env and paste YOUR Coingecko Pro API key
npm start                   # → http://127.0.0.1:3000
```

Without a `.env` file: `COINGECKO_API_KEY=... npm start`.

Get a key: register for the hackathon on Superteam Earn (Long Tail) to claim complimentary Analyst plan access.

### Security notes
- The API key is read **only on the server** from the environment. All Coingecko calls go through the backend, and the browser only talks to `/api/*`. The key is never logged, never put in error messages and never sent to the client.
- `.env` is in `.gitignore`, and `.env.example` holds a placeholder only. **Never commit or share your key.**
- Locally the server binds to `127.0.0.1` (set `HOST` / `PORT` to change).
- Responses are cached for about 60 s on the server to respect rate limits, and stale data is served if the API briefly errors.

## Deploy on Vercel

The Express app in `server.js` is exported, so Vercel detects it as an Express app with no extra wrapper. `vercel.json` sets the framework to `express` and makes sure the `public/` folder (fonts used to render the PNG card) is bundled with the function.

1. Push this repo to GitHub (it contains no key).
2. In Vercel, **Add New → Project** and import the repo. Framework preset: **Express**. Leave build and output settings at their defaults.
3. Under **Settings → Environment Variables**, add `COINGECKO_API_KEY` with your own key (optionally `SOLANA_RPC_URL`).
4. Deploy. Or from the command line: `npm i -g vercel`, `vercel`, then `vercel env add COINGECKO_API_KEY`, then `vercel --prod`.

If `COINGECKO_API_KEY` is missing, the page still loads and `/api/*` answers with a clear 500 error instead of the function crashing.

## Your first API call (curl)

```bash
curl -s "https://pro-api.coingecko.com/api/v3/onchain/networks/solana/trending_pools?duration=24h" \
  -H "x-cg-pro-api-key: $COINGECKO_API_KEY"
```

Simple SOL price:

```bash
curl -s "https://pro-api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true" \
  -H "x-cg-pro-api-key: $COINGECKO_API_KEY"
```

## Backend routes

`GET /api/health` · `/api/sol` · `/api/ecosystem` · `/api/pools/trending?duration=1h|6h|24h` · `/api/pools/new` · `/api/pools/:pool/ohlcv?tf=1m|5m|15m|1h|1d` · `/api/brief` · `/api/brief/card.png` · `/api/wallet/:address` · `/api/meta`

## Screenshots

| Pulse | Daily brief |
|---|---|
| ![Pulse tab: SOL stats, trending pools and pool chart](docs/screenshots/01-pulse-trending.png) | ![Daily Brief tab with brief text and card preview](docs/screenshots/04-daily-brief.png) |

| Wallet (read-only) | Powered by |
|---|---|
| ![Wallet tab, empty read-only lookup form (example address blurred)](docs/screenshots/05-wallet.png) | ![Powered by tab mapping panels to endpoints](docs/screenshots/06-powered-by.png) |

Shareable PNG brief card (1200×675), generated by the app:

![Daily brief PNG card](docs/screenshots/brief-card-1200x675.png)

To regenerate the screenshots with the server running: `npm run screenshots` (needs Chrome/Chromium; set `CHROME_PATH` if it is not at `/usr/bin/google-chrome`).

## Limitations
- The `solana-ecosystem` category has no aggregate market cap on `/coins/categories`, so ecosystem stats are computed from `/coins/markets` (top 250 in the category, tokens above $100M). That category also lists multi-chain majors (for example stablecoins, LINK, WBTC).
- Wallet lookup prices up to the 150 largest token balances per wallet. NFT-like accounts (0 decimals, amount of 1 or less) are hidden, and thinly traded tokens can be mispriced. The public Solana RPC is rate-limited.
- Brand-new pools have only a handful of candles, so the chart auto-picks a finer timeframe for them.
- On Vercel the server cache lives per function instance, so the call counters on the Powered by tab reset when an instance restarts.

Descriptive market data only. **Not financial advice.** No price predictions.
