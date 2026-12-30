// Wing It, a reflex game: a bird flies to the right and falls unless the player taps to flap. Obstacles stand on the
// ground and hang from above with an opening between them; each one flown through scores PTS and makes the bird
// SPEED_UP faster (logic.js; this takes the place of the other reflex games' speed-up over time, ramp.js). Touching
// an obstacle or the ground ends the run. The first tap starts it.
// Use Images (Premium, games/faces.js): img0..img3, which the obstacles take turns through, stacked up each obstacle in
// place of its texture (the rim at the opening keeps the texture); imgBy<k> a web picture's credit.
// Record: { id, mode: 'wingit', bird, speed, dist, tex, useImgs, img0..img3, imgBy0..3, music, updated, name, level: [], player: {} }.
import { bgOf, bgSrcOf, bgSvg } from '../scenery.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { playSfx } from '../sfx.js';
import { canvasDensity } from '../density.js';
import { countdown, onTouch } from '../countdown.js';
import { matImg, matSrc, materialsReady } from '../materials.js';
import { sceneSrc } from '../platformer/backgrounds.js';
import { WING_ART as ART } from './wingit-data.js';
import { loadPic } from '../art.js';
import { FALL, FLAP, GAP, GRAV, GROUND, H, LIP, LIP_H, PICS, PTS, PW, R, birdOf, distOf, nextGap, speedAt, speedOf, texOf, tidyBase } from './logic.js';

export const BG = ['#6ec3ff', '#5fae4b'];
export function tidyWing(r) {
  tidyBase(r); r.useImgs = r.useImgs === true;
  for (let k = 0; k < PICS; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id), by = r['imgBy' + k];
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    if (web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  }
  return r;
}
const slots = r => Array.from({ length: PICS }, (_, k) => k).filter(k => r.useImgs && r['img' + k]);
export const usedImgs = r => slots(r).map(k => r['img' + k]);
export const overText = n => n === 1 ? '1 obstacle cleared.' : n + ' obstacles cleared.';

/* ---- SVG: icons and thumbnails. A bird's art is a strip of 3 frames: wing up, level, down */
const figure = (id, i, x, y, w) => { const A = ART[birdOf(id).id]; return `<svg x="${x}" y="${y}" width="${w}" height="${w * A.h / A.w}" viewBox="${A.w * i} 0 ${A.w} ${A.h}"><image href="${A.src}" width="${A.w * 3}" height="${A.h}"/></svg>`; };
export const birdIcon = id => { const A = ART[birdOf(id).id], h = 60 * A.h / A.w; return `<svg viewBox="0 0 60 60">${figure(id, 0, 0, (60 - h) / 2, 60)}</svg>`; };
// one obstacle in an SVG: x its middle, cy the opening's middle, u units to SVG, its body a pattern of the texture or a picture
function pipeSvg(r, id, n, x, cy, u, h, img, gap = GAP) {
  const t = texOf(r.tex), w = PW * u, a = cy - gap * u / 2, b = cy + gap * u / 2, lw = w + LIP * 2 * u, lh = LIP_H * u, tile = w * .6, p = id + 'p' + n;
  const pat = (q, src, s, ox, oy) => `<pattern id="${q}" patternUnits="userSpaceOnUse" x="${ox}" y="${oy}" width="${s}" height="${s}"><image href="${src}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid slice"/></pattern>`;
  const box = (bx, by, bw, bh, q) => `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="url(#${q})"/><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="url(#${id}s)" stroke="${t.c}" stroke-width="${7 * u}"/>`;
  return `<defs>${pat(p + 't', matSrc(t.id), tile, x - w / 2, b)}${img ? pat(p + 'i', picOf(img).src, w, x - w / 2, b + lh) : ''}</defs>`
    + box(x - w / 2, -10, w, a + 10, img ? p + 'i' : p + 't') + box(x - w / 2, b, w, h - b, img ? p + 'i' : p + 't') + box(x - lw / 2, a - lh, lw, lh, p + 't') + box(x - lw / 2, b, lw, lh, p + 't');
}
const shade = id => `<defs><linearGradient id="${id}s"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset=".25" stop-color="#fff" stop-opacity=".3"/><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></linearGradient></defs>`;
export const texIcon = (id, img = null) => { const r = { tex: id }, q = 'wi' + id; return `<svg viewBox="0 0 60 60">${shade(q)}${pipeSvg(r, q, 0, 30, 30, .34, 62, img, 56)}</svg>`; };
export function wingSvg(recIn, uid = '') {
  const r = tidyWing({ ...recIn }), id = 'wi' + String(uid + (recIn.id || '')).replace(/[^\w-]/g, ''), im = usedImgs(r), u = .27, g = 162;
  const gap = { close: 82, medium: 108, far: 138 }[r.dist];
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${shade(id)}${bgSvg(r, 0, 0, 240, 170) || `<image href="${ART.back.src}" width="240" height="180" preserveAspectRatio="xMidYMax slice"/>`}`
    + [[0, 66], [1, 104], [2, 78]].map(([i, cy]) => pipeSvg(r, id, i, 120 + (i - .5) * gap, cy, u, g, im.length ? im[i % im.length] : null)).join('')
    + `<defs><pattern id="${id}g" patternUnits="userSpaceOnUse" y="${g}" width="18" height="18"><image href="${matSrc('dirt')}" width="18" height="18"/></pattern></defs><rect y="${g}" width="240" height="20" fill="url(#${id}g)"/><rect y="${g}" width="240" height="4.5" fill="#5bbf6a"/>${figure(r.bird, 0, 98, 66, 40)}</svg>`;
}

/* -------------------------------------------------------------------- play */
const OVER_MS = 1300, STEP = 1 / 120, BIRD_W = 92, FIRST = 620, TILE = 64;         // BIRD_W: the art's width; FIRST: from the start to the first obstacle
// playWing(parent, rec, opts) -> { stop, flap }. opts: top (keep clear of a score bar), keys (listen for Space, Enter, W
// and the up arrow itself; the feed passes flaps in through ctx.onSpace instead), onStart(), onScore(points, obstacles
// cleared), onOver(points, cleared).
export function playWing(parent, recIn, opts = {}) {
  const rec = tidyWing({ ...recIn }), gapD = distOf(rec.dist).d, tex = texOf(rec.tex), A = ART[rec.bird], ids = usedImgs(rec);
  parent.textContent = '';
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), back = document.createElement('canvas');
  cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Wing It: tap to flap through the openings');
  parent.appendChild(cv);
  let vw = 0, vh = 0, dpr = 1, k = 1, VW = 400, VB = H, top = 0, bx = 120, stopped = false, raf = 0, phase = 'load', last = 0, acc = 0, overAt = 0, flapAt = -1e9;
  let dist = 0, y = 380, vy = 0, turn = 0, cleared = 0, speed = speedOf(rec.speed).v, scroll = 0, bird = null, scene = null, hitAt = -1e9, bodies = [], lip = null;
  const pipes = [], fx = [], feathers = [], pics = [], dens = canvasDensity();      // device px per CSS px, lowered when frames run slow (density.js)
  Promise.all([loadPic(A.src).then(i => { bird = i; }), loadPic(bgOf(rec) ? bgSrcOf(rec) : sceneSrc('mountains')).then(i => { scene = i; }), materialsReady(), ...ids.map((id, i) => picImg(id).then(im => { pics[i] = im; }, () => {}))])
    .then(() => { if (!stopped) { vw = 0; phase = 'ready'; countdown(parent, 'Fly through the openings', onTouch('Tap', 'Click or press Space') + ' to flap. It starts by itself', () => stopped, begin); } });                   // vw = 0: laid out again, now with the pictures

  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return;
    const d = dens.k(w, h); if (w === vw && h === vh && d === dpr) return;
    vw = w; vh = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
    k = (h - (opts.bottom || 0)) / H; VW = w / k; VB = h / k;                       // VB: the screen's bottom edge, below H by the home indicator's strip (only ground there)
    bx = Math.min(VW * .3, 250); top = Math.min(260, Math.max(0, opts.top || 0) / k);
    paint();
  };
  // drawn once per size: the scenery with its mirror image beside it (so it repeats), and the obstacles' bodies and rim
  const paint = () => {
    if (phase === 'load' && !bird) return;
    const s = k * dpr;
    if (scene) {
      const h = GROUND * s, w = h * scene.naturalWidth / scene.naturalHeight; back.width = Math.round(w) * 2; back.height = Math.ceil(h);
      const c = back.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(scene, 0, 0, Math.round(w), back.height); c.translate(back.width, 0); c.scale(-1, 1); c.drawImage(scene, 0, 0, Math.round(w), back.height);
    }
    const part = (w, h, im) => {                                                  // a stretch of obstacle: tiles or a picture over and over, shaded round, with dark sides
      const c = canvas(w * s, h * s), q = c.getContext('2d'); q.scale(s, s); q.imageSmoothingQuality = 'high'; q.fillStyle = tex.c; q.fillRect(0, 0, w, h);
      if (im) { const S = Math.min(im.width, im.height); for (let b = 0; b < h; b += w) q.drawImage(im, (im.width - S) / 2, (im.height - S) / 2, S, S, 0, b, w, w); }
      else { const t = matImg(tex.id); if (t && t.naturalWidth) for (let a = 0; a < w; a += TILE) for (let b = 0; b < h; b += TILE) q.drawImage(t, a, b, TILE + .5, TILE + .5); }
      const f = q.createLinearGradient(0, 0, w, 0), dim = im ? .6 : 1; f.addColorStop(0, `rgba(255,255,255,${.12 * dim})`); f.addColorStop(.25, `rgba(255,255,255,${.3 * dim})`); f.addColorStop(.55, 'rgba(0,0,0,0)'); f.addColorStop(1, `rgba(0,0,0,${.38 * dim})`);
      q.fillStyle = f; q.fillRect(0, 0, w, h); q.fillStyle = tex.c; q.fillRect(0, 0, 4, h); q.fillRect(w - 4, 0, 4, h); return c;
    };
    bodies = ids.length ? ids.map((_, i) => part(PW, GROUND, pics[i])) : [part(PW, GROUND, null)];
    lip = part(PW + LIP * 2, LIP_H, null); const q = lip.getContext('2d'); q.strokeStyle = tex.c; q.lineWidth = 8; q.strokeRect(0, 0, PW + LIP * 2, LIP_H);
  };

  const begin = () => { phase = 'play'; if (opts.onStart) opts.onStart(); if (opts.onScore) opts.onScore(0, 0); flap(); };   // the countdown is over: off it goes, with a first flap
  const flap = () => {
    if (stopped || phase !== 'play') return;
    vy = -FLAP; flapAt = performance.now(); playSfx('flap', .45);
  };
  const down = e => { if (e.pointerType === 'mouse' && e.button) return; e.preventDefault(); flap(); };
  const key = e => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest('input,textarea,button'))) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') { e.preventDefault(); flap(); }
  };
  cv.addEventListener('pointerdown', down); if (opts.keys) addEventListener('keydown', key);

  const more = () => {                                                            // obstacles are made as they come into view: x along the flight
    while (!pipes.length || pipes[pipes.length - 1].x < dist + VW - bx + 200) {
      const l = pipes[pipes.length - 1], n = l ? l.n + 1 : 0; pipes.push({ n, x: l ? l.x + gapD : Math.max(FIRST, VW - bx + 80), y: nextGap(rec, n, l ? l.y : null, top) });
    }
    while (pipes[0].x < dist - bx - PW) pipes.shift();
  };
  const crash = snd => {
    phase = 'fall'; hitAt = overAt = performance.now(); vy = Math.min(vy, -260); playSfx(snd, .8); playSfx('hurt', .5); setTimeout(() => { if (!stopped) playSfx('lose', .5); }, 260);
    for (let i = 0; i < 9; i++) feathers.push({ x: bx, y, vx: (Math.random() - .5) * 320, vy: -Math.random() * 260, a: Math.random() * 6, s: 6 + Math.random() * 7 });
  };
  // the bird's circle against the box [x0, x1] x [y0, y1]
  const hits = (x0, x1, y0, y1) => { const a = dist - Math.max(x0, Math.min(x1, dist)), b = y - Math.max(y0, Math.min(y1, y)); return a * a + b * b < R * R; };
  const step = () => {
    vy = Math.min(FALL, vy + GRAV * STEP); y += vy * STEP;
    if (y < top + R) { y = top + R; vy = Math.max(vy, 0); }                         // the highest it flies: under the score bar, so nobody goes over an obstacle
    if (phase === 'fall') { if (y > GROUND - R) { y = GROUND - R; vy = 0; } return; }
    speed += (speedAt(rec, cleared) - speed) * Math.min(1, STEP * 4);               // eases up to the new speed
    dist += speed * STEP; scroll += speed * STEP;
    for (const p of pipes) {
      if (p.x - PW / 2 - LIP - R > dist) break;
      const a = p.y - GAP / 2, b = p.y + GAP / 2;
      if (hits(p.x - PW / 2, p.x + PW / 2, -200, a) || hits(p.x - PW / 2, p.x + PW / 2, b, H) || hits(p.x - PW / 2 - LIP, p.x + PW / 2 + LIP, a - LIP_H, a) || hits(p.x - PW / 2 - LIP, p.x + PW / 2 + LIP, b, b + LIP_H)) { crash('hit_' + tex.snd); return; }
      if (!p.done && dist - R > p.x + PW / 2) {                                      // through it
        p.done = 1; cleared++; playSfx(cleared % 10 ? 'coin' : 'nice', .4); fx.push({ x: bx + 10, y: y - 54, at: performance.now(), text: '+' + PTS });
        if (opts.onScore) opts.onScore(cleared * PTS, cleared);
      }
    }
    if (y > GROUND - R) { y = GROUND - R; crash('drop'); }
  };

  const frame = now => {
    if (stopped) return;
    dens.frame(now); layout();
    const dt = Math.min(.05, last ? (now - last) / 1000 : 0); last = now;
    if (vw) {
      if (phase === 'ready') { y = (top + GROUND) / 2 - 30 + Math.sin(now / 300) * 9; scroll += speed * dt; vy = 0; }
      else if (phase !== 'load') { if (phase === 'play') more(); for (acc += dt; acc >= STEP; acc -= STEP) if (phase !== 'over') step(); }
      const want = phase === 'fall' ? 1.4 : phase === 'ready' ? 0 : vy < 60 ? -.36 : Math.min(1.1, (vy - 60) / 480); turn += (want - turn) * (1 - Math.exp(-dt * (vy < 60 ? 18 : 8)));   // nose up on a flap, down as it falls
      draw(now, dt);
      if (phase === 'fall' && now - overAt > OVER_MS) { phase = 'over'; if (opts.onOver) opts.onOver(cleared * PTS, cleared); return; }
    }
    raf = requestAnimationFrame(frame);
  };
  const outlined = (t, a, b, size, col) => { g.font = `900 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = size * .24; g.lineJoin = 'round'; g.strokeStyle = 'rgba(16,36,60,.82)'; g.strokeText(t, a, b); g.fillStyle = col; g.fillText(t, a, b); };
  const draw = (now, dt) => {
    const s = k * dpr; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = BG[0]; g.fillRect(0, 0, cv.width, cv.height);
    if (scene && back.width > 1) for (let a = -((scroll * .25 * s) % back.width); a < cv.width; a += back.width) g.drawImage(back, Math.round(a), 0);
    const shake = phase === 'fall' ? Math.max(0, 1 - (now - hitAt) / 260) * 9 : 0;
    g.setTransform(s, 0, 0, s, shake * Math.sin(now / 14) * s, 0); g.imageSmoothingQuality = 'high';
    if (phase === 'load') { outlined('Loading\u2026', VW / 2, 430, 44, '#fff'); return; }
    pipes.forEach(p => {
      const x = p.x - dist + bx, a = p.y - GAP / 2, b = p.y + GAP / 2, B = bodies[p.n % bodies.length]; if (x > VW + PW || x < -PW) return;
      const cut = (y0, y1, from) => { const n = Math.max(0, y1 - y0); if (n) g.drawImage(B, 0, from * s, B.width, Math.min(B.height, n * s), x - PW / 2, y0, PW, n); };
      cut(0, a, 0); cut(b + LIP_H - 2, GROUND, 0);
      g.drawImage(lip, x - PW / 2 - LIP, a - LIP_H, PW + LIP * 2, LIP_H); g.drawImage(lip, x - PW / 2 - LIP, b, PW + LIP * 2, LIP_H);
    });
    // the ground, moving with the obstacles
    const dirt = matImg('dirt'), off = scroll % TILE; g.fillStyle = '#8b5a2b'; g.fillRect(-20, GROUND, VW + 40, VB - GROUND + 2);
    if (dirt && dirt.naturalWidth) for (let a = -off - TILE; a < VW + TILE; a += TILE) for (let b = GROUND; b < VB; b += TILE) g.drawImage(dirt, a, b, TILE + .5, TILE + .5);
    g.fillStyle = '#5bbf6a'; g.fillRect(-20, GROUND, VW + 40, 18); g.fillStyle = '#3f9a50';
    for (let a = -off - TILE; a < VW + TILE; a += TILE / 2) { g.beginPath(); g.moveTo(a, GROUND + 17); g.lineTo(a + 16, GROUND + 27); g.lineTo(a + 32, GROUND + 17); g.fill(); }
    if (bird) {
      const f = now - flapAt, fr = phase === 'ready' ? [0, 1, 2, 1][Math.floor(now / 110) % 4] : phase === 'fall' ? 0 : f < 70 ? 0 : f < 130 ? 1 : f < 250 ? 2 : f < 320 ? 1 : 0, bh = BIRD_W * A.h / A.w;   // each tap beats the wing down once
      g.save(); g.translate(bx, y); g.rotate(turn); g.drawImage(bird, fr * A.w, 0, A.w, A.h, -BIRD_W / 2, -bh / 2, BIRD_W, bh); g.restore();
    }
    g.fillStyle = '#fff'; feathers.forEach(o => { o.vy += 420 * dt; o.vx *= 1 - dt * 1.5; o.x += o.vx * dt; o.y += o.vy * dt; o.a += dt * 4; g.save(); g.globalAlpha = Math.max(0, 1 - (now - hitAt) / 1100); g.translate(o.x, o.y); g.rotate(o.a); g.beginPath(); g.ellipse(0, 0, o.s, o.s * .38, 0, 0, 7); g.fill(); g.restore(); });
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i], p = (now - f.at) / 700; if (p >= 1) { fx.splice(i, 1); continue; } g.globalAlpha = 1 - p * p; outlined(f.text, f.x, f.y - p * 50, 32, '#ffe58a'); g.globalAlpha = 1; }
    if (phase === 'play' || phase === 'fall') outlined(String(cleared), VW / 2, top + 62, 66, '#fff');
    if (phase === 'fall' && now - hitAt < 90) { g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(-20, 0, VW + 40, VB); }
  };
  raf = requestAnimationFrame(frame);
  if (window.__pxTest) cv.wiState = () => ({ phase, y, vy, dist, speed, cleared, points: cleared * PTS, k, VW, top, bx, turn, pipes: pipes.map(p => ({ n: p.n, x: p.x, y: p.y, done: !!p.done })) });
  return { flap, stop: () => { stopped = true; cancelAnimationFrame(raf); cv.removeEventListener('pointerdown', down); removeEventListener('keydown', key); cv.remove(); } };
}
