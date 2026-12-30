// Shell Game, a memory game: cups held up over a table show what's under them, come down, trade places, and the player
// taps the cup the right object (rec.good) is under. A timer counts tenths of a second from the end of the shuffle to the
// tap: RIGHT points for a right guess plus a bonus that shrinks as it runs (logic.js bonusAt), WRONG off for a wrong one, never
// below 0; each of rec.rounds rounds starts over with a new reveal and a new shuffle (logic.js plan).
// An object is an outline (logic.js OBJECTS) filled with a material tile: rec.tex for the right one, its own for a wrong
// one. Use Images (Premium, games/faces.js): img0 fills the right object, img1..img6 the wrong ones; imgBy<k> a web picture's credit.
// Record: { id, mode: 'shell', cups, wrong, rounds, speed, good, tex, bad0..bad5, useImgs, img0..img6, imgBy0..6, music, updated, name, level: [], player: {} }.
import { TABLES, behindTable, scenery, tableSvg } from '../scenery.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { playSfx } from '../sfx.js';
import { canvasDensity } from '../density.js';
import { countdown, onTouch } from '../countdown.js';
import { matImg, matSrc, materialsReady } from '../materials.js';
import { SHELL_ART as ART } from './shell-data.js';
import { loadPic, showWhile } from '../art.js';
import { RIGHT, WRONG, WRONGS, bonusAt, objectOf, plan, tenths, swapTime, texOf, tidyBase } from './logic.js';

export const BG = ['#3a1d5c', '#1f4f4a'];
export function tidyShell(r) {
  tidyBase(r); r.useImgs = r.useImgs === true;
  for (let k = 0; k <= WRONGS; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id), by = r['imgBy' + k];
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    if (web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  }
  return r;
}
export const kindOf = (r, k) => objectOf(k ? r['bad' + (k - 1)] : r.good);          // k: 0 the right object, 1.. the wrong ones
export const kindTex = (r, k) => texOf(k ? kindOf(r, k).tex : r.tex);
export const kindImg = (r, k) => r.useImgs && k <= r.wrong && r['img' + k] ? r['img' + k] : null;
export const aimText = r => 'the ' + (kindImg(r, 0) ? 'picture ' : kindTex(r, 0).name.toLowerCase() + ' ') + kindOf(r, 0).name.toLowerCase();
export const overText = (r, right) => r.rounds === 1 ? (right ? 'You found it!' : 'Wrong cup this time.') : right === r.rounds ? 'All ' + r.rounds + ' rounds right!' : right + ' of ' + r.rounds + ' rounds right.';

/* ---- art: the cup (an SVG, drawn on the canvas too) and the objects */
const CW = 100, CH = 116;                                                         // the cup's box
const cupIn = id => `<defs><linearGradient id="${id}"><stop offset="0" stop-color="#8f1524"/><stop offset=".22" stop-color="#f0485a"/><stop offset=".5" stop-color="#d32a3e"/><stop offset="1" stop-color="#7a0f1d"/></linearGradient><linearGradient id="${id}g"><stop offset="0" stop-color="#b57a12"/><stop offset=".25" stop-color="#ffe58a"/><stop offset=".55" stop-color="#f2bb2e"/><stop offset="1" stop-color="#94600c"/></linearGradient></defs>`
  + `<path d="M27 9Q28 3 50 3T73 9L94 103Q95 113 50 113T6 103z" fill="url(#${id})" stroke="#3a0710" stroke-width="4" stroke-linejoin="round"/><path d="M9.5 88Q50 99 90.5 88L94 103Q95 113 50 113T6 103z" fill="url(#${id}g)" stroke="#3a0710" stroke-width="3" stroke-linejoin="round"/><path d="M24.5 21Q50 28 75.5 21L77.3 29Q50 36 22.7 29z" fill="url(#${id}g)" stroke="#3a0710" stroke-width="2.5" stroke-linejoin="round"/><path d="M29 42L22 80" stroke="#fff" stroke-opacity=".45" stroke-width="6" stroke-linecap="round" fill="none"/>`;
const cupSvg = (id, x, y, w) => `<svg x="${x}" y="${y}" width="${w}" height="${w * CH / CW}" viewBox="0 0 ${CW} ${CH}">${cupIn(id)}</svg>`;
export const objIn = (o, t, img, id) => `<defs><radialGradient id="${id}s" cx=".36" cy=".28" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></radialGradient><clipPath id="${id}c"><path d="${o.d}"/></clipPath></defs>`
  + `<image href="${img ? picOf(img).src : matSrc(t.id)}" width="100" height="100" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id}c)"/>` + `<path d="${o.d}" fill="url(#${id}s)" stroke="${t.c}" stroke-width="5" stroke-linejoin="round"/>`;
// the same on a canvas of its own, s px wide: the tile tx or the picture im inside the outline, shaded (Cup Count uses it too)
export function objectPic(s, o, tx, im) {
  const c = document.createElement('canvas'), q = c.getContext('2d'), path = new Path2D(o.d); c.width = c.height = Math.max(1, Math.ceil(s)); q.scale(s / 106, s / 106); q.translate(3, 3); q.imageSmoothingQuality = 'high';
  q.save(); q.clip(path); q.fillStyle = tx.c; q.fillRect(0, 0, 100, 100);
  if (im) { const m = Math.min(im.width, im.height); q.drawImage(im, (im.width - m) / 2, (im.height - m) / 2, m, m, 0, 0, 100, 100); }
  else { const i = matImg(tx.id); if (i && i.naturalWidth) q.drawImage(i, 0, 0, 100, 100); }
  const f = q.createRadialGradient(36, 28, 0, 36, 28, 80); f.addColorStop(0, 'rgba(255,255,255,.5)'); f.addColorStop(.45, 'rgba(255,255,255,0)'); f.addColorStop(1, 'rgba(0,0,0,.42)'); q.fillStyle = f; q.fillRect(0, 0, 100, 100); q.restore();
  q.strokeStyle = tx.c; q.lineWidth = 5; q.lineJoin = 'round'; q.stroke(path); return c;
}
const objSvg = (r, k, id, x, y, w) => `<svg x="${x}" y="${y}" width="${w}" height="${w}" viewBox="0 0 100 100">${objIn(kindOf(r, k), kindTex(r, k), kindImg(r, k), id + k)}</svg>`;
export const objectIcon = (id, tex, img = null) => `<svg viewBox="-3 -3 106 106">${objIn(objectOf(id), texOf(tex || objectOf(id).tex), img, 'sh' + id + (tex || ''))}</svg>`;
export const cupIcon = (r, id) => `<svg viewBox="0 0 40 40">${objSvg(r, 0, id, 9, 23, 16)}<g transform="rotate(14 22 14)">${cupSvg(id + 'k', 12, 2, 20)}</g></svg>`;   // a tipped cup and the right object
export function shellSvg(recIn, uid = '') {                                       // thumbnail: the cups with something under them held up, the others down
  const r = tidyShell({ ...recIn }), id = 'sh' + String(uid + (recIn.id || '')).replace(/[^\w-]/g, ''), n = r.cups, cell = 226 / n, w = Math.min(54, cell * .88), h = w * CH / CW, y = 146;
  const under = Array(n).fill(null), mid = Math.floor(n / 2), order = Array.from({ length: n }, (_, i) => (mid + (i % 2 ? -1 : 1) * Math.ceil(i / 2) + n) % n);   // the right one in the middle, the rest around it
  for (let k = 0; k <= r.wrong; k++) under[order[k]] = k;
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${tableSvg(r, TABLES.shell, ART.table.src, id)}`
    + under.map((k, i) => { const x = 7 + cell * (i + .5), o = w * .62; return `<ellipse cx="${x}" cy="${y}" rx="${w * .5}" ry="${w * .1}" fill="#000" opacity=".28"/>` + (k == null ? '' : objSvg(r, k, id, x - o / 2, y - o * .96, o)) + cupSvg(id + 'k' + i, x - w / 2, y - h - (k == null ? 0 : h * .92), w); }).join('') + '</svg>';
}

/* -------------------------------------------------------------------- play */
const SHOW_MS = 2100, DROP_MS = 420, WAIT_MS = 260, LIFT_MS = 380, TELL_MS = 700, REST_MS = 1700;   // held up; coming down; before the first swap; lifting; before the other cups lift; the answer on show
let art = null;
const loadArt = () => art || (art = Promise.all([loadPic(ART.table.src), loadPic('data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${CW * 4}" height="${CH * 4}" viewBox="0 0 ${CW} ${CH}">${cupIn('c')}</svg>`)), materialsReady()]));
// playShell(parent, rec, opts) -> { stop }. opts: top (keep clear of a score bar), onStart(), onRound(round, text),
// onScore(points), onGuess(right so far, was it right), onOver(points, right).
export function playShell(parent, recIn, opts = {}) {
  const rec = tidyShell({ ...recIn }), n = rec.cups, aim = aimText(rec);
  parent.textContent = '';
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), back = document.createElement('canvas');
  cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Shell Game: follow ' + aim + ', then tap its cup');
  parent.appendChild(cv);
  let vw = 0, vh = 0, dpr = 1, stopped = false, raf = 0, last = 0, phase = 'load', t = 0, round = 0, points = 0, right = 0, table = null, cupPic = null, cw = 80, ch = 93, chip = 0, hot = -1;
  let swapMs = swapTime(rec.speed, 1), p = null, step = 0, guess = -1, askedAt = 0, took = -1, said = '', wasRight = false, told = false;   // guess: the cup tapped; askedAt: when the shuffle ended; took: ms to the tap, -1 before it
  let spots = [], cups = [], cupC = null, objs = [];                              // cups[i] = { at: its place, under, lift 0..1 }
  const pics = [], fx = [], dens = canvasDensity();                                // device px per CSS px, lowered when frames run slow (density.js)
  const scene = scenery(rec);
  showWhile(parent, Promise.all([scene.ready, loadArt().then(a => { table = a[0]; cupPic = a[1]; }), ...Array.from({ length: rec.wrong + 1 }, (_, k) => { const id = kindImg(rec, k); return id ? picImg(id).then(im => { pics[k] = im; }, () => {}) : null; })]))
    .then(() => { if (stopped) return; vw = 0; cups = Array.from({ length: n }, (_, i) => ({ at: i, under: null, lift: 0 })); phase = 'count';
      countdown(parent, 'Follow ' + aim, 'Watch the cups trade places, then ' + onTouch('tap', 'click') + ' the one hiding it', () => stopped, () => { if (opts.onStart) opts.onStart(); if (opts.onScore) opts.onScore(0); start(); }); });

  const say = text => { if (text !== said) { said = text; if (opts.onRound) opts.onRound(round, text); } };
  const to = ph => { phase = ph; t = 0; };
  const start = () => {                                                           // a new round: everything on show again
    round++; swapMs = swapTime(rec.speed, round); p = plan(rec); step = 0; guess = -1; askedAt = 0; took = -1; told = false; cups = p.under.map((under, i) => ({ at: i, under, lift: 1 }));
    to('show'); say('Watch ' + aim); playSfx('pickup', .4);
  };

  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return;
    const d = dens.k(w, h); if (w === vw && h === vh && d === dpr) return;
    vw = w; vh = h; dpr = d; cv.width = back.width = Math.round(w * d); cv.height = back.height = Math.round(h * d);
    const top = Math.max(0, opts.top || 0) + 8, bottom = h * .93; chip = Math.max(30, Math.min(44, h * .07));
    const y0 = top + chip * 2.3, room = bottom - y0, wide = Math.min(w * .96, 900);
    // one row or two, whichever makes bigger cups; every row needs room for its cups held up
    const size = rows => Math.min(wide / Math.ceil(n / rows) * .86, room / (rows * 2.06) * CW / CH, 170), rows = size(2) > size(1) * 1.12 ? 2 : 1;
    cw = size(rows); ch = cw * CH / CW;
    const used = rows * 2.06 * ch, base = bottom - (room - used) * (rows > 1 ? .4 : .5), cols = Math.ceil(n / rows), cell = Math.min(wide / cols, cw * 1.45); spots = [];
    for (let r = 0, i = 0; r < rows; r++) { const m = Math.min(cols, n - i); for (let c = 0; c < m; c++, i++) spots.push({ x: w / 2 + (c - (m - 1) / 2) * cell, y: base - (rows - 1 - r) * ch * 2.06 }); }
    const b = back.getContext('2d'); b.setTransform(d, 0, 0, d, 0, 0); b.imageSmoothingQuality = 'high'; b.fillStyle = BG[1]; b.fillRect(0, 0, w, h);
    if (table) { const s = Math.max(w / table.naturalWidth, h / table.naturalHeight), iw = table.naturalWidth * s, ih = table.naturalHeight * s; b.drawImage(table, (w - iw) / 2, (h - ih) * .75, iw, ih); behindTable(b, scene, table, TABLES.shell, (w - iw) / 2, (h - ih) * .75, s * table.naturalWidth / 1024, w); }
    cupC = canvas(cw * d, ch * d); if (cupPic) { const c = cupC.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(cupPic, 0, 0, cupC.width, cupC.height); }
    objs = Array.from({ length: rec.wrong + 1 }, (_, k) => objectPic(cw * .62 * d, kindOf(rec, k), kindTex(rec, k), pics[k]));   // each object, drawn once
  };

  /* ---- guessing: tap a cup, or its number (counted left to right, top row first) */
  const pick = place => {
    if (phase !== 'guess' || place < 0 || place >= n) return;
    took = performance.now() - askedAt; guess = cups.findIndex(c => c.at === place); hot = -1; cv.style.cursor = ''; to('lift'); playSfx('pickup', .5); say('');
  };
  const cupAt = e => {
    const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = -1, d = 1e9;
    spots.forEach((s, i) => { const dx = Math.abs(x - s.x), dy = Math.abs(y - (s.y - ch / 2)); if (dx < cw * .62 && dy < ch * .68 && dx < d) { d = dx; best = i; } });
    return best;
  };
  const down = e => { if (e.pointerType === 'mouse' && e.button) return; e.preventDefault(); pick(cupAt(e)); };
  const move = e => { if (e.pointerType !== 'mouse') return; hot = phase === 'guess' ? cupAt(e) : -1; cv.style.cursor = hot < 0 ? '' : 'pointer'; };
  const key = e => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest('input,textarea'))) return; if (/^[1-9]$/.test(e.key) && phase === 'guess') { e.preventDefault(); pick(+e.key - 1); } };
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); addEventListener('keydown', key);

  const ease = v => v < .5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2, clamp = v => Math.max(0, Math.min(1, v));
  const judge = () => {
    const c = cups[guess], s = spots[c.at]; wasRight = c.under === 0; told = true;
    if (wasRight) { const won = RIGHT + bonusAt(took); right++; points += won; playSfx('nice', .6); fx.push({ x: s.x, y: s.y - ch * 1.1, text: '+' + won, col: '#8dffb0', age: 0 }); say('Right!'); }
    else { const lost = Math.min(points, WRONG); points -= lost; playSfx('wrong', .55); fx.push({ x: s.x, y: s.y - ch * 1.1, text: lost ? '\u2212' + lost : 'Wrong!', col: '#ff9a9a', age: 0 }); say('Wrong cup'); }
    if (opts.onScore) opts.onScore(points); if (opts.onGuess) opts.onGuess(right, wasRight);
  };
  const tick = dt => {
    t += dt;
    if (phase === 'show' && t >= SHOW_MS) { to('down'); say('Keep your eye on it'); }
    else if (phase === 'down') { const v = clamp(t / DROP_MS); cups.forEach(c => { c.lift = 1 - v * v; }); if (v === 1) { playSfx('drop', .5); to('wait'); } }
    else if (phase === 'wait' && t >= WAIT_MS) { to('mix'); playSfx('whoosh', .2); }
    else if (phase === 'mix' && t >= swapMs) {
      p.swaps[step].forEach(([a, b]) => { const A = cups.find(c => c.at === a), B = cups.find(c => c.at === b); A.at = b; B.at = a; });
      t -= swapMs; step++;
      if (step < p.swaps.length) playSfx('whoosh', .2); else { to('guess'); askedAt = performance.now(); say('Which cup? Tap it'); }
    }
    else if (phase === 'lift') { cups[guess].lift = ease(clamp(t / LIFT_MS)); if (!told && t >= LIFT_MS * .7) judge(); if (t >= LIFT_MS + (wasRight ? 250 : TELL_MS)) to('all'); }
    else if (phase === 'all') {                                                    // then all of them, so the player sees where it was
      cups.forEach((c, i) => { if (i !== guess) c.lift = ease(clamp(t / LIFT_MS)); });
      if (t >= REST_MS) { if (round < rec.rounds) start(); else { to('over'); playSfx('win', .6); } }
    }
    else if (phase === 'over' && t >= 900) { phase = 'done'; if (opts.onOver) opts.onOver(points, right); }
  };
  const where = c => {                                                            // a cup's spot now; two trading places pass on either side of the line between them
    const s = spots[c.at]; if (phase !== 'mix') return s;
    const pair = p.swaps[step].find(q => q.includes(c.at)); if (!pair) return s;
    const first = pair[0] === c.at, e = spots[first ? pair[1] : pair[0]], v = ease(clamp(t / swapMs)), dx = e.x - s.x, dy = e.y - s.y, len = Math.hypot(dx, dy) || 1, a = Math.sin(Math.PI * v) * ch * .42;
    return { x: s.x + dx * v - dy / len * a, y: s.y + dy * v + dx / len * a };     // the two go opposite ways, so their curves are on opposite sides
  };
  const frame = now => {
    if (stopped) return;
    dens.frame(now); layout();
    const dt = Math.min(50, last ? now - last : 16); last = now;                  // a late frame slows the shuffle down rather than skipping part of it
    if (vw && phase !== 'load') tick(dt);
    if (stopped) return;
    if (vw) draw(now, dt);
    if (phase !== 'done') raf = requestAnimationFrame(frame);
  };
  const outlined = (s, x, y, size, col) => { g.font = `900 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = size * .24; g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,10,34,.85)'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); };
  const draw = (now, dt) => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(back, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingQuality = 'high';
    if (phase === 'load') { outlined('Loading\u2026', vw / 2, vh / 2, 30, '#fff'); return; }
    const os = cw * .62, pop = phase === 'show' ? ease(clamp(t / 260)) : 1;
    cups.map(c => ({ c, s: where(c) })).sort((a, b) => a.s.y - b.s.y).forEach(({ c, s }) => {   // the nearer ones over the farther ones
      const up = c.lift * ch * .98, open = c.lift > .01, w = cw * (.5 - c.lift * .08);
      g.fillStyle = `rgba(0,0,0,${.34 - c.lift * .14})`; g.beginPath(); g.ellipse(s.x, s.y - ch * .02, w, cw * .1, 0, 0, 7); g.fill();
      if (open && c.under != null) {
        const beat = c.under === 0 && (phase === 'show' || phase === 'all') ? 1 + Math.sin(now / 130) * .05 : 1, z = os * pop * beat;
        if (c.under === 0 && (phase === 'show' || phase === 'all')) { const f = g.createRadialGradient(s.x, s.y - os * .5, 0, s.x, s.y - os * .5, os * 1.05); f.addColorStop(0, 'rgba(255,226,120,.75)'); f.addColorStop(1, 'rgba(255,226,120,0)'); g.fillStyle = f; g.fillRect(s.x - os * 1.1, s.y - os * 1.6, os * 2.2, os * 2.2); }   // the one to follow glows
        g.drawImage(objs[c.under], s.x - z / 2, s.y - z * .97, z, z);
      }
      const h = phase === 'guess' && hot === c.at ? ch * .05 : 0; g.drawImage(cupC, s.x - cw / 2, s.y - ch - up - h, cw, ch);
    });
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i], v = (f.age += dt) / 1100; if (v >= 1) { fx.splice(i, 1); continue; } g.globalAlpha = 1 - v * v; outlined(f.text, f.x, Math.max(chip * 3.4 + (opts.top || 0), f.y) - v * 26, Math.max(26, cw * .34), f.col); g.globalAlpha = 1; }
    // the chip: the round, then what to do (with the object to follow while it's on show)
    const y = Math.max(0, opts.top || 0) + 8, a = 'Round ' + Math.max(1, Math.min(round, rec.rounds)) + ' of ' + rec.rounds, txt = phase === 'show' ? 'Follow ' + aim : phase === 'guess' ? 'Where\u2019s ' + aim + '?' : phase === 'lift' || phase === 'all' ? (told ? (wasRight ? 'Found in ' + (tenths(took) / 10).toFixed(1) + 's!' : 'It was over here') : '') : phase === 'over' || phase === 'done' ? overText(rec, right) : phase === 'count' ? '' : 'Watch closely\u2026';
    let fs = chip * .46; g.font = `800 ${fs}px system-ui, sans-serif`; const ms = took >= 0 ? took : askedAt ? performance.now() - askedAt : -1, tw = g.measureText(a).width + 28, cw2 = ms < 0 ? 0 : g.measureText('00.0s  +100').width + 28, x0 = vw / 2 - (tw + (cw2 && cw2 + 8)) / 2; g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillStyle = 'rgba(30,14,48,.82)'; g.beginPath(); g.roundRect(x0, y, tw, chip * .8, chip * .4); g.fill(); g.fillStyle = '#ffe58a'; g.fillText(a, x0 + tw / 2, y + chip * .42);
    if (cw2) {                                                                    // the timer, and the bonus a right guess gets now
      const x = x0 + tw + 8, b = bonusAt(ms); g.fillStyle = 'rgba(30,14,48,.82)'; g.beginPath(); g.roundRect(x, y, cw2, chip * .8, chip * .4); g.fill();
      g.textAlign = 'left'; g.fillStyle = '#fff'; g.fillText((tenths(ms) / 10).toFixed(1) + 's', x + 14, y + chip * .42); g.textAlign = 'right'; g.fillStyle = b > 50 ? '#8dffb0' : b ? '#ffd23f' : '#b9a9c9'; g.fillText('+' + b, x + cw2 - 14, y + chip * .42);
    }
    if (txt) { let z = chip * .72; g.font = `900 ${z}px system-ui, sans-serif`; z = Math.min(z, z * (vw * .92) / g.measureText(txt).width); outlined(txt, vw / 2, y + chip * 1.45, z, '#fff'); }
  };
  raf = requestAnimationFrame(frame);
  if (window.__pxTest) cv.shState = () => { const b = cv.getBoundingClientRect(); return { phase, round, swapMs, points, right, took, step, steps: p ? p.swaps.length : 0, cw, spots, plan: p && p.at, cups: cups.map(c => ({ at: c.at, under: c.under, lift: c.lift, page: spots[c.at] && [b.left + spots[c.at].x, b.top + spots[c.at].y - ch / 2] })) }; };
  return { stop: () => { stopped = true; cancelAnimationFrame(raf); cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); removeEventListener('keydown', key); cv.remove(); } };
}
