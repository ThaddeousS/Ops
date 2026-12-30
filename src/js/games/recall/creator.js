// The Brick Recall creator (view 'recall', #build-recall / #edit-<id>; a published one, #game-<id>, just plays), on the
// puzzle page (puzzshell.js). The preview is the board editor: tap an empty square to add the picked brick, drag a brick
// to move it, tap one to turn, recolour or remove it. Then templates to start from, the brick to add (shape, turn,
// colour) with Use Images (games/faces.js: a picture on a brick), and the board's size. Publishing: at least LEAST bricks on the board, then get one right.
import { svgMap } from '../../upright.js';
import { shared } from '../../store/state.js';
import { mk } from '../../feed.js';
import { toast } from '../../home/helpers.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { BONUS, COLS, COL_IDS, LEAST, MOST, RIGHT, ROWS, SHAPES, TEMPLATES, WRONG, brickAt, dropBricks, fits, placeOver, randomStack, squaresOn, template, turnsOf } from './logic.js';
import { LOOK_MS, boardSvg, brickIcon, bricksText, colourOf, overText, playRecall, recallSvg, tidyRecall } from './engine.js';

export const stopRecall = () => stopShell('rcview');

export function startRecall() {
  stopRecall();
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyRecall({ mode: 'recall', ...template('starter'), player: {}, ...(pub || dr || {}) });
  let got = 0, took = 0;
  const sh = puzzleShell({
    rec, cls: 'rcview', startText: '0.0s',
    play: (stage, r, cbs) => playRecall(stage, r, {
      onStart: cbs.onStart, onTick: ms => cbs.onTick(ms), onScore: n => cbs.onScore(n + ' pts'), onFail: cbs.onFail,
      onPlaced: (k, n) => { if (k) cbs.onFail(k < n ? k + ' of ' + n + ' placed' : 'Move any you\u2019re unsure of, then tap Done'); },
      onCount: () => cbs.onFail('Here\u2019s how you did'),
      onOver: (n, right, ms) => { got = right; took = ms; if (cbs.verifying && !right) cbs.onLose({}); else cbs.onWin(n); }
    }),
    loseTitle: () => 'Not yet', loseText: () => 'No brick was in the right place this time. Get at least one right to publish.',
    verifyMsg: 'Publish check: get one brick right',
    winTitle: n => n + ' points!', winText: () => overText(rec, got, took),
    playMsg: () => 'Put the bricks back',
    title: 'Make a Brick Recall game', sub: 'Stack bricks in a pattern. Players get ' + LOOK_MS / 1000 + ' seconds to remember it before the bricks scatter, then they put it back together. A brick in the right place is worth ' + RIGHT + ' points plus up to ' + BONUS + ' for a quick finish. One in the wrong place takes ' + WRONG + ' off.',
    notReady: () => rec.level.length < LEAST ? 'Put at least ' + LEAST + ' bricks on the board to publish. It has ' + (rec.level.length || 'none') + '.' : '',
    askText: 'To publish, play your game and get at least one brick in the right place.',
    notPub: 'Not published. Get one brick right to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Castle Recall', defName: 'My bricks'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg rcgrid'); prev.appendChild(view);
  let shape = 'two', turn = 0, col = 'red', sel = -1;                             // the brick a tap adds, and the selected one
  const drawPrev = () => { view.innerHTML = boardSvg(rec, sel); };                // built from clamped numbers and the tables

  /* ---- under the board: how many, and the selected brick's buttons */
  const stat = mk('div', 'pjstat'), bar = mk('div', 'pjbar'); stat.setAttribute('role', 'status');
  const swatches = (cur, pick) => {
    const row = mk('div', 'tgsws');
    COL_IDS.map(colourOf).forEach(c => { const b = pbtn('tgsw' + (c.id === cur ? ' sel' : '')); b.style.background = c.c; b.setAttribute('aria-label', c.name); b.setAttribute('aria-pressed', String(c.id === cur)); b.addEventListener('click', () => pick(c.id)); row.appendChild(b); });
    return row;
  };
  const buttons = () => {
    bar.textContent = ''; const o = rec.level[sel];
    if (!o) { bar.appendChild(mk('small', 'pxnote', 'Tap an empty square to add the picked brick. Drag a brick to move it, or tap one to turn, recolour or remove it.')); return; }
    const row = mk('div', 'pjacts'), del = pbtn('pjact', 'Remove');
    row.appendChild(mk('b', null, SHAPES.find(s => s.id === o.s).name + ' brick' + (rec.useImgs ? ' ' + (sel + 1) : '')));
    if (turnsOf(o.s) > 1) { const t = pbtn('pjact', 'Turn'); t.addEventListener('click', turnIt); row.appendChild(t); }
    del.addEventListener('click', () => { const k = sel; sel = -1; dropBricks(rec, rec.level.map((_, j) => j).filter(j => j !== k)); changed(); });
    row.appendChild(del); bar.append(row, swatches(o.col, id => { o.col = id; changed(); }));
  };
  const shown = () => {
    const n = rec.level.length; if (sel >= n) sel = -1;
    drawPrev(); buttons(); stat.className = 'pjstat ' + (n >= LEAST ? 'ok' : 'bad');
    stat.textContent = n < LEAST ? (n ? bricksText(rec) + '. ' : '') + 'Add at least ' + (LEAST - n) + (n ? ' more' : ' bricks') + ' to publish.' : bricksText(rec) + (n >= MOST ? ', as many as a board can have.' : n < 4 ? '. An easy one.' : n > 9 ? '. A hard one!' : '.');
  };
  const changed = () => { tidyRecall(rec); shown(); faces.refresh(); save(); };
  const turnIt = () => {                                                          // the next way round that has room, staying as close as it can
    const o = rec.level[sel];
    for (let i = 1; i < turnsOf(o.s); i++) {
      const p = { ...o, d: (o.d + i) % turnsOf(o.s) }; if (fits(rec, p, sel)) { rec.level[sel] = p; changed(); return; }
      for (const [c, r] of squaresOn(o)) { const q = placeOver(rec, p, c, r, sel); if (q) { rec.level[sel] = q; changed(); return; } }
    }
    toast('There\u2019s no room to turn it here.');
  };

  /* ---- the board: taps and drags, in squares */
  const spot = e => { const m = svgMap(view.firstElementChild); return m ? [Math.floor((e.clientX - m.e) / m.a / 40), Math.floor((e.clientY - m.f) / m.d / 40)] : [-9, -9]; };
  const inside = (c, r) => c >= 0 && r >= 0 && c < rec.cols && r < rec.rows;
  let hold = null;
  view.addEventListener('touchstart', e => { if (e.target.closest('.rcbricks')) e.preventDefault(); }, { passive: false });   // a finger on a brick drags it, not the page
  view.addEventListener('pointerdown', e => {
    if (hold || e.button > 0) return;
    const [c, r] = spot(e), i = inside(c, r) ? brickAt(rec, c, r) : -1;
    hold = { id: e.pointerId, c, r, x: e.clientX, y: e.clientY, i, o: i >= 0 ? { ...rec.level[i] } : null, moved: false };
    try { view.setPointerCapture(e.pointerId); } catch (err) {}
  });
  view.addEventListener('pointermove', e => {
    if (!hold || e.pointerId !== hold.id || !hold.o) return;
    const [c, r] = spot(e), p = { ...hold.o, c: hold.o.c + c - hold.c, r: hold.o.r + r - hold.r }, o = rec.level[hold.i];
    if ((p.c === o.c && p.r === o.r) || !fits(rec, p, hold.i)) return;
    rec.level[hold.i] = p; sel = hold.i; hold.moved = true; drawPrev();
  });
  view.addEventListener('pointerup', e => {
    if (!hold || e.pointerId !== hold.id) return;
    const h = hold; hold = null;
    if (h.moved) { changed(); return; }
    if (Math.hypot(e.clientX - h.x, e.clientY - h.y) > 12) return;
    if (h.o) { sel = sel === h.i ? -1 : h.i; drawPrev(); buttons(); return; }
    if (!inside(h.c, h.r)) return;
    if (rec.level.length >= MOST) { toast('That\u2019s as many bricks as a board can have.'); return; }
    const p = placeOver(rec, { kind: 'brick', s: shape, d: turn, c: 0, r: 0, col }, h.c, h.r);
    if (!p) { toast('There\u2019s no room for that brick there.'); return; }
    rec.level.push(p); sel = -1; changed();
  });
  view.addEventListener('pointercancel', () => { if (hold && hold.moved) changed(); hold = null; });
  wrap.append(prev, stat, bar);

  /* ---- templates */
  sec('Start from a template');
  const trow = mk('div', 'pxsizes rctemps');
  const use = f => { sel = -1; dropBricks(rec, []); Object.assign(rec, f); tidyRecall(rec); sliders.forEach(s => s()); changed(); };   // its bricks are new: no pictures on them
  const temp = (name, svg, f) => { const b = pbtn('pxsbtn'), ic = mk('span', 'rctic'); ic.innerHTML = svg; b.append(ic, mk('span', null, name)); b.addEventListener('click', () => use(f())); trow.appendChild(b); };   // from the tables
  TEMPLATES.forEach(t => temp(t.name, recallSvg(template(t.id), 'tp' + t.id), () => template(t.id)));
  temp('Random', '<svg viewBox="0 0 60 45"><text x="30" y="34" text-anchor="middle" font-size="34" font-weight="900" fill="#ffd23f">?</text></svg>', () => ({ level: randomStack(rec.cols, rec.rows, Math.max(LEAST, Math.min(MOST, Math.round(rec.cols * rec.rows / 5)))) }));
  temp('Blank', '<svg viewBox="0 0 60 45"><rect x="13" y="6" width="34" height="33" rx="4" fill="none" stroke="#8fb3dd" stroke-width="2.5" stroke-dasharray="5 4"/></svg>', () => ({ level: [] }));
  wrap.append(trow, mk('small', 'pxnote', 'A template replaces what\u2019s on the board. Random stacks bricks on a board of the size you set: tap it again for another.'));

  /* ---- the brick to add */
  sec('Bricks');
  const shapes = mk('div', 'pxsizes rcshapes'), tb = pbtn('pxgo skmix', 'Turn the brick'), cols = mk('div', 'rccols');
  const palette = () => {
    shapes.textContent = ''; cols.textContent = '';
    SHAPES.forEach(s => {
      const on = s.id === shape, b = pbtn('pxsbtn' + (on ? ' sel' : '')), ic = mk('span', 'rcshic'); ic.innerHTML = brickIcon({ s: s.id, d: on ? turn : 0, col }, 'rcp' + s.id);   // from the tables
      b.append(ic, mk('span', null, s.name)); b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', () => { if (shape !== s.id) turn = 0; shape = s.id; palette(); }); shapes.appendChild(b);
    });
    tb.disabled = turnsOf(shape) < 2; cols.appendChild(swatches(col, id => { col = id; palette(); }));
  };
  tb.addEventListener('click', () => { turn = (turn + 1) % turnsOf(shape); palette(); });
  const bnote = mk('small', 'pxnote', 'The brick a tap on the board adds, in the colour picked here.');
  wrap.append(shapes, tb, cols, bnote);

  /* ---- Use Images (Premium): a picture on a brick in place of its colour (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, into: [[bnote]], max: MOST, count: () => rec.level.length, name: k => 'Brick ' + (k + 1), colour: k => colourOf(rec.level[k].col).c,
    title: k => 'Picture for brick ' + (k + 1),
    note: 'Tap a brick to put a picture on it. The numbers are on the board above.',
    lockMsg: 'Picture bricks are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyRecall, changed: () => { shown(); save(); }
  });

  /* ---- size: shrinking drops the bricks that no longer fit; until the slider is let go, growing back brings them back */
  sec('Board size');
  const sliders = [];
  const slider = (title, key, { min, max }) => {
    const lab = mk('div', 'dgslide'), v = mk('b'), r = mk('input', 'pxrange'), rl = mk('div', 'pxrl'); let was = null; lab.append(mk('span', null, title), v);
    r.type = 'range'; r.min = min; r.max = max; r.step = 1; r.setAttribute('aria-label', title); rl.append(mk('span', null, String(min)), mk('span', null, String(max)));
    const show = () => { r.value = rec[key]; v.textContent = String(rec[key]); };
    r.addEventListener('input', () => { was = was || { ...rec, level: rec.level.map(o => ({ ...o })) }; Object.assign(rec, was, { level: was.level.map(o => ({ ...o })), [key]: +r.value }); tidyRecall(rec); show(); shown(); });
    r.addEventListener('change', () => { was = null; changed(); });
    sliders.push(show); show(); wrap.append(lab, r, rl);
  };
  slider('Columns', 'cols', COLS); slider('Rows', 'rows', ROWS);
  wrap.appendChild(mk('small', 'pxnote', 'A bigger board gives players more places to get wrong. A smaller one drops the bricks that no longer fit.'));

  palette(); shown();
  sh.finish(drawPrev);
}
