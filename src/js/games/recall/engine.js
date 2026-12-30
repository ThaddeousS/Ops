// Brick Recall, a memory game: bricks of different sizes and shapes are stacked in a pattern on a board. The player sees
// them for LOOK_MS (5 s), then they leave the board, which is left empty, and scatter above and below it. The player drags each
// one back (it snaps to the squares; a brick let go away from the board, or where there's no room, goes back to its
// place outside it) and taps Done once all are on. A brick in its place scores RIGHT plus the speed bonus, which runs
// down from the moment they can be dragged until Done; one in the wrong place takes WRONG off (logic.js). Bricks keep
// the way they're turned. Ones that look the same can go in each other's places (judge).
// Use Images (Premium in the creator, games/faces.js): img<k> is a picture over brick k in place of its colour, which
// stays as its rim; imgBy<k> a web picture's credit.
// Record: { id, mode: 'recall', cols, rows, useImgs, img0..img13, imgBy0..13, music, updated, name, level: [{ kind: 'brick', s, d, c, r, col }], player: {} }.
import { bgSvg, scenery } from '../scenery.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { playSfx } from '../sfx.js';
import { canvasDensity } from '../density.js';
import { countdown } from '../countdown.js';
import { showWhile } from '../art.js';
import { COLOURS } from '../target/engine.js';
import { MOST, RIGHT, WRONG, bonusAt, boxOf, fits, mix, pointsFor, squares, squaresOn, tidyBase } from './logic.js';

export const BG = ['#1f6f8b', '#132a4e'];
export const LOOK_MS = 5000;
export const colourOf = id => COLOURS.find(c => c.id === id) || COLOURS[0];
export function tidyRecall(r) {
  tidyBase(r); r.useImgs = r.useImgs === true;
  for (let k = 0; k < MOST; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id), by = r['imgBy' + k];
    if (k >= r.level.length || (!web && !PICTURES.some(p => p.id === id))) delete r['img' + k];   // gallery pictures and searched ones only
    if (r['img' + k] && web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  }
  return r;
}
export const brickImg = (r, k) => r.useImgs && r['img' + k] || null;             // brick k's picture id, or null
export const bricksText = r => r.level.length + (r.level.length === 1 ? ' brick' : ' bricks');
export const overText = (r, right, ms) => right + ' of ' + bricksText(r) + ' in the right place, in ' + (ms / 1000).toFixed(1) + 's.';
const lookKey = (r, k) => { const o = r.level[k]; return o.s + o.d + (brickImg(r, k) || o.col); };   // bricks with the same one can't be told apart

/* ---- a brick's outline, for both SVG and canvas: round its squares (u px each), `inset` in from their edges, corners rounded by rad */
function outline(o, u, inset, rad) {
  const q = squares(o), has = (c, r) => q.some(p => p[0] === c && p[1] === r), next = {};
  q.forEach(([c, r]) => {                                                         // the edges with nothing on the other side, clockwise
    if (!has(c, r - 1)) next[c + ',' + r] = [c + 1, r]; if (!has(c + 1, r)) next[(c + 1) + ',' + r] = [c + 1, r + 1];
    if (!has(c, r + 1)) next[(c + 1) + ',' + (r + 1)] = [c, r + 1]; if (!has(c - 1, r)) next[c + ',' + (r + 1)] = [c, r];
  });
  const start = Object.keys(next)[0].split(',').map(Number), loop = [];
  for (let p = start; !loop.length || String(p) !== String(start); p = next[p]) loop.push(p);
  const n = loop.length, dir = (a, b) => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])], pts = [];
  loop.forEach((p, i) => {
    const a = dir(loop[(i + n - 1) % n], p), b = dir(p, loop[(i + 1) % n]); if (String(a) === String(b)) return;   // straight on: no corner
    pts.push({ x: p[0] * u + inset * (-a[1] - b[1]), y: p[1] * u + inset * (a[0] + b[0]), a, b });
  });
  const f = v => +v.toFixed(2);
  return pts.map((p, i) => (i ? 'L' : 'M') + f(p.x - p.a[0] * rad) + ' ' + f(p.y - p.a[1] * rad) + 'Q' + f(p.x) + ' ' + f(p.y) + ' ' + f(p.x + p.b[0] * rad) + ' ' + f(p.y + p.b[1] * rad)).join('') + 'Z';
}

/* ---- SVG: thumbnails, icons and the creator's board */
const lit = c => ({ red: '#ff7a7a', orange: '#ffa257', yellow: '#ffe37a', green: '#5fe08d', teal: '#4fd9cb', blue: '#7db0ff', purple: '#cb93fb', pink: '#f985bd' })[c.id] || '#fff';
export function brickArt(o, u, id, img) {                                        // one brick, its box's corner at 0, 0
  const c = colourOf(o.col), [w, h] = boxOf(o), body = outline(o, u, u * .03, u * .14), face = outline(o, u, u * .1, u * .1);
  return `<path d="${body}" fill="${c.d}"/><path d="${body}" fill="${c.c}" transform="translate(0 ${-u * .045})"/>` + (img
    ? `<clipPath id="${id}"><path d="${face}"/></clipPath><image href="${picOf(img).src}" width="${w * u}" height="${h * u}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/>`
    : squares(o).map(([x, y]) => { const cx = (x + .5) * u, cy = (y + .47) * u; return `<circle cx="${cx}" cy="${cy + u * .05}" r="${u * .25}" fill="${c.d}" fill-opacity=".55"/><circle cx="${cx}" cy="${cy}" r="${u * .25}" fill="${lit(c)}"/><circle cx="${cx}" cy="${cy}" r="${u * .19}" fill="${c.c}" fill-opacity=".55"/>`; }).join(''));
}
export const brickIcon = (o, id, img) => { const [w, h] = boxOf(o), m = Math.max(w, h, 2), u = 60 / m; return `<svg viewBox="0 0 60 60"><g transform="translate(${(60 - w * u) / 2} ${(60 - h * u) / 2})">${brickArt(o, u, id, img)}</g></svg>`; };   // one brick, as large as fits
const U = 40;
const plate = r => `<rect x="-8" y="-8" width="${r.cols * U + 16}" height="${r.rows * U + 16}" rx="14" fill="#0c1c33"/><rect width="${r.cols * U}" height="${r.rows * U}" rx="7" fill="#1c3556"/>`
  + Array.from({ length: r.cols * r.rows }, (_, i) => `<circle cx="${(i % r.cols + .5) * U}" cy="${(Math.floor(i / r.cols) + .5) * U}" r="9" fill="#27476e"/>`).join('');
const placedAll = (r, id) => r.level.map((o, k) => `<g transform="translate(${o.c * U} ${o.r * U})">${brickArt(o, U, id + k, brickImg(r, k))}</g>`).join('');
export function recallSvg(recIn, uid = '') {                                     // the board with its bricks, 4 : 3
  const r = tidyRecall({ ...recIn }), id = 'rc' + String(uid + (r.id || '')).replace(/[^\w-]/g, ''), w = r.cols * U + 40, h = r.rows * U + 40, W = Math.max(w, h * 4 / 3), H = Math.max(h, w * 3 / 4);
  return `<svg viewBox="${(r.cols * U - W) / 2} ${(r.rows * U - H) / 2} ${W} ${H}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id}g" x2="0" y2="1"><stop stop-color="${BG[0]}"/><stop offset="1" stop-color="${BG[1]}"/></linearGradient></defs><rect x="${(r.cols * U - W) / 2}" y="${(r.rows * U - H) / 2}" width="${W}" height="${H}" fill="url(#${id}g)"/>${bgSvg(r, (r.cols * U - W) / 2, (r.rows * U - H) / 2, W, H)}${plate(r)}${placedAll(r, id)}</svg>`;
}
// the creator's board: a square to tap everywhere, the picked brick outlined, and with Use Images each brick's number
export function boardSvg(r, sel) {
  const cells = Array.from({ length: r.cols * r.rows }, (_, i) => `<rect class="rccell" x="${i % r.cols * U + 2}" y="${Math.floor(i / r.cols) * U + 2}" width="${U - 4}" height="${U - 4}" rx="7"/>`).join(''), o = r.level[sel];
  return `<svg viewBox="-14 -14 ${r.cols * U + 28} ${r.rows * U + 28}" xmlns="http://www.w3.org/2000/svg">${plate(r)}${cells}<g class="rcbricks">${placedAll(r, 'rce')}</g>`
    + (r.useImgs ? r.level.map((b, k) => { const [x, y] = squaresOn(b)[0]; return `<circle cx="${(x + .5) * U}" cy="${(y + .5) * U}" r="10" fill="#0b0e18" fill-opacity=".8"/><text x="${(x + .5) * U}" y="${(y + .5) * U + 4.5}" text-anchor="middle" font-size="13" font-weight="800" fill="#fff" pointer-events="none">${k + 1}</text>`; }).join('') : '')
    + (o ? `<path d="${outline(o, U, 1, 6)}" transform="translate(${o.c * U} ${o.r * U})" fill="none" stroke="#fff" stroke-width="3.5" stroke-dasharray="7 5" pointer-events="none"/>` : '') + '</svg>';
}
export function recallIcon(r, id) {                                              // 40 x 40: three of its colours, stacked
  const used = [...new Set([...r.level.map(o => o.col), 'red', 'blue', 'yellow'])], col = k => used[k], at = (s, d, k, x, y) => `<g transform="translate(${x} ${y})">${brickArt({ s, d, col: col(k) }, 12, id + k, null)}</g>`;
  return at('three', 0, 0, 2, 26) + at('square', 0, 1, 2, 2) + at('two', 1, 2, 26, 2);
}

// Which bricks are in the right place: guess[k] is where brick k was put. Any brick that looks the same will do there.
export const judge = (rec, guess) => guess.map((p, k) => rec.level.some((o, j) => o.c === p.c && o.r === p.r && lookKey(rec, j) === lookKey(rec, k)));

/* -------------------------------------------------------------------- play */
const IN_MS = 400, OUT_MS = 900, STEP_MS = 330, END_MS = 1700;
// Plays rec in parent (which it fills). opts: top (px kept clear for the feed's score bar), onLook() when the bricks
// show, onStart() when they can be dragged, onTick(ms, bonus) while they can, onPlaced(n, total), onCount() once Done is
// tapped, onScore(points) and onGuess(right so far, ok) as they're counted, onOver(points, right, ms), onFail(text) (no
// bricks: the run never starts). Returns { stop }.
export function playRecall(parent, recIn, opts = {}) {
  const rec = tidyRecall({ ...recIn }), n = rec.level.length, tell = (f, ...a) => { if (opts[f]) opts[f](...a); };
  if (!n) { tell('onFail', 'There are no bricks on the board yet.'); return { stop() {} }; }
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Brick Recall, ' + bricksText(rec));
  const done = document.createElement('button'); done.type = 'button'; done.className = 'skdone'; done.textContent = 'Done'; done.hidden = true;
  parent.append(cv, done);
  // pos: the square it's on (null: outside the board); cx, cy, sc, rot: where its box's middle is drawn now, its size
  // (1: the board's) and tilt, gliding there; out: its place outside the board
  const items = rec.level.map((o, k) => ({ k, o, box: boxOf(o), pos: null, out: null, tilt: (Math.random() - .5) * .22, cx: 0, cy: 0, sc: 1, rot: 0 }));
  const scatter = mix([...items]), pics = [], sum = { top: 0, low: 0 };            // who goes above and who below: at random, about as much on both sides
  scatter.forEach(i => { const side = sum.top <= sum.low ? 'top' : 'low'; i.side = side; sum[side] += i.box[0] * i.box[1] + 1; });
  let stopped = false, raf = 0, W = 0, H = 0, dpr = 1, L = null, back = null, sprites = null, order = [...items], phase = 'load', at = 0, last = 0, dirty = true, drag = null, t0 = 0, ms = 0, ok = null, counted = 0, right = 0, points = 0, bonus = 0;
  const to = p => { phase = p; at = performance.now(); dirty = true; };
  const scene = scenery(rec);
  showWhile(parent, Promise.all([scene.ready, ...items.map(i => { const id = brickImg(rec, i.k); return id ? picImg(id).then(im => { pics[i.k] = im; }, () => {}) : null; })])).then(() => {
    if (stopped) return;
    to('ready');
    countdown(parent, 'Remember where the bricks are', 'You get ' + LOOK_MS / 1000 + ' seconds. Then drag them back into place.', () => stopped, () => { to('look'); playSfx('drop', .5); tell('onLook'); });
  });

  const dens = canvasDensity();                                                  // device px per CSS px, lowered when frames run slow (density.js)
  // rows of bricks in a space of w x h, each brick u px a square: their middles, or null when they don't fit
  const pack = (list, w, h, u) => {
    const pad = Math.max(6, u * .3), rows = []; let row = null;
    list.forEach(i => { const bw = i.box[0] * u, bh = i.box[1] * u; if (!row || row.w + pad + bw > w) { row = { w: -pad, h: 0, at: [] }; rows.push(row); } row.at.push([i, row.w + pad, bw]); row.w += pad + bw; row.h = Math.max(row.h, bh); });
    const tall = rows.reduce((s, r) => s + r.h + pad, pad); if (tall > h || rows.some(r => r.w > w)) return null;
    let y = (h - tall) / 2 + pad; const out = [];
    rows.forEach(r => { const free = (w - r.w) / (r.at.length + 1), gap = Math.min(free, u * 1.4), x0 = (w - r.w - gap * (r.at.length - 1)) / 2; r.at.forEach(([i, x, bw], j) => out.push([i, x0 + x + gap * j + bw / 2, y + r.h / 2])); y += r.h + pad; });
    return out;
  };
  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return false;
    const k = dens.k(w, h);
    if (w === W && h === H && k === dpr && L) return false;
    W = w; H = h; dpr = k; cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    const top = Math.max(0, opts.top || 0) + 6, m = 10, aw = Math.min(w - m * 2, 1100), ah = h - top - m, up = scatter.filter(i => i.side === 'top'), low = scatter.filter(i => i.side === 'low');
    // the largest board that leaves room above and below for the bricks at a good size
    let best = null;
    for (let f = 1; f > .3; f -= .03) {
      const u = Math.min((w - m * 2 - 14) / rec.cols, ah * .72 / rec.rows, 84) * f, side = (ah - u * rec.rows - 28) / 2;
      let s = 1, a, b; for (; s > .25; s -= .05) { a = pack(up, aw, side, u * s); b = a && pack(low, aw, side, u * s); if (b) break; }
      if (!b) continue;
      const worth = u * Math.min(1, s / .8); if (!best || worth > best.worth) best = { worth, u, s, side, a, b };   // bricks outside may be a bit smaller, not tiny
    }
    if (!best) best = { u: ah * .4 / rec.rows, s: .3, side: ah * .28, a: up.map((i, j) => [i, aw * (j + .5) / up.length, ah * .14]), b: low.map((i, j) => [i, aw * (j + .5) / low.length, ah * .14]) };
    const { u, s, side } = best, bw = u * rec.cols, bh = u * rec.rows, x0 = (w - aw) / 2;
    L = { u, s, x: (w - bw) / 2, y: top + side + 14, w: bw, h: bh, low: { y: top + side + 28 + bh, h: side } };
    best.a.forEach(([i, x, y]) => { i.out = [x0 + x, top + y]; }); best.b.forEach(([i, x, y]) => { i.out = [x0 + x, L.low.y + y]; });
    done.style.left = w / 2 + 'px'; done.style.top = L.low.y + L.low.h / 2 + 'px';
    back = sprites = null; if (drag) { drag = null; }
    items.forEach(i => { [i.cx, i.cy, i.sc, i.rot] = goal(i); });
    return true;
  };
  const middle = (i, p) => [L.x + (p.c + i.box[0] / 2) * L.u, L.y + (p.r + i.box[1] / 2) * L.u];
  const home = i => middle(i, i.o);
  const goal = i => i.pos ? [...middle(i, i.pos), 1, 0] : phase === 'play' || phase === 'out' ? [...i.out, L.s, i.tilt] : [...home(i), 1, 0];
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * dpr)); c.height = Math.max(1, Math.ceil(h * dpr)); const q = c.getContext('2d'); q.scale(dpr, dpr); q.imageSmoothingQuality = 'high'; return [c, q]; };
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); };
  const disc = (q, x, y, r, col, a = 1) => { q.globalAlpha = a; q.fillStyle = col; q.beginPath(); q.arc(x, y, r, 0, 7); q.fill(); q.globalAlpha = 1; };
  // the board and every brick are drawn once per size; a frame only copies them
  const M = () => L.u * .14;                                                      // room round a brick's picture for its shadow
  const sprite = i => {
    const u = L.u, m = M(), w = i.box[0] * u, h = i.box[1] * u, [c, q] = canvas(w + m * 2, h + m * 2), col = colourOf(i.o.col), body = new Path2D(outline(i.o, u, u * .03, u * .14));
    q.translate(m, m); q.save(); q.shadowColor = 'rgba(0,0,0,.5)'; q.shadowBlur = u * .08 * dpr; q.shadowOffsetY = u * .04 * dpr; q.fillStyle = col.d; q.fill(body); q.restore();
    q.save(); q.translate(0, -u * .045); q.fillStyle = col.c; q.fill(body); q.restore();
    const im = pics[i.k];
    if (im) { const s = Math.max(w / im.width, h / im.height); q.save(); q.clip(new Path2D(outline(i.o, u, u * .1, u * .1))); q.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s); q.restore(); }
    else squares(i.o).forEach(([x, y]) => { const cx = (x + .5) * u, cy = (y + .47) * u; disc(q, cx, cy + u * .05, u * .25, col.d, .55); disc(q, cx, cy, u * .25, lit(col)); disc(q, cx, cy, u * .19, col.c, .55); });
    return c;
  };
  const build = () => {
    const [c, q] = canvas(L.w + 14, L.h + 14); q.fillStyle = '#0c1c33'; rr(q, 0, 0, L.w + 14, L.h + 14, 13); q.fill(); q.translate(7, 7); q.fillStyle = '#1c3556'; rr(q, 0, 0, L.w, L.h, 7); q.fill();
    for (let r = 0; r < rec.rows; r++) for (let x = 0; x < rec.cols; x++) disc(q, (x + .5) * L.u, (r + .5) * L.u, L.u * .22, '#27476e');
    back = c; sprites = items.map(sprite);
  };
  const put = (i, x, y, sc, rot, a = 1) => { const m = M(), w = i.box[0] * L.u, h = i.box[1] * L.u; g.save(); g.globalAlpha = a; g.translate(x, y); if (rot) g.rotate(rot); g.scale(sc, sc); g.drawImage(sprites[i.k], -w / 2 - m, -h / 2 - m, w + m * 2, h + m * 2); g.restore(); };
  const text = (t, x, y, size, col, edge) => { g.font = `900 ${size}px ui-rounded, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (edge) { g.lineWidth = size * .28; g.lineJoin = 'round'; g.strokeStyle = edge; g.strokeText(t, x, y); } g.fillStyle = col; g.fillText(t, x, y); };
  const inMs = IN_MS + n * 25;                                                   // the last brick is on the board: the 5 s start
  const c01 = v => Math.max(0, Math.min(1, v)), ease = p => 1 - (1 - p) ** 3;
  const edge = (o, p, col, dash, w = 3) => { g.save(); g.translate(L.x + p.c * L.u, L.y + p.r * L.u); if (dash) g.setLineDash([7, 5]); g.lineWidth = w; g.strokeStyle = col; g.stroke(new Path2D(outline(o, L.u, 1.5, L.u * .13))); g.restore(); };

  // where a dragged brick would land: the nearest squares with room, within a square of where it is; null: nowhere
  const onBoard = () => ({ cols: rec.cols, rows: rec.rows, level: items.filter(i => i.pos && !(drag && drag.i === i)).map(i => ({ ...i.o, ...i.pos })) });
  const landing = i => {
    const x = (i.cx - L.x) / L.u - i.box[0] / 2, y = (i.cy - L.y) / L.u - i.box[1] / 2, b = onBoard(); let best = null;
    for (let r = Math.floor(y); r <= Math.floor(y) + 1; r++) for (let c = Math.floor(x); c <= Math.floor(x) + 1; c++) {
      const d = Math.hypot(c - x, r - y); if (d < 1 && (!best || d < best.d) && fits(b, { ...i.o, c, r })) best = { c, r, d };
    }
    return best && { c: best.c, r: best.r };
  };
  const draw = now => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, BG[0]); f.addColorStop(1, BG[1]); g.fillStyle = f; g.fillRect(0, 0, W, H); scene.draw(g, 0, 0, W, H);
    if (phase === 'load') return;
    if (!sprites) build();
    const t = now - at;
    g.drawImage(back, L.x - 7, L.y - 7, L.w + 14, L.h + 14);
    if (phase === 'ready') return;
    if (phase === 'look') {
      items.forEach((i, j) => { const p = c01((t - j * 25) / IN_MS), [x, y] = home(i); if (p > 0) put(i, x, y - (1 - ease(p)) * L.u * .8, 1, 0, p); });
      const z = Math.min(L.low.h * .5, 48), y = L.low.y + L.low.h / 2;
      text('Remember the pattern', W / 2, y - z * .55, Math.min(z * .5, W / 17), '#fff'); text(String(Math.max(1, Math.min(LOOK_MS / 1000, Math.ceil((LOOK_MS + inMs - t) / 1000)))), W / 2, y + z * .4, z, '#ffd23f');
      g.fillStyle = '#ffd23f'; g.fillRect(L.x, L.y + L.h + 10, L.w * c01(1 - (t - inMs) / LOOK_MS), 3);
      return;
    }
    if (phase === 'out') {                                                       // each fades on the board as it flies to its place outside
      const p = c01(t / OUT_MS), e = ease(p);
      items.forEach(i => { const [x, y] = home(i); put(i, x, y, 1, 0, 1 - c01(p * 2.2)); });
      items.forEach(i => { const [x, y] = home(i); put(i, x + (i.out[0] - x) * e, y + (i.out[1] - y) * e, 1 + (L.s - 1) * e, i.tilt * e + Math.sin(p * Math.PI) * (i.k % 2 ? .5 : -.5), .25 + e * .75); });
      return;
    }
    if (drag && drag.to) { const p = drag.to; g.save(); g.globalAlpha = .4; g.translate(L.x + p.c * L.u, L.y + p.r * L.u); g.fillStyle = '#fff'; g.fill(new Path2D(outline(drag.i.o, L.u, 2, L.u * .13))); g.restore(); }
    order.forEach(i => { const up = drag && drag.i === i; put(i, i.cx, i.cy, i.sc * (up ? 1.06 : 1), i.rot, up ? .92 : 1); });
    if (phase === 'count') {
      const over = t > n * STEP_MS;
      if (over) items.forEach(i => { if (!ok[i.k]) edge(i.o, i.pos, '#ff6b6b', false, 4); });
      if (over) rec.level.forEach((o, j) => { if (!ok.some((y, k) => y && items[k].pos.c === o.c && items[k].pos.r === o.r)) { const p = c01((t - n * STEP_MS) / 300); g.globalAlpha = 1; put(items[j], ...home(items[j]), 1, 0, p); edge(o, o, `rgba(255,210,63,${p})`, true); } });   // where the wrong ones belong
      rank.forEach((i, j) => {
        const p = c01((t - j * STEP_MS) / 220), y = ok[i.k]; if (p <= 0 || (over && !y)) return;
        const [x, z] = middle(i, i.pos); edge(i.o, i.pos, y ? '#7dff9b' : '#ff6b6b', false, 4);
        const show = c01((n * STEP_MS + 200 - t) / 200); if (show > 0) { g.globalAlpha = show; text(y ? '+' + (RIGHT + bonus) : '\u2212' + WRONG, x, z - L.u * .15 * p, Math.max(15, Math.min(28, L.u * .5)) * (1.3 - p * .3), y ? '#7dff9b' : '#ff8a8a', 'rgba(8,16,34,.92)'); g.globalAlpha = 1; }
      });
      text(points + ' points', W / 2, L.low.y + L.low.h / 2, Math.min(L.low.h * .5, 34), '#fff');
    }
  };
  let rank = [];                                                                 // the order they're counted in: left to right, top to bottom
  const placed = () => items.filter(i => i.pos).length;
  const frame = now => {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(50, now - last); last = now;
    dens.frame(now); if (layout()) dirty = true;
    if (!L) return;
    if (phase === 'load' || phase === 'ready' || phase === 'over') { if (dirty) { draw(now); dirty = false; } return; }
    const t = now - at;
    if (phase === 'look' && t >= LOOK_MS + inMs) { to('out'); playSfx('whoosh', .5); }
    else if (phase === 'out' && t >= OUT_MS) { to('play'); items.forEach(i => { [i.cx, i.cy, i.sc, i.rot] = goal(i); }); t0 = now; tell('onStart'); tell('onPlaced', 0, n); }
    else if (phase === 'play') { ms = now - t0; tell('onTick', ms, bonusAt(ms, n)); }
    else if (phase === 'count') {
      while (counted < n && t >= counted * STEP_MS) {
        const y = ok[rank[counted].k]; counted++; if (y) right++;
        points = pointsFor(right, counted - right, bonus); playSfx(y ? 'nice' : 'miss', .4); tell('onScore', points); tell('onGuess', right, y);
      }
      if (t >= n * STEP_MS + END_MS) { draw(now); phase = 'over'; playSfx(right > n / 2 ? 'win' : 'pop', .6); tell('onOver', points, right, ms); return; }
    }
    let moving = phase !== 'play';
    if (phase === 'play') items.forEach(i => {                                    // gliding to where it goes
      const q = goal(i), e = 1 - Math.exp(-dt / 50), held = drag && drag.i === i; if (held) { q[0] = i.cx; q[1] = i.cy; q[2] = 1; q[3] = 0; }
      const far = Math.abs(q[0] - i.cx) + Math.abs(q[1] - i.cy) + Math.abs(q[2] - i.sc) * 50 + Math.abs(q[3] - i.rot) * 50;
      if (far > .4) { i.cx += (q[0] - i.cx) * e; i.cy += (q[1] - i.cy) * e; i.sc += (q[2] - i.sc) * e; i.rot += (q[3] - i.rot) * e; moving = true; } else if (far) { [i.cx, i.cy, i.sc, i.rot] = q; moving = true; }
    });
    if (dirty || moving) { draw(now); dirty = false; }
  };
  const where = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  // how far a point is from a brick's own squares, in px (0: on it)
  const off = (i, x, y) => { const u = L.u * i.sc, px = x - i.cx + i.box[0] * u / 2, py = y - i.cy + i.box[1] * u / 2; return Math.min(...squares(i.o).map(([c, r]) => Math.hypot(Math.max(c * u - px, 0, px - (c + 1) * u), Math.max(r * u - py, 0, py - (r + 1) * u)))); };
  const down = e => {
    if (phase !== 'play' || drag || !L || e.button > 0) return;
    const [x, y] = where(e), near = [...order].reverse().map(i => [off(i, x, y), i]).sort((a, b) => a[0] - b[0])[0];
    if (near[0] > 14) return;                                                    // the brick under the finger, or the closest one beside it
    const i = near[1];
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    drag = { i, id: e.pointerId, dx: (i.cx - x) / i.sc, dy: (i.cy - y) / i.sc, to: null, from: i.pos }; i.pos = null; i.cx = x + drag.dx; i.cy = y + drag.dy; drag.to = landing(i);   // it grows to the board's size, held at the same spot
    order = [...order.filter(q => q !== i), i]; done.hidden = true; dirty = true; cv.style.cursor = 'grabbing'; playSfx('pickup', .4);
  };
  const move = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const [x, y] = where(e), i = drag.i; i.cx = Math.max(0, Math.min(W, x + drag.dx)); i.cy = Math.max(0, Math.min(H, y + drag.dy)); drag.to = landing(i); dirty = true;
  };
  const up = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const { i, to: p } = drag; drag = null; i.pos = p; dirty = true; cv.style.cursor = ''; playSfx(p ? 'snap' : 'flip', .4);
    done.hidden = phase !== 'play' || placed() < n; tell('onPlaced', placed(), n);
  };
  const finish = () => {
    if (phase !== 'play' || drag || placed() < n) return;
    done.hidden = true; ms = performance.now() - t0; bonus = bonusAt(ms, n); ok = judge(rec, items.map(i => i.pos));
    items.forEach(i => { [i.cx, i.cy, i.sc, i.rot] = goal(i); });
    rank = [...items].sort((a, b) => a.pos.r - b.pos.r || a.pos.c - b.pos.c);
    to('count'); tell('onCount');
  };
  done.addEventListener('click', finish);
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  if (window.__pxTest) cv.rcState = () => {
    const b = cv.getBoundingClientRect(), page = (x, y) => [b.left + x, b.top + y];
    return { phase, points, right, ms, bonus, placed: placed(), done: !done.hidden, ok, L: L && { ...L }, W, H, items: items.map(i => { const q = squares(i.o)[0], u = L ? L.u * i.sc : 0; return { k: i.k, side: i.side, pos: i.pos, box: i.box, at: [i.cx, i.cy], sc: i.sc, page: page(i.cx + (q[0] + .5 - i.box[0] / 2) * u, i.cy + (q[1] + .5 - i.box[1] / 2) * u), spot: (c, r) => page(L.x + (c + q[0] + .5) * L.u, L.y + (r + q[1] + .5) * L.u) }; }) };   // page: the middle of its first square; spot(c, r): where that goes when the brick's box is at (c, r)
  };
  raf = requestAnimationFrame(frame);
  return { stop() { stopped = true; cancelAnimationFrame(raf); cv.remove(); done.remove(); } };
}
