// The Fruit Drop creator (view 'fruitdrop', #build-fruitdrop / #edit-<id>; a published one, #game-<id>, just plays), on
// the puzzle page (puzzshell.js) and laid out like Arrow Alley's: a preview, the fruit to catch, how many of them fall,
// the kinds of wrong fruit and which, Use Images right under those (games/faces.js: slot 0 is the
// fruit to catch, 1.. the wrong ones), how fast fruit falls, and the character: boy or girl, skin tone and speed. A run always ends (the clock), so publishing needs one finished run.
import { shared } from '../../store/state.js';
import { RAMP_TEXT } from '../ramp.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { BADS, COUNT, FRUITS, PTS, RUNS, SPEEDS, TIME_MS, TONES, WHO, fruitOf } from './logic.js';
import { aimText, characterSvg, fruitIcon, fruitSvg, kindImg, kindOf, overText, playFruit, tidyFruit } from './engine.js';

export const stopFruitDrop = () => stopShell('fdview');

export function startFruitDrop() {
  stopFruitDrop();
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyFruit({ mode: 'fruitdrop', speed: 'normal', run: 'normal', good: 'apple', count: COUNT.def, bads: BADS.def, level: [], player: {}, ...(pub || dr || {}) });
  let over = '';
  const sh = puzzleShell({
    rec, cls: 'fdview', startText: '0 pts', anyRun: true,
    play: (stage, r, cbs) => playFruit(stage, r, {
      onStart: cbs.onStart, onScore: n => cbs.onScore(n + ' pts'), onCatch: (n, all) => { if (n) cbs.onFail(n + ' of ' + all + ' caught'); },
      onOver: (n, got, wrong) => { over = overText(rec, got, wrong); cbs.onWin(n); }
    }),
    winTitle: n => n + ' points!', winText: () => 'Time\u2019s up! ' + over,
    playMsg: () => 'Catch only ' + aimText(rec),
    title: 'Make a Fruit Drop game', sub: 'Fruit falls from the trees and players run left and right with a basket to catch it. Pick the fruit to catch and the ones to avoid. A run lasts ' + TIME_MS / 1000 + ' seconds: the right fruit is worth ' + PTS + ' points. Catching a wrong one, or letting a right one hit the ground, takes ' + PTS + ' off.',
    askText: 'Play your game once before it goes live. Any score will do.', notPub: 'Not published. Play it once to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Apple Avalanche', defName: 'My fruit drop'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg'); prev.appendChild(view);
  const drawPrev = () => { view.innerHTML = fruitSvg(rec, 'cr'); };               // built from the record's ids, looked up in the tables
  wrap.append(prev, mk('small', 'pxnote', 'Preview. Players run toward the mouse or their finger, or use the arrow keys.'));
  const changed = () => { tidyFruit(rec); goods(); bads(); faces.refresh(); drawPrev(); save(); };

  const slider = (title, key, lim, label, ends, show) => {
    const h = sec(title + ' '), v = mk('b', null, String(rec[key])), r = mk('input', 'pxrange'), rl = mk('div', 'pxrl'); h.appendChild(v);
    r.type = 'range'; r.min = lim.min; r.max = lim.max; r.step = 1; r.value = rec[key]; r.setAttribute('aria-label', label);
    rl.append(...ends.map(t => mk('span', null, t)));
    r.addEventListener('input', () => { rec[key] = +r.value; v.textContent = String(rec[key]); if (show) show(); }); r.addEventListener('change', save);
    wrap.append(r, rl);
  };
  const choices = (title, list, key, icon, picked) => {
    sec(title);
    const row = mk('div', 'pxsizes stk4' + (picked ? ' fdwho' : '')), btns = [], paints = [];
    list.forEach((c, i) => {
      const b = pbtn('pxsbtn'), ic = mk('span', 'stkic'); const paint = () => { ic.innerHTML = icon(i); }; paint(); paints.push(paint);   // static markup
      b.append(ic, mk('span', null, c.name)); b.addEventListener('click', () => { rec[key] = c.id; mark(); if (picked) picked(); save(); });
      btns.push([c.id, b]); row.appendChild(b);
    });
    const mark = () => btns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec[key]); b.setAttribute('aria-pressed', String(id === rec[key])); });
    mark(); wrap.appendChild(row); return () => paints.forEach(p => p());
  };

  // the fruit to catch: one button per fruit (its picture when it has one)
  sec('Fruit to catch');
  const gw = mk('div', 'tggoods');
  const goods = () => {
    gw.textContent = '';
    FRUITS.forEach(f => {
      const on = f.id === rec.good, b = pbtn('pxsbtn mtgoal' + (on ? ' sel' : '')), ic = mk('span', 'mtgic');
      ic.innerHTML = fruitIcon(f.id, on ? kindImg(rec, 0) : null);                 // from the table and the gallery
      b.append(ic, mk('span', null, f.name)); b.setAttribute('aria-pressed', String(on));
      b.addEventListener('click', () => { for (let j = 0; j < BADS.max; j++) if (rec['bad' + j] === f.id) rec['bad' + j] = rec.good; rec.good = f.id; changed(); });   // a wrong one: the two swap
      gw.appendChild(b);
    });
  };
  wrap.appendChild(gw);
  slider('How many to catch', 'count', COUNT, 'How many of the right fruit fall', [String(COUNT.min), String(COUNT.max)]);
  wrap.appendChild(mk('small', 'pxnote', 'How many of the right fruit fall in the ' + TIME_MS / 1000 + ' seconds. They can all be caught, with quick feet.'));

  slider('Kinds of wrong fruit', 'bads', BADS, 'Kinds of wrong fruit', [String(BADS.min), String(BADS.max)], () => { bads(); faces.refresh(); drawPrev(); });
  const bw = mk('div', 'tgbads fdbads');
  const bads = () => {
    bw.textContent = '';
    for (let k = 0; k < rec.bads; k++) {
      const row = mk('div', 'tgbad'), lab = mk('span', 'tgblab'), ic = mk('span', 'tgbic'), sws = mk('div', 'tgsws'), cur = fruitOf(rec['bad' + k]);
      ic.innerHTML = fruitIcon(cur.id, kindImg(rec, k + 1)); lab.append(ic, mk('span', null, cur.name));
      FRUITS.forEach(f => {
        const on = f.id === cur.id, b = pbtn('tgsw arsw' + (on ? ' sel' : '')); b.innerHTML = fruitIcon(f.id); b.disabled = f.id === rec.good;
        b.setAttribute('aria-label', 'Wrong fruit ' + (k + 1) + ': ' + f.name); b.title = f.name; b.setAttribute('aria-pressed', String(on));
        b.addEventListener('click', () => { for (let j = 0; j < BADS.max; j++) if (rec['bad' + j] === f.id) rec['bad' + j] = cur.id; rec['bad' + k] = f.id; changed(); });   // one that has it already takes this one's
        sws.appendChild(b);
      });
      row.append(lab, sws); bw.appendChild(row);
    }
  };
  wrap.appendChild(bw);

  /* ---- Use Images (Premium): a picture in place of each fruit (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, into: [[gw, k => !k], [bw, k => k > 0]], max: BADS.max + 1, count: () => rec.bads + 1, name: k => k ? kindOf(rec, k).name : 'Catch this', colour: k => kindOf(rec, k).c,
    title: k => k ? 'Picture instead of the ' + kindOf(rec, k).name.toLowerCase() : 'Picture for the fruit to catch',
    note: 'Tap one to give it a picture. It falls from the trees in place of the fruit, in a ring of the fruit\u2019s colour.',
    lockMsg: 'Picture fruit is a Premium feature. Get Premium to use it in your games.',
    tidy: tidyFruit, changed: () => { goods(); bads(); drawPrev(); save(); }
  });

  const arrows = (n, d) => '<svg viewBox="0 0 48 24">' + Array.from({ length: n + 1 }, (_, j) => d(24 + (j - n / 2) * 10)).join('') + '</svg>';
  choices('Starting drop speed', SPEEDS, 'speed', i => arrows(i, x => `<path d="M${x - 4} 8l4 7 4-7"/>`));
  wrap.appendChild(mk('small', 'pxnote', RAMP_TEXT + ' This sets how fast the fruit falls at the start.'));   // the speed-up over time (ramp.js)
  const redraw = () => { whos(); tones(); drawPrev(); };                          // each row shows the other's pick
  const whos = choices('Character', WHO, 'who', i => characterSvg(WHO[i].id, rec.tone), redraw);
  const tones = choices('Skin tone', TONES, 'tone', i => characterSvg(rec.who, TONES[i].id), redraw);
  choices('Character speed', RUNS, 'run', i => arrows(i, x => `<path d="M${x - 3} 5l7 7-7 7"/>`));

  goods(); bads(); drawPrev();
  sh.finish(drawPrev);
}
