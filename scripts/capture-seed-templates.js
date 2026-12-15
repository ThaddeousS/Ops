// Captures the level creator's starting templates (one per platformer scroll direction, manual and auto, plus static and
// maze) as saved records, into scripts/seed-templates.json. make-seeded.js starts its seeded platformer levels from these
// and changes their look, collectables and settings, so it can stay plain Node.
//
//   npm run build:only && node scripts/capture-seed-templates.js
//
// Uses headless Chrome (puppeteer-core) on dist/index.html at a phone-shaped size, offline (the API is blocked, so the
// page runs in local mode).
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'seed-templates.json');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const ROUTES = ['right', 'right-auto', 'left', 'left-auto', 'top', 'top-auto', 'bottom', 'bottom-auto', 'static', 'maze'];

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-swiftshader'] });
  const out = {};
  try {
    for (const route of ROUTES) {
      const page = await browser.newPage();
      await page.setViewport({ width: 430, height: 860, deviceScaleFactor: 1 });
      await page.setRequestInterception(true);
      page.on('request', r => (/^https?:/.test(r.url()) ? r.abort() : r.continue()));
      await page.evaluateOnNewDocument(() => {
        let P;
        Object.defineProperty(window, 'Phaser', { configurable: true, get() { return P; }, set(v) { const G = v.Game; v.Game = class extends G { constructor(c) { super(c); window.__g = this; } }; P = v; } });
      });
      await page.goto('file:///' + path.join(ROOT, 'dist/index.html').replace(/\\/g, '/') + '#build-' + route);
      await page.waitForFunction(() => window.__g && __g.scene.scenes[0] && __g.scene.scenes[0].api, { timeout: 30000 });
      await new Promise(r => setTimeout(r, 1500));
      const rec = await page.evaluate(() => __g.scene.scenes[0].api.snapshot());
      delete rec.id; delete rec.updated;
      out[route] = rec;
      console.log(route.padEnd(12) + rec.mode + ' / ' + rec.scroll + '  ' + rec.W + ' x ' + rec.H + '  ' + rec.level.length + ' objects');
      await page.close();
    }
  } finally { await browser.close(); }
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
  console.log('written to ' + path.relative(ROOT, OUT));
})().catch(e => { console.error(e); process.exit(1); });
