// The Stack creator (view 'stack', #build-stack / #edit-<id>; a published one, #game-<id>, just plays). The same
// page as the Pictured and Match creators (puzzshell.js): a preview, then the speed of the sliding blocks, the
// starting width, the block colours and how many of them the blocks rotate through, and (Premium) a picture per
// colour (games/faces.js, as in Match). Test play; Publish after one run, however it ends (anyRun). Saved as a draft
// on every change.
import { shared } from '../../store/state.js';
import { RAMP_TEXT } from '../ramp.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { COUNT, PALETTES, SPEEDS, WIDTHS, blockColour, paletteOf, playStack, stackSvg, tidyStack } from './engine.js';

const floors = n => n + (n === 1 ? ' floor' : ' floors');
export const stopStack = () => stopShell('stkview');

export function startStack() {
  stopShell('stkview');
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyStack({ mode: 'stack', speed: 'normal', width: 'medium', colors: 'rainbow', count: COUNT.def, level: [], player: {}, ...(pub || dr || {}) });
  const sh = puzzleShell({
    rec, cls: 'stkview', startText: '0 floors',
    play: (stage, r, cbs) => playStack(stage, r, { keys: true, onStart: cbs.onStart, onScore: n => cbs.onScore(floors(n)), onOver: n => cbs.onWin(n) }),
    winTitle: n => floors(n) + '!', winText: n => n > 12 ? 'Skyscraper!' : 'How high can you go?',
    playMsg: () => matchMedia('(hover:none)').matches ? 'Tap to drop the block' : 'Click or press Space to drop the block',
    title: 'Make a Stack game', sub: 'Pick how fast the blocks slide, how wide the tower starts and the colours of the blocks. Players tap to drop each block on the one below; the overhang is sliced off, and a miss ends the run.',
    anyRun: true, askText: 'Play your game once before you publish it. There\u2019s no winning: however the run ends, you can publish it after.',
    notPub: 'Not published. Play your game once to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Sky Tower', defName: 'My stack'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg'); prev.appendChild(view);
  const drawPrev = () => { view.innerHTML = stackSvg(rec, 'cr'); };               // built from the record's ids, looked up in the tables
  wrap.append(prev, mk('small', 'pxnote', 'Preview of the tower. The block speeds up a little with every floor, and ' + RAMP_TEXT.replace('It gets', 'the game gets')));

  // a row of choice buttons: list of {id, name}, the record's key, and an icon per choice
  const choices = (title, cls, list, key, icon) => {
    sec(title);
    const row = mk('div', 'pxsizes ' + cls), btns = [];
    list.forEach(c => {
      const b = pbtn('pxsbtn'), ic = mk('span', 'stkic'); ic.innerHTML = icon(c);   // static markup from the tables
      b.append(ic, mk('span', null, c.name));
      b.addEventListener('click', () => { rec[key] = c.id; mark(); drawPrev(); if (key === 'colors') faces.refresh(); save(); });
      btns.push([c.id, b]); row.appendChild(b);
    });
    const mark = () => btns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec[key]); b.setAttribute('aria-pressed', String(id === rec[key])); });
    mark(); wrap.appendChild(row);
  };
  const chev = n => '<svg viewBox="0 0 48 24">' + Array.from({ length: n }, (_, i) => `<path d="M${24 - n * 5 + i * 10} 6l6 6-6 6"/>`).join('') + '</svg>';
  choices('Starting block speed', 'stk4', SPEEDS, 'speed', c => chev(SPEEDS.indexOf(c) + 1));
  wrap.appendChild(mk('small', 'pxnote', RAMP_TEXT + ' This sets how fast it starts.'));   // the speed-up over time (ramp.js)
  choices('Starting size', '', WIDTHS, 'width', c => `<svg viewBox="0 0 48 24"><rect x="${24 - c.f * 30}" y="8" width="${c.f * 60}" height="9" rx="2"/></svg>`);
  choices('Block colours', 'stkpal', PALETTES, 'colors', c => '<svg viewBox="0 0 48 24">' + c.c.map((col, i) => `<rect x="${1 + i * 6.7}" y="${18 - i * 2.4}" width="5.6" height="${6 + i * 2.4}" rx="1.2" fill="${col}"/>`).join('') + '</svg>');
  const palRow = wrap.lastChild;

  // how many colours the blocks rotate through (a slider like Match's), then a swatch of each in order
  const ch = sec('Colours in rotation '), cv = mk('b', null, String(rec.count)); ch.appendChild(cv);
  const r = mk('input', 'pxrange'); r.type = 'range'; r.min = COUNT.min; r.max = COUNT.max; r.step = 1; r.value = rec.count; r.setAttribute('aria-label', 'Colours in rotation');
  const rl = mk('div', 'pxrl'); rl.append(mk('span', null, COUNT.min + ' \u00b7 fewer'), mk('span', null, COUNT.max + ' \u00b7 more'));
  const sw = mk('div', 'stkrot');
  const swatches = () => { sw.textContent = ''; for (let k = 0; k < rec.count; k++) { const d = mk('i'); d.style.background = blockColour(paletteOf(rec.colors), k, rec.count); sw.appendChild(d); } };
  r.addEventListener('input', () => { rec.count = +r.value; tidyStack(rec); cv.textContent = String(rec.count); swatches(); faces.refresh(); drawPrev(); });
  r.addEventListener('change', save);
  wrap.append(r, rl, sw);

  /* ---- Use Images (Premium): a picture per colour (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, into: [[palRow]], max: COUNT.max, count: () => rec.count, name: k => 'Block ' + (k + 1), colour: k => blockColour(paletteOf(rec.colors), k, rec.count),
    title: k => 'Picture for block ' + (k + 1),
    note: 'Tap a block to give it a picture. The blocks take turns in this order as the tower grows; a block with a picture shows a strip of it.',
    lockMsg: 'Picture blocks are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyStack, changed: () => { drawPrev(); save(); }
  });
  swatches();

  drawPrev();
  sh.finish(drawPrev);
}
