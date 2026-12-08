// Makes the sample recorded-run videos the seed script gives fake players (server/scripts/sample-runs/*.webm): one
// short clip per built-in game, drawn on a canvas in the style of the app's own recordings (score banner, the game
// picture with a camera bubble, or the camera full size, and the result card at the end), with a cartoon player in
// place of a real camera and little beeps for sound. Recorded with MediaRecorder in headless Chrome.
//
//   npm run server:samples        (from the project root; overwrites the files in sample-runs)
//
// Needs Google Chrome (or Chromium / Edge) installed; set CHROME_PATH if it isn't found. Uses puppeteer-core (a root
// dev dependency), which drives that browser without downloading one. The clips record in real time, all at once,
// so it takes about 10 seconds. Change GAMES below to change them; keep the seed script's SAMPLES (score text,
// duration) in step.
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

const GAMES = [
  { file: 'tap-rush', name: 'Tap Rush', c1: '#5b2a86', c2: '#e0457b', secs: 8, kind: 'taps', face: '#f2c79b', shirt: '#3a7bd5' },
  { file: 'reflex', name: 'Reflex', c1: '#12304f', c2: '#1d7a8c', secs: 7, kind: 'reflex', face: '#c68e5f', shirt: '#e0457b' },
  { file: 'stack', name: 'Stack', c1: '#1a1f4d', c2: '#7b3fa0', secs: 9, kind: 'stack', face: '#e8b98f', shirt: '#2f8f5b' },
  { file: 'flappy-hop', name: 'Flappy Hop', c1: '#0e5a8a', c2: '#79d2de', secs: 9, kind: 'flap', face: '#8d5a3b', shirt: '#ffb020' },
  { file: 'echo', name: 'Echo', c1: '#2b1a4d', c2: '#1d4f6b', secs: 8, kind: 'echo', face: '#f5d0b0', shirt: '#7b3fa0' },
  { file: 'count-up', name: 'Count Up', c1: '#0f4c3a', c2: '#2f8f5b', secs: 8, kind: 'count', face: '#a86d45', shirt: '#d9822b' },
];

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
          if (G.kind === 'taps') {                                  // camera full size, dots shown as a "tap" overlay count
            camFull = true;
            if (fresh && step % 2 === 0) { st.score++; beep(dest, 600 + rnd() * 500); dots.push({ x: 80 + rnd() * 380, y: 260 + rnd() * 520, t }); }
            scoreTxt = String(st.score); info = Math.max(0, 20 - t * 2.5).toFixed(1) + 's'; res = [st.score + ' taps', 'in 20 seconds'];
          } else if (G.kind === 'reflex') {
            camFull = true;
            const phase = t % 2.4; if (fresh && step % 10 === 5) beep(dest, 880, .15);
            scoreTxt = phase > 1.6 ? '214 ms' : '\u2014'; info = 'Round ' + (1 + Math.floor(t / 2.4)) + '/3'; res = ['221 ms', 'Average \u00b7 214 / 228 / 221 ms'];
          } else if (G.kind === 'echo') {
            camFull = true;
            if (fresh) beep(dest, [330, 392, 494, 587][step % 4], .12);
            scoreTxt = String(Math.floor(t / 1.6)); info = 'Your turn'; res = [Math.floor(end / 1.6) + ' rounds', 'Pattern length reached: ' + (Math.floor(end / 1.6) + 2)];
          } else if (G.kind === 'count') {
            camFull = true;
            if (fresh) beep(dest, 500 + step * 25, .06);
            scoreTxt = Math.min(t, end).toFixed(1) + 's'; info = 'Next: ' + Math.min(25, 1 + step); res = [end.toFixed(2) + ' s', 'No mistakes!'];
          } else if (G.kind === 'stack') {
            const top = 120, floors = Math.min(Math.floor(t / .7), Math.floor(end / .7));
            if (fresh && step % 3 === 0) beep(dest, 300 + floors * 30, .1);
            for (let k = 0; k < floors; k++) { const w = 300 - k * 9; g.fillStyle = `hsl(${(k * 27) % 360} 70% 58%)`; g.fillRect(W / 2 - w / 2 + Math.sin(k) * 8, H - 60 - (k + 1) * 44, w, 40); }
            const w = 300 - floors * 9, x = W / 2 - w / 2 + Math.sin(t * 3) * 120;
            if (t < end) { g.fillStyle = `hsl(${(floors * 27) % 360} 70% 58%)`; g.fillRect(x, top + 60, w, 40); }
            scoreTxt = String(floors); res = [floors + ' floors', 'How high can you go?'];
          } else if (G.kind === 'flap') {
            const by = 460 + Math.sin(t * 3.2) * 90 + (t > end ? (t - end) * 400 : 0);
            if (fresh && step % 3 === 0) beep(dest, 700, .07);
            for (let k = 0; k < 4; k++) { const px = ((W + 200) - ((t * 165 + k * 260) % (W + 300))); const gy = 300 + ((k * 137) % 260); g.fillStyle = '#2ecc71'; g.fillRect(px, 84, 58, gy - 84); g.fillRect(px, gy + 200, 58, H); }
            g.fillStyle = '#e8c36a'; g.fillRect(0, H - 22, W, 22);
            g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(150, by, 16, 0, 7); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.arc(156, by - 4, 3, 0, 7); g.fill();
            st.score = Math.floor(Math.min(t, end) / 1.6); scoreTxt = String(st.score); res = [st.score + ' pipes', 'Tap to try again.'];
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
  await b.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
