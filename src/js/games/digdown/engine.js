// Dig Down, a memory game: the things buried in a board of dirt are shown for a few seconds (logic.js lookMs), treasures to
// find (green) and bombs (red). Then dirt covers them all, and a child with a shovel starts on top: walk
// left and right to pick where to start, then dig left, right or down, one square at a time. There's no way back up.
// Digging up everything good wins (scored on time); digging into a bomb sets it off and loses, and so does getting to the bottom
// row with something good left behind (or out of reach). The clock runs from when the dirt is back to the last find.
// Controls: arrow keys or W A S D (held: keep going); a tap to the left, right or below the child, or a swipe; on top, a
// tap over any column walks there, one under the child digs.
// The child (rec.who, rec.tone) is the platformers' Boy or Girl with a shovel (scripts/make-dig-kids.py; frames: FR).
// Use Images (Premium, games/faces.js): img0..img5, one per ITEMS entry, in place of its art; imgBy<k> a web picture's credit.
// Record: { id, mode: 'digdown', cols, rows, who, tone, useImgs, img0..img5, imgBy0..5, music, updated, name,
//   level: [{ kind: 'good' | 'bad', c, r, s }], player: {} }.
import { bgSvg, scenery } from '../scenery.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { playSfx } from '../sfx.js';
import { canvasDensity } from '../density.js';
import { countdown, onTouch } from '../countdown.js';
import { matImg, matSrc, materialsReady } from '../materials.js';
import { SYM_ART } from '../pairs/pairs-data.js';
import { FRUIT_ART } from '../fruitdrop/fruitdrop-data.js';
import { DIG_ART as ART } from './digdown-data.js';
import { loadPic, showWhile } from '../art.js';
import { ITEMS, countOf, inReach, itemOf, lookMs, tidyBase } from './logic.js';

export const BG = ['#7cc7f2', '#8a5a33'];
const GOOD = '#22c55e', BAD = '#ef4444';
export function tidyDig(r) {
  tidyBase(r); r.useImgs = r.useImgs === true;
  ITEMS.forEach((_, k) => {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id), by = r['imgBy' + k];
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    if (web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  });
  return r;
}
export const itemImg = (r, s) => { const id = r['img' + ITEMS.findIndex(i => i.id === s)]; return r.useImgs && id ? id : null; };
export const kindsUsed = r => ITEMS.filter(i => r.level.some(o => o.s === i.id));
export const treasures = n => n + (n === 1 ? ' treasure' : ' treasures');
export const bombs = n => n + (n === 1 ? ' bomb' : ' bombs');
export const digText = r => treasures(countOf(r, 'good')) + ', ' + bombs(countOf(r, 'bad'));
export const loseText = (why, left) => why === 'bottom' ? 'You reached the bottom with ' + treasures(left) + ' left behind.' : 'You dug up a bomb.';
const artOf = s => ART[s] || SYM_ART[s];                                          // the gem and the crown are the Pairs symbols

/* ---- SVG: icons, the thumbnail and the creator's board */
const FR = { idle: 0, walk: 4, side: 12, down: 18, fall: 24, cheer: 25, ouch: 27, n: 28 };   // the character sheet's frames (make-dig-kids.py FRAMES)
const FEET = 1010 / 1200, TALL = 900 / 1200;                                      // where the soles are in a frame, and the child's height, as shares of the frame's
const skinOf = r => r.who + (r.tone === 'light' ? '' : '_' + r.tone);
const kid = (r, i, x, y, h, flip) => { const a = ART[skinOf(r)], fh = h / TALL, fw = fh * a.w / a.h; return `<g transform="translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}"><svg x="${-fw / 2}" y="${-fh * FEET}" width="${fw}" height="${fh}" viewBox="${a.w * i} 0 ${a.w} ${a.h}"><image href="${a.src}" width="${a.w * FR.n}" height="${a.h}"/></svg></g>`; };   // standing on (x, y)
const thing = (r, s, x, y, w, id) => { const im = itemImg(r, s); return im ? `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${w}" rx="${w * .16}"/></clipPath><image href="${picOf(im).src}" x="${x}" y="${y}" width="${w}" height="${w}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/>` : `<image href="${artOf(s).src || artOf(s)}" x="${x}" y="${y}" width="${w}" height="${w}"/>`; };
const tile = (r, s, x, y, w, id) => `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${w - 3}" rx="${w * .16}" fill="${itemOf(s).k === 'good' ? GOOD : BAD}" fill-opacity=".34" stroke="${itemOf(s).k === 'good' ? GOOD : BAD}" stroke-width="${w * .06}"/>` + thing(r, s, x + w * .12, y + w * .12, w * .76, id);
export const itemIcon = (r, s) => `<svg viewBox="0 0 40 40">${tile(r, s, 0, 0, 40, 'dgi' + s)}</svg>`;
export const characterSvg = (who, tone) => `<svg viewBox="0 0 60 60">${kid({ who, tone }, FR.idle, 27, 98, 94)}</svg>`;   // head and shoulders, and the shovel's grip
const soil = (id, w) => `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${w}" height="${w}"><image href="${matSrc('dirt')}" width="${w}" height="${w}"/></pattern>`;
export const digIcon = (r, id) => `<defs>${soil(id + 's', 16)}</defs><path d="M0 27H40V40H0z" fill="url(#${id}s)"/><path d="M0 26H40V29H0z" fill="#5fae4b"/><path d="M21 26H35V40H21z" fill="#3a2213"/>${thing(r, (r.level.find(o => o.kind === 'good') || { s: 'chest' }).s, 22, 27, 12, id + 'c')}${kid(r, FR.down + 2, 12, 27, 26)}`;
// the thumbnail: a hole being dug. It doesn't show where a game's things are, that's for players to remember
export function digSvg(recIn, uid = '') {
  const r = tidyDig({ ...recIn }), id = 'dg' + String(uid + (recIn.id || '')).replace(/[^\w-]/g, ''), of = k => { const l = kindsUsed(r).filter(i => i.k === k).map(i => i.id); return l.length ? l : ITEMS.filter(i => i.k === k).map(i => i.id); }, g = of('good'), b = of('bad'), C = 40, X = 0, Y = 60;
  const dug = [[2, 0], [2, 1], [3, 1]], at = [[4, 1, g[0]], [1, 1, b[0]], [3, 2, b[1 % b.length]], [0, 2, g[1 % g.length]], [5, 0, b[2 % b.length]], [5, 2, g[2 % g.length]]];
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs>${soil(id + 's', 40)}</defs>${bgSvg(r, 0, -90, 240, 154) || `<image href="${FRUIT_ART.backdrop.src}" width="240" height="100" preserveAspectRatio="xMidYMin slice"/>`}<rect y="${Y}" width="240" height="120" fill="url(#${id}s)"/><path d="M0 ${Y - 3}H240V${Y + 5}H0z" fill="#5fae4b"/>`
    + dug.map(([c, q]) => `<rect x="${X + c * C}" y="${Y + q * C - (q ? 0 : 3)}" width="${C}" height="${C + (q ? 0 : 3)}" fill="#3a2213"/>`).join('')
    + at.map(([c, q, s], i) => tile(r, s, X + c * C + 5, Y + q * C + 5, C - 10, id + i)).join('') + kid(r, FR.side + 2, X + 3.42 * C, Y + 2 * C - 1, 37) + '</svg>';
}
// the creator's board: every thing where it is, over dirt; squares and their things are <rect data-c data-r>
export function boardSvg(r) {
  const C = 40, w = r.cols * C, h = r.rows * C, big = Math.max(w + 12, (h + 66) * 1.4);   // big: the background picture's width
  return `<svg viewBox="-6 -54 ${w + 12} ${h + 66}" xmlns="http://www.w3.org/2000/svg"><defs>${soil('dgs', 40)}</defs>${bgSvg(r, w / 2 - big / 2, -54 - big * .3, big, big * .64)}<rect x="-400" y="0" width="${w + 800}" height="${h + 400}" fill="url(#dgs)"/><rect x="-400" y="-4" width="${w + 800}" height="7" fill="#5fae4b"/><rect width="${w}" height="${h}" fill="#3a2213" fill-opacity=".55"/>`
    + kid(r, FR.idle, w / 2, -3, 46) + r.level.map((o, i) => tile(r, o.s, o.c * C + 2, o.r * C + 2, C - 4, 'dgb' + i)).join('')
    + Array.from({ length: r.cols * r.rows }, (_, i) => `<rect class="dgcell" data-c="${i % r.cols}" data-r="${i / r.cols | 0}" x="${i % r.cols * C + 1}" y="${(i / r.cols | 0) * C + 1}" width="${C - 2}" height="${C - 2}" rx="5" fill="#fff" fill-opacity="0" stroke="#fff" stroke-opacity=".28" stroke-dasharray="4 4"/>`).join('') + '</svg>';
}

/* -------------------------------------------------------------------- play */
const OPEN_MS = 450, COVER_MS = 800, DIG_MS = 400, BREAK = .56, WALK_MS = 190, FALL_MS = 190, WON_MS = 1500, LOST_MS = 1900, BOOM_MS = 700;   // BREAK: the share of a dig after which the square is open; BOOM_MS: the explosion, before the dirt goes thin
const DIRS = { l: [-1, 0], r: [1, 0], d: [0, 1] }, SWIPE = 26;
// playDig(parent, rec, opts) -> { stop }. opts: top (keep clear of a score bar), onStart(), onLook(), onTick(ms),
// onFound(n, total), onWin(ms), onLose(why, left) (why: 'bomb' or 'bottom'), onFail(text) (nothing to find: it never starts).
export function playDig(parent, recIn, opts = {}) {
  const rec = tidyDig({ ...recIn, level: (recIn.level || []).slice() }), { cols, rows } = rec, total = countOf(rec, 'good');
  parent.textContent = '';
  const host = document.createElement('div'); host.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden'; parent.appendChild(host);
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), back = document.createElement('canvas'), dirt = document.createElement('canvas');
  cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:pointer';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Dig Down: a board of ' + cols + ' by ' + rows + ' squares of dirt with ' + treasures(total) + ' and ' + bombs(countOf(rec, 'bad')));
  host.appendChild(cv);
  let vw = 0, vh = 0, dpr = 1, C = 40, X = 0, Y = 0, chip = 34, stopped = false, raf = 0, last = 0, phase = 'load', t = 0, ms = 0;
  let c = Math.floor((cols - 1) / 2), r = -1, face = 1, act = null, next = null, goal = null, boom = null, found = 0, why = '', cover = 1, stepped = 0;   // act: { kind: walk | dig | fall, d, t, dur, c0, r0, hit }; goal: the column a tap on top walks to; boom: { x, y, age } the bomb that went off
  const at = new Map(rec.level.map(o => [o.c + ',' + o.r, { ...o, got: false }])), dug = new Set(), key = (a, b) => a + ',' + b, held = [], bits = [], fx = [], pics = {}, dens = canvasDensity();
  const left = () => [...at.values()].filter(o => o.kind === 'good' && !o.got), to = ph => { phase = ph; t = 0; };
  let sheet = null, sky = null;
  const scene = scenery(rec);
  showWhile(host, Promise.all([scene.ready, materialsReady(), loadPic(ART[skinOf(rec)].src).then(im => { sheet = im; }), loadPic(FRUIT_ART.backdrop.src).then(im => { sky = im; }),
    ...kindsUsed(rec).map(({ id }) => { const w = itemImg(rec, id), art = () => loadPic(artOf(id).src || artOf(id)).then(im => { pics[id] = im; }); return w ? picImg(w).then(im => { pics[id] = im; im.isPic = true; }, art) : art(); })])).then(() => {
    if (stopped) return;
    vw = 0; phase = 'count';
    if (!total) { if (opts.onFail) opts.onFail('Nothing to find yet: bury a treasure first.'); return; }
    countdown(host, 'Find ' + (total === 1 ? 'the treasure' : 'all ' + treasures(total)), 'Remember what\u2019s where, then dig. ' + onTouch('Tap beside or below the digger, or swipe', 'Arrow keys, or click beside or below the digger') + '. You can\u2019t go back up', () => stopped,
      () => { to('open'); playSfx('whoosh', .4); if (opts.onLook) opts.onLook(); });
  });

  const layout = () => {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    const d = dens.k(w, h); if (w === vw && h === vh && d === dpr) return;
    vw = w; vh = h; dpr = d; cv.width = back.width = Math.round(w * d); cv.height = back.height = Math.round(h * d);
    const top = Math.max(0, opts.top || 0) + 8; chip = Math.max(28, Math.min(42, h * .055));
    C = Math.min((w - 12) / cols, (h - top - chip * 2.1) / (rows + 1.45), 112);    // over the board: room for the child; under it: the bottom
    X = (w - cols * C) / 2; const spare = h - top - chip * 2.1 - (rows + 1.45) * C; Y = top + chip * 2.1 + C * 1.05 + Math.max(0, spare * .45);
    const b = back.getContext('2d'); b.setTransform(d, 0, 0, d, 0, 0); b.imageSmoothingQuality = 'high'; b.fillStyle = BG[0]; b.fillRect(0, 0, w, h);
    const tex = (q, id, size) => { const p = q.createPattern(matImg(id), 'repeat'), k = size / matImg(id).naturalWidth; p.setTransform(new DOMMatrix([k, 0, 0, k, X, Y])); return p; };
    if (!scene.draw(b, 0, 0, w, Y + 2) && sky) {                                                                      // the hills, and their mirror image to either side of them on a wide screen
      const ih = Y * 1.4, iw = ih * sky.naturalWidth / sky.naturalHeight, side = Math.ceil((w / iw - 1) / 2);
      for (let i = -side; i <= side; i++) { b.save(); b.translate(w / 2 + i * iw, Y + 2 - ih * .74); if (i % 2) b.scale(-1, 1); b.drawImage(sky, -iw / 2 - .5, 0, iw + 1, ih); b.restore(); }
    }
    if (!sheet) return;
    b.fillStyle = tex(b, 'dirt', C); b.fillRect(0, Y, w, h - Y); b.fillStyle = 'rgba(40,20,6,.42)'; b.fillRect(0, Y, w, h - Y);   // the ground around the board: darker, not for digging
    b.fillStyle = tex(b, 'stone', C); b.fillRect(0, Y + rows * C, w, h);                                                          // and rock under it
    b.fillStyle = 'rgba(20,12,8,.25)'; b.fillRect(0, Y + rows * C, w, h);
    b.fillStyle = tex(b, 'dirt', C); b.fillRect(X, Y, cols * C, rows * C); b.fillStyle = 'rgba(34,17,6,.74)'; b.fillRect(X, Y, cols * C, rows * C);   // the board when it's dug out
    b.strokeStyle = 'rgba(255,255,255,.07)'; b.lineWidth = 1; for (let i = 0; i <= cols; i++) { b.beginPath(); b.moveTo(X + i * C, Y); b.lineTo(X + i * C, Y + rows * C); b.stroke(); } for (let i = 1; i <= rows; i++) { b.beginPath(); b.moveTo(X, Y + i * C); b.lineTo(X + cols * C, Y + i * C); b.stroke(); }
    b.strokeStyle = '#2a1508'; b.lineWidth = 4; b.strokeRect(X - 2, Y, cols * C + 4, rows * C + 2);
    b.fillStyle = tex(b, 'grass', C * .8); b.fillRect(0, Y - 3, X, C * .16 + 3); b.fillRect(X + cols * C, Y - 3, w, C * .16 + 3);
    // the dirt to dig through, drawn once; each square is a part of it
    dirt.width = Math.ceil(cols * C * d); dirt.height = Math.ceil((rows * C + 4) * d); const q = dirt.getContext('2d'); q.setTransform(d, 0, 0, d, 0, 4 * d); q.save(); q.translate(-X, -Y); q.fillStyle = tex(q, 'dirt', C); q.fillRect(X, Y, cols * C, rows * C); q.restore();
    for (let i = 0; i < cols * rows; i++) {
      const x = i % cols * C, y = (i / cols | 0) * C; q.strokeStyle = 'rgba(48,22,4,.5)'; q.lineWidth = 1.5; q.strokeRect(x + .75, y + .75, C - 1.5, C - 1.5);
      q.fillStyle = 'rgba(255,226,170,.2)'; q.fillRect(x + 2, y + 2, C - 4, 2.5); q.fillStyle = 'rgba(48,22,4,.22)'; q.fillRect(x + 2, y + C - 4.5, C - 4, 2.5);
    }
    q.save(); q.translate(-X, -Y); q.fillStyle = tex(q, 'grass', C * .8); q.fillRect(X, Y - 3, cols * C, C * .16 + 3); q.restore();
  };

  /* ---- moving and digging, one square at a time */
  const can = d => { const [dx, dy] = DIRS[d], nc = c + dx, nr = r + dy; return nc >= 0 && nc < cols && nr < rows; };
  const begin = d => {
    if (d !== 'd') face = d === 'l' ? -1 : 1;
    if (!can(d)) { if (d === 'd') playSfx('hit_stone', .3); goal = null; return; }
    const [dx, dy] = DIRS[d], open = r + dy < 0 || dug.has(key(c + dx, r + dy));
    act = { kind: open ? 'walk' : 'dig', d, t: 0, dur: open ? WALK_MS : DIG_MS, c0: c, r0: r, hit: false, broke: false };
  };
  const press = d => { if (phase !== 'play') return; goal = null; if (act) next = d; else begin(d); };
  const centre = (a, b) => [X + (a + .5) * C, Y + (b + .5) * C];
  const spray = (x, y, n, col, up) => { for (let i = 0; i < n; i++) bits.push({ x, y, vx: (Math.random() - .5) * C * 6 - face * (up ? C * 1.4 : 0), vy: -Math.random() * C * (up ? 6 : 3), s: C * (.05 + Math.random() * .09), a: Math.random() * 6, col: col[i % col.length], age: 0 }); };
  const DIRT = ['#8a5a33', '#6b4022', '#a8713f', '#54301a'];
  const lose = w => { why = w; to('lost'); act = null; next = goal = null; };
  const opened = (a, b) => {                                                       // a square has just been dug out
    dug.add(key(a, b)); const o = at.get(key(a, b)), [x, y] = centre(a, b); spray(x, y, 12, DIRT); if (!o) return;
    if (o.kind === 'bad') { o.off = true; boom = { x, y, age: 0 }; spray(x, y, 26, ['#ffd23f', '#f97316', '#fff', '#3f3f46'], true); spray(x, y, 22, DIRT, true); playSfx('explode', .8); lose('bomb'); return; }
    o.got = true; found++; fx.push({ o, x, y, age: 0 }); spray(x, y, 12, ['#ffe58a', '#fff', '#8dffb0'], true); playSfx(o.s === 'coins' || o.s === 'chest' ? 'coin' : o.s === 'crown' ? 'crown' : 'gem', .55, 1 + found * .03);
    if (opts.onFound) opts.onFound(found, total);
    if (found === total) { if (opts.onTick) opts.onTick(ms); to('won'); next = goal = null; playSfx('win', .6); }
  };
  const finish = () => {                                                           // the step is over: where that leaves the child, and what's next
    const a = act; act = null;
    if (a.kind === 'dig') { act = { kind: a.d === 'd' ? 'fall' : 'walk', d: a.d, t: 0, dur: a.d === 'd' ? FALL_MS : WALK_MS, c0: c, r0: r }; return; }
    c += DIRS[a.d][0]; r += DIRS[a.d][1];
    if (a.kind === 'fall') {
      playSfx('kid_step_0', .25, .8);
      if (phase === 'play' && r === rows - 1 && !inReach(rec, c, r, left())) { playSfx('miss', .5); lose('bottom'); return; }   // the bottom, with something out of reach for good
    }
    if (phase !== 'play') return;
    const d = next || (goal != null && r < 0 && goal !== c ? (goal < c ? 'l' : 'r') : null) || held[held.length - 1]; next = null; if (goal === c) goal = null;
    if (d) begin(d);
  };
  const step = dt => {
    if (!act) return;
    act.t += dt; const v = act.t / act.dur;
    if (act.kind === 'dig') {
      if (!act.hit && v >= .34) { act.hit = true; playSfx('dig', .55); const [x, y] = centre(c, r); spray(x + (act.d === 'd' ? 0 : face * C * .5), y + (act.d === 'd' ? C * .5 : 0), 5, DIRT, true); }
      if (!act.broke && v >= BREAK) { act.broke = true; opened(c + DIRS[act.d][0], r + DIRS[act.d][1]); if (!act) return; }
    } else if (act.kind === 'walk') { stepped += dt; if (!act.hit && v > .4) { act.hit = true; playSfx(Math.random() < .5 ? 'kid_step_0' : 'kid_step_1', .16); } }
    if (v >= 1) { const over = act.t - act.dur; finish(); if (act) act.t = Math.min(over, act.dur * .5); }
  };

  /* ---- input */
  const KEYS = { arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r', arrowdown: 'd', s: 'd' };
  const onKey = e => {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest('input,textarea'))) return;
    const d = KEYS[e.key.toLowerCase()]; if (!d) return;
    const i = held.indexOf(d); if (i >= 0) held.splice(i, 1);
    if (e.type === 'keyup') return;
    if (phase !== 'load' && phase !== 'done') e.preventDefault();
    held.push(d); if (!e.repeat) press(d);
  };
  const blur = () => { held.length = 0; };
  addEventListener('keydown', onKey); addEventListener('keyup', onKey); addEventListener('blur', blur);
  let touch = null;                                                                // { id, x, y, swiped }
  const spot = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * vw / b.width, (e.clientY - b.top) * vh / b.height]; };
  cv.addEventListener('pointerdown', e => { if (touch || e.button > 0) return; const [x, y] = spot(e); touch = { id: e.pointerId, x, y, swiped: false }; try { cv.setPointerCapture(e.pointerId); } catch (err) {} });
  cv.addEventListener('pointermove', e => {
    if (!touch || e.pointerId !== touch.id) return; const [x, y] = spot(e), dx = x - touch.x, dy = y - touch.y; if (Math.hypot(dx, dy) < SWIPE) return;
    if (!touch.swiped) { if (Math.abs(dx) > Math.abs(dy)) press(dx < 0 ? 'l' : 'r'); else if (dy > 0) press('d'); } touch.swiped = true;
  });
  cv.addEventListener('pointerup', e => { if (!touch || e.pointerId !== touch.id) return; const s = touch.swiped; touch = null; if (!s) tap(...spot(e)); });
  cv.addEventListener('pointercancel', () => { touch = null; });
  const tap = (x, y) => {
    if (phase !== 'play') return;
    // while a step is under way the tap is meant from where it ends
    const [ec, er] = act ? [act.c0 + DIRS[act.d][0], act.r0 + DIRS[act.d][1]] : [c, r], [px, py] = centre(ec, er), dx = x - px, dy = y - py;
    if (er < 0) {
      const col = Math.max(0, Math.min(cols - 1, Math.floor((x - X) / C)));
      if (col === ec) { if (y > Y) press('d'); return; }
      if (act) { goal = col; next = null; } else { press(col < ec ? 'l' : 'r'); if (Math.abs(col - ec) > 1) goal = col; }
      return;
    }
    if (Math.max(Math.abs(dx), Math.abs(dy)) < C * .3) return;                    // on the child itself: no direction
    if (Math.abs(dx) > Math.abs(dy)) press(dx < 0 ? 'l' : 'r'); else if (dy > 0) press('d');
  };

  /* ---- time */
  const tick = dt => {
    t += dt;
    if (phase === 'open') { cover = Math.max(0, 1 - t / OPEN_MS); if (t >= OPEN_MS) to('look'); }
    else if (phase === 'look') { if (t >= lookMs(rec)) { to('cover'); playSfx('whoosh', .4, .8); } }
    else if (phase === 'cover') { cover = Math.min(1, t / COVER_MS); if (t >= COVER_MS) { cover = 1; to('play'); playSfx('nice', .4); if (opts.onStart) opts.onStart(); if (opts.onFound) opts.onFound(0, total); if (held.length) begin(held[held.length - 1]); } }
    else if (phase === 'play') { ms += dt; if (opts.onTick) opts.onTick(ms); step(dt); }
    else if (phase === 'won') { step(dt); if (t >= WON_MS) { phase = 'done'; if (opts.onWin) opts.onWin(ms); } }
    else if (phase === 'lost') { const w = boom ? BOOM_MS + 300 : 500; if (t - dt < w && t >= w) playSfx('lose', .6); cover = 1 - .8 * Math.max(0, Math.min(1, (t - w) / 500)); if (t >= LOST_MS + w - 500) { phase = 'done'; if (opts.onLose) opts.onLose(why, left().length); } }   // the dirt goes thin: where everything was
  };
  const frame = now => {
    if (stopped) return;
    dens.frame(now); layout();
    const dt = Math.min(50, last ? now - last : 16); last = now;
    if (vw && phase !== 'load' && phase !== 'count') tick(dt);
    if (stopped) return;
    if (vw) draw(now, dt);
    if (phase !== 'done') raf = requestAnimationFrame(frame);
  };

  /* ---- drawing */
  const pill = (x, y, w, h, col) => { g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, h / 2); g.fillStyle = col; g.fill(); };
  const outlined = (s, x, y, size, col) => { g.font = `900 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = size * .24; g.lineJoin = 'round'; g.strokeStyle = 'rgba(30,14,4,.88)'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); };
  const item = (s, x, y, w) => {
    const im = pics[s]; if (!im) return;
    if (im.isPic) { const k = Math.min(im.naturalWidth, im.naturalHeight); g.save(); g.beginPath(); g.roundRect(x - w / 2, y - w / 2, w, w, w * .16); g.clip(); g.drawImage(im, (im.naturalWidth - k) / 2, (im.naturalHeight - k) / 2, k, k, x - w / 2, y - w / 2, w, w); g.restore(); return; }
    const k = w / Math.max(im.naturalWidth, im.naturalHeight), iw = im.naturalWidth * k, ih = im.naturalHeight * k; g.drawImage(im, x - iw / 2, y - ih / 2, iw, ih);
  };
  const square = (a, b, from) => {                                                 // a square of dirt; from: what a dig has left of it, [side, share gone]
    let x = a * C, y = b * C, w = C, h = C, over = b ? 0 : 4; if (from) { const [d, v] = from; if (d === 'd') { y += C * v; h -= C * v; over = 0; } else { w -= C * v; if (d === 'r') x += C * v; } }
    if (w > .5 && h > .5) g.drawImage(dirt, x * dpr, (y + 4 - over) * dpr, w * dpr, (h + over) * dpr, X + x, Y + y - over, w, h + over);
  };
  const blast = (x, y, u) => {                                                      // the explosion: smoke, a fireball, a shock ring and a flash; u: 0..1
    const e = 1 - (1 - u) ** 3;
    for (let i = 0; i < 9; i++) { const a = i * .7 + .3, d = C * (.35 + .95 * e) * (.75 + (i % 3) * .2); g.globalAlpha = .75 * (1 - u); g.fillStyle = i % 2 ? '#57534e' : '#78716c'; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d - C * .3 * u, C * (.24 + .3 * e), 0, 7); g.fill(); }
    const R = C * (.4 + 1.1 * e), f = g.createRadialGradient(x, y, 0, x, y, R); f.addColorStop(0, '#fff'); f.addColorStop(.3, '#ffe58a'); f.addColorStop(.62, '#f97316'); f.addColorStop(1, 'rgba(220,38,38,0)');
    g.globalAlpha = Math.max(0, 1 - u * 1.5); g.fillStyle = f; g.beginPath(); for (let i = 0; i <= 24; i++) { const a = i * Math.PI / 12, q = R * (i % 2 ? .74 : 1); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill();
    g.globalAlpha = 1 - u; g.strokeStyle = '#fff'; g.lineWidth = C * .1 * (1 - u) + 1; g.beginPath(); g.arc(x, y, C * (.3 + 2.1 * e), 0, 7); g.stroke();
    if (u < .18) { g.globalAlpha = .7 * (1 - u / .18); g.fillStyle = '#fff'; g.fillRect(-C, -C, vw + 2 * C, vh + 2 * C); }
    g.globalAlpha = 1;
  };
  const child = now => {
    const v = act ? Math.min(1, act.t / act.dur) : 0, e = v * v * (3 - 2 * v); let x = c, y = r, f = FR.idle + Math.floor(now / 260) % 4;
    if (act && act.kind === 'dig') { f = (act.d === 'd' ? FR.down : FR.side) + Math.min(5, Math.floor(v * 6)); if (act.d !== 'd') x += face * .2 * Math.sin(Math.PI * Math.min(1, v * 1.25)); }   // leans into the wall
    else if (act && act.kind === 'walk') { x += DIRS[act.d][0] * v; f = FR.walk + Math.floor(stepped / 62) % 8; }
    else if (act) { y += act.d === 'd' ? e * v : 0; f = FR.fall; }
    let hop = 0;
    if ((phase === 'won' || phase === 'done' && !why) && !act) { f = FR.cheer + (Math.floor(now / 190) % 2); hop = Math.abs(Math.sin(now / 121)) * C * .1; }
    if (phase === 'lost' || phase === 'done' && why) f = FR.ouch;
    let turn = 0; if (boom && boom.age < BOOM_MS) { const u = boom.age / BOOM_MS; hop = Math.sin(Math.PI * u) * C * .45; x -= act ? 0 : (Math.sign(boom.x - X - (c + .5) * C) || 0) * .25 * Math.sin(Math.PI * u); turn = -Math.PI * 2 * u * u * (3 - 2 * u); }   // blown head over heels
    const a = ART[skinOf(rec)], fh = C * .93 / TALL, fw = fh * a.w / a.h;
    g.save(); g.translate(X + (x + .5) * C, Y + (y + 1) * C - 2 - hop); if (face < 0) g.scale(-1, 1); if (turn) { g.translate(0, -C * .45); g.rotate(turn); g.translate(0, C * .45); } g.drawImage(sheet, a.w * f, 0, a.w, a.h, -fw / 2, -fh * FEET, fw, fh); g.restore();
  };
  const draw = (now, dt) => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(back, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingQuality = 'high';
    if (phase === 'load') return;
    if (boom) { boom.age += dt; const k = Math.max(0, 1 - boom.age / 500) * C * .14; if (k) g.translate(Math.sin(now * .09) * k, Math.cos(now * .117) * k); }   // the ground shakes
    const over = phase === 'lost' || (phase === 'done' && why);
    // what's buried: seen while the dirt is away, and wherever it has been dug out
    if (phase !== 'count' && (cover < 1 || over)) at.forEach(o => {
      if (o.got || o.off) return; const [x, y] = centre(o.c, o.r), col = o.kind === 'good' ? GOOD : BAD, w = C * .88; g.globalAlpha = .34; g.fillStyle = col; g.beginPath(); g.roundRect(x - w / 2, y - w / 2, w, w, C * .14); g.fill(); g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = Math.max(2, C * .055); g.stroke();
      item(o.s, x, y + (phase === 'look' ? Math.sin(now / 300 + o.c + o.r) * C * .02 : 0), C * .72);
    });
    g.globalAlpha = cover;
    const cut = act && act.kind === 'dig' && !act.broke ? key(c + DIRS[act.d][0], r + DIRS[act.d][1]) : null;
    if (cover > 0) for (let b = 0; b < rows; b++) for (let a = 0; a < cols; a++) { const k = key(a, b); if (!dug.has(k)) square(a, b, k === cut ? [act.d, Math.max(0, Math.min(.6, (act.t / act.dur - .3) * 2.4))] : null); }
    g.globalAlpha = 1;
    dug.forEach(k => {                                                             // the dug squares: a dark edge where dirt still stands
      const [a, b] = k.split(',').map(Number), x = X + a * C, y = Y + b * C; g.fillStyle = 'rgba(24,10,2,' + .5 * cover + ')';
      if (a && !dug.has(key(a - 1, b))) g.fillRect(x, y, 3, C); if (a < cols - 1 && !dug.has(key(a + 1, b))) g.fillRect(x + C - 3, y, 3, C); if (b && !dug.has(key(a, b - 1))) g.fillRect(x, y, C, 5);
    });
    if (phase === 'play' && !act) ['l', 'r', 'd'].forEach(d => {                   // where the child can go from here
      if (!can(d)) return; const [dx, dy] = DIRS[d], [x, y] = centre(c + dx * .82, r + dy * .82), s = C * .13, o = Math.sin(now / 220) * C * .03; g.save(); g.translate(x + dx * o, y + dy * o); g.rotate(Math.atan2(dy, dx)); g.beginPath(); g.moveTo(-s * .5, -s); g.lineTo(s * .6, 0); g.lineTo(-s * .5, s); g.lineCap = g.lineJoin = 'round'; g.lineWidth = C * .13; g.strokeStyle = 'rgba(30,14,4,.7)'; g.stroke(); g.lineWidth = C * .07; g.strokeStyle = '#ffd23f'; g.stroke(); g.restore();
    });
    if (boom) { const f = g.createRadialGradient(boom.x, boom.y, C * .1, boom.x, boom.y, C * 1.15); f.addColorStop(0, 'rgba(12,8,6,.85)'); f.addColorStop(.5, 'rgba(12,8,6,.5)'); f.addColorStop(1, 'rgba(12,8,6,0)'); g.fillStyle = f; g.beginPath(); g.arc(boom.x, boom.y, C * 1.15, 0, 7); g.fill(); }   // scorched earth
    child(now);
    if (boom && boom.age < BOOM_MS) blast(boom.x, boom.y, boom.age / BOOM_MS);
    for (let i = bits.length - 1; i >= 0; i--) { const p = bits[i], s = dt / 1000; p.age += s; if (p.age > .7) { bits.splice(i, 1); continue; } p.vy += C * 22 * s; p.x += p.vx * s; p.y += p.vy * s; g.save(); g.globalAlpha = Math.min(1, (.7 - p.age) * 4); g.translate(p.x, p.y); g.rotate(p.a + p.age * 6); g.fillStyle = p.col; g.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); g.restore(); }
    // the count of treasures (each flies up to it), and what's going on under it
    const y0 = Math.max(0, opts.top || 0) + 8, cy = y0 + chip * .45, a = found + ' / ' + total; g.font = `800 ${chip * .5}px system-ui, sans-serif`; const tw = g.measureText(a).width, w = tw + chip * 1.5; pill(vw / 2, cy, w, chip * .9, 'rgba(48,22,4,.86)');
    const first = rec.level.find(o => o.kind === 'good'); if (first) item(first.s, vw / 2 - w / 2 + chip * .62, cy, chip * .66); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#ffe58a'; g.fillText(a, vw / 2 - w / 2 + chip * 1.08, cy + 1);
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i], v = (f.age += dt) / 750; if (v >= 1) { fx.splice(i, 1); continue; } const u = Math.max(0, (v - .3) / .7), k = u * u, up = Math.min(1, v / .3); item(f.o.s, f.x + (vw / 2 - f.x) * k, f.y - up * C * .25 + (cy - f.y) * k, C * (.72 + .3 * Math.sin(Math.PI * Math.min(1, v * 1.6))) * (1 - k * .55)); }
    const secs = Math.ceil((lookMs(rec) - t) / 1000), txt = phase === 'open' || phase === 'look' ? 'Remember! ' + (phase === 'open' ? Math.ceil(lookMs(rec) / 1000) : Math.max(1, secs)) : phase === 'cover' ? 'Get ready\u2026' : phase === 'won' ? 'You found them all!' : over ? (why === 'bottom' ? treasures(left().length) + ' left behind!' : 'BOOM!') : '';
    if (txt) { let z = chip * .74; g.font = `900 ${z}px system-ui, sans-serif`; z = Math.min(z, z * vw * .9 / g.measureText(txt).width); outlined(txt, vw / 2, y0 + chip * 1.45, z, over ? '#ffb4b4' : '#fff'); }
  };
  raf = requestAnimationFrame(frame);
  if (window.__pxTest) cv.dgState = () => ({ phase, c, r, act: act && act.kind, found, total, ms, why, cover, C, X, Y, vw, vh, dug: [...dug], page: (a, b) => { const q = cv.getBoundingClientRect(), [x, y] = centre(a, b); return [q.left + x, q.top + y]; } });
  return { stop: () => { stopped = true; cancelAnimationFrame(raf); removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); removeEventListener('blur', blur); host.remove(); } };
}
