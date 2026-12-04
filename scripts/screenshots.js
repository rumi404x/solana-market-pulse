// Takes 1280x800 screenshots of the main views with headless Chromium.
// Usage: node scripts/screenshots.js [outDir]   (server must be running on PORT, default 3000)
const { chromium } = require('playwright-core');
const fs = require('fs');
const out = process.argv[2] || '/workspace/solana-market-pulse-shots';
const base = `http://127.0.0.1:${process.env.PORT || 3000}`;
const exe = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
  const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage();
  pg.on('console', (m) => m.type() === 'error' && console.log('console error:', m.text()));
  pg.on('pageerror', (e) => console.log('page error:', e.message));
  await pg.goto(base + '/#pulse'); await pg.waitForSelector('#pools tbody tr'); await pg.waitForSelector('#c-sol .sol-price'); await pg.waitForTimeout(2500);
  await pg.screenshot({ path: out + '/01-pulse-trending.png' });
  const box = await pg.locator('#chart').boundingBox(); await pg.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.4); await pg.waitForTimeout(300);
  await pg.screenshot({ path: out + '/02-pulse-chart-hover.png' });
  await pg.click('#seg-main button[data-m=new]'); await pg.waitForTimeout(2500);
  await pg.screenshot({ path: out + '/03-pulse-new-pools.png' });
  await pg.click('#tabs button[data-view=brief]'); await pg.click('#btn-brief'); await pg.waitForSelector('#card-preview img'); await pg.waitForTimeout(2200);
  await pg.screenshot({ path: out + '/04-daily-brief.png' });
  await pg.click('#tabs button[data-view=wallet]'); await pg.click('#w-example'); await pg.waitForSelector('.wtable', { timeout: 60000 }); await pg.waitForTimeout(1500);
  await pg.screenshot({ path: out + '/05-wallet.png' });
  await pg.click('#tabs button[data-view=api]'); await pg.waitForTimeout(800);
  await pg.screenshot({ path: out + '/06-powered-by.png' });
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
