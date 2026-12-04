const { cg } = require('./coingecko');

const SOL_MINT = 'So11111111111111111111111111111111111111112';
const TTL = 60; // seconds, as requested: keep ~60s cache to respect rate limits
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

// ---------- SOL price card ----------
async function getSol() {
  const [simple, coin, chart] = await Promise.all([
    cg('/simple/price', { ids: 'solana', vs_currencies: 'usd', include_24hr_change: 'true', include_24hr_vol: 'true', include_market_cap: 'true' }, { ttl: TTL }),
    cg('/coins/solana', { localization: 'false', tickers: 'false', community_data: 'false', developer_data: 'false' }, { ttl: TTL, tpl: '/coins/{id}' }),
    cg('/coins/solana/market_chart', { vs_currency: 'usd', days: '1' }, { ttl: TTL, tpl: '/coins/{id}/market_chart' }),
  ]);
  const s = simple.solana, m = coin.market_data;
  return {
    price: s.usd, change24h: s.usd_24h_change, marketCap: s.usd_market_cap, volume24h: s.usd_24h_vol,
    high24h: m.high_24h.usd, low24h: m.low_24h.usd, rank: m.market_cap_rank,
    change7d: m.price_change_percentage_7d, change30d: m.price_change_percentage_30d,
    ath: m.ath.usd, athChangePct: m.ath_change_percentage.usd,
    image: coin.image && coin.image.small,
    sparkline: (chart.prices || []).map((p) => p[1]),
    sparkStart: chart.prices && chart.prices[0] ? chart.prices[0][0] : null,
    updatedAt: new Date().toISOString(),
  };
}

// ---------- Solana ecosystem stats ----------
async function getEcosystem() {
  const [cats, mk] = await Promise.all([
    cg('/coins/categories', {}, { ttl: TTL }),
    cg('/coins/markets', { vs_currency: 'usd', category: 'solana-ecosystem', order: 'market_cap_desc', per_page: '250', page: '1', price_change_percentage: '24h' }, { ttl: TTL }),
  ]);
  const meme = cats.find((c) => c.id === 'solana-meme-coins') || null;
  const big = mk.filter((c) => (c.market_cap || 0) >= 100e6 && c.price_change_percentage_24h_in_currency != null);
  const pick = (c) => ({ id: c.id, symbol: c.symbol.toUpperCase(), name: c.name, image: c.image, price: c.current_price, change24h: c.price_change_percentage_24h_in_currency, marketCap: c.market_cap, volume24h: c.total_volume });
  const sorted = [...big].sort((a, b) => b.price_change_percentage_24h_in_currency - a.price_change_percentage_24h_in_currency);
  return {
    ecosystem: { tracked: big.length, up: big.filter((c) => c.price_change_percentage_24h_in_currency > 0).length, down: big.filter((c) => c.price_change_percentage_24h_in_currency < 0).length, minMarketCap: 100e6 },
    meme: meme && { name: meme.name, marketCap: meme.market_cap, marketCapChange24h: meme.market_cap_change_24h, volume24h: meme.volume_24h, top3Images: meme.top_3_coins },
    gainers: sorted.slice(0, 5).map(pick),
    losers: sorted.slice(-5).reverse().map(pick),
    updatedAt: new Date().toISOString(),
  };
}

// ---------- Pools ----------
function normPools(res) {
  const inc = {};
  for (const i of res.included || []) inc[i.type + ':' + i.id] = i;
  return (res.data || []).map((p) => {
    const a = p.attributes, rel = p.relationships;
    const base = inc['token:' + rel.base_token.data.id], quote = inc['token:' + rel.quote_token.data.id];
    const dex = rel.dex && inc['dex:' + rel.dex.data.id];
    const t = a.transactions || {};
    return {
      address: a.address, name: a.name,
      dex: dex ? dex.attributes.name : rel.dex && rel.dex.data.id,
      baseMint: base ? base.attributes.address : rel.base_token.data.id.replace(/^solana_/, ''),
      quoteMint: quote ? quote.attributes.address : rel.quote_token.data.id.replace(/^solana_/, ''),
      baseSymbol: base ? base.attributes.symbol : a.name.split(' / ')[0],
      baseName: base ? base.attributes.name : null,
      image: base && base.attributes.image_url && !/missing/.test(base.attributes.image_url) ? base.attributes.image_url : null,
      priceUsd: num(a.base_token_price_usd),
      change: { m5: num(a.price_change_percentage.m5), h1: num(a.price_change_percentage.h1), h6: num(a.price_change_percentage.h6), h24: num(a.price_change_percentage.h24) },
      volume: { h1: num(a.volume_usd.h1), h6: num(a.volume_usd.h6), h24: num(a.volume_usd.h24) },
      liquidity: num(a.reserve_in_usd), fdv: num(a.fdv_usd), marketCap: num(a.market_cap_usd),
      buys24: t.h24 ? t.h24.buys : null, sells24: t.h24 ? t.h24.sells : null,
      buys1: t.h1 ? t.h1.buys : null, sells1: t.h1 ? t.h1.sells : null,
      createdAt: a.pool_created_at,
    };
  });
}

const DURATIONS = ['5m', '1h', '6h', '24h'];
async function getTrending(duration = '24h') {
  if (!DURATIONS.includes(duration)) duration = '24h';
  const r = await cg('/onchain/networks/solana/trending_pools', { include: 'base_token,quote_token,dex', duration, page: '1' }, { ttl: TTL });
  return normPools(r);
}
async function getNew() {
  const r = await cg('/onchain/networks/solana/new_pools', { include: 'base_token,quote_token,dex', page: '1' }, { ttl: TTL });
  return normPools(r);
}

const TF = {
  '1m': { path: 'minute', aggregate: 1, limit: 120, label: 'last 2 hours · 1-minute candles' },
  '5m': { path: 'minute', aggregate: 5, limit: 96, label: 'last 8 hours · 5-minute candles' },
  '15m': { path: 'minute', aggregate: 15, limit: 96, label: 'last 24h · 15-minute candles' },
  '1h': { path: 'hour', aggregate: 1, limit: 72, label: 'last 3 days · 1-hour candles' },
  '1d': { path: 'day', aggregate: 1, limit: 30, label: 'last 30 days · daily candles' },
};
async function getOhlcv(pool, tf = '1h') {
  const c = TF[tf] || TF['1h'];
  const r = await cg(`/onchain/networks/solana/pools/${pool}/ohlcv/${c.path}`, { aggregate: String(c.aggregate), limit: String(c.limit), currency: 'usd' }, { ttl: TTL, tpl: '/onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}' });
  const list = (r.data.attributes.ohlcv_list || []).map(([t, o, h, l, cl, v]) => ({ t: t * 1000, o, h, l, c: cl, v })).sort((a, b) => a.t - b.t);
  return { pool, tf, label: c.label, candles: list };
}

// ---------- Brief ----------
const usd = (n, d = 2) => (n == null ? '–' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
function compact(n) {
  if (n == null) return '–';
  const a = Math.abs(n);
  const f = (v, s) => '$' + (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + s;
  if (a >= 1e12) return f(n / 1e12, 'T');
  if (a >= 1e9) return f(n / 1e9, 'B');
  if (a >= 1e6) return f(n / 1e6, 'M');
  if (a >= 1e3) return f(n / 1e3, 'K');
  return '$' + n.toFixed(0);
}
const pct = (n, d = 1) => (n == null ? '–' : (n > 0 ? '+' : '') + n.toFixed(d) + '%');
function price(p) {
  if (p == null) return '–';
  if (p >= 1) return usd(p);
  if (p >= 0.01) return '$' + p.toFixed(4);
  return '$' + p.toPrecision(3);
}
function tone(c) {
  if (c == null) return 'little changed';
  if (c <= -10) return 'sharply lower';
  if (c <= -3) return 'lower';
  if (c < -0.5) return 'slightly lower';
  if (c <= 0.5) return 'little changed';
  if (c < 3) return 'slightly higher';
  if (c < 10) return 'higher';
  return 'sharply higher';
}

async function buildBrief() {
  const [sol, trending, fresh, eco] = await Promise.all([getSol(), getTrending('24h'), getNew(), getEcosystem()]);
  const top3 = trending.slice(0, 3);
  const byVol = [...trending].sort((a, b) => (b.volume.h24 || 0) - (a.volume.h24 || 0))[0];
  // "notable" new pool: most liquidity among the latest 20 new pools (filters out empty/just-seeded pools)
  const notable = [...fresh].sort((a, b) => (b.liquidity || 0) - (a.liquidity || 0))[0];
  const buys = trending.reduce((a, p) => a + (p.buys24 || 0), 0), sells = trending.reduce((a, p) => a + (p.sells24 || 0), 0);
  const upCount = trending.filter((p) => (p.change.h24 || 0) > 0).length;
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

  const lines = [];
  lines.push(`SOL is ${tone(sol.change24h)}: ${usd(sol.price)} (${pct(sol.change24h)} in 24h), with a 24h range of ${usd(sol.low24h)}–${usd(sol.high24h)} and ${compact(sol.volume24h)} in 24h trading volume.`);
  if (eco.meme) lines.push(`Solana meme coins (Coingecko category): ${compact(eco.meme.marketCap)} market cap (${pct(eco.meme.marketCapChange24h)} in 24h) and ${compact(eco.meme.volume24h)} 24h volume. Of ${eco.ecosystem.tracked} Solana ecosystem tokens above $100M market cap, ${eco.ecosystem.up} are up over 24h.`);
  lines.push(`Trending Solana pools on DEXs right now: ${top3.map((p, i) => `${i + 1}) ${p.name} ${pct(p.change.h24)} 24h, ${compact(p.volume.h24)} volume`).join('; ')}.`);
  lines.push(`Biggest 24h volume among trending pools: ${byVol.name} on ${byVol.dex} with ${compact(byVol.volume.h24)} traded and ${compact(byVol.liquidity)} liquidity.`);
  lines.push(`Across the ${trending.length} trending pools, ${upCount} are up over 24h and there were ${buys.toLocaleString('en-US')} buys vs ${sells.toLocaleString('en-US')} sells.`);
  if (notable) lines.push(`Newest notable pool: ${notable.name} on ${notable.dex}, created ${ago(notable.createdAt)}, with ${compact(notable.liquidity)} liquidity.`);
  lines.push('Data: Coingecko API (Pro). Descriptive snapshot only, not financial advice.');

  return {
    date, generatedAt: new Date().toISOString(), text: lines.join('\n'), lines,
    sol: { price: sol.price, change24h: sol.change24h, high24h: sol.high24h, low24h: sol.low24h, volume24h: sol.volume24h, marketCap: sol.marketCap, image: sol.image, sparkline: sol.sparkline },
    top3, biggestVolume: byVol, newestNotable: notable,
    breadth: { up: upCount, total: trending.length, buys, sells },
    ecosystem: eco.ecosystem, meme: eco.meme,
  };
}

function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return 'moments ago';
  if (s < 3600) return Math.round(s / 60) + ' minutes ago';
  if (s < 86400) return Math.round(s / 3600) + ' hours ago';
  return Math.round(s / 86400) + ' days ago';
}

// ---------- Wallet (read-only Solana RPC + CoinGecko onchain prices) ----------
const RPC = process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com';
const rpcCache = new Map();
async function rpc(method, params, ttl = 60) {
  const k = method + JSON.stringify(params);
  const hit = rpcCache.get(k);
  if (hit && Date.now() - hit.t < ttl * 1000) return hit.data;
  const r = await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Object.assign(new Error(`Solana RPC HTTP ${r.status} (public endpoint is rate-limited, try again in a moment)`), { status: 502 });
  const j = await r.json();
  if (j.error) throw Object.assign(new Error('Solana RPC: ' + j.error.message), { status: 502 });
  rpcCache.set(k, { t: Date.now(), data: j.result });
  return j.result;
}

const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const TOKEN_PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'];

async function getWallet(address) {
  if (!B58.test(address)) throw Object.assign(new Error('That does not look like a Solana address'), { status: 400 });
  const [bal, ...accs] = await Promise.all([
    rpc('getBalance', [address]),
    ...TOKEN_PROGRAMS.map((programId) => rpc('getTokenAccountsByOwner', [address, { programId }, { encoding: 'jsonParsed' }])),
  ]);
  const sol = bal.value / 1e9;
  const byMint = new Map();
  for (const res of accs) for (const acc of res.value) {
    const i = acc.account.data.parsed.info, amt = i.tokenAmount;
    if (!amt.uiAmount || amt.uiAmount <= 0) continue;
    const cur = byMint.get(i.mint) || { mint: i.mint, amount: 0, decimals: amt.decimals };
    cur.amount += amt.uiAmount;
    byMint.set(i.mint, cur);
  }
  let tokens = [...byMint.values()];
  const nftLike = tokens.filter((t) => t.decimals === 0 && t.amount <= 1).length;
  tokens = tokens.filter((t) => !(t.decimals === 0 && t.amount <= 1));
  tokens.sort((a, b) => b.amount - a.amount);
  const lookup = [SOL_MINT, ...tokens.slice(0, 150).map((t) => t.mint)]; // price up to 150 largest balances (5 batched calls)
  const meta = {};
  for (let i = 0; i < lookup.length; i += 30) {
    const chunk = lookup.slice(i, i + 30);
    try {
      const r = await cg(`/onchain/networks/solana/tokens/multi/${chunk.join(',')}`, {}, { ttl: TTL, tpl: '/onchain/networks/solana/tokens/multi/{addresses}' });
      for (const d of r.data || []) meta[d.attributes.address] = d.attributes;
    } catch (e) { if (e.status !== 404) throw e; }
  }
  const solPrice = meta[SOL_MINT] ? num(meta[SOL_MINT].price_usd) : null;
  const rows = tokens.map((t) => {
    const m = meta[t.mint];
    const p = m ? num(m.price_usd) : null;
    return { mint: t.mint, symbol: m ? m.symbol : null, name: m ? m.name : null, image: m && m.image_url && !/missing/.test(m.image_url) ? m.image_url : null, amount: t.amount, priceUsd: p, valueUsd: p != null ? p * t.amount : null };
  }).sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1) || b.amount - a.amount);
  const tokenValue = rows.reduce((a, r) => a + (r.valueUsd || 0), 0);
  return {
    address, sol, solPriceUsd: solPrice, solValueUsd: solPrice != null ? sol * solPrice : null,
    tokenCount: rows.length, pricedCount: rows.filter((r) => r.valueUsd != null).length, nftLikeCount: nftLike,
    tokenValueUsd: tokenValue, totalValueUsd: (solPrice != null ? sol * solPrice : 0) + tokenValue,
    tokens: rows.slice(0, 25), truncated: rows.length > 25,
    updatedAt: new Date().toISOString(),
  };
}

module.exports = { getSol, getEcosystem, getTrending, getNew, getOhlcv, buildBrief, getWallet, fmt: { usd, compact, pct, price, ago }, SOL_MINT };
