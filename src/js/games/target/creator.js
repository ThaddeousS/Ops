// The Target creator (view 'target', #build-target / #edit-<id>; a published one, #game-<id>, just plays). The same
// page as the Stack creator (puzzshell.js): a preview, the speed and size of the targets, the target to tap (a
// colour), how many wrong kinds there are and their colours, and (Premium) a picture per kind (games/faces.js:
// slot 0 is the target to tap, 1.. the wrong ones). Test play; Publish after one run, however it ends (anyRun). Saved as a
// draft on every change.
import { shared } from '../../store/state.js';
import { RAMP_TEXT } from '../ramp.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { COLOURS, SIZES, SPEEDS, STRIKES, WRONG, aimText, kindCol, kindImg, playTarget, targetIconSvg, targetSvg, tidyTarget } from './engine.js';

const hitsTxt = n => n + (n === 1 ? ' hit' : ' hits');
export const stopTarget = () => stopShell('tgview');

export function startTarget() {
  stopShell('tgview');
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyTarget({ mode: 'target', speed: 'normal', size: 'medium', good: 'red', bad: WRONG.def, level: [], player: {}, ...(pub || dr || {}) });
  const sh = puzzleShell({
    rec, cls: 'tgview', startText: '0 hits',
    play: (stage, r, cbs) => playTarget(stage, r, { onStart: cbs.onStart, onScore: n => cbs.onScore(hitsTxt(n)), onStrike: n => cbs.onFail('Strike ' + n + ' of ' + STRIKES), onOver: n => cbs.onWin(n) }),
    winTitle: n => hitsTxt(n) + '!', winText: n => n >= 40 ? 'Sharpshooter!' : 'How many can you hit?',
    playMsg: () => 'Tap only ' + aimText(rec),
    title: 'Make a Target game', sub: 'Pick the target players must tap, the wrong targets that give a strike, and how fast and big they are. A right target that gets away is a strike too; ' + STRIKES + ' strikes end the run.',
    anyRun: true, askText: 'Play your game once before you publish it. There\u2019s no winning: however the run ends, you can publish it after.',
    notPub: 'Not published. Play your game once to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Red Alert', defName: 'My targets'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg'); prev.appendChild(view);
  const drawPrev = () => { view.innerHTML = targetSvg(rec, 'cr'); };              // built from the record's ids, looked up in the tables
  wrap.append(prev, mk('small', 'pxnote', 'Preview. Targets pop up in random places and come faster with every hit, and ' + RAMP_TEXT.replace('It gets', 'the game gets')));
  const changed = () => { tidyTarget(rec); goods(); bads(); faces.refresh(); drawPrev(); save(); };

  // a row of choice buttons, as in the Stack creator
  const choices = (title, cls, list, key, icon) => {
    sec(title);
    const row = mk('div', 'pxsizes ' + cls), btns = [];
    list.forEach(c => {
      const b = pbtn('pxsbtn'), ic = mk('span', 'stkic'); ic.innerHTML = icon(c);   // static markup from the tables
      b.append(ic, mk('span', null, c.name));
      b.addEventListener('click', () => { rec[key] = c.id; mark(); drawPrev(); save(); });
      btns.push([c.id, b]); row.appendChild(b);
    });
    const mark = () => btns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec[key]); b.setAttribute('aria-pressed', String(id === rec[key])); });
    mark(); wrap.appendChild(row);
  };
  const chev = n => '<svg viewBox="0 0 48 24">' + Array.from({ length: n }, (_, i) => `<path d="M${24 - n * 5 + i * 10} 6l6 6-6 6"/>`).join('') + '</svg>';
  choices('Starting target speed', 'stk4', SPEEDS, 'speed', c => chev(SPEEDS.indexOf(c) + 1));
  wrap.appendChild(mk('small', 'pxnote', RAMP_TEXT + ' This sets how fast it starts.'));   // the speed-up over time (ramp.js)
  choices('Target size', '', SIZES, 'size', c => `<svg viewBox="0 0 48 24"><circle cx="24" cy="12" r="${(c.f * 90).toFixed(1)}" fill="#ffd23f" stroke="none"/></svg>`);

  // the target to tap: one button per colour (its picture when it has one)
  sec('Target to tap');
  const gw = mk('div', 'tggoods');
  const goods = () => {
    gw.textContent = '';
    COLOURS.forEach(c => {
      const on = c.id === rec.good, b = pbtn('pxsbtn mtgoal' + (on ? ' sel' : '')), ic = mk('span', 'mtgic');
      ic.innerHTML = targetIconSvg(c, on ? kindImg(rec, 0) : null);                // from the COLOURS table and the gallery
      b.append(ic, mk('span', null, c.name)); b.setAttribute('aria-pressed', String(on));
      b.addEventListener('click', () => {
        const was = rec.good; if (c.id === was) return;
        for (let k = 0; k < WRONG.max; k++) if (rec['bad' + k] === c.id) rec['bad' + k] = was;   // a wrong kind with this colour takes the old one
        rec.good = c.id; changed();
      });
      gw.appendChild(b);
    });
  };
  wrap.appendChild(gw);

  // how many wrong kinds (a slider like Match's), then a row of colours for each
  const wh = sec('Wrong targets '), wv = mk('b', null, String(rec.bad)); wh.appendChild(wv);
  const r = mk('input', 'pxrange'); r.type = 'range'; r.min = WRONG.min; r.max = WRONG.max; r.step = 1; r.value = rec.bad; r.setAttribute('aria-label', 'Number of wrong targets');
  const rl = mk('div', 'pxrl'); rl.append(mk('span', null, WRONG.min + ' \u00b7 easy'), mk('span', null, WRONG.max + ' \u00b7 hard'));
  r.addEventListener('input', () => { rec.bad = +r.value; wv.textContent = String(rec.bad); tidyTarget(rec); bads(); faces.refresh(); drawPrev(); });
  r.addEventListener('change', save);
  wrap.append(r, rl);
  sec('Wrong target colours');
  const bw = mk('div', 'tgbads');
  const bads = () => {
    bw.textContent = '';
    for (let k = 0; k < rec.bad; k++) {
      const row = mk('div', 'tgbad'), lab = mk('span', 'tgblab'), ic = mk('span', 'tgbic'), sws = mk('div', 'tgsws');
      ic.innerHTML = targetIconSvg(kindCol(rec, k + 1), null); lab.append(ic, mk('span', null, 'Wrong ' + (k + 1)));
      COLOURS.forEach(c => {
        const on = rec['bad' + k] === c.id, b = pbtn('tgsw' + (on ? ' sel' : '')); b.style.background = c.c;
        b.setAttribute('aria-label', 'Wrong ' + (k + 1) + ': ' + c.name); b.setAttribute('aria-pressed', String(on));
        if (c.id === rec.good) { b.disabled = true; b.title = 'This is the target to tap'; }
        b.addEventListener('click', () => { rec['bad' + k] = c.id; changed(); });
        sws.appendChild(b);
      });
      row.append(lab, sws); bw.appendChild(row);
    }
  };
  wrap.appendChild(bw);

  /* ---- Use Images (Premium): a picture per kind (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, into: [[gw, k => !k], [bw, k => k > 0]], max: WRONG.max + 1, count: () => rec.bad + 1, name: k => k === 0 ? 'Target' : 'Wrong ' + k, colour: k => kindCol(rec, k).c,
    title: k => k === 0 ? 'Picture for the target to tap' : 'Picture for wrong target ' + k,
    note: 'Tap a target to give it a picture. It shows in a circle ringed in that target\u2019s colour.',
    lockMsg: 'Picture targets are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyTarget, changed: () => { goods(); drawPrev(); save(); }
  });

  goods(); bads(); drawPrev();
  sh.finish(drawPrev);
}
