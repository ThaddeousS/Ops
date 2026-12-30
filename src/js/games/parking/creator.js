// The Parked In creator (view 'parking', #build-parking / #edit-<id>; a published one, #game-<id>, just plays), on the
// puzzle page (puzzshell.js). The preview is the board editor: tap an empty square to add the picked piece, drag a
// piece (or the red car) to move it, tap one to select it (Turn, Remove, colours under the board), tap an arrow round
// the edge to move the exit. Then ready-made and random layouts, the pieces to add, columns and rows. After each
// change the solver (logic.js) says whether a way out can be cleared and in how few moves (saved as rec.par).
import { svgMap } from '../../upright.js';
import { shared } from '../../store/state.js';
import { mk } from '../../feed.js';
import { toast } from '../../home/helpers.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { parkingSvg, planterIcon, playParking, vehicleIcon } from './engine.js';
import { GRID, LAYOUTS, PAINTS, VEHICLES, carCount, cellsOf, exitCell, fits, layoutRec, lenOf, randomLayout, solve, tidyParking, vehicleOf } from './logic.js';

let timer = 0;
const movesTxt = n => n + (n === 1 ? ' move' : ' moves');
export const stopParking = () => { clearTimeout(timer); stopShell('pjview'); };

export function startParking() {
  stopParking();
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyParking({ mode: 'parking', ...layoutRec('classic'), player: {}, ...(pub || dr || {}) });
  let moves = 0;
  const sh = puzzleShell({
    rec, cls: 'pjview',
    play: (stage, r, cbs) => { moves = 0; return playParking(stage, r, { onStart: cbs.onStart, onTick: cbs.onTick, onFail: cbs.onFail, onWin: cbs.onWin, onMove: n => { moves = n; cbs.onFail(movesTxt(n)); } }); },
    winTitle: 'You\u2019re out!', winText: ms => movesTxt(moves) + ' in ' + (ms / 1000).toFixed(2) + 's.' + (rec.par ? ' It can be done in ' + movesTxt(rec.par) + '.' : ''),
    playMsg: () => 'Slide the cars to clear a way to the exit',
    title: 'Make a Parked In puzzle', sub: 'Park cars between the red car and the exit. Players slide them forwards and backwards; once there\u2019s a clear way out, the red car drives off by itself.',
    askText: 'You have to solve your puzzle before it can be published. Clear a way to the exit to publish it.', namePh: 'e.g. Boxed In', defName: 'My car park'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg pjgrid'); prev.appendChild(view);
  let tool = 'car', turn = 0, paint = rec.level.length, sel = -1, seq = 0;          // the piece to add, the way the next one points, its colour, the selected piece
  const drawPrev = () => { view.innerHTML = parkingSvg(rec, 'cr', true, sel); };    // built from clamped numbers and the tables

  /* ---- under the board: is it solvable, and the selected piece's buttons */
  const stat = mk('div', 'pjstat'), bar = mk('div', 'pjbar'); stat.setAttribute('role', 'status');
  const judge = () => {
    stat.className = 'pjstat busy'; stat.textContent = 'Checking\u2026'; clearTimeout(timer);
    const my = ++seq;
    timer = setTimeout(() => {
      if (my !== seq) return;
      const s = solve(rec, { ms: 250 }), par = s.state === 'solved' ? s.moves : 0;
      stat.className = 'pjstat ' + (s.state === 'solved' && s.moves ? 'ok' : s.state === 'unknown' ? '' : 'bad');
      stat.textContent = s.state === 'stuck' ? 'No way out: the red car can\u2019t reach the exit, however the cars are moved.'
        : s.state === 'unknown' ? 'A big one: too many positions to check here. You\u2019ll find out by solving it.'
          : s.moves ? 'Solvable in ' + movesTxt(s.moves) + '.' : 'The way out is already clear. Park some cars in it.';
      if (par !== rec.par) { rec.par = par; if (shared.curDraft.id) save(); }
    }, 200);
  };
  const buttons = () => {
    bar.textContent = ''; const o = rec.level[sel];
    if (!o) { bar.appendChild(mk('small', 'pxnote', 'Tap an empty square to add the piece picked below. Drag a piece or the red car to move it, tap a piece to turn, paint or remove it, and tap an arrow round the edge to move the exit.')); return; }
    const row = mk('div', 'pjacts'), del = pbtn('pjact', 'Remove');
    row.appendChild(mk('b', null, o.kind === 'wall' ? 'Planter' : vehicleOf(o.t).name));
    if (o.kind === 'car') { const t = pbtn('pjact', 'Turn'); t.addEventListener('click', () => turnIt(o)); row.appendChild(t); }
    del.addEventListener('click', () => { rec.level.splice(sel, 1); sel = -1; changed(); }); row.appendChild(del); bar.appendChild(row);
    if (o.kind !== 'car') return;
    const sw = mk('div', 'tgsws');
    PAINTS.forEach(p => { const b = pbtn('tgsw' + (p.id === o.col ? ' sel' : '')); b.style.background = p.c; b.setAttribute('aria-label', p.name); b.setAttribute('aria-pressed', String(p.id === o.col)); b.addEventListener('click', () => { o.col = p.id; changed(); }); sw.appendChild(b); });
    bar.appendChild(sw);
  };
  const changed = () => { rec.par = 0; count.textContent = String(carCount(rec)); drawPrev(); buttons(); save(); judge(); };
  // o moved so that it covers square (c, r), pointing d: the first place that's free, or null
  const placeAt = (o, c, r, d, skip) => {
    for (let k = 0; k < lenOf(o); k++) { const p = { ...o, d, c: c - (d % 2 ? 0 : k), r: r - (d % 2 ? k : 0) }; if (fits(rec, p, skip)) return p; }
    return null;
  };
  const turnIt = o => {                                                           // a quarter turn about any of its squares; half a turn always fits
    for (const d of [(o.d + 1) % 4, (o.d + 2) % 4]) for (const [c, r] of cellsOf(o)) { const p = placeAt(o, c, r, d, sel); if (p) { rec.level[sel] = p; turn = d; changed(); return; } }
  };
  const add = (c, r) => {
    if (tool === 'wall') { const p = { kind: 'wall', c, r }; if (!fits(rec, p)) { toast('A planter can\u2019t block the exit.'); return; } rec.level.push(p); sel = -1; changed(); return; }
    const o = { kind: 'car', c, r, t: tool, d: turn, col: PAINTS[paint % PAINTS.length].id }, p = placeAt(o, c, r, turn, -1) || placeAt(o, c, r, (turn + 1) % 4, -1);
    if (!p) { toast('There\u2019s no room for that there.'); return; }
    paint++; turn = p.d; rec.level.push(p); sel = rec.level.length - 1; changed();
  };

  /* ---- the board: taps and drags, in squares */
  const spot = e => { const m = svgMap(view.firstElementChild); return m ? [(e.clientX - m.e) / m.a / 40, (e.clientY - m.f) / m.d / 40] : [-9, -9]; };
  const inside = (c, r) => c >= 0 && r >= 0 && c < rec.cols && r < rec.rows;
  let hold = null;
  view.addEventListener('pointerdown', e => {
    if (hold || e.button > 0) return;
    const [x, y] = spot(e), c = Math.floor(x), r = Math.floor(y), hero = c === rec.sc && r === rec.sr, i = inside(c, r) ? gridIndex(c, r) : -1;
    hold = { id: e.pointerId, c, r, x: e.clientX, y: e.clientY, hero, i, o: i >= 0 ? { ...rec.level[i] } : null, moved: false };
    try { view.setPointerCapture(e.pointerId); } catch (err) {}
  });
  const gridIndex = (c, r) => rec.level.findIndex(o => cellsOf(o).some(q => q[0] === c && q[1] === r));
  view.addEventListener('touchstart', e => { if (e.target.closest('.pjitem')) e.preventDefault(); }, { passive: false });   // a finger on a piece drags it, not the page (touch-action has no effect on an SVG group)
  view.addEventListener('pointermove', e => {
    if (!hold || e.pointerId !== hold.id || (!hold.hero && !hold.o)) return;
    const [x, y] = spot(e), dc = Math.floor(x) - hold.c, dr = Math.floor(y) - hold.r;
    if (!hold.moved && !dc && !dr) return;
    if (hold.hero) {
      const c = Math.floor(x), r = Math.floor(y); if (!inside(c, r) || gridIndex(c, r) >= 0 || (c === rec.sc && r === rec.sr)) return;
      rec.sc = c; rec.sr = r;
    } else {
      const p = { ...hold.o, c: hold.o.c + dc, r: hold.o.r + dr }, o = rec.level[hold.i]; if ((p.c === o.c && p.r === o.r) || !fits(rec, p, hold.i)) return;
      rec.level[hold.i] = p; sel = hold.i;
    }
    hold.moved = true; drawPrev();
  });
  view.addEventListener('pointerup', e => {
    if (!hold || e.pointerId !== hold.id) return;
    const h = hold; hold = null;
    if (h.moved) { changed(); return; }
    if (Math.hypot(e.clientX - h.x, e.clientY - h.y) > 12) return;
    if (h.o) { sel = sel === h.i ? -1 : h.i; drawPrev(); buttons(); return; }
    if (h.hero) { toast('Drag the red car to move its start.'); return; }
    if (inside(h.c, h.r)) { add(h.c, h.r); return; }
    const s = h.c === rec.cols ? 'right' : h.c === -1 ? 'left' : h.r === rec.rows ? 'bottom' : h.r === -1 ? 'top' : null, i = s === 'left' || s === 'right' ? h.r : h.c;   // the edge: the exit goes there
    if (!s || i < 0 || i >= (s === 'left' || s === 'right' ? rec.rows : rec.cols)) return;
    const [c, r] = exitCell({ ...rec, exs: s, exi: i });
    if (rec.level.some(o => o.kind === 'wall' && o.c === c && o.r === r)) { toast('There\u2019s a planter in front of that spot.'); return; }
    rec.exs = s; rec.exi = i; changed();
  });
  view.addEventListener('pointercancel', () => { if (hold && hold.moved) changed(); hold = null; });
  wrap.append(prev, stat, bar);

  /* ---- the piece to add, and layouts */
  const lh = sec('Parked cars '), count = mk('b', null, String(carCount(rec))); lh.appendChild(count);
  const pieces = mk('div', 'pxsizes pjpieces'), pbs = [];
  [...VEHICLES, { id: 'wall', name: 'Planter' }].forEach((v, i) => {
    const b = pbtn('pxsbtn'), ic = mk('span', 'stkic'); ic.innerHTML = v.id === 'wall' ? planterIcon() : vehicleIcon(v.id, PAINTS[i].id, v.id);   // static markup from the tables
    b.append(ic, mk('span', null, v.name)); b.addEventListener('click', () => { tool = v.id; mark(); }); pbs.push([v.id, b]); pieces.appendChild(b);
  });
  const mark = () => pbs.forEach(([id, b]) => { b.classList.toggle('sel', id === tool); b.setAttribute('aria-pressed', String(id === tool)); });
  mark(); wrap.append(pieces, mk('small', 'pxnote', 'The piece a tap adds. Cars and pickups take 2 squares, buses and trucks 3. Planters take 1 and never move: use them to shape the car park.'));
  sec('Board layout');
  const lrow = mk('div', 'pxsizes'), use = f => { Object.assign(rec, f); tidyParking(rec); sel = -1; paint = carCount(rec); sliders.forEach(s => s()); changed(); };
  LAYOUTS.forEach(l => { const b = pbtn('pxsbtn', l.name); b.addEventListener('click', () => use(layoutRec(l.id))); lrow.appendChild(b); });
  const blank = pbtn('pxsbtn', 'Blank'), rand = pbtn('pxsbtn', 'Random');
  blank.addEventListener('click', () => use({ level: [] }));
  rand.addEventListener('click', () => {
    rand.disabled = true; rand.textContent = 'Parking\u2026';
    setTimeout(() => { const l = randomLayout(rec.cols, rec.rows, Math.random, { tries: 80, ms: 450, maxStates: 1500 }); rand.disabled = false; rand.textContent = 'Random'; if (l && view.isConnected) use(l); }, 30);
  });
  lrow.append(blank, rand); wrap.append(lrow, mk('small', 'pxnote', 'Random fills a board of the size set below, and can always be solved. Tap it again for another.'));

  /* ---- size: shrinking drops what no longer fits; until the slider is let go, growing back brings it back */
  const sliders = [];
  const slider = (title, key, small, big) => {
    const h = sec(title + ' '), v = mk('b', null, String(rec[key])); h.appendChild(v); let was = null;
    const r = mk('input', 'pxrange'); r.type = 'range'; r.min = GRID.min; r.max = GRID.max; r.step = 1; r.value = rec[key]; r.setAttribute('aria-label', title);
    const rl = mk('div', 'pxrl'); rl.append(mk('span', null, GRID.min + ' \u00b7 ' + small), mk('span', null, GRID.max + ' \u00b7 ' + big));
    r.addEventListener('input', () => {
      if (!was) was = { sc: rec.sc, sr: rec.sr, exi: rec.exi, level: rec.level };
      Object.assign(rec, was, { [key]: +r.value }); tidyParking(rec); sel = -1; v.textContent = String(rec[key]); drawPrev(); buttons(); count.textContent = String(carCount(rec));
    });
    r.addEventListener('change', () => { was = null; changed(); });
    sliders.push(() => { was = null; r.value = rec[key]; v.textContent = String(rec[key]); });
    wrap.append(r, rl);
  };
  slider('Columns', 'cols', 'narrow', 'wide');
  slider('Rows', 'rows', 'short', 'tall');

  drawPrev(); buttons(); judge();
  sh.finish();
}
