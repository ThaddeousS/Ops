// Sling Shot, a puzzle made in the creator: a slingshot on the left, a raised platform on the right with blocks the
// maker placed on it. The player pulls back (a drag from anywhere, the pull is how far the finger moved) and lets go;
// a dotted line shows the shot's path while aiming. Blocks that fall off the platform and hit the floor (or leave the
// world) break and score their material's pts (heavier is worth more). Clearing every block wins, with SHOT_BONUS for each shot left; running out of
// shots ends the run. Physics: Matter.js from the bundled Phaser (fixed 1/60 s steps), drawn on a plain canvas.
// Record: { id, mode: 'sling', shots, height, mat, dist, level: [{kind: 'block', c, r, m}], updated, name, player: {} }:
// blocks sit on a COLS x ROWS grid over the platform (c from the left, r from the platform up); m is each block's
// material (MATS id). rec.mat is the creator's material for new blocks, and the material of older blocks without m.
import { CHIP, bgAround, bgOf, scenery } from '../scenery.js';
import { PhaserLib, loadPic, loadPics, phaserLib, showWhile } from '../art.js';
import { loadingScreen } from '../loading.js';
import { matSrc } from '../materials.js';
import { SLING_ART } from './sling-data.js';
import { playSfx } from '../sfx.js';
import { canvasDensity } from '../density.js';
import { countdown } from '../countdown.js';

export const COLS = 7, ROWS = 7;
export const SHOTS = { min: 1, max: 8, def: 3 };
export const HEIGHTS = [
  { id: 'low', name: 'Low', h: 110 },
  { id: 'medium', name: 'Medium', h: 190 },
  { id: 'high', name: 'High', h: 270 }
];
// block materials: how heavy and slippery, what a knocked-off block scores (pts: heavier is worth more), and the
// material tile they're drawn with (games/materials.js)
export const MATS = [
  { id: 'wood', name: 'Wood', density: .0008, friction: .6, pts: 100, c: '#b07a43', d: '#6e4520' },
  { id: 'ice', name: 'Ice', density: .0006, friction: .04, pts: 50, c: '#9fd8f0', d: '#4f8fb0' },
  { id: 'stone', name: 'Stone', density: .0018, friction: .8, pts: 200, c: '#8d939c', d: '#4d535c' }
];
export const SHOT_BONUS = 250;
export const ptsText = () => MATS.slice().sort((a, b) => a.pts - b.pts).map(m => m.name.toLowerCase() + ' ' + m.pts).join(', ');   // "ice 50, wood 100, stone 200"
export const bestPoints = r => tidySling({ ...r, level: (r.level || []).slice() }).level.reduce((t, o) => t + matOf(o.m).pts, 0);
// scores for sample boards that a real run could end on (server/scripts/seed.js has a copy). Playing the real physics
// through thousands of aimed shots (2026-12-29), one shot takes about half of a level's points at best and 12 to 16
// blocks take 3 good shots, so shotsToClear is what a very good player needs.
const shotsToClear = n => n <= 3 ? 1 : n < 8 ? 2 : Math.max(3, Math.ceil(n / 6));
export function goodPoints(recIn) {
  const r = tidySling({ ...recIn, level: (recIn.level || []).slice() }), all = bestPoints(r), need = shotsToClear(r.level.length);
  return nearPoints(r, r.shots < need ? all * r.shots / need : all + (r.shots - need) * SHOT_BONUS);
}
// the closest final score to v: some of the blocks' points (never all of them), or all of them plus whole shot bonuses
export function nearPoints(recIn, v) {
  const r = tidySling({ ...recIn, level: (recIn.level || []).slice() }), all = bestPoints(r);
  if (v >= all) return all + Math.min(r.shots - 1, Math.floor((v - all) / SHOT_BONUS)) * SHOT_BONUS;
  let sums = new Set([0]);
  r.level.forEach(o => { sums = new Set([...sums, ...[...sums].map(x => x + matOf(o.m).pts)]); });
  return [...sums].filter(x => x > 0).reduce((b, x) => Math.abs(x - v) < Math.abs(b - v) ? x : b, all);
}
// the publish check (opts.verify): the level stands with no slingshot for STEADY_MS, with a countdown; a block that
// falls off in that time fails it (onFell). Then the slingshot rises in (RISE_MS) and play goes on as normal.
const STEADY_MS = 5000, RISE_MS = 550;
export const BG = ['#5aa9e6', '#bfe6ff'];
// the world, in its own units (scaled to fit the screen)
const W = 1000, H = 640, FLOOR = 600, CELL = 42, PX0 = 560, PW = 360, GX0 = PX0 + (PW - COLS * CELL) / 2;
const VIEW_X = 20, VIEW_W = 920;                                                     // the part of the world that is always shown
// how far the slingshot stands from the platform: Close is on the platform's screen (the part from VIEW_X); Medium and
// Far are one screen (VIEW_W) further left, in that screen's middle or at its far end. For those the camera starts on
// the blocks, pans to the slingshot (after INTRO_MS), follows a shot to the blocks and pans back once all is still.
export const DISTS = [
  { id: 'close', name: 'Close', x: 175 },
  { id: 'medium', name: 'Medium', x: VIEW_X - VIEW_W / 2 },
  { id: 'far', name: 'Far', x: 175 - VIEW_W }
];
const INTRO_MS = 1100, WORLD_L = -1100;                                                    // WORLD_L: left of this, a ball or block has left the world
const ANCHOR = { x: 175, y: FLOOR - 150 }, MAX_PULL = 130, POWER = .19, BALL_R = 17;
// the slingshot frame (sling-data.js, made by scripts/make-sling.js): SH tall, placed so the middle of its two band ties
// is ANCHOR. It bends toward the pull: drawn in rows, each shifted by the lean times u squared (u: height from
// the bottom, 0 to 1), so the handle stays put and the forks curve (strips of STRIP_PX device px); BEND: lean per unit of pull (sideways only: a
// vertical shift per strip would open 1 px seams).
const SH = 185, SW = SH * SLING_ART.w / SLING_ART.h, STRIP_PX = 2, BEND = .24;
const SX = ANCHOR.x - SW * (SLING_ART.tieL[0] + SLING_ART.tieR[0]) / 2, STOP = ANCHOR.y - SH * (SLING_ART.tieL[1] + SLING_ART.tieR[1]) / 2;
const tieAt = (t, lean, dx = 0) => [SX + dx + t[0] * SW + lean * (1 - t[1]) ** 2, STOP + t[1] * SH];
// after a shot: the frame springs back and bounces forward (FRAME_HZ, damped by FRAME_DAMP per second), the band snaps
// past the forks and back (BAND_HZ, BAND_DAMP), both from the moment the ball leaves the pouch
const FRAME_HZ = 3.2, FRAME_DAMP = 5.5, BAND_HZ = 4.5, BAND_DAMP = 6.5;

const pick = (list, id) => list.find(x => x.id === id) || list[1] || list[0];
export const heightOf = id => pick(HEIGHTS, id);
export const matOf = id => MATS.find(m => m.id === id) || MATS[0];
export const distOf = id => DISTS.find(d => d.id === id) || DISTS[0];
// a record made safe: shots in range, known ids, blocks on the grid with no repeats
export function tidySling(r) {
  const n = Math.round(+r.shots); r.shots = n >= SHOTS.min && n <= SHOTS.max ? n : SHOTS.def;
  r.height = heightOf(r.height).id; r.mat = matOf(r.mat).id; r.dist = distOf(r.dist).id;
  const seen = new Set();
  r.level = (Array.isArray(r.level) ? r.level : []).filter(o => {
    if (!o || o.kind !== 'block' || !Number.isInteger(o.c) || !Number.isInteger(o.r) || o.c < 0 || o.c >= COLS || o.r < 0 || o.r >= ROWS) return false;
    const k = o.c + ',' + o.r; if (seen.has(k)) return false; seen.add(k); return true;
  }).map(o => ({ kind: 'block', c: o.c, r: o.r, m: matOf(o.m || r.mat).id }));
  return r;
}
export const blockCount = r => (r.level || []).filter(o => o && o.kind === 'block').length;
// "16 stone blocks", or "16 blocks" when they're of more than one material
export function blocksText(recIn) {
  const r = tidySling({ ...recIn, level: (recIn.level || []).slice() }), n = r.level.length, ms = new Set(r.level.map(o => o.m));
  return n + ' ' + (ms.size === 1 ? matOf([...ms][0]).name.toLowerCase() + ' ' : '') + (n === 1 ? 'block' : 'blocks');
}
// ready-made layouts for the creator
export const PRESETS = [
  { id: 'tower', name: 'Tower', cells: () => [2, 3, 4].flatMap(c => [0, 1, 2, 3, 4].map(r => [c, r])) },
  { id: 'pyramid', name: 'Pyramid', cells: () => [0, 1, 2, 3].flatMap(r => Array.from({ length: 7 - 2 * r }, (_, i) => [r + i, r])) },
  { id: 'wall', name: 'Wall', cells: () => [1, 2].flatMap(c => [0, 1, 2, 3, 4, 5].map(r => [c, r])) },
  { id: 'castle', name: 'Castle', cells: () => [...[0, 1, 2, 3, 4, 5, 6].flatMap(c => [[c, 0], [c, 1]]), ...[0, 6].flatMap(c => [[c, 2], [c, 3], [c, 4]]), [3, 2], [3, 3]] },
  { id: 'blank', name: 'Blank', cells: () => [] }
];

// the board drawn as SVG: thumbnails, and the creator's grid editor (edit: empty cells shown dashed, each cell a
// <rect data-c data-r> the creator listens to)
export function slingSvg(recIn, uid = '', edit = false) {
  const r = tidySling({ ...recIn, level: (recIn.level || []).slice() }), id = 'sl' + String(uid).replace(/[^\w-]/g, ''), top = FLOOR - heightOf(r.height).h;
  const has = new Map(r.level.map(o => [o.c + ',' + o.r, matOf(o.m)])), used = new Set(has.values());
  let cells = '';
  for (let row = 0; row < ROWS; row++) for (let c = 0; c < COLS; c++) {
    const x = GX0 + c * CELL, y = top - (row + 1) * CELL, m = has.get(c + ',' + row), on = !!m;
    if (on) cells += `<rect x="${x + 1}" y="${y + 1}" width="${CELL - 2}" height="${CELL - 2}" rx="4" fill="url(#${id}${m.id})" stroke="${m.d}" stroke-width="3"${edit ? ` data-c="${c}" data-r="${row}" data-m="${m.id}"` : ''}/>`;
    else if (edit) cells += `<rect x="${x + 3}" y="${y + 3}" width="${CELL - 6}" height="${CELL - 6}" rx="5" fill="rgba(255,255,255,.12)" stroke="rgba(255,255,255,.55)" stroke-width="2" stroke-dasharray="6 5" data-c="${c}" data-r="${row}"/>`;
  }
  const dx = distOf(r.dist).x - ANCHOR.x, vl = Math.min(110, 110 + dx), vw = 940 - vl, vh = 440 * vw / 830;   // a far slingshot: a wider view
  const vb = edit ? `${PX0 - 260} ${top - ROWS * CELL - 30} ${PW + 300} ${ROWS * CELL + (FLOOR - top) + 70}` : `${vl} ${FLOOR + 60 - vh} ${vw} ${vh}`;
  return `<svg viewBox="${vb}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg"><defs>
    <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BG[0]}"/><stop offset="1" stop-color="${BG[1]}"/></linearGradient>
    ${[...used].map(m => `<pattern id="${id}${m.id}" patternUnits="userSpaceOnUse" width="${CELL * 2}" height="${CELL * 2}"><rect width="${CELL * 2}" height="${CELL * 2}" fill="${m.c}"/><image href="${matSrc(m.id)}" width="${CELL * 2}" height="${CELL * 2}" opacity=".85"/></pattern>`).join('')}
    <pattern id="${id}p" patternUnits="userSpaceOnUse" width="96" height="96"><image href="${matSrc('stone')}" width="96" height="96"/></pattern>
    <pattern id="${id}g" patternUnits="userSpaceOnUse" width="96" height="96"><image href="${matSrc('dirt')}" width="96" height="96"/></pattern></defs>
    <rect x="-1600" y="-1200" width="${W + 3200}" height="${H + 1600}" fill="url(#${id}s)"/>${bgOf(r) ? bgAround(r, ...vb.split(' ').map(Number)) : ''}
    <rect x="-1600" y="${FLOOR}" width="${W + 3200}" height="800" fill="url(#${id}g)"/><rect x="-1600" y="${FLOOR - 4}" width="${W + 3200}" height="8" fill="#5cae3d"/>
    <rect x="${PX0}" y="${top}" width="${PW}" height="${FLOOR - top}" fill="url(#${id}p)" stroke="#4d535c" stroke-width="3"/>
    ${slingShape(edit ? 0 : dx)}${cells}</svg>`;
}
const slingShape = dx => `<image href="${SLING_ART.src}" x="${(SX + dx).toFixed(1)}" y="${STOP.toFixed(1)}" width="${SW.toFixed(1)}" height="${SH}"/>`
  + `<path d="M${tieAt(SLING_ART.tieL, 0, dx).join(' ')}L${tieAt(SLING_ART.tieR, 0, dx).join(' ')}" stroke="#3b2412" stroke-width="6" stroke-linecap="round"/>`;

// playSling(parent, rec, opts) -> { stop }. opts: top (keep clear of a score bar), verify (the publish check first),
// onStart(), onScore(points), onShot(left), onWin(points), onOver(points, knocked), onFell().
export function playSling(parent, rec, opts = {}) {
  const scene = scenery(rec);
  let run = null, stopped = false;
  const need = Promise.all([phaserLib(), loadPic(SLING_ART.src), ...['dirt', ...MATS.map(m => m.id)].map(k => loadPic(matSrc(k))), scene.ready]);
  showWhile(parent, need).then(() => { if (!stopped) run = playNow(parent, rec, opts, scene); }, () => { if (!stopped) loadingScreen(parent, true).fail('Couldn\u2019t load the game.'); });
  return { stop: () => { stopped = true; if (run) run.stop(); } };
}
function playNow(parent, recIn, opts, scene) {
  const M = PhaserLib.Physics.Matter.Matter, { Engine, Bodies, Body, Composite, Events } = M;
  const rec = tidySling({ ...recIn, level: (recIn.level || []).slice() }), top = FLOOR - heightOf(rec.height).h;
  const A = { x: distOf(rec.dist).x, y: ANCHOR.y }, DXS = A.x - ANCHOR.x;           // the slingshot's anchor, and how far it is from Close
  const REST = A.x < VIEW_X ? VIEW_X - VIEW_W : VIEW_X;                             // the camera's left edge while aiming
  parent.textContent = '';
  // the game draws straight on cv, which is shown
  const cv = document.createElement('canvas'), view = cv;
  view.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  parent.appendChild(view);
  const g = cv.getContext('2d');
  const imgs = {}; loadPics([...new Set(['dirt', 'stone', ...MATS.map(x => x.id)])].map(k => [k, matSrc(k)]), imgs);
  let frameImg = null; loadPic(SLING_ART.src).then(im => { frameImg = im; });
  let fcv = null, fcScale = 0;
  const frameCanvas = sc => {                                                     // the frame at its size on screen, in device px (made again on resize)
    if (fcv && fcScale === sc) return fcv;
    if (!frameImg) return null;
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(SW * sc)); c.height = Math.max(1, Math.round(SH * sc));
    const cg = c.getContext('2d'); cg.imageSmoothingQuality = 'high'; cg.drawImage(frameImg, 0, 0, c.width, c.height);
    fcv = c; fcScale = sc; return c;
  };
  let rel = null;                                                                 // the last shot: {pull, lean, at (when the ball left the pouch)}
  const pat = (k, size) => { const im = imgs[k]; if (!im || !im.complete || !im.naturalWidth) return null; const p = g.createPattern(im, 'repeat'); if (p && p.setTransform) p.setTransform(new DOMMatrix().scale(size / im.naturalWidth)); return p; };

  const engine = Engine.create({ positionIterations: 10, velocityIterations: 8, enableSleeping: true });
  engine.gravity.y = 1;
  const stat = { isStatic: true, friction: .9 };
  Composite.add(engine.world, [
    Bodies.rectangle(W / 2, FLOOR + 50, W * 5, 100, stat),                          // the floor
    Bodies.rectangle(PX0 + PW / 2, (top + FLOOR) / 2, PW, FLOOR - top, stat)        // the platform
  ]);
  const blocks = rec.level.map(o => {
    const m = matOf(o.m), b = Bodies.rectangle(GX0 + o.c * CELL + CELL / 2, top - o.r * CELL - CELL / 2, CELL - 2, CELL - 2, { density: m.density, friction: m.friction, frictionStatic: m.friction + .2, restitution: .05, chamfer: { radius: 3 } });
    b.block = true; b.mat = m; return b;
  });
  Composite.add(engine.world, blocks);
  const total = blocks.length;
  // knocks: a block hit hard enough (by the ball, another block or the platform) sounds like its material; at most one
  // every 90 ms, louder for harder hits (speeds are px per 1/60 s step)
  let knockAt = 0;
  Events.on(engine, 'collisionStart', ev => {
    const now = performance.now(); if (now - knockAt < 90) return;
    for (const { bodyA: a, bodyB: b } of ev.pairs) {
      const blk = a.block && b.block ? (a.speed > b.speed ? a : b) : a.block ? a : b.block ? b : null; if (!blk) continue;
      const v = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y); if (v < 3.2) continue;
      knockAt = now; playSfx('hit_' + blk.mat.id, Math.min(1, .25 + v / 14) * .75); return;
    }
  });
  let shotsLeft = rec.shots, points = 0, ball = null, shotAt = 0, calmSince = 0, state = !total ? 'done' : opts.verify ? 'check' : 'ready', pull = null, start = null;
  let fell = false, knocked = 0, checkAt = performance.now(), riseAt = 0, rise = 0;      // checkAt: the publish check's start; riseAt: when the slingshot rose in   // no blocks: nothing to play (can't be cleared, so can't be published)
  let cam = VIEW_X, introAt = performance.now(), aimed = false;                    // cam: the world x at the view's left edge
  let stopped = false, counting = false, raf = 0, last = performance.now(), acc = 0, Wc = 0, Hc = 0, dpr = 1, k = 1, ox = 0, oy = 0;
  const fx = [];
  const dens = canvasDensity();                                                  // device px per CSS px, lowered when frames run slow (density.js)
  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return;
    const d = dens.k(w, h);
    if (w !== Wc || h !== Hc || d !== dpr) { Wc = w; Hc = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const t = Math.max(0, opts.top || 0) + 40;                                     // room for the score bar and the shots row
    const v = h - (opts.bottom || 0);                                              // the home indicator's strip: only ground goes there
    k = Math.min(w / VIEW_W, (v - t) / H); ox = (w - VIEW_W * k) / 2 - cam * k;   // the side margins may go off screen
    const spare = v - t - H * k; oy = t + spare - Math.min(spare, v * .08);   // spare height: sky above, a strip of ground below
  };
  // the pull is how far the finger moved on screen, in world units, so a moving camera doesn't change it
  const pullVec = e => { let dx = (e.clientX - start.x) / k, dy = (e.clientY - start.y) / k; const d = Math.hypot(dx, dy); if (d > MAX_PULL) { dx *= MAX_PULL / d; dy *= MAX_PULL / d; } return { x: dx, y: dy }; };

  // aiming: a drag from anywhere; the ball sits at the anchor plus the pull, and flies the other way
  let stretched = false;                                                         // the band's creak plays once a pull gets going
  const down = e => { if (state !== 'ready' || counting) return; start = { x: e.clientX, y: e.clientY }; pull = { x: 0, y: 0 }; aimed = true; stretched = false; try { view.setPointerCapture(e.pointerId); } catch (x) {} };
  const move = e => { if (pull && state === 'ready') { pull = pullVec(e); if (!stretched && Math.hypot(pull.x, pull.y) > 24) { stretched = true; playSfx('stretch', .5); } } };
  const lean = p => Math.max(-34, Math.min(34, p.x * BEND));
  const up = () => {
    if (!pull || state !== 'ready') { pull = null; return; }
    const p = pull; pull = null;
    if (Math.hypot(p.x, p.y) < 18) return;                                         // a tap or a tiny pull: not a shot
    ball = Bodies.circle(A.x + p.x, A.y + p.y, BALL_R, { density: .012, frictionAir: 0, restitution: .25, friction: .5 });
    Composite.add(engine.world, ball);
    Body.setVelocity(ball, { x: -p.x * POWER, y: -p.y * POWER });
    rel = { pull: p, lean: lean(p), at: 0 };
    shotsLeft--; state = 'flying'; shotAt = performance.now(); calmSince = 0; playSfx('launch', .7);
    if (opts.onShot) opts.onShot(shotsLeft);
  };
  view.addEventListener('pointerdown', down); view.addEventListener('pointermove', move);
  view.addEventListener('pointerup', up); view.addEventListener('pointercancel', () => { pull = null; });

  // the path the ball would take: the same steps Matter takes (velocity += gravity, position += velocity), no air drag
  const path = p => {
    const gy = engine.gravity.y * engine.gravity.scale * (1000 / 60) ** 2, pts = [];
    let x = A.x + p.x, y = A.y + p.y, vx = -p.x * POWER, vy = -p.y * POWER;
    for (let i = 1; i <= 240; i++) {
      vy += gy; x += vx; y += vy;
      if (y > FLOOR - BALL_R || x > W + 50 || x < WORLD_L || (x > PX0 - BALL_R && x < PX0 + PW + BALL_R && y > top - BALL_R)) break;
      if (i % 4 === 0) pts.push([x, y]);
    }
    return pts;
  };
  const settle = now => {                                                         // after a shot: wait until everything is still
    const moving = Composite.allBodies(engine.world).some(b => !b.isStatic && !b.isSleeping && b.speed > .3);
    if (moving) calmSince = 0; else if (!calmSince) calmSince = now;
    const ballGone = !ball || ball.position.x > W + 80 || ball.position.x < WORLD_L || ball.position.y > H + 80;
    if ((calmSince && now - calmSince > 600) || now - shotAt > 9000 || (ballGone && now - shotAt > 2500 && (!moving || now - shotAt > 6000))) {
      if (ball) { Composite.remove(engine.world, ball); ball = null; }
      const left = blocks.filter(b => !b.gone).length;
      if (!left) { state = 'done'; points += shotsLeft * SHOT_BONUS; if (opts.onScore) opts.onScore(points); playSfx('win', .7); setTimeout(() => !stopped && opts.onWin && opts.onWin(points), 700); }
      else if (!shotsLeft) { state = 'done'; playSfx('lose', .6); setTimeout(() => !stopped && opts.onOver && opts.onOver(points, knocked), 700); }
      else state = 'ready';
    }
  };
  // Matter puts a body to sleep once it has barely moved for a while, and a sleeping body stays put until something
  // awake hits it. That keeps untouched towers from creeping, but it also froze blocks mid-tumble (balanced on a corner)
  // and left blocks floating where a block under them had broken. So only a block lying flat (within TILT of a
  // multiple of 90 degrees) may stay asleep, and every block wakes when one breaks.
  const TILT = 2 * Math.PI / 180, QUARTER = Math.PI / 2;
  const tilted = b => { const r = ((b.angle % QUARTER) + QUARTER) % QUARTER; return Math.min(r, QUARTER - r) > TILT; };
  const wakeAll = () => blocks.forEach(b => { if (!b.gone && b.isSleeping) M.Sleeping.set(b, false); });
  const step = now => {
    Engine.update(engine, 1000 / 60);
    blocks.forEach(b => { if (!b.gone && b.isSleeping && tilted(b)) M.Sleeping.set(b, false); });
    blocks.forEach(b => {                                                         // a block that reached the floor (or left the world) breaks
      if (b.gone) return;
      const bb = b.bounds;
      if (bb.max.y >= FLOOR - 1.5 || b.position.x < WORLD_L || b.position.x > W + 100 || b.position.y > H + 100) {
        b.gone = true; Composite.remove(engine.world, b); wakeAll(); playSfx('break_' + b.mat.id, .7);   // what rested on it must fall
        if (state === 'check') { state = 'done'; fell = true; setTimeout(() => !stopped && opts.onFell && opts.onFell(), 900); fx.push({ x: b.position.x, y: Math.min(b.position.y, FLOOR - CELL / 2), at: now, c: b.mat.c, pts: 0 }); return; }
        points += b.mat.pts; knocked++;
        fx.push({ x: b.position.x, y: Math.min(b.position.y, FLOOR - CELL / 2), at: now, c: b.mat.c, pts: b.mat.pts });
        if (opts.onScore) opts.onScore(points);
      }
    });
    if (state === 'flying') settle(now);
    if (state === 'check' && now - checkAt >= STEADY_MS) { state = 'ready'; riseAt = now; introAt = now - INTRO_MS; playSfx('rise', .6); }   // steady: the slingshot rises in, the camera goes to it
  };
  // the camera: on the slingshot while aiming (after the intro shows the blocks), on the ball while it flies, on the
  // blocks until all is still; eased, faster while following
  const camStep = (now, dt) => {
    let to = REST, rate = 4;
    if (REST !== VIEW_X) {
      if (state === 'flying' && ball) { to = Math.max(REST, Math.min(VIEW_X, ball.position.x - VIEW_W * .35)); rate = 14; }
      else if (state !== 'ready' || (!aimed && now - introAt < INTRO_MS)) to = VIEW_X;
    }
    cam += (to - cam) * (1 - Math.exp(-rate * dt / 1000));
    if (Math.abs(to - cam) < .05) cam = to;
  };
  const draw = now => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sky = g.createLinearGradient(0, 0, 0, Hc); sky.addColorStop(0, BG[0]); sky.addColorStop(1, BG[1]); g.fillStyle = sky; g.fillRect(0, 0, Wc, Hc);
    const roam = (VIEW_X - REST) * k * .3; scene.draw(g, -(cam - REST) * k * .3, 0, Wc + roam, oy + FLOOR * k);   // the picture stands on the ground and moves slower than the camera
    g.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
    g.fillStyle = pat('dirt', 160) || '#7a5230'; g.fillRect(WORLD_L - W, FLOOR, W * 4, 400 + Hc / k);
    g.fillStyle = '#5cae3d'; g.fillRect(WORLD_L - W, FLOOR - 4, W * 4, 8);
    g.fillStyle = pat('stone', 160) || '#8d939c'; g.fillRect(PX0, top, PW, FLOOR - top); g.strokeStyle = '#4d535c'; g.lineWidth = 3; g.strokeRect(PX0, top, PW, FLOOR - top);
    const pats = {};
    blocks.forEach(b => {
      if (b.gone) return;
      const m = b.mat, bp = m.id in pats ? pats[m.id] : (pats[m.id] = pat(m.id, CELL * 2));   // half a tile per block: the smooth tiles' shapes are big
      g.save(); g.translate(b.position.x, b.position.y); g.rotate(b.angle);
      g.fillStyle = m.c; g.fillRect(-CELL / 2 + 1, -CELL / 2 + 1, CELL - 2, CELL - 2);
      if (bp) { g.globalAlpha = .85; g.fillStyle = bp; g.fillRect(-CELL / 2 + 1, -CELL / 2 + 1, CELL - 2, CELL - 2); g.globalAlpha = 1; }
      g.strokeStyle = m.d; g.lineWidth = 3; g.strokeRect(-CELL / 2 + 2.5, -CELL / 2 + 2.5, CELL - 5, CELL - 5);
      g.restore();
    });
    // the slingshot: frame (bent toward the pull, or bouncing after a shot), back band, ball, front band; none during
    // the publish check, then it rises out of the ground (rise: how far below its place it is, with a little overshoot)
    const showSling = !opts.verify || riseAt;
    const rt = riseAt ? Math.min(1, (now - riseAt) / RISE_MS) : 1; rise = (1 - (1 + 2.2 * (rt - 1) ** 3 + 1.2 * (rt - 1) ** 2)) * (SH + 20);
    let fl = 0, pouch = [A.x, A.y];
    if (pull) { fl = lean(pull); pouch = [A.x + pull.x, A.y + pull.y]; }
    else if (rel) {
      if (!rel.at && ball && (ball.position.x - A.x) * rel.pull.x + (ball.position.y - A.y) * rel.pull.y > 0) {
        fl = rel.lean; pouch = [ball.position.x, ball.position.y];  // still in the pouch: the band pulls it, the frame stays bent
      } else {
        if (!rel.at) rel.at = now;
        const t = (now - rel.at) / 1000, fo = Math.cos(2 * Math.PI * FRAME_HZ * t) * Math.exp(-FRAME_DAMP * t), bo = Math.sin(2 * Math.PI * BAND_HZ * t) * Math.exp(-BAND_DAMP * t) * .4;
        fl = rel.lean * fo; pouch = [A.x - rel.pull.x * bo, A.y - rel.pull.y * bo];
        if (t > 1.5) rel = null;
      }
    }
    const fc = showSling && frameCanvas(k * dpr);
    if (!showSling) { /* the publish check: no slingshot yet */ }
    else if (fc) {                                                                     // strips of whole device-pixel rows, 1:1, so no seams
      const sc = k * dpr, X0 = (ox + (SX + DXS) * k) * dpr, Y0 = Math.round((oy + (STOP + rise) * k) * dpr), FH = Math.min(fc.height, Math.max(0, Math.round((FLOOR + 8 - STOP - rise) * k * dpr)));   // the part above the ground
      g.setTransform(1, 0, 0, 1, 0, 0);
      for (let y = 0; y < FH; y += STRIP_PX) {
        const hh = Math.min(STRIP_PX, FH - y), u = (1 - (y + hh / 2) / FH) ** 2;
        g.drawImage(fc, 0, y, fc.width, hh, X0 + fl * u * sc, Y0 + y, fc.width, hh);
      }
      g.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
    } else { g.strokeStyle = '#6e4520'; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(A.x, FLOOR); g.lineTo(A.x, A.y + 40); g.moveTo(A.x - 28, A.y - 6); g.lineTo(A.x, A.y + 40); g.lineTo(A.x + 28, A.y - 6); g.stroke(); }
    const tl = tieAt(SLING_ART.tieL, fl, DXS), tr = tieAt(SLING_ART.tieR, fl, DXS);
    tl[1] += rise; tr[1] += rise; if (!pull && !rel) pouch[1] += rise;
    const band = (from, w) => { g.strokeStyle = '#3b2412'; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(from[0], from[1]); g.lineTo(pouch[0], pouch[1]); g.stroke(); };
    if (showSling) band(tr, 5);                                                   // the far band, behind the ball
    if (pull && Math.hypot(pull.x, pull.y) >= 18) {                               // the dotted path while aiming
      path(pull).forEach(([x, y], i, a) => { g.globalAlpha = 1 - i / (a.length + 4); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); });
      g.globalAlpha = 1;
    }
    const drawBall = (x, y) => { g.fillStyle = '#2b2f3a'; g.beginPath(); g.arc(x, y, BALL_R, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(x - 5, y - 6, 5, 0, Math.PI * 2); g.fill(); };
    if (showSling) { g.fillStyle = '#3b2412'; g.beginPath(); g.ellipse(pouch[0], pouch[1], 6, 11, Math.atan2(tl[1] - tr[1], tl[0] - tr[0]), 0, Math.PI * 2); g.fill(); }   // the leather pouch, behind the ball
    if (state === 'ready' && rise < SH * .6) drawBall(pouch[0], pouch[1]);
    if (ball) drawBall(ball.position.x, ball.position.y);
    if (showSling) band(tl, 6);                                                   // the near band, in front
    fx.forEach(f => {                                                             // a broken block: a puff and +100
      const p = (now - f.at) / 700; if (p > 1) return;
      g.globalAlpha = 1 - p; g.fillStyle = f.c;
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; g.fillRect(f.x + Math.cos(a) * p * 50 - 5, f.y + Math.sin(a) * p * 40 - 5 - p * 20, 10, 10); }
      g.fillStyle = '#fff'; g.font = '900 28px system-ui, sans-serif'; g.textAlign = 'center'; if (f.pts) g.fillText('+' + f.pts, f.x, f.y - 30 - p * 40); g.textAlign = 'left';
      g.globalAlpha = 1;
    });
    // shots left: balls over the slingshot, and the hint before the first shot
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ty = Math.max(0, opts.top || 0) + 10, r = 9;
    const hint = text => {                                                         // on a background picture: white on a dark chip
      const y = ty + r + 30; if (scene.id) { const w = g.measureText(text).width + 28; g.fillStyle = CHIP; g.beginPath(); g.roundRect(Wc / 2 - w / 2, y - 20, w, 30, 15); g.fill(); g.fillStyle = '#fff'; }
      g.fillText(text, Wc / 2, y);
    };
    for (let i = 0; i < rec.shots; i++) { g.globalAlpha = i < shotsLeft + (state === 'flying' ? 0 : 0) ? 1 : .25; g.fillStyle = '#2b2f3a'; g.beginPath(); g.arc(18 + i * 24, ty + r, r, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
    g.globalAlpha = 1;
    if (state === 'check' || fell) {                         // the publish check: a countdown, or what went wrong
      const sec = Math.max(1, Math.ceil((STEADY_MS - (now - checkAt)) / 1000)), big = Math.round(Math.max(48, Math.min(120, Wc * .16)));
      g.textAlign = 'center'; g.fillStyle = 'rgba(20,30,50,.75)'; g.font = '800 ' + Math.round(Math.max(13, Math.min(18, Wc * .035))) + 'px system-ui, sans-serif';
      hint(fell ? 'A block fell! The level isn\u2019t steady.' : 'Checking the blocks stay put\u2026');
      if (!fell) {
        const ph = ((now - checkAt) % 1000) / 1000;                              // each number pops in and fades
        g.globalAlpha = 1 - ph * .55; g.font = '900 ' + Math.round(big * (1.25 - .25 * Math.min(1, ph * 4))) + 'px system-ui, sans-serif';
        g.lineWidth = big * .08; g.strokeStyle = 'rgba(20,30,50,.55)'; g.strokeText(String(sec), Wc / 2, Hc * .38); g.fillStyle = '#fff'; g.fillText(String(sec), Wc / 2, Hc * .38);
        g.globalAlpha = 1;
      }
      g.textAlign = 'left';
    } else if (!total) {                                                                 // nothing to shoot at (a blank layout)
      g.fillStyle = 'rgba(20,30,50,.75)'; g.font = '800 ' + Math.round(Math.max(13, Math.min(18, Wc * .035))) + 'px system-ui, sans-serif'; g.textAlign = 'center';
      hint('No blocks yet. Add some in the editor.'); g.textAlign = 'left';
    } else if (state === 'ready' && shotsLeft === rec.shots && !pull && rise < 1 && !counting) {
      g.fillStyle = 'rgba(20,30,50,.75)'; g.font = '800 ' + Math.round(Math.max(13, Math.min(18, Wc * .035))) + 'px system-ui, sans-serif'; g.textAlign = 'center';
      hint('Drag back anywhere to aim, let go to shoot'); g.textAlign = 'left';
    }
  };
  const frame = now => {
    if (stopped) return;
    const dt = Math.min(100, now - last);
    camStep(now, dt); dens.frame(now); layout();
    acc += dt; last = now;
    while (acc >= 1000 / 60) { step(now); acc -= 1000 / 60; }
    if (Wc) draw(now);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  if (total && !opts.verify) {                                                    // (the publish check has its own countdown)
    counting = true;
    countdown(parent, 'Knock every block off the platform', 'Drag back anywhere to aim, let go to shoot', () => stopped, () => { counting = false; });
  }
  if (opts.onStart) setTimeout(() => !stopped && opts.onStart(), 0);
  // slState: the test hook (push: knocks the top block off, for tests of the publish check)
  if (window.__pxTest) view.slState = () => ({ state, shotsLeft, points, knocked, fell, rising: rise > 0, push: () => { const b = blocks.filter(x => !x.gone).sort((p, q) => p.position.y - q.position.y)[0]; if (b) { M.Sleeping.set(b, false); Body.setVelocity(b, { x: 30, y: -8 }); } }, left: blocks.filter(b => !b.gone).length, total,
    page: (x, y) => { const b = view.getBoundingClientRect(); return [b.left + ox + x * k, b.top + oy + y * k]; }, anchor: A, cam, k, frame: rel ? (rel.at ? 'bounce' : 'release') : pull ? 'bent' : 'rest', path: pull ? path(pull) : null,
    blocks: blocks.filter(b => !b.gone).map(b => [Math.round(b.position.x), Math.round(b.position.y)]),
    detail: () => blocks.filter(b => !b.gone).map(b => ({ x: +b.position.x.toFixed(1), y: +b.position.y.toFixed(1), a: +(b.angle * 180 / Math.PI).toFixed(1), sleep: b.isSleeping, v: +b.speed.toFixed(3) })) });
  return { stop: () => { stopped = true; cancelAnimationFrame(raf); Engine.clear(engine); Composite.clear(engine.world, false); } };
}
