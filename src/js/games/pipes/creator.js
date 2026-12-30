// The Leaky Pipes creator (view 'pipes', #build-pipes / #edit-<id>; a published one, #game-<id>, just plays), on the
// puzzle page (puzzshell.js). The preview is the board editor: tap a square to block it or free it again; pick Entrance
// or Exit and tap a spot round the edge to move that end. It shows one way through; players get the pieces shuffled, and
// new ones every time. After each change the line under the board says whether there is a way (rec.par: the squares on
// the shortest one). Then what the pipes and the blocked squares are made of, and (Premium) pictures on the blocked squares
// (games/faces.js, slots Block 1..4, which they take turns through).
import { svgMap } from '../../upright.js';
import { shared } from '../../store/state.js';
import { mk } from '../../feed.js';
import { toast } from '../../home/helpers.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { blockIcon, pipeIcon, pipesSvg, playPipes, tidyPipes } from './engine.js';
import { BLOCKS, GRID, PICS, PIPES, STEP_MS, WAIT, blockOf, endCell, findRoute, inCell, outCell, randomBlocks, scramble, sideLen } from './logic.js';

export const stopPipes = () => stopShell('piview');
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

export function startPipes() {
  stopPipes();
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyPipes({ mode: 'pipes', cols: GRID.def, rows: GRID.def, wait: WAIT.def, ens: 'left', eni: 1, exs: 'right', exi: 4, level: [[2, 1], [3, 4], [4, 2]].map(([c, r]) => ({ kind: 'block', c, r })), player: {}, ...(pub || dr || {}) });
  const sh = puzzleShell({
    rec, cls: 'piview',
    play: (stage, r, cbs) => playPipes(stage, r, { onStart: cbs.onStart, onTick: cbs.onTick, onFail: cbs.onFail, onWin: cbs.onWin, onLose: cbs.onLose, onWater: () => cbs.onFail('The water is running!') }),
    winTitle: 'Not a drop spilled!', winText: ms => 'You fixed the pipe in ' + (ms / 1000).toFixed(2) + 's.',
    loseTitle: () => 'It sprang a leak', loseText: () => 'The water got to an open end before the pipe was finished. Try again: the pieces are shuffled anew.',
    playMsg: () => 'Join the entrance to the exit',
    title: 'Make a Leaky Pipes puzzle', sub: 'Players drag the scattered pieces into place to make one pipe from the entrance to the exit, before the water runs out of an open end.',
    askText: 'You have to finish the pipe before your puzzle can be published. Join the entrance to the exit before the water leaks out.', namePh: 'e.g. Plumb Crazy', defName: 'My pipes'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg pigrid'); prev.appendChild(view);
  let end = 'en';                                                                 // the end a tap on the edge moves: 'en' or 'ex'
  const drawPrev = () => { view.innerHTML = pipesSvg(rec, 'cr', true, end); };      // built from clamped numbers and the tables

  const stat = mk('div', 'pjstat'), ends = mk('div', 'pxsizes piends'), ebs = []; stat.setAttribute('role', 'status');
  const judge = () => {
    const way = findRoute(rec), ok = way && scramble(rec, Math.random); rec.par = way ? way.length : 0;
    stat.className = 'pjstat ' + (ok ? 'ok' : 'bad');
    stat.textContent = !way ? 'No way through: free some squares between the entrance and the exit.' : !ok ? 'Too few free squares to scatter the pieces. Free some more.' : 'There\u2019s a way through. The shortest pipe takes ' + way.length + ' pieces.';
  };
  const count = mk('b');
  const shown = () => { drawPrev(); judge(); count.textContent = String(rec.level.length); ebs.forEach(([id, b]) => { b.classList.toggle('sel', id === end); b.setAttribute('aria-pressed', String(id === end)); }); };
  const changed = () => { shown(); save(); };
  [['en', 'Move the entrance', '#0369a1', '#38bdf8'], ['ex', 'Move the exit', '#15803d', '#4ade80']].forEach(([id, name, a, b2]) => {
    const b = pbtn('pxsbtn'), ic = mk('span', 'piic'); ic.innerHTML = `<svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="12" fill="${a}" stroke="${b2}" stroke-width="2.4"/><path d="M11 8l6 6-6 6" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;   // static trusted markup
    b.append(ic, mk('span', null, name)); b.addEventListener('click', () => { end = id; shown(); }); ebs.push([id, b]); ends.appendChild(b);
  });

  /* ---- the board: taps, in squares */
  const spot = e => { const m = svgMap(view.firstElementChild); return m ? [Math.floor((e.clientX - m.e) / m.a / 40), Math.floor((e.clientY - m.f) / m.d / 40)] : [-9, -9]; };
  view.addEventListener('click', e => {
    const [c, r] = spot(e);
    if (c >= 0 && r >= 0 && c < rec.cols && r < rec.rows) {
      const i = rec.level.findIndex(o => o.c === c && o.r === r);
      if (i >= 0) rec.level.splice(i, 1);
      else if (same([c, r], inCell(rec)) || same([c, r], outCell(rec))) { toast('The pipe has to go through that square.'); return; }
      else rec.level.push({ kind: 'block', c, r });
      changed(); return;
    }
    const s = c === rec.cols ? 'right' : c === -1 ? 'left' : r === rec.rows ? 'bottom' : r === -1 ? 'top' : null, i = s === 'left' || s === 'right' ? r : c;
    if (!s || i < 0 || i >= sideLen(rec, s)) return;
    if (s === rec.ens && i === rec.eni) { end = 'en'; shown(); return; }          // a tap on an end picks it
    if (s === rec.exs && i === rec.exi) { end = 'ex'; shown(); return; }
    const cell = endCell(rec, s, i);
    if (same(cell, end === 'en' ? outCell(rec) : inCell(rec))) { toast('The entrance and the exit can\u2019t share a square.'); return; }
    if (rec.level.some(o => same([o.c, o.r], cell))) { toast('That spot is blocked. Free the square first.'); return; }
    rec[end + 's'] = s; rec[end + 'i'] = i; changed();
  });
  wrap.append(prev, stat, mk('small', 'pxnote', 'Tap a spot round the edge to move the picked end. Tap a square to block it, and again to free it.'));
  sec('Entrance and exit'); wrap.appendChild(ends);

  const bh = sec('Blocked squares '); bh.appendChild(count);
  const brow = mk('div', 'pxsizes pi2'), clear = pbtn('pxsbtn', 'None'), rand = pbtn('pxsbtn', 'Random');
  clear.addEventListener('click', () => { rec.level = []; changed(); });
  rand.addEventListener('click', () => { rec.level = randomBlocks(rec, Math.round(rec.cols * rec.rows * (.1 + Math.random() * .12)), Math.random); changed(); });
  brow.append(clear, rand); wrap.append(brow, mk('small', 'pxnote', 'Nothing can be put on a blocked square, and the pipe has to go round it. Random always leaves a way through.'));

  /* ---- textures, and Use Images (Premium) for the blocked squares */
  const textures = (title, list, key, icon, after) => {
    sec(title);
    const row = mk('div', 'pxsizes wipics'), btns = [];
    const mark = () => btns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec[key]); b.setAttribute('aria-pressed', String(id === rec[key])); });
    list.forEach(t => {
      const b = pbtn('pxsbtn'), ic = mk('span', 'stkic'); ic.innerHTML = icon(t.id);   // static markup from the tables
      b.append(ic, mk('span', null, t.name)); b.addEventListener('click', () => { rec[key] = t.id; mark(); drawPrev(); after(); save(); }); btns.push([t.id, b]); row.appendChild(b);
    });
    mark(); wrap.appendChild(row);
  };
  textures('Pipe texture', PIPES, 'pipe', pipeIcon, () => {});
  wrap.appendChild(mk('small', 'pxnote', 'The middle always stays open, so players can see the water. Pipes joined to the entrance get a gold edge.'));
  textures('Blocked square texture', BLOCKS, 'tex', blockIcon, () => faces.refresh());
  const faces = imageFaces({
    rec, wrap, max: PICS, count: () => PICS, name: k => 'Block ' + (k + 1), colour: () => blockOf(rec.tex).c,
    title: k => 'Picture for block ' + (k + 1),
    note: 'Tap one to give it a picture. Blocked squares take turns through the pictures you pick, in a frame of the texture\u2019s colour.',
    lockMsg: 'Picture blocks are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyPipes, changed: () => { drawPrev(); save(); }
  });

  /* ---- sliders. Shrinking the board drops what no longer fits; until the slider is let go, growing back brings it back */
  const slider = (title, key, { min, max, step = 1 }, lo, hi, text) => {
    const h = sec(title + ' '), v = mk('b', null, text(rec[key])); h.appendChild(v); let was = null;
    const r = mk('input', 'pxrange'); r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = rec[key]; r.setAttribute('aria-label', title);
    const rl = mk('div', 'pxrl'); rl.append(mk('span', null, lo), mk('span', null, hi));
    r.addEventListener('input', () => {
      if (!was) was = { ens: rec.ens, eni: rec.eni, exs: rec.exs, exi: rec.exi, level: rec.level };
      Object.assign(rec, was, { [key]: +r.value }); tidyPipes(rec); v.textContent = text(rec[key]); shown();
    });
    r.addEventListener('change', () => { was = null; changed(); });
    wrap.append(r, rl);
  };
  slider('Time before the water', 'wait', WAIT, WAIT.min + ' s \u00b7 hard', WAIT.max + ' s \u00b7 easy', n => n + ' s');
  wrap.append(mk('small', 'pxnote', 'After that the water takes ' + STEP_MS / 1000 + ' seconds through each piece.'));
  slider('Columns', 'cols', GRID, GRID.min + ' \u00b7 narrow', GRID.max + ' \u00b7 wide', String);
  slider('Rows', 'rows', GRID, GRID.min + ' \u00b7 short', GRID.max + ' \u00b7 tall', String);

  shown();
  sh.finish(drawPrev);
}
