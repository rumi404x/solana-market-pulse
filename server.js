const path = require('path');
try { process.loadEnvFile(path.join(__dirname, '.env')); } catch { /* no .env file: rely on the real environment */ }
const express = require('express');
const { getStats, cg } = require('./src/coingecko');
const D = require('./src/data');
const { renderCard } = require('./src/card');

// Do not exit when the key is missing (Vercel runs this file as a function): /api/* returns a clear 500 instead, the page still loads.
if (!process.env.COINGECKO_API_KEY) console.warn('COINGECKO_API_KEY is not set. Copy .env.example to .env and add your own key.');

const app = express();
app.disable('x-powered-by');
const wrap = (fn) => async (req, res) => {
  try { res.set('Cache-Control', 'no-store'); res.json(await fn(req)); }
  catch (e) { res.status(e.status && e.status < 600 ? e.status : 502).json({ error: e.message }); }
};

app.get('/api/health', wrap(async () => { await cg('/ping', {}, { ttl: 30 }); return { ok: true, time: new Date().toISOString() }; }));
app.get('/api/sol', wrap(() => D.getSol()));
app.get('/api/ecosystem', wrap(() => D.getEcosystem()));
app.get('/api/pools/trending', wrap((req) => D.getTrending(req.query.duration).then((pools) => ({ duration: req.query.duration || '24h', pools, updatedAt: new Date().toISOString() }))));
app.get('/api/pools/new', wrap(() => D.getNew().then((pools) => ({ pools, updatedAt: new Date().toISOString() }))));
app.get('/api/pools/:address/ohlcv', wrap((req) => {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(req.params.address)) throw Object.assign(new Error('Invalid pool address'), { status: 400 });
  return D.getOhlcv(req.params.address, req.query.tf);
}));
app.get('/api/brief', wrap(() => D.buildBrief()));
app.get('/api/brief/card.png', async (req, res) => {
  try {
    const png = await renderCard(await D.buildBrief());
    res.set({ 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
    if (req.query.download) res.set('Content-Disposition', 'attachment; filename="solana-market-pulse-brief.png"');
    res.send(png);
  } catch (e) { res.status(e.status || 502).json({ error: e.message }); }
});
app.get('/api/wallet/:address', wrap((req) => D.getWallet(req.params.address)));

// Which endpoint powers which panel (shown in the UI) + live call/cache counters
const PANELS = [
  { panel: 'SOL price card', endpoints: ['/simple/price', '/coins/{id}', '/coins/{id}/market_chart'] },
  { panel: 'Solana ecosystem stats & movers', endpoints: ['/coins/categories', '/coins/markets'] },
  { panel: 'Trending pools table', endpoints: ['/onchain/networks/solana/trending_pools'] },
  { panel: 'Newest pools', endpoints: ['/onchain/networks/solana/new_pools'] },
  { panel: 'Pool chart (OHLCV)', endpoints: ['/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}'] },
  { panel: 'Daily brief + PNG card', endpoints: ['all of the above, combined by rules (no LLM, no predictions)'] },
  { panel: 'Wallet lookup', endpoints: ['/onchain/networks/solana/tokens/multi/{addresses}', 'Solana RPC: getBalance, getTokenAccountsByOwner (read-only)'] },
];
app.get('/api/meta', (req, res) => { res.set('Cache-Control', 'no-store'); res.json({ panels: PANELS, stats: getStats(), cacheSeconds: 60, base: 'https://pro-api.coingecko.com/api/v3', rpc: process.env.SOLANA_RPC_URL ? 'custom' : 'https://api.mainnet-beta.solana.com' }); });

app.use(express.static(path.join(__dirname, 'public'), { etag: false, maxAge: 0 }));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Local: `npm start` listens on a port. On Vercel the platform calls the exported app, so no port is opened.
if (require.main === module && !process.env.VERCEL) {
  const PORT = Number(process.env.PORT) || 3000, HOST = process.env.HOST || '127.0.0.1';
  app.listen(PORT, HOST, () => console.log(`Solana Market Pulse running at http://${HOST}:${PORT}`));
}
module.exports = app;
