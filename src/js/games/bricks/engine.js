// Brick Buster, a reflex game made in the creator: a flat paddle at the bottom slides left and right and bounces a ball
// up at a wall of bricks. A brick breaks when it's hit; the ball bounces off bricks, the side walls and the ceiling.
// Where it lands on the paddle sets the angle it leaves at. Up to 3 balls (rec.balls) are in play at once, sent off one
// after another; the run ends when the last one falls past the paddle. Breaking every brick scores CLEAR_PTS and the
// wall comes back, and the balls speed up with rampAt, so a run can't last forever.
// Points: a brick is 10, plus 5 for each one that ball has broken since it last touched the paddle, up to 50.
// Settings and grid: logic.js. Use Images (Premium, games/faces.js): img<k> is colour k's (COL_IDS) picture, with
// imgBy<k>; it's spread over all the bricks of that colour, so breaking them takes it apart.
// Drawn on one 2D canvas: the background and the bricks are kept on a second one (scene), repainted only where a brick
// breaks or comes back, so a frame is one copy plus the balls, paddle and sparks.
// Record: { id, mode: 'bricks', brick, paddle, speed, balls, col, useImgs, img0..img7, imgBy0..7, music, updated, name,
// level: [{ kind: 'brick', c, r, col }], player: {} }.
import { bgAround, scenery } from '../scenery.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { colourOf } from '../target/engine.js';
import { playSfx } from '../sfx.js';
import { rampAt } from '../ramp.js';
import { canvasDensity } from '../density.js';
import { countdown, onTouch } from '../countdown.js';
import { AH, AW, AX, AY, COL_IDS, H, W, WALL, brickOf, paddleOf, speedOf, tidyBase } from './logic.js';

export const BG = ['#1b1446', '#0d2b52'];
export const CLEAR_PTS = 200;
const PY = 900, PH = 20, R = 11, GAP = 2;                                         // the paddle's top edge and thickness, a ball's radius, the space round a brick
const MAX_ANGLE = 58 * Math.PI / 180, NEXT_BALL_MS = 1300, BACK_MS = 900;

export function tidyBricks(r) {
  tidyBase(r);
  r.useImgs = r.useImgs === true;
  for (let k = 0; k < COL_IDS.length; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id);
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    const by = r['imgBy' + k];
    if (web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  }
  return r;
}
export const usesCol = (r, k) => r.level.some(o => o.col === COL_IDS[k]);
export const colImg = (r, k) => r.useImgs && r['img' + k] ? r['img' + k] : null;
export const bricksText = r => { const n = tidyBase({ ...r, level: r.level.slice() }).level.length; return n + (n === 1 ? ' brick' : ' bricks'); };
const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16), ch = s => { const v = (n >> s) & 255; return Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)); }; return `rgb(${ch(16)},${ch(8)},${ch(0)})`; };
const cellOf = rec => { const b = brickOf(rec.brick); return { cols: b.cols, rows: b.rows, cw: AW / b.cols, ch: AH / b.rows }; };
// the box round all the bricks of colour k: its picture is cover-cropped to this
const boxOf = (rec, k) => { const l = rec.level.filter(o => o.col === COL_IDS[k]), { cw, ch } = cellOf(rec), c = l.map(o => o.c), r = l.map(o => o.r); return { x: AX + Math.min(...c) * cw, y: AY + Math.min(...r) * ch, w: (Math.max(...c) - Math.min(...c) + 1) * cw, h: (Math.max(...r) - Math.min(...r) + 1) * ch }; };

export const brickIcon = (col, img) => {                                         // a button icon (40 x 28)
  const id = 'bki' + col.id;
  return `<svg viewBox="0 0 40 28"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(col.c, .3)}"/><stop offset="1" stop-color="${col.c}"/></linearGradient><clipPath id="${id}c"><rect x="2" y="4" width="36" height="20" rx="4"/></clipPath></defs>${img ? `<image href="${picOf(img).src}" x="2" y="4" width="36" height="20" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id}c)"/>` : ''}<rect x="2" y="4" width="36" height="20" rx="4" fill="${img ? 'none' : `url(#${id})`}" stroke="${img ? col.c : col.d}" stroke-width="2"/></svg>`;
};
// the wall drawn as SVG: thumbnails, and the creator's editor (edit: every spot is a <rect data-c data-r>, empty ones dashed)
export function bricksSvg(recIn, uid = '', edit = false) {
  const r = tidyBricks({ ...recIn, level: (recIn.level || []).slice() }), id = 'bk' + String(uid).replace(/[^\w-]/g, ''), { cols, rows, cw, ch } = cellOf(r);
  const at = new Map(r.level.map(o => [o.c + ',' + o.r, COL_IDS.indexOf(o.col)]));
  let defs = `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BG[0]}"/><stop offset="1" stop-color="${BG[1]}"/></linearGradient>`, t = '';
  new Set(at.values()).forEach(k => {
    const c = colourOf(COL_IDS[k]), im = colImg(r, k), b = boxOf(r, k);
    defs += im ? `<pattern id="${id}c${k}" patternUnits="userSpaceOnUse" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}"><image href="${picOf(im).src}" width="${b.w}" height="${b.h}" preserveAspectRatio="xMidYMid slice"/></pattern>`
      : `<linearGradient id="${id}c${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(c.c, .28)}"/><stop offset="1" stop-color="${c.c}"/></linearGradient>`;
  });
  for (let row = 0; row < rows; row++) for (let c = 0; c < cols; c++) {
    const k = at.get(c + ',' + row), x = AX + c * cw + GAP, y = AY + row * ch + GAP, w = cw - 2 * GAP, h = ch - 2 * GAP, d = edit ? ` data-c="${c}" data-r="${row}"` : '';
    if (k != null) { const col = colourOf(COL_IDS[k]); t += `<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 2}" rx="5" fill="url(#${id}c${k})" stroke="${colImg(r, k) ? col.c : col.d}" stroke-width="2.5"${d}/>`; }
    else if (edit) t += `<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" rx="5" fill="rgba(255,255,255,.05)" stroke="rgba(255,255,255,.34)" stroke-width="1.6" stroke-dasharray="6 5"${d}/>`;
  }
  const pw = paddleOf(r.paddle).w, by = 500;                                       // the paddle and the balls, moved up under the wall so they show
  t += `<rect x="${W / 2 - pw / 2}" y="${by}" width="${pw}" height="${PH}" rx="${PH / 2}" fill="#ffd23f" stroke="#a16207" stroke-width="2"/>`;
  for (let i = 0; i < r.balls; i++) t += `<circle cx="${W / 2 + (i - (r.balls - 1) / 2) * 34}" cy="${by - R - 2 - (i === 1 ? 14 : 0)}" r="${R}" fill="#fff"/>`;
  return `<svg viewBox="0 62 620 465" preserveAspectRatio="xMidYMid ${edit ? 'meet' : 'slice'}" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs><rect x="-600" y="-300" width="1820" height="1400" fill="url(#${id}g)"/>${bgAround(r, 0, 62, 620, 465)}${t}</svg>`;
}

// playBricks(parent, rec, opts) -> { stop }. opts: top (keep clear of a score bar), onStart(), onScore(points),
// onBall(left) (a ball lost, others still in play), onClear(walls), onOver(points, broken, walls), onFail(text) (no
// bricks: the run never starts).
export function playBricks(parent, recIn, opts = {}) {
  const rec = tidyBricks({ ...recIn, level: (recIn.level || []).slice() }), v0 = speedOf(rec.speed).v, pw = paddleOf(rec.paddle).w, { cw, ch, cols, rows } = cellOf(rec);
  parent.textContent = '';
  const cv = document.createElement('canvas'); cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:none';
  parent.appendChild(cv);
  const g = cv.getContext('2d'), scene = document.createElement('canvas'), sg = scene.getContext('2d');
  const grid = new Array(cols * rows).fill(null), cells = rec.level.map(o => ({ c: o.c, r: o.r, k: COL_IDS.indexOf(o.col), on: true }));
  cells.forEach(b => { grid[b.r * cols + b.c] = b; });
  const pics = [], boxes = COL_IDS.map((_, k) => usesCol(rec, k) ? boxOf(rec, k) : null);
  let vw = 0, vh = 0, dpr = 1, k = 1, ox = 0, oy = 0, stopped = false, count = null, raf = 0, phase = 'load', t0 = 0, playAt = 0, overAt = 0, last = 0, lastWall = 0;
  let px = W / 2, touch = null, keyL = false, keyR = false, points = 0, broken = 0, walls = 0, left = cells.length, backAt = 0;
  const balls = Array.from({ length: rec.balls }, (_, i) => ({ i, x: 0, y: 0, dx: 0, dy: 0, wait: true, row: 0, trail: [] })), fx = [];
  const dens = canvasDensity();                                                  // device px per CSS px, lowered when frames run slow (density.js)

  const scene0 = scenery(rec);                                                    // the maker's background picture, if any
  /* ---- the picture that rarely changes: background, walls and bricks */
  const rr = (q, x, y, w, h, r) => { q.beginPath(); q.moveTo(x + r, y); q.arcTo(x + w, y, x + w, y + h, r); q.arcTo(x + w, y + h, x, y + h, r); q.arcTo(x, y + h, x, y, r); q.arcTo(x, y, x + w, y, r); q.closePath(); };
  const paintBack = () => {                                                       // in world units; a clip may be set
    const bg = sg.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, BG[0]); bg.addColorStop(1, BG[1]); sg.fillStyle = bg; sg.fillRect(0, 0, W, H); scene0.draw(sg, 0, 0, W, H);
    sg.strokeStyle = 'rgba(255,255,255,.035)'; sg.lineWidth = 1.5; sg.beginPath();
    for (let x = WALL + 60; x < W - WALL; x += 60) { sg.moveTo(x, 0); sg.lineTo(x, H); }
    for (let y = WALL + 60; y < H; y += 60) { sg.moveTo(0, y); sg.lineTo(W, y); }
    sg.stroke();
  };
  const paintBrick = b => {
    const x = AX + b.c * cw + GAP, y = AY + b.r * ch + GAP, w = cw - 2 * GAP, h = ch - 2 * GAP, col = colourOf(COL_IDS[b.k]), im = pics[b.k];
    rr(sg, x + 1, y + 1, w - 2, h - 2, 5);
    if (im) {                                                                      // this brick's part of its colour's picture
      const o = boxes[b.k], s = Math.max(o.w / im.width, o.h / im.height), sx = (im.width - o.w / s) / 2, sy = (im.height - o.h / s) / 2;
      sg.save(); sg.clip(); sg.drawImage(im, sx + (x - o.x) / s, sy + (y - o.y) / s, w / s, h / s, x, y, w, h); sg.restore();
      rr(sg, x + 1, y + 1, w - 2, h - 2, 5); sg.lineWidth = 2.5; sg.strokeStyle = col.c; sg.stroke(); return;
    }
    const gr = sg.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, shade(col.c, .28)); gr.addColorStop(1, col.c); sg.fillStyle = gr; sg.fill();
    sg.lineWidth = 2.5; sg.strokeStyle = col.d; sg.stroke();
    rr(sg, x + 6, y + 5, w - 12, h * .2, h * .1); sg.fillStyle = 'rgba(255,255,255,.35)'; sg.fill();
  };
  const paintAll = () => {
    sg.setTransform(1, 0, 0, 1, 0, 0); sg.fillStyle = '#0a0c1d'; sg.fillRect(0, 0, scene.width, scene.height);
    sg.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
    paintBack();
    sg.fillStyle = '#8b7cf6'; sg.fillRect(0, 0, W, WALL); sg.fillRect(0, 0, WALL, H); sg.fillRect(W - WALL, 0, WALL, H);
    sg.fillStyle = 'rgba(255,255,255,.3)'; sg.fillRect(0, 0, W, 3); sg.fillRect(0, 0, 3, H); sg.fillRect(W - 3, 0, 3, H);
    cells.forEach(b => { if (b.on) paintBrick(b); });
  };
  const paintCell = b => {                                                        // one spot only, cut on whole device pixels
    const s = dpr * k, x0 = Math.round((AX + b.c * cw) * s + dpr * ox), y0 = Math.round((AY + b.r * ch) * s + dpr * oy), x1 = Math.round((AX + (b.c + 1) * cw) * s + dpr * ox), y1 = Math.round((AY + (b.r + 1) * ch) * s + dpr * oy);
    sg.save(); sg.setTransform(1, 0, 0, 1, 0, 0); sg.beginPath(); sg.rect(x0, y0, x1 - x0, y1 - y0); sg.clip();
    sg.setTransform(s, 0, 0, s, dpr * ox, dpr * oy); paintBack(); if (b.on) paintBrick(b); sg.restore();
  };
  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return;
    const d = dens.k(w, h);
    if (w === vw && h === vh && d === dpr && scene.width > 1) return;
    vw = w; vh = h; dpr = d; cv.width = scene.width = Math.round(w * d); cv.height = scene.height = Math.round(h * d);
    const top = Math.max(0, opts.top || 0) + 6, room = Math.max(120, h - top);
    k = Math.min(w / W, room / H); ox = (w - W * k) / 2; oy = top + (room - H * k) * .35;   // spare height mostly goes below, where the thumb is
    paintAll();
  };

  scene0.ready.then(() => Promise.all(COL_IDS.map((_, i) => { const id = usesCol(rec, i) && colImg(rec, i); return id ? picImg(id).then(im => { pics[i] = im; }, () => {}) : null; }))).then(() => {
    if (stopped) return;
    vw = 0; phase = left ? 'intro' : 'none'; t0 = performance.now(); if (left) count = countdown(parent, rec.balls > 1 ? 'Break the bricks and keep the balls up' : 'Break the bricks and keep the ball up', onTouch('Slide your finger to move the paddle', 'Move the mouse or press the left and right arrows'), () => stopped);              // vw = 0: paint again, with the pictures
    if (!left && opts.onFail) opts.onFail('There are no bricks yet. Add some first.');
  });

  /* ---- moving the paddle: the mouse carries it along; a finger drags it from anywhere; arrow keys or A / D */
  const clampP = x => Math.max(WALL + pw / 2, Math.min(W - WALL - pw / 2, x));
  const down = e => { if (e.pointerType !== 'mouse' && touch === null) { touch = { id: e.pointerId, x: e.clientX }; e.preventDefault(); } };
  const move = e => {
    if (e.pointerType === 'mouse') { px = clampP((e.clientX - cv.getBoundingClientRect().left - ox) / k); return; }
    if (!touch || touch.id !== e.pointerId) return;
    px = clampP(px + (e.clientX - touch.x) / k); touch.x = e.clientX;
  };
  const up = e => { if (touch && touch.id === e.pointerId) touch = null; };
  const key = e => {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest('input,textarea'))) return;
    const on = e.type === 'keydown', c = e.key.toLowerCase();
    if (c === 'arrowleft' || c === 'a') keyL = on; else if (c === 'arrowright' || c === 'd') keyR = on; else return;
    e.preventDefault();
  };
  const blur = () => { keyL = keyR = false; };
  cv.addEventListener('pointerdown', down);
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  addEventListener('keydown', key); addEventListener('keyup', key); addEventListener('blur', blur);

  /* ---- the balls */
  const launch = b => { const a = (Math.random() * .5 + .2) * (b.i % 2 ? -1 : 1); b.wait = false; b.dx = Math.sin(a); b.dy = -Math.cos(a); b.row = 0; playSfx('launch', .35); };
  const hitBrick = b => {                                                         // the brick this ball overlaps (the one nearest its middle), or null
    const c0 = Math.floor((b.x - R - AX) / cw), c1 = Math.floor((b.x + R - AX) / cw), r0 = Math.floor((b.y - R - AY) / ch), r1 = Math.floor((b.y + R - AY) / ch);
    let best = null, bd = R * R;
    for (let r = Math.max(0, r0); r <= Math.min(rows - 1, r1); r++) for (let c = Math.max(0, c0); c <= Math.min(cols - 1, c1); c++) {
      const q = grid[r * cols + c]; if (!q || !q.on) continue;
      const x = AX + c * cw + GAP, y = AY + r * ch + GAP, ex = b.x - Math.max(x, Math.min(x + cw - 2 * GAP, b.x)), ey = b.y - Math.max(y, Math.min(y + ch - 2 * GAP, b.y)), d = ex * ex + ey * ey;
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  };
  const clearWall = now => {
    walls++; points += CLEAR_PTS; backAt = now + BACK_MS; playSfx('perfect', .7);
    fx.push({ kind: 'text', x: W / 2, y: AY + AH / 2, at: now, ms: 1500, text: 'Wall cleared! +' + CLEAR_PTS, size: 46 });
    if (opts.onClear) opts.onClear(walls);
  };
  const breakBrick = (q, b, now) => {
    const col = colourOf(COL_IDS[q.k]), x = AX + (q.c + .5) * cw, y = AY + (q.r + .5) * ch, pts = Math.min(50, 10 + b.row * 5);
    q.on = false; left--; broken++; points += pts; paintCell(q);
    playSfx('pop', .55, 1 + Math.min(8, b.row) * .06); b.row++;                   // each one in a row sounds a little higher
    fx.push({ kind: 'text', x, y, at: now, ms: 650, text: '+' + pts, size: 20 + Math.min(8, b.row) });
    for (let i = 0; i < 7; i++) fx.push({ kind: 'bit', x: x + (Math.random() - .5) * cw * .7, y: y + (Math.random() - .5) * ch * .6, vx: (Math.random() - .5) * 320, vy: -Math.random() * 180, c: i % 2 ? col.c : col.d, at: now, ms: 600, s: 5 + Math.random() * 7, rot: Math.random() * 6 });
    if (!left && !backAt) clearWall(now);
    if (opts.onScore) opts.onScore(points);
  };
  const wallSound = now => { if (now - lastWall > 70) { lastWall = now; playSfx('hit_wood', .22, 1.3); } };
  // one ball over dt seconds, in steps shorter than its radius; sideways and up/down are moved and checked one after the
  // other, so a ball sliding under a row of bricks never catches on the seam between two
  const moveBall = (b, dt, now) => {
    let go = v0 * rampAt(now - playAt) * dt; const n = Math.max(1, Math.ceil(go / (R * .6))); go /= n;
    for (let i = 0; i < n; i++) {
      const ox0 = b.x; b.x += b.dx * go;
      if (b.x < WALL + R) { b.x = WALL + R; b.dx = Math.abs(b.dx); wallSound(now); } else if (b.x > W - WALL - R) { b.x = W - WALL - R; b.dx = -Math.abs(b.dx); wallSound(now); }
      let q = hitBrick(b); if (q) { b.x = ox0; b.dx = -b.dx; breakBrick(q, b, now); }
      const oy0 = b.y; b.y += b.dy * go;
      if (b.y < WALL + R) { b.y = WALL + R; b.dy = Math.abs(b.dy); wallSound(now); }
      q = hitBrick(b); if (q) { b.y = oy0; b.dy = -b.dy; breakBrick(q, b, now); }
      if (b.dy > 0 && b.y + R >= PY && b.y < PY + PH * .8 && Math.abs(b.x - px) <= pw / 2 + R * .7) {   // the paddle: the further from its middle, the flatter the angle
        const a = Math.max(-1, Math.min(1, (b.x - px) / (pw / 2))) * MAX_ANGLE + (Math.random() - .5) * .08;   // a touch of chance, so a ball never repeats one path for ever
        b.dx = Math.sin(a); b.dy = -Math.cos(a); b.y = PY - R; b.row = 0; b.hit = now; playSfx('ball', .5);
      }
      if (b.y - R > H) { b.lost = true; return; }
    }
  };
  const step = (dt, now) => {
    if (keyL !== keyR) px = clampP(px + (keyR ? 1 : -1) * 780 * Math.sqrt(rampAt(now - playAt)) * dt);
    balls.forEach(b => {
      if (b.lost) return;
      if (b.wait) { b.x = px + (b.i ? (b.i === 1 ? -1 : 1) * R * 2.2 : 0); b.y = PY - R - 1; if (phase === 'play' && now - playAt >= b.i * NEXT_BALL_MS) launch(b); return; }
      if (phase === 'play') moveBall(b, dt, now);
      b.trail.push(b.x, b.y); if (b.trail.length > 14) b.trail.splice(0, 2);
      if (b.lost) {
        const n = balls.filter(q => !q.lost).length;
        if (n) { playSfx('miss', .5); if (opts.onBall) opts.onBall(n); }
        else { phase = 'over'; overAt = now; playSfx('lose', .6); }
      }
    });
    if (backAt && now >= backAt) {                                                // a cleared wall comes back, each brick once no ball is on its spot
      let waiting = 0;
      cells.forEach(b => {
        if (b.on || b.back === walls) return;
        const x = AX + b.c * cw, y = AY + b.r * ch;
        if (balls.some(q => !q.lost && !q.wait && q.x > x - R * 2 && q.x < x + cw + R * 2 && q.y > y - R * 2 && q.y < y + ch + R * 2)) { waiting++; return; }
        b.on = true; b.back = walls; left++; paintCell(b); fx.push({ kind: 'new', b, at: now, ms: 350 });
      });
      if (!waiting) { backAt = 0; if (!left) { clearWall(now); if (opts.onScore) opts.onScore(points); } }   // all back, and all broken again meanwhile
    }
  };

  /* ---- drawing */
  const frame = now => {
    if (stopped) return;
    dens.frame(now); layout();
    const dt = Math.min(50, last ? now - last : 16) / 1000; last = now;
    if (vw && vh) {
      if (phase === 'intro' && count.over) { phase = 'play'; playAt = now; if (opts.onStart) opts.onStart(); }
      if (phase !== 'load' && phase !== 'over') step(dt, now);
      for (let i = fx.length - 1; i >= 0; i--) if (now - fx[i].at > fx[i].ms) fx.splice(i, 1);
      draw(now);
      if (phase === 'over' && now - overAt > 900) { phase = 'done'; if (opts.onOver) opts.onOver(points, broken, walls); return; }
    }
    raf = requestAnimationFrame(frame);
  };
  const draw = now => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(scene, 0, 0);
    g.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (phase === 'over') { g.fillStyle = `rgba(239,68,68,${.3 * Math.max(0, 1 - (now - overAt) / 500)})`; g.fillRect(0, 0, W, H); }
    [false, true].forEach(words => fx.forEach(f => {                               // the points go over the shards
      if ((f.kind === 'text') !== words) return;
      const p = (now - f.at) / f.ms, e = (now - f.at) / 1000; g.globalAlpha = Math.max(0, 1 - p);
      if (f.kind === 'bit') { g.save(); g.translate(f.x + f.vx * e, f.y + f.vy * e + 700 * e * e); g.rotate(f.rot + e * 8); g.fillStyle = f.c; g.fillRect(-f.s, -f.s / 2, f.s * 2, f.s); g.restore(); }
      else if (f.kind === 'new') { g.fillStyle = '#fff'; rr(g, AX + f.b.c * cw + GAP, AY + f.b.r * ch + GAP, cw - 2 * GAP, ch - 2 * GAP, 5); g.fill(); }
      else { g.font = `900 ${f.size}px system-ui, sans-serif`; g.lineWidth = 6; g.lineJoin = 'round'; g.strokeStyle = 'rgba(10,12,29,.75)'; g.strokeText(f.text, f.x, f.y - p * 26); g.fillStyle = '#fff'; g.fillText(f.text, f.x, f.y - p * 26); }
    }));
    g.globalAlpha = 1;
    // the paddle, dipping when a ball lands on it
    const hit = Math.max(0, ...balls.map(b => b.hit ? 1 - (now - b.hit) / 140 : 0)), y = PY + hit * 5;
    const gr = g.createLinearGradient(0, y, 0, y + PH); gr.addColorStop(0, '#ffe98a'); gr.addColorStop(.45, '#ffd23f'); gr.addColorStop(1, '#d99a06');
    rr(g, px - pw / 2, y, pw, PH, PH / 2); g.fillStyle = gr; g.fill(); g.lineWidth = 2; g.strokeStyle = '#8a5a00'; g.stroke();
    rr(g, px - pw / 2 + 10, y + 4, pw - 20, 4, 2); g.fillStyle = 'rgba(255,255,255,.6)'; g.fill();
    balls.forEach(b => {
      if (b.lost || !b.y) return;
      if (!b.wait) for (let i = 0; i < b.trail.length; i += 2) { g.globalAlpha = .035 * (i + 1); g.fillStyle = '#9fd4ff'; g.beginPath(); g.arc(b.trail[i], b.trail[i + 1], R * (.35 + i / 24), 0, Math.PI * 2); g.fill(); }
      g.globalAlpha = 1; g.fillStyle = '#c9d6ee'; g.beginPath(); g.arc(b.x, b.y, R, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x - R * .16, b.y - R * .18, R * .76, 0, Math.PI * 2); g.fill();
    });
    if (phase === 'play' || phase === 'over' || phase === 'done') return;
    g.fillStyle = '#fff'; g.font = '900 52px system-ui, sans-serif'; g.fillText(phase === 'load' ? 'Loading\u2026' : phase === 'none' ? 'No bricks yet' : '', W / 2, 600);
    if (phase === 'intro') {                                                       // an arrow each side of the paddle
      const s = 8 * Math.sin((now - t0) / 160); g.lineWidth = 6; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#ffd23f'; g.beginPath();
      [-1, 1].forEach(d => { const x = px + d * (pw / 2 + 30 + s); g.moveTo(x, PY - 6); g.lineTo(x + d * 16, PY + 10); g.lineTo(x, PY + 26); }); g.stroke();
    }
  };
  raf = requestAnimationFrame(frame);
  if (window.__pxTest) cv.bkState = () => ({ phase, points, broken, walls, left, ramp: playAt ? rampAt(performance.now() - playAt) : 1, k, ox, oy, px, pw, on: cells.filter(b => b.on).length, balls: balls.map(b => ({ x: b.x, y: b.y, dx: b.dx, dy: b.dy, wait: b.wait, lost: !!b.lost })), aim: x => { px = clampP(x); } });
  return { stop: () => {
    stopped = true; cancelAnimationFrame(raf); cv.removeEventListener('pointerdown', down);
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    removeEventListener('keydown', key); removeEventListener('keyup', key); removeEventListener('blur', blur);
  } };
}
