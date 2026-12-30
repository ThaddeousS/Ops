// Pairs, a memory game: a board of cards lies face down; the player turns over two at a time, and two the same leave
// the board. Clearing it is the win, scored on time (lower is better). The maker chooses how many pairs there are and
// what's on each (logic.js); where the cards lie is shuffled every play.
// Two that differ stay up for LOOK_MS, or until the next tap, so a quick player never has to wait. The timer starts
// when the cards are dealt and stops on the tap that finds the last pair.
// Use Images (Premium in the creator, games/faces.js): img<k> is the picture on pair k in place of its symbol; imgBy<k>
// a web picture's credit. Two pairs given the same picture match each other (lookOf).
// Card backs: BACKS in logic.js; the free ones are drawn here (BACK_SVG), the premium ones are art (pairs-data.js).
// Record: { id, mode: 'pairs', back, useImgs, img0..img19, imgBy0..19, music, updated, name, level: [{ kind: 'pair', s }], player: {} }.
import { bgSvg, scenery } from '../scenery.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { playSfx } from '../sfx.js';
import { canvasDensity } from '../density.js';
import { countdown, onTouch } from '../countdown.js';
import { BACK_ART, SYM_ART } from './pairs-data.js';
import { loadPic, showWhile } from '../art.js';
import { PAIRS, backOf, layOut, mix, tidyBase } from './logic.js';

export const BG = ['#17635c', '#0c2f3a'];
const RATIO = .8;                                                                // a card's width for its height
export function tidyPairs(r) {
  tidyBase(r); r.useImgs = r.useImgs === true;
  for (let k = 0; k < PAIRS.max; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id);
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    const by = r['imgBy' + k];
    if (web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  }
  return r;
}
export const pairImg = (r, k) => r.useImgs && r['img' + k] || null;              // pair k's picture id, or null
const lookOf = (r, k) => pairImg(r, k) || r.level[k].s;                          // what its cards show: cards that look the same match
export const pairsText = r => r.level.length + (r.level.length === 1 ? ' pair' : ' pairs');

/* ---- the card backs: 80 x 100 pictures */
const backSvg = (a, b, inner) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="400" viewBox="0 0 80 100"><rect width="80" height="100" fill="${a}"/>${inner}<rect x="4" y="4" width="72" height="92" rx="5" fill="none" stroke="${b}" stroke-width="1.6"/></svg>`);
const each = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const BACK_SVG = {
  lattice: backSvg('#c8323c', '#ffe3d8', `<g stroke="#ffb3a7" stroke-width="1.5" opacity=".75">${each(19, i => `<path d="M${i * 10 - 100} 0l100 100M${i * 10} 0l-100 100"/>`)}</g><path d="M40 32L56 50L40 68L24 50Z" fill="#c8323c" stroke="#ffe3d8" stroke-width="2"/><path d="M40 41L48 50L40 59L32 50Z" fill="#ffe3d8"/>`),
  waves: backSvg('#1f6fd0', '#d7ecff', `<g fill="none" stroke="#8cc6ff" stroke-width="2.4" opacity=".8">${each(11, i => `<path d="M-10 ${i * 10}q5 -8 10 0t10 0t10 0t10 0t10 0t10 0t10 0t10 0t10 0t10 0"/>`)}</g><circle cx="40" cy="50" r="13" fill="#1f6fd0" stroke="#d7ecff" stroke-width="2"/><path d="M40 42c5 6 7 9 7 12a7 7 0 0 1-14 0c0-3 2-6 7-12Z" fill="#d7ecff"/>`),
  dots: backSvg('#2f9e58', '#e4ffe9', `<g fill="#a9efbd" opacity=".85">${each(63, i => `<circle cx="${4 + (i % 7) * 12}" cy="${2 + (i / 7 | 0) * 12}" r="${(i % 7 + (i / 7 | 0)) % 2 ? 1.6 : 3.2}"/>`)}</g><circle cx="40" cy="50" r="13" fill="#2f9e58" stroke="#e4ffe9" stroke-width="2"/><g fill="#e4ffe9"><circle cx="40" cy="44.5" r="4"/><circle cx="34.5" cy="51" r="4"/><circle cx="45.5" cy="51" r="4"/><path d="M39 50h2l2 8h-6Z"/></g>`),
  rays: backSvg('#6d3fc4', '#fff0c2', `<g fill="#9a70ea" opacity=".85">${each(12, i => `<path d="M40 50L${(40 + 90 * Math.cos(i * Math.PI / 6)).toFixed(1)} ${(50 + 90 * Math.sin(i * Math.PI / 6)).toFixed(1)}L${(40 + 90 * Math.cos((i + .5) * Math.PI / 6)).toFixed(1)} ${(50 + 90 * Math.sin((i + .5) * Math.PI / 6)).toFixed(1)}Z"/>`)}</g><circle cx="40" cy="50" r="13" fill="#6d3fc4" stroke="#fff0c2" stroke-width="2"/><path d="M40 40.5L42.6 47.2L49.6 47.6L44.2 52L46 58.8L40 55L34 58.8L35.8 52L30.4 47.6L37.4 47.2Z" fill="#ffd23f"/>`)
};
export const backSrc = id => { const b = backOf(id).id; return BACK_ART[b] || BACK_SVG[b]; };

/* ---- SVG: cards for thumbnails, icons and the creator. A card is 80 x 100, its white edge included */
const FACE = '<rect x="1" y="1" width="78" height="98" rx="8" fill="#fffdf6" stroke="#b9b2a0" stroke-width="1.6"/>';
// the shared parts (clip, back, the pairs' faces), as <symbol>s, so a picture is in the page once however many cards show it
const defsOf = (r, id, ks) => `<clipPath id="${id}c"><rect x="5" y="5" width="70" height="90" rx="5"/></clipPath>`
  + `<symbol id="${id}b" viewBox="0 0 80 100">${FACE}<g clip-path="url(#${id}c)"><image href="${backSrc(r.back)}" x="5" y="5" width="70" height="90" preserveAspectRatio="xMidYMid slice"/></g></symbol>`
  + ks.map(k => { const im = pairImg(r, k); return `<symbol id="${id}s${k}" viewBox="0 0 80 100">${FACE}${im ? `<g clip-path="url(#${id}c)"><image href="${picOf(im).src}" x="5" y="5" width="70" height="90" preserveAspectRatio="xMidYMid slice"/></g>` : `<image href="${SYM_ART[r.level[k].s]}" x="10" y="20" width="60" height="60"/>`}</symbol>`; }).join('');
const useAt = (href, x, y, w, h) => `<use href="#${href}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/>`;
// one card of a tidied record: pair k's face, or (null) the back
export const cardSvg = (r, k, id) => `<svg viewBox="0 0 80 100"><defs>${defsOf(r, id, k === null ? [] : [k])}</defs>${useAt(k === null ? id + 'b' : id + 's' + k, 0, 0, 80, 100)}</svg>`;
export const symSvg = s => `<svg viewBox="0 0 80 100">${FACE}<image href="${SYM_ART[s]}" x="10" y="20" width="60" height="60"/></svg>`;   // a symbol's card (the creator's menu)
const rng = seed => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
// a record's board, 4 : 3, in a fixed shuffle: a thumbnail, about a third of its cards face up; all of them with faces
// (the creator's preview)
export function pairsSvg(recIn, uid = '', faces = false) {
  const r = tidyPairs({ ...recIn }), id = 'pr' + String(uid + (r.id || '')).replace(/[^\w-]/g, ''), W = 960, H = 720, pad = 36, n = r.level.length * 2;
  const L = layOut(n, W - pad * 2, H - pad * 2, RATIO, 300), g = L.ch * .035, ids = mix([...r.level.keys(), ...r.level.keys()], rng(9));
  const t = ids.map((k, i) => { const [x, y] = L.at[i]; return useAt(faces || (i * 7 + 2) % 10 < 3 ? id + 's' + k : id + 'b', pad + x - L.cw / 2 + g, pad + y - L.ch / 2 + g, L.cw - g * 2, L.ch - g * 2); }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BG[0]}"/><stop offset="1" stop-color="${BG[1]}"/></linearGradient>${defsOf(r, id, [...r.level.keys()])}</defs><rect width="${W}" height="${H}" fill="url(#${id}g)"/>${bgSvg(r, 0, 0, W, H)}${t}</svg>`;
}

/* -------------------------------------------------------------------- play */
const FLIP_MS = 200, LOOK_MS = 900, DEAL_MS = 260, DEAL_STEP = 38, GONE_MS = 320, END_MS = 750;
// Plays rec in parent (which it fills). opts: top (px kept clear for the feed's score bar), onStart() once the cards are
// dealt, onTick(ms), onPairs(found, total, tries), onWin(ms, tries). Returns { stop }.
export function playPairs(parent, recIn, opts = {}) {
  const rec = tidyPairs({ ...recIn }), total = rec.level.length, n = total * 2;
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:pointer';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Pairs board, ' + pairsText(rec));
  parent.appendChild(cv);
  // up: which way it lies; flipAt: when it last began to turn; gone: when it starts to leave the board (0: it's there)
  const cards = mix([...rec.level.keys(), ...rec.level.keys()]).map(k => ({ k, look: lookOf(rec, k), up: false, flipAt: 0, gone: 0 }));   // a new shuffle every play
  const introMs = n * DEAL_STEP + DEAL_MS;
  const art = [], pics = []; let back = null;
  let stopped = false, raf = 0, W = 0, H = 0, dpr = 1, L = null, sprites = null, ready = false, count = null, t0 = 0, playAt = 0, wonAt = 0, done = false, dirty = true, lastSec = -1, open = [], downAt = 0, found = 0, tries = 0;
  const scene = scenery(rec);
  showWhile(parent, Promise.all([scene.ready, loadPic(backSrc(rec.back)).then(i => { back = i; }),
    ...rec.level.flatMap((o, k) => { const id = pairImg(rec, k); return [loadPic(SYM_ART[o.s]).then(i => { art[k] = i; }), id ? picImg(id).then(i => { pics[k] = i; }, () => {}) : null]; })
  ])).then(() => { if (stopped) return; ready = true; sprites = null; dirty = true; t0 = performance.now(); playSfx('shuffle', .4); count = countdown(parent, 'Find the cards that match', onTouch('Tap', 'Click') + ' two cards at a time to turn them over', () => stopped); });

  const dens = canvasDensity();                                                  // device px per CSS px, lowered when frames run slow (density.js)
  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return false;
    const k = dens.k(w, h);
    if (w === W && h === H && k === dpr && L) return false;
    W = w; H = h; dpr = k; cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    const top = Math.max(0, opts.top || 0) + 10, pad = Math.max(8, Math.min(w, h) * .025), aw = w - pad * 2, ah = h - top - pad * 2;
    const { cw, ch, at } = layOut(n, aw, ah, RATIO, 210);
    L = { cw, ch, w: cw * .93, h: ch * .93, at: at.map(([x, y]) => [x + pad, y + top + pad]) }; sprites = null;
    return true;
  };
  const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); };
  // every card face, and the back, is drawn once per size; a frame only copies them
  const sprite = (im, whole) => {
    const m = L.h * .06, c = document.createElement('canvas'), q = c.getContext('2d'), w = L.w, h = L.h, e = w * .06; c.width = Math.ceil((w + m * 2) * dpr); c.height = Math.ceil((h + m * 2) * dpr);
    q.scale(dpr, dpr); q.translate(m, m); q.imageSmoothingQuality = 'high';
    q.shadowColor = 'rgba(0,0,0,.4)'; q.shadowBlur = m * .6 * dpr; q.shadowOffsetY = m * .3 * dpr; rr(q, 0, 0, w, h, w * .1); q.fillStyle = '#fffdf6'; q.fill(); q.shadowColor = 'transparent';
    q.lineWidth = Math.max(1, w * .015); q.strokeStyle = '#b9b2a0'; q.stroke();
    if (im && whole) {                                                           // a picture or a back: over the card, inside its white edge
      const iw = w - e * 2, ih = h - e * 2, s = Math.max(iw / im.width, ih / im.height); q.save(); rr(q, e, e, iw, ih, w * .065); q.clip(); q.drawImage(im, w / 2 - im.width * s / 2, h / 2 - im.height * s / 2, im.width * s, im.height * s); q.restore();
    } else if (im) { const s = w * .76; q.drawImage(im, (w - s) / 2, (h - s) / 2, s, s); }
    return { c, m };
  };
  const build = () => { sprites = { back: sprite(back, true) }; rec.level.forEach((_, k) => { sprites[k] = sprite(pics[k] || art[k], !!pics[k]); }); };
  const ease = t => 1 - (1 - t) * (1 - t);
  const drawCard = (o, i, now) => {
    let [x, y] = L.at[i], sc = 1, a = 1, turn = 0;
    if (!playAt) {                                                       // dealt from below, one after another
      const t = Math.max(0, Math.min(1, (now - t0 - i * DEAL_STEP) / DEAL_MS)), k = ease(t); if (t <= 0) return;
      x = W / 2 + (x - W / 2) * k; y = H + L.h + (y - H - L.h) * k; turn = (1 - k) * .7;
    }
    if (o.gone) { const t = (now - o.gone) / GONE_MS; if (t >= 1) return; if (t > 0) { sc = t < .35 ? 1 + t * .45 : 1.16 * (1 - (t - .35) / .65); a = t < .35 ? 1 : 1 - (t - .35) / .65; } }
    const f = o.flipAt ? Math.max(0, Math.min(1, (now - o.flipAt) / FLIP_MS)) : 1, up = f < .5 ? !o.up : o.up, sx = Math.max(.03, Math.abs(Math.cos(f * Math.PI))), sp = up ? sprites[o.k] : sprites.back;
    sc *= 1 + Math.sin(f * Math.PI) * .06;
    g.save(); g.globalAlpha = a; g.translate(x, y); if (turn) g.rotate(turn); g.scale(sx * sc, sc);
    g.drawImage(sp.c, -L.w / 2 - sp.m, -L.h / 2 - sp.m, L.w + sp.m * 2, L.h + sp.m * 2); g.restore();
  };
  const draw = now => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, BG[0]); bg.addColorStop(1, BG[1]); g.fillStyle = bg; g.fillRect(0, 0, W, H); scene.draw(g, 0, 0, W, H);
    if (!ready) return;
    if (!sprites) build();
    cards.forEach((o, i) => { if (!o.flipAt || now - o.flipAt >= FLIP_MS) drawCard(o, i, now); });
    cards.forEach((o, i) => { if (o.flipAt && now - o.flipAt < FLIP_MS) drawCard(o, i, now); });   // turning cards on top
  };
  const turnBack = now => { open.forEach(i => { cards[i].up = false; cards[i].flipAt = now; }); open = []; downAt = 0; dirty = true; };
  const frame = now => {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    dens.frame(now); if (layout()) dirty = true;
    if (!L) return;
    if (ready && !playAt && count.over && now - t0 >= introMs) { playAt = now; dirty = true; if (opts.onStart) opts.onStart(); if (opts.onPairs) opts.onPairs(0, total, 0); }
    if (playAt && !wonAt) {
      const ms = now - playAt, sec = Math.floor(ms / 100); if (sec !== lastSec) { lastSec = sec; if (opts.onTick) opts.onTick(ms); }
      if (downAt && now >= downAt) { turnBack(now); playSfx('flip', .3); }
    }
    const anim = ready && (!playAt || cards.some(o => (o.flipAt && now - o.flipAt < FLIP_MS + 50) || (o.gone && now - o.gone < GONE_MS + 50)));
    if (dirty || anim) { draw(now); dirty = false; }
    if (wonAt && !done && now - wonAt >= END_MS) { done = true; if (opts.onWin) opts.onWin(wonAt - playAt, tries); }
  };
  const down = e => {
    if (!playAt || wonAt || !L) return;
    const b = cv.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top, i = cards.findIndex((o, j) => !o.gone && !o.up && Math.abs(px - L.at[j][0]) <= L.cw / 2 && Math.abs(py - L.at[j][1]) <= L.ch / 2);
    if (i < 0) return;
    e.preventDefault();
    const now = performance.now(), o = cards[i];
    if (open.length === 2) turnBack(now);                                         // two that differ are still up: they go back at once
    o.up = true; o.flipAt = now; open.push(i); dirty = true; playSfx('flip', .55);
    if (open.length < 2) return;
    tries++;
    const [p, q] = open.map(k => cards[k]);
    if (p.look === q.look) {
      p.gone = q.gone = now + FLIP_MS + 130; open = []; found++; playSfx(found === total ? 'win' : 'nice', found === total ? .7 : .4);
      if (found === total) { wonAt = now; if (opts.onTick) opts.onTick(now - playAt); }
    } else downAt = now + FLIP_MS + LOOK_MS;
    if (opts.onPairs) opts.onPairs(found, total, tries);
  };
  cv.addEventListener('pointerdown', down);
  if (window.__pxTest) cv.prState = () => {
    const b = cv.getBoundingClientRect();
    return { ready, playing: !!playAt && !wonAt, won: !!wonAt, found, total, tries, open: [...open], cards: cards.map((o, i) => ({ pair: o.k, look: o.look, up: o.up, gone: !!o.gone, page: L && [b.left + L.at[i][0], b.top + L.at[i][1]] })) };
  };
  raf = requestAnimationFrame(frame);
  return { stop() { stopped = true; cancelAnimationFrame(raf); cv.removeEventListener('pointerdown', down); cv.remove(); } };
}
