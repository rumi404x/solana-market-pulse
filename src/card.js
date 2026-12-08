const path = require('path');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const { fmt } = require('./data');

GlobalFonts.registerFromPath(path.join(__dirname, '../public/fonts/Inter.ttf'), 'Inter');
GlobalFonts.registerFromPath(path.join(__dirname, '../public/fonts/JetBrainsMono.ttf'), 'JBMono');

const W = 1200, H = 675;
const C = { bg: '#090d16', panel: '#111827', line: '#1f2a3d', text: '#eef2f8', mute: '#8794ab', up: '#19e79a', down: '#ff5b6e', purple: '#9945ff' };
const imgCache = new Map();
async function img(url) {
  if (!url) return null;
  if (imgCache.has(url)) return imgCache.get(url);
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const i = await loadImage(Buffer.from(await r.arrayBuffer()));
    imgCache.set(url, i); return i;
  } catch { imgCache.set(url, null); return null; }
}

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function fit(ctx, text, maxW) { while (ctx.measureText(text).width > maxW && text.length > 3) text = text.slice(0, -2); return text; }
function coin(ctx, im, x, y, s, label) {
  ctx.save(); ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2); ctx.clip();
  if (im) ctx.drawImage(im, x, y, s, s);
  else { ctx.fillStyle = '#243049'; ctx.fillRect(x, y, s, s); ctx.fillStyle = C.text; ctx.font = `700 ${s * 0.42}px Inter`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText((label || '?')[0].toUpperCase(), x + s / 2, y + s / 2 + 1); }
  ctx.restore();
}
function pill(ctx, text, x, y, color, size = 26) {
  ctx.font = `700 ${size}px Inter`;
  const w = ctx.measureText(text).width + 28, h = size + 18;
  ctx.fillStyle = color + '26'; rr(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 14, y + h / 2 + 1);
  return w;
}

async function renderCard(b) {
  const cv = createCanvas(W, H), ctx = cv.getContext('2d');
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  let g = ctx.createRadialGradient(150, -50, 0, 150, -50, 700); g.addColorStop(0, 'rgba(153,69,255,0.28)'); g.addColorStop(1, 'rgba(153,69,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  g = ctx.createRadialGradient(1150, 720, 0, 1150, 720, 650); g.addColorStop(0, 'rgba(25,231,154,0.18)'); g.addColorStop(1, 'rgba(25,231,154,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  const [solImg, ...tImgs] = await Promise.all([img(b.sol.image), ...b.top3.map((p) => img(p.image)), img(b.biggestVolume && b.biggestVolume.image), img(b.newestNotable && b.newestNotable.image)]);
  const bigImg = tImgs[3], newImg = tImgs[4];

  // header
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillStyle = C.up; ctx.beginPath(); ctx.arc(60, 52, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.text; ctx.font = '800 22px Inter'; ctx.letterSpacing = '3px'; ctx.fillText('SOLANA MARKET PULSE', 78, 53); ctx.letterSpacing = '0px';
  ctx.fillStyle = C.mute; ctx.font = '500 20px Inter'; ctx.textAlign = 'right'; ctx.fillText(`Daily brief · ${b.date} · ${new Date(b.generatedAt).toISOString().slice(11, 16)} UTC`, W - 60, 53);

  // SOL block
  coin(ctx, solImg, 60, 98, 52, 'S');
  ctx.textAlign = 'left'; ctx.fillStyle = C.text; ctx.font = '700 30px Inter'; ctx.fillText('SOL', 124, 118);
  ctx.fillStyle = C.mute; ctx.font = '500 20px Inter'; ctx.fillText('Solana', 124, 144);
  ctx.fillStyle = C.text; ctx.font = '800 96px Inter'; ctx.letterSpacing = '-3px'; ctx.fillText(fmt.usd(b.sol.price), 56, 226); ctx.letterSpacing = '0px';
  const up = b.sol.change24h >= 0;
  pill(ctx, `${up ? '▲' : '▼'} ${fmt.pct(b.sol.change24h, 2)}  24h`, 60, 262, up ? C.up : C.down, 28);
  ctx.fillStyle = C.mute; ctx.font = '500 21px Inter';
  ctx.fillText(`24h range  ${fmt.usd(b.sol.low24h)} – ${fmt.usd(b.sol.high24h)}`, 60, 345);
  ctx.fillText(`24h volume  ${fmt.compact(b.sol.volume24h)}   ·   Mkt cap  ${fmt.compact(b.sol.marketCap)}`, 60, 377);
  // sparkline
  const sp = b.sol.sparkline || [];
  if (sp.length > 2) {
    const x0 = 60, y0 = 400, w = 470, h = 62, mn = Math.min(...sp), mx = Math.max(...sp);
    const X = (i) => x0 + (i / (sp.length - 1)) * w, Y = (v) => y0 + h - ((v - mn) / (mx - mn || 1)) * h;
    const col = sp[sp.length - 1] >= sp[0] ? C.up : C.down;
    const gr = ctx.createLinearGradient(0, y0, 0, y0 + h); gr.addColorStop(0, col + '40'); gr.addColorStop(1, col + '00');
    ctx.beginPath(); sp.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v)))); ctx.lineTo(x0 + w, y0 + h); ctx.lineTo(x0, y0 + h); ctx.closePath(); ctx.fillStyle = gr; ctx.fill();
    ctx.beginPath(); sp.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v)))); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
  }

  // Trending panel
  const px = 600, pw = 540;
  ctx.fillStyle = C.mute; ctx.font = '700 17px Inter'; ctx.letterSpacing = '2px'; ctx.textAlign = 'left'; ctx.fillText('TRENDING ON SOLANA DEXS · TOP 3', px, 106); ctx.letterSpacing = '0px';
  b.top3.forEach((p, i) => {
    const y = 130 + i * 100;
    ctx.fillStyle = C.panel; rr(ctx, px, y, pw, 86, 18); ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = C.mute; ctx.font = '700 22px JBMono'; ctx.textAlign = 'left'; ctx.fillText('#' + (i + 1), px + 20, y + 43);
    coin(ctx, tImgs[i], px + 72, y + 19, 48, p.baseSymbol);
    ctx.fillStyle = C.text; ctx.font = '700 27px Inter'; ctx.fillText(fit(ctx, p.name, 230), px + 136, y + 33);
    ctx.fillStyle = C.mute; ctx.font = '500 18px Inter'; ctx.fillText(`${p.dex}  ·  liq ${fmt.compact(p.liquidity)}`, px + 136, y + 62);
    const u = (p.change.h24 || 0) >= 0;
    ctx.textAlign = 'right'; ctx.fillStyle = u ? C.up : C.down; ctx.font = '800 28px Inter'; ctx.fillText(fmt.pct(p.change.h24), px + pw - 22, y + 33);
    ctx.fillStyle = C.mute; ctx.font = '500 18px Inter'; ctx.fillText(`${fmt.compact(p.volume.h24)} vol`, px + pw - 22, y + 62);
  });

  // bottom tiles
  const tile = (x, y, w, label, im, p, line2) => {
    ctx.fillStyle = C.panel; rr(ctx, x, y, w, 100, 18); ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = C.mute; ctx.font = '700 15px Inter'; ctx.letterSpacing = '2px'; ctx.textAlign = 'left'; ctx.fillText(label, x + 22, y + 27); ctx.letterSpacing = '0px';
    if (!p) { ctx.fillStyle = C.mute; ctx.font = '500 22px Inter'; ctx.fillText('n/a', x + 22, y + 66); return; }
    coin(ctx, im, x + 22, y + 44, 44, p.baseSymbol);
    ctx.fillStyle = C.text; ctx.font = '700 25px Inter'; ctx.fillText(fit(ctx, p.name, w - 100), x + 80, y + 59);
    ctx.fillStyle = C.mute; ctx.font = '500 18px Inter'; ctx.fillText(fit(ctx, line2, w - 100), x + 80, y + 84);
  };
  const bv = b.biggestVolume, nn = b.newestNotable;
  tile(60, 495, 520, 'BIGGEST VOLUME (TRENDING)', bigImg, bv, bv && `${fmt.compact(bv.volume.h24)} traded in 24h  ·  ${bv.dex}`);
  tile(600, 495, 540, 'NEWEST NOTABLE POOL', newImg, nn, nn && `${fmt.ago(nn.createdAt)}  ·  liq ${fmt.compact(nn.liquidity)}  ·  ${nn.dex}`);

  // footer
  ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(60, 622); ctx.lineTo(W - 60, 622); ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillStyle = C.text; ctx.font = '700 19px Inter'; ctx.fillText('Data by Coingecko API', 60, 648);
  ctx.fillStyle = C.mute; ctx.font = '500 16px Inter'; ctx.textAlign = 'right';
  ctx.fillText('Snapshot of public market data. Not financial advice.  ·  Long Tail Hackathon build', W - 60, 648);
  return cv.toBuffer('image/png');
}
module.exports = { renderCard };
