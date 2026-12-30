// Pictured: a picture cracks, breaks apart and the player drags the pieces back into place.
// Pictures are a built-in gallery (pictures-data.js, made by scripts/make-pictures.js). A record says which picture
// (pic), how many pieces (pieces, PIECES.min..max) and how big it is drawn (size: an id from PIC_SIZES).
// The cracks are new on every play (fracture() with a random seed); thumbnails use a fixed seed so they don't change.
import { scenery, spotScenes } from '../scenery.js';
import { PICTURES } from './pictures-data.js';
import { loadPic, showWhile } from '../art.js';
import { playSfx } from '../sfx.js';
import { apiUrl } from '../../store/store.js';
import { canvasDensity } from '../density.js';

export const PW = 960, PH = 720;                                                 // picture space (the art is 960 x 720)
export const PIECES = { min: 4, max: 30, def: 8 };
export const PEEK_SHOW_MS = 3000, PEEK_COOL_MS = 5000;                            // a peek shows the picture this long, then the button rests this long
export const PIC_SIZES = [
  { id: 'small', name: 'Small', f: .55 },
  { id: 'medium', name: 'Medium', f: .72 },
  { id: 'large', name: 'Large', f: .9 }
];
// A picture found with the Premium picture search (server/src/pictures.js) is 'w' + 16 hex digits, kept on the server
// and served to anyone at /api/pictures/<id> (with CORS, so the game canvas stays readable for recorded runs).
export const isWebPic = id => typeof id === 'string' && /^w[0-9a-f]{16}$/.test(id);
export const webPicSrc = id => apiUrl('/pictures/' + id);
export const picOf = id => isWebPic(id) ? { id, name: 'Web picture', src: webPicSrc(id), web: true } : PICTURES.find(p => p.id === id) || spotScenes().find(p => p.id === id) || PICTURES[0];
export const sizeOf = id => PIC_SIZES.find(s => s.id === id) || PIC_SIZES[1];
export const piecesOf = n => Math.max(PIECES.min, Math.min(PIECES.max, Math.round(+n) || PIECES.def));
export { PICTURES };

const imgs = {};
export function picImg(id) {                                                     // the picture, decoded (cached)
  const p = picOf(id);
  if (!p.web) return loadPic(p.src);
  if (!imgs[p.id]) imgs[p.id] = new Promise((res, rej) => {
    const im = new Image(); im.crossOrigin = 'anonymous';             // (the creator's cards ask the same way, so the cached copy fits)
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => res(im)); im.onerror = rej; im.src = p.src;
  });
  imgs[p.id].catch(() => { delete imgs[p.id]; });                                   // a failed load is tried again next time
  return imgs[p.id];
}

/* ---------------------------------------------------------------- fracture */
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function clip(poly, a, b) {                                                       // keep the part of poly closer to a than to b
  const nx = b[0] - a[0], ny = b[1] - a[1], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const side = p => (p[0] - mx) * nx + (p[1] - my) * ny, out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], sp = side(p), sq = side(q);
    if (sp <= 0) out.push(p);
    if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  }
  return out;
}
// n Voronoi cells of the picture with jagged shared edges. Returns { pieces: [{ poly, cx, cy, x0, y0, x1, y1 }], cracks: [[[x, y]...]] }
export function fracture(n, seed) {
  const r = rng(seed), sites = [];
  for (let i = 0; i < n; i++) {                                                  // best of 14 candidates: spread out, still random
    let best = null, bd = -1;
    for (let k = 0; k < 14; k++) {
      const c = [PW * (.04 + .92 * r()), PH * (.04 + .92 * r())];
      const d = sites.reduce((m, s) => Math.min(m, (s[0] - c[0]) ** 2 + (s[1] - c[1]) ** 2), Infinity);
      if (d > bd) { bd = d; best = c; }
    }
    sites.push(best);
  }
  const verts = [], vid = p => {                                                  // the same corner seen from two cells becomes one vertex
    for (let i = 0; i < verts.length; i++) if (Math.abs(verts[i][0] - p[0]) < .5 && Math.abs(verts[i][1] - p[1]) < .5) return i;
    verts.push(p); return verts.length - 1;
  };
  const cells = sites.map((s, i) => {
    let poly = [[0, 0], [PW, 0], [PW, PH], [0, PH]];
    sites.forEach((t, j) => { if (j !== i && poly.length) poly = clip(poly, s, t); });
    const ids = []; poly.forEach(p => { const v = vid(p); if (ids[ids.length - 1] !== v) ids.push(v); });
    if (ids.length > 1 && ids[0] === ids[ids.length - 1]) ids.pop();
    return ids;
  });
  const onBorder = (a, b) => (a[0] < .6 && b[0] < .6) || (a[0] > PW - .6 && b[0] > PW - .6) || (a[1] < .6 && b[1] < .6) || (a[1] > PH - .6 && b[1] > PH - .6);
  const jags = new Map(), cracks = [];
  const jag = (i, j) => {                                                         // the edge i -> j with its jagged points (same for both cells)
    const lo = Math.min(i, j), hi = Math.max(i, j), key = lo + ',' + hi;
    if (!jags.has(key)) {
      const a = verts[lo], b = verts[hi]; let pts = [a, b];
      if (!onBorder(a, b)) {
        const er = rng(seed ^ (lo * 7919 + hi * 104729)), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let amp = Math.min(len * .11, 26); amp > 3 && pts.length < 9; amp /= 2.1) {   // midpoint displacement, two or three levels
          const nx = [pts[0]];
          for (let k = 1; k < pts.length; k++) {
            const p = pts[k - 1], q = pts[k], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, o = (er() * 2 - 1) * amp;
            nx.push([Math.max(0, Math.min(PW, (p[0] + q[0]) / 2 - dy / l * o)), Math.max(0, Math.min(PH, (p[1] + q[1]) / 2 + dx / l * o))], q);
          }
          pts = nx;
        }
        cracks.push(pts);
      }
      jags.set(key, pts);
    }
    const pts = jags.get(key);
    return lo === i ? pts : pts.slice().reverse();
  };
  const pieces = cells.filter(ids => ids.length > 2).map(ids => {
    const poly = [];
    ids.forEach((v, k) => { const e = jag(v, ids[(k + 1) % ids.length]); for (let m = 0; m < e.length - 1; m++) poly.push(e[m]); });
    let A = 0, cx = 0, cy = 0;
    for (let k = 0; k < poly.length; k++) { const p = poly[k], q = poly[(k + 1) % poly.length], c = p[0] * q[1] - q[0] * p[1]; A += c; cx += (p[0] + q[0]) * c; cy += (p[1] + q[1]) * c; }
    A /= 2; cx /= 6 * A; cy /= 6 * A;
    const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
    return { poly, cx, cy, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  });
  return { pieces, cracks };
}

// A record drawn as SVG markup (home tiles, the creator's preview): the picture with its cracks.
// Only plain values from the record go in (pic is looked up in the gallery; pieces is a clamped number).
export function picturedSvg(rec, uid = '', crackless = false) {
  const p = picOf(rec.pic), f = crackless ? { cracks: [] } : fracture(piecesOf(rec.pieces), 7);
  const d = f.cracks.map(c => 'M' + c.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L')).join('');
  return `<svg viewBox="0 0 ${PW} ${PH}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><image href="${p.src}" width="${PW}" height="${PH}"/>` +
    (d ? `<path d="${d}" fill="none" stroke="rgba(20,16,40,.55)" stroke-width="9" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round"/>` : '') + '</svg>';
}

/* -------------------------------------------------------------------- play */
const SHOW_MS = 1500, CRACK_MS = 900, SHAKE_MS = 220, FLY_MS = 850;              // the picture, the cracks spreading, a shake, the pieces flying off
const easeOut = t => 1 - Math.pow(1 - t, 3);
// Plays rec in parent (which it fills). opts: onStart() when the pieces can be moved, onTick(ms) while solving,
// onWin(ms) once every piece is in place (a Peek button, bottom right: a tap shows the picture faintly in the frame for
// PEEK_SHOW_MS, then it cools down for PEEK_COOL_MS), onFail(msg) if the picture can't be loaded; top: px at the top that
// scattered pieces stay out of (the feed's score bar). Returns { stop }.
export function playPictured(parent, rec, opts = {}) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.className = 'pxcv'; cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';
  parent.appendChild(cv);
  // Peek: while held (finger, mouse, or Space / Enter on the button), the whole picture shows in the frame again
  const peekBtn = document.createElement('button'); peekBtn.type = 'button'; peekBtn.className = 'pxpeek'; peekBtn.setAttribute('aria-label', 'Peek at the picture for 3 seconds');
  peekBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg><span>Peek</span>';   // static trusted markup
  parent.appendChild(peekBtn);
  let peekAt = 0, peekA = 0, lastNow = 0, coolShown = -1;                         // when the last peek started; how visible the picture is
  const label = peekBtn.querySelector('span');
  peekBtn.addEventListener('click', () => {
    const now = performance.now();
    if (!playAt || wonAt || (peekAt && now - peekAt < PEEK_SHOW_MS + PEEK_COOL_MS)) return;   // only while solving, and not while showing or cooling down
    peekAt = now; dirty = true; playSfx('peek', .55);
  });
  // the button: showing (a bar running out), cooling down (disabled, seconds left), or ready
  const peekUi = now => {
    const t = peekAt ? now - peekAt : Infinity, showing = t < PEEK_SHOW_MS, cool = !showing && t < PEEK_SHOW_MS + PEEK_COOL_MS;
    const left = cool ? Math.ceil((PEEK_SHOW_MS + PEEK_COOL_MS - t) / 1000) : showing ? -2 : 0;
    peekBtn.classList.toggle('showing', showing); peekBtn.classList.toggle('cool', cool); peekBtn.disabled = showing || cool;
    peekBtn.style.setProperty('--pk', showing ? String(1 - t / PEEK_SHOW_MS) : cool ? String((t - PEEK_SHOW_MS) / PEEK_COOL_MS) : '1');
    if (left !== coolShown) { coolShown = left; label.textContent = cool ? left + 's' : showing ? 'Peeking' : 'Peek'; peekBtn.setAttribute('aria-label', cool ? 'Peek again in ' + left + ' seconds' : showing ? 'Peeking' : 'Peek at the picture for 3 seconds'); }
    return showing || cool;
  };
  const hit = document.createElement('canvas').getContext('2d');                 // for point-in-piece tests
  let cracked = false, stopped = false, raf = 0, img = null, W = 0, H = 0, dpr = 1, L = null, t0 = 0, playAt = 0, wonAt = 0, dirty = true;
  const n = piecesOf(rec.pieces), seed = (Math.random() * 2 ** 31) | 0, fr = fracture(n, seed), R = rng(seed ^ 0x5bd1e995);
  const pieces = fr.pieces.map(p => ({ ...p, path: new Path2D('M' + p.poly.map(q => q.join(' ')).join('L') + 'Z'), x: 0, y: 0, sx: 0, sy: 0, spin: 0, locked: false, flash: 0, z: 0, tex: null }));
  const impact = [PW * (.3 + .4 * R()), PH * (.3 + .4 * R())];
  const cracks = fr.cracks.map(pts => {                                           // spreads from the impact point, starting at the nearer end
    const da = Math.hypot(pts[0][0] - impact[0], pts[0][1] - impact[1]), db = Math.hypot(pts[pts.length - 1][0] - impact[0], pts[pts.length - 1][1] - impact[1]);
    const q = da <= db ? pts : pts.slice().reverse(), len = []; let s = 0;
    q.forEach((p, k) => { if (k) s += Math.hypot(p[0] - q[k - 1][0], p[1] - q[k - 1][1]); len.push(s); });
    return { pts: q, len, total: s, d: Math.min(da, db) };
  });
  const maxD = Math.max(1, ...cracks.map(c => c.d));
  let board = null;                                                                // the pieces already in place, drawn once
  const dens = canvasDensity();                                                  // device px per CSS px, lowered when frames run slow (density.js)
  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return false;
    const k = dens.k(w, h);
    if (w === W && h === H && k === dpr && L) return false;
    const old = L && { W, H };
    W = w; H = h; dpr = k; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const f = sizeOf(rec.size).f, pw = Math.min(W * f, H * f * PW / PH * .75, W - 16), s = pw / PW, ph = PH * s;
    L = { s, pw, ph, x0: (W - pw) / 2, y0: (H - ph) / 2 };
    pieces.forEach(p => {                                                          // each piece pre-drawn at this size, with a light edge
      const pad = 3, bw = Math.ceil((p.x1 - p.x0) * s * dpr) + pad * 2, bh = Math.ceil((p.y1 - p.y0) * s * dpr) + pad * 2, c = document.createElement('canvas');
      c.width = bw; c.height = bh; const q = c.getContext('2d');
      q.setTransform(s * dpr, 0, 0, s * dpr, pad - p.x0 * s * dpr, pad - p.y0 * s * dpr);
      q.save(); q.clip(p.path); if (img) q.drawImage(img, 0, 0, PW, PH); q.restore();
      q.lineWidth = 2.4 / s; q.strokeStyle = 'rgba(255,255,255,.75)'; q.lineJoin = 'round'; q.stroke(p.path);
      p.tex = c; p.pad = pad;
      if (old && !p.locked) { p.x = p.x / old.W * W; p.y = p.y / old.H * H; }
    });
    board = document.createElement('canvas'); board.width = Math.ceil(L.pw * dpr); board.height = Math.ceil(L.ph * dpr);
    pieces.forEach(p => { if (p.locked) toBoard(p); });
    dirty = true; return true;
  };
  const toBoard = p => { const q = board.getContext('2d'); q.setTransform(L.s * dpr, 0, 0, L.s * dpr, 0, 0); q.save(); q.clip(p.path); q.drawImage(img, 0, 0, PW, PH); q.restore(); };
  const home = p => [L.x0 + p.cx * L.s, L.y0 + p.cy * L.s];
  const drawPiece = (p, x, y, rot, lift) => {                                       // centred on the piece's centroid at x, y
    g.save(); g.translate(x, y); if (rot) g.rotate(rot); if (lift) g.scale(1.06, 1.06);
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = lift ? 22 : 8; g.shadowOffsetY = lift ? 10 : 3;
    g.drawImage(p.tex, (p.x0 - p.cx) * L.s - p.pad / dpr, (p.y0 - p.cy) * L.s - p.pad / dpr, p.tex.width / dpr, p.tex.height / dpr);
    g.restore();
  };
  const scatter = () => {                                                         // where each piece flies: away from the middle, spread over the screen
    const placed = [], cx = W / 2, cy = H / 2, cb = cv.getBoundingClientRect(), pb = peekBtn.getBoundingClientRect(), k = W / (cb.width || W);
    const btn = pb.width ? [(pb.left - cb.left) * k, (pb.top - cb.top) * k, (pb.right - cb.left) * k, (pb.bottom - cb.top) * k] : null;   // keep pieces off the Peek button
    pieces.slice().sort(() => R() - .5).forEach(p => {
      const [hx, hy] = home(p), rad = Math.hypot(p.x1 - p.x0, p.y1 - p.y0) * L.s / 2, mx = Math.min(rad * .7 + 4, W / 2 - 1), my = Math.min(rad * .7 + 4, H / 2 - 1), top = Math.min(opts.top || 0, H / 3);
      let dx = hx - cx, dy = hy - cy; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      let best = null, bs = -Infinity;
      for (let k = 0; k < 40; k++) {
        const x = mx + R() * (W - 2 * mx), y = Math.min(H - my, top + my + R() * (H - 2 * my - top));
        const out = x < L.x0 - rad * .3 || x > L.x0 + L.pw + rad * .3 || y < L.y0 - rad * .3 || y > L.y0 + L.ph + rad * .3;
        const tx = x - hx, ty = y - hy, tl = Math.hypot(tx, ty) || 1;
        const near = placed.reduce((m, q) => Math.min(m, Math.hypot(q[0] - x, q[1] - y)), W + H);
        const onBtn = btn && x > btn[0] - rad * .6 && x < btn[2] + rad * .6 && y > btn[1] - rad * .6 && y < btn[3] + rad * .6;
        const sc = (onBtn ? -5 : 0) + (out ? 1.4 : 0) + .8 * (tx * dx + ty * dy) / tl + 1.6 * Math.min(near, rad * 2.2) / (rad * 2.2);
        if (sc > bs) { bs = sc; best = [x, y]; }
      }
      placed.push(best); p.x = best[0]; p.y = best[1]; p.sx = hx; p.sy = hy;
      p.spin = (R() < .5 ? -1 : 1) * Math.PI * (1 + R() * 1.6);
    });
  };
  /* dragging */
  let drag = null, zTop = 1;
  const at = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * W / b.width, (e.clientY - b.top) * H / b.height]; };
  const pick = ([x, y]) => {
    const loose = pieces.filter(p => !p.locked).sort((a, b) => b.z - a.z);
    const inside = loose.find(p => hit.isPointInPath(p.path, (x - p.x) / L.s + p.cx, (y - p.y) / L.s + p.cy));
    if (inside) return inside;
    let best = null, bd = Infinity;                                               // a near miss on a small piece still picks it up
    loose.forEach(p => { const d = Math.hypot(x - p.x, y - p.y); if (d < bd && d < Math.max(22, Math.min(p.x1 - p.x0, p.y1 - p.y0) * L.s * .5)) { bd = d; best = p; } });
    return best;
  };
  cv.addEventListener('pointerdown', e => {
    if (!playAt || wonAt || stopped || !L) return;
    const pt = at(e), p = pick(pt); if (!p) return;
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    drag = { p, id: e.pointerId, dx: p.x - pt[0], dy: p.y - pt[1] }; p.z = ++zTop; cv.style.cursor = 'grabbing'; dirty = true; playSfx('pickup', .5);
  });
  cv.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const [x, y] = at(e); drag.p.x = Math.max(0, Math.min(W, x + drag.dx)); drag.p.y = Math.max(0, Math.min(H, y + drag.dy)); dirty = true;
  });
  const drop = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = drag.p, [hx, hy] = home(p); drag = null; cv.style.cursor = 'grab'; dirty = true;
    if (Math.hypot(p.x - hx, p.y - hy) < Math.max(16, L.pw * .055)) {             // close enough: it clicks into place
      p.locked = true; p.x = hx; p.y = hy; p.flash = performance.now(); toBoard(p); playSfx('snap', .75);
      if (pieces.every(q => q.locked)) { setTimeout(() => { if (!stopped) playSfx('win', .7); }, 250); wonAt = performance.now(); peekAt = 0; peekBtn.classList.remove('on'); const ms = wonAt - playAt; if (opts.onTick) opts.onTick(ms); setTimeout(() => { if (!stopped && opts.onWin) opts.onWin(ms); }, 900); }
    }
  };
  cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);
  /* drawing */
  let lastTick = 0;
  const frame = now => {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    dens.frame(now); if (layout()) dirty = true;
    if (!L || !img) return;
    const t = now - t0, dt = Math.min(100, now - (lastNow || now)); lastNow = now;
    const peek = !!peekAt && now - peekAt < PEEK_SHOW_MS, pa = Math.max(0, Math.min(1, peekA + (peek ? 1 : -1) * dt / 200)), peeking = pa !== peekA; peekA = pa;   // fades in and out
    const peekBusy = playAt && !wonAt ? peekUi(now) : false;
    const intro = !playAt, flashing = pieces.some(p => p.flash && now - p.flash < 450), winning = wonAt && now - wonAt < 900;
    if (!intro && !dirty && !flashing && !winning && !peeking && !(peekBusy && peekA)) { if (playAt && !wonAt && opts.onTick && now - lastTick > 100) { lastTick = now; opts.onTick(now - playAt); } return; }
    dirty = false;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = g.createLinearGradient(0, 0, W * .4, H); bg.addColorStop(0, '#1d1640'); bg.addColorStop(1, '#3b1f5e'); g.fillStyle = bg; g.fillRect(0, 0, W, H); scene.draw(g, 0, 0, W, H);
    const { x0, y0, pw, ph, s } = L;
    const brk = SHOW_MS + CRACK_MS + SHAKE_MS;
    if (t < brk) {                                                                  // the whole picture, then the cracks, then a shake
      let ox = 0, oy = 0;
      if (t > SHOW_MS + CRACK_MS) { const k = 1 - (t - SHOW_MS - CRACK_MS) / SHAKE_MS; ox = (R() - .5) * 8 * k; oy = (R() - .5) * 8 * k; }
      g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 24; g.shadowOffsetY = 8; g.drawImage(img, x0 + ox, y0 + oy, pw, ph); g.restore();
      if (t < SHOW_MS) {
        g.font = `800 ${Math.max(15, Math.min(22, W / 22))}px system-ui,sans-serif`; g.textAlign = 'center'; g.fillStyle = '#fff';
        g.globalAlpha = Math.min(1, t / 250, (SHOW_MS - t) / 250); g.fillText('Remember this picture!', W / 2, Math.max(28, y0 - 18)); g.globalAlpha = 1;
      } else {
        if (!cracked) { cracked = true; playSfx('shatter', .7); }                    // sounds: the crack, then the pieces flying
        const ct = (t - SHOW_MS) / (CRACK_MS * .75);
        g.save(); g.translate(x0 + ox, y0 + oy); g.scale(s, s); g.lineJoin = g.lineCap = 'round';
        const paths = cracks.map(c => {                                             // each crack grows from the impact side
          const k = Math.max(0, Math.min(1, (ct - c.d / maxD * .6) / .4)); if (!k) return null;
          const end = k * c.total, ph2 = new Path2D(); ph2.moveTo(c.pts[0][0], c.pts[0][1]);
          for (let m = 1; m < c.pts.length; m++) {
            if (c.len[m] <= end) ph2.lineTo(c.pts[m][0], c.pts[m][1]);
            else { const a = c.pts[m - 1], b = c.pts[m], u = (end - c.len[m - 1]) / (c.len[m] - c.len[m - 1] || 1); ph2.lineTo(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u); break; }
          }
          return ph2;
        }).filter(Boolean);
        g.strokeStyle = 'rgba(20,12,40,.6)'; g.lineWidth = 6 / s; paths.forEach(q => g.stroke(q));
        g.strokeStyle = '#fff'; g.lineWidth = 2.6 / s; paths.forEach(q => g.stroke(q));
        g.restore();
      }
    } else {
      if (!pieces[0].spin && !pieces[0].sx) { scatter(); playSfx('whoosh', .6); }
      const fk = Math.min(1, (t - brk) / FLY_MS), e = easeOut(fk);
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x0, y0, pw, ph);           // the empty frame
      g.drawImage(board, x0, y0, pw, ph);
      if (peekA) { g.globalAlpha = peekA * .55; g.drawImage(img, x0, y0, pw, ph); g.globalAlpha = 1; }   // Peek: a ghost of the whole picture, under the loose pieces
      g.setLineDash([8, 6]); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 2; g.strokeRect(x0 - 1, y0 - 1, pw + 2, ph + 2); g.setLineDash([]);
      if (fk < 1) {
        if (fk < .25) { g.fillStyle = `rgba(255,255,255,${.5 * (1 - fk / .25)})`; g.fillRect(0, 0, W, H); }   // the flash as it breaks
        pieces.forEach(p => drawPiece(p, p.sx + (p.x - p.sx) * e, p.sy + (p.y - p.sy) * e, p.spin * (1 - e), false));
      } else {
        if (!playAt) { playAt = now; lastTick = now; peekBtn.classList.add('on'); if (opts.onStart) opts.onStart(); }
        pieces.forEach(p => {                                                     // a piece that just clicked in glows for a moment
          if (!p.locked || !p.flash || now - p.flash >= 450) return;
          const k = 1 - (now - p.flash) / 450;
          g.save(); g.translate(x0, y0); g.scale(s, s); g.shadowColor = '#ffd23f'; g.shadowBlur = 18 * k; g.strokeStyle = `rgba(255,226,120,${k})`; g.lineWidth = 4 / s; g.stroke(p.path); g.restore();
        });
        pieces.filter(p => !p.locked).sort((a, b) => a.z - b.z).forEach(p => drawPiece(p, p.x, p.y, 0, drag && drag.p === p));
        if (wonAt) {                                                              // solved: a shine across the finished picture
          const k = Math.min(1, (now - wonAt) / 700), sx = x0 - pw * .4 + pw * 1.8 * k;
          g.save(); g.beginPath(); g.rect(x0, y0, pw, ph); g.clip();
          const sh = g.createLinearGradient(sx - 60, 0, sx + 60, 0); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(.5, 'rgba(255,255,255,.55)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = sh; g.fillRect(x0, y0, pw, ph); g.restore();
          g.lineWidth = 4; g.strokeStyle = '#ffd23f'; g.strokeRect(x0 - 2, y0 - 2, pw + 4, ph + 4);
        } else if (opts.onTick && now - lastTick > 100) { lastTick = now; opts.onTick(now - playAt); }
      }
    }
  };
  if (window.__pxTest) cv.pxState = () => L && pieces.map(p => ({ x: p.x, y: p.y, home: home(p), locked: p.locked, playing: !!playAt }));   // headless tests only
  const scene = scenery(rec);
  showWhile(parent, Promise.all([picImg(rec.pic), scene.ready])).then(([im]) => {
    if (stopped) return; img = im; L = null; layout(); t0 = performance.now(); raf = requestAnimationFrame(frame);
  }, () => { if (!stopped && opts.onFail) opts.onFail('Couldn\u2019t load the picture.'); });
  return { stop() { stopped = true; cancelAnimationFrame(raf); cv.remove(); peekBtn.remove(); }, canvas: cv };
}
