(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const dec = (s) => String(s ?? '').replace(/&(amp|lt|gt|quot|#39);/g, (m, c) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[c]));
const esc = (s) => dec(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SUB = '₀₁₂₃₄₅₆₇₈₉';

// ---------- formatters ----------
function price(p) {
  if (p == null || isNaN(p)) return '–';
  const a = Math.abs(p);
  if (a >= 1000) return '$' + p.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (a >= 1) return '$' + p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (a >= 0.01) return '$' + p.toFixed(4);
  if (a === 0) return '$0';
  if (a >= 0.0001) return '$' + p.toFixed(6);
  const zeros = -Math.floor(Math.log10(a)) - 1;
  const digits = (a * Math.pow(10, zeros + 1)).toFixed(3).replace('.', '').slice(0, 4).replace(/0+$/, '') || '0';
  return '$0.0' + String(zeros).split('').map((d) => SUB[d]).join('') + digits;
}
function money(n, dec = 2) { return n == null ? '–' : '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }); }
function compact(n) {
  if (n == null || isNaN(n)) return '–';
  const a = Math.abs(n), f = (v, s) => '$' + (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + s;
  if (a >= 1e12) return f(n / 1e12, 'T'); if (a >= 1e9) return f(n / 1e9, 'B'); if (a >= 1e6) return f(n / 1e6, 'M'); if (a >= 1e3) return f(n / 1e3, 'K');
  return '$' + n.toFixed(0);
}
const pct = (n, d = 2) => (n == null || isNaN(n) ? '–' : (n > 0 ? '+' : '') + n.toFixed(d) + '%');
const cls = (n) => (n == null ? '' : n >= 0 ? 'up' : 'down');
function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return Math.max(1, Math.round(s)) + 's ago'; if (s < 3600) return Math.round(s / 60) + 'm ago';
  if (s < 86400) return Math.round(s / 3600) + 'h ago'; return Math.round(s / 86400) + 'd ago';
}
const short = (a) => (a && a.length > 12 ? a.slice(0, 5) + '…' + a.slice(-5) : a);
const tokImg = (p) => p.image ? `<img class="tok" src="${esc(p.image)}" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.outerHTML='<span class=&quot;tok&quot;>${esc((p.baseSymbol || p.symbol || '?')[0]?.toUpperCase())}</span>'">` : `<span class="tok">${esc((p.baseSymbol || p.symbol || '?')[0]?.toUpperCase())}</span>`;
async function api(path) {
  const r = await fetch(path, { cache: 'no-store' });
  const j = await r.json().catch(() => ({ error: 'Bad response' }));
  if (!r.ok) throw new Error(j.error || 'Request failed');
  return j;
}
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 1800); }
const copy = async (text, msg = 'Copied') => { try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); } toast(msg); };

// ---------- tabs ----------
function show(view) {
  if (!['pulse', 'brief', 'wallet', 'api'].includes(view)) view = 'pulse';
  $$('.view').forEach((v) => v.classList.toggle('on', v.id === 'view-' + view));
  $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
  if (location.hash.slice(1) !== view) history.replaceState(null, '', '#' + view);
  if (view === 'pulse') drawChart();
  if (view === 'api') loadMeta();
}
$$('#tabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));
$('#foot-api').addEventListener('click', (e) => { e.preventDefault(); show('api'); });
window.addEventListener('hashchange', () => show(location.hash.slice(1)));

// ---------- state ----------
const S = { auto: false, mode: 'trending', dur: '24h', tf: '1h', pools: [], selected: null, ohlcv: null, hover: -1 };

// ---------- stats cards ----------
function spark(vals, up) {
  if (!vals || vals.length < 2) return '';
  const w = 300, h = 62, mn = Math.min(...vals), mx = Math.max(...vals);
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * w, h - 4 - ((v - mn) / (mx - mn || 1)) * (h - 8)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const c = up ? '#19e79a' : '#ff5b6e';
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="sg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".35"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><path d="${d} L${w} ${h} L0 ${h} Z" fill="url(#sg)"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}
function renderSol(s) {
  $('#c-sol').innerHTML = `
    <div class="sol-row">${s.image ? `<img src="${esc(s.image)}" alt="" referrerpolicy="no-referrer">` : ''}<span class="label">SOL · Solana</span><span class="chip">/simple/price</span></div>
    <div><div class="sol-price">${money(s.price)}</div></div>
    <div style="display:flex;gap:10px;align-items:center;position:relative;z-index:1"><span class="pill ${cls(s.change24h)}">${s.change24h >= 0 ? '▲' : '▼'} ${pct(s.change24h)} <span style="font-weight:500;color:var(--mute);margin-left:4px">24h</span></span><span class="sub" style="margin:0">7d <b class="${cls(s.change7d)}">${pct(s.change7d, 1)}</b></span></div>
    ${spark(s.sparkline, s.sparkline[s.sparkline.length - 1] >= s.sparkline[0])}`;
  const pos = s.high24h > s.low24h ? Math.min(100, Math.max(0, ((s.price - s.low24h) / (s.high24h - s.low24h)) * 100)) : 50;
  $('#c-range').innerHTML = `
    <div class="lrow"><div class="label">24h range</div><span class="chip">/coins/{id}</span></div>
    <div class="rangebar"><i style="left:${pos}%"></i></div>
    <div class="rangelab"><span>${money(s.low24h)}</span><span>${money(s.high24h)}</span></div>
    <div class="sub" style="margin-top:8px">Vol <b style="color:var(--text)">${compact(s.volume24h)}</b> · Cap <b style="color:var(--text)">${compact(s.marketCap)}</b> · #${s.rank}</div>`;
}
function renderEco(e) {
  const m = e.meme;
  $('#c-meme').innerHTML = m ? `
    <div class="lrow"><div class="label">Meme coins</div><span class="chip">/coins/categories</span></div>
    <div class="big">${compact(m.marketCap)}</div>
    <div class="sub"><b class="${cls(m.marketCapChange24h)}">${pct(m.marketCapChange24h, 1)}</b> mkt cap 24h</div>
    <div class="sub" style="margin-top:2px">24h volume ${compact(m.volume24h)}</div>` : '<div class="label">Meme coins</div><div class="sub">Not available</div>';
  const t = e.ecosystem, up = t.up, dn = t.down, tot = up + dn || 1;
  const best = e.gainers[0], worst = e.losers[0];
  $('#c-eco').innerHTML = `
    <div class="lrow"><div class="label">Eco breadth</div><span class="chip">/coins/markets</span></div>
    <div class="big" style="font-size:24px"><span class="up">${up}</span><span style="color:var(--dim);font-weight:500"> up · </span><span class="down">${dn}</span><span style="color:var(--dim);font-weight:500"> down</span></div>
    <div class="breadth"><i class="u" style="width:${(up / tot) * 100}%"></i><i class="d" style="width:${(dn / tot) * 100}%"></i></div>
    <div class="sub" style="font-size:13px;margin-top:0">${t.tracked} &gt;$100M · best <b style="color:var(--text)">${esc(best.symbol)}</b> <span class="up">${pct(best.change24h, 1)}</span></div>`;
}

// ---------- pools table ----------
function renderPools() {
  const trending = S.mode === 'trending';
  $('#seg-dur').style.display = trending ? '' : 'none';
  $('#chip-table').textContent = trending ? '/onchain/networks/solana/trending_pools' : '/onchain/networks/solana/new_pools';
  const rows = S.pools.map((p, i) => {
    const tot = (p.buys24 || 0) + (p.sells24 || 0), bp = tot ? ((p.buys24 || 0) / tot) * 100 : 50;
    const ch = trending ? p.change['h' + S.dur.replace('h', '')] ?? p.change.h24 : p.change.h24;
    return `<tr data-addr="${esc(p.address)}" class="${S.selected && S.selected.address === p.address ? 'sel' : ''}">
      <td><div class="pool"><span class="rk">${i + 1}</span>${tokImg(p)}<div style="min-width:0"><span class="nm">${esc(p.name)}</span><span class="dx">${esc(p.dex || '')}${trending ? '' : ' · ' + ago(p.createdAt)}</span></div><a class="ext" title="Token mint on Solscan" target="_blank" rel="noopener" href="https://solscan.io/token/${esc(p.baseMint)}" onclick="event.stopPropagation()">↗</a></div></td>
      <td>${price(p.priceUsd)}</td>
      <td class="${cls(ch)}"><b>${pct(ch, 1)}</b></td>
      <td>${compact(trending ? (p.volume['h' + S.dur.replace('h', '')] ?? p.volume.h24) : p.volume.h24)}</td>
      <td>${compact(p.liquidity)}</td>
      <td><span class="bs"><small>${(p.buys24 ?? 0).toLocaleString('en-US')} / ${(p.sells24 ?? 0).toLocaleString('en-US')}</small><span class="bar"><i style="width:${bp}%"></i></span></span></td></tr>`;
  }).join('');
  const lab = trending ? S.dur : '24h';
  $('#pools').innerHTML = `<table><thead><tr><th>Pool</th><th>Price</th><th>${lab} %</th><th>Vol ${lab}</th><th>Liq.</th><th>Buys / Sells</th></tr></thead><tbody>${rows}</tbody></table>`;
  $$('#pools tbody tr').forEach((tr) => tr.addEventListener('click', () => selectPool(S.pools.find((p) => p.address === tr.dataset.addr))));
}
async function loadPools(keepSel = true) {
  try {
    const r = S.mode === 'trending' ? await api('/api/pools/trending?duration=' + S.dur) : await api('/api/pools/new');
    S.pools = r.pools;
    const same = S.selected && S.pools.find((p) => p.address === S.selected.address);
    // default pick: top of trending; for brand-new pools, the one with the most 24h volume (so the chart has candles)
    const dflt = S.mode === 'new' ? [...S.pools].sort((a, b) => (b.volume.h24 || 0) - (a.volume.h24 || 0))[0] : S.pools[0];
    if (!same || !keepSel) S.selected = same || dflt;
    else S.selected = same;
    renderPools(); renderDetail();
    if (!same || !keepSel) loadChart();
  } catch (e) { $('#pools').innerHTML = `<div class="err-msg">Could not load pools: ${esc(e.message)}</div>`; }
}
$$('#seg-main button').forEach((b) => b.addEventListener('click', () => { $$('#seg-main button').forEach((x) => x.classList.toggle('on', x === b)); S.mode = b.dataset.m; S.selected = null; S.auto = S.mode === 'new'; if (S.auto) setTf('1h'); $('#pools').innerHTML = '<div class="skel row"></div>'.repeat(8); loadPools(false); }));
$$('#seg-dur button').forEach((b) => b.addEventListener('click', () => { $$('#seg-dur button').forEach((x) => x.classList.toggle('on', x === b)); S.dur = b.dataset.d; loadPools(true); }));
$$('#seg-tf button').forEach((b) => b.addEventListener('click', () => { S.auto = false; setTf(b.dataset.tf); loadChart(); }));

function setTf(tf) { S.tf = tf; $$('#seg-tf button').forEach((x) => x.classList.toggle('on', x.dataset.tf === tf)); }
function selectPool(p) { if (!p) return; S.selected = p; S.auto = S.mode === 'new'; if (S.auto) setTf('1h'); $$('#pools tbody tr').forEach((tr) => tr.classList.toggle('sel', tr.dataset.addr === p.address)); renderDetail(); loadChart(); }

function renderDetail() {
  const p = S.selected; if (!p) return;
  const tot = (p.buys24 || 0) + (p.sells24 || 0);
  $('#detail').innerHTML = `
    <div class="mint"><span class="label">Token mint</span><code>${esc(short(p.baseMint))}</code>
      <button class="mini" id="cp-mint">Copy</button>
      <a class="mini" target="_blank" rel="noopener" href="https://solscan.io/token/${esc(p.baseMint)}">Solscan ↗</a>
      <a class="mini" target="_blank" rel="noopener" href="https://www.geckoterminal.com/solana/pools/${esc(p.address)}">Pool ↗</a></div>
    <div class="kv">
      <div><span>FDV</span><b>${compact(p.fdv)}</b></div>
      <div><span>Liquidity</span><b>${compact(p.liquidity)}</b></div>
      <div><span>Buys / Sells</span><b>${tot ? Math.round(((p.buys24 || 0) / tot) * 100) : 0}% buys</b></div>
      <div><span>Created</span><b>${ago(p.createdAt)}</b></div>
    </div>`;
  $('#cp-mint').addEventListener('click', () => copy(p.baseMint, 'Token mint copied'));
}

// ---------- chart ----------
async function loadChart() {
  const p = S.selected; if (!p) return;
  $('#chart-title').innerHTML = `<b>${esc(p.name)}</b><span>${esc(p.dex || '')}</span>`;
  $('#chart-msg').textContent = 'Loading chart…'; S.ohlcv = null; drawChart();
  const myAddr = p.address;
  try {
    let r;
    if (S.auto) { // brand-new pools have few candles: pick the finest-grained window that fills the chart
      for (const tf of ['1h', '15m', '5m', '1m']) { r = await api(`/api/pools/${p.address}/ohlcv?tf=${tf}`); if (!S.selected || S.selected.address !== myAddr) return; setTf(tf); if (r.candles.length >= 8) break; }
    } else r = await api(`/api/pools/${p.address}/ohlcv?tf=${S.tf}`);
    if (!S.selected || S.selected.address !== myAddr) return;
    S.ohlcv = r; $('#chart-msg').textContent = r.candles.length ? '' : 'No trades in this window';
  } catch (e) { $('#chart-msg').textContent = 'Chart unavailable: ' + e.message; }
  drawChart();
}
function drawChart() {
  const cv = $('#chart'); if (!cv || !cv.offsetWidth) return;
  const dpr = window.devicePixelRatio || 1, W = cv.offsetWidth, H = cv.offsetHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const x = cv.getContext('2d'); x.scale(dpr, dpr); x.clearRect(0, 0, W, H);
  const d = S.ohlcv; if (!d || !d.candles.length) return;
  const c = d.candles, padR = 78, padB = 24, padT = 8, padL = 4;
  const pw = W - padL - padR, ph = H - padT - padB, volH = ph * 0.18, chH = ph - volH - 8;
  let mn = Math.min(...c.map((k) => k.l)), mx = Math.max(...c.map((k) => k.h));
  const padP = (mx - mn || mx * 0.02) * 0.08; mn -= padP; mx += padP;
  const Y = (v) => padT + chH - ((v - mn) / (mx - mn)) * chH;
  const step = Math.min(pw / c.length, 26), off = pw - step * c.length, bw = Math.max(2, step * 0.62);
  x.font = '500 12px JBMono, monospace'; x.textBaseline = 'middle';
  for (let i = 0; i <= 4; i++) { const v = mn + ((mx - mn) * i) / 4, y = Y(v); x.strokeStyle = '#1b2639'; x.lineWidth = 1; x.beginPath(); x.moveTo(padL, y + .5); x.lineTo(padL + pw, y + .5); x.stroke(); if (Math.abs(y - Y(c[c.length - 1].c)) > 14) { x.fillStyle = '#6a7a94'; x.textAlign = 'left'; x.fillText(price(v), padL + pw + 8, y); } }
  const maxV = Math.max(...c.map((k) => k.v)) || 1;
  c.forEach((k, i) => {
    const cx = padL + off + step * i + step / 2, up = k.c >= k.o, col = up ? '#19e79a' : '#ff5b6e';
    x.fillStyle = col + '40'; const vh = Math.max(1, (k.v / maxV) * volH); x.fillRect(cx - bw / 2, padT + ph - vh, bw, vh);
    x.strokeStyle = col; x.fillStyle = col; x.lineWidth = 1.4;
    x.beginPath(); x.moveTo(cx, Y(k.h)); x.lineTo(cx, Y(k.l)); x.stroke();
    const top = Y(Math.max(k.o, k.c)), hh = Math.max(1.5, Math.abs(Y(k.o) - Y(k.c)));
    x.fillRect(cx - bw / 2, top, bw, hh);
  });
  // x labels
  x.fillStyle = '#6a7a94'; x.textAlign = 'center';
  const nl = Math.max(1, Math.min(4, Math.floor((step * c.length) / 150) + 1, c.length)), seen = new Set();
  for (let i = 0; i < nl; i++) {
    const idx = nl > 1 ? Math.round((i / (nl - 1)) * (c.length - 1)) : 0, t = new Date(c[idx].t);
    if (seen.has(idx)) continue; seen.add(idx);
    const lab = S.tf === '1d' ? t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : S.tf === '1h' ? t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + String(t.getHours()).padStart(2, '0') + ':00' : t.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    x.textAlign = i === 0 ? 'left' : i === nl - 1 ? 'right' : 'center';
    x.fillText(lab, padL + off + step * idx + step / 2 + (i === 0 ? -step / 2 : i === nl - 1 ? step / 2 : 0), H - 9);
  }
  // last price tag
  const last = c[c.length - 1], ly = Y(last.c), lc = last.c >= c[0].o ? '#19e79a' : '#ff5b6e';
  x.setLineDash([3, 4]); x.strokeStyle = lc + '99'; x.beginPath(); x.moveTo(padL, ly); x.lineTo(padL + pw, ly); x.stroke(); x.setLineDash([]);
  x.fillStyle = lc; x.beginPath(); x.roundRect(padL + pw + 2, ly - 11, padR - 4, 22, 6); x.fill();
  x.fillStyle = '#04110b'; x.textAlign = 'left'; x.font = '700 12px JBMono, monospace'; x.fillText(price(last.c), padL + pw + 7, ly);
  // window change
  const chg = ((last.c - c[0].o) / c[0].o) * 100;
  const sp = $('#chart-title span'); if (sp) sp.innerHTML = `${esc(S.selected.dex || '')} · <b class="${cls(chg)}">${pct(chg, 1)}</b> over ${esc(d.label)}`;
  // hover
  if (S.hover >= 0 && S.hover < c.length) {
    const k = c[S.hover], cx = padL + off + step * S.hover + step / 2;
    x.strokeStyle = '#ffffff55'; x.lineWidth = 1; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(cx, padT); x.lineTo(cx, padT + ph); x.stroke(); x.setLineDash([]);
    const lines = [new Date(k.t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }), 'O ' + price(k.o), 'H ' + price(k.h), 'L ' + price(k.l), 'C ' + price(k.c), 'Vol ' + compact(k.v)];
    x.font = '500 12px JBMono, monospace'; const tw = Math.max(...lines.map((l) => x.measureText(l).width)) + 20, th = lines.length * 18 + 12;
    let bx = cx + 14; if (bx + tw > padL + pw) bx = cx - 14 - tw; const by = padT + 6;
    x.fillStyle = 'rgba(14,21,35,.96)'; x.strokeStyle = '#2a3a58'; x.beginPath(); x.roundRect(bx, by, tw, th, 8); x.fill(); x.stroke();
    x.fillStyle = '#d9e2f2'; x.textAlign = 'left'; lines.forEach((l, i) => { x.fillStyle = i === 0 ? '#8190a8' : '#e6edf8'; x.fillText(l, bx + 10, by + 16 + i * 18); });
  }
}
$('#chart').addEventListener('mousemove', (e) => {
  if (!S.ohlcv) return; const r = e.target.getBoundingClientRect(), n = S.ohlcv.candles.length, pw = r.width - 82, step = Math.min(pw / n, 26);
  const i = Math.floor((e.clientX - r.left - 4 - (pw - step * n)) / step); const h = i >= 0 && i < n ? i : -1; if (h !== S.hover) { S.hover = h; drawChart(); }
});
$('#chart').addEventListener('mouseleave', () => { S.hover = -1; drawChart(); });
window.addEventListener('resize', drawChart);

// ---------- loaders ----------
async function loadTop() {
  const [a, b] = await Promise.allSettled([api('/api/sol'), api('/api/ecosystem')]);
  if (a.status === 'fulfilled') renderSol(a.value); else $('#c-sol').innerHTML = `<div class="err-msg">${esc(a.reason.message)}</div>`;
  if (b.status === 'fulfilled') renderEco(b.value); else { $('#c-meme').innerHTML = $('#c-eco').innerHTML = `<div class="err-msg">${esc(b.reason.message)}</div>`; }
}
function stamp(ok = true) { $('#updated').textContent = ok ? 'Live · updated ' + new Date().toLocaleTimeString('en-GB') : 'Connection problem'; $('.dot').classList.toggle('err', !ok); }
async function refresh() {
  try { await Promise.all([loadTop(), loadPools(true)]); stamp(true); if (S.selected) { const cur = S.selected.address; loadChartQuiet(cur); } } catch { stamp(false); }
}
async function loadChartQuiet() { if (!S.selected) return; try { const r = await api(`/api/pools/${S.selected.address}/ohlcv?tf=${S.tf}`); S.ohlcv = r; drawChart(); } catch {} }
$('#pools').innerHTML = '<div class="skel row"></div>'.repeat(8);

// ---------- Brief ----------
let briefText = '', cardUrl = null;
$('#btn-brief').addEventListener('click', async () => {
  const btn = $('#btn-brief'); btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Building…';
  try {
    const [b, png] = await Promise.all([api('/api/brief'), fetch('/api/brief/card.png', { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error('Card render failed'); return r.blob(); })]);
    briefText = b.text;
    $('#brief-lines').innerHTML = b.lines.map((l, i) => `<li style="animation-delay:${i * 0.18}s">${esc(l)}</li>`).join('');
    if (cardUrl) URL.revokeObjectURL(cardUrl);
    cardUrl = URL.createObjectURL(png);
    $('#card-preview').innerHTML = `<img alt="Daily brief card" src="${cardUrl}">`;
    const dl = $('#btn-dl'); dl.href = cardUrl; dl.download = `solana-market-pulse-${new Date().toISOString().slice(0, 10)}.png`; dl.removeAttribute('aria-disabled');
    $('#btn-copy').disabled = false; $('#view-brief').classList.add('done');
  } catch (e) { $('#brief-lines').innerHTML = `<li class="empty down">Could not build the brief: ${esc(e.message)}</li>`; }
  btn.disabled = false; btn.textContent = 'Regenerate brief';
});
$('#btn-copy').addEventListener('click', () => copy(briefText, 'Brief copied'));

// ---------- Wallet ----------
function renderWallet(w) {
  const rows = w.tokens.map((t) => `<tr><td><div class="pool">${tokImg({ image: t.image, symbol: t.symbol })}<div style="min-width:0"><span class="nm" style="max-width:240px">${esc(t.symbol || 'Unknown token')}</span><span class="dx">${esc(t.name || short(t.mint))} · <a class="ext" target="_blank" rel="noopener" href="https://solscan.io/token/${esc(t.mint)}">${esc(short(t.mint))} ↗</a></span></div></div></td><td>${t.amount.toLocaleString('en-US', { maximumFractionDigits: 4 })}</td><td>${t.priceUsd != null ? price(t.priceUsd) : '–'}</td><td><b>${t.valueUsd != null ? money(t.valueUsd) : 'unpriced'}</b></td></tr>`).join('');
  $('#w-result').innerHTML = `
    <div class="wsum">
      <div class="card"><div class="label">Wallet</div><div class="big" style="font-size:20px;font-family:JBMono,monospace">${esc(short(w.address))}</div><div class="sub"><a class="ext" style="margin:0;color:var(--blue)" target="_blank" rel="noopener" href="https://solscan.io/account/${esc(w.address)}">View on Solscan ↗</a></div></div>
      <div class="card"><div class="label">SOL balance</div><div class="big">${w.sol.toLocaleString('en-US', { maximumFractionDigits: 4 })} SOL</div><div class="sub">${money(w.solValueUsd)} @ ${money(w.solPriceUsd)}</div></div>
      <div class="card"><div class="label">Token holdings</div><div class="big">${w.tokenCount}</div><div class="sub">${w.pricedCount} priced via Coingecko${w.nftLikeCount ? ' · ' + w.nftLikeCount + ' NFT-like hidden' : ''}</div></div>
      <div class="card"><div class="label">Est. total value</div><div class="big">${money(w.totalValueUsd)}</div><div class="sub">SOL + priced tokens</div></div>
    </div>
    <div class="card" style="margin-top:16px"><div class="card-head"><h2>SPL tokens</h2><span class="chip">getTokenAccountsByOwner → /onchain/…/tokens/multi</span></div>
      ${rows ? `<table class="wtable"><thead><tr><th>Token</th><th>Amount</th><th>Price</th><th>Value</th></tr></thead><tbody>${rows}</tbody></table>` : '<div class="empty" style="padding:16px">No SPL token balances in this wallet.</div>'}
      ${w.truncated ? `<div class="fine">Showing top 25 of ${w.tokenCount} tokens.</div>` : ''}</div>`;
}
async function lookup(addr) {
  addr = addr.trim(); if (!addr) return;
  $('#w-input').value = addr; $('#w-go').disabled = true; $('#w-go').innerHTML = '<span class="spin"></span> Reading…';
  $('#w-result').innerHTML = '<div class="wsum"><div class="card"><div class="skel" style="height:60px"></div></div><div class="card"><div class="skel" style="height:60px"></div></div><div class="card"><div class="skel" style="height:60px"></div></div><div class="card"><div class="skel" style="height:60px"></div></div></div>';
  try { renderWallet(await api('/api/wallet/' + encodeURIComponent(addr))); } catch (e) { $('#w-result').innerHTML = `<div class="card err-msg">${esc(e.message)}</div>`; }
  $('#w-go').disabled = false; $('#w-go').textContent = 'Look up';
}
$('#w-go').addEventListener('click', () => lookup($('#w-input').value));
$('#w-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') lookup(e.target.value); });
$('#w-phantom').addEventListener('click', async () => {
  const prov = (window.phantom && window.phantom.solana) || (window.solana && window.solana.isPhantom ? window.solana : null);
  if (!prov || !prov.isPhantom) { $('#w-note').innerHTML = 'Phantom wasn’t detected in this browser. <a href="https://phantom.com/download" target="_blank" rel="noopener" style="color:var(--blue)">Get Phantom</a> or paste any address above. Read-only either way.'; return; }
  try { const r = await prov.connect(); lookup(r.publicKey.toString()); $('#w-phantom-label').textContent = 'Connected'; } // connect() only shares the public address; we never request signatures
  catch { toast('Phantom connection was cancelled'); }
});
$('#w-input').addEventListener('input', () => { $('#w-phantom-label').textContent = 'Connect Phantom'; });

// ---------- API tab ----------
async function loadMeta() {
  try {
    const m = await api('/api/meta'); const byEp = Object.fromEntries(m.stats.map((s) => [s.endpoint, s]));
    $('#api-table tbody').innerHTML = m.panels.map((p) => p.endpoints.map((ep, i) => { const s = byEp[ep];
      return `<tr style="${i ? 'border-top:0' : ''}"><td>${i ? '' : esc(p.panel)}</td><td><code>${esc(ep)}</code></td><td class="r">${s ? s.calls : '–'}</td><td class="r">${s ? s.cacheHits : '–'}</td><td class="r">${s && s.lastFetch ? ago(s.lastFetch) : '–'}</td></tr>`; }).join('')).join('');
  } catch (e) { $('#api-table tbody').innerHTML = `<tr><td colspan="5" class="err-msg">${esc(e.message)}</td></tr>`; }
}
$('#btn-copy-curl').addEventListener('click', () => copy($('#curl').textContent, 'Snippet copied'));

// ---------- boot ----------
$('#w-example').addEventListener('click', (e) => lookup(e.target.textContent));
show(location.hash.slice(1) || 'pulse');
refresh();
setInterval(refresh, 60000);
})();
