// Balloon Pop, a reflex game made in the creator. Balloons of several colours rise from the bottom of the screen,
// swaying, and float off the top. One colour is the one to pop (rec.good, from Target's COLOURS; a hint chip at the top
// shows which); the others (rec.colors - 1 of them, colours bad0..bad4) are wrong. Popping a right one is a hit (the
// score); popping a wrong one, or letting a right one float away, is a strike; STRIKES strikes end the run. Balloons come
// faster and rise quicker with every hit.
// Settings: speed (SPEEDS), the colour to pop, how many colours there are (COLOR_N) and the wrong ones' colours.
// Use Images (Premium, games/faces.js): img0 is the right balloon's picture, img1..img5 the wrong ones', with
// imgBy<k> (a web picture's credit); a balloon with a picture shows it inside the balloon, rimmed in its colour.
// Record: { id, mode: 'balloon', speed, good, colors, bad0..bad4, useImgs, img0..img5, imgBy0..5, updated, name, level: [], player: {} }.
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { COLOURS, colourOf } from '../target/engine.js';
import { playSfx } from '../sfx.js';
import { rampAt } from '../ramp.js';
import { canvasDensity } from '../density.js';
import { countdown, onTouch } from '../countdown.js';

export { COLOURS };
// rise: ms to float up the whole screen at the start, every: ms between balloons, min: the quickest rise it gets to
export const SPEEDS = [
  { id: 'slow', name: 'Slow', rise: 6500, every: 950, min: 3600 },
  { id: 'normal', name: 'Normal', rise: 5000, every: 760, min: 2800 },
  { id: 'fast', name: 'Fast', rise: 3800, every: 600, min: 2100 },
  { id: 'crazy', name: 'Crazy', rise: 2800, every: 460, min: 1600 }
];
export const COLOR_N = { min: 2, max: 6, def: 4 };                               // colours in play: the right one and the wrong ones
export const STRIKES = 3;
export const BG = ['#141a3a', '#2e4a7a'];
const DEF_BAD = ['blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'teal', 'red'];
const validCol = id => COLOURS.some(c => c.id === id);
export const speedOf = id => SPEEDS.find(x => x.id === id) || SPEEDS[1];

export function tidyBalloon(r) {
  r.speed = speedOf(r.speed).id; r.good = colourOf(r.good).id;
  const n = Math.round(+r.colors); r.colors = n >= COLOR_N.min && n <= COLOR_N.max ? n : COLOR_N.def;
  for (let k = 0; k < COLOR_N.max - 1; k++) {                                    // a wrong balloon never has the right one's colour
    if (!validCol(r['bad' + k]) || r['bad' + k] === r.good) r['bad' + k] = DEF_BAD.filter(id => id !== r.good)[k % 7];
  }
  r.useImgs = r.useImgs === true;
  for (let k = 0; k < COLOR_N.max; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id);
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    const by = r['imgBy' + k];
    if (web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  }
  return r;
}
// kind k (0 = the right balloon, 1.. the wrong ones): its colour and picture id (or null)
export const kindCol = (r, k) => colourOf(k === 0 ? r.good : r['bad' + (k - 1)]);
export const kindImg = (r, k) => r.useImgs && k < r.colors && r['img' + k] ? r['img' + k] : null;
export const imgCredits = r => [...new Set(Array.from({ length: r.colors }, (_, k) => kindImg(r, k) && isWebPic(kindImg(r, k)) && r['imgBy' + k]).filter(Boolean))];
// what to pop, in words: 'red balloons' or 'the castle' / 'the picture'
export const aimText = r => { const im = kindImg(r, 0); return im ? (isWebPic(im) ? 'the picture' : 'the ' + picOf(im).name.toLowerCase()) : kindCol(r, 0).name.toLowerCase() + ' balloons'; };

// a balloon's outline: (cx, cy) its middle, rx half its width, ry half its height; widest a little above the middle,
// coming to a point at the bottom where the knot is. Bezier control points at 1.33 rx make it rx wide.
const bodyPath = (cx, cy, rx, ry) => `M${cx} ${cy - ry}C${cx + rx * 1.33} ${cy - ry} ${cx + rx * 1.33} ${cy + ry * .6} ${cx} ${cy + ry}C${cx - rx * 1.33} ${cy + ry * .6} ${cx - rx * 1.33} ${cy - ry} ${cx} ${cy - ry}Z`;
const knotPath = (cx, cy, rx, ry) => `M${cx} ${cy + ry * .96}l${rx * .16} ${ry * .14}h${-rx * .32}z`;
const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16), ch = s => Math.round(f > 0 ? ((n >> s) & 255) + (255 - ((n >> s) & 255)) * f : ((n >> s) & 255) * (1 + f)); return `rgb(${ch(16)},${ch(8)},${ch(0)})`; };
// SVG of one balloon (no string): gradient body, or its picture inside a rim of its colour; sym: a <symbol> id for the picture
const balloonSvgAt = (cx, cy, rx, ry, col, gid, sym) => {
  const p = bodyPath(cx, cy, rx, ry), hl = `<ellipse cx="${cx - rx * .38}" cy="${cy - ry * .45}" rx="${rx * .2}" ry="${ry * .28}" transform="rotate(-25 ${cx - rx * .38} ${cy - ry * .45})" fill="#fff" opacity=".45"/>`;
  if (sym) return `<clipPath id="${sym}c"><path d="${p}"/></clipPath><g clip-path="url(#${sym}c)"><use href="#${sym}" x="${cx - rx}" y="${cy - ry}" width="${2 * rx}" height="${2 * ry}"/></g><path d="${p}" fill="none" stroke="${col.c}" stroke-width="${rx * .14}"/>${hl}<path d="${knotPath(cx, cy, rx, ry)}" fill="${col.c}"/>`;
  return `<path d="${p}" fill="url(#${gid})"/>${hl}<path d="${knotPath(cx, cy, rx, ry)}" fill="${col.d}"/>`;
};
const gradDef = (id, col) => `<radialGradient id="${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${shade(col.c, .45)}"/><stop offset=".5" stop-color="${col.c}"/><stop offset="1" stop-color="${col.d}"/></radialGradient>`;
const picSym = (id, img) => `<symbol id="${id}" viewBox="0 0 960 720" preserveAspectRatio="xMidYMid slice"><image href="${picOf(img).src}" width="960" height="720"/></symbol>`;
export function balloonIconSvg(col, img) {                                       // a button icon (40 x 40); img: a picture id or null
  const id = 'bi' + col.id;
  return `<svg viewBox="0 0 40 40"><defs>${gradDef(id + 'g', col)}${img ? picSym(id, img) : ''}</defs><path d="M20 34q-3 3 0 6" fill="none" stroke="#cbd5e1" stroke-width="1.4"/>${balloonSvgAt(20, 17, 13, 16, col, id + 'g', img ? id : null)}</svg>`;
}
// the thumbnail: balloons at different heights on their strings, the right one big in the middle
export function balloonSvg(recIn, uid = '') {
  const r = tidyBalloon({ ...recIn }), id = 'bl' + String(uid).replace(/[^\w-]/g, '');
  const spots = [[120, 78, 30], [48, 112, 20], [190, 50, 19], [80, 40, 15], [200, 138, 21], [150, 150, 14]];
  let defs = `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BG[0]}"/><stop offset="1" stop-color="${BG[1]}"/></linearGradient>`, t = '';
  for (let k = 0; k < r.colors; k++) { defs += gradDef(id + 'b' + k, kindCol(r, k)); if (kindImg(r, k)) defs += picSym(id + 's' + k, kindImg(r, k)); }
  t += '<g fill="#fff" opacity=".08"><ellipse cx="60" cy="150" rx="46" ry="12"/><ellipse cx="190" cy="96" rx="38" ry="10"/></g>';
  spots.forEach(([x, y, rad], i) => {
    const k = i === 0 ? 0 : 1 + (i - 1) % (r.colors - 1), ry = rad * 1.18, im = kindImg(r, k);
    if (im) defs += `<symbol id="${id}s${k}p${i}" viewBox="0 0 960 720" preserveAspectRatio="xMidYMid slice"><use href="#${id}s${k}" width="960" height="720"/></symbol>`;
    t += `<path d="M${x} ${y + ry * 1.1}q${-rad * .3} ${ry * .5} 0 ${ry}t0 ${ry * .8}" fill="none" stroke="#cbd5e1" stroke-width="1.3" opacity=".8"/>`;
    t += balloonSvgAt(x, y, rad, ry, kindCol(r, k), id + 'b' + k, im ? id + 's' + k + 'p' + i : null);
  });
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs><rect width="240" height="180" fill="url(#${id}g)"/>${t}</svg>`;
}

// playBalloon(parent, rec, opts) -> { stop }. opts: top (keep clear of a score bar), onStart(), onScore(hits),
// onStrike(strikes), onOver(hits).
const MAX_LIVE = 9, POP_MS = 260;
export function playBalloon(parent, recIn, opts = {}) {
  const rec = tidyBalloon({ ...recIn }), sp = speedOf(rec.speed), kinds = rec.colors;
  parent.textContent = '';
  const cv = document.createElement('canvas'); cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  parent.appendChild(cv);
  const g = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, stopped = false, count = null, raf = 0, phase = 'load', t0 = 0, playAt = 0, overAt = 0, nextAt = 0, hits = 0, strikes = 0, rise = sp.rise, every = sp.every, flash = 0, last = 0, sinceGood = 0;
  const balloons = [], fx = [], pics = [];
  const dens = canvasDensity();                                                  // device px per CSS px, lowered when frames run slow (density.js)
  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return;
    const k = dens.k(w, h);
    if (w === W && h === H && k === dpr) return;
    W = w; H = h; dpr = k; cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  };
  const top = () => Math.max(0, opts.top || 0) + 12, chipH = () => Math.max(34, Math.min(46, H * .06));
  const topLine = () => top() + chipH() + 34;                                    // a balloon whose bottom passes this has got away
  const rxOf = () => Math.max(24, Math.min(58, Math.min(W * .085, H * .055)));
  Promise.all(Array.from({ length: kinds }, (_, k) => { const id = kindImg(rec, k); return id ? picImg(id).then(im => { pics[k] = im; }, () => {}) : null; }))
    .then(() => { if (!stopped) { phase = 'intro'; t0 = performance.now(); count = countdown(parent, 'Pop only ' + aimText(rec), onTouch('Tap', 'Click') + ' them before they float away', () => stopped); } });

  const spawn = now => {
    if (balloons.filter(b => !b.out).length >= MAX_LIVE) return;
    const k = sinceGood >= 2 || Math.random() < .42 ? 0 : 1 + Math.floor(Math.random() * (kinds - 1));   // a right one at least every third
    sinceGood = k === 0 ? 0 : sinceGood + 1;
    const rx = rxOf() * (.9 + Math.random() * .2), ry = rx * 1.2, low = balloons.filter(b => !b.out && b.y > H - ry * 4);
    for (let tries = 0; tries < 20; tries++) {
      const x = rx * 1.3 + Math.random() * Math.max(0, W - rx * 2.6);
      if (low.every(b => Math.abs(b.x0 - x) > b.rx + rx + 6) || tries === 19) {
        balloons.push({ k, x0: x, x, y: H + ry * 1.1, rx, ry, vy: (H + ry * 3) / rise * rampAt(now - playAt), ph: Math.random() * 6.3, amp: rx * (.2 + Math.random() * .3), born: now, out: 0 });
        if (Math.random() < .35) playSfx('balloon_inflate', .18);
        return;
      }
    }
  };
  const strike = (x, y, now, text) => {
    strikes++; flash = now; fx.push({ kind: 'x', x, y, at: now, text }); playSfx(text === 'Missed!' ? 'balloon_away' : 'balloon_wrong', .6);
    if (opts.onStrike) opts.onStrike(strikes);
    if (strikes >= STRIKES) { phase = 'over'; overAt = now; setTimeout(() => { if (!stopped) playSfx('lose', .6); }, 350); }
  };
  const burst = (b, now) => {                                                     // rubber scraps flying out and a ring
    const col = kindCol(rec, b.k);
    fx.push({ kind: 'ring', x: b.x, y: b.y, r: b.rx, c: col.c, at: now, plus: b.k === 0 });
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + Math.random() * .4, v = .18 + Math.random() * .22; fx.push({ kind: 'bit', x: b.x, y: b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: i % 2 ? col.c : col.d, at: now, s: b.rx * (.18 + Math.random() * .14), rot: Math.random() * 6 }); }
  };
  const down = e => {
    if (phase !== 'play') return;
    const bb = cv.getBoundingClientRect(), x = e.clientX - bb.left, y = e.clientY - bb.top, now = performance.now();
    let hit = null;
    for (let i = balloons.length - 1; i >= 0; i--) {
      const b = balloons[i]; if (b.out) continue;
      const dx = (x - b.x) / (b.rx * 1.15), dy = (y - b.y + b.ry * .1) / (b.ry * 1.15);
      if (dx * dx + dy * dy <= 1) { hit = b; break; }
    }
    if (!hit) return;
    hit.out = now; hit.popped = true; burst(hit, now);
    if (hit.k === 0) {
      hits++; playSfx('balloon_pop', .7);
      rise = Math.max(sp.min, rise * .98); every = Math.max(sp.min * .14, every * .975);
      if (opts.onScore) opts.onScore(hits);
    } else strike(hit.x, hit.y, now, 'Wrong one!');
  };
  cv.addEventListener('pointerdown', down);

  const frame = now => {
    if (stopped) return;
    dens.frame(now); layout();
    const dt = Math.min(50, last ? now - last : 16); last = now;
    if (W && H) {
      if (phase === 'intro' && count.over) { phase = 'play'; nextAt = playAt = now; if (opts.onStart) opts.onStart(); }
      if (phase === 'play' && now >= nextAt) { spawn(now); nextAt = now + every / rampAt(now - playAt) * (.7 + Math.random() * .6); }   // 10% faster every 5 s (ramp.js)
      balloons.forEach(b => {                                                     // rise and sway; after the run they keep floating up
        if (b.popped) return;
        b.y -= b.vy * dt * (phase === 'over' || phase === 'done' ? 2.5 : 1); b.x = b.x0 + Math.sin((now - b.born) / 700 + b.ph) * b.amp;
        if (!b.out && b.y + b.ry < topLine()) { b.out = now; if (b.k === 0 && phase === 'play') strike(b.x, topLine() + 30, now, 'Missed!'); }
      });
      for (let i = balloons.length - 1; i >= 0; i--) { const b = balloons[i]; if ((b.popped && now - b.out > POP_MS) || b.y + b.ry * 3 < 0) balloons.splice(i, 1); }
      for (let i = fx.length - 1; i >= 0; i--) if (now - fx[i].at > 700) fx.splice(i, 1);
      draw(now);
      if (phase === 'over' && now - overAt > 900) { phase = 'done'; if (opts.onOver) opts.onOver(hits); return; }
    }
    raf = requestAnimationFrame(frame);
  };
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const body = (cx, cy, rx, ry) => { g.beginPath(); g.moveTo(cx, cy - ry); g.bezierCurveTo(cx + rx * 1.33, cy - ry, cx + rx * 1.33, cy + ry * .6, cx, cy + ry); g.bezierCurveTo(cx - rx * 1.33, cy + ry * .6, cx - rx * 1.33, cy - ry, cx, cy - ry); g.closePath(); };
  const drawBalloon = (k, x, y, rx, ry, str, t) => {                              // one balloon, its string swaying (str), at time t
    const col = kindCol(rec, k), im = pics[k];
    if (str) { g.beginPath(); g.moveTo(x, y + ry * 1.08); const s = Math.sin(t / 300) * rx * .25; g.bezierCurveTo(x + s, y + ry * 1.6, x - s, y + ry * 2.1, x + s * .5, y + ry * 2.6); g.lineWidth = 1.4; g.strokeStyle = 'rgba(203,213,225,.75)'; g.stroke(); }
    g.beginPath(); g.moveTo(x, y + ry * .96); g.lineTo(x + rx * .16, y + ry * 1.1); g.lineTo(x - rx * .16, y + ry * 1.1); g.closePath(); g.fillStyle = im ? col.c : col.d; g.fill();
    body(x, y, rx, ry);
    if (im) {
      g.save(); g.clip();
      const s = Math.max(2 * rx / im.width, 2 * ry / im.height); g.drawImage(im, x - im.width * s / 2, y - im.height * s / 2, im.width * s, im.height * s); g.restore();
      body(x, y, rx, ry); g.lineWidth = rx * .14; g.strokeStyle = col.c; g.stroke();
    } else {
      const gr = g.createRadialGradient(x - rx * .35, y - ry * .4, rx * .1, x, y, ry * 1.2);
      gr.addColorStop(0, shade(col.c, .45)); gr.addColorStop(.5, col.c); gr.addColorStop(1, col.d); g.fillStyle = gr; g.fill();
    }
    g.save(); g.translate(x - rx * .38, y - ry * .45); g.rotate(-.44); g.beginPath(); g.ellipse(0, 0, rx * .2, ry * .28, 0, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.45)'; g.fill(); g.restore();
  };
  const draw = now => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, BG[0]); bg.addColorStop(1, BG[1]); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.06)';                                       // two soft clouds drifting
    [[.25, .7, .2], [.75, .45, .16]].forEach(([fxp, fy, fw], i) => { const cx = ((fxp * W + now * .006 * (i + 1)) % (W * 1.4)) - W * .2; g.beginPath(); g.ellipse(cx, fy * H, W * fw, W * fw * .28, 0, 0, Math.PI * 2); g.fill(); });
    if (flash && now - flash < 260) { g.fillStyle = `rgba(239,68,68,${.28 * (1 - (now - flash) / 260)})`; g.fillRect(0, 0, W, H); }
    balloons.forEach(b => {
      if (b.popped) return;
      const grow = Math.min(1, (now - b.born) / 220), s = .6 + .4 * (1 - Math.pow(1 - grow, 3));
      g.globalAlpha = b.out ? Math.max(0, 1 - (now - b.out) / 600) : 1;
      drawBalloon(b.k, b.x, b.y, b.rx * s, b.ry * s, true, now + b.ph * 300);
      g.globalAlpha = 1;
    });
    fx.forEach(f => {
      const p = (now - f.at) / 700, e = now - f.at;
      g.globalAlpha = Math.max(0, 1 - p);
      if (f.kind === 'ring') {
        g.beginPath(); g.arc(f.x, f.y, f.r * (.8 + p * 1.1), 0, Math.PI * 2); g.lineWidth = 4 * (1 - p) + 1; g.strokeStyle = f.c; g.stroke();
        if (f.plus) { g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 22px system-ui, sans-serif'; g.fillText('+1', f.x, f.y - f.r - 10 - p * 24); g.textAlign = 'left'; }
      } else if (f.kind === 'bit') {
        g.save(); g.translate(f.x + f.vx * e, f.y + f.vy * e + e * e * .0004); g.rotate(f.rot + e / 120); g.fillStyle = f.c; g.fillRect(-f.s, -f.s * .45, f.s * 2, f.s * .9); g.restore();
      } else { const m = 22; g.lineWidth = 7; g.lineCap = 'round'; g.strokeStyle = '#ef4444'; g.beginPath(); g.moveTo(f.x - m, f.y - m); g.lineTo(f.x + m, f.y + m); g.moveTo(f.x + m, f.y - m); g.lineTo(f.x - m, f.y + m); g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 20px system-ui, sans-serif'; g.fillText(f.text, f.x, f.y - m - 14 - p * 20); g.textAlign = 'left'; }
      g.globalAlpha = 1;
    });
    // the hint chip: "Pop only [balloon] red balloons", over the balloons
    const ch = chipH(), ty = top(), fs = Math.round(ch * .42), sw = ch * .62;
    g.font = '800 ' + fs + 'px system-ui, sans-serif'; g.textBaseline = 'middle';
    const t1 = 'Pop only', t2 = aimText(rec), w1 = g.measureText(t1).width, w2 = g.measureText(t2).width, cw = w1 + w2 + sw + ch * 1.1, cx = (W - cw) / 2;
    rr(cx, ty, cw, ch, ch / 2); g.fillStyle = 'rgba(10,14,34,.55)'; g.fill();
    const pulse = phase === 'intro' ? .5 + .5 * Math.sin((now - t0) / 140) : 0;
    g.fillStyle = '#fff'; g.fillText(t1, cx + ch * .4, ty + ch / 2);
    g.save(); g.translate(cx + ch * .4 + w1 + ch * .2 + sw / 2, ty + ch / 2 - sw * .06); g.scale(1 + pulse * .15, 1 + pulse * .15); drawBalloon(0, 0, 0, sw * .4, sw * .48, false, now); g.restore();
    g.fillStyle = pics[0] ? '#ffd23f' : kindCol(rec, 0).c; g.fillText(t2, cx + ch * .4 + w1 + ch * .3 + sw + ch * .1, ty + ch / 2);
    // strikes: STRIKES marks under the chip, red once used
    const ms = 11, gap = 30, sx = W / 2 - gap * (STRIKES - 1) / 2, sy = ty + ch + 18;
    for (let i = 0; i < STRIKES; i++) {
      const on = i < strikes, x = sx + i * gap;
      g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = on ? '#ef4444' : 'rgba(255,255,255,.22)';
      g.beginPath(); g.moveTo(x - ms / 1.6, sy - ms / 1.6); g.lineTo(x + ms / 1.6, sy + ms / 1.6); g.moveTo(x + ms / 1.6, sy - ms / 1.6); g.lineTo(x - ms / 1.6, sy + ms / 1.6); g.stroke();
    }
    if (phase === 'load') {
      g.fillStyle = 'rgba(255,255,255,.85)'; g.textAlign = 'center'; g.font = '900 ' + Math.round(Math.min(W, H) * .07) + 'px system-ui, sans-serif';
      g.fillText('Loading\u2026', W / 2, H / 2); g.textAlign = 'left';
    }
  };
  raf = requestAnimationFrame(frame);
  if (window.__pxTest) cv.blState = () => { const b = cv.getBoundingClientRect(); return { phase, hits, strikes, rise, ramp: rampAt(performance.now() - playAt), topLine: topLine(), balloons: balloons.filter(x => !x.out).map(x => ({ k: x.k, x: b.left + x.x, y: b.top + x.y, rx: x.rx, ry: x.ry })) }; };
  return { stop: () => { stopped = true; cancelAnimationFrame(raf); cv.removeEventListener('pointerdown', down); } };
}
