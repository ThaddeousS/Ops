// The Drop Catch creator (view 'dropcatch', #build-dropcatch / #edit-<id>; a published one, #game-<id>, just plays).
// The same page as the Stack and Target creators (puzzshell.js): a preview, the catcher's width, how fast the blocks
// fall, the blocks' size and material, and (Premium) pictures the blocks take turns through (games/faces.js). Test
// play; Publish after one run, however it ends (anyRun). Saved as a draft on every change.
import { shared } from '../../store/state.js';
import { RAMP_TEXT } from '../ramp.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { BLOCKS, CATCHERS, MATS, PICS, SPEEDS, dropCatchSvg, matIconSvg, matOf, playDropCatch, tidyDropCatch } from './engine.js';

const blocksTxt = n => n + (n === 1 ? ' block' : ' blocks');
export const stopDropCatch = () => stopShell('dcview');

export function startDropCatch() {
  stopShell('dcview');
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyDropCatch({ mode: 'dropcatch', catcher: 'medium', speed: 'normal', size: 'medium', mat: 'wood', level: [], player: {}, ...(pub || dr || {}) });
  const sh = puzzleShell({
    rec, cls: 'dcview', startText: '0 blocks',
    play: (stage, r, cbs) => playDropCatch(stage, r, { onStart: cbs.onStart, onScore: n => cbs.onScore(blocksTxt(n)), onOver: n => cbs.onWin(n) }),
    winTitle: n => blocksTxt(n) + '!', winText: n => n >= 15 ? 'Tower master!' : 'How high can you pile them?',
    playMsg: () => 'Drag to move the catcher',
    title: 'Make a Drop Catch game', sub: 'Blocks fall from the top; players move a box along the bottom to catch them and pile them up. Blocks stick where they land, but the pile leans as the box moves, and topples if it leans too far. If the pile reaches the top of the screen, the view moves up and the building goes on from its last block. Once a block falls out of the bottom the run ends, and the blocks still on the pile are the score.',
    anyRun: true, askText: 'Play your game once before you publish it. There\u2019s no winning: however the run ends, you can publish it after.',
    notPub: 'Not published. Play your game once to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Brick Juggler', defName: 'My drop catch'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg'); prev.appendChild(view);
  const drawPrev = () => { view.innerHTML = dropCatchSvg(rec, 'cr'); };            // built from the record's ids, looked up in the tables
  wrap.append(prev, mk('small', 'pxnote', 'Preview. Blocks fall one at a time at random places, and ' + RAMP_TEXT.replace('It gets', 'the game gets')));

  // a row of choice buttons, as in the Stack creator
  const choices = (title, cls, list, key, icon) => {
    sec(title);
    const row = mk('div', 'pxsizes ' + cls), btns = [];
    list.forEach(c => {
      const b = pbtn('pxsbtn'), ic = mk('span', 'stkic'); ic.innerHTML = icon(c);   // static markup from the tables
      b.append(ic, mk('span', null, c.name));
      b.addEventListener('click', () => { rec[key] = c.id; mark(); drawPrev(); if (key === 'mat') faces.refresh(); save(); });
      btns.push([c.id, b]); row.appendChild(b);
    });
    const mark = () => btns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec[key]); b.setAttribute('aria-pressed', String(id === rec[key])); });
    mark(); wrap.appendChild(row);
  };
  const chev = n => '<svg viewBox="0 0 48 24"><g transform="rotate(90 24 12)">' + Array.from({ length: n }, (_, i) => `<path d="M${24 - n * 4 + i * 8} 6l5 6-5 6"/>`).join('') + '</g></svg>';
  choices('Catcher size', '', CATCHERS, 'catcher', c => { const w = c.f * 70, x = 24 - w / 2; return `<svg viewBox="0 0 48 24"><path d="M${x} 6V20H${x + w}V6" fill="none"/></svg>`; });
  choices('Starting fall speed', 'stk4', SPEEDS, 'speed', c => chev(SPEEDS.indexOf(c) + 1));
  wrap.appendChild(mk('small', 'pxnote', RAMP_TEXT + ' This sets how fast blocks start falling, and how soon the next one comes.'));   // the speed-up over time (ramp.js)
  choices('Block size', '', BLOCKS, 'size', c => { const q = c.f * 100; return `<svg viewBox="0 0 48 24"><rect x="${24 - q / 2}" y="${22 - q}" width="${q}" height="${q}" rx="2"/></svg>`; });
  choices('Block material', 'dcmat', MATS, 'mat', matIconSvg);
  wrap.appendChild(mk('small', 'pxnote', 'Heavier blocks press the pile down harder; ice slides and marble is smooth, so they topple more easily.'));

  /* ---- Use Images (Premium): pictures the blocks take turns through (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, max: PICS, count: () => PICS, name: k => 'Block ' + (k + 1), colour: () => matOf(rec.mat).c,
    title: k => 'Picture ' + (k + 1) + ' for the blocks',
    note: 'Pick up to ' + PICS + ' pictures. The falling blocks take turns through them, each in a rim of the block material\u2019s colour.',
    lockMsg: 'Picture blocks are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyDropCatch, changed: () => { drawPrev(); save(); }
  });

  drawPrev();
  sh.finish(drawPrev);
}
