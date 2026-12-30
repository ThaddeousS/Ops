// Arrow Alley, a reflex game made in the creator: a fairground shooting gallery seen from behind a bow. Targets ride
// three tracks, one above the other, neighbours running opposite ways; each track is quicker than the one below it
// (TRACKS) and worth more. Tap (or press, aim and let go) to shoot; the arrow takes a moment to get there, so a moving
// target has to be led. Hitting a target scores (double in the middle); hitting one of the objects mixed in is a strike
// and takes off that track's points (never below 0),
// and STRIKES strikes end the run; so does the clock, after TIME_MS. Everything speeds up over time (ramp.js). A target that gets away costs nothing, but
// IDLE_MS without a hit is a strike too, so a run can't be sat out. An arrow that hits nothing costs only its time.
// Settings: speed (SPEEDS), target size (SIZES), the target's colour (rec.good, Target's COLOURS), the difficulty
// (rec.mix, MIXES: how many of the things on the tracks are objects), and which objects (rec.objs of them, OBJECTS ids bad0..bad4).
// Use Images (Premium, games/faces.js): img0 is the target's picture (round, ringed in its colour), img1..img5 the
// objects' (square, dark frame), with imgBy<k> (a web picture's credit).
// Record: { id, mode: 'archery', speed, size, good, mix, objs, bad0..bad4, useImgs, img0..img5, imgBy0..5, music, updated, name, level: [], player: {} }.
// Art: archery-data.js (npm run archery): the objects, the bow (no string), the backdrop. String, arrows,
// targets and booth are drawn here.
import { bgSvg, scenery } from '../scenery.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { COLOURS, colourOf } from '../target/engine.js';
import { playSfx } from '../sfx.js';
import { rampAt } from '../ramp.js';
import { canvasDensity } from '../density.js';
import { countdown, onTouch } from '../countdown.js';
import { ARCHERY_ART as ART } from './archery-data.js';
import { loadPics, showWhile } from '../art.js';

export { COLOURS };
// v: the bottom track's speed at the start, in medium target radii a second
export const SPEEDS = [
  { id: 'slow', name: 'Slow', v: 1.3 }, { id: 'normal', name: 'Normal', v: 1.8 }, { id: 'fast', name: 'Fast', v: 2.5 }, { id: 'crazy', name: 'Crazy', v: 3.4 }
];
export const SIZES = [{ id: 'small', name: 'Small', f: .8 }, { id: 'medium', name: 'Medium', f: 1 }, { id: 'large', name: 'Large', f: 1.2 }];
// the difficulty: how many of the things on the tracks are objects. p: the chance of one, max: the most in a row
export const MIXES = [{ id: 'few', name: 'Easy', p: .2, max: 1 }, { id: 'some', name: 'Normal', p: .35, max: 2 }, { id: 'many', name: 'Hard', p: .55, max: 2 }, { id: 'most', name: 'Extreme', p: .75, max: 3 }];
export const TRACKS = [{ v: 1, d: 1, pts: 10 }, { v: 1.45, d: .9, pts: 20 }, { v: 2, d: .8, pts: 30 }];   // from the bottom up: speed, size (farther away), points
export const OBJECTS = [
  { id: 'bear', name: 'Teddy' }, { id: 'duck', name: 'Duck' }, { id: 'pig', name: 'Piggy bank' }, { id: 'fish', name: 'Fishbowl' },
  { id: 'gift', name: 'Gift' }, { id: 'cactus', name: 'Cactus' }, { id: 'bomb', name: 'Bomb' }
];
export const OBJ_N = { min: 1, max: 5, def: 3 };
export const STRIKES = 3, BULL = 2, IDLE_MS = 8000, TIME_MS = 30000;                                // BULL: the middle's score multiplier
export const BG = ['#5b4a8a', '#c9694a'];
const FRAME = '#1f2937';                                                         // an object's picture frame
const byId = (list, id, def) => list.find(x => x.id === id) || list[def];
export const speedOf = id => byId(SPEEDS, id, 1), sizeOf = id => byId(SIZES, id, 1), mixOf = id => byId(MIXES, id, 1), objectOf = id => byId(OBJECTS, id, 0);

export function tidyArchery(r) {
  r.speed = speedOf(r.speed).id; r.size = sizeOf(r.size).id; r.mix = mixOf(r.mix).id; r.good = colourOf(r.good).id;
  const n = Math.round(+r.objs); r.objs = n >= OBJ_N.min && n <= OBJ_N.max ? n : OBJ_N.def;
  const used = new Set();
  for (let k = 0; k < OBJ_N.max; k++) {                                          // every slot a different object
    if (!OBJECTS.some(o => o.id === r['bad' + k]) || used.has(r['bad' + k])) r['bad' + k] = OBJECTS.find(o => !used.has(o.id) && ![0, 1, 2, 3, 4].some(j => j > k && r['bad' + j] === o.id)).id;
    used.add(r['bad' + k]);
  }
  r.useImgs = r.useImgs === true;
  for (let k = 0; k <= OBJ_N.max; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id);
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    const by = r['imgBy' + k];
    if (web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  }
  return r;
}
// kind k: 0 = the target, 1.. the objects
export const kindImg = (r, k) => r.useImgs && k <= r.objs && r['img' + k] ? r['img' + k] : null;
export const aimText = r => { const im = kindImg(r, 0); return im ? (isWebPic(im) ? 'the picture' : 'the ' + picOf(im).name.toLowerCase()) : colourOf(r.good).name.toLowerCase() + ' targets'; };

/* ---- SVG: icons, thumbnails */
const RINGS = [[1, 1], [.78, 0], [.56, 1], [.34, 0], [.16, 1]];                       // radius, in the colour or white
const picAt = (img, x, y, w, h, clip, shape, rim, sw) => `<clipPath id="${clip}">${shape}</clipPath><g clip-path="url(#${clip})"><image href="${picOf(img).src}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/></g>${shape.replace('/>', ` fill="none" stroke="${rim}" stroke-width="${sw}"/>`)}`;
const targetAt = (x, y, r, col, img, id) => img ? picAt(img, x - r, y - r, 2 * r, 2 * r, id, `<circle cx="${x}" cy="${y}" r="${r}"/>`, col.c, r * .18)
  : RINGS.map(([f, on]) => `<circle cx="${x}" cy="${y}" r="${r * f}" fill="${on ? col.c : '#fff'}"${f === 1 ? ` stroke="${col.d}" stroke-width="${r * .08}"` : ''}/>`).join('');
const objectAt = (x, y, r, o, img, id) => img ? picAt(img, x - r * .9, y - r * .9, r * 1.8, r * 1.8, id, `<rect x="${x - r * .9}" y="${y - r * .9}" width="${r * 1.8}" height="${r * 1.8}" rx="${r * .2}"/>`, FRAME, r * .18)
  : `<image href="${ART[o.id].src}" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" preserveAspectRatio="xMidYMax meet"/>`;
export const targetIcon = (col, img) => `<svg viewBox="0 0 40 40">${targetAt(20, 20, 17, col, img, 'ari' + col.id)}</svg>`;
export const objectIcon = (id, img) => `<svg viewBox="0 0 40 40">${objectAt(20, 20, 18, objectOf(id), img, 'aro' + id)}</svg>`;
export function archerySvg(recIn, uid = '') {
  const r = tidyArchery({ ...recIn }), id = 'ar' + String(uid + (recIn.id || '')).replace(/[^\w-]/g, ''), f = sizeOf(r.size).f; let t = '';
  [[2, 38, 11, [0, 1, 0, 2, 0]], [1, 77, 13, [0, 2, 0, 1]], [0, 120, 15, [1, 0, 3, 0]]].forEach(([lane, y, rad, ks]) => {   // each shelf, the far one first
    const q = rad * f, step = 240 / ks.length;
    ks.forEach((k0, i) => { const k = k0 ? 1 + (k0 - 1) % r.objs : 0, x = step * (i + .5) + (lane - 1) * 8, im = kindImg(r, k), c = `${id}${lane}${i}`; t += k ? objectAt(x, y - q, q, objectOf(r['bad' + (k - 1)]), im, c) : `<rect x="${x - 1.5}" y="${y - 4}" width="3" height="5" fill="#5b3a1e"/>` + targetAt(x, y - q - 2, q, colourOf(r.good), im, c); });
    t += `<rect y="${y}" width="240" height="7" fill="#a4692f"/><rect y="${y}" width="240" height="2" fill="#d99a55"/>`;
  });
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BG[0]}"/><stop offset="1" stop-color="${BG[1]}"/></linearGradient></defs><rect width="240" height="180" fill="url(#${id}g)"/>${bgSvg(r, 0, 0, 240, 180, .28) || '<path d="M0 96q60-26 120-6t120-10v100H0z" fill="#4e6b4a"/>'}${t}<image href="${ART.bow.src}" x="58" y="116" width="124" height="70"/><path d="M59.5 118.5L128 166L180 180.8" fill="none" stroke="#f5efe0" stroke-width="1.3"/><path d="M128 166L120 104" stroke="#e8c98f" stroke-width="2.6"/><path d="M120 97l-4 9h8z" fill="#d7dde8"/></svg>`;
}

/* ---- the game */
const pics = {};
const loadArt = () => loadPics(Object.entries(ART).map(([k, a]) => [k, a.src]), pics);
const DRAW_MS = 150, RELOAD_MS = 200, FALL_MS = 260;
const GRIP = [.54, .472], TIPS = [[.012, .035], [.985, .925]];                       // in the bow picture, as fractions of its size

// playArchery(parent, rec, opts) -> { stop }. opts: top (keep clear of a score bar), onStart(), onScore(points),
// onStrike(strikes, text), onOver(points, hits, timeUp).
export function playArchery(parent, recIn, opts = {}) {
  const rec = tidyArchery({ ...recIn }), sp = speedOf(rec.speed), size = sizeOf(rec.size).f, mix = mixOf(rec.mix), col = colourOf(rec.good);
  parent.textContent = '';
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), back = document.createElement('canvas');
  cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:none';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Shooting gallery: shoot only ' + aimText(rec));
  parent.appendChild(cv);
  let W = 0, H = 0, dpr = 1, L = null, stopped = false, count = null, raf = 0, phase = 'load', t0 = 0, playAt = 0, overAt = 0, last = 0, points = 0, hits = 0, strikes = 0, flash = 0, lastHit = 0, sinceGood = 0;
  let aim = null, held = null, queued = null, timeUp = false, drawAt = 0, readyAt = 0, kick = 0;      // aim: the crosshair; held: the pointer pressed; queued: a shot let go before the bow was drawn
  const mine = [], fx = [], arrows = [], dir0 = Math.random() < .5 ? 1 : -1;
  const lanes = TRACKS.map((t, i) => ({ ...t, i, dir: i % 2 ? -dir0 : dir0, items: [], run: 0, gap: 0, belt: 0 }));
  const dens = canvasDensity();                                                  // device px per CSS px, lowered when frames run slow (density.js)
  const top = () => Math.max(0, opts.top || 0) + 12, chipH = () => Math.max(34, Math.min(46, H * .06));
  const scene = scenery(rec);
  showWhile(parent, Promise.all([scene.ready, loadArt(), ...Array.from({ length: rec.objs + 1 }, (_, k) => { const id = kindImg(rec, k); return id ? picImg(id).then(im => { mine[k] = im; }, () => {}) : null; })]))
    .then(() => { if (!stopped) { W = 0; phase = 'intro'; t0 = performance.now(); count = countdown(parent, 'Shoot only ' + aimText(rec), onTouch('Tap to shoot. Aim ahead of a moving target', 'Click to shoot. Aim ahead of a moving target'), () => stopped); } });   // W = 0: the background is drawn again, now with its picture

  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return;
    const k = dens.k(w, h); if (w === W && h === H && k === dpr) return;
    const old = L; W = w; H = h; dpr = k; cv.width = back.width = Math.round(w * k); cv.height = back.height = Math.round(h * k);
    const B = Math.min(w, h * 1.15, 1000), x0 = (w - B) / 2, T = top() + chipH() + 32, bw = Math.min(B * .98, h * .56, 560), bh = bw * ART.bow.h / ART.bow.w, floor = h - bh * .62, s = (floor - T) / 3;
    const r = Math.max(12, Math.min(B * .098, s * .36));
    L = { B, x0, T, bw, bh, floor, s, r, rail: i => T + s * (3 - i) - s * .12 };        // rail(i): the top of track i's shelf
    if (old) lanes.forEach(l => { l.run *= r / old.r; l.gap *= r / old.r; l.items.forEach(o => { o.x = x0 + (o.x - old.x0) * B / old.B; }); });
    else lanes.forEach(l => { for (let x = B * .06 + Math.random() * r * 2; x < B - r;) { make(l, l.dir > 0 ? x0 + B - x : x0 + x); x += gapOf(l); } l.gap = gapOf(l); });
    drawBack();
  };
  const rad = l => L.r * size * l.d;
  const gapOf = l => rad(l) * (2.7 + Math.random() * 1.7);
  const make = (l, x) => {                                                        // the next thing on track l: after mix.max objects in a row always a target
    const bad = sinceGood < mix.max && Math.random() < mix.p, k = bad ? 1 + Math.floor(Math.random() * rec.objs) : 0;
    sinceGood = bad ? sinceGood + 1 : 0;
    const o = { k, x, down: 0, stuck: null }; l.items.push(o); return o;
  };
  const middle = (l, o) => L.rail(l.i) - rad(l) * (o.k ? 1 : 1.16);                    // a target stands on a short post, an object on the shelf

  const strike = (x, y, now, text) => {
    strikes++; flash = now; lastHit = now; fx.push({ kind: 'x', x, y, at: now, text }); playSfx('wrong', .6);
    if (opts.onStrike) opts.onStrike(strikes, text);
    if (strikes >= STRIKES) { phase = 'over'; overAt = now; held = queued = null; setTimeout(() => { if (!stopped) playSfx('lose', .6); }, 350); }
  };
  const land = (a, now) => {                                                      // an arrow gets there: what is at that spot now?
    let hit = null, lane = null, best = 1;
    lanes.forEach(l => l.items.forEach(o => {
      if (o.down) return;
      const q = rad(l), dx = a.x - o.x, dy = a.y - middle(l, o), d = o.k ? Math.max(Math.abs(dx), Math.abs(dy)) / (q * .88) : Math.hypot(dx, dy) / (q * 1.1);
      if (d <= best) { best = d; hit = o; lane = l; }
    }));
    if (phase !== 'play') return;
    if (!hit) { fx.push({ kind: 'puff', x: a.x, y: a.y, at: now }); playSfx('hit_wood', .2); return; }
    const y = middle(lane, hit), q = rad(lane); hit.down = now; hit.stuck = [(a.x - hit.x) / q, (a.y - y) / q];
    for (let i = 0; i < 8; i++) { const an = Math.random() * 6.3, v = .08 + Math.random() * .16; fx.push({ kind: 'bit', x: a.x, y: a.y, vx: Math.cos(an) * v, vy: Math.sin(an) * v - .08, c: hit.k ? '#9ca3af' : i % 2 ? col.c : '#fff', s: q * .1, at: now }); }
    if (hit.k) { const lost = Math.min(points, lane.pts); points -= lost; if (lost && opts.onScore) opts.onScore(points); strike(hit.x, y, now, 'Don\u2019t shoot that!' + (lost ? ' \u2212' + lost : '')); return; }   // never below 0
    const bull = Math.hypot(...hit.stuck) <= .36, n = lane.pts * (bull ? BULL : 1);
    hits++; points += n; lastHit = now; playSfx('arrow_hit', .8); if (bull) playSfx('perfect', .4);
    fx.push({ kind: 'plus', x: hit.x, y: y - q, at: now, text: (bull ? 'Bullseye! +' : '+') + n, big: bull });
    if (opts.onScore) opts.onScore(points);
  };
  const bow = () => {                                                             // where the bow is: it leans and shifts toward the aim
    const ax = aim ? aim.x : W / 2, dx = Math.max(-.6, Math.min(.6, (ax - W / 2) / L.B));
    return { x: W / 2 + dx * L.B * .24, y: H - L.bh * .43 + kick * L.bh * .05, a: dx * .3 };
  };
  const shoot = (at, now) => {
    const b = bow(), h = Math.max(0, Math.min(1, (L.floor - at.y) / (L.floor - L.T)));
    arrows.push({ x: at.x, y: at.y, fx: b.x, fy: b.y - L.bh * .5, at: now, ms: 130 + 110 * h });   // the higher (farther), the longer
    drawAt = 0; readyAt = now + RELOAD_MS; kick = 1; playSfx('bow_shoot', .6);
  };
  const spot = e => { const b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  const down = e => {
    if (e.button > 0) return;
    aim = spot(e); if (phase !== 'play' || held != null) return;
    e.preventDefault(); held = e.pointerId; try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    if (!queued) { drawAt = Math.max(performance.now(), readyAt); playSfx('bow_draw', .25); }
  };
  const move = e => { if (held == null ? e.pointerType === 'mouse' : e.pointerId === held) aim = spot(e); };
  const up = e => {
    if (e.pointerId !== held) return;
    held = null; if (phase === 'play') queued = spot(e);
  };
  const cancel = e => { if (e.pointerId === held) { held = null; if (!queued) drawAt = 0; } };
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', cancel);

  const frame = now => {
    if (stopped) return;
    dens.frame(now); layout();
    const dt = Math.min(50, last ? now - last : 16); last = now;
    if (L) {
      if (phase === 'intro' && count.over) { phase = 'play'; playAt = lastHit = now; if (opts.onStart) opts.onStart(); }
      const ramp = playAt ? rampAt((overAt || now) - playAt) : 1;                 // 10% faster every 5 s (ramp.js)
      if (phase !== 'load') lanes.forEach(l => {
        const px = sp.v * l.v * L.r * ramp * dt / 1000; l.run += px; l.belt += px * l.dir;
        l.items.forEach(o => { o.x += px * l.dir; });
        const q = rad(l), edge = q * 1.2;
        while (l.run >= l.gap) { l.run -= l.gap; make(l, l.dir > 0 ? L.x0 - edge + l.run : L.x0 + L.B + edge - l.run); l.gap = gapOf(l); }
        l.items = l.items.filter(o => (l.dir > 0 ? o.x < L.x0 + L.B + edge * 1.1 : o.x > L.x0 - edge * 1.1) && !(o.down && now - o.down > FALL_MS + 500));
      });
      const time = phase === 'play' && now - playAt >= TIME_MS;                   // the clock ran out: no more shots, but one in the air still counts
      if (time) { held = queued = null; drawAt = 0; }
      if (queued && drawAt && now >= drawAt + DRAW_MS && phase === 'play') { const q = queued; queued = null; shoot(q, now); if (held != null) drawAt = readyAt; }
      for (let i = arrows.length - 1; i >= 0; i--) if (now - arrows[i].at >= arrows[i].ms) land(arrows.splice(i, 1)[0], now);
      if (time && phase === 'play' && !arrows.length) { phase = 'over'; overAt = now; timeUp = true; playSfx('win', .6); }
      if (phase === 'play' && !time && now - lastHit > IDLE_MS) strike(W / 2, L.T + L.s, now, 'Too slow!');
      for (let i = fx.length - 1; i >= 0; i--) if (now - fx[i].at > 800) fx.splice(i, 1);
      kick *= Math.pow(.985, dt);
      draw(now);
      if (phase === 'over' && now - overAt > 1000) { phase = 'done'; if (opts.onOver) opts.onOver(points, hits, timeUp); return; }
    }
    raf = requestAnimationFrame(frame);
  };

  const rr = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
  // the booth, drawn once per size: the painted backdrop, the counter at the bottom, curtains and a striped awning
  const drawBack = () => {
    const x = back.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, BG[0]); bg.addColorStop(1, BG[1]); x.fillStyle = bg; x.fillRect(0, 0, W, H);
    const im = pics.backdrop; if (!scene.draw(x, 0, 0, W, L.floor + 4) && im && im.naturalWidth) { const h = L.floor + 4, s = Math.max(W / im.naturalWidth, h / im.naturalHeight), w = im.naturalWidth * s; x.drawImage(im, (W - w) / 2, 0, w, im.naturalHeight * s); }
    x.fillStyle = 'rgba(24,18,48,.28)'; x.fillRect(0, 0, W, H);
    const wd = x.createLinearGradient(0, L.floor, 0, H); wd.addColorStop(0, '#7a4a24'); wd.addColorStop(1, '#3d2413'); x.fillStyle = wd; x.fillRect(0, L.floor, W, H - L.floor);
    x.fillStyle = '#a86a35'; x.fillRect(0, L.floor, W, 7); x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 2;
    for (let i = 1; i < 5; i++) { const y = L.floor + (H - L.floor) * i / 5; x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
  };
  const drawFront = () => {                                                       // over the tracks: things come and go behind the curtains
    const cw = Math.max(10, L.B * .035), aw = L.B / Math.max(8, Math.round(L.B / 46)), ah = Math.max(top() + chipH() * .55, 30);
    for (const sd of [-1, 1]) {
      const inner = sd < 0 ? L.x0 + cw : L.x0 + L.B - cw, outer = sd < 0 ? 0 : W;
      g.fillStyle = '#8f1d2c'; g.fillRect(Math.min(inner, outer), 0, Math.abs(inner - outer), L.floor);
      g.fillStyle = 'rgba(0,0,0,.2)'; for (let x = inner; sd < 0 ? x > outer : x < outer; x += sd * cw) g.fillRect(Math.min(x, x + sd * cw * .4), 0, cw * .4, L.floor);
      g.fillStyle = '#ffd23f'; g.fillRect(inner - (sd < 0 ? 2 : 0), 0, 2, L.floor);
    }
    for (let i = 0, x = W / 2 - Math.ceil(W / 2 / aw) * aw; x < W; x += aw, i++) { g.fillStyle = i % 2 ? '#f7efe2' : '#d8343f'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + aw + .5, 0); g.lineTo(x + aw + .5, ah); g.arc(x + aw / 2, ah, aw / 2, 0, Math.PI); g.lineTo(x, 0); g.fill(); }
  };
  const drawPic = (im, x, y, w, h) => { const s = Math.max(w / im.width, h / im.height), sw = w / s, sh = h / s; g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h); };
  const drawTarget = (x, y, r) => {
    const im = mine[0];
    if (im) { g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); drawPic(im, x - r, y - r, 2 * r, 2 * r); g.restore(); g.beginPath(); g.arc(x, y, r * .93, 0, 7); g.lineWidth = r * .16; g.strokeStyle = col.c; g.stroke(); return; }
    RINGS.forEach(([f, on]) => { g.beginPath(); g.arc(x, y, r * f, 0, 7); g.fillStyle = on ? col.c : '#fff'; g.fill(); if (f === 1) { g.lineWidth = Math.max(1.5, r * .08); g.strokeStyle = col.d; g.stroke(); } });
  };
  const drawObject = (k, x, y, r) => {
    const im = mine[k], a = pics[rec['bad' + (k - 1)]];
    if (im) { const q = r * .9; g.save(); rr(g, x - q, y - q, 2 * q, 2 * q, r * .2); g.clip(); drawPic(im, x - q, y - q, 2 * q, 2 * q); g.restore(); rr(g, x - q, y - q, 2 * q, 2 * q, r * .2); g.lineWidth = r * .16; g.strokeStyle = FRAME; g.stroke(); return; }
    const s = 2 * r / Math.max(a.naturalWidth, a.naturalHeight), w = a.naturalWidth * s, h = a.naturalHeight * s; g.drawImage(a, x - w / 2, y + r - h, w, h);
  };
  const feathers = (x, y, s) => { for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 3; g.strokeStyle = i ? '#f7efe2' : '#ef4444'; g.lineWidth = s * .5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); g.stroke(); } g.fillStyle = '#1f2937'; g.beginPath(); g.arc(x, y, s * .3, 0, 7); g.fill(); };   // an arrow seen from behind
  const drawArrow = (x, y, tx, ty, w) => {                                         // from the nock (x, y) to its tip
    const a = Math.atan2(ty - y, tx - x), n = Math.hypot(tx - x, ty - y);
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = '#4a2f17'; g.beginPath(); g.moveTo(0, -w * .62); g.lineTo(n - w * 2, -w * .42); g.lineTo(n - w * 2, w * .42); g.lineTo(0, w * .62); g.fill();
    g.fillStyle = '#e8c98f'; g.beginPath(); g.moveTo(0, -w * .38); g.lineTo(n - w * 2, -w * .22); g.lineTo(n - w * 2, w * .22); g.lineTo(0, w * .38); g.fill();
    g.fillStyle = '#d7dde8'; g.strokeStyle = '#1f2937'; g.lineWidth = Math.max(1, w * .22); g.lineJoin = 'round'; g.beginPath(); g.moveTo(n, 0); g.lineTo(n - w * 2.8, -w * 1.1); g.lineTo(n - w * 2.2, 0); g.lineTo(n - w * 2.8, w * 1.1); g.closePath(); g.fill(); g.stroke();
    const f = Math.min(n * .3, w * 7); [[-1, '#ef4444'], [1, '#f7efe2']].forEach(([s, c]) => { g.fillStyle = c; g.beginPath(); g.moveTo(w, 0); g.lineTo(w * .2, s * w * 1.9); g.lineTo(f * .75, s * w * 1.6); g.lineTo(f, 0); g.closePath(); g.fill(); g.stroke(); });
    g.restore();
  };
  const drawBow = now => {
    const b = bow(), { bw, bh } = L, im = pics.bow, pull = drawAt && now > drawAt ? Math.min(1, (now - drawAt) / DRAW_MS) : 0, nocked = now >= readyAt || drawAt;
    const at = (u, v) => { const x = (u - GRIP[0]) * bw, y = (v - GRIP[1]) * bh; return [b.x + x * Math.cos(b.a) - y * Math.sin(b.a), b.y + x * Math.sin(b.a) + y * Math.cos(b.a)]; };
    g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.drawImage(im, -GRIP[0] * bw, -GRIP[1] * bh, bw, bh); g.restore();
    const tw = kick > .05 ? Math.sin(now / 9) * kick * bh * .04 : 0, nock = at(GRIP[0], GRIP[1] + .1 + pull * .3 + tw / bh), [p, q] = TIPS.map(t => at(...t));
    g.strokeStyle = 'rgba(30,20,10,.6)'; g.lineWidth = Math.max(2.5, bw * .009); g.lineJoin = 'round'; g.beginPath(); g.moveTo(...p); g.lineTo(...nock); g.lineTo(...q); g.stroke();
    g.strokeStyle = '#f5efe0'; g.lineWidth = Math.max(1.5, bw * .005); g.stroke();
    if (nocked && phase !== 'over' && phase !== 'done') { const t = aim || { x: W / 2, y: L.T }, a = Math.atan2(Math.min(t.y, b.y - bh * .8) - nock[1], t.x - nock[0]), n = bh * .92, pop = drawAt ? 1 : Math.min(1, (now - readyAt) / 120); drawArrow(nock[0], nock[1] + (1 - pop) * bh * .3, nock[0] + Math.cos(a) * n, nock[1] + Math.sin(a) * n + (1 - pop) * bh * .3, Math.max(4, bw * .016)); }
  };
  const draw = now => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(back, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineCap = 'butt';
    g.save(); g.beginPath(); g.rect(L.x0, 0, L.B, L.floor + 7); g.clip();              // nothing of the tracks shows past the curtains
    if (phase !== 'load') lanes.slice().reverse().forEach(l => {                    // the far track first
      const y = L.rail(l.i), q = rad(l), sh = Math.max(8, L.s * .13);
      l.items.forEach(o => {
        const t = o.down ? Math.min(1, (now - o.down) / FALL_MS) : 0; if (t >= 1) return;
        g.save(); g.translate(o.x, y); if (t) { g.scale(1, Math.max(.02, Math.cos(t * Math.PI / 2))); if (o.k) g.rotate(t * .5); }   // knocked over backwards
        if (!o.k) { g.fillStyle = '#5b3a1e'; g.fillRect(-q * .09, -q * .3, q * .18, q * .32); drawTarget(0, -q * 1.16, q); } else drawObject(o.k, 0, -q, q);
        if (o.stuck) feathers(o.stuck[0] * q, -q * (o.k ? 1 : 1.16) + o.stuck[1] * q, Math.max(5, q * .22));
        g.restore();
      });
      g.fillStyle = '#8a5528'; g.fillRect(L.x0, y, L.B, sh); g.fillStyle = '#d99a55'; g.fillRect(L.x0, y, L.B, Math.max(2, sh * .22)); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(L.x0, y + sh, L.B, sh * .35);
      const st = L.r * 1.1, off = ((l.belt % st) + st) % st; g.fillStyle = '#4a2c12'; for (let x = L.x0 + off - st; x < L.x0 + L.B; x += st) { g.beginPath(); g.arc(x, y + sh * .6, sh * .17, 0, 7); g.fill(); }   // studs moving with the track
    });
    g.restore(); drawFront();
    if (flash && now - flash < 260) { g.fillStyle = `rgba(239,68,68,${.28 * (1 - (now - flash) / 260)})`; g.fillRect(0, 0, W, H); }
    if (phase !== 'load') drawBow(now);
    arrows.forEach(a => {                                                         // in flight: shrinking away from the archer, a little arc
      const t = Math.min(1, (now - a.at) / a.ms), at = u => [a.fx + (a.x - a.fx) * u, a.fy + (a.y - a.fy) * u - Math.sin(u * Math.PI) * L.s * .12], k = 1 - .78 * t, [x, y] = at(t), an = Math.atan2(a.y - a.fy, a.x - a.fx), n = L.bh * .8 * k * k;
      drawArrow(x - Math.cos(an) * n, y - Math.sin(an) * n, x, y, Math.max(2, L.bw * .016 * k));
    });
    fx.forEach(f => {
      const e = now - f.at, p = e / 800; g.globalAlpha = Math.max(0, 1 - p); g.textAlign = 'center';
      if (f.kind === 'plus') { g.font = '900 ' + (f.big ? 26 : 22) + 'px system-ui, sans-serif'; const hw = g.measureText(f.text).width / 2 + 6, x = Math.max(hw, Math.min(W - hw, f.x)); g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,14,40,.75)'; g.strokeText(f.text, x, f.y - 6 - p * 26); g.fillStyle = f.big ? '#ffd23f' : '#fff'; g.fillText(f.text, x, f.y - 6 - p * 26); }
      else if (f.kind === 'bit') { g.fillStyle = f.c; g.fillRect(f.x + f.vx * e - f.s, f.y + f.vy * e + e * e * .0005 - f.s, f.s * 2, f.s * 1.4); }
      else if (f.kind === 'puff') { g.beginPath(); g.arc(f.x, f.y, 4 + p * 16, 0, 7); g.lineWidth = 3 * (1 - p) + .5; g.strokeStyle = '#f7efe2'; g.stroke(); }
      else { const m = 22; g.lineWidth = 7; g.lineCap = 'round'; g.strokeStyle = '#ef4444'; g.beginPath(); g.moveTo(f.x - m, f.y - m); g.lineTo(f.x + m, f.y + m); g.moveTo(f.x + m, f.y - m); g.lineTo(f.x - m, f.y + m); g.stroke(); g.font = '900 20px system-ui, sans-serif'; const hw = g.measureText(f.text).width / 2 + 6, x = Math.max(hw, Math.min(W - hw, f.x)); g.lineWidth = 5; g.strokeStyle = 'rgba(20,14,40,.75)'; g.strokeText(f.text, x, f.y - m - 14 - p * 20); g.fillStyle = '#fff'; g.fillText(f.text, x, f.y - m - 14 - p * 20); }
      g.globalAlpha = 1; g.textAlign = 'left';
    });
    if (aim && phase === 'play') {                                                 // the crosshair: closes in as the bow is drawn
      const pull = drawAt && now > drawAt ? Math.min(1, (now - drawAt) / DRAW_MS) : 0, q = L.r * (.62 - .22 * pull);
      for (const [c, w] of [['rgba(20,14,40,.7)', 5], ['#fff', 2.4]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(aim.x, aim.y, q, 0, 7); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.moveTo(aim.x + Math.cos(a) * q * .6, aim.y + Math.sin(a) * q * .6); g.lineTo(aim.x + Math.cos(a) * q * 1.4, aim.y + Math.sin(a) * q * 1.4); } g.stroke(); }
      g.fillStyle = '#ef4444'; g.beginPath(); g.arc(aim.x, aim.y, 2.6, 0, 7); g.fill();
    }
    // the hint chip: "Shoot only [target] red targets"
    const ch = chipH(), ty = top(), fs = Math.round(ch * .42), sw = ch * .66; g.font = '800 ' + fs + 'px system-ui, sans-serif'; g.textBaseline = 'middle';
    const t1 = 'Shoot only', t2 = aimText(rec), w1 = g.measureText(t1).width, w2 = g.measureText(t2).width, cw = w1 + w2 + sw + ch * 1.1, cx = (W - cw) / 2;
    rr(g, cx, ty, cw, ch, ch / 2); g.fillStyle = 'rgba(20,14,40,.88)'; g.fill();
    g.fillStyle = '#fff'; g.fillText(t1, cx + ch * .4, ty + ch / 2); g.fillText(t2, cx + ch * .5 + w1 + ch * .2 + sw, ty + ch / 2);
    const pulse = phase === 'intro' ? .5 + .5 * Math.sin((now - t0) / 140) : 0; drawTarget(cx + ch * .4 + w1 + ch * .2 + sw / 2, ty + ch / 2, sw / 2 * (1 + pulse * .15));
    // the clock and the strikes under it, and the warning when no target has been hit for a while
    const m = 7, gap = 30, sy = ty + ch + 18, tw = 58, pw = tw + gap * (STRIKES - 1) + 44, px = (W - pw) / 2, sx = px + tw + 24; rr(g, px, sy - 14, pw, 28, 14); g.fillStyle = 'rgba(20,14,40,.7)'; g.fill();
    const secs = Math.max(0, Math.ceil((TIME_MS - (playAt ? (overAt || now) - playAt : 0)) / 1000)), hurry = playAt && secs <= 10;   // the clock: red for the last 10 seconds
    g.font = '900 18px system-ui, sans-serif'; g.textAlign = 'center'; g.fillStyle = hurry ? '#ff7a7a' : '#fff'; g.fillText(Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0'), px + 14 + tw / 2, sy + 1); g.textAlign = 'left';
    for (let i = 0; i < STRIKES; i++) { const x = sx + i * gap; g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = i < strikes ? '#ff5a5a' : 'rgba(255,255,255,.32)'; g.beginPath(); g.moveTo(x - m, sy - m); g.lineTo(x + m, sy + m); g.moveTo(x + m, sy - m); g.lineTo(x - m, sy + m); g.stroke(); }
    const left = IDLE_MS - (now - lastHit), say = phase === 'load' ? 'Loading\u2026' : phase === 'over' && timeUp ? 'Time\u2019s up!' : phase === 'play' && left < 3500 ? 'Hit a target! ' + Math.max(1, Math.ceil(left / 1000)) : '';
    if (say) { g.textAlign = 'center'; g.font = '900 ' + Math.round(Math.min(W, H) * (phase === 'play' ? .055 : .07)) + 'px system-ui, sans-serif'; g.lineWidth = 7; g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,14,40,.75)'; const y = phase === 'play' ? L.floor - 4 : L.T + L.s * 1.2; g.strokeText(say, W / 2, y); g.fillStyle = phase === 'play' ? '#ffd23f' : '#fff'; g.fillText(say, W / 2, y); g.textAlign = 'left'; }
    g.textBaseline = 'alphabetic';
  };
  raf = requestAnimationFrame(frame);
  if (window.__pxTest) cv.arState = () => { const b = cv.getBoundingClientRect(), ramp = playAt ? rampAt(performance.now() - playAt) : 1; return { phase, points, hits, strikes, timeUp, ramp, ms: playAt ? performance.now() - playAt : 0, lanes: lanes.map(l => ({ dir: l.dir, pxs: sp.v * l.v * L.r * ramp, r: rad(l), items: l.items.filter(o => !o.down).map(o => ({ k: o.k, x: b.left + o.x, y: b.top + middle(l, o) })) })) }; };
  return { stop: () => { stopped = true; cancelAnimationFrame(raf); cv.remove(); } };
}
