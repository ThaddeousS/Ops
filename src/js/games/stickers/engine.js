// Sticker Spot, a memory game: stickers lie on a background picture. The player sees them for LOOK_MS (5 s), then they
// fade out and fade back in on a tray under the picture, in a mixed-up order. The player drags each one to where they
// think it was (as often as they like) and taps Done; each sticker scores by how close it is to its spot
// (logic.js pointsFor, 1000 at most), shown one at a time with where it really was.
// The background is rec.pic (a Pictured gallery id, or a searched web picture with its credit in picBy). The stickers are the
// Pairs symbols with a white die-cut edge; Use Images (Premium in the creator, games/faces.js): img<k> is a picture on
// sticker k in place of its symbol, imgBy<k> a web picture's credit. Stickers that look the same may swap places (settle).
// Record: { id, mode: 'stickers', pic, picBy, useImgs, img0..img11, imgBy0..11, music, updated, name, level: [{ kind: 'sticker', s, x, y }], player: {} }.
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { playSfx } from '../sfx.js';
import { canvasDensity } from '../density.js';
import { SYM_ART } from '../pairs/pairs-data.js';
import { layOut } from '../pairs/logic.js';
import { ASPECT, COUNT, MAX_PTS, SIZE, fitX, fitY, gap, mix, pointsFor, tidyBase } from './logic.js';

export const BG = ['#5a3d8f', '#251a4a'];
export const LOOK_MS = 5000;
const credit = s => s.replace(/[<>&"'`]/g, '').slice(0, 40);
export function tidyStickers(r) {
  tidyBase(r); r.useImgs = r.useImgs === true; r.pic = picOf(r.pic).id;
  if (isWebPic(r.pic) && typeof r.picBy === 'string' && r.picBy) r.picBy = credit(r.picBy); else delete r.picBy;
  for (let k = 0; k < COUNT.max; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id), by = r['imgBy' + k];
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    if (web && typeof by === 'string' && by) r['imgBy' + k] = credit(by); else delete r['imgBy' + k];
  }
  return r;
}
export const stickerImg = (r, k) => r.useImgs && r['img' + k] || null;           // sticker k's picture id, or null
const lookOf = (r, k) => stickerImg(r, k) || r.level[k].s;
export const imgCredits = r => [...new Set([r.picBy, ...r.level.map((_, k) => isWebPic(stickerImg(r, k)) && r['imgBy' + k])].filter(Boolean))];
export const stickersText = r => r.level.length + ' stickers';
export const overText = (r, n, spot) => Math.round(n / (r.level.length * MAX_PTS) * 100) + '% of the ' + r.level.length * MAX_PTS + ' points for ' + stickersText(r) + (spot ? ', ' + spot + ' spot on' : '') + '.';

/* ---- SVG: thumbnails, icons and the creator. A sticker is drawn in a 100 x 100 box */
const defs = id => `<filter id="${id}e" x="-8%" y="-8%" width="116%" height="116%"><feGaussianBlur in="SourceAlpha" stdDeviation="2"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 14 -.6" result="w"/><feMerge><feMergeNode in="w"/><feMergeNode in="SourceGraphic"/></feMerge></filter><clipPath id="${id}c"><rect x="9" y="9" width="82" height="82" rx="9"/></clipPath>`;   // the die-cut edge: the shape spread out and turned white
const symAt = (s, id) => `<image href="${SYM_ART[s]}" x="6" y="6" width="88" height="88" filter="url(#${id}e)"/>`;
const inner = (r, k, id) => { const im = stickerImg(r, k); return im ? `<rect x="3" y="3" width="94" height="94" rx="14" fill="#fff"/><image href="${picOf(im).src}" x="9" y="9" width="82" height="82" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id}c)"/>` : symAt(r.level[k].s, id); };
export const stickerSvg = (r, k, id) => `<svg viewBox="0 0 100 100"><defs>${defs(id)}</defs>${inner(r, k, id)}</svg>`;   // one sticker of a tidied record
export const symSticker = s => `<svg viewBox="0 0 100 100"><defs>${defs('sy' + s)}</defs>${symAt(s, 'sy' + s)}</svg>`;    // a symbol's (the creator's menu)
export function stickersSvg(recIn, uid = '') {                                   // the whole picture, 4 : 3
  const r = tidyStickers({ ...recIn }), id = 'sk' + String(uid + (r.id || '')).replace(/[^\w-]/g, ''), W = 960, H = W * ASPECT, s = SIZE * W;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs>${defs(id)}</defs><image href="${picOf(r.pic).src}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/>`
    + r.level.map((o, k) => `<g transform="translate(${(o.x * W - s / 2).toFixed(1)} ${(o.y * H - s / 2).toFixed(1)}) scale(${(s / 100).toFixed(3)})">${inner(r, k, id)}</g>`).join('') + '</svg>';
}

// Which spot each guess is measured against: its own, except that stickers which look the same (two given the same
// picture) can't be told apart, so those trade spots while that brings them closer. Returns a spot's index per sticker.
export function settle(rec, guess) {
  const spot = guess.map((_, k) => k), d = (k, j) => gap(guess[k], rec.level[j]);
  for (let again = true; again;) {
    again = false;
    for (let a = 0; a < spot.length; a++) for (let b = a + 1; b < spot.length; b++) {
      if (lookOf(rec, a) === lookOf(rec, b) && d(a, spot[b]) + d(b, spot[a]) < d(a, spot[a]) + d(b, spot[b]) - 1e-9) { [spot[a], spot[b]] = [spot[b], spot[a]]; again = true; }
    }
  }
  return spot;
}

/* -------------------------------------------------------------------- play */
const IN_MS = 350, OUT_MS = 650, TRAY_MS = 500, STEP_MS = 420, END_MS = 1500;
const loaded = {};
const load = src => loaded[src] || (loaded[src] = new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
// Plays rec in parent (which it fills). opts: top (px kept clear for the feed's score bar), onLook() when the stickers
// show, onStart() when they can be dragged, onPlaced(n, total), onCount() once Done is tapped, onScore(points) as they're counted,
// onOver(points, spotOn), onFail(text) (the background can't be loaded: the run never starts). Returns { stop }.
export function playStickers(parent, recIn, opts = {}) {
  const rec = tidyStickers({ ...recIn }), n = rec.level.length;
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Sticker Spot, ' + stickersText(rec));
  const done = document.createElement('button'); done.type = 'button'; done.className = 'skdone'; done.textContent = 'Done'; done.hidden = true;
  parent.append(cv, done);
  const slots = mix([...rec.level.keys()]);                                      // which place on the tray each gets: mixed up every play
  // pos: where the player put it (shares of the background, null: on the tray); cx, cy, sc: where it's drawn now, gliding there
  const items = rec.level.map((o, k) => ({ k, slot: slots[k], pos: null, cx: 0, cy: 0, sc: 1 }));
  const art = [], pics = []; let bg = null, order = [...items];                  // order: bottom to top
  let stopped = false, raf = 0, W = 0, H = 0, dpr = 1, L = null, back = null, sprites = null, phase = 'load', at = 0, last = 0, dirty = true, drag = null, result = null, counted = 0, points = 0;
  Promise.all([picImg(rec.pic).then(i => { bg = i; }, () => {}),
    ...rec.level.flatMap((o, k) => { const id = stickerImg(rec, k); return [load(SYM_ART[o.s]).then(i => { art[k] = i; }), id ? picImg(id).then(i => { pics[k] = i; }, () => {}) : null]; })
  ]).then(() => {
    if (stopped) return;
    if (!bg) { if (opts.onFail) opts.onFail('The background picture couldn\u2019t be loaded.'); return; }
    to('look'); playSfx('pop', .4); if (opts.onLook) opts.onLook();
  });
  const to = p => { phase = p; at = performance.now(); dirty = true; };

  const dens = canvasDensity();                                                  // device px per CSS px, lowered when frames run slow (density.js)
  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return false;
    const k = dens.k(w, h);
    if (w === W && h === H && k === dpr && L) return false;
    W = w; H = h; dpr = k; cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    const top = Math.max(0, opts.top || 0) + 8, pad = Math.max(8, Math.min(w, h) * .02), mid = pad * 1.2, aw = w - pad * 2, ah = h - top - pad * 2;
    const most = Math.min(aw, 1100, ah * .82 / ASPECT); let bw, s, t, th;
    for (let f = 1; ; f -= .04) {                                                 // the largest picture that leaves the tray room for the stickers at full size
      bw = most * f; s = bw * SIZE; th = ah - bw * ASPECT - mid;
      for (let rows = 1; rows <= n; rows++) {                                     // as few rows as hold them
        const room = Math.min(th - pad, rows * s * 1.12); t = layOut(n, Math.min(aw, Math.max(bw, 560)) - pad, room, 1, s * 1.12); t.room = room;
        if (t.ch >= s * 1.08 || room >= th - pad) break;
      }
      if (t.ch >= s * 1.08 || f < .74) break;                                     // no room: they lie smaller on the tray
    }
    const ys = t.at.map(p => p[1]), used = Math.min(th, Math.max(...ys) - Math.min(...ys) + t.ch + pad), y0 = top + pad + (th - used) * .35, bh = bw * ASPECT, tw = Math.min(aw, Math.max(bw, 560));
    L = { s, x: (w - bw) / 2, y: y0, w: bw, h: bh, tray: { x: (w - tw) / 2, y: y0 + bh + mid, w: tw, h: used, k: Math.min(1, t.ch / (s * 1.08)) } };
    L.slots = t.at.map(([x, y]) => [L.tray.x + pad / 2 + x, L.tray.y + used / 2 + y - t.room / 2]);
    done.style.left = w / 2 + 'px'; done.style.top = L.tray.y + used / 2 + 'px';
    back = sprites = null; items.forEach(o => { [o.cx, o.cy, o.sc] = goal(o); });
    return true;
  };
  const px = p => [L.x + p.x * L.w, L.y + p.y * L.h];
  const goal = o => o.pos ? [...px(o.pos), 1] : [...L.slots[o.slot], L.tray.k];
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w * dpr)); c.height = Math.max(1, Math.ceil(h * dpr)); const q = c.getContext('2d'); q.scale(dpr, dpr); q.imageSmoothingQuality = 'high'; return [c, q]; };
  const cover = (q, im, x, y, w, h) => { const s = Math.max(w / im.width, h / im.height); q.drawImage(im, x + (w - im.width * s) / 2, y + (h - im.height * s) / 2, im.width * s, im.height * s); };
  // every sticker, and the background, is drawn once per size; a frame only copies them
  const sprite = k => {
    const s = L.s, m = s * .1, e = s * .035, [cut, c] = canvas(s, s), [out, q] = canvas(s + m * 2, s + m * 2);
    if (pics[k]) {
      rr(c, s * .02, s * .02, s * .96, s * .96, s * .13); c.fillStyle = '#fff'; c.fill();
      c.save(); rr(c, s * .08, s * .08, s * .84, s * .84, s * .08); c.clip(); cover(c, pics[k], s * .08, s * .08, s * .84, s * .84); c.restore();
    } else if (art[k]) {
      const i = e * 1.6, z = s - i * 2;                                           // the white edge: its shape stamped round a ring, turned white
      for (let a = 0; a < 24; a++) c.drawImage(art[k], i + Math.cos(a * Math.PI / 12) * e, i + Math.sin(a * Math.PI / 12) * e, z, z);
      c.globalCompositeOperation = 'source-in'; c.fillStyle = '#fff'; c.fillRect(0, 0, s, s); c.globalCompositeOperation = 'source-over';
      c.drawImage(art[k], i, i, z, z);
    }
    q.shadowColor = 'rgba(0,0,0,.45)'; q.shadowBlur = s * .05 * dpr; q.shadowOffsetY = s * .025 * dpr; q.drawImage(cut, m, m, s, s);
    return out;
  };
  const build = () => {
    const [c, q] = canvas(L.w, L.h); rr(q, 0, 0, L.w, L.h, L.w * .025); q.clip(); cover(q, bg, 0, 0, L.w, L.h); back = c;
    sprites = items.map(o => sprite(o.k));
  };
  const put = (k, x, y, sc, a = 1) => { const z = L.s * 1.2 * sc; g.globalAlpha = a; g.drawImage(sprites[k], x - z / 2, y - z / 2, z, z); g.globalAlpha = 1; };
  const text = (t, x, y, size, col, edge) => { g.font = `900 ${size}px ui-rounded, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; if (edge) { g.lineWidth = size * .28; g.lineJoin = 'round'; g.strokeStyle = edge; g.strokeText(t, x, y); } g.fillStyle = col; g.fillText(t, x, y); };
  const c01 = v => Math.max(0, Math.min(1, v));

  const draw = now => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, BG[0]); f.addColorStop(1, BG[1]); g.fillStyle = f; g.fillRect(0, 0, W, H);
    if (phase === 'load') return;
    if (!sprites) build();
    const t = now - at, T = L.tray;
    g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 16 * dpr; g.shadowOffsetY = 5 * dpr; g.drawImage(back, L.x, L.y, L.w, L.h); g.restore();
    rr(g, T.x, T.y, T.w, T.h, 16); g.fillStyle = 'rgba(255,255,255,.1)'; g.fill();
    if (phase === 'look') {
      rec.level.forEach((o, k) => { const p = c01(t / IN_MS); put(k, ...px(o), .8 + p * .2, p); });
      const z = Math.min(T.h * .5, 46), left = Math.max(1, Math.ceil((LOOK_MS - t) / 1000));
      text('Remember where they go', W / 2, T.y + T.h / 2 - z * .55, Math.min(z * .5, T.w / 15), '#fff'); text(String(left), W / 2, T.y + T.h / 2 + z * .4, z, '#ffd23f');
      g.fillStyle = '#ffd23f'; g.fillRect(T.x + 14, T.y + T.h - 4, (T.w - 28) * c01(1 - t / LOOK_MS), 3);
      return;
    }
    if (phase === 'out') { rec.level.forEach((o, k) => put(k, ...px(o), 1, 1 - c01(t / OUT_MS))); return; }
    if (phase === 'tray') { items.forEach(o => { const p = c01(t / TRAY_MS); put(o.k, o.cx, o.cy, o.sc * (.8 + p * .2), p); }); return; }
    if (phase === 'count') {                                                     // where each really was: a faint copy, joined to the guess
      order.forEach(o => {
        const r = result[o.k], p = c01((t - r.turn * STEP_MS) / 250), [x, y] = px(o.pos), [tx, ty] = px(r.spot);
        if (p > 0 && r.d > .012) {
          put(o.k, tx, ty, 1, p * .5); g.globalAlpha = p; g.setLineDash([7, 6]); g.lineCap = 'round';
          [['rgba(0,0,0,.55)', 6], [r.col, 3]].forEach(([c, w]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (tx - x) * p, y + (ty - y) * p); g.stroke(); });
          g.setLineDash([]); g.beginPath(); g.arc(tx, ty, L.s * .56, 0, 7); g.lineWidth = 3; g.stroke(); g.globalAlpha = 1;
        }
      });
    }
    order.forEach(o => { const up = drag && drag.o === o; put(o.k, o.cx, o.cy, o.sc * (up ? 1.1 : 1)); });
    if (phase === 'count') {
      order.forEach(o => { const r = result[o.k], p = c01((t - r.turn * STEP_MS) / 250); if (p > 0) text(r.d <= .012 ? 'Spot on!' : '+' + r.pts, Math.max(L.s * .75, Math.min(W - L.s * .75, o.cx)), o.cy - L.s * .12 * p, Math.max(15, L.s * .3) * (1.3 - p * .3), r.col, 'rgba(20,14,40,.9)'); });
      text(points + ' points', W / 2, T.y + T.h / 2, Math.min(T.h * .5, 34), '#fff');
    }
  };
  const placed = () => items.filter(o => o.pos).length;
  const frame = now => {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(50, now - last); last = now;
    dens.frame(now); if (layout()) dirty = true;
    if (!L || phase === 'load' || phase === 'over') { if (dirty && L) { draw(now); dirty = false; } return; }
    const t = now - at;
    if (phase === 'look' && t >= LOOK_MS) { to('out'); playSfx('whoosh', .5); }
    else if (phase === 'out' && t >= OUT_MS) { to('tray'); playSfx('shuffle', .35); }
    else if (phase === 'tray' && t >= TRAY_MS) { to('play'); if (opts.onStart) opts.onStart(); if (opts.onPlaced) opts.onPlaced(0, n); }
    else if (phase === 'count') {
      while (counted < n && t >= counted * STEP_MS) {
        const r = result.find(x => x.turn === counted); counted++; points += r.pts; if (opts.onScore) opts.onScore(points);
        playSfx(r.pts >= 900 ? 'perfect' : r.pts >= 550 ? 'nice' : 'miss', .4);
      }
      if (t >= (n - 1) * STEP_MS + END_MS) { draw(now); phase = 'over'; playSfx(points >= n * MAX_PTS * .6 ? 'win' : 'pop', .6); if (opts.onOver) opts.onOver(points, result.filter(r => r.d <= .012).length); return; }
    }
    let moving = phase !== 'play';
    if (phase === 'play' || phase === 'count') items.forEach(o => {               // gliding to the tray, or into place
      if (drag && drag.o === o) return;
      const q = goal(o), e = 1 - Math.exp(-dt / 55), far = Math.abs(q[0] - o.cx) + Math.abs(q[1] - o.cy) + Math.abs(q[2] - o.sc) * 50;
      if (far > .4) { o.cx += (q[0] - o.cx) * e; o.cy += (q[1] - o.cy) * e; o.sc += (q[2] - o.sc) * e; moving = true; } else if (far) { [o.cx, o.cy, o.sc] = q; moving = true; }
    });
    if (dirty || moving) { draw(now); dirty = false; }
  };
  const where = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  const down = e => {
    if (phase !== 'play' || drag || !L) return;
    const [x, y] = where(e), r = o => Math.max(24, L.s * o.sc * .56), o = [...order].reverse().find(q => Math.abs(x - q.cx) <= r(q) && Math.abs(y - q.cy) <= r(q));
    if (!o) return;
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    drag = { o, id: e.pointerId, dx: o.cx - x, dy: o.cy - y }; o.sc = 1; order = [...order.filter(q => q !== o), o]; done.hidden = true; dirty = true; cv.style.cursor = 'grabbing'; playSfx('pickup', .4);
  };
  const move = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const [x, y] = where(e); drag.o.cx = Math.max(0, Math.min(W, x + drag.dx)); drag.o.cy = Math.max(0, Math.min(H, y + drag.dy)); dirty = true;
  };
  const up = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const o = drag.o, x = (o.cx - L.x) / L.w, y = (o.cy - L.y) / L.h; drag = null; dirty = true; cv.style.cursor = '';
    const on = x > -.03 && x < 1.03 && y > -.03 && y < 1.03;                       // its middle is on the picture: it stays, whole; otherwise back to the tray
    o.pos = on ? { x: fitX(x), y: fitY(y) } : null; playSfx(on ? 'snap' : 'flip', .4);
    done.hidden = placed() < n; if (opts.onPlaced) opts.onPlaced(placed(), n);
  };
  const finish = () => {
    if (phase !== 'play' || drag || placed() < n) return;
    done.hidden = true;
    const spot = settle(rec, items.map(o => o.pos));
    result = items.map(o => { const s = rec.level[spot[o.k]], d = gap(o.pos, s), pts = pointsFor(d); return { turn: o.k, spot: s, d, pts, col: pts >= 900 ? '#7dff9b' : pts >= 550 ? '#ffd23f' : '#ff8a8a' }; });
    to('count'); if (opts.onCount) opts.onCount();
  };
  done.addEventListener('click', finish);
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  if (window.__pxTest) cv.skState = () => {
    const b = cv.getBoundingClientRect(), page = (x, y) => [b.left + x, b.top + y];
    return { phase, points, placed: placed(), done: !done.hidden, result, box: L && { ...L, slots: undefined }, items: items.map(o => ({ k: o.k, slot: o.slot, pos: o.pos, page: page(o.cx, o.cy), home: L && page(...px(rec.level[o.k])) })) };
  };
  raf = requestAnimationFrame(frame);
  return { stop() { stopped = true; cancelAnimationFrame(raf); cv.remove(); done.remove(); } };
}
