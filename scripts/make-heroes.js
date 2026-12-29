// Builds src/js/games/heroes-data.js from the character art in assets/heroes/<skin>/ (ComfyUI; the Boy's and Girl's frames,
// in all three skin tones, from scripts/make-hero-kids.py):
// idle.png is the east-facing still, walk_0..7.png an east-facing walk cycle; optional idle_0..7.png an idle cycle and
// jump_0, jump_1... rising to falling (2 or 4). Each skin becomes one sprite sheet: frame 0 the still, frames 1-8 the walk,
// then the idle and jump frames, all frames lined up on the character's feet and cropped to
// the smallest box that fits every frame, centred left-right so flipping the sprite doesn't shift it.
// Maze (top-down) art is in assets/heroes/<skin>/td/: <dir>.png still and walk_<dir>_0..7.png for south, east, north
// and west (ComfyUI, seen from the front / side / back, slightly from above), and optional idle_<dir>_0..7.png. It becomes a
// second sheet per skin, a row per direction (still, the walk, then the idle), in that direction order, all kept where they sit on their canvas, cropped to fit them all.
// Sheets are lossy WebP with transparency (quality .9: about a third of the PNG size, no visible difference); the stills
// (idle, for menus and thumbnails) stay PNG.
// Usage: node scripts/make-heroes.js   (needs Chrome: set CHROME_PATH if it isn't found)
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const ROOT = path.join(__dirname, '..');
const SKINS = ['boy', 'boy_medium', 'boy_dark', 'girl', 'girl_medium', 'girl_dark'];
const TD_DIRS = ['south', 'east', 'north', 'west'];                 // the maze sheet's direction order (heroes.js TD_DIRS)
const OUT = path.join(ROOT, 'src', 'js', 'games', 'heroes-data.js');
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));

(async () => {
  if (!CHROME) throw new Error('Chrome not found: set CHROME_PATH');
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  const page = await b.newPage();
  const out = {};
  for (const id of SKINS) {
    const dir = path.join(ROOT, 'assets', 'heroes', id);
    // optional extras after the walk: idle_0..7 (a breathing idle cycle) and jump_0.. (rising to falling)
    const extra = n => Array.from({ length: 8 }, (_, i) => `${n}_${i}.png`).filter(f => fs.existsSync(path.join(dir, f)));
    const idles = extra('idle'), jumps = extra('jump');
    const files = ['idle.png', ...Array.from({ length: 8 }, (_, i) => `walk_${i}.png`), ...idles, ...jumps];
    const srcs = files.map(f => 'data:image/png;base64,' + fs.readFileSync(path.join(dir, f)).toString('base64'));
    out[id] = await page.evaluate(async srcs => {
      const imgs = await Promise.all(srcs.map(s => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = s; })));
      // each frame's drawn box, measured from its canvas centre (x) and its lowest drawn pixel (y)
      const boxes = imgs.map(img => {
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
        for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        return { img, cx: img.width / 2, x0, x1, y0, y1 };
      });
      const half = Math.ceil(Math.max(...boxes.map(q => Math.max(q.cx - q.x0, q.x1 + 1 - q.cx)))), up = Math.max(...boxes.map(q => q.y1 + 1 - q.y0));
      const fw = half * 2, fh = up;
      const sheet = document.createElement('canvas'); sheet.width = fw * imgs.length; sheet.height = fh;
      const sg = sheet.getContext('2d'); sg.imageSmoothingEnabled = false;
      boxes.forEach((q, i) => sg.drawImage(q.img, Math.round(i * fw + half - q.cx), fh - (q.y1 + 1)));   // feet on the bottom row, canvas centre in the middle
      const idle = document.createElement('canvas'); idle.width = fw; idle.height = fh;
      idle.getContext('2d').drawImage(sheet, 0, 0, fw, fh, 0, 0, fw, fh);
      return { fw, fh, frames: imgs.length, still: boxes[0].y1 + 1 - boxes[0].y0, sheet: sheet.toDataURL('image/webp', .9), idle: idle.toDataURL('image/png') };
    }, srcs);
    out[id].anims = { walk: [1, 8] };   // frame ranges (not .idle: that's the still's PNG)
    if (idles.length) out[id].anims.idle = [9, 8 + idles.length];
    if (jumps.length) out[id].anims.jump = [9 + idles.length, 8 + idles.length + jumps.length];
    console.log(`${id}: ${out[id].fw}x${out[id].fh} frames, ${out[id].frames} frames, sheet ${Math.round(out[id].sheet.length / 1024)} KB`);
    const tdDir = path.join(dir, 'td');
    if (fs.existsSync(tdDir)) {
      const tdIdle = Array.from({ length: 8 }, (_, i) => i).filter(i => TD_DIRS.every(d => fs.existsSync(path.join(tdDir, `idle_${d}_${i}.png`))));
      const tdFiles = TD_DIRS.flatMap(d => [`${d}.png`, ...Array.from({ length: 8 }, (_, i) => `walk_${d}_${i}.png`), ...tdIdle.map(i => `idle_${d}_${i}.png`)]);
      const tdSrcs = tdFiles.map(f => 'data:image/png;base64,' + fs.readFileSync(path.join(tdDir, f)).toString('base64'));
      out[id].td = await page.evaluate(async (srcs, per) => {
        const imgs = await Promise.all(srcs.map(s => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = s; })));
        // frames are centred on their canvases, but walk canvases can be a little bigger than the still's:
        // line frames up on their canvas centres (ox / oy shift each one onto the largest canvas)
        const CW = Math.max(...imgs.map(i => i.width)), CH = Math.max(...imgs.map(i => i.height));
        const boxes = imgs.map(img => {
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
          const g = c.getContext('2d'); g.drawImage(img, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height).data, ox = Math.round((CW - img.width) / 2), oy = Math.round((CH - img.height) / 2);
          let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
          for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
          return { img, ox, oy, x0: x0 + ox, x1: x1 + ox, y0: y0 + oy, y1: y1 + oy };
        });
        const X0 = Math.min(...boxes.map(q => q.x0)), X1 = Math.max(...boxes.map(q => q.x1)), Y0 = Math.min(...boxes.map(q => q.y0)), Y1 = Math.max(...boxes.map(q => q.y1));
        const fw = X1 + 1 - X0, fh = Y1 + 1 - Y0;
        const sheet = document.createElement('canvas'); sheet.width = fw * per; sheet.height = fh * imgs.length / per;   // a row per direction: one long row would be too wide for some phones
        const sg = sheet.getContext('2d'); sg.imageSmoothingEnabled = false;
        boxes.forEach((q, i) => sg.drawImage(q.img, (i % per) * fw - X0 + q.ox, Math.floor(i / per) * fh + q.oy - Y0));
        const s0 = boxes[0], idle = document.createElement('canvas'); idle.width = fw; idle.height = fh;
        idle.getContext('2d').drawImage(sheet, 0, 0, fw, fh, 0, 0, fw, fh);
        // the point that sits on the middle of a maze cell: the south still's centre left-right, and 62% of the way
        // down its figure (between the waist and the feet), so the head reaches up into the cell above a little
        return { fw, fh, frames: imgs.length, per, still: s0.y1 + 1 - s0.y0, ox: ((s0.x0 + s0.x1 + 1) / 2 - X0) / fw, oy: (s0.y0 + .62 * (s0.y1 + 1 - s0.y0) - Y0) / fh,
          sheet: sheet.toDataURL('image/webp', .9), idle: idle.toDataURL('image/png') };
      }, tdSrcs, 9 + tdIdle.length);
      console.log(`${id} top-down: ${out[id].td.fw}x${out[id].td.fh} frames, ${out[id].td.frames} frames, sheet ${Math.round(out[id].td.sheet.length / 1024)} KB`);
    }
  }
  await b.close();
  const js = '// Generated by scripts/make-heroes.js from assets/heroes. Do not edit by hand.\n' +
    '// Per skin: fw x fh frame size, frames (0 = still; anims: walk, idle, jump = [first, last] frame; jump = rising to falling), still = the still figure\'s drawn height, sheet (WebP) and idle (PNG).\n' +
    '// td: the maze (top-down) sheet, a row of `per` frames per direction (south, east, north, west: still, 8 of walk, then the idle if it has one), ox / oy = the point on a cell\'s centre.\n' +
    'export const HERO_ART = ' + JSON.stringify(out, null, 1) + ';\n';
  fs.writeFileSync(OUT, js);
  console.log('wrote', path.relative(ROOT, OUT), Math.round(js.length / 1024), 'KB');
})().catch(e => { console.error(e); process.exit(1); });
