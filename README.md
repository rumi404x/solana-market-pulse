# Solana Market Pulse

A small, dark crypto-dashboard for **Solana**, powered end-to-end by the **Coingecko API** (Pro / Analyst plan).
Built for the Coingecko × Superteam **Long Tail** hackathon — track: **Analytics, Data and Media**.

No mock data anywhere: every number you see comes from a live Coingecko endpoint (or, for wallets, the public Solana RPC).

## What it does

| View | What you get |
|---|---|
| **Pulse** | SOL price card (price, 24h/7d change, 24h range, volume, market cap, sparkline), Solana meme-coin category stats, ecosystem breadth (how many Solana ecosystem tokens > $100M are up/down), **trending pools** (1h / 6h / 24h) and **newest pools** tables (price, % change, volume, liquidity, buys/sells), and a candlestick + volume **chart for any selected pool** (1m / 5m / 15m / 1H / 1D) with hover tooltip. Every pool links to its token mint on Solscan. |
| **Daily Brief** | One button builds a short, **rule-based** factual brief (no LLM, no predictions, no advice) and renders a shareable **1200×675 PNG card** (SOL, top 3 trending pools, biggest volume, newest notable pool). Copy the text or download the PNG. |
| **Wallet** | Read-only wallet lookup: paste any Solana address (or **Connect Phantom** if the extension is installed — it only reads your public address, **never** asks to sign or send anything). Shows SOL + SPL token balances (public Solana RPC) priced with Coingecko onchain token prices. |
| **Powered by** | Panel → endpoint map with live call / cache-hit counters, plus a first-API-call snippet. |

"Newest notable pool" = the pool with the most liquidity among the latest 20 new pools (filters out empty, just-seeded pools).

## Coingecko endpoints used

Base: `https://pro-api.coingecko.com/api/v3` · header `x-cg-pro-api-key`

| Panel | Endpoint |
|---|---|
| SOL price card | `/simple/price`, `/coins/solana`, `/coins/solana/market_chart?days=1` |
| Meme-coin stats | `/coins/categories` (`solana-meme-coins`) |
| Ecosystem breadth + movers | `/coins/markets?category=solana-ecosystem` |
| Trending pools | `/onchain/networks/solana/trending_pools` (`duration`, `include=base_token,quote_token,dex`) |
| Newest pools | `/onchain/networks/solana/new_pools` |
| Pool chart | `/onchain/networks/solana/pools/{pool}/ohlcv/{minute\|hour\|day}` |
| Wallet pricing | `/onchain/networks/solana/tokens/multi/{addresses}` |
| Health | `/ping` |

Solana public RPC (read-only): `getBalance`, `getTokenAccountsByOwner` (SPL Token + Token-2022).

## Run it with your own key

Requires Node.js ≥ 20.12.

```bash
git clone <this repo> && cd solana-market-pulse
npm install
cp .env.example .env        # then edit .env and paste YOUR Coingecko Pro API key
npm start                   # → http://127.0.0.1:3000
```

Or without a `.env` file: `COINGECKO_API_KEY=... npm start`.

Get a key: register for the hackathon on Superteam Earn (Long Tail) to claim complimentary Analyst plan access.

### Security notes
- The API key is read **only on the server** from the environment. All API calls go through the local backend; the browser only talks to `/api/*` on localhost. The key is never logged, never in error messages, never sent to the client.
- `.env` is in `.gitignore`; `.env.example` holds a placeholder only. **Never commit or share your key.**
- The server binds to `127.0.0.1` by default (set `HOST`/`PORT` to change).
- Responses are cached for ~60 s on the server to respect rate limits (and stale data is served if the API briefly errors).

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

## Local backend routes

`GET /api/health` · `/api/sol` · `/api/ecosystem` · `/api/pools/trending?duration=1h|6h|24h` · `/api/pools/new` · `/api/pools/:pool/ohlcv?tf=1m|5m|15m|1h|1d` · `/api/brief` · `/api/brief/card.png` · `/api/wallet/:address` · `/api/meta`

## Screenshots

With the server running: `npm run screenshots` (needs Chrome/Chromium; set `CHROME_PATH` if not at `/usr/bin/google-chrome`).

## Limitations
- The `solana-ecosystem` category has no aggregate market-cap on `/coins/categories`, so ecosystem stats are computed from `/coins/markets` (top 250 in the category, tokens > $100M). That category also lists multi-chain majors (e.g. stablecoins, LINK, WBTC).
- Wallet lookup prices up to the 150 largest token balances per wallet; NFT-like (0-decimal, amount ≤ 1) accounts are hidden; thinly traded tokens can be mispriced. The public Solana RPC is rate-limited.
- Brand-new pools have only a handful of candles; the chart auto-picks a finer timeframe for them.

Descriptive market data only. **Not financial advice.** No price predictions.
