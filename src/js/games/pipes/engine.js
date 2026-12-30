// Leaky Pipes' drawing and play. Every free square holds a pipe piece; dragging one onto another square swaps the two.
// The water starts after rec.wait seconds and takes STEP_MS through each piece, which then can't be moved. The clock
// stops when the entrance and the exit are joined (then the water rushes through); if the water gets to an open end
// first, the run is lost. The rules are in logic.js. Pipes and blocked squares can be made of the material tiles (rec.pipe,
// rec.tex; copper pipes are drawn), and the blocked squares can take turns through up to 4 pictures (Use Images: img0..3).
// Whatever a pipe is made of, its middle stays open, so the water always shows.
import { bgAround, scenery } from '../scenery.js';
import { playSfx } from '../sfx.js';
import { canvasDensity } from '../density.js';
import { countdown } from '../countdown.js';
import { matSrc } from '../materials.js';
import { loadPics, showWhile } from '../art.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { DIRS4, PICS, PIECES, SIDES, STEP_MS, blockOf, blockedOf, findRoute, inCell, outCell, pipeOf, scramble, sideLen, solved, tidyBase, trace } from './logic.js';

export const BG = ['#2b5876', '#1c2f45'];
const WALL = '#24465f', WALL2 = '#1f3d54', FRAME = '#8fa3b5', FLOOR = '#31475c', FLOOR2 = '#374f66', IN = '#38bdf8', OUT = '#4ade80';
const METAL = [['#5f2f1b', '#b4643a', '#e39a63'], ['#6b4300', '#d08f1a', '#ffd35a']];      // outline, pipe, shine: copper, or brass once it's joined to the entrance
const PIPE = .46, HOLE = .27, COLLAR = [.6, .13], TEX = .13, MARGIN = .95;                    // widths in squares; the space round the board for the pipes in and out; TEX: how much wider a textured pipe is, so the texture shows beside the water
const VALVE = .5, EASE_MS = 130, RUSH_MS = 70, LEAK_MS = 1300, AFTER_MS = 600;     // the valve's distance from the board; a piece settling; the water's time a square once the pipe is whole
// a pipe's colours: [outline, pipe, shine]. A textured one joined to the entrance gets a gold outline and gold collars
const JOINED = ['#ffd35a', '#d08f1a'];
export function tidyPipes(r) {
  tidyBase(r); r.useImgs = r.useImgs === true;
  for (let k = 0; k < PICS; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id), by = r['imgBy' + k];
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    if (web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  }
  return r;
}
const slots = r => Array.from({ length: PICS }, (_, k) => k).filter(k => r.useImgs && r['img' + k]);
export const usedImgs = r => slots(r).map(k => r['img' + k]);                      // the pictures the blocked squares take turns through
const mid = d => [.5 + DIRS4[d][0] / 2, .5 + DIRS4[d][1] / 2];
const isStraight = (a, b) => (a + 2) % 4 === b;
// a bend from opening a to b turns round the square's corner between them
const bend = (a, b) => {
  const [ax, ay] = DIRS4[a], [bx, by] = DIRS4[b], a0 = Math.atan2(-by, -bx), a1 = Math.atan2(-ay, -ax);
  return { x: .5 + (ax + bx) / 2, y: .5 + (ay + by) / 2, a0, turn: Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)) };
};
// adds the way from a to b in the square at (x, y), as far as t (0 to 1), to a canvas path
const along = (g, x, y, s, a, b, t = 1) => {
  if (isStraight(a, b)) { const [px, py] = mid(a), [qx, qy] = mid(b); g.lineTo((x + px) * s, (y + py) * s); g.lineTo((x + px + (qx - px) * t) * s, (y + py + (qy - py) * t) * s); return; }
  const q = bend(a, b); g.arc((x + q.x) * s, (y + q.y) * s, s / 2, q.a0, q.a0 + q.turn * t, q.turn < 0);
};

/* ---- thumbnails, the picker card, icons and the creator's board */
const dPath = (a, b, S) => { const [px, py] = mid(a), [qx, qy] = mid(b); return `M${px * S} ${py * S}` + (isStraight(a, b) ? `L${qx * S} ${qy * S}` : `A${S / 2} ${S / 2} 0 0 ${bend(a, b).turn > 0 ? 1 : 0} ${qx * S} ${qy * S}`); };
const collarSvg = (d, S, c, tex) => { const [mx, my] = mid(d), [dx, dy] = DIRS4[d], long = COLLAR[0] + (tex ? TEX : 0), w = (dx ? COLLAR[1] : long) * S, h = (dx ? long : COLLAR[1]) * S; return `<rect x="${(mx * S - w / 2 - dx * COLLAR[1] * S / 2).toFixed(1)}" y="${(my * S - h / 2 - dy * COLLAR[1] * S / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${c[1]}" stroke="${c[0]}" stroke-width="1.4"/>`; };
// a pipe in layers, from the outside in. tex: { fill, c } for a textured one (fill: its pattern), else null
const pipeLayers = (line, c, tex, on) => tex ? line(PIPE + TEX + .08, on ? JOINED[0] : '#16202b') + line(PIPE + TEX, tex.fill) + line(HOLE + .07, 'rgba(0,0,0,.45)') : line(PIPE + .07, c[0]) + line(PIPE, c[1]) + line(PIPE - .09, c[2]);
const collarCols = (c, tex, on) => tex ? on ? ['#6b4300', JOINED[1]] : ['#16202b', tex.c] : c;
const tilePat = (id, src, size) => `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse"><image href="${src}" width="${size}" height="${size}"/></pattern>`;
export const pieceSvg = (k, x, y, S, on, wet, tex = null) => {
  const [a, b] = PIECES[k], p = dPath(a, b, S), c = METAL[on ? 1 : 0], line = (w, col) => `<path d="${p}" fill="none" stroke="${col}" stroke-width="${(w * S).toFixed(1)}"/>`, cc = collarCols(c, tex, on);
  return `<g transform="translate(${x} ${y})">${pipeLayers(line, c, tex, on)}${collarSvg(a, S, cc, tex)}${collarSvg(b, S, cc, tex)}${line(HOLE, wet ? IN : '#182838')}${wet ? line(.05, '#c9f1ff') : ''}</g>`;
};
// a pipe's texture for pieceSvg, and its pattern to put in the same picture
export const texSvg = (r, id, size) => { const t = pipeOf(r.pipe); return t.id === 'copper' ? { tex: null, defs: '' } : { tex: { fill: `url(#${id})`, c: t.c }, defs: `<defs>${tilePat(id, matSrc(t.id), size)}</defs>` }; };
export const pipeIcon = pipe => { const t = texSvg({ pipe }, 'pitx' + pipe, 34); return `<svg viewBox="0 0 60 60">${t.defs}${pieceSvg(5, 4, 4, 52, false, true, t.tex)}</svg>`; };
export const blockIcon = tex => `<svg viewBox="0 0 60 60"><defs>${tilePat('pibx' + tex, matSrc(tex), 60)}</defs><rect x="5" y="5" width="50" height="50" rx="7" fill="url(#pibx${tex})" stroke="#1b2733" stroke-width="3"/></svg>`;
// a fixed way through the board with the water half way (new pieces are dealt in play). edit: a target on every square
// and on the spots round the edge the ends can move to; end: which end is picked ('en' or 'ex')
export function pipesSvg(recIn, uid = '', edit = false, end = '') {
  const r = tidyPipes({ ...recIn }), id = 'pi' + String(uid + (recIn.id || '')).replace(/[^\w-]/g, ''), S = 40, W = r.cols * S, H = r.rows * S, m = S * (edit ? 1.05 : MARGIN);
  let sd = 7; const rnd = () => { sd = (sd * 1103515245 + 12345) % 2147483648; return sd / 2147483648; };
  const board = solved(r, rnd), run = board ? trace(r, board).run.map(q => q.i) : [], blocked = blockedOf(r);
  const px = texSvg(r, id + 'p', 26), pics = usedImgs(r);
  let g = `<rect x="${-W * 3}" y="${-H * 3}" width="${W * 7}" height="${H * 7}" fill="url(#${id}w)"/>${bgAround(r, -m, -m, W + 2 * m, H + 2 * m)}`;
  const stub = (side, i, wet) => {                                                // a pipe from the board's edge off the picture
    const d = SIDES.indexOf(side), [dx, dy] = DIRS4[d], x = dx ? (dx > 0 ? W : 0) : (i + .5) * S, y = dy ? (dy > 0 ? H : 0) : (i + .5) * S, far = S * 30, c = METAL[1];
    const l = (w, col) => `<path d="M${x} ${y}L${x + dx * far} ${y + dy * far}" stroke="${col}" stroke-width="${(w * S).toFixed(1)}"/>`;
    return pipeLayers(l, c, px.tex, true) + l(HOLE, wet ? IN : '#182838') + `<g transform="translate(${x - S / 2 - dx * S / 2 + dx * S} ${y - S / 2 - dy * S / 2 + dy * S})">${collarSvg((d + 2) % 4, S, collarCols(c, px.tex, true), px.tex)}</g>`;
  };
  const badge = (side, i, en) => {
    const d = SIDES.indexOf(side), [dx, dy] = DIRS4[d], x = dx ? (dx > 0 ? W : 0) + dx * S * .52 : (i + .5) * S, y = dy ? (dy > 0 ? H : 0) + dy * S * .52 : (i + .5) * S;
    return `<circle cx="${x}" cy="${y}" r="11" fill="${en ? '#0369a1' : '#15803d'}" stroke="${end === (en ? 'en' : 'ex') ? '#fff' : en ? IN : OUT}" stroke-width="${end === (en ? 'en' : 'ex') ? 3.5 : 2}"/><path d="M-3 -5L3 0L-3 5" transform="translate(${x} ${y}) rotate(${((en ? d + 2 : d) % 4) * 90})" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  };
  g += stub(r.ens, r.eni, true) + stub(r.exs, r.exi, false);
  g += `<rect x="-5" y="-5" width="${W + 10}" height="${H + 10}" rx="7" fill="none" stroke="${FRAME}" stroke-width="5"/><rect width="${W}" height="${H}" fill="${FLOOR}"/>`;
  for (let i = 0; i < blocked.length; i++) {
    const c = i % r.cols, y = Math.floor(i / r.cols), k = run.indexOf(i);
    if ((c + y) % 2) g += `<rect x="${c * S}" y="${y * S}" width="${S}" height="${S}" fill="${FLOOR2}"/>`;
    if (blocked[i]) {
      const j = r.level.findIndex(o => o.c === c && o.r === y), n = pics.length;    // with pictures: the next one's turn, in a frame of the texture's colour
      g += n ? `<use href="#${id}i${j % n}" x="${c * S + 1.5}" y="${y * S + 1.5}"/><rect x="${c * S + 2}" y="${y * S + 2}" width="${S - 4}" height="${S - 4}" rx="4" fill="none" stroke="${blockOf(r.tex).c}" stroke-width="3"/>`
        : `<rect x="${c * S + 1.5}" y="${y * S + 1.5}" width="${S - 3}" height="${S - 3}" rx="4" fill="url(#${id}s)" stroke="#1b2733" stroke-width="2"/>`;
    }
    else if (board && (!edit || k >= 0)) g += `<g${k < 0 ? ' opacity=".75"' : ''}>${pieceSvg(board[i], c * S, y * S, S, k >= 0, k >= 0 && k < run.length / 2, px.tex)}</g>`;
    if (edit) g += `<rect data-c="${c}" data-r="${y}" x="${c * S + 1}" y="${y * S + 1}" width="${S - 2}" height="${S - 2}" rx="4" fill="transparent" stroke="rgba(255,255,255,.2)" stroke-dasharray="4 4" class="picell"/>`;
  }
  if (edit) SIDES.forEach((s, d) => { for (let i = 0; i < sideLen(r, s); i++) if (!(s === r.ens && i === r.eni) && !(s === r.exs && i === r.exi)) {
    const x = d === 0 ? W + S * .52 : d === 2 ? -S * .52 : (i + .5) * S, y = d === 1 ? H + S * .52 : d === 3 ? -S * .52 : (i + .5) * S;
    g += `<circle cx="${x}" cy="${y}" r="12" fill="#fff" fill-opacity=".1" stroke="#fff" stroke-opacity=".3" stroke-dasharray="4 3" class="piend"/>`;
  } });
  g += badge(r.ens, r.eni, true) + badge(r.exs, r.exi, false);
  return `<svg viewBox="${-m} ${-m} ${W + 2 * m} ${H + 2 * m}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="${id}w" width="44" height="28" patternUnits="userSpaceOnUse"><rect width="44" height="28" fill="${WALL2}"/><path d="M1 1h42v12h-42zM0 15h21v12h-21zM23 15h21v12h-21z" fill="${WALL}"/></pattern>${r.level.length && !pics.length ? tilePat(id + 's', matSrc(r.tex), 64) : ''}${r.level.length ? pics.map((q, k) => `<symbol id="${id}i${k}" width="${S - 3}" height="${S - 3}" viewBox="0 0 60 60" preserveAspectRatio="none"><image href="${picOf(q).src}" width="60" height="60" preserveAspectRatio="xMidYMid slice"/></symbol>`).join('') : ''}</defs>${px.defs}${g}</svg>`;
}

const imgs = {};
// plays a record in parent. opts: top (px at the top to keep clear), onStart, onTick(ms), onWater() (it starts to run),
// onWin(ms), onLose(ms), onFail(text) (nothing to play: no way through, or it can't be anything but solved). Returns { stop }.
export function playPipes(parent, recIn, opts = {}) {
  const rec = tidyPipes({ ...recIn }), C = rec.cols, R = rec.rows, N = C * R, blocked = blockedOf(rec), side = SIDES.indexOf(rec.ens), outSide = SIDES.indexOf(rec.exs);
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), bg = document.createElement('canvas');
  cv.className = 'picv'; cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';
  cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Pipe pieces on a board: drag them into place to join the entrance to the exit');
  parent.appendChild(cv);
  const pipeTex = pipeOf(rec.pipe), blockTex = blockOf(rec.tex), picIds = usedImgs(rec), pics = [];
  const deal = scramble(rec, Math.random), board = deal || new Array(N).fill(-1), dens = canvasDensity(), from = new Map();   // from: square -> where the piece settling on it comes from
  let phase = 'load', stopped = false, raf = 0, last = 0, W = 0, H = 0, d = 1, L = null, sprites = [], ms = 0, endMs = 0, tick = -1, drag = null, now = 0;
  let flow = 0, watered = false, wet = [], way = trace(rec, board), leak = null, drops = [], splashed = false, doneAt = 0;   // flow: pieces the water has gone through, the entrance pipe the first
  const mats = [...new Set([pipeTex.id, blockTex.id])].filter(id => id !== 'copper');
  const scene = scenery(rec);
  showWhile(parent, Promise.all([scene.ready, loadPics(mats.map(id => [id, matSrc(id)]), imgs), ...picIds.map((id, i) => picImg(id).then(im => { pics[i] = im; }, () => {}))])).then(() => {   // a picture that won't load: the texture shows instead
    if (stopped) return;
    if (L) paint();
    if (!deal) { phase = 'none'; if (opts.onFail) opts.onFail(findRoute(rec) ? 'Too few free squares to scatter the pieces. Take some blocks away.' : 'The blocks leave no way through.'); return; }
    phase = 'count';
    countdown(parent, 'Join the entrance to the exit', 'Drag the pipes into place before the water leaks out', () => stopped, () => { phase = 'play'; if (opts.onStart) opts.onStart(); });
  });

  const box = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return;
    const k = dens.k(w, h); if (L && w === W && h === H && k === d) return;
    W = w; H = h; d = k; cv.width = bg.width = Math.round(w * k); cv.height = bg.height = Math.round(h * k);
    const top = Math.max(0, opts.top || 0) + 4, s = Math.min((w - 4) / (C + MARGIN * 2), (h - top - 6) / (R + MARGIN * 2), 104);
    L = { s, x: (w - s * C) / 2, y: top + (h - top - s * R) / 2, far: (w + h) / s };
    paint();
  };
  const paint = () => { sprites = [0, 1].map(on => PIECES.map(p => sprite(p, on, L.s))); drawGround(); };   // again once the textures are in
  const pattern = (x, id, size) => { const im = imgs[id], p = im && im.naturalWidth ? x.createPattern(im, 'repeat') : null; if (p) p.setTransform(new DOMMatrix().scale(size / im.naturalWidth)); return p; };
  const layers = (x, s, on, path, ends) => {
    const line = (w, col) => { x.beginPath(); path(); x.lineWidth = w * s; x.strokeStyle = col; x.stroke(); };
    const tex = pipeTex.id === 'copper' ? null : { fill: pattern(x, pipeTex.id, s * .65) || pipeTex.c, c: pipeTex.c }, c = collarCols(METAL[on], tex, on), long = COLLAR[0] + (tex ? TEX : 0);
    pipeLayers(line, METAL[on], tex, on);
    ends.forEach(([ex, ey, e]) => {                                              // the collar at an opening, just inside its square
      const [dx, dy] = DIRS4[e], w = (dx ? COLLAR[1] : long) * s, h = (dx ? long : COLLAR[1]) * s;
      x.fillStyle = c[1]; x.strokeStyle = c[0]; x.lineWidth = Math.max(1, s * .035); box(x, ex * s - w / 2 - dx * COLLAR[1] * s / 2, ey * s - h / 2 - dy * COLLAR[1] * s / 2, w, h, s * .04); x.fill(); x.stroke();
    });
    line(HOLE, '#182838');
  };
  // a piece, drawn once per size with a little room round it
  const sprite = ([a, b], on, s) => {
    const e = document.createElement('canvas'), x = e.getContext('2d'), n = Math.ceil(s * 1.2 * d); e.width = e.height = n;
    x.setTransform(d, 0, 0, d, s * .1 * d, s * .1 * d); layers(x, s, on, () => along(x, 0, 0, s, a, b), [a, b].map(q => [...mid(q), q])); return e;
  };
  const endAt = (cell, e, far) => { const [mx, my] = mid(e), [dx, dy] = DIRS4[e]; return [cell[0] + mx + dx * far, cell[1] + my + dy * far]; };   // a point on the pipe in or out, far squares from the board
  // everything that never moves, drawn once per size
  const drawGround = () => {
    const x = bg.getContext('2d'), { s } = L; x.setTransform(d, 0, 0, d, 0, 0);
    x.fillStyle = WALL2; x.fillRect(0, 0, W, H); x.fillStyle = WALL;
    for (let y = 0, i = 0; y < H; y += 26, i++) for (let q = i % 2 ? -34 : 0; q < W; q += 68) x.fillRect(q + 1, y + 1, 66, 24);   // bricks
    scene.draw(x, 0, 0, W, H);
    x.translate(L.x, L.y);
    const f = s * .1; x.fillStyle = 'rgba(0,0,0,.3)'; box(x, -f, -f + s * .08, C * s + 2 * f, R * s + 2 * f, s * .14); x.fill();
    x.fillStyle = FRAME; box(x, -f, -f, C * s + 2 * f, R * s + 2 * f, s * .14); x.fill();
    x.fillStyle = FLOOR; x.fillRect(0, 0, C * s, R * s); x.fillStyle = FLOOR2;
    for (let i = 0; i < N; i++) if ((i % C + Math.floor(i / C)) % 2) x.fillRect((i % C) * s, Math.floor(i / C) * s, s, s);
    const pat = pattern(x, blockTex.id, s * 1.6);
    rec.level.forEach((o, j) => {
      const a = o.c * s + s * .04, b = o.r * s + s * .04, w = s * .92;
      const im = picIds.length && pics[j % picIds.length];
      if (im) {                                                                   // its picture, cut to a square, in a frame of the texture's colour
        const q = Math.min(im.naturalWidth, im.naturalHeight);
        x.save(); box(x, a, b, w, w, s * .12); x.clip(); x.drawImage(im, (im.naturalWidth - q) / 2, (im.naturalHeight - q) / 2, q, q, a, b, w, w); x.restore();
        box(x, a + s * .02, b + s * .02, w - s * .04, w - s * .04, s * .1); x.strokeStyle = blockTex.c; x.lineWidth = s * .08; x.stroke(); return;
      }
      x.fillStyle = pat || blockTex.c; box(x, a, b, w, w, s * .12); x.fill(); x.strokeStyle = '#1b2733'; x.lineWidth = s * .05; x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = s * .035; x.beginPath(); x.moveTo(a + s * .13, b + s * .07); x.lineTo(a + w - s * .13, b + s * .07); x.stroke();
    });
    [[inCell(rec), side], [outCell(rec), outSide]].forEach(([cell, e]) => {
      const [ax, ay] = endAt(cell, e, 0), [bx, by] = endAt(cell, e, L.far);
      layers(x, s, 1, () => { x.moveTo(ax * s, ay * s); x.lineTo(bx * s, by * s); }, [[ax, ay, (e + 2) % 4]]);
    });
  };
  const put = (k, on, x, y, z = 1) => { const { s } = L, w = s * 1.2 * z; g.drawImage(sprites[on][k], (x + .5) * s - w / 2, (y + .5) * s - w / 2, w, w); };
  const colOf = i => i % C, rowOf = i => Math.floor(i / C);
  // the water: from the edge of the screen, through the entrance pipe and the pieces it has got to
  const drawWater = () => {
    const { s } = L, cell = inCell(rec), start = Math.min(1, flow), path = () => {
      g.beginPath(); const [ax, ay] = endAt(cell, side, L.far), [bx, by] = endAt(cell, side, (1 - start) * (VALVE + .22)); g.moveTo(ax * s, ay * s); g.lineTo(bx * s, by * s);
      wet.forEach((q, k) => { const t = Math.max(0, Math.min(1, flow - 1 - k)); if (t > 0) along(g, colOf(q.i), rowOf(q.i), s, q.a, q.b, t); });
      const over = flow - 1 - wet.length; if (way.whole && endMs && over > 0) { const [ex, ey] = endAt(outCell(rec), outSide, over * L.far * .4); g.lineTo(ex * s, ey * s); }
    };
    g.lineCap = 'butt'; g.lineJoin = 'round';
    path(); g.strokeStyle = '#1d9be0'; g.lineWidth = HOLE * s; g.stroke(); g.strokeStyle = '#4cc3fa'; g.lineWidth = HOLE * s * .6; g.stroke();
    g.strokeStyle = 'rgba(224,247,255,.8)'; g.lineWidth = s * .05; g.setLineDash([s * .16, s * .3]); g.lineDashOffset = -(watered ? now / 1000 * s * (endMs && !leak ? 5 : .9) : 0); g.stroke(); g.setLineDash([]);
  };
  const badge = (x, y, r, fill, ring) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = ring; g.lineWidth = Math.max(2, r * .18); g.stroke(); };
  const draw = () => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bg, 0, 0); g.setTransform(d, 0, 0, d, 0, 0);
    if (phase === 'load') return;
    const { s } = L, on = new Set(way.run.map(q => q.i)); g.translate(L.x, L.y);
    for (let i = 0; i < N; i++) {
      if (board[i] < 0 || (drag && drag.i === i)) continue;
      if (!from.has(i)) put(board[i], on.has(i) ? 1 : 0, colOf(i), rowOf(i));
    }
    drawWater();
    if (drag) {                                                                   // where the held piece would go
      const to = drag.to, ok = to >= 0 && canMove(to);
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = Math.max(1.5, s * .04); g.setLineDash([s * .14, s * .1]); box(g, (colOf(drag.i) + .06) * s, (rowOf(drag.i) + .06) * s, s * .88, s * .88, s * .12); g.stroke(); g.setLineDash([]);
      if (to >= 0 && to !== drag.i) { g.strokeStyle = ok ? '#fff' : '#ff5d5d'; g.lineWidth = Math.max(2, s * .07); box(g, (colOf(to) + .05) * s, (rowOf(to) + .05) * s, s * .9, s * .9, s * .12); g.stroke(); }
    }
    from.forEach((f, i) => { const t = Math.min(1, (now - f.t0) / EASE_MS), e = 1 - (1 - t) * (1 - t); put(board[i], on.has(i) ? 1 : 0, f.x + (colOf(i) - f.x) * e, f.y + (rowOf(i) - f.y) * e); if (t >= 1) from.delete(i); });
    const [ix, iy] = endAt(inCell(rec), side, VALVE), [ox, oy] = endAt(outCell(rec), outSide, VALVE), rad = Math.max(12, s * .27);
    if (!watered) {                                                               // the valve: the seconds until the water runs
      const left = Math.max(0, rec.wait * 1000 - ms), hot = left < 5000 && phase === 'play', big = hot ? 1 + .1 * Math.max(0, 1 - (left % 1000) / 1000 * 2) : 1;
      badge(ix * s, iy * s, rad * big, hot ? '#b91c1c' : '#0c4a6e', 'rgba(255,255,255,.3)');
      g.strokeStyle = hot ? '#fecaca' : IN; g.lineWidth = Math.max(2, rad * .18); g.beginPath(); g.arc(ix * s, iy * s, rad * big, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left / (rec.wait * 1000)); g.stroke();
      g.fillStyle = '#fff'; g.font = '800 ' + Math.round(rad * 1.05) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(Math.ceil(left / 1000)), ix * s, iy * s + rad * .06);
    }
    if (!(way.whole && endMs)) {
      badge(ox * s, oy * s, rad, '#15803d', OUT); g.save(); g.translate(ox * s, oy * s); g.rotate(outSide * Math.PI / 2);
      const q = rad * .42; g.strokeStyle = '#fff'; g.lineWidth = rad * .24; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(-q * .6, -q); g.lineTo(q * .6, 0); g.lineTo(-q * .6, q); g.stroke(); g.restore();
    }
    if (leak) {
      const t = Math.min(1, (now - leak.t0) / LEAK_MS); g.fillStyle = 'rgba(56,189,248,.55)'; g.beginPath(); g.ellipse((leak.x + leak.dx * .35) * s, (leak.y + leak.dy * .35) * s, s * (.2 + .75 * t), s * (.15 + .6 * t), 0, 0, 7); g.fill();
      g.fillStyle = '#bdeeff'; drops.forEach(p => { g.beginPath(); g.arc(p.x * s, p.y * s, p.r * s, 0, 7); g.fill(); });
    }
    if (drag) { g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = s * .15 * d; g.shadowOffsetY = s * .1 * d; put(board[drag.i], 0, drag.x - .5, drag.y - .5, 1.12); g.shadowColor = 'transparent'; }
  };

  const isWet = i => wet.some(q => q.i === i), canMove = i => i >= 0 && !blocked[i] && !isWet(i);
  const letGo = () => { if (!drag) return; from.set(drag.i, { x: drag.x - .5, y: drag.y - .5, t0: now }); drag = null; cv.style.cursor = 'grab'; };   // back to where it came from
  const lose = q => {                                                             // q: the piece the water leaves by, or undefined: straight from the entrance pipe
    const e = q ? q.b : (side + 2) % 4, [x, y] = q ? [colOf(q.i) + mid(e)[0], rowOf(q.i) + mid(e)[1]] : endAt(inCell(rec), side, 0);
    letGo(); phase = 'leak'; endMs = ms; leak = { x, y, dx: DIRS4[e][0], dy: DIRS4[e][1], t0: now }; playSfx('splash', .7); playSfx('lose', .6); cv.style.cursor = 'default';
  };
  const stepWater = dt => {
    if (phase === 'play') {
      if (ms < rec.wait * 1000) return;
      if (!watered) { watered = true; playSfx('splash', .35); if (opts.onWater) opts.onWater(); }
      flow += dt / STEP_MS;
      while (phase === 'play' && flow >= wet.length + 1) {                        // at the end of the last wet piece: on into the next one, or out
        const q = way.run[wet.length]; if (q) { if (drag && drag.i === q.i) { letGo(); way = trace(rec, board); } wet.push(q); } else { flow = wet.length + 1; lose(wet[wet.length - 1]); }
      }
    } else if (phase === 'rush') {
      flow += dt / RUSH_MS; const full = wet.length + 1;
      if (flow >= full && !splashed) { splashed = true; playSfx('splash', .5); playSfx('win', .7); doneAt = now; }
      if (splashed && now - doneAt > AFTER_MS) { phase = 'done'; if (opts.onWin) opts.onWin(endMs); }
    } else if (phase === 'leak') {
      for (let k = 0; k < 2; k++) if (drops.length < 90) { const a = Math.random() - .5; drops.push({ x: leak.x, y: leak.y, vx: leak.dx * (2 + Math.random() * 2) + a * 3 * Math.abs(leak.dy), vy: leak.dy * (2 + Math.random() * 2) + a * 3 * Math.abs(leak.dx) - 1, r: .03 + Math.random() * .05 }); }
      drops.forEach(p => { p.vy += 9 * dt / 1000; p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; });
      if (now - leak.t0 > LEAK_MS) { phase = 'done'; if (opts.onLose) opts.onLose(endMs); }
    }
  };
  const frame = t => {
    if (stopped) return;
    raf = requestAnimationFrame(frame); dens.frame(t);
    const dt = last ? Math.min(250, t - last) : 0; last = t; now = t; layout();
    if (!L) return;
    if (phase === 'play') { ms += dt; const k = Math.floor(ms / 100); if (k !== tick) { tick = k; if (opts.onTick) opts.onTick(ms); } }
    stepWater(dt); if (!stopped) draw();
  };
  const spot = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left - L.x) / L.s, (e.clientY - b.top - L.y) / L.s]; };
  const cellAt = (x, y) => x < 0 || y < 0 || x >= C || y >= R ? -1 : Math.floor(y) * C + Math.floor(x);
  const down = e => {
    if (phase !== 'play' || drag || !L || e.button > 0) return;
    const [x, y] = spot(e), i = cellAt(x, y); if (i < 0 || blocked[i]) return;
    if (isWet(i)) { playSfx('wrong', .3); return; }                               // there's water in it
    e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    from.delete(i); drag = { i, id: e.pointerId, x, y, to: i }; cv.style.cursor = 'grabbing'; playSfx('pickup', .4);
  };
  const move = e => { if (!drag || e.pointerId !== drag.id) return; [drag.x, drag.y] = spot(e); drag.to = cellAt(drag.x, drag.y); };
  const up = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const { i, x, y } = drag, to = cellAt(x, y), had = way.run.length;
    if (to === i || !canMove(to)) { if (to !== i && to >= 0) playSfx('wrong', .3); letGo(); return; }
    drag = null; cv.style.cursor = 'grab';
    [board[i], board[to]] = [board[to], board[i]];
    from.set(to, { x: x - .5, y: y - .5, t0: now }); from.set(i, { x: colOf(to), y: rowOf(to), t0: now });
    way = trace(rec, board);
    if (way.whole) { phase = 'rush'; endMs = Math.max(1, ms); watered = true; wet = way.run; cv.style.cursor = 'default'; playSfx('perfect', .5); if (opts.onTick) opts.onTick(endMs); return; }
    playSfx(way.run.length > had ? 'snap' : 'drop', .45);
  };
  const cancel = e => { if (drag && e.pointerId === drag.id) letGo(); };
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', cancel);
  if (window.__pxTest) cv.piState = () => ({ phase, ms, flow, watered, board: [...board], wet: wet.map(q => q.i), joined: way.run.length, held: drag ? drag.i : -1, page: i => { const b = cv.getBoundingClientRect(); return [b.left + L.x + (colOf(i) + .5) * L.s, b.top + L.y + (rowOf(i) + .5) * L.s]; } });
  raf = requestAnimationFrame(frame);
  return { stop() { stopped = true; cancelAnimationFrame(raf); cv.remove(); } };
}
