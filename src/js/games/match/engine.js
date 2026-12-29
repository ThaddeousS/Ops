// Match: a board of squares (cols x rows, 2 to 10 each, 4 x 4 by default). Every square has `faces` faces (2 to 5,
// the first colours of FACES); a tap turns it to its next face (the last goes back to the first). The board starts
// scrambled (different every play, never already solved): it shows solved, then every square spins to its start face; it's won when every square shows the goal colour.
// Record: { id, mode: 'match', cols, rows, faces, goal, useImgs, img0..img4, updated, name, level: [], player: {} }.
// Use images (Premium in the creator): face k shows the Pictured gallery picture img<k>, each square its own slice of
// it, so a board all on that face makes the whole picture. A face without a picture keeps its colour. A picture is a
// gallery id or a searched web picture's id (then imgBy<k> is its credit, as Pictured's picBy).
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { playSfx } from '../sfx.js';
import { canvasDensity } from '../density.js';
import { countdown, onTouch } from '../countdown.js';
export const FACES = [                                                           // colour and a shape, so the faces differ without colour too
  { id: 'red', name: 'Red', c: '#ef4444', d: '#b91c1c', sym: 'circle' },
  { id: 'blue', name: 'Blue', c: '#3b82f6', d: '#1d4ed8', sym: 'square' },
  { id: 'green', name: 'Green', c: '#22c55e', d: '#15803d', sym: 'triangle' },
  { id: 'yellow', name: 'Yellow', c: '#facc15', d: '#ca8a04', sym: 'star' },
  { id: 'purple', name: 'Purple', c: '#a855f7', d: '#7e22ce', sym: 'diamond' }
];
export const BOARD = { min: 2, max: 10, def: 4 }, FACE_N = { min: 2, max: 5, def: 3 };
const clampInt = (v, lo, hi, def) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def; };
export const colsOf = v => clampInt(v, BOARD.min, BOARD.max, BOARD.def);
export const facesOf = v => clampInt(v, FACE_N.min, FACE_N.max, FACE_N.def);
export const goalOf = (v, faces) => { const i = FACES.findIndex(f => f.id === v); return FACES[i >= 0 && i < facesOf(faces) ? i : 0]; };
// a record made safe: whole numbers in range, a goal among the faces in use
export const tidyMatch = r => {
  r.cols = colsOf(r.cols); r.rows = colsOf(r.rows); r.faces = facesOf(r.faces); r.goal = goalOf(r.goal, r.faces).id; r.useImgs = r.useImgs === true;
  for (let k = 0; k < FACES.length; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id);
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    const by = r['imgBy' + k];
    if (web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  }
  return r;
};
// face k's picture id, or null (images off, or none picked)
export const faceImg = (r, k) => r.useImgs && r['img' + k] ? r['img' + k] : null;
// what the player has to do: "every square red", or the goal face's picture
export const goalText = r => { const gi = FACES.findIndex(f => f.id === r.goal), im = faceImg(r, gi); return im ? (isWebPic(im) ? 'the picture' : 'the ' + picOf(im).name.toLowerCase() + ' picture') : 'every square ' + FACES[gi].name.toLowerCase(); };
// the credits of the searched pictures on the faces in use (author, license), for the feed card
export const imgCredits = r => [...new Set(FACES.slice(0, facesOf(r.faces)).map((f, k) => faceImg(r, k) && isWebPic(faceImg(r, k)) && r['imgBy' + k]).filter(Boolean))];
// the part of a 960 x 720 picture a board of cols x rows shows (cover crop, centred)
const crop = (C, Rw) => { const a = C / Rw; return a > 4 / 3 ? { x: 0, y: (720 - 960 / a) / 2, w: 960, h: 960 / a } : { x: (960 - 720 * a) / 2, y: 0, w: 720 * a, h: 720 }; };

const rng = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// a scrambled board: every square a random face, at least a third of them (and one) not the goal
export function scramble(n, faces, goal, R = Math.random) {
  const b = Array.from({ length: n }, () => Math.floor(R() * faces)), off = () => b.filter(f => f !== goal).length;
  const want = Math.max(1, Math.ceil(n / 3));
  while (off() < want) { const i = Math.floor(R() * n); if (b[i] === goal) b[i] = (goal + 1 + Math.floor(R() * (faces - 1))) % faces; }
  return b;
}

// a face's shape as a path, centred on 0,0, radius r
function symPath(sym, r) {
  const p = new Path2D();
  if (sym === 'circle') p.arc(0, 0, r, 0, Math.PI * 2);
  else if (sym === 'square') p.rect(-r * .85, -r * .85, r * 1.7, r * 1.7);
  else if (sym === 'triangle') { p.moveTo(0, -r); p.lineTo(r * .95, r * .75); p.lineTo(-r * .95, r * .75); p.closePath(); }
  else if (sym === 'diamond') { p.moveTo(0, -r * 1.05); p.lineTo(r * .8, 0); p.lineTo(0, r * 1.05); p.lineTo(-r * .8, 0); p.closePath(); }
  else { for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? r * .45 : r * 1.05; k ? p.lineTo(Math.cos(a) * q, Math.sin(a) * q) : p.moveTo(Math.cos(a) * q, Math.sin(a) * q); } p.closePath(); }
  return p;
}
const symSvg = (sym, x, y, r) => {
  if (sym === 'circle') return `<circle cx="${x}" cy="${y}" r="${r}"/>`;
  if (sym === 'square') return `<rect x="${x - r * .85}" y="${y - r * .85}" width="${r * 1.7}" height="${r * 1.7}"/>`;
  const pts = sym === 'triangle' ? [[0, -r], [r * .95, r * .75], [-r * .95, r * .75]] : sym === 'diamond' ? [[0, -r * 1.05], [r * .8, 0], [0, r * 1.05], [-r * .8, 0]]
    : Array.from({ length: 10 }, (_, k) => { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? r * .45 : r * 1.05; return [Math.cos(a) * q, Math.sin(a) * q]; });
  return `<polygon points="${pts.map(([a, b]) => (x + a).toFixed(1) + ',' + (y + b).toFixed(1)).join(' ')}"/>`;
};
// a face as a small SVG (the creator's goal buttons)
export const faceSvg = (f, img) => img
  ? `<svg viewBox="0 0 40 40"><defs><clipPath id="fc${f.id}"><rect x="2" y="2" width="36" height="36" rx="8"/></clipPath></defs><image href="${picOf(img).src}" x="2" y="2" width="36" height="36" preserveAspectRatio="xMidYMid slice" clip-path="url(#fc${f.id})"/><rect x="2" y="2" width="36" height="36" rx="8" fill="none" stroke="${f.d}" stroke-width="3"/></svg>`
  : `<svg viewBox="0 0 40 40"><rect x="2" y="2" width="36" height="36" rx="8" fill="${f.c}" stroke="${f.d}" stroke-width="3"/><g fill="rgba(255,255,255,.85)">${symSvg(f.sym, 20, 20, 9)}</g></svg>`;

// a record's thumbnail: its board with a fixed scramble, in a 4 : 3 picture
export function matchSvg(rec, uid = '') {
  const r = tidyMatch({ ...rec }), gi = FACES.findIndex(f => f.id === r.goal), b = scramble(r.cols * r.rows, r.faces, gi, rng(7));
  const W = 960, H = 720, cell = Math.min((W - 80) / r.cols, (H - 80) / r.rows), gap = cell * .08, x0 = (W - cell * r.cols) / 2, y0 = (H - cell * r.rows) / 2;
  // a face with a picture: one pattern over the whole board, so every square fills with its own part of it
  const pats = FACES.map((f, k) => { const im = k < r.faces && faceImg(r, k); return im ? `<pattern id="mtp${uid}${k}" patternUnits="userSpaceOnUse" x="${x0}" y="${y0}" width="${cell * r.cols}" height="${cell * r.rows}"><image href="${picOf(im).src}" width="${cell * r.cols}" height="${cell * r.rows}" preserveAspectRatio="xMidYMid slice"/></pattern>` : ''; });
  let out = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="mtbg${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e2a5a"/><stop offset="1" stop-color="#14183a"/></linearGradient>${pats.join('')}</defs><rect width="${W}" height="${H}" fill="url(#mtbg${uid})"/>`;
  b.forEach((fi, i) => {
    const f = FACES[fi], x = x0 + (i % r.cols) * cell + gap / 2, y = y0 + Math.floor(i / r.cols) * cell + gap / 2, s = cell - gap;
    out += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${s.toFixed(1)}" height="${s.toFixed(1)}" rx="${(s * .18).toFixed(1)}" fill="${pats[fi] ? `url(#mtp${uid}${fi})` : f.c}" stroke="${f.d}" stroke-width="${(s * .06).toFixed(1)}"/>`;
    if (s > 30 && !pats[fi]) out += `<g fill="rgba(255,255,255,.8)">${symSvg(f.sym, x + s / 2, y + s / 2, s * .24)}</g>`;
  });
  return out + '</svg>';
}

/* -------------------------------------------------------------------- play */
const FLIP_MS = 170, SOLVED_MS = 150, SPIN_STEP = 150, SPINS = 3, WAVE_MS = 380;   // the solved board, then each square spins through SPINS faces (a wave across the board) to its start
// Plays rec in parent (which it fills). opts: onStart() when squares can be tapped, onTick(ms), onWin(ms),
// top: px at the top kept clear (the feed's score bar). Returns { stop }.
export function playMatch(parent, recIn, opts = {}) {
  const rec = tidyMatch({ ...recIn }), C = rec.cols, Rw = rec.rows, F = rec.faces, gi = FACES.findIndex(f => f.id === rec.goal), goal = FACES[gi];
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.className = 'mtcv'; cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:pointer';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Match board: make ' + goalText(rec));
  parent.appendChild(cv);
  const board = scramble(C * Rw, F, gi), flipAt = new Float64Array(C * Rw), from = new Int8Array(C * Rw).fill(gi), to = new Int8Array(C * Rw).fill(gi);
  // the intro: every square shows the goal, then spins through random faces to its scrambled one (flips scheduled from t0)
  const spins = board.map((end, i) => {
    const c = i % C, r = Math.floor(i / C), start = SOLVED_MS + WAVE_MS * (c + r) / Math.max(1, C + Rw - 2) + Math.random() * 60, list = [];
    let cur = gi;
    for (let k = 0; k < SPINS; k++) {
      let nx = k === SPINS - 1 ? end : Math.floor(Math.random() * F);
      if (k < SPINS - 1 && nx === cur) nx = (nx + 1) % F;
      list.push({ at: start + k * SPIN_STEP, from: cur, to: nx }); cur = nx;
    }
    return list;
  });
  const introMs = Math.max(...spins.map(l => l[l.length - 1].at)) + FLIP_MS + 120;
  let stopped = false, raf = 0, W = 0, H = 0, dpr = 1, L = null, t0 = performance.now(), playAt = 0, wonAt = 0, dirty = true, lastSec = -1;
  const syms = FACES.map(f => f.sym);
  // the faces' pictures (Use images): the intro waits until they're decoded; one that fails keeps its colour
  const pics = FACES.map(() => null), cr = crop(C, Rw);
  let ready = false, count = null;
  Promise.all(FACES.map((f, k) => { const id = k < F && faceImg(rec, k); return id ? picImg(id).then(im => { pics[k] = im; }, () => {}) : null; }))
    .then(() => { if (stopped) return; ready = true; dirty = true; count = countdown(parent, 'Make ' + goalText(rec), onTouch('Tap', 'Click') + ' a square to turn it to its next face', () => stopped, () => { t0 = performance.now(); }); });
  const slice = (im, c, r, n = 1, m = 1) => { const kx = im.naturalWidth / 960, ky = im.naturalHeight / 720; return [(cr.x + c * cr.w / C) * kx, (cr.y + r * cr.h / Rw) * ky, cr.w / C * n * kx, cr.h / Rw * m * ky]; };
  const dens = canvasDensity();                                                  // device px per CSS px, lowered when frames run slow (density.js)
  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return false;
    const k = dens.k(w, h);
    if (w === W && h === H && k === dpr && L) return false;
    W = w; H = h; dpr = k; cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    const top = Math.max(0, opts.top || 0) + 12, chip = Math.max(34, Math.min(46, h * .06)), pad = Math.max(10, Math.min(w, h) * .04);
    const aw = w - pad * 2, ah = h - top - chip - pad * 2 - 10, cell = Math.min(aw / C, ah / Rw, 110);
    L = { cell, gap: Math.max(2, cell * .08), x0: (w - cell * C) / 2, y0: top + chip + 10 + pad + (ah - cell * Rw) / 2, chip, top };
    return true;
  };
  const cellAt = (x, y) => {
    if (!L) return -1;
    const c = Math.floor((x - L.x0) / L.cell), r = Math.floor((y - L.y0) / L.cell);
    return c >= 0 && c < C && r >= 0 && r < Rw ? r * C + c : -1;
  };
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
  const drawTile = (i, now) => {
    const c = i % C, r = Math.floor(i / C), s = L.cell - L.gap, cx = L.x0 + c * L.cell + L.cell / 2, cy = L.y0 + r * L.cell + L.cell / 2;
    const ft = flipAt[i] ? Math.max(0, Math.min(1, (now - flipAt[i]) / FLIP_MS)) : 1, f = FACES[ft < .5 ? from[i] : to[i]];
    let sx = Math.abs(Math.cos(ft * Math.PI)), lift = Math.sin(ft * Math.PI) * .06;                 // turns edge-on, then back showing the new face
    if (wonAt) { const wt = (now - wonAt - ((c + r) * 45)) / 380; if (wt > 0 && wt < 1) lift += Math.sin(wt * Math.PI) * .12; }  // a wave across the board on a win
    g.save(); g.translate(cx, cy); g.scale(Math.max(.04, sx) * (1 + lift), 1 + lift);
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = s * .08; g.shadowOffsetY = s * .05;
    const fi = FACES.indexOf(f), im = pics[fi];
    rr(-s / 2, -s / 2, s, s, s * .18); g.fillStyle = f.c; g.fill();
    g.shadowColor = 'transparent';
    if (im) { g.save(); g.clip(); g.drawImage(im, ...slice(im, c, r), -s / 2, -s / 2, s, s); g.restore(); rr(-s / 2, -s / 2, s, s, s * .18); }   // this square's part of the face's picture
    g.lineWidth = Math.max(1.5, s * .06); g.strokeStyle = f.d; g.stroke();
    if (!im) {
      rr(-s / 2 + s * .1, -s / 2 + s * .08, s * .8, s * .22, s * .1); g.fillStyle = 'rgba(255,255,255,.22)'; g.fill();   // a shine on top
      if (s > 16) { g.fillStyle = 'rgba(255,255,255,.85)'; g.fill(symPath(syms[fi], s * .24)); }
    }
    g.restore();
  };
  const draw = now => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1e2a5a'); bg.addColorStop(1, '#14183a'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // the goal chip: "Make every square [face] Red"
    const ch = L.chip, fs = Math.round(ch * .42); g.font = '800 ' + fs + 'px system-ui, sans-serif'; g.textBaseline = 'middle';
    const gim = pics[gi], t1 = gim ? 'Make the' : 'Make every square', t2 = gim ? (isWebPic(faceImg(rec, gi)) ? 'picture' : picOf(faceImg(rec, gi)).name + ' picture') : goal.name, w1 = g.measureText(t1).width, w2 = g.measureText(t2).width, sw = ch * .62;
    const cw = w1 + w2 + sw + ch * 1.1, cx = (W - cw) / 2, cy = L.top;
    rr(cx, cy, cw, ch, ch / 2); g.fillStyle = 'rgba(255,255,255,.12)'; g.fill();
    const intro = !playAt ? Math.min(1, (now - t0) / 300) : 1, pulse = !playAt ? .5 + .5 * Math.sin((now - t0) / 140) : 0;
    g.globalAlpha = intro; g.fillStyle = '#fff'; g.fillText(t1, cx + ch * .4, cy + ch / 2);
    g.save(); g.translate(cx + ch * .4 + w1 + ch * .2 + sw / 2, cy + ch / 2); g.scale(1 + pulse * .12, 1 + pulse * .12);
    rr(-sw / 2, -sw / 2, sw, sw, sw * .2); g.fillStyle = goal.c; g.fill();
    if (gim) { g.save(); g.clip(); g.drawImage(gim, ...slice(gim, 0, 0, C, Rw), -sw / 2, -sw / 2, sw, sw); g.restore(); rr(-sw / 2, -sw / 2, sw, sw, sw * .2); }
    g.lineWidth = 2; g.strokeStyle = goal.d; g.stroke();
    if (!gim) { g.fillStyle = 'rgba(255,255,255,.85)'; g.fill(symPath(goal.sym, sw * .26)); }
    g.restore();
    g.fillStyle = gim ? '#ffd23f' : goal.c; g.fillText(t2, cx + ch * .4 + w1 + ch * .3 + sw + ch * .1, cy + ch / 2); g.globalAlpha = 1;
    if (!ready) return;
    for (let i = 0; i < board.length; i++) drawTile(i, now);
    if (wonAt && pics[gi]) {                                                       // solved with a picture: the whole picture, without the gaps
      const a = Math.max(0, Math.min(1, (now - wonAt - 250) / 350)), hg = L.gap / 2;
      if (a > 0) { g.globalAlpha = a; rr(L.x0 + hg, L.y0 + hg, L.cell * C - L.gap, L.cell * Rw - L.gap, L.cell * .18); g.save(); g.clip(); g.drawImage(pics[gi], ...slice(pics[gi], 0, 0, C, Rw), L.x0 + hg, L.y0 + hg, L.cell * C - L.gap, L.cell * Rw - L.gap); g.restore(); g.globalAlpha = 1; }
    }
  };
  const busy = now => { for (let i = 0; i < flipAt.length; i++) if (flipAt[i] && now - flipAt[i] < FLIP_MS) return true; return false; };
  const frame = now => {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    dens.frame(now); if (layout()) dirty = true;
    if (!L) return;
    if (!ready) { if (dirty) { draw(now); dirty = false; } return; }
    if (!playAt) {                                                                // the intro's flips, then the timer starts
      const t = count.over ? now - t0 : 0;                                       // the solved board shows during the countdown
      if (!shuffled && t >= SOLVED_MS) { shuffled = true; playSfx('shuffle', .45); }   // the squares start spinning
      spins.forEach((l, i) => { let sp = null; for (const x of l) if (t >= x.at) sp = x; if (sp) { from[i] = sp.from; to[i] = sp.to; flipAt[i] = t0 + sp.at; } });
      if (t >= introMs) { spins.forEach((l, i) => { to[i] = board[i]; flipAt[i] = 0; }); playAt = now; dirty = true; if (opts.onStart) opts.onStart(); }
    }
    if (playAt && !wonAt) { const ms = now - playAt, sec = Math.floor(ms / 100); if (sec !== lastSec) { lastSec = sec; if (opts.onTick) opts.onTick(ms); } }
    const anim = !playAt || busy(now) || (wonAt && now - wonAt < 1200);
    if (dirty || anim) { draw(now); dirty = false; }
    if (wonAt && now - wonAt >= 700 && !won) { won = true; if (opts.onWin) opts.onWin(wonAt - playAt); }
  };
  let won = false, shuffled = false;
  const down = e => {
    if (!playAt || wonAt) return;
    const b = cv.getBoundingClientRect(), i = cellAt(e.clientX - b.left, e.clientY - b.top); if (i < 0) return;
    e.preventDefault();
    const now = performance.now();
    from[i] = flipAt[i] && now - flipAt[i] < FLIP_MS / 2 ? from[i] : board[i];      // a quick second tap: the flip carries on to the newer face
    board[i] = (board[i] + 1) % F; to[i] = board[i]; flipAt[i] = now; dirty = true; playSfx('flip', .55);
    if (board.every(f => f === gi)) { wonAt = now; playSfx('win', .7); if (opts.onTick) opts.onTick(now - playAt); }
  };
  cv.addEventListener('pointerdown', down);
  if (window.__pxTest) cv.mtState = () => ({ board: [...board], goal: gi, faces: F, cols: C, rows: Rw, playing: !!playAt && !wonAt, won: !!wonAt,
    cell: i => { const b = cv.getBoundingClientRect(); return [b.left + L.x0 + (i % C + .5) * L.cell, b.top + L.y0 + (Math.floor(i / C) + .5) * L.cell]; } });
  raf = requestAnimationFrame(frame);
  return { stop() { stopped = true; cancelAnimationFrame(raf); cv.removeEventListener('pointerdown', down); cv.remove(); } };
}
