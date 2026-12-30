// Fruit Drop, a reflex game: fruit falls from the trees and a child carrying a wicker basket on their head runs left and
// right to catch it (rec.who boy or girl, rec.tone their skin: light is the art itself, the others a skin layer over it). One kind is the right one (rec.good): PTS for each. The other kinds (rec.bads of them, bad0..bad4)
// take PTS off when caught, and so does a right one that hits the ground, never below 0; a wrong one on the ground costs nothing. The run lasts TIME_MS (30 s), and rec.count right
// ones fall in it, all of them possible to catch (logic.js plan). Falls get quicker as time passes (ramp.js).
// Controls: the character runs, at its own top speed (rec.run), toward the mouse or a held finger, or with the arrow keys / A and D.
// Use Images (Premium, games/faces.js): img0 is the right fruit's picture, img1..img5 the wrong ones' (round, ringed in
// the fruit's colour), imgBy<k> a web picture's credit.
// Record: { id, mode: 'fruitdrop', speed, run, who, tone, good, count, bads, bad0..bad4, useImgs, img0..img5, imgBy0..5, music, updated, name, level: [], player: {} }.
import { bgOf, bgSvg, scenery } from '../scenery.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { playSfx } from '../sfx.js';
import { rampAt } from '../ramp.js';
import { canvasDensity } from '../density.js';
import { countdown, onTouch } from '../countdown.js';
import { FRUIT_ART as ART } from './fruitdrop-data.js';
import { loadPics } from '../art.js';
import { BADS, FEET, HALF, HANG, PTS, RIM, TIME_MS, W, fruitOf, plan, runOf, tidyBase } from './logic.js';

const MEADOW = .592;                                               // where the meadow starts in the farm picture, as a share of its height

export const BG = ['#7cc7f2', '#5fae4b'];
export function tidyFruit(r) {
  tidyBase(r); r.useImgs = r.useImgs === true;
  for (let k = 0; k <= BADS.max; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id), by = r['imgBy' + k];
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    if (web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  }
  return r;
}
export const kindOf = (r, k) => fruitOf(k ? r['bad' + (k - 1)] : r.good);          // k: 0 the right fruit, 1.. the wrong ones
export const kindImg = (r, k) => r.useImgs && k <= r.bads && r['img' + k] ? r['img' + k] : null;
export const aimText = r => { const im = kindImg(r, 0); return im ? (isWebPic(im) ? 'the picture' : 'the ' + picOf(im).name.toLowerCase() + ' picture') : fruitOf(r.good).many; };
export const overText = (r, got, wrong) => got + ' of ' + r.count + ' caught' + (wrong ? ', ' + wrong + ' wrong' : '') + '.';

/* ---- SVG: icons and thumbnails */
const fruitAt = (f, img, x, y, r, id) => img ? `<clipPath id="${id}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath><image href="${picOf(img).src}" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/><circle cx="${x}" cy="${y}" r="${r * .92}" fill="none" stroke="${f.c}" stroke-width="${r * .16}"/>`
  : `<image href="${ART[f.id].src}" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}"/>`;
export const fruitIcon = (id, img = null) => `<svg viewBox="0 0 40 40">${fruitAt(fruitOf(id), img, 20, 20, 18, 'fdi' + id)}</svg>`;
export const basketSvg = (x, y, w) => `<image href="${ART.basket.src}" x="${x - w / 2}" y="${y}" width="${w}" height="${w * ART.basket.h / ART.basket.w}"/>`;
const layers = r => [r.who, ...(r.tone === 'light' ? [] : [r.who + '_' + r.tone])];   // the art to draw, in order
const figure = (r, i, x, y, w, h) => { const A = ART[r.who]; return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${A.w * i} 0 ${A.w} ${A.h}">${layers(r).map(l => `<image href="${ART[l].src}" width="${A.w * 10}" height="${A.h}"/>`).join('')}</svg>`; };   // frame i
export const characterSvg = (who, tone) => `<svg viewBox="0 0 60 60">${figure({ who, tone }, 8, 1, 0, 60, 101)}</svg>`;   // head and raised hands
export function fruitSvg(recIn, uid = '') {
  const r = tidyFruit({ ...recIn }), id = 'fd' + String(uid + (recIn.id || '')).replace(/[^\w-]/g, ''), f = (k0, x, y, s, i) => { const k = k0 ? 1 + (k0 - 1) % r.bads : 0; return fruitAt(kindOf(r, k), kindImg(r, k), x, y, s, id + i); };
  const tree = (x, y, w) => `<image href="${ART.tree.src}" x="${x - w / 2}" y="${y}" width="${w}" height="${w * ART.tree.h / ART.tree.w}"/>`, run = ART[r.who], rh = 88, rw = rh * run.w / run.h;
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${bgOf(r) ? bgSvg(r, 0, 0, 240, 180 * MEADOW + 1) + `<svg y="${180 * MEADOW}" width="240" height="${180 * (1 - MEADOW)}" viewBox="0 ${1000 * MEADOW} 1000 ${750 * (1 - MEADOW)}"><image href="${ART.backdrop.src}" width="1000" height="1000"/></svg>` : `<image href="${ART.backdrop.src}" width="240" height="180" preserveAspectRatio="xMidYMax slice"/>`}${tree(38, -26, 150)}${tree(202, -26, 150)}${tree(120, -34, 150)}`
    + [[1, 28, 46, 10], [0, 74, 60, 11], [2, 158, 36, 10], [3, 212, 54, 10], [0, 172, 92, 12], [0, 104, 20, 10], [1, 46, 108, 11]].map(([k, x, y, s], i) => f(k, x, y, s, i)).join('')
    + `${figure(r, 2, 120 - rw * .46, 174 - rh * .94, rw, rh)}${f(0, 110, 78, 9, 'a')}${f(0, 127, 77, 9, 'b')}${basketSvg(119, 78, 54)}</svg>`;
}

/* -------------------------------------------------------------------- play */
const HANG_MS = 700, OVER_MS = 1100, WH = 940;                   // HANG_MS: how long a fruit grows and shakes in the tree first; WH: the height of the play area
const FR = 34, KID = 178, STRIDE = 21;                                            // a fruit's radius, a frame's height (feet at .94 of it), units run per frame
const pics = {};
const loadArt = () => loadPics(Object.entries(ART).map(([k, a]) => [k, a.src]), pics);
// playFruit(parent, rec, opts) -> { stop }. opts: top (keep clear of a score bar), onStart(), onScore(points),
// onCatch(right ones caught, their total), onOver(points, caught, wrong).
export function playFruit(parent, recIn, opts = {}) {
  const rec = tidyFruit({ ...recIn }), vmax = runOf(rec.run).v, things = plan(rec).map(o => ({ ...o, hang: o.drop - HANG_MS, y0: HANG - 26 + Math.random() * 40, turn: (Math.random() - .5) * 3, done: 0 }));
  parent.textContent = '';
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), back = document.createElement('canvas');
  cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Fruit Drop: catch only ' + aimText(rec));
  parent.appendChild(cv);
  let vw = 0, vh = 0, dpr = 1, k = 1, ox = 0, oy = 0, stopped = false, count = null, raf = 0, phase = 'load', t0 = 0, playAt = 0, overAt = 0, last = 0, points = 0, got = 0, wrong = 0, flash = 0;
  let x = W / 2, vx = 0, face = 1, step = 0, squash = 0, aim = null, touch = null, keyL = false, keyR = false;   // aim: where the mouse or finger is (units), or null
  const mine = [], pile = [], fx = [], dens = canvasDensity();                    // device px per CSS px, lowered when frames run slow (density.js)
  const scene = scenery(rec);
  Promise.all([scene.ready, loadArt(), ...Array.from({ length: rec.bads + 1 }, (_, i) => { const id = kindImg(rec, i); return id ? picImg(id).then(im => { mine[i] = im; }, () => {}) : null; })])
    .then(() => { if (!stopped) { vw = 0; phase = 'intro'; t0 = performance.now(); count = countdown(parent, 'Catch only ' + aimText(rec), onTouch('Hold where you want to run', 'Move the mouse or press the left and right arrows'), () => stopped); } });   // vw = 0: the background is drawn again, now with its pictures

  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return;
    const d = dens.k(w, h); if (w === vw && h === vh && d === dpr) return;
    vw = w; vh = h; dpr = d; cv.width = back.width = Math.round(w * d); cv.height = back.height = Math.round(h * d);
    const top = Math.max(0, opts.top || 0) + 4, room = Math.max(120, h - top);
    k = Math.min(w / W, room / WH); ox = (w - W * k) / 2; oy = top + (room - WH * k) * .55;
    paintBack();
  };
  // the orchard, drawn once per size: the backdrop (its grass under the feet) and a row of trees as wide as the screen
  const paintBack = () => {
    const c = back.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.imageSmoothingQuality = 'high';
    const f = c.createLinearGradient(0, 0, 0, vh); f.addColorStop(0, BG[0]); f.addColorStop(1, BG[1]); c.fillStyle = f; c.fillRect(0, 0, vw, vh);
    if (phase === 'load' && !pics.tree) return;
    const im = pics.backdrop, tr = pics.tree; if (!im || !im.naturalWidth || !tr.naturalWidth) return;
    const s = Math.max(vw / im.naturalWidth, vh / im.naturalHeight), iw = im.naturalWidth * s, ih = im.naturalHeight * s, line = Math.round(vh * MEADOW), cut = im.naturalHeight * MEADOW;
    if (scene.draw(c, 0, 0, vw, line + 1)) c.drawImage(im, 0, cut, im.naturalWidth, im.naturalHeight - cut, (vw - iw) / 2, line, iw, ih * (1 - MEADOW));   // another background: the farm's meadow stays the floor
    else c.drawImage(im, (vw - iw) / 2, vh - ih, iw, ih);
    const foot = oy + (FEET - 40) * k, tw = 390 * k, tt = tw * tr.naturalHeight / tr.naturalWidth, y0 = oy + (HANG + 80) * k - tt * .68, n = Math.ceil(vw / 2 / (200 * k)) + 1;
    const part = (cx, a, b, y, h) => c.drawImage(tr, 0, a * tr.naturalHeight, tr.naturalWidth, (b - a) * tr.naturalHeight, cx - tw / 2, y, tw, h);   // rows a to b of the tree's picture
    for (const odd of [1, 0]) for (let i = -n; i <= n; i++) if ((Math.abs(i) % 2 === 1) === !!odd) {   // every other one stands a little behind
      const cx = vw / 2 + i * 200 * k, y = foot - (odd ? 22 * k : 0); c.fillStyle = 'rgba(20,60,20,.25)'; c.beginPath(); c.ellipse(cx, y - 3 * k, 74 * k, 13 * k, 0, 0, 7); c.fill();
      const up = y0 - (odd ? 26 * k : 0), cut = up + tt * .82, root = y - tt * .07;   // a tall tree: its crown and its roots as drawn, the trunk between them stretched
      part(cx, .82, .93, cut - 1, root - cut + 2); part(cx, .93, 1, root, tt * .07); part(cx, 0, .82, up, tt * .82);
    }
  };

  /* ---- running: toward the mouse or a held finger; the arrow keys or A / D take over while they're down */
  const where = e => (e.clientX - cv.getBoundingClientRect().left - ox) / k;
  const down = e => { if (e.pointerType === 'mouse') { aim = where(e); return; } if (touch != null) return; e.preventDefault(); touch = e.pointerId; aim = where(e); };
  const move = e => { if (e.pointerType === 'mouse' ? touch == null : e.pointerId === touch) aim = where(e); };
  const up = e => { if (e.pointerId === touch) { touch = null; aim = null; } };
  const key = e => {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest('input,textarea'))) return;
    const on = e.type === 'keydown', c = e.key.toLowerCase();
    if (c === 'arrowleft' || c === 'a') keyL = on; else if (c === 'arrowright' || c === 'd') keyR = on; else return;
    aim = null; e.preventDefault();                                               // the mouse takes over again when it moves
  };
  const blur = () => { keyL = keyR = false; };
  cv.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  addEventListener('keydown', key); addEventListener('keyup', key); addEventListener('blur', blur);

  const clampX = v => Math.max(56, Math.min(W - 56, v));
  const run = dt => {
    const dir = (keyR ? 1 : 0) - (keyL ? 1 : 0), gap = aim == null ? 0 : clampX(aim) - x;
    const want = dir ? dir * vmax : aim == null || Math.abs(gap) < 1 ? 0 : Math.sign(gap) * Math.min(vmax, Math.abs(gap) * 14);   // slowing down as it gets there
    vx += (want - vx) * (1 - Math.exp(-dt / 45)); const was = x; x = clampX(x + vx * dt / 1000); if (x === was) vx = 0;
    if (Math.abs(vx) > 30) { face = vx > 0 ? 1 : -1; step += Math.abs(x - was) / STRIDE; }
  };
  const yAt = (o, t) => { const p = Math.max(0, (t - o.drop) / (o.land - o.drop)); return o.y0 + (RIM - o.y0) * Math.pow(p, 1.5); };   // speeding up as it falls; p = 1 at the basket's rim
  const pop = (tx, ty, text, col) => fx.push({ x: tx, y: ty, text, col, at: performance.now() });
  const lose = () => { const lost = Math.min(points, PTS); points -= lost; return lost; };   // never below 0
  const land = (o, now) => {                                                      // at the basket's height: in it, or past it
    if (Math.abs(o.x - x) > HALF) { o.done = 1; return; }
    o.done = 2; squash = 1; pile.push({ k: o.k, dx: (Math.random() - .5) * 70, a: o.turn }); if (pile.length > 7) pile.shift();
    if (!o.k) { got++; points += PTS; playSfx('coin', .4); pop(o.x, RIM - 40, '+' + PTS, '#fff'); if (opts.onCatch) opts.onCatch(got, rec.count); }
    else { wrong++; const lost = lose(); flash = now; playSfx('wrong', .5); pop(o.x, RIM - 40, lost ? '\u2212' + lost : 'Wrong!', '#ff8a8a'); }
    if (opts.onScore) opts.onScore(points);
  };

  const ground = (o, now) => {                                                    // not caught, and down on the grass: a right one costs points
    o.hit = now; playSfx('drop', .12); if (o.k) return;
    const lost = lose(); playSfx('miss', .4); pop(o.x, FEET - 60, lost ? '\u2212' + lost : 'Missed!', '#ff8a8a'); if (opts.onScore) opts.onScore(points);
  };

  const frame = now => {
    if (stopped) return;
    dens.frame(now); layout();
    const dt = Math.min(50, last ? now - last : 16); last = now;
    if (vw) {
      if (phase === 'intro' && count.over) { phase = 'play'; playAt = now; if (opts.onStart) opts.onStart(); if (opts.onCatch) opts.onCatch(0, rec.count); }
      if (phase !== 'load') run(dt);
      const t = playAt ? now - playAt : count ? -count.left : -1e4;
      if (phase === 'play') {
        things.forEach(o => { if (!o.done && t >= o.land) land(o, now); });
        if (t >= TIME_MS) { phase = 'over'; overAt = now; playSfx('win', .6); }
      }
      if (playAt) things.forEach(o => { if (o.done === 1 && !o.hit && yAt(o, t) >= FEET - 8) ground(o, now); });   // the last ones may come down just after the clock stops: they still count
      squash *= Math.pow(.985, dt);
      draw(now, t);
      if (phase === 'over' && now - overAt > OVER_MS) { phase = 'done'; if (opts.onOver) opts.onOver(points, got, wrong); return; }
    }
    raf = requestAnimationFrame(frame);
  };

  const rr = (a, b, w, h, r) => { g.beginPath(); g.roundRect(a, b, w, h, r); };
  const fruit = (i, a, b, r, turn = 0) => {
    const im = mine[i], f = kindOf(rec, i), p = pics[f.id];
    g.save(); g.translate(a, b); if (turn) g.rotate(turn);
    if (im) { const s = 2 * r / Math.min(im.width, im.height); g.save(); g.beginPath(); g.arc(0, 0, r, 0, 7); g.clip(); g.drawImage(im, -im.width * s / 2, -im.height * s / 2, im.width * s, im.height * s); g.restore(); g.beginPath(); g.arc(0, 0, r * .92, 0, 7); g.lineWidth = r * .16; g.strokeStyle = f.c; g.stroke(); }
    else if (p && p.naturalWidth) { const s = 2 * r / Math.max(p.naturalWidth, p.naturalHeight), w = p.naturalWidth * s, h = p.naturalHeight * s; g.drawImage(p, -w / 2, -h / 2, w, h); }
    g.restore();
  };
  const outlined = (t, a, b, size, col) => { g.font = `900 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.lineWidth = size * .24; g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,40,24,.8)'; g.strokeText(t, a, b); g.fillStyle = col; g.fillText(t, a, b); };
  const draw = (now, t) => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(back, 0, 0); g.setTransform(dpr * k, 0, 0, dpr * k, ox * dpr, oy * dpr); g.imageSmoothingQuality = 'high'; g.textBaseline = 'middle';
    if (phase === 'load') { outlined('Loading\u2026', W / 2, 460, 44, '#fff'); return; }
    // fruit on the ground (missed): squashed, fading; then the character; then what's still falling
    things.forEach(o => {
      if (o.done !== 1) return;
      const end = FEET - 8; if (!o.hit) return; const p = (now - o.hit) / 600; if (p >= 1) return;
      g.save(); g.globalAlpha = 1 - p; g.translate(o.x, end); g.scale(1 + p * .3, .55 - p * .2); fruit(o.k, 0, -FR * .6, FR, o.turn); g.restore();
    });
    const R = ART[rec.who], rw = KID * R.w / R.h, moving = Math.abs(vx) > 30, fr = moving ? Math.floor(step) % 8 : 8, bob = moving ? Math.abs(Math.sin(step * Math.PI / 4)) * 4 : Math.sin(now / 350) * 1.2, B = ART.basket, bw = HALF * 2 + 14, bh = bw * B.h / B.w * (1 - squash * .08);
    g.fillStyle = 'rgba(20,50,20,.3)'; g.beginPath(); g.ellipse(x, FEET, 46, 9, 0, 0, 7); g.fill();
    g.save(); g.translate(x, FEET); g.scale(face, 1); layers(rec).forEach(l => g.drawImage(pics[l], fr * R.w, 0, R.w, R.h, -rw * .46, -KID * .94, rw, KID)); g.restore();
    const full = bw * B.h / B.w, by = RIM - full * .24 + squash * 5 - bob * .6 + (full - bh), basket = () => g.drawImage(pics.basket, x - bw / 2, by, bw, bh);   // the basket on their head
    basket(); pile.forEach((o, i) => fruit(o.k, x + o.dx, by + bh * (i % 2 ? .1 : .2), FR * .8, o.a));   // the last few caught, in it
    g.save(); g.beginPath(); g.moveTo(x - bw / 2 - 2, by + bh * .22); g.quadraticCurveTo(x, by + bh * .66, x + bw / 2 + 2, by + bh * .22); g.lineTo(x + bw / 2 + 2, by + bh + 2); g.lineTo(x - bw / 2 - 2, by + bh + 2); g.closePath(); g.clip(); basket(); g.restore();   // its front again, over them
    things.forEach(o => {
      if (o.done === 2 || t < o.hang) return;
      if (t < o.drop) { const p = Math.min(1, (t - o.hang) / 300), sh = Math.sin(now / 38) * .16 * Math.max(0, (t - o.hang - 250) / (HANG_MS - 250)); fruit(o.k, o.x, o.y0, FR * (.4 + .6 * p), sh); return; }   // growing in the tree, then shaking loose
      const y = yAt(o, t); if (y < FEET - 8) fruit(o.k, o.x, y, FR, o.turn * (t - o.drop) / 1000);
    });
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i], p = (now - f.at) / 800; if (p >= 1) { fx.splice(i, 1); continue; } g.globalAlpha = 1 - p * p; outlined(f.text, f.x, f.y - p * 46, 34, f.col); g.globalAlpha = 1; }
    if (flash && now - flash < 260) { g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = `rgba(239,68,68,${.25 * (1 - (now - flash) / 260)})`; g.fillRect(0, 0, vw, vh); g.restore(); }
    // the hint chip and the clock
    const ch = 54, cy = 8, t1 = 'Catch only', t2 = aimText(rec); g.font = '800 23px system-ui, sans-serif'; g.textAlign = 'left';
    const w1 = g.measureText(t1).width, w2 = g.measureText(t2).width, cw = w1 + w2 + 102, cx = (W - cw) / 2, pulse = phase === 'intro' ? .5 + .5 * Math.sin((now - t0) / 140) : 0;
    rr(cx, cy, cw, ch, ch / 2); g.fillStyle = 'rgba(18,44,30,.88)'; g.fill(); g.fillStyle = '#fff'; g.fillText(t1, cx + 22, cy + ch / 2 + 1); g.fillText(t2, cx + w1 + 80, cy + ch / 2 + 1); fruit(0, cx + w1 + 51, cy + ch / 2, 21 + pulse * 3);
    const secs = Math.max(0, Math.ceil((TIME_MS - Math.max(0, playAt ? (overAt || now) - playAt : 0)) / 1000));
    rr(W / 2 - 48, cy + ch + 8, 96, 36, 18); g.fillStyle = 'rgba(18,44,30,.75)'; g.fill(); g.font = '900 24px system-ui, sans-serif'; g.textAlign = 'center'; g.fillStyle = playAt && secs <= 10 ? '#ff8a8a' : '#fff'; g.fillText('0:' + String(secs).padStart(2, '0'), W / 2, cy + ch + 27);
    if (phase === 'over' || phase === 'done') outlined('Time\u2019s up!', W / 2, 440, 54, '#fff');
  };
  raf = requestAnimationFrame(frame);
  if (window.__pxTest) cv.fdState = () => { const t = playAt ? performance.now() - playAt : 0, b = cv.getBoundingClientRect(); return { phase, points, got, wrong, t, x, vx, vmax, k, ramp: rampAt(t), page: q => [b.left + ox + q * k, b.top + oy + FEET * k], things: things.filter(o => !o.done).map(o => ({ k: o.k, x: o.x, drop: o.drop, land: o.land })) }; };
  return { stop: () => {
    stopped = true; cancelAnimationFrame(raf); cv.removeEventListener('pointerdown', down);
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    removeEventListener('keydown', key); removeEventListener('keyup', key); removeEventListener('blur', blur); cv.remove();
  } };
}
