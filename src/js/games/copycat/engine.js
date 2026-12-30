// Copy Cat, a memory puzzle: a round board of coloured pads around a hub. The board lights a pattern, one pad at a
// time, each with its own tone; the player taps it back in the same order. Every round the pattern is one pad longer.
// A wrong pad, or no tap within the response time, ends the run; the score is the rounds repeated.
// Settings: pads (how many colours, PADS), wait (seconds the board waits for each tap, WAIT), flash (seconds each
// pad lights for while the pattern plays, FLASH) and gap (the pause between pads then, GAP_S): flash and gap set how
// long the watch phase takes (watchTime).
// Use Images (Premium, games/faces.js, as in Match and Stack): useImgs plus img<k> / imgBy<k> per colour; a pad
// with a picture shows it inside a rim of its colour, dimmed until it lights up, and glows in its colour when lit.
// Record: { id, mode: 'copycat', pads, wait, flash, gap, useImgs, img0..img7, imgBy0..7, updated, name, level: [], player: {} }. tidyCopycat(rec) clamps one.
import { bgSvg, scenery } from '../scenery.js';
import { playSfx, playTone } from '../sfx.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { canvasDensity } from '../density.js';
import { countdown, onTouch } from '../countdown.js';

// clockwise from the top left; tones a pentatonic scale, low to high
export const COLOURS = [
  { id: 'green', name: 'Green', c: '#22c55e', f: 262 },
  { id: 'red', name: 'Red', c: '#ef4444', f: 330 },
  { id: 'blue', name: 'Blue', c: '#3b82f6', f: 392 },
  { id: 'yellow', name: 'Yellow', c: '#facc15', f: 440 },
  { id: 'purple', name: 'Purple', c: '#a855f7', f: 523 },
  { id: 'orange', name: 'Orange', c: '#f97316', f: 587 },
  { id: 'pink', name: 'Pink', c: '#ec4899', f: 659 },
  { id: 'teal', name: 'Teal', c: '#14b8a6', f: 784 }
];
export const PADS = { min: 2, max: 8, def: 4 };
export const WAIT = { min: 1, max: 10, step: .5, def: 3 };                      // seconds
export const FLASH = { min: .2, max: 1.5, step: .1, def: .5 };                  // seconds
export const GAP_S = { min: .1, max: 1.5, step: .05, def: .2 };                 // seconds (before this setting the gap was 40% of the flash, about .2 s)
export const BG = ['#1b1446', '#0f5e73'];
const num = (v, o) => { const n = Math.round(+v / o.step) * o.step; return n >= o.min - 1e-9 && n <= o.max + 1e-9 ? +n.toFixed(2) : o.def; };
export function tidyCopycat(r) {
  const p = Math.round(+r.pads);
  r.pads = p >= PADS.min && p <= PADS.max ? p : PADS.def;
  r.wait = num(r.wait, WAIT); r.flash = num(r.flash, FLASH); r.gap = num(r.gap, GAP_S);
  r.useImgs = r.useImgs === true;
  for (let k = 0; k < PADS.max; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id);
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    const by = r['imgBy' + k];
    if (web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  }
  if (!Array.isArray(r.level)) r.level = [];
  if (!r.player || typeof r.player !== 'object') r.player = {};
  return r;
}
export const secs = v => (+v).toFixed(2).replace(/0$/, '').replace(/\.0$/, '') + ' s';
export const watchTime = (r, len) => len * r.flash + (len - 1) * r.gap;           // seconds the pattern takes to play
// pad k's picture id, or null (images off, or none picked); the web pictures' credits (for the feed text)
export const padImg = (r, k) => r.useImgs && k < r.pads && r['img' + k] ? r['img' + k] : null;
const IMG_DIM = 'rgba(0,0,0,.3)', IMG_LIT = 'rgba(255,255,255,.28)';
const bbox = pts => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };
export const padsText = r => tidyCopycat({ ...r }).pads + ' colours';

// colour helpers: mix a hex colour toward white (t > 0) or black (t < 0)
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const shade = (h, t) => '#' + rgb(h).map(v => Math.round(t > 0 ? v + (255 - v) * t : v * (1 + t)).toString(16).padStart(2, '0')).join('');
const DIM = -.28, LIT = .5;

// the board's shape: pad k spans angles a0..a1 (clockwise, radians; 0 = right). Even counts start at the top left,
// odd ones have a pad centred on the top.
export function padAngles(n) {
  const step = Math.PI * 2 / n, start = -Math.PI / 2 - (n % 2 ? step / 2 : step);
  return Array.from({ length: n }, (_, k) => [start + k * step, start + (k + 1) * step]);
}
const RI = .44, HUB = .37, RIM = 1.08, GAP = .065, ROUND = .05;                 // shares of the pads' outer radius
// a pad as points of its outline: outer arc, then inner arc back, each edge pulled in by the gap and the rounding
function padPts(a0, a1, R) {
  const ro = R * (1 - ROUND), ri = R * (RI + ROUND), g = R * (GAP / 2 + ROUND), pts = [];
  const o0 = a0 + g / ro, o1 = a1 - g / ro, i0 = a0 + g / ri, i1 = a1 - g / ri, so = Math.max(6, Math.ceil((o1 - o0) * 24)), si = Math.max(3, Math.ceil((i1 - i0) * 12));
  for (let s = 0; s <= so; s++) { const a = o0 + (o1 - o0) * s / so; pts.push([Math.cos(a) * ro, Math.sin(a) * ro]); }
  for (let s = si; s >= 0; s--) { const a = i0 + (i1 - i0) * s / si; pts.push([Math.cos(a) * ri, Math.sin(a) * ri]); }
  return pts;
}

// the hub's logo: a cat face (ears, eyes, whiskers) over the words COPY CAT, and a speaker grille under them.
// Drawn as SVG markup for thumbnails (svgHub) and on the canvas (drawHub), from the same numbers.
// (in shares of the pads' radius, centred on the hub)
const HEAD = 'M-.085 -.19A.085 .066 0 1 0 .085 -.19A.085 .066 0 1 0 -.085 -.19ZM-.08 -.21L-.074 -.292L-.022 -.248ZM.08 -.21L.074 -.292L.022 -.248Z';
const FACE = 'M-.046 -.195a.013 .017 0 1 0 .026 0a.013 .017 0 1 0 -.026 0ZM.02 -.195a.013 .017 0 1 0 .026 0a.013 .017 0 1 0 -.026 0ZM-.011 -.168h.022l-.011 .011Z';

export function copycatSvg(recIn, uid = '', anim = false, bare = false) {   // bare: only the board, no background (games/icons.js)
  const r = tidyCopycat({ ...recIn }), id = 'cc' + String(uid).replace(/[^\w-]/g, ''), R = 70, cx = 120, cy = 90;
  const f = v => (+v).toFixed(1), path = pts => 'M' + pts.map(([x, y]) => f(cx + x) + ' ' + f(cy + y)).join('L') + 'Z';
  let pads = '', mask = '', lits = '', clips = '';
  padAngles(r.pads).forEach(([a0, a1], k) => {
    const c = COLOURS[k].c, pts = padPts(a0, a1, R), d = path(pts), sw = f(R * ROUND * 2), im = padImg(r, k);
    pads += `<path d="${d}" fill="${shade(c, DIM)}" stroke="${shade(c, DIM)}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    if (im) {                                                                    // the picture inside the pad's rim, cover-cropped to the pad
      const b = bbox(pts);
      clips += `<clipPath id="${id}c${k}"><path d="${d}"/></clipPath>`;
      pads += `<g clip-path="url(#${id}c${k})"><image href="${picOf(im).src}" x="${f(cx + b.x)}" y="${f(cy + b.y)}" width="${f(b.w)}" height="${f(b.h)}" preserveAspectRatio="xMidYMid slice"/><path d="${d}" fill="${IMG_DIM}"/></g>`;
    }
    mask += `<path d="${d}" fill="#fff" stroke="#fff" stroke-width="${sw}" stroke-linejoin="round"/>`;
    if (anim) lits += `<path data-k="${k}" d="${d}" fill="${im ? '#fff' : shade(c, LIT)}" fill-opacity="${im ? .35 : 1}" stroke="${shade(c, LIT)}" stroke-width="${sw}" stroke-linejoin="round" opacity="0" style="filter:drop-shadow(0 0 6px ${c})"/>`;
  });
  const h = R * HUB, dots = grille(R).map(([x, y]) => `<circle cx="${f(cx + x)}" cy="${f(cy + y)}" r="${f(R * .011)}"/>`).join('');
  const s = R;   // logo units are shares of R
  const hub = `<circle cx="${cx}" cy="${cy}" r="${f(h)}" fill="url(#${id}h)" stroke="#5b6170" stroke-width="1.4"/>` +
    `<g transform="translate(${cx} ${cy}) scale(${s})"><path d="${HEAD}" fill="#fff" stroke="#fff" stroke-width=".01" stroke-linejoin="round"/><path d="${FACE}" fill="#1b1446"/></g>` +
    `<text x="${cx}" y="${f(cy + R * .02)}" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="${f(R * .095)}" fill="#fff" letter-spacing=".5">COPY CAT</text>` +
    `<g fill="#11131a">${dots}</g>`;
  return `<svg viewBox="${bare ? '44 14 152 152' : '0 0 240 180'}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs>` +
    `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${BG[0]}"/><stop offset="1" stop-color="${BG[1]}"/></linearGradient>` +
    `<radialGradient id="${id}r" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#3a3f4c"/><stop offset="1" stop-color="#0b0c10"/></radialGradient>` +
    `<radialGradient id="${id}h" cx=".45" cy=".35" r=".7"><stop offset="0" stop-color="#4a505e"/><stop offset="1" stop-color="#16181f"/></radialGradient>` +
    `<radialGradient id="${id}g" gradientUnits="userSpaceOnUse" cx="${cx - R * .35}" cy="${cy - R * .45}" r="${R * 1.3}"><stop offset="0" stop-color="#fff" stop-opacity=".32"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></radialGradient>` +
    `<mask id="${id}m">${mask}</mask>${clips}</defs>${bare ? '' : `<rect width="240" height="180" fill="url(#${id})"/>${bgSvg(r, 0, 0, 240, 180)}`}<circle cx="${cx}" cy="${cy}" r="${R * RIM}" fill="url(#${id}r)"/>${pads}` +
    `<rect width="240" height="180" fill="url(#${id}g)" mask="url(#${id}m)"/>${lits}${hub}</svg>`;
}
// speaker grille holes under the words: a hex grid inside the lower part of the hub
function grille(R) {
  const out = [], step = R * .038, h = R * HUB;
  for (let row = 0; row < 6; row++) for (let col = -7; col <= 7; col++) {
    const x = (col + (row % 2) * .5) * step, y = R * .085 + row * step * .87;
    if (Math.hypot(x, y) < h * .78 && y < h * .8) out.push([x, y]);
  }
  return out;
}

// playCopycat(parent, rec, opts) -> { stop }. opts: top (px kept free at the top, under the feed's score bar),
// keys (number keys 1..n tap the pads), onStart(), onScore(rounds), onOver(rounds).
export function playCopycat(parent, recIn, opts = {}) {
  const rec = tidyCopycat({ ...recIn }), n = rec.pads, flash = rec.flash * 1000, wait = rec.wait * 1000;
  const gap = rec.gap * 1000;
  parent.textContent = '';
  const cv = document.createElement('canvas'); cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  parent.appendChild(cv);
  const W = parent.clientWidth, H = parent.clientHeight, dens = canvasDensity();   // dens: device px per CSS px, lowered when frames run slow (density.js)
  const g = cv.getContext('2d'), layer = document.createElement('canvas'), pg = layer.getContext('2d');   // layer: the pads, glossed
  let dpr = 1;
  const size = () => { dpr = dens.k(W, H); cv.width = layer.width = Math.round(W * dpr); cv.height = layer.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size();
  const top = opts.top || 0, chipY = top + 26, avail = H - chipY - 30;
  const R = Math.max(60, Math.min(W * .44, avail * .46) / RIM), cx = W / 2, cy = chipY + 22 + (avail - 22) / 2;
  const angles = padAngles(n), shapes = angles.map(([a0, a1]) => { const p = new Path2D(); padPts(a0, a1, R).forEach(([x, y], i) => i ? p.lineTo(cx + x, cy + y) : p.moveTo(cx + x, cy + y)); p.closePath(); return p; });
  const boxes = angles.map(([a0, a1]) => { const b = bbox(padPts(a0, a1, R)); return { x: cx + b.x, y: cy + b.y, w: b.w, h: b.h }; });
  const holes = grille(R), head = new Path2D(HEAD), face = new Path2D(FACE);
  const gloss = pg.createRadialGradient(cx - R * .35, cy - R * .45, 0, cx - R * .35, cy - R * .45, R * 1.3); gloss.addColorStop(0, 'rgba(255,255,255,.32)'); gloss.addColorStop(.6, 'rgba(255,255,255,0)');
  const rimG = g.createRadialGradient(cx - R * .25, cy - R * .3, 0, cx, cy, R * RIM); rimG.addColorStop(0, '#3a3f4c'); rimG.addColorStop(1, '#0b0c10');
  const hubG = g.createRadialGradient(cx - R * .08, cy - R * .12, 0, cx, cy, R * HUB); hubG.addColorStop(0, '#4a505e'); hubG.addColorStop(1, '#16181f');
  const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, BG[0]); bg.addColorStop(1, BG[1]);

  let alive = true, raf = 0, phase = 'intro', t0 = performance.now(), seq = [], step = 0, rounds = 0, deadline = 0, lit = -1, litUntil = 0, chip = 'Get ready\u2026', next = 0, failPad = -1;
  const pics = [];
  let count = null;
  const scene = scenery(rec);                                                     // the background picture, if one is set (scenery.js)
  Promise.all([scene.ready, ...Array.from({ length: n }, (_, k) => { const id = padImg(rec, k); return id ? picImg(id).then(im => { pics[k] = im; }, () => {}) : null; })])
    .then(() => { if (alive) count = countdown(parent, 'Watch the colours, then repeat them', onTouch('Tap', 'Click') + ' the pads in the same order', () => !alive); });   // once the pictures are in
  const add = () => seq.push(Math.floor(Math.random() * n));
  const light = (k, ms, tone = true) => { lit = k; litUntil = performance.now() + ms; if (tone) playTone(COLOURS[k].f, ms / 1000); };
  const lose = why => {
    phase = 'over'; failPad = seq[step]; chip = why; lit = -1; t0 = performance.now();
    playSfx('wrong', .6);
  };
  function press(k) {
    if (!alive || phase !== 'input' || k < 0 || k >= n) return;
    light(k, Math.min(300, Math.max(160, flash * .6)));
    if (k !== seq[step]) { lose('Oops! Wrong colour'); return; }
    step++; deadline = performance.now() + wait;
    if (step === seq.length) {
      rounds++; if (opts.onScore) opts.onScore(rounds);
      phase = 'pause'; chip = 'Nice!'; next = performance.now() + 750; setTimeout(() => { if (alive) playSfx('nice', .45); }, 180);
    }
  }
  const startShow = now => { add(); step = 0; phase = 'show'; chip = 'Watch\u2026'; t0 = now + 250; };
  function tick(now) {
    if (phase === 'intro' && count && count.over) { if (opts.onStart) opts.onStart(); startShow(now); }
    else if (phase === 'pause' && now >= next) startShow(now);
    else if (phase === 'show') {
      const per = flash + gap;                                                   // step: how many pads of the pattern have lit so far
      if (step < seq.length && now >= t0 + step * per) { light(seq[step], flash); step++; }
      else if (step === seq.length && now >= t0 + seq.length * per - gap) { phase = 'input'; step = 0; chip = 'Your turn'; deadline = now + wait; }
    } else if (phase === 'input' && now > deadline) lose('Too slow!');
    else if (phase === 'over') {
      const e = now - t0;                                                        // the pad that was due blinks three times
      lit = e < 1050 && e % 350 < 200 ? failPad : -1; litUntil = now + 50;
      if (e > 1300) { alive = false; draw(now); if (opts.onOver) opts.onOver(rounds); return false; }
    }
    if (lit >= 0 && now > litUntil) lit = -1;
    return true;
  }
  function draw(now) {
    g.fillStyle = bg; g.fillRect(0, 0, W, H); scene.draw(g, 0, 0, W, H);
    // chip at the top
    g.font = '800 15px system-ui, sans-serif'; const tw = g.measureText(chip).width + 28;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.roundRect(cx - tw / 2, chipY - 16, tw, 32, 16); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(chip, cx, chipY + 1);
    // rim
    g.fillStyle = rimG; g.beginPath(); g.arc(cx, cy, R * RIM, 0, Math.PI * 2); g.fill();
    if (lit >= 0) {                                                              // the lit pad's glow, under the pad layer
      g.save(); g.lineJoin = 'round'; g.lineWidth = R * ROUND * 2; g.shadowColor = COLOURS[lit].c; g.shadowBlur = R * .35;
      g.fillStyle = g.strokeStyle = COLOURS[lit].c; g.fill(shapes[lit]); g.stroke(shapes[lit]); g.restore();
    }
    pg.setTransform(1, 0, 0, 1, 0, 0); pg.clearRect(0, 0, layer.width, layer.height); pg.setTransform(dpr, 0, 0, dpr, 0, 0);
    pg.globalCompositeOperation = 'source-over'; pg.lineJoin = 'round'; pg.lineWidth = R * ROUND * 2;
    shapes.forEach((p, k) => {
      pg.fillStyle = pg.strokeStyle = shade(COLOURS[k].c, k === lit ? LIT : DIM); pg.fill(p); pg.stroke(p);
      const im = pics[k]; if (!im) return;                                       // a picture inside the coloured rim: dimmed, or brightened when lit
      const b = boxes[k], s = Math.max(b.w / im.width, b.h / im.height), sw = b.w / s, sh = b.h / s;
      pg.save(); pg.clip(p); pg.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, b.x, b.y, b.w, b.h);
      pg.fillStyle = k === lit ? IMG_LIT : IMG_DIM; pg.fill(p); pg.restore();
    });
    pg.globalCompositeOperation = 'source-atop'; pg.fillStyle = gloss; pg.fillRect(0, 0, W, H);   // one gloss over all pads, without overlaps
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(layer, 0, 0); g.restore();
    // hub, its timer ring while it's the player's turn, the logo
    g.fillStyle = hubG; g.beginPath(); g.arc(cx, cy, R * HUB, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#5b6170'; g.lineWidth = Math.max(1.2, R * .02); g.stroke();
    if (phase === 'input') {
      const left = Math.max(0, (deadline - now) / wait);
      g.strokeStyle = left < .3 ? '#ff6b6b' : 'rgba(255,255,255,.85)'; g.lineWidth = Math.max(2, R * .03); g.lineCap = 'round';
      g.beginPath(); g.arc(cx, cy, R * (HUB - .045), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); g.stroke(); g.lineCap = 'butt';
    }
    g.save(); g.translate(cx, cy); g.scale(R, R);
    g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = .01; g.lineJoin = 'round';
    g.fill(head); g.stroke(head); g.fillStyle = '#1b1446'; g.fill(face);
    g.restore();
    g.fillStyle = '#fff'; g.font = '900 ' + (R * .095).toFixed(1) + 'px "Arial Black", Arial, sans-serif'; g.fillText('COPY CAT', cx, cy - R * .02);
    g.fillStyle = '#11131a'; holes.forEach(([x, y]) => { g.beginPath(); g.arc(cx + x, cy + y, R * .011, 0, Math.PI * 2); g.fill(); });
  }
  function loop(now) {
    if (!alive) return;
    if (tick(now) === false) return;
    if (dens.frame(now)) size();
    draw(now); raf = requestAnimationFrame(loop);
  }
  const padAt = (x, y) => {                                                      // the pad under a point (by angle; the hub is no pad)
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
    if (d < R * HUB || d > R * RIM * 1.05) return -1;
    let a = Math.atan2(dy, dx); while (a < angles[0][0]) a += Math.PI * 2;
    return Math.min(n - 1, Math.floor((a - angles[0][0]) / (Math.PI * 2 / n)));
  };
  const onDown = e => { const b = cv.getBoundingClientRect(); e.preventDefault(); press(padAt(e.clientX - b.left, e.clientY - b.top)); };
  const onKey = e => { const k = +e.key; if (k >= 1 && k <= n) { e.preventDefault(); press(k - 1); } };
  cv.addEventListener('pointerdown', onDown);
  if (opts.keys) addEventListener('keydown', onKey);
  const stop = () => { alive = false; cancelAnimationFrame(raf); cv.removeEventListener('pointerdown', onDown); removeEventListener('keydown', onKey); };
  if (window.__pxTest) cv.ccState = () => {
    const b = cv.getBoundingClientRect();
    return { phase, pics: pics.map(p => !!p), rounds, seq: seq.slice(), step, lit, chip, n, left: phase === 'input' ? Math.max(0, deadline - performance.now()) : null,
      pad: k => { const a = (angles[k][0] + angles[k][1]) / 2, rr = R * (RI + 1) / 2; return [b.left + cx + Math.cos(a) * rr, b.top + cy + Math.sin(a) * rr]; } };
  };
  raf = requestAnimationFrame(loop);
  return { stop };
}
