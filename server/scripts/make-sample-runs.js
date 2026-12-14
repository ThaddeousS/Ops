// Makes the sample recorded-run videos the seed script gives fake players (server/scripts/sample-runs/*.webm): one
// short clip per kind of game made in the creators (Stack, Target, Match, Pictured), each named after the first seeded
// game of that kind (src/js/games/seeded.json, from `npm run seeded`), drawn on a canvas in the style of the app's own recordings (score banner, the game
// picture with a camera bubble, or the camera full size, and the result card at the end), with a cartoon player in
// place of a real camera and little beeps for sound. Recorded with MediaRecorder in headless Chrome.
//
//   npm run server:samples        (from the project root; overwrites the files in sample-runs)
//
// Needs Google Chrome (or Chromium / Edge) installed; set CHROME_PATH if it isn't found. Uses puppeteer-core (a root
// dev dependency), which drives that browser without downloading one. The clips record in real time, all at once,
// so it takes about 10 seconds. Also writes sample-runs/samples.json (file, game name, score text, length), which the
// seed script reads.
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'sample-runs');
fs.mkdirSync(OUT, { recursive: true });

const CHROME = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find((p) => fs.existsSync(p));
if (!CHROME) { console.error('Chrome not found. Set CHROME_PATH to your Chrome, Chromium or Edge executable.'); process.exit(1); }

const SEEDED = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'js', 'games', 'seeded.json'), 'utf8'));
const first = (mode) => SEEDED.find((r) => r.mode === mode);
const GAMES = [
  { file: 'stack', rec: first('stack'), c1: '#1a1f4d', c2: '#7b3fa0', secs: 9, kind: 'stack', face: '#e8b98f', shirt: '#2f8f5b' },
  { file: 'target', rec: first('target'), c1: '#10223f', c2: '#0f5f63', secs: 9, kind: 'target', face: '#c68e5f', shirt: '#e0457b' },
  { file: 'match', rec: first('match'), c1: '#14183a', c2: '#2d4fa8', secs: 9, kind: 'match', face: '#f2c79b', shirt: '#3a7bd5' },
  { file: 'pictured', rec: first('pictured'), c1: '#1d1640', c2: '#7b3fa0', secs: 10, kind: 'pictured', face: '#a86d45', shirt: '#d9822b' },
].map((g) => ({ ...g, name: g.rec.name }));

(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage();
  await p.goto('about:blank');
  const results = await p.evaluate(async (GAMES) => {
    const W = 540, H = 960;
    const ac = new AudioContext(); await ac.resume();
    function beep(dest, freq, len = 0.08) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = freq; o.type = 'triangle';
      g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + len);
      o.connect(g); g.connect(dest); o.start(); o.stop(ac.currentTime + len + 0.02);
    }
    const font = (w, s) => `${w} ${s}px system-ui, Segoe UI, sans-serif`;
    function face(g, cx, cy, r, t, skin, shirt, big) {         // a cartoon player in the camera
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip();
      g.fillStyle = big ? '#39424e' : '#556070'; g.fillRect(cx - r, cy - r, r * 2, r * 2);
      g.fillStyle = shirt; g.beginPath(); g.ellipse(cx, cy + r * 1.05, r * .85, r * .6, 0, 0, 7); g.fill();
      const bob = Math.sin(t * 2.2) * r * .03, hx = cx + Math.sin(t * 1.3) * r * .05, hy = cy - r * .08 + bob;
      g.fillStyle = skin; g.beginPath(); g.ellipse(hx, hy, r * .42, r * .5, 0, 0, 7); g.fill();
      g.fillStyle = '#2a1d14'; g.beginPath(); g.ellipse(hx, hy - r * .36, r * .44, r * .2, 0, Math.PI, 0); g.fill();
      const blink = (t % 3.1) < .12 ? .15 : 1;
      g.fillStyle = '#1a1a1a';
      for (const s of [-1, 1]) { g.beginPath(); g.ellipse(hx + s * r * .15, hy - r * .05, r * .045, r * .06 * blink, 0, 0, 7); g.fill(); }
      const smile = .5 + .5 * Math.sin(t * .9);
      g.strokeStyle = '#7a2e2e'; g.lineWidth = Math.max(2, r * .04); g.beginPath(); g.arc(hx, hy + r * .15, r * (.1 + .06 * smile), .15 * Math.PI, .85 * Math.PI); g.stroke();
      g.restore();
    }
    function banner(g, name, score, info) {
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, 0, W, 84); g.textBaseline = 'middle';
      g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = font(700, 30); g.fillText(name, 22, 34);
      g.font = font(500, 20); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText('Sample run', 22, 64);
      g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = font(800, 36); g.fillText(score, W - 22, 34);
      if (info) { g.font = font(500, 20); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText(info, W - 22, 64); }
    }
    function result(g, title, detail) {
      g.fillStyle = 'rgba(8,10,18,.72)'; g.fillRect(40, H / 2 - 120, W - 80, 200);
      g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = font(800, 44); g.fillText(title, W / 2, H / 2 - 52);
      g.font = font(500, 24); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(detail, W / 2, H / 2 + 4);
    }
    async function make(G) {
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const g = cv.getContext('2d'), dest = ac.createMediaStreamDestination();
      const stream = cv.captureStream(30); dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      const mr = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8,opus', videoBitsPerSecond: 450000, audioBitsPerSecond: 48000 });
      const chunks = []; mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const done = new Promise((r) => { mr.onstop = r; });
      const st = { score: 0, last: -1, events: 0 };
      const rnd = (() => { let s = G.secs * 9301 + G.name.length * 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); })();
      const dots = [];
      mr.start(500);
      const t0 = performance.now(), end = G.secs - 1.4;          // the last 1.4 s show the result
      await new Promise((resolve) => {
        function frame() {
          const t = (performance.now() - t0) / 1000;
          if (t >= G.secs) return resolve();
          const bg = g.createLinearGradient(0, 0, W * .6, H); bg.addColorStop(0, G.c1); bg.addColorStop(1, G.c2); g.fillStyle = bg; g.fillRect(0, 0, W, H);
          const step = Math.floor(t * 4), fresh = step !== st.last && t < end; if (fresh) st.last = step;
          let scoreTxt = '', info = '', camFull = false, res = null;
          const clock = Math.min(t, end);
          if (G.kind === 'stack') {
            const top = 120, floors = Math.min(Math.floor(t / .7), Math.floor(end / .7));
            if (fresh && step % 3 === 0) beep(dest, 300 + floors * 30, .1);
            for (let k = 0; k < floors; k++) { const w = 300 - k * 9; g.fillStyle = `hsl(${(k * 27) % 360} 70% 58%)`; g.fillRect(W / 2 - w / 2 + Math.sin(k) * 8, H - 60 - (k + 1) * 44, w, 40); }
            const w = 300 - floors * 9, x = W / 2 - w / 2 + Math.sin(t * 3) * 120;
            if (t < end) { g.fillStyle = '#fff'; g.globalAlpha = .92; g.fillRect(x, top + 60, w, 40); g.globalAlpha = 1; }
            scoreTxt = String(floors); res = [floors + ' floors', 'How high can you go?'];
          } else if (G.kind === 'target') {                         // bullseyes pop up; a tap every 0.75 s, one wrong one
            const bull = (x, y, r, c) => { [[1, c], [.72, '#fff'], [.48, c], [.2, '#fff']].forEach(([f, cc]) => { g.fillStyle = cc; g.beginPath(); g.arc(x, y, r * f, 0, 7); g.fill(); }); };
            for (let k = 0; k < 4; k++) {
              const life = (t + k * .45) % 1.8, seed = Math.floor((t + k * .45) / 1.8) * 7 + k;
              const x = 90 + ((seed * 97) % 360), y = 220 + ((seed * 173) % 560), r = 54 * Math.min(1, life * 6) * (1 - Math.max(0, life - 1.5) * 3);
              if (r > 1) bull(x, y, r, k % 2 ? '#3b82f6' : '#ef4444');
            }
            if (fresh && step % 3 === 0) { st.score++; beep(dest, 700 + rnd() * 300, .07); dots.push({ x: 120 + rnd() * 300, y: 300 + rnd() * 400, t }); }
            const strikes = t > end * .6 ? 1 : 0;
            scoreTxt = String(st.score); info = 'Strike ' + strikes + ' of 3'; res = [st.score + ' hits', 'How many can you hit?'];
          } else if (G.kind === 'match') {                          // a board of coloured squares turning one by one to the goal
            const cols = 4, rows = 5, cell = 96, x0 = (W - cols * cell) / 2, y0 = 220, cs = ['#ef4444', '#3b82f6', '#22c55e'];
            const done = Math.floor(clock / end * cols * rows * 1.05);
            if (fresh && step % 2 === 0 && t < end) beep(dest, 520 + (step % 5) * 60, .06);
            for (let k = 0; k < cols * rows; k++) {
              const c = k < done ? 0 : 1 + ((k * 7) % 2);
              g.fillStyle = cs[c]; g.beginPath(); g.roundRect(x0 + (k % cols) * cell + 5, y0 + Math.floor(k / cols) * cell + 5, cell - 10, cell - 10, 14); g.fill();
            }
            scoreTxt = clock.toFixed(1) + 's'; info = 'Make every square red'; res = ['All matched!', '4 \u00d7 5 board in ' + end.toFixed(2) + 's.'];
          } else if (G.kind === 'pictured') {                       // a picture in 12 pieces, flying back into place
            const pw = 420, ph = 315, px = (W - pw) / 2, py = 300, cols = 4, rows = 3;
            g.setLineDash([10, 8]); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.strokeRect(px, py, pw, ph); g.setLineDash([]);
            for (let k = 0; k < cols * rows; k++) {
              const cx = k % cols, cy = Math.floor(k / cols), hx = px + cx * pw / cols, hy = py + cy * ph / rows;
              const at = 1 + k * (end - 1.5) / (cols * rows), p = Math.max(0, Math.min(1, (t - at) / .5));
              const sx = 40 + ((k * 131) % 420), sy = k % 2 ? 130 + ((k * 61) % 90) : 680 + ((k * 89) % 150), e = p * p * (3 - 2 * p);
              const x = sx + (hx - sx) * e, y = sy + (hy - sy) * e;
              const gr = g.createLinearGradient(px, py, px + pw, py + ph); gr.addColorStop(0, '#6ec3ff'); gr.addColorStop(.6, '#ffd23f'); gr.addColorStop(1, '#2f8f5b');
              g.save(); g.translate(x - hx, y - hy); g.beginPath(); g.rect(hx, hy, pw / cols, ph / rows); g.clip(); g.fillStyle = gr; g.fillRect(px, py, pw, ph);
              g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(px + pw * .72, py + ph * .3, 40, 0, 7); g.fill(); g.fillStyle = '#2f8f5b'; g.beginPath(); g.moveTo(px, py + ph); g.lineTo(px + pw * .35, py + ph * .45); g.lineTo(px + pw * .7, py + ph); g.fill();
              g.restore(); g.strokeStyle = p >= 1 ? '#ffd23f' : 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.strokeRect(x, y, pw / cols, ph / rows);
              if (fresh && Math.abs(t - at - .5) < .13) beep(dest, 880, .08);
            }
            scoreTxt = clock.toFixed(1) + 's'; info = 'Drag the pieces back'; res = ['Picture complete!', '12 pieces in ' + end.toFixed(2) + 's.'];
          }
          if (camFull) {
            face(g, W / 2, H / 2 + 40, 460, t, G.face, G.shirt, true);
            for (const d of dots) { const a = t - d.t; if (a < .5) { g.strokeStyle = `rgba(255,255,255,${1 - a * 2})`; g.lineWidth = 6; g.beginPath(); g.arc(d.x, d.y, 30 + a * 80, 0, 7); g.stroke(); } }
            const shade = g.createLinearGradient(0, 0, 0, 260); shade.addColorStop(0, 'rgba(0,0,0,.55)'); shade.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = shade; g.fillRect(0, 0, W, 260);
          } else {
            const rad = 82, cx = 18 + rad, cy = H - 18 - rad;
            face(g, cx, cy, rad, t, G.face, G.shirt, false);
            g.lineWidth = 6; g.strokeStyle = '#fff'; g.beginPath(); g.arc(cx, cy, rad, 0, 7); g.stroke();
          }
          banner(g, G.name, scoreTxt, info);
          g.fillStyle = '#ff3b4f'; g.beginPath(); g.arc(W - 74, 112, 8, 0, 7); g.fill();
          g.fillStyle = '#fff'; g.font = font(700, 20); g.textAlign = 'left'; g.fillText('0:' + String(Math.floor(t)).padStart(2, '0'), W - 60, 113);
          if (t >= end && res) result(g, res[0], res[1]);
          requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
      mr.stop(); await done;
      const blob = new Blob(chunks, { type: 'video/webm' });
      const buf = new Uint8Array(await blob.arrayBuffer());
      let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      return { file: G.file, b64: btoa(bin) };
    }
    return Promise.all(GAMES.map(make));
  }, GAMES);
  for (const r of results) {
    const f = path.join(OUT, r.file + '.webm');
    fs.writeFileSync(f, Buffer.from(r.b64, 'base64'));
    console.log(`${r.file}.webm  ${Math.round(fs.statSync(f).size / 1024)} KB`);
  }
  // what the seed script needs to list them: the game they belong to, the score the clip ends on, its length
  const end = (G) => G.secs - 1.4;
  const score = (G) => G.kind === 'stack' ? Math.floor(end(G) / .7) + ' floors' : G.kind === 'target' ? Math.ceil(end(G) * 4 / 3) + ' hits' : end(G).toFixed(2) + 's';
  fs.writeFileSync(path.join(OUT, 'samples.json'), JSON.stringify(GAMES.map((G) => ({ file: G.file + '.webm', game: G.name, score: score(G), duration: G.secs })), null, 1) + '\n');
  console.log('samples.json');
  await b.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
