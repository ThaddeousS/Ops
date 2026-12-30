// Parked In: a sliding block puzzle in a car park. The parked vehicles slide along the line they point in; clear a way
// from the player's red car to the exit and it drives out by itself, round corners too. Scored on time (until the way
// is clear; the drive doesn't count). The rules, the record and the solver are in logic.js; the art is parking-data.js
// (npm run parking): white vehicles tinted here, on a canvas by multiplying, in thumbnails with an SVG filter.
import { bgAround, scenery } from '../scenery.js';
import { playSfx } from '../sfx.js';
import { canvasDensity } from '../density.js';
import { countdown } from '../countdown.js';
import { PARKING_ART as ART } from './parking-data.js';
import { loadPics, showWhile } from '../art.js';
import { DIRS4, SIDES, cellsOf, exitCell, findPath, gridOf, isAcross, lenOf, paintOf, tidyParking } from './logic.js';

export const BG = ['#3f7f4a', '#2c3444'];
const GRASS = '#74bf5a', GRASS2 = '#69b350', ROAD = '#4b5262', ROAD2 = '#535b6c', KERB = '#d9dde6', LINE = 'rgba(255,255,255,.2)', EXIT = '#22c55e', START = '#ffd23f';
const MARGIN = .75;                                                               // squares of grass round the board
const HERO = { l: .92, w: .58 };                                                  // the player's car, in squares
const TURN_MS = 260, WAIT_MS = 280, AFTER_MS = 350, EASE_MS = 110;                 // the drive: a pause, turning to face the way, then off; EASE_MS: a dropped vehicle settling
const angleOf = d => d * Math.PI / 2 + Math.PI / 2;                                // the art's fronts point up
export const sizeOf = o => { const a = ART[o.t], l = lenOf(o) - .12; return { l, w: Math.min(.88, l * a.w / a.h) }; };
// the way the waiting car faces: where it would go if nothing was parked there, or toward the exit
export function facing(rec) {
  const p = findPath(rec, gridOf({ ...rec, level: rec.level.filter(o => o.kind === 'wall') }));
  return p && p.length > 1 ? DIRS4.findIndex(([c, r]) => c === p[1][0] - p[0][0] && r === p[1][1] - p[0][1]) : SIDES.indexOf(rec.exs);
}

/* ---- thumbnails, the picker card and the creator's board (edit: with a target on every square, piece and exit spot) */
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
export const vehicleIcon = (t, col, uid) => { const a = ART[t], [r, g, b] = rgb(paintOf(col).c), id = 'pjic' + uid;   // on its side, front to the right
  return `<svg viewBox="0 0 ${a.h} ${a.w}" xmlns="http://www.w3.org/2000/svg"><defs><filter id="${id}" color-interpolation-filters="sRGB"><feColorMatrix values="${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0"/></filter></defs><g transform="translate(${a.h} 0) rotate(90)"><image href="${a.src}" width="${a.w}" height="${a.h}" filter="url(#${id})"/><image href="${a.over}" width="${a.w}" height="${a.h}"/></g></svg>`; };
export const planterIcon = () => `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><image href="${ART.planter.src}" width="48" height="48" preserveAspectRatio="none"/></svg>`;
export function parkingSvg(recIn, uid = '', edit = false, sel = -1) {
  const r = tidyParking({ ...recIn }), id = 'pj' + String(uid + (recIn.id || '')).replace(/[^\w-]/g, ''), S = 40, W = r.cols * S, H = r.rows * S, m = S * (edit ? 1 : MARGIN);
  const [ec, er] = exitCell(r), ed = SIDES.indexOf(r.exs), [dx, dy] = DIRS4[ed], ex = (ec + .5) * S, ey = (er + .5) * S;
  const cars = r.level.filter(o => o.kind === 'car'), types = [...new Set(cars.map(o => o.t))], cols = [...new Set(cars.map(o => o.col))];
  const f = n => +n.toFixed(2), img = (a, w, l, extra = '') => `<image href="${a}" x="${f(-w / 2)}" y="${f(-l / 2)}" width="${f(w)}" height="${f(l)}" preserveAspectRatio="none"${extra}/>`;
  let g = `<rect x="${-W * 3}" y="${-H * 3}" width="${W * 7}" height="${H * 7}" fill="${GRASS}"/>${bgAround(r, -m, -m, W + 2 * m, H + 2 * m)}<rect x="-5" y="-5" width="${W + 10}" height="${H + 10}" rx="9" fill="${KERB}"/><rect width="${W}" height="${H}" rx="5" fill="${ROAD}"/>`;
  for (let y = 0; y < r.rows; y++) for (let x = 0; x < r.cols; x++) if ((x + y) % 2) g += `<rect x="${x * S}" y="${y * S}" width="${S}" height="${S}" fill="${ROAD2}"/>`;
  const far = S * 30, rw = S * .92;
  g += `<rect x="${f(dx ? (dx > 0 ? W - 1 : -far) : ex - rw / 2)}" y="${f(dy ? (dy > 0 ? H - 1 : -far) : ey - rw / 2)}" width="${f(dx ? far + 1 : rw)}" height="${f(dy ? far + 1 : rw)}" fill="${ROAD}"/>`;   // the road out
  const arrow = (x, y, s, c) => `<path d="M${-s} ${-s}L0 0L${-s} ${s}" transform="translate(${f(x)} ${f(y)}) rotate(${ed * 90})" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
  g += `<rect x="${ec * S + 2}" y="${er * S + 2}" width="${S - 4}" height="${S - 4}" rx="6" fill="${EXIT}" fill-opacity=".3"/>` + [.62, .92].map(k => arrow(ex + dx * S * k + dx * 5, ey + dy * S * k + dy * 5, 7, EXIT)).join('');
  g += `<rect x="${r.sc * S + 2}" y="${r.sr * S + 2}" width="${S - 4}" height="${S - 4}" rx="6" fill="none" stroke="${START}" stroke-width="2.5" stroke-dasharray="6 4"/>`;
  if (edit) {                                                                    // squares, and the spots round the edge the exit can move to
    for (let y = 0; y < r.rows; y++) for (let x = 0; x < r.cols; x++) g += `<rect x="${x * S + 1}" y="${y * S + 1}" width="${S - 2}" height="${S - 2}" rx="5" fill="transparent" stroke="${LINE}" stroke-dasharray="4 4" class="pjcell"/>`;
    SIDES.forEach((s, d) => { for (let i = 0; i < (d % 2 ? r.cols : r.rows); i++) if (s !== r.exs || i !== r.exi) {
      const x = d === 0 ? W + S / 2 : d === 2 ? -S / 2 : (i + .5) * S, y = d === 1 ? H + S / 2 : d === 3 ? -S / 2 : (i + .5) * S;
      g += `<rect x="${x - 13}" y="${y - 13}" width="26" height="26" rx="8" fill="#0b2a14" fill-opacity=".16" class="pjexit"/><path d="M-3 -5L3 0L-3 5" transform="translate(${x} ${y}) rotate(${d * 90})" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>`;
    } });
  }
  r.level.forEach((o, i) => {
    const cs = cellsOf(o), x = (cs[0][0] + cs[cs.length - 1][0] + 1) / 2 * S, y = (cs[0][1] + cs[cs.length - 1][1] + 1) / 2 * S, on = i === sel;
    let p;
    if (o.kind === 'wall') p = `<g transform="translate(${x} ${y})">${img(ART.planter.src, S * .94, S * .94)}</g>`;
    else {
      const z = sizeOf(o), w = z.w * S, l = z.l * S;
      p = `<g transform="translate(${x} ${y}) rotate(${(o.d + 1) * 90})"><rect x="${f(-w * .44)}" y="${f(-l * .48)}" width="${f(w * .88)}" height="${f(l * .96)}" rx="8" fill="#000" fill-opacity=".28" transform="translate(${isAcross(o) ? (o.d ? -3 : 3) : 0} ${isAcross(o) ? 0 : o.d === 1 ? -3 : 3})"/>${img(ART[o.t].src, w, l, ` filter="url(#${id}${o.col})"`)}${img(ART[o.t].over, w, l)}</g>`;
    }
    if (on) { const a = cs[0], b = cs[cs.length - 1]; p += `<rect x="${a[0] * S + 1}" y="${a[1] * S + 1}" width="${(b[0] - a[0] + 1) * S - 2}" height="${(b[1] - a[1] + 1) * S - 2}" rx="9" fill="none" stroke="#fff" stroke-width="3"/>`; }
    g += edit ? `<g class="pjitem">${p}</g>` : p;
  });
  g += `<g class="pjitem" transform="translate(${(r.sc + .5) * S} ${(r.sr + .5) * S}) rotate(${(facing(r) + 1) * 90})">${img(ART.hero.src, HERO.w * S, HERO.l * S)}</g>`;
  return `<svg viewBox="${-m} ${-m} ${W + 2 * m} ${H + 2 * m}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg"><defs>${cols.map(k => { const [a, b, c] = rgb(paintOf(k).c); return `<filter id="${id}${k}" color-interpolation-filters="sRGB"><feColorMatrix values="${a} 0 0 0 0 0 ${b} 0 0 0 0 0 ${c} 0 0 0 0 0 1 0"/></filter>`; }).join('')}</defs>${g}</svg>`;
}

/* ---- the game's pictures: decoded once, each vehicle tinted once per colour */
const pics = {}, tints = {};
const loadArt = () => loadPics(Object.entries(ART).flatMap(([k, a]) => [['src', k], ['over', k + '+']].filter(([f]) => a[f]).map(([f, key]) => [key, a[f]])), pics);
const tinted = (t, col) => {
  const key = t + col; if (tints[key]) return tints[key];
  const a = ART[t], c = document.createElement('canvas'), x = c.getContext('2d'); c.width = a.w; c.height = a.h;
  x.drawImage(pics[t], 0, 0, a.w, a.h); x.globalCompositeOperation = 'multiply'; x.fillStyle = paintOf(col).c; x.fillRect(0, 0, a.w, a.h);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(pics[t], 0, 0, a.w, a.h);
  x.globalCompositeOperation = 'source-over'; x.drawImage(pics[t + '+'], 0, 0, a.w, a.h);
  return tints[key] = c;
};
// the drive as points every few hundredths of a square: straight lines, corners rounded within their square, then on
// past the exit until it's off the screen
function drivePoints(path, side, beyond) {
  const [dx, dy] = DIRS4[side], c = path.map(([x, y]) => [x + .5, y + .5]), last = c[c.length - 1], pts = [c[0]];
  c.push([last[0] + dx, last[1] + dy]);
  const line = b => { const a = pts[pts.length - 1], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(d / .04)); for (let i = 1; i <= n; i++) pts.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); };
  for (let i = 1; i < c.length - 1; i++) {
    const p = c[i - 1], q = c[i], n = c[i + 1], a = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], b = [(q[0] + n[0]) / 2, (q[1] + n[1]) / 2];
    line(a);
    if (Math.abs(p[0] - n[0]) < .1 || Math.abs(p[1] - n[1]) < .1) line(b);
    else for (let k = 1; k <= 16; k++) { const t = k / 16, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * q[0] + t * t * b[0], u * u * a[1] + 2 * u * t * q[1] + t * t * b[1]]); }
  }
  line([last[0] + dx * beyond, last[1] + dy * beyond]);
  const at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, at, len: at[at.length - 1] };
}

// plays a record in parent. opts: top (px at the top to keep clear), onStart, onTick(ms), onMove(moves), onWin(ms, moves),
// onFail(text) (nothing to solve: the way is clear from the start). Returns { stop }.
export function playParking(parent, recIn, opts = {}) {
  const rec = tidyParking({ ...recIn }), C = rec.cols, R = rec.rows, side = SIDES.indexOf(rec.exs), [ec, er] = exitCell(rec), face0 = angleOf(facing(rec));
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), bg = document.createElement('canvas');
  cv.className = 'pjcv'; cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Car park: slide the parked cars to clear a way to the exit');
  parent.appendChild(cv);
  const cars = rec.level.filter(o => o.kind === 'car').map(o => ({ o, x: o.c, y: o.r, ease: null })), walls = rec.level.filter(o => o.kind === 'wall');   // x, y: where it's drawn, in squares
  const dens = canvasDensity();
  let stopped = false, raf = 0, W = 0, H = 0, d = 1, L = null, ready = false, playAt = 0, clearAt = 0, moves = 0, lastTick = -1, drag = null, drive = null, won = false, driveOff = false, hero = { x: rec.sc + .5, y: rec.sr + .5, a: face0 };
  const scene = scenery(rec);
  showWhile(parent, Promise.all([loadArt(), scene.ready])).then(() => {
    if (stopped) return;
    ready = true; if (L && scene.id) drawGround();                                 // again, now with the background picture
    if (findPath(rec, gridOf(rec))) { if (opts.onFail) opts.onFail('The way out is already clear. Park some cars in it first.'); return; }
    countdown(parent, 'Get the red car to the exit', 'Drag the parked cars out of its way', () => stopped, () => { playAt = performance.now(); playSfx('car_horn', .4); if (opts.onStart) opts.onStart(); });
  });

  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return false;
    const k = dens.k(w, h); if (L && w === W && h === H && k === d) return false;
    W = w; H = h; d = k; cv.width = bg.width = Math.round(w * k); cv.height = bg.height = Math.round(h * k);
    const top = Math.max(0, opts.top || 0) + 6, s = Math.min((w - 8) / (C + MARGIN * 2), (h - top - 8) / (R + MARGIN * 2), 110);
    L = { s, x: (w - s * C) / 2, y: top + (h - top - s * R) / 2 };
    drawGround(); return true;
  };
  const box = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
  const chevron = (x, cx, cy, dir, s) => { x.save(); x.translate(cx, cy); x.rotate(dir * Math.PI / 2); x.beginPath(); x.moveTo(-s, -s); x.lineTo(0, 0); x.lineTo(-s, s); x.stroke(); x.restore(); };
  // everything that never moves, drawn once per size
  const drawGround = () => {
    const x = bg.getContext('2d'), { s } = L; x.setTransform(d, 0, 0, d, 0, 0);
    x.fillStyle = GRASS; x.fillRect(0, 0, W, H);
    x.fillStyle = GRASS2; for (let i = -1; i * s * 2 < W + H; i++) { x.beginPath(); const a = i * s * 2; x.moveTo(a, 0); x.lineTo(a + s, 0); x.lineTo(a + s - H, H); x.lineTo(a - H, H); x.fill(); }   // mown stripes
    scene.draw(x, 0, 0, W, H);
    x.translate(L.x, L.y);
    const [dx, dy] = DIRS4[side], far = W + H, mx = (ec + .5) * s, my = (er + .5) * s, half = s * .46;
    const road = (h, c) => { x.fillStyle = c; x.fillRect(dx ? (dx > 0 ? C * s - 1 : -far) : mx - h, dy ? (dy > 0 ? R * s - 1 : -far) : my - h, dx ? far + 1 : h * 2, dy ? far + 1 : h * 2); };
    const k = s * .1;
    road(half + k, KERB); x.fillStyle = KERB; box(x, -k, -k, C * s + 2 * k, R * s + 2 * k, s * .2); x.fill();
    x.fillStyle = ROAD; box(x, 0, 0, C * s, R * s, s * .12); x.fill();
    x.fillStyle = ROAD2; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if ((r + c) % 2) x.fillRect(c * s, r * s, s, s);
    road(half, ROAD);
    x.strokeStyle = LINE; x.lineWidth = Math.max(1, s * .03);                     // small crosses where the squares meet
    for (let r = 1; r < R; r++) for (let c = 1; c < C; c++) { const q = s * .1; x.beginPath(); x.moveTo(c * s - q, r * s); x.lineTo(c * s + q, r * s); x.moveTo(c * s, r * s - q); x.lineTo(c * s, r * s + q); x.stroke(); }
    x.fillStyle = 'rgba(34,197,94,.3)'; box(x, ec * s + s * .05, er * s + s * .05, s * .9, s * .9, s * .15); x.fill();
    x.strokeStyle = START; x.lineWidth = Math.max(1.5, s * .06); x.setLineDash([s * .16, s * .1]); box(x, rec.sc * s + s * .05, rec.sr * s + s * .05, s * .9, s * .9, s * .15); x.stroke(); x.setLineDash([]);
  };
  const free = () => gridOf({ ...rec, level: [...walls, ...cars.map(k => k.o)] });
  // how far a vehicle can go each way from its square: [lowest, highest] column or row
  const range = k => {
    const o = k.o, grid = gridOf({ ...rec, level: [...walls, ...cars.filter(q => q !== k).map(q => q.o)] }), ax = isAcross(o), n = lenOf(o), max = ax ? C : R;
    const ok = i => i >= 0 && i < max && !grid[ax ? o.r * C + i : i * C + o.c] && !(ax ? o.r === rec.sr && i === rec.sc : o.c === rec.sc && i === rec.sr);
    let lo = ax ? o.c : o.r, hi = lo; while (ok(lo - 1)) lo--; while (ok(hi + n)) hi++;
    return [lo, hi];
  };
  const drawCar = (k, up) => {
    const { s } = L, o = k.o, z = sizeOf(o), n = lenOf(o), ax = isAcross(o), w = z.w * s, l = z.l * s, cx = (k.x + (ax ? n : 1) / 2) * s, cy = (k.y + (ax ? 1 : n) / 2) * s, sh = s * (up ? .11 : .06);
    g.fillStyle = 'rgba(10,14,28,.35)'; box(g, cx - (ax ? l : w) * .48 + sh * .4, cy - (ax ? w : l) * .48 + sh, (ax ? l : w) * .96, (ax ? w : l) * .96, s * .2); g.fill();
    g.save(); g.translate(cx, cy); if (up) g.scale(1.03, 1.03); g.rotate(angleOf(o.d)); g.drawImage(tinted(o.t, o.col), -w / 2, -l / 2, w, l); g.restore();
  };
  const draw = now => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bg, 0, 0); g.setTransform(d, 0, 0, d, 0, 0);
    if (!ready) return;
    const { s } = L, [dx, dy] = DIRS4[side]; g.translate(L.x, L.y);
    g.strokeStyle = EXIT; g.lineWidth = Math.max(2, s * .1); g.lineCap = g.lineJoin = 'round';                   // arrows on the road out, in turn
    for (let i = 0; i < 2; i++) { g.globalAlpha = .45 + .55 * Math.max(0, Math.sin(now / 260 - i * 1.1)); chevron(g, (ec + .5 + dx * (.72 + i * .34)) * s, (er + .5 + dy * (.72 + i * .34)) * s, side, s * .16); }
    g.globalAlpha = 1;
    if (drive) {                                                                  // the way it found, lit up
      g.strokeStyle = 'rgba(255,210,63,.75)'; g.lineWidth = s * .12; g.setLineDash([s * .02, s * .26]); g.lineDashOffset = -now / 1000 * s * 1.5; g.beginPath();
      drive.pts.forEach(([x, y], i) => i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s)); g.stroke(); g.setLineDash([]);
    }
    walls.forEach(o => { g.fillStyle = 'rgba(10,14,28,.3)'; box(g, (o.c + .08) * s, (o.r + .12) * s, s * .9, s * .9, s * .15); g.fill(); g.drawImage(pics.planter, (o.c + .03) * s, (o.r + .03) * s, s * .94, s * .94); });
    cars.forEach(k => { if (!drag || drag.k !== k) drawCar(k, false); }); if (drag) drawCar(drag.k, true);
    const l = HERO.l * s, w = HERO.w * s, hop = playAt && !clearAt ? Math.max(0, Math.sin(now / 420)) * .015 : 0;   // the engine idling
    g.save(); g.translate(hero.x * s + s * .02, hero.y * s + s * .06); g.rotate(hero.a); g.fillStyle = 'rgba(10,14,28,.35)'; box(g, -w * .48, -l * .48, w * .96, l * .96, s * .2); g.fill(); g.restore();
    g.save(); g.translate(hero.x * s, hero.y * s); g.rotate(hero.a); g.scale(1 + hop, 1 + hop); g.drawImage(pics.hero, -w / 2, -l / 2, w, l); g.restore();
  };
  const startDrive = (path, now) => {
    clearAt = now; playSfx('perfect', .5); if (opts.onTick) opts.onTick(clearAt - playAt);
    cv.style.cursor = 'default';
    const beyond = Math.max(2, (side === 0 ? W - L.x - C * L.s : side === 2 ? L.x : side === 1 ? H - L.y - R * L.s : L.y) / L.s + 1.2);
    drive = drivePoints(path, side, beyond);
    const p = drive.pts[1], a = Math.atan2(p[1] - hero.y, p[0] - hero.x) + Math.PI / 2;
    drive.turn = Math.atan2(Math.sin(a - face0), Math.cos(a - face0)); drive.t0 = now + WAIT_MS + (Math.abs(drive.turn) > .01 ? TURN_MS : 0);
  };
  const stepDrive = now => {
    if (now < drive.t0) { const t = Math.max(0, Math.min(1, 1 - (drive.t0 - now) / TURN_MS)); hero.a = face0 + drive.turn * t * t * (3 - 2 * t); return; }
    if (!driveOff) { driveOff = true; playSfx('car_go', .6); }
    const t = (now - drive.t0) / 1000, v = 9, ac = 9, dist = t < v / ac ? ac * t * t / 2 : v * v / ac / 2 + v * (t - v / ac);   // pulls away, up to 9 squares a second
    let i = 1; while (i < drive.at.length - 1 && drive.at[i] < dist) i++;
    const a = drive.pts[i - 1], b = drive.pts[i], q = Math.min(1, (dist - drive.at[i - 1]) / Math.max(1e-6, drive.at[i] - drive.at[i - 1]));
    hero = { x: a[0] + (b[0] - a[0]) * q, y: a[1] + (b[1] - a[1]) * q, a: Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2 };
    if (dist >= drive.len) { if (!drive.gone) { drive.gone = now; playSfx('win', .7); } if (!won && now - drive.gone > AFTER_MS) { won = true; if (opts.onWin) opts.onWin(clearAt - playAt, moves); } }
  };
  const frame = now => {
    if (stopped) return;
    raf = requestAnimationFrame(frame); dens.frame(now); layout();
    if (!L) return;
    if (playAt && !clearAt) { const t = Math.floor((now - playAt) / 100); if (t !== lastTick && t >= 0) { lastTick = t; if (opts.onTick) opts.onTick(now - playAt); } }
    cars.forEach(k => { if (k.ease) { const t = Math.min(1, (now - k.ease.t0) / EASE_MS), e = 1 - (1 - t) * (1 - t); k.x = k.ease.x + (k.o.c - k.ease.x) * e; k.y = k.ease.y + (k.o.r - k.ease.y) * e; if (t >= 1) k.ease = null; } });
    if (drive && !won) stepDrive(now);
    draw(now);                                                     // the exit's arrows move all the time, over a ground drawn once
  };
  const spot = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left - L.x) / L.s, (e.clientY - b.top - L.y) / L.s]; };
  const down = e => {
    if (!playAt || clearAt || drag || !L) return;
    const [x, y] = spot(e); let k = null, near = .3;                              // the vehicle under the finger, or one just beside it
    cars.forEach(q => { const ax = isAcross(q.o), n = lenOf(q.o), ox = Math.max(q.o.c - x, 0, x - q.o.c - (ax ? n : 1)), oy = Math.max(q.o.r - y, 0, y - q.o.r - (ax ? 1 : n)), m = Math.hypot(ox, oy); if (m < near) { near = m; k = q; } });
    if (!k) return;
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    const ax = isAcross(k.o); k.ease = null; k.x = k.o.c; k.y = k.o.r;
    drag = { k, id: e.pointerId, ax, from: ax ? x : y, at: ax ? k.o.c : k.o.r, range: range(k), slid: false, hit: false }; cv.style.cursor = 'grabbing';
  };
  const move = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const [x, y] = spot(e), want = drag.at + (drag.ax ? x : y) - drag.from, [lo, hi] = drag.range, to = Math.max(lo, Math.min(hi, want)), k = drag.k;
    if (drag.ax) k.x = to; else k.y = to;
    if (!drag.slid && Math.abs(to - drag.at) > .15) { drag.slid = true; playSfx('car_slide', .45); }
    const over = Math.abs(want - to);
    if (over > .12 && !drag.hit) { drag.hit = true; playSfx('hit_wood', .25); } else if (over < .02) drag.hit = false;   // up against something
  };
  const up = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const { k, ax, at } = drag, to = Math.round(ax ? k.x : k.y), now = performance.now(); drag = null; cv.style.cursor = 'grab';
    k.ease = { x: k.x, y: k.y, t0: now }; if (ax) k.o.c = to; else k.o.r = to;
    if (to === at) return;
    moves++; if (opts.onMove) opts.onMove(moves);
    const path = findPath(rec, free()); if (path) startDrive(path, now);
  };
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  if (window.__pxTest) cv.pjState = () => ({ playing: !!playAt && !clearAt, clear: !!clearAt, won, moves, hero: { ...hero }, cars: cars.map(k => ({ ...k.o, x: k.x, y: k.y })), page: (x, y) => { const b = cv.getBoundingClientRect(); return [b.left + L.x + x * L.s, b.top + L.y + y * L.s]; } });
  raf = requestAnimationFrame(frame);
  return { stop() { stopped = true; cancelAnimationFrame(raf); cv.remove(); } };
}
