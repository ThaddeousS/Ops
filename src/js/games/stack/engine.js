// Stack, a reflex game made in the creator: the old built-in Stack minigame (removed) with its settings chosen by the
// maker. A block slides across over the tower; a tap (or Space / Enter) drops it, and the part hanging over the
// block below is sliced off and falls. A miss ends the run; the score is the floors stacked.
// Settings: speed (SPEEDS: the slide speed at the start, how much faster each floor makes it, and its top speed),
// the starting width (WIDTHS), the block colours (PALETTES) and how many of them the blocks rotate through (COUNT).
// Use Images (Premium, games/faces.js): useImgs plus img<k> / imgBy<k> per colour, as in Match; a block whose
// colour has a picture shows a strip of it (cover-cropped to the starting block, so a sliced block keeps its part).
// Record: { id, mode: 'stack', speed, width, colors, count, useImgs, img0..img6, imgBy0..6, updated, name, level: [], player: {} }.
// tidyStack(rec) clamps a record.
import { showWhile } from '../art.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { playSfx } from '../sfx.js';
import { rampAt } from '../ramp.js';
import { canvasDensity } from '../density.js';
import { countdown, onTouch } from '../countdown.js';
export const SPEEDS = [
  { id: 'slow', name: 'Slow', v0: 110, dv: 8, max: 320 },
  { id: 'normal', name: 'Normal', v0: 150, dv: 12, max: 430 },                    // the built-in game's speeds
  { id: 'fast', name: 'Fast', v0: 210, dv: 15, max: 520 },
  { id: 'crazy', name: 'Crazy', v0: 280, dv: 18, max: 620 }
];
export const WIDTHS = [
  { id: 'narrow', name: 'Narrow', f: .3, max: 140 },
  { id: 'medium', name: 'Medium', f: .5, max: 220 },                              // the built-in game's width
  { id: 'wide', name: 'Wide', f: .7, max: 300 }
];
// colours from the bottom of the tower up: block i is colour i % count
export const PALETTES = [
  { id: 'rainbow', name: 'Rainbow', c: ['#4dabf7', '#9775fa', '#f06595', '#ff6b6b', '#ffa94d', '#ffd43b', '#51cf66'] },
  { id: 'sunset', name: 'Sunset', c: ['#ffd23f', '#ffa94d', '#ff7a5c', '#ff5c8a', '#c86bfa', '#8f5cf7', '#ffe08a'] },
  { id: 'ocean', name: 'Ocean', c: ['#b8f2ff', '#6fdcf0', '#3bb4ff', '#3d7cf0', '#5b5bd6', '#2ec4b6', '#9ad0ff'] },
  { id: 'candy', name: 'Candy', c: ['#ffb3d9', '#ffd6a5', '#fdffb6', '#caffbf', '#9bf6ff', '#bdb2ff', '#ffc6ff'] },
  { id: 'forest', name: 'Forest', c: ['#7a5230', '#a0743c', '#6fa23a', '#3f8f3f', '#2f6e4a', '#c9a46b', '#94c973'] },
  { id: 'neon', name: 'Neon', c: ['#39ff14', '#00f0ff', '#ff00e6', '#fff200', '#ff6b00', '#7b61ff', '#ff3864'] },
  { id: 'mono', name: 'Mono', c: ['#f4f4f8', '#c9cbd6', '#9a9db0', '#6e7287', '#4a4e63', '#dcdde4', '#83869a'] }
];
export const COUNT = { min: 2, max: 7, def: 5 };
export const BG = ['#1a1f4d', '#7b3fa0'];                                         // the built-in game's card colours
const BH = 30;
const pick = (list, id) => list.find(x => x.id === id) || list[1] || list[0];
export const speedOf = id => pick(SPEEDS, id);
export const widthOf = id => pick(WIDTHS, id);
export const paletteOf = id => PALETTES.find(x => x.id === id) || PALETTES[0];
export const countOf = v => { const n = Math.round(+v); return n >= COUNT.min && n <= COUNT.max ? n : COUNT.def; };
export const blockColour = (pal, i, count = COUNT.max) => pal.c[i % count];
export function tidyStack(rec) {
  rec.speed = speedOf(rec.speed).id; rec.width = widthOf(rec.width).id; rec.colors = paletteOf(rec.colors).id; rec.count = countOf(rec.count); rec.useImgs = rec.useImgs === true;
  for (let k = 0; k < COUNT.max; k++) {
    const id = rec['img' + k], web = typeof id === 'string' && isWebPic(id);
    if (!web && !PICTURES.some(p => p.id === id)) delete rec['img' + k];           // gallery pictures and searched ones only
    const by = rec['imgBy' + k];
    if (web && typeof by === 'string' && by) rec['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete rec['imgBy' + k];
  }
  return rec;
}
// colour k's picture id, or null (images off, or none picked); the web pictures' credits (for the feed text)
export const blockImg = (r, k) => r.useImgs && k < r.count && r['img' + k] ? r['img' + k] : null;
export const imgCredits = r => [...new Set(Array.from({ length: r.count }, (_, k) => blockImg(r, k) && isWebPic(blockImg(r, k)) && r['imgBy' + k]).filter(Boolean))];

// the thumbnail: a tower in the record's colours and width, a block sliding in at the top
export function stackSvg(recIn, uid = '') {
  const rec = tidyStack({ ...recIn }), pal = paletteOf(rec.colors), w0 = widthOf(rec.width).f * 200, id = 'stk' + String(uid).replace(/[^\w-]/g, '') + rec.colors;
  // a colour with a picture: one <symbol> per picture (one copy of it), used by each of its blocks, sliced to fit
  let syms = '';
  for (let k = 0; k < rec.count; k++) { const im = blockImg(rec, k); if (im) syms += `<symbol id="${id}i${k}" viewBox="0 0 960 720" preserveAspectRatio="xMidYMid slice"><image href="${picOf(im).src}" width="960" height="720"/></symbol>`; }
  const offs = [0, -6, 4, -3, 6, -2, 3], ws = [1, .93, .86, .8, .74, .7, .66];
  let t = '';
  for (let i = 0; i < 6; i++) {
    const w = w0 * ws[i], x = 120 - w / 2 + offs[i] * w0 / 120, y = 158 - (i + 1) * 20;
    t += blockImg(rec, i % rec.count) ? `<use href="#${id}i${i % rec.count}" x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="18"/>`
      : `<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="18" rx="3" fill="${blockColour(pal, i, rec.count)}"/>`;
  }
  const wt = w0 * .64;
  t += `<rect x="${(200 - wt).toFixed(1)}" y="18" width="${wt.toFixed(1)}" height="18" rx="3" fill="#fff" opacity=".92"/>` +
       `<path d="M${(194 - wt).toFixed(1)} 27h-16m6-6-6 6 6 6" stroke="#fff" stroke-opacity=".7" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${BG[0]}"/><stop offset="1" stop-color="${BG[1]}"/></linearGradient>${syms}</defs><rect width="240" height="180" fill="url(#${id})"/>${t}</svg>`;
}

// playStack(parent, rec, opts) -> { stop, drop }. opts: onStart(), onScore(floors), onOver(floors), keys (listen for
// Space / Enter itself; the feed passes drops in through ctx.onSpace instead).
export function playStack(parent, recIn, opts = {}) {
  const rec = tidyStack({ ...recIn }), sp = speedOf(rec.speed), wd = widthOf(rec.width), pal = paletteOf(rec.colors);
  parent.textContent = '';
  const cv = document.createElement('canvas'); cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  parent.appendChild(cv);
  const W = parent.clientWidth, H = parent.clientHeight, g = cv.getContext('2d'), dens = canvasDensity();   // dens: device px per CSS px, lowered when frames run slow (density.js)
  const size = () => { const dpr = dens.k(W, H); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size();
  const col = i => blockColour(pal, i, rec.count);
  // the colours' pictures: drawn once decoded (a block shows its colour if one fails)
  const pics = [], crops = [], need = [];
  for (let k = 0; k < rec.count; k++) { const id = blockImg(rec, k); if (id) need.push(picImg(id).then(im => { pics[k] = im; }, () => {})); }
  let raf = 0, alive = true, going = false, blocks, cur, chips = [], cam = 0, last = performance.now(), speed, base, level = 0;
  let t0 = performance.now();                                                    // the run's start: it speeds up with time (ramp.js)
  const bw = Math.min(W * wd.f, wd.max);
  blocks = [{ x: (W - bw) / 2, w: bw, o: 0 }];                                    // o: how far into its picture strip the block's left edge is
  const crop = im => {                                                           // the picture cover-cropped to the starting block's shape
    const a = bw / (BH - 2), ia = im.width / im.height;
    return ia > a ? { sx: (im.width - im.height * a) / 2, sy: 0, sw: im.height * a, sh: im.height } : { sx: 0, sy: (im.height - im.width / a) / 2, sw: im.width, sh: im.width / a };
  };
  const paint = (i, x, w, y, o) => {                                             // block i (its colour or picture) at x, y; o as above
    const k = i % rec.count, im = pics[k];
    if (!im) { g.fillStyle = col(i); g.fillRect(x, y, w, BH - 2); return; }
    const c = crops[k] || (crops[k] = crop(im)), f = c.sw / bw;
    g.drawImage(im, c.sx + o * f, c.sy, Math.max(.5, w * f), c.sh, x, y, w, BH - 2);
  };
  function spawn() {
    const b = blocks[blocks.length - 1];
    base = Math.min(sp.v0 + level * sp.dv, sp.max);                              // the floor's speed (faster each floor, up to the top speed)
    speed = base * rampAt(performance.now() - t0);
    cur = level % 2 ? { x: W - b.w, w: b.w, dir: -1, o: b.o } : { x: 0, w: b.w, dir: 1, o: b.o };
  }
  const stop = () => { alive = false; cancelAnimationFrame(raf); cv.removeEventListener('pointerdown', drop); if (opts.keys) removeEventListener('keydown', onKey); };
  function drop() {
    if (!alive || !going) return;
    const b = blocks[blocks.length - 1], l = Math.max(cur.x, b.x), r = Math.min(cur.x + cur.w, b.x + b.w);
    let nx = l, nw = r - l, no = cur.o + (l - cur.x);
    if (nw <= 0) { stop(); draw(); playSfx('lose', .6); if (opts.onOver) opts.onOver(level); return; }
    playSfx('drop', .7);
    if (Math.abs(cur.x - b.x) < 6) { nx = b.x; nw = b.w; no = b.o; playSfx('perfect', .45); }   // close enough: a perfect drop keeps the width
    else {
      playSfx('slice', .5);
      const lw = cur.w - nw, cx = cur.x < b.x ? cur.x : r;
      chips.push({ x: cx, w: lw, y: H - (blocks.length + 1) * BH, vy: 0, i: blocks.length, o: cur.o + (cx - cur.x) });
    }
    blocks.push({ x: nx, w: nw, o: no }); level++; if (opts.onScore) opts.onScore(level); spawn();
  }
  function onKey(e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); drop(); } }
  function loop(now) {
    if (!alive) return;
    if (dens.frame(now)) size();
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!going) { draw(); raf = requestAnimationFrame(loop); return; }           // loading, or the countdown
    speed = base * rampAt(now - t0);                                             // and 10% faster every 5 s on top (ramp.js)
    cur.x += cur.dir * speed * dt;
    if (cur.x + cur.w > W) { cur.x = W - cur.w; cur.dir = -1; }
    if (cur.x < 0) { cur.x = 0; cur.dir = 1; }
    const camT = Math.max(0, (blocks.length - 5) * BH);
    cam += (camT - cam) * Math.min(1, dt * 6);
    chips.forEach(c => { c.vy += 1400 * dt; c.y += c.vy * dt; });
    chips = chips.filter(c => c.y < H + cam + 100);
    draw(); raf = requestAnimationFrame(loop);
  }
  const bg = g.createLinearGradient(0, 0, W * .6, H); bg.addColorStop(0, BG[0]); bg.addColorStop(1, BG[1]);
  function draw() {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    blocks.forEach((b, i) => paint(i, b.x, b.w, H - (i + 1) * BH + cam, b.o));
    chips.forEach(c => paint(c.i, c.x, c.w, c.y + cam, c.o));
    const cy = H - (blocks.length + 1) * BH + cam;                                // the sliding block: white, or its picture brightened
    if (pics[blocks.length % rec.count]) { paint(blocks.length, cur.x, cur.w, cy, cur.o); g.fillStyle = '#fff'; g.globalAlpha = .3; g.fillRect(cur.x, cy, cur.w, BH - 2); }
    else { g.fillStyle = '#fff'; g.globalAlpha = .92; g.fillRect(cur.x, cy, cur.w, BH - 2); }
    g.globalAlpha = 1;
  }
  spawn();
  cv.addEventListener('pointerdown', drop);
  if (opts.keys) addEventListener('keydown', onKey);
  if (window.__pxTest) cv.stkState = () => ({ level, cur: { ...cur }, top: { ...blocks[blocks.length - 1] }, speed, alive, W, colour: col(level), count: rec.count, pics: pics.map(p => !!p) });
  showWhile(parent, Promise.all(need)).then(() => {
    if (alive) countdown(parent, 'Stack the blocks as high as you can', onTouch('Tap', 'Click or press Space') + ' to drop the sliding block', () => !alive, () => { going = true; t0 = performance.now(); if (opts.onStart) opts.onStart(); });
  });
  raf = requestAnimationFrame(loop);
  return { stop, drop };
}
