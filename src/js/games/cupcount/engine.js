// Cup Count, a memory game: every cup starts with the same number of objects, shown floating over it; they drop in, then
// rec.jumps times a random object jumps out of its cup into another one. The player sets how many they think each cup
// holds with the arrows above and below it and checks them; then the objects of each cup come out and are counted.
// RIGHT points for a cup guessed right plus a bonus that shrinks from the last jump until they check (bonusAt), WRONG off for one guessed too high or too low (logic.js), never below 0 in all.
// The objects are the Shell Game's outlines filled with a material tile (rec.good, rec.tex). Use Images (Premium,
// games/faces.js): img0 fills them; imgBy0 a web picture's credit.
// The arrows and the Check button are drawn on the canvas, so recorded runs show them; see-through page buttons
// (.cubtn, cupcount.css) lie over them for taps, the keyboard and screen readers.
// Record: { id, mode: 'cupcount', cups, each, jumps, speed, good, tex, useImgs, img0, imgBy0, music, updated, name, level: [], player: {} }.
import { TABLES, behindTable, scenery, tableSvg } from '../scenery.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { playSfx } from '../sfx.js';
import { canvasDensity } from '../density.js';
import { countdown } from '../countdown.js';
import { materialsReady } from '../materials.js';
import { CUP_ART as ART } from './cupcount-data.js';
import { loadPic, showWhile } from '../art.js';
import { objIn, objectPic } from '../shell/engine.js';
import { objectOf, texOf } from '../shell/logic.js';
import { RIGHT, WRONG, bonusAt, plan, pointsFor, speedOf, tidyBase } from './logic.js';

export const BG = ['#2f7f9e', '#c98a4b'];
export function tidyCups(r) {
  tidyBase(r); r.useImgs = r.useImgs === true;
  const web = typeof r.img0 === 'string' && isWebPic(r.img0), by = r.imgBy0;
  if (!web && !PICTURES.some(p => p.id === r.img0)) delete r.img0;                 // a gallery picture or a searched one only
  if (web && typeof by === 'string' && by) r.imgBy0 = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r.imgBy0;
  return r;
}
export const objImg = r => r.useImgs && r.img0 ? r.img0 : null;
export const things = (r, n) => n + ' ' + objectOf(r.good).name.toLowerCase() + (n === 1 ? '' : 's');
export const overText = (r, right) => right === r.cups ? 'You got every cup right!' : right + ' of ' + r.cups + ' cups right.';

/* ---- art: an upright cup in two layers (what's in it is drawn between them): the inside, and the front */
const CW = 100, CH = 116, RIM = 14;                                               // the cup's box; RIM: the rim's middle, from the top
const backIn = '<ellipse cx="50" cy="14" rx="46" ry="10" fill="#0c2f4d" stroke="#08233b" stroke-width="4"/><ellipse cx="50" cy="16.5" rx="40" ry="6.5" fill="#061c30"/>';
const frontIn = id => `<defs><linearGradient id="${id}"><stop offset="0" stop-color="#14598c"/><stop offset=".22" stop-color="#5cc0f2"/><stop offset=".5" stop-color="#2a8fd0"/><stop offset="1" stop-color="#0f4570"/></linearGradient></defs>`
  + `<path d="M4 14A46 10 0 0 0 96 14L85 103Q83 113 50 113T15 103z" fill="url(#${id})" stroke="#08233b" stroke-width="4" stroke-linejoin="round"/><path d="M13.6 92Q50 102 86.4 92L85 103Q83 113 50 113T15 103z" fill="#ffd257" stroke="#08233b" stroke-width="3" stroke-linejoin="round"/>`
  + '<path d="M4 14A46 10 0 0 0 96 14" fill="none" stroke="#08233b" stroke-width="9" stroke-linecap="round"/><path d="M4 14A46 10 0 0 0 96 14" fill="none" stroke="#c9ecff" stroke-width="4.5" stroke-linecap="round"/><path d="M17 36L22 76" stroke="#fff" stroke-opacity=".5" stroke-width="6" stroke-linecap="round" fill="none"/>'
  + '<ellipse cx="50" cy="60" rx="25" ry="23" fill="#fff8e3" stroke="#08233b" stroke-width="3"/>';   // the label its number goes on
const layer = (x, y, w, inner) => `<svg x="${x}" y="${y}" width="${w}" height="${w * CH / CW}" viewBox="-2 0 104 116">${inner}</svg>`;
const objSvg = (r, id, x, y, w) => `<svg x="${x}" y="${y}" width="${w}" height="${w}" viewBox="-3 -3 106 106">${objIn(objectOf(r.good), texOf(r.tex), objImg(r), id)}</svg>`;
const mark = (x, y, size, s) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${size}" font-weight="900" fill="#14344f">${s}</text>`;
export const cupsIcon = (r, id) => `<svg viewBox="0 0 40 40">${layer(8, 11, 24, backIn)}${objSvg(r, id + 'a', 12.5, 1, 15)}${layer(8, 11, 24, frontIn(id + 'f'))}${mark(20, 28.6, 9, '?')}</svg>`;

// where n floating objects go over a cup, in a box w x h resting on y = 0: the grid that makes them biggest, at most `most` px
function float(n, w, h, most) {
  let best = { s: 0 };
  for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols), s = Math.min(w / cols, h / rows, most); if (s > best.s + .01) best = { s, cols, rows }; }
  return Array.from({ length: n }, (_, i) => { const row = Math.floor(i / best.cols), m = Math.min(best.cols, n - row * best.cols); return { x: (i - row * best.cols - (m - 1) / 2) * best.s, y: -(row + .5) * best.s, s: best.s * .94 }; });
}
export function cupsSvg(recIn, uid = '') {                                        // thumbnail: the start, the objects floating over their cups
  const r = tidyCups({ ...recIn }), id = 'cu' + String(uid + (recIn.id || '')).replace(/[^\w-]/g, ''), n = r.cups, cell = 228 / n, w = Math.min(60, cell * .84), h = w * CH / CW, y = 158;
  const at = float(r.each, Math.min(cell * .94, w * 1.3), 158 - h - 22, w * .5);
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${tableSvg(r, TABLES.cupcount, ART.table.src, id)}`
    + Array.from({ length: n }, (_, i) => { const x = 6 + cell * (i + .5); return `<ellipse cx="${x}" cy="${y - 2}" rx="${w * .46}" ry="${w * .1}" fill="#000" opacity=".28"/>` + layer(x - w / 2, y - h, w, backIn) + at.map((p, k) => objSvg(r, id + 'o' + i + '-' + k, x + p.x - p.s / 2, y - h - 2 + p.y - p.s / 2, p.s)).join('') + layer(x - w / 2, y - h, w, frontIn(id + 'f' + i)) + mark(x, y - h * .4, w * .36, r.each); }).join('') + '</svg>';
}

/* -------------------------------------------------------------------- play */
const SHOW_MS = 2300, FALL_MS = 430, REST_MS = 600, RISE_MS = 280, JUDGE_MS = 750, OVER_MS = 1100;   // on show; one object falling in; before the first jump; one coming out; a cup's result on show; the end
const JUMP = .8, OUT = .2, BTN = 40, UNDER = 56, FOOT = 66;                        // JUMP: the share of a jump's time it's in the air; OUT: the part of that inside a cup's mouth; px: an arrow's height, the room under a cup, under them all
let art = null;
const svgPic = inner => loadPic('data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${CW * 4}" height="${CH * 4}" viewBox="-2 0 104 116">${inner}</svg>`));
const loadArt = () => art || (art = Promise.all([loadPic(ART.table.src), svgPic(backIn), svgPic(frontIn('c')), materialsReady()]));
// playCups(parent, rec, opts) -> { stop }. opts: top (keep clear of a score bar), onStart(), onScore(points),
// onGuess(right so far, was it right), onOver(points, right).
export function playCups(parent, recIn, opts = {}) {
  const rec = tidyCups({ ...recIn }), n = rec.cups, total = n * rec.each, hopMs = speedOf(rec.speed).ms, p = plan(rec);
  parent.textContent = '';
  const host = document.createElement('div'); host.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden'; parent.appendChild(host);
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), back = document.createElement('canvas');
  cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Cup Count: ' + n + ' cups with ' + things(rec, rec.each) + ' in each. ' + rec.jumps + ' jumps between cups');
  host.appendChild(cv);
  let vw = 0, vh = 0, dpr = 1, stopped = false, raf = 0, last = 0, phase = 'load', t = 0, hop = 0, landed = false, at = 0, judged = false, sum = 0, right = 0, askedAt = 0, took = -1;   // askedAt: when guessing began; took: ms to Check, -1 before it
  let table = null, backPic = null, frontPic = null, pic = null, cw = 80, ch = 93, chip = 36, os = 30, obj = null, backC = null, frontC = null, check = { x: 0, y: 0, w: 200, h: 48 };
  let cups = Array.from({ length: n }, () => ({ x: 0, y: 0, count: rec.each, guess: rec.each, squash: 0, out: 0, ok: null })), box = { w: 0, h: 0, cell: 60 };   // out: objects counted so far
  const fx = [], dens = canvasDensity();                                          // device px per CSS px, lowered when frames run slow (density.js)
  const id0 = objImg(rec);
  const scene = scenery(rec);
  showWhile(host, Promise.all([scene.ready, loadArt().then(a => { [table, backPic, frontPic] = a; }), id0 ? picImg(id0).then(im => { pic = im; }, () => {}) : null])).then(() => {
    if (stopped) return;
    vw = 0; phase = 'count';
    countdown(host, 'Count what\u2019s in each cup', 'Every cup starts with ' + things(rec, rec.each) + '. Watch them jump, then set each cup\u2019s number', () => stopped, () => { if (opts.onStart) opts.onStart(); if (opts.onScore) opts.onScore(0); to('show'); playSfx('pickup', .4); });
  });
  const to = ph => { phase = ph; t = 0; };

  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const layout = () => {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    const d = dens.k(w, h); if (w === vw && h === vh && d === dpr) return;
    vw = w; vh = h; dpr = d; cv.width = back.width = Math.round(w * d); cv.height = back.height = Math.round(h * d);
    const top = Math.max(0, opts.top || 0) + 8; chip = Math.max(28, Math.min(44, h * .06));
    const y0 = top + chip * 2.1, room = h - FOOT - y0, wide = Math.min(w * .97, 900);
    // one row or two, whichever makes bigger cups. A row: room for the objects (or the up arrow) over the cups, the cups, and UNDER
    const size = rows => Math.min(wide / Math.ceil(n / rows) * .8, (room / rows - UNDER) / 2.05 * CW / CH, 150), rows = size(2) > size(1) * 1.12 ? 2 : 1;
    cw = Math.max(24, size(rows)); ch = cw * CH / CW; os = cw * .42;
    const cols = Math.ceil(n / rows), cell = Math.min(wide / cols, cw * 1.6), rowH = ch * 2.05 + UNDER, spare = Math.max(0, room - rowH * rows) / (rows + 1);
    box = { w: Math.min(cell * .95, cw * 1.4), h: ch, cell };
    for (let r = 0, i = 0; r < rows; r++) { const m = Math.min(cols, n - i); for (let c = 0; c < m; c++, i++) { cups[i].x = w / 2 + (c - (m - 1) / 2) * cell; cups[i].y = y0 + spare * (r + 1) + rowH * (r + 1) - UNDER; } }
    check = { x: w / 2, y: h - FOOT / 2 - 2, w: Math.min(260, w * .84), h: 48 };
    const b = back.getContext('2d'); b.setTransform(d, 0, 0, d, 0, 0); b.imageSmoothingQuality = 'high'; b.fillStyle = BG[1]; b.fillRect(0, 0, w, h);
    if (table) { const s = Math.max(w / table.naturalWidth, h / table.naturalHeight), iw = table.naturalWidth * s, ih = table.naturalHeight * s; b.drawImage(table, (w - iw) / 2, (h - ih) * .75, iw, ih); behindTable(b, scene, table, TABLES.cupcount, (w - iw) / 2, (h - ih) * .75, s * table.naturalWidth / 1024, w); }
    const cup = im => { const c = canvas(cw * d, ch * d); if (im) { const q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(im, 0, 0, c.width, c.height); } return c; };
    backC = cup(backPic); frontC = cup(frontPic); obj = objectPic(cw * .5 * d, objectOf(rec.good), texOf(rec.tex), pic);
    placeButtons();
  };

  /* ---- guessing: an arrow over and under each cup, and Check under them all */
  const arrowW = () => Math.min(box.cell - 4, Math.max(46, Math.min(84, cw * .72))), upY = c => c.y - ch - 8 - BTN / 2, downY = c => c.y + 8 + BTN / 2;
  let btns = null, hold = 0;
  const change = (i, by) => {
    const c = cups[i], v = Math.max(0, Math.min(total, c.guess + by)); if (phase !== 'guess' || v === c.guess) return;
    c.guess = v; c.squash = 1; playSfx('flip', .3, by > 0 ? 1.12 : .92); label(i);
  };
  const label = i => btns[i].forEach((b, k) => { b.setAttribute('aria-label', 'Cup ' + (i + 1) + ', ' + cups[i].guess + ': one ' + (k ? 'fewer' : 'more')); b.disabled = k ? cups[i].guess <= 0 : cups[i].guess >= total; });
  const button = (text, act, repeats) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cubtn'; b.setAttribute('aria-label', text);
    let held = false;
    const end = () => { clearTimeout(hold); hold = 0; };
    if (repeats) {                                                                // held down, it keeps counting
      b.addEventListener('pointerdown', e => { if (e.button > 0) return; held = false; end(); const again = () => { held = true; act(); hold = setTimeout(again, 110); }; hold = setTimeout(again, 420); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(k => b.addEventListener(k, end));
    }
    b.addEventListener('contextmenu', e => e.preventDefault());                   // a long press isn't a right-click
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });   // not the feed's keys
    b.addEventListener('click', () => { if (held) { held = false; return; } act(); });
    host.appendChild(b); return b;
  };
  const ask = () => {
    to('guess'); askedAt = performance.now(); playSfx('nice', .4);
    btns = cups.map((_, i) => [button('', () => change(i, 1), true), button('', () => change(i, -1), true)]); btns.forEach((_, i) => label(i));
    btns.done = button('Check my guesses', submit); placeButtons();
  };
  const placeButtons = () => {
    if (!btns) return;
    const put = (b, x, y, w, h) => { b.style.cssText = `left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px`; };
    cups.forEach((c, i) => { put(btns[i][0], c.x, upY(c), arrowW(), BTN + 6); put(btns[i][1], c.x, downY(c), arrowW(), BTN + 6); }); put(btns.done, check.x, check.y, check.w, check.h);
  };
  const dropButtons = () => { clearTimeout(hold); if (btns) { [...btns.flat(), btns.done].forEach(b => b.remove()); btns = null; } };
  function submit() { if (phase !== 'guess') return; took = performance.now() - askedAt; dropButtons(); playSfx('pickup', .5); at = 0; judged = false; to('tell'); }

  const ease = v => v < .5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2, clamp = v => Math.max(0, Math.min(1, v));
  const fallGap = Math.min(110, 700 / rec.each), tellGap = Math.max(110, Math.min(300, 9000 / total));   // ms between objects falling in, and between them being counted
  const fallAt = i => t - i * fallGap;
  const judge = () => {
    const c = cups[at]; judged = true; c.ok = c.guess === c.count; const won = RIGHT + bonusAt(took); sum += c.ok ? won : -WRONG; if (c.ok) right++;
    playSfx(c.ok ? 'nice' : 'wrong', .55); fx.push({ x: c.x, y: c.y - ch * .45, text: c.ok ? '+' + won : '\u2212' + WRONG, col: c.ok ? '#8dffb0' : '#ff9a9a', age: 0 });
    if (opts.onScore) opts.onScore(Math.max(0, sum)); if (opts.onGuess) opts.onGuess(right, c.ok);
  };
  const tick = dt => {
    t += dt; cups.forEach(c => { c.squash = Math.max(0, c.squash - dt / 240); });
    if (phase === 'show' && t >= SHOW_MS) { to('fall'); }
    else if (phase === 'fall') {
      const inNow = Math.max(0, Math.min(rec.each, Math.floor((t - FALL_MS) / fallGap) + 1)); if (inNow > at) { at = inNow; cups.forEach(c => { c.squash = 1; }); playSfx('drop', .3); }
      if (t >= FALL_MS + fallGap * (rec.each - 1) + REST_MS) { to('hop'); hop = 0; landed = false; leave(); }
    }
    else if (phase === 'hop') {
      if (!landed && t >= hopMs * JUMP) { landed = true; const c = cups[p.hops[hop][1]]; c.count++; c.squash = 1; playSfx('drop', .4); }
      if (t >= hopMs) { t -= hopMs; hop++; landed = false; if (hop < p.hops.length) leave(); else ask(); }
    }
    else if (phase === 'tell') {
      const c = cups[at], out = Math.max(0, Math.min(c.count, Math.floor((t - RISE_MS * .7) / tellGap) + 1));
      if (out > c.out) { c.out = out; playSfx('coin', .3, 1 + Math.min(out, 16) * .04); }
      const done = RISE_MS + tellGap * Math.max(1, c.count);
      if (!judged && t >= done) judge();
      if (t >= done + JUDGE_MS) { at++; judged = false; t = 0; if (at === n) { to('over'); playSfx(right * 2 >= n ? 'win' : 'lose', .6); } }
    }
    else if (phase === 'over' && t >= OVER_MS) { phase = 'done'; if (opts.onOver) opts.onOver(pointsFor(rec, right, took), right); }
  };
  const leave = () => { const c = cups[p.hops[hop][0]]; c.count--; c.squash = 1; playSfx('pop', .35); };

  const frame = now => {
    if (stopped) return;
    dens.frame(now); layout();
    const dt = Math.min(50, last ? now - last : 16); last = now;                  // a late frame slows the game down rather than skipping part of a jump
    if (vw && phase !== 'load' && phase !== 'count') tick(dt);
    if (stopped) return;
    if (vw) draw(now, dt);
    if (phase !== 'done') raf = requestAnimationFrame(frame);
  };
  const outlined = (s, x, y, size, col) => { g.font = `900 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = size * .24; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,35,59,.88)'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); };
  const thing = (x, y, s, turn = 0) => { g.save(); g.translate(x, y); if (turn) g.rotate(turn); g.drawImage(obj, -s / 2, -s / 2, s, s); g.restore(); };
  const pill = (x, y, w, h, col, line) => { g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, h / 2); g.fillStyle = col; g.fill(); if (line) { g.lineWidth = 3; g.strokeStyle = line; g.stroke(); } };
  const rim = c => c.y - ch * (1 - RIM / CH);                                      // the middle of a cup's mouth
  // the object in the air: where it is, and which cup's front it's behind (-1: none, it's over them all)
  const flyer = () => {
    if (phase !== 'hop' || landed) return null;
    const [a, b] = p.hops[hop], A = cups[a], B = cups[b], v = clamp(t / (hopMs * JUMP)), over = os * .6, inside = os * .9;
    if (v < OUT) { const u = v / OUT; return { x: A.x, y: rim(A) + inside - (inside + over) * (1 - (1 - u) * (1 - u)), in: a, turn: 0 }; }
    if (v > 1 - OUT) { const u = (v - 1 + OUT) / OUT; return { x: B.x, y: rim(B) - over + (inside + over) * u * u, in: b, turn: 0 }; }
    const u = (v - OUT) / (1 - OUT * 2), ya = rim(A) - over, yb = rim(B) - over, up = Math.min(ch * .75 + Math.abs(B.x - A.x) * .12, Math.max(os * .4, Math.min(ya, yb) - os * .7));
    return { x: A.x + (B.x - A.x) * u, y: ya + (yb - ya) * u - 4 * up * u * (1 - u), in: -1, turn: Math.PI * 2 * ease(u) * Math.sign(B.x - A.x || 1) };
  };
  const draw = (now, dt) => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(back, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingQuality = 'high';
    if (phase === 'load') { outlined('Loading\u2026', vw / 2, vh / 2, 30, '#fff'); return; }
    const fly = flyer(), guessing = phase === 'guess', telling = phase === 'tell' || phase === 'over' || phase === 'done';
    cups.forEach((c, i) => {
      const sq = Math.sin(Math.PI * c.squash) * .07, w = cw * (1 + sq), h = ch * (1 - sq), r = rim(c), now1 = telling && (i < at || phase !== 'tell') ? 1e9 : telling && i === at ? t : -1;
      g.fillStyle = 'rgba(40,18,0,.3)'; g.beginPath(); g.ellipse(c.x, c.y - ch * .02, cw * .46, cw * .1, 0, 0, 7); g.fill();
      if (telling && i === at && phase === 'tell') { const f = g.createRadialGradient(c.x, c.y - ch, 0, c.x, c.y - ch, ch * 1.2); f.addColorStop(0, 'rgba(255,246,190,.75)'); f.addColorStop(1, 'rgba(255,246,190,0)'); g.fillStyle = f; g.fillRect(c.x - ch * 1.2, c.y - ch * 2.2, ch * 2.4, ch * 2.4); }   // the cup being counted
      g.drawImage(backC, c.x - w / 2, c.y - h, w, h);
      const floor = c.y - ch - 3;                                                  // what the floating objects rest on
      if (phase === 'count' || phase === 'show' || phase === 'fall') {            // floating over the cup, then dropping in, the lowest first
        float(rec.each, box.w, box.h, cw * .46).forEach((q, k) => {
          const u = phase === 'fall' ? clamp(fallAt(k) / FALL_MS) : 0; if (u >= 1) return;
          const bob = phase === 'fall' ? 0 : Math.sin(now / 320 + k * 1.3 + i) * 2, y0 = floor + q.y + bob; thing(c.x + q.x * (1 - ease(Math.min(1, u * 1.6))), y0 + (r + os - y0) * u * u, q.s + (Math.min(q.s, os) - q.s) * u);
        });
      }
      if (now1 >= 0) float(c.count, box.w, box.h, cw * .46).forEach((q, k) => {    // coming out to be counted
        const u = clamp((now1 - k * tellGap) / RISE_MS), e = 1 - (1 - u) * (1 - u); if (u <= 0) return;
        thing(c.x + q.x * e, r + os + (floor + q.y - r - os) * e, Math.min(q.s, os) + (q.s - Math.min(q.s, os)) * e);
      });
      if (fly && fly.in === i) thing(fly.x, fly.y, os);
      g.drawImage(frontC, c.x - w / 2, c.y - h, w, h);
      // the label: the number to start with, a question mark, the guess, then what's been counted
      const num = guessing ? c.guess : now1 >= 0 ? c.out : phase === 'count' || phase === 'show' ? rec.each : telling ? c.guess : '?', bump = 1 + Math.sin(Math.PI * c.squash) * (guessing ? .25 : 0);
      g.font = `900 ${cw * (String(num).length > 1 ? .3 : .36) * bump}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = now1 >= 0 && c.ok != null ? (c.ok ? '#15803d' : '#b91c1c') : '#14344f'; g.fillText(num, c.x, c.y - h * (1 - 61.5 / CH));
      if (guessing) [[upY(c), -1, c.guess < total], [downY(c), 1, c.guess > 0]].forEach(([y, s, on]) => {
        g.globalAlpha = on ? 1 : .4; pill(c.x, y, arrowW(), BTN, '#ffd23f', '#08233b'); g.beginPath(); g.moveTo(c.x - 10, y - 5 * s); g.lineTo(c.x + 10, y - 5 * s); g.lineTo(c.x, y + 7 * s); g.closePath(); g.fillStyle = '#1b1500'; g.fill(); g.globalAlpha = 1;
      });
      if (telling) {                                                               // the player's guess stays under the cup
        const s = 'You: ' + c.guess, z = Math.min(18, cw * .22); g.font = `800 ${z}px system-ui, sans-serif`; const pw = g.measureText(s).width + z * 1.4;
        pill(c.x, c.y + 8 + z * .9, pw, z * 1.8, c.ok == null ? 'rgba(8,35,59,.85)' : c.ok ? '#15803d' : '#b91c1c'); g.fillStyle = '#fff'; g.fillText(s, c.x, c.y + 8.5 + z * .9);
      }
    });
    if (fly && fly.in < 0) thing(fly.x, fly.y, os * 1.08, fly.turn);
    if (guessing) { pill(check.x, check.y, check.w, check.h, '#ffd23f', '#08233b'); g.font = `900 ${Math.min(20, check.w / 10.5)}px system-ui, sans-serif`; g.fillStyle = '#1b1500'; g.textAlign = 'center'; g.fillText('Check my guesses', check.x, check.y + 1); }
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i], v = (f.age += dt) / 1000; if (v >= 1) { fx.splice(i, 1); continue; } g.globalAlpha = 1 - v * v; outlined(f.text, f.x, f.y - v * 26, Math.max(26, cw * .36), f.col); g.globalAlpha = 1; }
    // the chip (the jumps, then the points), and what's going on under it
    const y = Math.max(0, opts.top || 0) + 8, a = phase === 'hop' ? 'Jump ' + (hop + 1) + ' of ' + rec.jumps : telling ? Math.max(0, sum) + ' points' : rec.jumps + ' jumps';
    const txt = phase === 'show' ? things(rec, rec.each) + ' in each cup' : phase === 'fall' ? 'In they go\u2026' : phase === 'hop' ? 'Keep count\u2026' : guessing ? 'How many are in each cup?' : phase === 'tell' ? 'Let\u2019s count them!' : phase === 'count' ? '' : overText(rec, right);
    g.font = `800 ${chip * .46}px system-ui, sans-serif`; g.textAlign = 'center'; const ms = took >= 0 ? took : guessing ? performance.now() - askedAt : -1, tw = g.measureText(a).width + 28, bw = ms < 0 ? 0 : g.measureText('00.0s  +100').width + 28, x0 = vw / 2 - (tw + (bw && bw + 8)) / 2;
    pill(x0 + tw / 2, y + chip * .4, tw, chip * .8, 'rgba(8,35,59,.85)'); g.fillStyle = '#ffe58a'; g.fillText(a, x0 + tw / 2, y + chip * .42);
    if (bw) {                                                                      // the timer, and the bonus each right cup gets now
      const x = x0 + tw + 8, b = bonusAt(ms); pill(x + bw / 2, y + chip * .4, bw, chip * .8, 'rgba(8,35,59,.85)');
      g.textAlign = 'left'; g.fillStyle = '#fff'; g.fillText((Math.floor(ms / 100) / 10).toFixed(1) + 's', x + 14, y + chip * .42); g.textAlign = 'right'; g.fillStyle = b > 50 ? '#8dffb0' : b ? '#ffd23f' : '#b9c4cf'; g.fillText('+' + b, x + bw - 14, y + chip * .42); g.textAlign = 'center';
    }
    if (txt) { let z = chip * .68; g.font = `900 ${z}px system-ui, sans-serif`; z = Math.min(z, z * (vw * .92) / g.measureText(txt).width); outlined(txt, vw / 2, y + chip * 1.35, z, '#fff'); }
  };
  raf = requestAnimationFrame(frame);
  if (window.__pxTest) cv.cuState = () => ({ phase, hop, sum, right, took, at, total, cw, ch, vw, vh, check, plan: p, cups: cups.map(c => ({ x: c.x, y: c.y, count: c.count, guess: c.guess, out: c.out, ok: c.ok, up: upY(c), down: downY(c) })) });
  return { stop: () => { stopped = true; cancelAnimationFrame(raf); dropButtons(); host.remove(); } };
}
