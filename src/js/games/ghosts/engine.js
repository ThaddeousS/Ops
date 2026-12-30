// Ghost Hunt, a memory game: ghosts patrol a spooky place, each on a path of its own (logic.js PATTERNS). The player sees
// them for LOOK_MS (3 s), then they fade away and the lights go out, but they keep going round the same way. The player points
// a flashlight: a ghost in its light shows, and one kept in it for the maker's hold time is caught. TIME_MS (30 s) to catch them all: RIGHT
// points each, and once all are caught a bonus for every second left. Where on its path a ghost starts, and which way round it
// goes, is random every run.
// The light follows the mouse, or a finger (a little above it, so the finger doesn't hide it), or the arrow keys / W A S D.
// Backgrounds: scenery.js has this game's own (GHOST_SCENES: the other games' places at Halloween, and haunted ones).
// Record: { id, mode: 'ghosts', speed, light, hold, bg, music, updated, name, level: [{ kind: 'ghost', p, r, g, x, y }], player: {} }.
import { bgSvg, scenery } from '../scenery.js';
import { playSfx } from '../sfx.js';
import { canvasDensity } from '../density.js';
import { countdown, onTouch } from '../countdown.js';
import { loadPics, showWhile } from '../art.js';
import { GHOST_ART as ART } from './ghosts-data.js';
import { LIGHT, LOOK_MS, RIGHT, TIME_MS, bonusAt, ghostsText, pathOf, patternOf, pointsFor, speedOf, tidyGhosts } from './logic.js';

export { tidyGhosts };
export const BG = ['#2a1550', '#0d0a26'];
export const LOOKS = ['plain', 'witch', 'bowtie', 'cheeky', 'tophat', 'ribbon'];   // ghost k is LOOKS[k % 6]
export const lookOf = k => ART[LOOKS[k % LOOKS.length]];
export const overText = (n, total, ms) => n === total ? 'All ' + total + ' caught in ' + (ms / 1000).toFixed(1) + 's.' : n + ' of ' + ghostsText(total) + ' caught.';

/* ---- SVG: icons and thumbnails */
export const ghostAt = (k, x, y, w, more = '') => { const a = lookOf(k), h = w * a.h / a.w; return `<image href="${a.src}" x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" ${more}/>`; };   // its middle at x, y
export const ghostSvg = k => `<svg viewBox="0 0 60 60">${ghostAt(k, 30, 30, 56)}</svg>`;
export function patternSvg(id) {                                                  // a pattern's path with a ghost at its start
  const p = patternOf(id), at = ([x, y]) => (30 + x * 21).toFixed(1) + ' ' + (30 + y * 21).toFixed(1);
  return `<svg viewBox="0 0 60 60"><path d="M${p.pts.map(at).join('L')}${p.back ? '' : 'Z'}" fill="none" stroke="#c9b6ff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="5 4"/>${ghostAt(0, 30 + p.pts[0][0] * 21, 30 + p.pts[0][1] * 21, 19)}</svg>`;
}
const torchArt = `<path d="M-7 0L-9-13H9L7 0V26a4 4 0 0 1-4 4H-3a4 4 0 0 1-4-4Z" fill="#e5484d"/><path d="M-10-20H10L9-12H-9Z" fill="#c9d1de"/><rect x="-10" y="-22" width="20" height="4" rx="2" fill="#fff3b8"/><rect x="-2.5" y="3" width="5" height="9" rx="2.5" fill="#7a1216"/>`;   // pointing up, its lens at 0, -20
// a dark place with one ghost in the flashlight's beam. It never shows a game's real layout
export function ghostsSvg(recIn, uid = '') {
  const r = tidyGhosts({ ...recIn }), id = 'gh' + String(uid + (recIn.id || '')).replace(/[^\w-]/g, ''), X = 152, Y = 66, R = 40;
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="${id}r"><stop offset=".72" stop-color="#000"/><stop offset="1" stop-color="#fff"/></radialGradient><mask id="${id}m"><rect width="240" height="180" fill="#fff"/><path d="M74 158L${X - 27} ${Y - 28}L${X + 27} ${Y + 30}Z" fill="#999"/><circle cx="${X}" cy="${Y}" r="${R + 5}" fill="url(#${id}r)"/></mask></defs><rect width="240" height="180" fill="${BG[0]}"/>${bgSvg(r, 0, 0, 240, 180)}`
    + `<g mask="url(#${id}m)"><rect width="240" height="180" fill="#05061a" fill-opacity=".62"/></g><circle cx="${X}" cy="${Y}" r="${R}" fill="#ffe9a0" fill-opacity=".16"/>${ghostAt(2, 52, 60, 40, 'opacity=".4"')}${ghostAt(3, 208, 128, 36, 'opacity=".4"')}${ghostAt(1, X, Y, 58)}<g transform="translate(70 162) rotate(40)">${torchArt}</g></svg>`;
}
export const ghostsIcon = () => `<path d="M9 34L17 3L38 20Z" fill="#ffe58a" fill-opacity=".45"/>${ghostAt(0, 25, 14, 25)}<g transform="translate(8 32) rotate(42) scale(.42)">${torchArt}</g>`;   // 40 x 40

/* -------------------------------------------------------------------- play */
const IN_MS = 350, OUT_MS = 900, WON_MS = 1500, LOST_MS = 2300, CATCH_MS = 480;    // the ghosts coming in, them and the lights going out, the ends, a caught one flying off
const STRIPS = 40;                                                                // a ghost is drawn in this many rows, so its hem can wave
const pics = {};
// playGhosts(parent, rec, opts) -> { stop }. opts: top (px kept clear for the feed's score bar), onLook() when the ghosts show,
// onStart() when the flashlight's on, onTick(ms left, bonus), onCatch(n, total), onScore(points), onOver(points, caught, ms,
// total), onFail(text) (no ghosts: the run never starts).
export function playGhosts(parent, recIn, opts = {}) {
  const rec = tidyGhosts({ ...recIn }), n = rec.level.length, tell = (f, ...a) => { if (opts[f]) opts[f](...a); };
  if (!n) { tell('onFail', 'There are no ghosts yet.'); return { stop() {} }; }
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), dark = document.createElement('canvas'), dg = dark.getContext('2d'), one = document.createElement('canvas'), og = one.getContext('2d');
  cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:none';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Ghost Hunt, ' + ghostsText(n));
  parent.appendChild(cv);
  const holdMs = rec.hold * 1000, glow = LIGHT * rec.light / 100;                   // to catch one; the light's radius (of U)
  const v = speedOf(rec.speed).v, scene = scenery(rec), dens = canvasDensity();   // device px per CSS px, lowered when frames run slow (density.js)
  const list = rec.level.map((o, k) => { const path = pathOf(o); return { k, path, big: o.g / 100, from: Math.random() * path.len, dir: Math.random() < .5 ? 1 : -1, x: 0, y: 0, face: 1, lit: 0, held: 0, got: 0, wave: Math.random() * 7 }; });
  let stopped = false, raf = 0, W = 0, H = 0, dpr = 1, F = null, U = 1, phase = 'load', at = 0, last = 0, moved = 0, used = 0, caught = 0, points = 0, won = false, on = 0;
  let aim = null, light = null, finger = null; const keys = {}, fx = [];           // aim: where the light is wanted, light: where it is, CSS px
  const to = p => { phase = p; at = performance.now(); };
  showWhile(parent, Promise.all([scene.ready, loadPics(Object.entries(ART).map(([k, a]) => [k, a.src]), pics)])).then(() => {
    if (stopped) return;
    to('ready');
    countdown(parent, 'Remember how the ghosts move', 'You see them for ' + LOOK_MS / 1000 + ' seconds. Then find them in the dark: ' + onTouch('drag to point the flashlight.', 'move the mouse to point the flashlight.'), () => stopped, () => { to('look'); playSfx('rise', .4); tell('onLook'); });
  });

  // the play area: under the score bar and the chips, above the flashlight; not stretched too wide
  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return;
    const k = dens.k(w, h); if (w === W && h === H && k === dpr) return;
    if (light && W) { light = [light[0] * w / W, light[1] * h / H]; aim = [aim[0] * w / W, aim[1] * h / H]; }
    W = w; H = h; dpr = k; cv.width = Math.round(w * k); cv.height = Math.round(h * k); dark.width = Math.ceil(w / 4); dark.height = Math.ceil(h / 4);
    const top = Math.max(0, opts.top || 0) + 46, fh = Math.max(80, h - top - 40), fw = Math.min(w, fh * 1.7);
    F = { x: (w - fw) / 2, y: top, w: fw, h: fh }; U = Math.sqrt(fw * fh);
    if (!light) { light = [w / 2, top + fh * .62]; aim = light.slice(); }
  };
  const place = o => { const [x, y] = o.path.at(o.from + o.dir * v * moved / 1000), px = F.x + x * F.w; if (Math.abs(px - o.x) > .2 && Math.abs(px - o.x) < 40) o.face += ((px > o.x ? 1 : -1) - o.face) * .12; o.x = px; o.y = F.y + y * F.h; };

  /* ---- pointing: the mouse, a finger, or the keys */
  const point = e => {
    const b = cv.getBoundingClientRect(), x = e.clientX - b.left; let y = e.clientY - b.top;
    if (e.pointerType !== 'mouse') y -= 70 * Math.min(1, Math.max(0, H - y) / 180);   // above the finger; less so near the bottom, so the light can get there
    aim = [Math.max(0, Math.min(W, x)), Math.max(0, Math.min(H, y))];
  };
  const down = e => { if (e.pointerType === 'mouse') { point(e); return; } if (finger != null) return; e.preventDefault(); finger = e.pointerId; point(e); };
  const move = e => { if (W && (e.pointerType === 'mouse' ? finger == null : e.pointerId === finger)) point(e); };
  const up = e => { if (e.pointerId === finger) finger = null; };                 // the light stays where it was
  const DIR = { arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r', arrowup: 'u', w: 'u', arrowdown: 'd', s: 'd' };
  const key = e => { if (e.metaKey || e.ctrlKey || e.altKey || (e.target.closest && e.target.closest('input,textarea'))) return; const c = DIR[e.key.toLowerCase()]; if (!c) return; keys[c] = e.type === 'keydown'; e.preventDefault(); };
  const blur = () => { for (const k in keys) keys[k] = false; };
  cv.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  addEventListener('keydown', key); addEventListener('keyup', key); addEventListener('blur', blur);

  const c01 = t => Math.max(0, Math.min(1, t)), left = () => Math.max(0, TIME_MS - used);
  const catchIt = (o, now) => {
    o.got = now; caught++; points = pointsFor(caught, n, left()); playSfx('ghost_catch', .6); fx.push({ x: o.x, y: o.y, text: '+' + RIGHT, at: now });
    tell('onCatch', caught, n); tell('onScore', points);
    if (caught === n) { won = true; to('over'); setTimeout(() => { if (!stopped) playSfx('win', .6); }, 350); }
  };
  const frame = now => {
    if (stopped) return;
    raf = requestAnimationFrame(frame); dens.frame(now); layout();
    const dt = Math.min(250, last ? now - last : 16); last = now;                 // a hidden tab stops the clock and the ghosts alike
    if (!W) return;
    const vx = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), vy = (keys.d ? 1 : 0) - (keys.u ? 1 : 0);
    if (vx || vy) aim = [Math.max(0, Math.min(W, aim[0] + vx * U * dt / 1000)), Math.max(0, Math.min(H, aim[1] + vy * U * dt / 1000))];
    const e = 1 - Math.exp(-dt / 28); light[0] += (aim[0] - light[0]) * e; light[1] += (aim[1] - light[1]) * e;
    if (phase !== 'load' && phase !== 'ready' && !(phase === 'over' && won)) moved += dt;
    list.forEach(o => { if (!o.got) place(o); });
    const t = now - at;
    if (phase === 'look' && t >= LOOK_MS + IN_MS) { to('out'); playSfx('ghost_woo', .6); }
    else if (phase === 'out' && t >= OUT_MS) { to('play'); on = now; playSfx('torch', .7); tell('onStart'); tell('onCatch', 0, n); }
    else if (phase === 'play') {
      used += dt;
      for (const o of list) {
        if (o.got) continue;
        const d = Math.hypot(o.x - light[0], o.y - light[1]), R = glow * U + (o.big - 1) * .066 * U; o.lit = c01((R * 1.45 - d) / (R * .5));
        const was = o.held; o.held = d < R ? o.held + dt : Math.max(0, o.held - dt * .7);
        if (!was && o.held) playSfx('peek', .25);
        if (o.held >= holdMs) catchIt(o, now);
      }
      tell('onTick', left(), bonusAt(left()));
      if (phase === 'play' && used >= TIME_MS) { to('over'); playSfx('lose', .6); }
    } else if (phase === 'over' && t >= (won ? WON_MS : LOST_MS)) { draw(now); phase = 'done'; cancelAnimationFrame(raf); tell('onOver', points, caught, Math.min(TIME_MS, used), n); return; }
    draw(now);
  };

  // a ghost: bobbing, its hem waving more toward the bottom
  const ghost = (o, now, x, y, w, a, turn = 0) => {
    const im = pics[LOOKS[o.k % LOOKS.length]]; if (!im || a <= 0) return;
    const iw = im.naturalWidth, ih = im.naturalHeight, h = w * ih / iw, s = now / 260 + o.wave;
    // in a canvas of its own first, solid: see-through rows would show where they meet
    const cw = Math.ceil(w * 1.2 * dpr), ch = Math.ceil(h * dpr); if (one.width < cw || one.height < ch) { one.width = Math.max(one.width, cw); one.height = Math.max(one.height, ch); } else og.clearRect(0, 0, one.width, one.height);
    og.imageSmoothingQuality = 'high';
    for (let i = 0; i < STRIPS; i++) { const f = i / STRIPS, y0 = Math.round(f * ch), y1 = Math.round((i + 1) / STRIPS * ch), dx = Math.sin(s * 1.5 + f * 5) * w * .05 * Math.max(0, f - .35) * 1.5; if (y1 > y0) og.drawImage(im, 0, y0 / ch * ih, iw, (y1 - y0) / ch * ih, (w * .1 + dx) * dpr, y0, w * dpr, y1 - y0); }
    g.save(); g.globalAlpha = a; g.translate(x, y + Math.sin(s * .8) * w * .04); g.rotate(turn + Math.sin(s * .55) * .06); g.scale((o.face < 0 ? -1 : 1) * Math.max(.55, Math.abs(o.face)), 1);
    g.drawImage(one, 0, 0, cw, ch, -w * .6, -h / 2, cw / dpr, ch / dpr); g.restore();
  };
  const text = (t, x, y, size, col) => { g.font = `900 ${size}px ui-rounded, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = size * .26; g.lineJoin = 'round'; g.strokeStyle = 'rgba(12,8,36,.9)'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
  const torch = () => { const s = Math.max(.9, Math.min(1.7, U / 420)), x = W / 2, y = H - 14 * s; return { s, x, y, a: Math.atan2(light[0] - x, Math.max(20, y - light[1])) }; };
  // everything but the flashlight's spot and its beam goes dark: drawn small, as it's all soft edges
  const shade = (k, beam) => {
    dg.setTransform(1, 0, 0, 1, 0, 0); dg.globalCompositeOperation = 'source-over'; dg.clearRect(0, 0, dark.width, dark.height); dg.setTransform(.25, 0, 0, .25, 0, 0);
    dg.fillStyle = `rgba(4,4,20,${.955 * k})`; dg.fillRect(0, 0, W + 4, H + 4);
    if (beam > 0) {
      dg.globalCompositeOperation = 'destination-out'; const R = glow * U, T = torch(), [lx, ly] = light, d = Math.hypot(lx - T.x, ly - T.y) || 1, nx = -(ly - T.y) / d, ny = (lx - T.x) / d, q = 8 * T.s;
      const f = dg.createLinearGradient(T.x, T.y, lx, ly); f.addColorStop(0, `rgba(0,0,0,${.3 * beam})`); f.addColorStop(1, `rgba(0,0,0,${.14 * beam})`);
      dg.fillStyle = f; dg.beginPath(); dg.moveTo(T.x + nx * q, T.y + ny * q); dg.lineTo(lx + nx * R, ly + ny * R); dg.lineTo(lx - nx * R, ly - ny * R); dg.lineTo(T.x - nx * q, T.y - ny * q); dg.fill();
      const c = dg.createRadialGradient(lx, ly, R * .6, lx, ly, R * 1.22); c.addColorStop(0, `rgba(0,0,0,${beam})`); c.addColorStop(.55, `rgba(0,0,0,${.85 * beam})`); c.addColorStop(1, 'rgba(0,0,0,0)');
      dg.fillStyle = c; dg.beginPath(); dg.arc(lx, ly, R * 1.22, 0, 7); dg.fill();
    }
    g.drawImage(dark, 0, 0, dark.width * 4, dark.height * 4);
  };
  const body = new Path2D('M-7 0L-9-13H9L7 0V26a4 4 0 0 1-4 4H-3a4 4 0 0 1-4-4Z'), head = new Path2D('M-10-20H10L9-12H-9Z');
  const drawTorch = lit => {
    const T = torch(); g.save(); g.translate(T.x, T.y); g.rotate(T.a); g.scale(T.s * 1.25, T.s * 1.25);
    g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = '#1a1033'; g.stroke(body); g.stroke(head); g.fillStyle = '#e5484d'; g.fill(body); g.fillStyle = '#c9d1de'; g.fill(head);
    g.fillStyle = lit ? '#fff3b8' : '#77809a'; g.fillRect(-10, -22, 20, 4); g.fillStyle = '#7a1216'; g.fillRect(-2.5, 3, 5, 9); g.restore();
  };
  const chip = (x, w, draw1) => { const y = F.y - 40; g.beginPath(); g.roundRect(x, y, w, 34, 17); g.fillStyle = 'rgba(14,8,40,.82)'; g.fill(); draw1(y + 17.5); };
  const draw = now => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingQuality = 'high';
    if (!scene.draw(g, 0, 0, W, H)) { const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, BG[0]); f.addColorStop(1, BG[1]); g.fillStyle = f; g.fillRect(0, 0, W, H); }
    if (phase === 'load') return;
    const t = now - at, size = .165 * U, over = phase === 'over' || phase === 'done', back = c01(t / 450);
    if (phase === 'look') {                                                      // the 3 s running out, behind the ghosts
      const w = Math.min(260, W * .6), y = H - 74 * torch().s, p = c01(1 - (t - IN_MS) / LOOK_MS);
      text('Watch where they go', W / 2, y - 18, Math.min(24, W / 16), '#fff'); g.fillStyle = 'rgba(12,8,36,.7)'; g.beginPath(); g.roundRect(W / 2 - w / 2 - 3, y - 3, w + 6, 12, 6); g.fill();
      if (p > 0) { g.fillStyle = '#ffd23f'; g.beginPath(); g.roundRect(W / 2 - w / 2, y, w * p, 6, 3); g.fill(); }
    }
    if (phase === 'look') list.forEach(o => ghost(o, now, o.x, o.y, size * o.big * (.7 + .3 * c01(t / IN_MS)), .95 * c01(t / IN_MS)));
    if (phase === 'out') list.forEach(o => ghost(o, now, o.x, o.y, size * o.big, .95 * (1 - c01(t / (OUT_MS * .6)))));
    if (phase === 'play') list.forEach(o => { if (!o.got && o.lit > 0) ghost(o, now, o.x + (o.held ? Math.sin(now / 18) * 2.5 : 0), o.y, size * o.big * (1 + .12 * Math.min(1, o.held / holdMs)), .97 * o.lit); });
    const k = phase === 'out' ? c01((t - OUT_MS * .25) / (OUT_MS * .7)) : phase === 'play' ? 1 : over ? 1 - back : 0, beam = phase === 'play' ? c01((now - on) / 110) : over ? 1 - back : 0;
    if (k > 0) shade(k, beam);
    if (beam > 0) { const R = glow * U, c = g.createRadialGradient(light[0], light[1], 0, light[0], light[1], R * 1.15); c.addColorStop(0, `rgba(255,236,160,${.2 * beam})`); c.addColorStop(.8, `rgba(255,226,140,${.12 * beam})`); c.addColorStop(1, 'rgba(255,226,140,0)'); g.fillStyle = c; g.beginPath(); g.arc(light[0], light[1], R * 1.15, 0, 7); g.fill(); }
    if (over && !won) list.forEach(o => { if (!o.got) ghost(o, now, o.x, o.y, size * o.big, .95 * back); });   // the ones that got away
    if (phase === 'play') list.forEach(o => {                                    // how nearly it's caught; out of the light nothing shows where it is
      if (o.got || !o.held || !o.lit) return; g.globalAlpha = o.lit; const p = Math.min(1, o.held / holdMs); g.lineCap = 'round'; g.lineWidth = 5; g.strokeStyle = 'rgba(12,8,36,.5)'; g.beginPath(); g.arc(o.x, o.y, size * o.big * .68, 0, 7); g.stroke();
      g.strokeStyle = '#ffd23f'; g.beginPath(); g.arc(o.x, o.y, size * o.big * .68, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); g.stroke(); g.globalAlpha = 1;
    });
    const T = torch();
    list.forEach(o => {                                                          // caught: down the beam and into the flashlight
      if (!o.got) return; const p = (now - o.got) / CATCH_MS; if (p >= 1) return;
      const e = p * p, x = o.x + (T.x - o.x) * e + Math.sin(p * 14) * 12 * (1 - p), y = o.y + (T.y - 20 - o.y) * e; ghost(o, now, x, y, size * o.big * (1.12 - p), 1, p * 7 * o.dir);
      g.fillStyle = '#ffe58a'; for (let i = 0; i < 9; i++) { const a = i * .7 + o.wave, r = size * o.big * (.35 + p * .75); g.globalAlpha = 1 - p; g.beginPath(); g.arc(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r, 4 * (1 - p) + 1, 0, 7); g.fill(); } g.globalAlpha = 1;
    });
    if (phase !== 'ready') drawTorch(phase === 'play' && beam > 0);
    for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i], p = (now - f.at) / 850; if (p >= 1) { fx.splice(i, 1); continue; } g.globalAlpha = 1 - p * p; text(f.text, f.x, f.y - 14 - p * 40, 26, '#7dff9b'); g.globalAlpha = 1; }
    if (phase !== 'ready') {                                                     // how many are caught, and the clock
      const secs = Math.ceil(left() / 1000), im = pics.plain; g.font = '900 19px ui-rounded, system-ui, sans-serif'; g.textBaseline = 'middle';
      chip(W / 2 - 100, 98, y => { g.drawImage(im, W / 2 - 88, y - 13, 27, 27 * im.naturalHeight / im.naturalWidth); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(caught + '/' + n, W / 2 - 54, y); });
      chip(W / 2 + 6, 86, y => { g.fillStyle = phase === 'play' && secs <= 10 ? '#ff8a8a' : '#fff'; g.textAlign = 'center'; g.fillText('0:' + String(secs).padStart(2, '0'), W / 2 + 49, y); });
    }
    if (over) {
      const p = c01(t / 260), s = Math.min(46, W / 9) * (1.25 - .25 * p), y = F.y + F.h * .42; g.globalAlpha = p;
      text(won ? 'All caught!' : 'Time\u2019s up!', W / 2, y, s, '#fff'); if (won && bonusAt(left())) text('Speed bonus +' + bonusAt(left()), W / 2, y + s * 1.05, s * .52, '#ffd23f'); g.globalAlpha = 1;
    }
  };
  raf = requestAnimationFrame(frame);
  if (window.__pxTest) cv.ghState = () => { const b = cv.getBoundingClientRect(); return { phase, points, caught, total: n, left: left(), won, light: light && light.slice(), R: glow * U, holdMs, F: F && { ...F }, U, W, H, ghosts: list.map(o => ({ k: o.k, got: !!o.got, held: o.held, big: o.big, at: [o.x, o.y], page: [b.left + o.x, b.top + o.y] })) }; };
  return { stop() {
    stopped = true; cancelAnimationFrame(raf); cv.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    removeEventListener('keydown', key); removeEventListener('keyup', key); removeEventListener('blur', blur); cv.remove();
  } };
}
