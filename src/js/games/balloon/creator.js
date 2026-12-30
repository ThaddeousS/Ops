// The Balloon Pop creator (view 'balloon', #build-balloon / #edit-<id>; a published one, #game-<id>, just plays). The same
// page as the Target creator (puzzshell.js): a preview, how fast the balloons rise, the balloon to pop (a colour), how
// many colours there are and the wrong ones' colours, and (Premium) a picture per colour (games/faces.js: slot 0 is
// the balloon to pop, 1.. the wrong ones). Publishing needs a run that pops at least PUB_POPS (3) right balloons; the
// check run goes on until it ends, then the name dialog opens (as in Copy Cat). Saved as a draft on every change.
import { shared } from '../../store/state.js';
import { RAMP_TEXT } from '../ramp.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { COLOURS, COLOR_N, SPEEDS, STRIKES, aimText, balloonIconSvg, balloonSvg, kindCol, kindImg, playBalloon, tidyBalloon } from './engine.js';

const PUB_POPS = 3;                                                              // right balloons a publish check must pop
const popsTxt = n => n + (n === 1 ? ' pop' : ' pops');
export const stopBalloon = () => stopShell('blview');

export function startBalloon() {
  stopShell('blview');
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyBalloon({ mode: 'balloon', speed: 'normal', good: 'red', colors: COLOR_N.def, level: [], player: {}, ...(pub || dr || {}) });
  const sh = puzzleShell({
    rec, cls: 'blview', startText: '0 pops',
    play: (stage, r, cbs) => {
      let pops = 0;
      const check = () => cbs.verifying ? (pops >= PUB_POPS ? ' \u00b7 check passed!' : ' \u00b7 pop ' + PUB_POPS + ' to publish') : '';
      return playBalloon(stage, r, {
        onStart: cbs.onStart,
        onScore: n => { pops = n; cbs.onScore(popsTxt(n)); if (cbs.verifying && n === PUB_POPS) cbs.onFail('Check passed! Keep going, it publishes when the run ends'); },
        onStrike: n => cbs.onFail('Strike ' + n + ' of ' + STRIKES + check()),
        onOver: n => cbs.verifying && n < PUB_POPS ? cbs.onLose({ n }) : cbs.onWin(n)
      });
    },
    loseTitle: () => 'Not yet',
    loseText: v => 'You popped ' + v.n + ' right ' + (v.n === 1 ? 'balloon' : 'balloons') + '. Pop at least ' + PUB_POPS + ' right balloons to publish.',
    verifyMsg: 'Publish check: pop ' + PUB_POPS + ' right balloons',
    winTitle: n => popsTxt(n) + '!', winText: n => n >= 40 ? 'Balloon buster!' : 'How many can you pop?',
    playMsg: () => 'Pop only ' + aimText(rec),
    title: 'Make a Balloon Pop game', sub: 'Pick the balloon players must pop, the other colours that give a strike, and how fast they rise. A right balloon that floats away is a strike too; ' + STRIKES + ' strikes end the run.',
    askText: 'To publish, play your game and pop at least ' + PUB_POPS + ' right balloons. Keep going as long as you like: it publishes when the run ends.',
    notPub: 'Not published. Pop ' + PUB_POPS + ' right balloons to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Pop the Reds', defName: 'My balloons'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg'); prev.appendChild(view);
  const drawPrev = () => { view.innerHTML = balloonSvg(rec, 'cr'); };             // built from the record's ids, looked up in the tables
  wrap.append(prev, mk('small', 'pxnote', 'Preview. Balloons rise from the bottom and come faster with every pop, and ' + RAMP_TEXT.replace('It gets', 'the game gets')));
  const changed = () => { tidyBalloon(rec); goods(); bads(); faces.refresh(); drawPrev(); save(); };

  // the starting balloon speed: a row of choice buttons, as in the Target creator
  sec('Starting balloon speed');
  const srow = mk('div', 'pxsizes stk4'), sbtns = [];
  SPEEDS.forEach((c, i) => {
    const b = pbtn('pxsbtn'), ic = mk('span', 'stkic');
    ic.innerHTML = '<svg viewBox="0 0 48 24">' + Array.from({ length: i + 1 }, (_, j) => `<path d="M${24 - (i + 1) * 5 + j * 10} 18l6-6 6 6" transform="translate(-6 0)"/>`).join('') + '</svg>';   // upward chevrons
    b.append(ic, mk('span', null, c.name));
    b.addEventListener('click', () => { rec.speed = c.id; smark(); save(); });
    sbtns.push([c.id, b]); srow.appendChild(b);
  });
  const smark = () => sbtns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec.speed); b.setAttribute('aria-pressed', String(id === rec.speed)); });
  smark(); wrap.appendChild(srow);
  wrap.appendChild(mk('small', 'pxnote', RAMP_TEXT + ' This sets how fast it starts.'));   // the speed-up over time (ramp.js)

  // the balloon to pop: one button per colour (its picture when it has one)
  sec('Balloon to pop');
  const gw = mk('div', 'tggoods');
  const goods = () => {
    gw.textContent = '';
    COLOURS.forEach(c => {
      const on = c.id === rec.good, b = pbtn('pxsbtn mtgoal' + (on ? ' sel' : '')), ic = mk('span', 'mtgic');
      ic.innerHTML = balloonIconSvg(c, on ? kindImg(rec, 0) : null);               // from the COLOURS table and the gallery
      b.append(ic, mk('span', null, c.name)); b.setAttribute('aria-pressed', String(on));
      b.addEventListener('click', () => {
        const was = rec.good; if (c.id === was) return;
        for (let k = 0; k < COLOR_N.max - 1; k++) if (rec['bad' + k] === c.id) rec['bad' + k] = was;   // a wrong colour that's this one takes the old one
        rec.good = c.id; changed();
      });
      gw.appendChild(b);
    });
  };
  wrap.appendChild(gw);

  // how many colours of balloon (a slider like Target's), then a row of colours for each wrong one
  const wh = sec('Balloon colours '), wv = mk('b', null, String(rec.colors)); wh.appendChild(wv);
  const r = mk('input', 'pxrange'); r.type = 'range'; r.min = COLOR_N.min; r.max = COLOR_N.max; r.step = 1; r.value = rec.colors; r.setAttribute('aria-label', 'Number of balloon colours');
  const rl = mk('div', 'pxrl'); rl.append(mk('span', null, COLOR_N.min + ' \u00b7 easy'), mk('span', null, COLOR_N.max + ' \u00b7 hard'));
  r.addEventListener('input', () => { rec.colors = +r.value; wv.textContent = String(rec.colors); tidyBalloon(rec); bads(); faces.refresh(); drawPrev(); });
  r.addEventListener('change', save);
  wrap.append(r, rl, mk('small', 'pxnote', 'The balloon to pop and ' + '\u2026'));
  const note = wrap.lastChild;
  sec('Wrong balloon colours');
  const bw = mk('div', 'tgbads');
  const bads = () => {
    note.textContent = 'The balloon to pop and ' + (rec.colors - 1) + ' wrong ' + (rec.colors === 2 ? 'colour' : 'colours') + '.';
    bw.textContent = '';
    for (let k = 0; k < rec.colors - 1; k++) {
      const row = mk('div', 'tgbad'), lab = mk('span', 'tgblab'), ic = mk('span', 'tgbic'), sws = mk('div', 'tgsws');
      ic.innerHTML = balloonIconSvg(kindCol(rec, k + 1), null); lab.append(ic, mk('span', null, 'Wrong ' + (k + 1)));
      COLOURS.forEach(c => {
        const on = rec['bad' + k] === c.id, b = pbtn('tgsw' + (on ? ' sel' : '')); b.style.background = c.c;
        b.setAttribute('aria-label', 'Wrong ' + (k + 1) + ': ' + c.name); b.setAttribute('aria-pressed', String(on));
        if (c.id === rec.good) { b.disabled = true; b.title = 'This is the balloon to pop'; }
        b.addEventListener('click', () => { rec['bad' + k] = c.id; changed(); });
        sws.appendChild(b);
      });
      row.append(lab, sws); bw.appendChild(row);
    }
  };
  wrap.appendChild(bw);

  /* ---- Use Images (Premium): a picture per balloon colour (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, into: [[gw, k => !k], [bw, k => k > 0]], max: COLOR_N.max, count: () => rec.colors, name: k => k === 0 ? 'Pop this' : 'Wrong ' + k, colour: k => kindCol(rec, k).c,
    title: k => k === 0 ? 'Picture for the balloon to pop' : 'Picture for wrong balloon ' + k,
    note: 'Tap a balloon to give it a picture. It shows inside the balloon, rimmed in that balloon\u2019s colour.',
    lockMsg: 'Picture balloons are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyBalloon, changed: () => { goods(); drawPrev(); save(); }
  });

  goods(); bads(); drawPrev();
  sh.finish(drawPrev);
}
