// Target, a reflex game made in the creator. Targets pop up around the screen and shrink away. One kind is the target
// to tap (rec.good, a colour from COLOURS; a hint chip at the top shows which); the others (rec.bad of them, colours
// bad0..bad4) are wrong. Tapping a right one is a hit (the score); tapping a wrong one, or letting a right one get
// away, is a strike; STRIKES strikes end the run. Targets come faster and live shorter with every hit.
// Settings: speed (SPEEDS), target size (SIZES), the colours and the number of wrong kinds (WRONG).
// Use Images (Premium, games/faces.js): img0 is the right target's picture, img1..img5 the wrong ones', with
// imgBy<k> (a web picture's credit); a target with a picture shows it in a circle, ringed in its colour.
// Record: { id, mode: 'target', speed, size, good, bad, bad0..bad4, useImgs, img0..img5, imgBy0..5, updated, name, level: [], player: {} }.
import { CHIP, bgSvg, scenery } from '../scenery.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { playSfx } from '../sfx.js';
import { rampAt } from '../ramp.js';
import { canvasDensity } from '../density.js';
import { countdown, onTouch } from '../countdown.js';

export const COLOURS = [
  { id: 'red', name: 'Red', c: '#ef4444', d: '#991b1b' },
  { id: 'blue', name: 'Blue', c: '#3b82f6', d: '#1e40af' },
  { id: 'green', name: 'Green', c: '#22c55e', d: '#166534' },
  { id: 'yellow', name: 'Yellow', c: '#facc15', d: '#a16207' },
  { id: 'purple', name: 'Purple', c: '#a855f7', d: '#6b21a8' },
  { id: 'orange', name: 'Orange', c: '#f97316', d: '#9a3412' },
  { id: 'pink', name: 'Pink', c: '#ec4899', d: '#9d174d' },
  { id: 'teal', name: 'Teal', c: '#14b8a6', d: '#115e59' }
];
// life: how long a target stays at the start (ms), every: time between new targets, min: the shortest life it gets to
export const SPEEDS = [
  { id: 'slow', name: 'Slow', life: 2300, every: 950, min: 1150 },
  { id: 'normal', name: 'Normal', life: 1800, every: 780, min: 900 },
  { id: 'fast', name: 'Fast', life: 1400, every: 620, min: 700 },
  { id: 'crazy', name: 'Crazy', life: 1050, every: 500, min: 540 }
];
export const SIZES = [                                                           // radius: a share of the play area's shorter side
  { id: 'small', name: 'Small', f: .065 },
  { id: 'medium', name: 'Medium', f: .09 },
  { id: 'large', name: 'Large', f: .12 }
];
export const WRONG = { min: 1, max: 5, def: 3 };
export const STRIKES = 3;
export const BG = ['#10223f', '#0f5f63'];
const DEF_BAD = ['blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'teal', 'red'];
const pick = (list, id) => list.find(x => x.id === id) || list[1];
export const speedOf = id => pick(SPEEDS, id);
export const sizeOf = id => pick(SIZES, id);
export const colourOf = id => COLOURS.find(c => c.id === id) || COLOURS[0];
const validCol = id => COLOURS.some(c => c.id === id);

export function tidyTarget(r) {
  r.speed = speedOf(r.speed).id; r.size = sizeOf(r.size).id; r.good = colourOf(r.good).id;
  const n = Math.round(+r.bad); r.bad = n >= WRONG.min && n <= WRONG.max ? n : WRONG.def;
  for (let k = 0; k < WRONG.max; k++) {                                          // a wrong kind never has the right one's colour
    if (!validCol(r['bad' + k]) || r['bad' + k] === r.good) r['bad' + k] = DEF_BAD.filter(id => id !== r.good)[k % 7];
  }
  r.useImgs = r.useImgs === true;
  for (let k = 0; k <= WRONG.max; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id);
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    const by = r['imgBy' + k];
    if (web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  }
  return r;
}
// kind k (0 = the right target, 1.. the wrong ones): its colour and picture id (or null)
export const kindCol = (r, k) => colourOf(k === 0 ? r.good : r['bad' + (k - 1)]);
export const kindImg = (r, k) => r.useImgs && k <= r.bad && r['img' + k] ? r['img' + k] : null;
// what to tap, in words: 'red targets' or 'the castle' / 'the picture'
export const aimText = r => { const im = kindImg(r, 0); return im ? (isWebPic(im) ? 'the picture' : 'the ' + picOf(im).name.toLowerCase()) : kindCol(r, 0).name.toLowerCase() + ' targets'; };

// SVG of one target: a bullseye in its colour, or its picture in a circle ringed in the colour
const bull = (cx, cy, r, col, sym) => sym
  ? `<g clip-path="url(#${sym}c)"><use href="#${sym}" x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}"/></g><circle cx="${cx}" cy="${cy}" r="${r - r * .06}" fill="none" stroke="${col.c}" stroke-width="${r * .12}"/>`
  : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${col.c}"/><circle cx="${cx}" cy="${cy}" r="${r * .72}" fill="#fff"/><circle cx="${cx}" cy="${cy}" r="${r * .48}" fill="${col.c}"/><circle cx="${cx}" cy="${cy}" r="${r * .2}" fill="#fff"/>`;
export function targetIconSvg(col, img) {                                        // a button icon (40 x 40); img: a picture id or null
  if (!img) return `<svg viewBox="0 0 40 40">${bull(20, 20, 17, col)}</svg>`;
  return `<svg viewBox="0 0 40 40"><defs><clipPath id="ti${col.id}c"><circle cx="20" cy="20" r="17"/></clipPath><symbol id="ti${col.id}" viewBox="0 0 960 720" preserveAspectRatio="xMidYMid slice"><image href="${picOf(img).src}" width="960" height="720"/></symbol></defs>${bull(20, 20, 17, col, 'ti' + col.id)}</svg>`;
}
// the thumbnail: the right target big in the middle with a crosshair, wrong ones around it
export function targetSvg(recIn, uid = '') {
  const r = tidyTarget({ ...recIn }), id = 'tg' + String(uid).replace(/[^\w-]/g, ''), f = sizeOf(r.size).f / .09;
  const spots = [[120, 92, 40], [44, 48, 22], [198, 132, 24], [200, 40, 17], [46, 140, 19], [150, 156, 14]];
  let defs = `<linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${BG[0]}"/><stop offset="1" stop-color="${BG[1]}"/></linearGradient>`, t = '';
  for (let k = 0; k <= r.bad; k++) { const im = kindImg(r, k); if (im) defs += `<symbol id="${id}s${k}" viewBox="0 0 960 720" preserveAspectRatio="xMidYMid slice"><image href="${picOf(im).src}" width="960" height="720"/></symbol>`; }
  spots.forEach(([x, y, rad], i) => {
    const k = i === 0 ? 0 : 1 + (i - 1) % r.bad, rr = rad * Math.min(1.25, Math.max(.75, f)), im = kindImg(r, k);
    if (im) defs += `<clipPath id="${id}s${k}p${i}c"><circle cx="${x}" cy="${y}" r="${rr}"/></clipPath><symbol id="${id}s${k}p${i}" viewBox="0 0 960 720" preserveAspectRatio="xMidYMid slice"><use href="#${id}s${k}" width="960" height="720"/></symbol>`;
    t += bull(x, y, rr, kindCol(r, k), im ? id + 's' + k + 'p' + i : null);
  });
  const rr = 40 * Math.min(1.25, Math.max(.75, f));
  t += `<g stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".9"><path d="M120 ${92 - rr - 12}v14M120 ${92 + rr - 2}v14M${120 - rr - 12} 92h14M${120 + rr - 2} 92h14"/></g>`;
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs><rect width="240" height="180" fill="url(#${id}g)"/>${bgSvg(r, 0, 0, 240, 180)}${t}</svg>`;
}

// playTarget(parent, rec, opts) -> { stop }. opts: top (keep clear of a score bar), onStart(), onScore(hits),
// onStrike(strikes), onOver(hits).
const MAX_LIVE = 6, POP_MS = 150, OUT_MS = 160;
export function playTarget(parent, recIn, opts = {}) {
  const rec = tidyTarget({ ...recIn }), sp = speedOf(rec.speed), sz = sizeOf(rec.size), kinds = rec.bad + 1;
  parent.textContent = '';
  const cv = document.createElement('canvas'); cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  parent.appendChild(cv);
  const g = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, stopped = false, count = null, raf = 0, phase = 'load', t0 = 0, playAt = 0, overAt = 0, nextAt = 0, hits = 0, strikes = 0, life = sp.life, every = sp.every, flash = 0, missText = null;
  const targets = [], fx = [], pics = [];
  const dens = canvasDensity();                                                  // device px per CSS px, lowered when frames run slow (density.js)
  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return;
    const k = dens.k(w, h);
    if (w === W && h === H && k === dpr) return;
    W = w; H = h; dpr = k; cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  };
  const top = () => Math.max(0, opts.top || 0) + 12, chipH = () => Math.max(34, Math.min(46, H * .06));
  const area = () => { const y0 = top() + chipH() + 34, pad = Math.max(8, Math.min(W, H) * .03); return { x0: pad, y0, x1: W - pad, y1: H - pad }; };
  const radius = () => { const a = area(); return Math.max(20, Math.min(90, Math.min(a.x1 - a.x0, a.y1 - a.y0) * sz.f)); };
  const scene = scenery(rec);                                                     // the background picture, if one is set (scenery.js)
  Promise.all([scene.ready, ...Array.from({ length: kinds }, (_, k) => { const id = kindImg(rec, k); return id ? picImg(id).then(im => { pics[k] = im; }, () => {}) : null; })])
    .then(() => { if (!stopped) { phase = 'intro'; t0 = performance.now(); count = countdown(parent, 'Tap only ' + aimText(rec), onTouch('Tap', 'Click') + ' them before they shrink away', () => stopped); } });

  const spawn = now => {
    const live = targets.filter(t => !t.out);
    if (live.length >= MAX_LIVE) return;
    const goodLive = live.some(t => t.k === 0);
    const k = (!goodLive && Math.random() < .75) || Math.random() < .4 ? 0 : 1 + Math.floor(Math.random() * rec.bad);
    const a = area(), r = radius() * (.9 + Math.random() * .2);
    for (let tries = 0; tries < 24; tries++) {
      const x = a.x0 + r + Math.random() * Math.max(0, a.x1 - a.x0 - 2 * r), y = a.y0 + r + Math.random() * Math.max(0, a.y1 - a.y0 - 2 * r);
      if (live.every(t => Math.hypot(t.x - x, t.y - y) > t.r + r + 10)) { targets.push({ k, x, y, r, born: now, life: life / rampAt(now - playAt), out: 0 }); return; }
    }
  };
  const strike = (x, y, now, text) => {
    strikes++; flash = now; fx.push({ kind: 'x', x, y, at: now, text }); playSfx(text === 'Missed!' ? 'miss' : 'wrong', .6);
    if (opts.onStrike) opts.onStrike(strikes);
    if (strikes >= STRIKES) { phase = 'over'; overAt = now; setTimeout(() => { if (!stopped) playSfx('lose', .6); }, 350); targets.forEach(t => { if (!t.out) t.out = now; }); }
  };
  const down = e => {
    if (phase !== 'play') return;
    const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, now = performance.now();
    let hit = null;
    for (let i = targets.length - 1; i >= 0; i--) { const t = targets[i]; if (!t.out && Math.hypot(t.x - x, t.y - y) <= t.r * 1.15) { hit = t; break; } }
    if (!hit) return;
    hit.out = now; hit.tapped = true;
    if (hit.k === 0) {
      hits++; playSfx('pop', .65); fx.push({ kind: 'ring', x: hit.x, y: hit.y, r: hit.r, c: kindCol(rec, 0).c, at: now });
      life = Math.max(sp.min, life * .97); every = Math.max(sp.min * .45, every * .97);
      if (opts.onScore) opts.onScore(hits);
    } else strike(hit.x, hit.y, now, 'Wrong one!');
  };
  cv.addEventListener('pointerdown', down);

  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const drawKind = (k, x, y, r) => {                                             // one target: bullseye, or picture ringed in its colour
    const col = kindCol(rec, k), im = pics[k];
    if (im) {
      g.save(); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.clip();
      const s = Math.max(2 * r / im.width, 2 * r / im.height); g.drawImage(im, x - im.width * s / 2, y - im.height * s / 2, im.width * s, im.height * s); g.restore();
      g.beginPath(); g.arc(x, y, r - r * .06, 0, Math.PI * 2); g.lineWidth = r * .12; g.strokeStyle = col.c; g.stroke();
      return;
    }
    [[1, col.c], [.72, '#fff'], [.48, col.c], [.2, '#fff']].forEach(([f, c]) => { g.beginPath(); g.arc(x, y, r * f, 0, Math.PI * 2); g.fillStyle = c; g.fill(); });
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.lineWidth = Math.max(1.5, r * .05); g.strokeStyle = col.d; g.stroke();
  };
  const frame = now => {
    if (stopped) return;
    dens.frame(now); layout();
    if (W && H) {
      if (phase === 'intro' && count.over) { phase = 'play'; nextAt = playAt = now; if (opts.onStart) opts.onStart(); }
      if (phase === 'play') {
        if (now >= nextAt) { spawn(now); nextAt = now + every / rampAt(now - playAt) * (.75 + Math.random() * .5); }   // 10% faster every 5 s (ramp.js)
        targets.forEach(t => { if (!t.out && now - t.born > t.life) { t.out = now; if (t.k === 0 && phase === 'play') strike(t.x, t.y, now, 'Missed!'); } });
      }
      for (let i = targets.length - 1; i >= 0; i--) if (targets[i].out && now - targets[i].out > OUT_MS) targets.splice(i, 1);
      for (let i = fx.length - 1; i >= 0; i--) if (now - fx[i].at > 700) fx.splice(i, 1);
      draw(now);
      if (phase === 'over' && now - overAt > 900) { phase = 'done'; if (opts.onOver) opts.onOver(hits); return; }
    }
    raf = requestAnimationFrame(frame);
  };
  const draw = now => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = g.createLinearGradient(0, 0, W * .6, H); bg.addColorStop(0, BG[0]); bg.addColorStop(1, BG[1]); g.fillStyle = bg; g.fillRect(0, 0, W, H); scene.draw(g, 0, 0, W, H);
    if (flash && now - flash < 260) { g.fillStyle = `rgba(239,68,68,${.28 * (1 - (now - flash) / 260)})`; g.fillRect(0, 0, W, H); }
    // the hint chip: "Tap only [target] red targets"
    const ch = chipH(), ty = top(), fs = Math.round(ch * .42), sw = ch * .72;
    g.font = '800 ' + fs + 'px system-ui, sans-serif'; g.textBaseline = 'middle';
    const t1 = 'Tap only', t2 = aimText(rec), w1 = g.measureText(t1).width, w2 = g.measureText(t2).width, cw = w1 + w2 + sw + ch * 1.1, cx = (W - cw) / 2;
    rr(cx, ty, cw, ch, ch / 2); g.fillStyle = scene.id ? CHIP : 'rgba(255,255,255,.12)'; g.fill();
    const pulse = phase === 'intro' ? .5 + .5 * Math.sin((now - t0) / 140) : 0;
    g.fillStyle = '#fff'; g.fillText(t1, cx + ch * .4, ty + ch / 2);
    g.save(); g.translate(cx + ch * .4 + w1 + ch * .2 + sw / 2, ty + ch / 2); g.scale(1 + pulse * .15, 1 + pulse * .15); drawKind(0, 0, 0, sw / 2); g.restore();
    g.fillStyle = pics[0] ? '#ffd23f' : kindCol(rec, 0).c; g.fillText(t2, cx + ch * .4 + w1 + ch * .3 + sw + ch * .1, ty + ch / 2);
    // strikes: STRIKES marks under the chip, red once used
    const ms = 11, gap = 30, sx = W / 2 - gap * (STRIKES - 1) / 2, sy = ty + ch + 18;
    for (let i = 0; i < STRIKES; i++) {
      const on = i < strikes, x = sx + i * gap;
      g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = on ? '#ef4444' : scene.id ? 'rgba(10,14,36,.45)' : 'rgba(255,255,255,.22)';
      g.beginPath(); g.moveTo(x - ms / 1.6, sy - ms / 1.6); g.lineTo(x + ms / 1.6, sy + ms / 1.6); g.moveTo(x + ms / 1.6, sy - ms / 1.6); g.lineTo(x - ms / 1.6, sy + ms / 1.6); g.stroke();
    }
    if (phase === 'load') {
      g.fillStyle = 'rgba(255,255,255,.85)'; g.textAlign = 'center'; g.font = '900 ' + Math.round(Math.min(W, H) * .07) + 'px system-ui, sans-serif';
      g.fillText('Loading\u2026', W / 2, H / 2); g.textAlign = 'left';
    }
    targets.forEach(t => {
      const a = now - t.born, pop = Math.min(1, a / POP_MS), out = t.out ? Math.max(0, 1 - (now - t.out) / OUT_MS) : 1;
      const s = (pop < 1 ? 1 - Math.pow(1 - pop, 3) * 1.1 + Math.sin(pop * Math.PI) * .12 : 1) * (t.out ? (t.tapped ? 1 + (1 - out) * .3 : out) : 1);
      g.globalAlpha = out; drawKind(t.k, t.x, t.y, t.r * Math.max(.01, s));
      if (!t.out) {                                                              // time left: an arc around it
        const left = Math.max(0, 1 - a / t.life);
        g.beginPath(); g.arc(t.x, t.y, t.r + 6, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2); g.lineWidth = 3; g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.7)'; g.stroke();
      }
      g.globalAlpha = 1;
    });
    fx.forEach(f => {
      const p = (now - f.at) / 700;
      if (f.kind === 'ring') { g.globalAlpha = 1 - p; g.beginPath(); g.arc(f.x, f.y, f.r * (1 + p * .9), 0, Math.PI * 2); g.lineWidth = 5 * (1 - p) + 1; g.strokeStyle = f.c; g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 22px system-ui, sans-serif'; g.fillText('+1', f.x, f.y - f.r - 14 - p * 24); g.textAlign = 'left'; }
      else { g.globalAlpha = 1 - p; const m = 22; g.lineWidth = 7; g.lineCap = 'round'; g.strokeStyle = '#ef4444'; g.beginPath(); g.moveTo(f.x - m, f.y - m); g.lineTo(f.x + m, f.y + m); g.moveTo(f.x + m, f.y - m); g.lineTo(f.x - m, f.y + m); g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 20px system-ui, sans-serif'; g.fillText(f.text, f.x, f.y - m - 14 - p * 20); g.textAlign = 'left'; }
      g.globalAlpha = 1;
    });
  };
  raf = requestAnimationFrame(frame);
  if (window.__pxTest) cv.tgState = () => { const b = cv.getBoundingClientRect(); return { phase, hits, strikes, life, ramp: rampAt(performance.now() - playAt), targets: targets.filter(t => !t.out).map(t => ({ k: t.k, x: b.left + t.x, y: b.top + t.y, r: t.r })) }; };
  return { stop: () => { stopped = true; cancelAnimationFrame(raf); cv.removeEventListener('pointerdown', down); } };
}
