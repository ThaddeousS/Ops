// The Cup Count creator (view 'cupcount', #build-cupcount / #edit-<id>; a published one, #game-<id>, just plays), on the
// puzzle page (puzzshell.js): a preview, how many cups, how many objects each starts with, how many jumps and how fast,
// the object, its texture and Use Images (games/faces.js, one slot). Publishing needs a check run with at least one cup
// guessed right, like the Shell Game's.
import { shared } from '../../store/state.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { objectIcon } from '../shell/engine.js';
import { OBJECTS, TEXTURES, texOf } from '../shell/logic.js';
import { BONUS, BONUS_MS, CUPS, EACH, JUMPS, RIGHT, SPEEDS, WRONG } from './logic.js';
import { cupsSvg, objImg, overText, playCups, things, tidyCups } from './engine.js';

export const stopCupCount = () => stopShell('cuview');

export function startCupCount() {
  stopCupCount();
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyCups({ mode: 'cupcount', cups: CUPS.def, each: EACH.def, jumps: JUMPS.def, speed: 'normal', good: 'ball', tex: 'brick', level: [], player: {}, ...(pub || dr || {}) });
  let got = 0;
  const sh = puzzleShell({
    rec, cls: 'cuview', startText: '0 pts',
    play: (stage, r, cbs) => playCups(stage, r, {
      onStart: cbs.onStart, onScore: n => cbs.onScore(n + ' pts'),
      onGuess: (right, ok) => { if (cbs.verifying && ok && right === 1) cbs.onFail('Check passed!'); },
      onOver: (n, right) => { got = right; if (cbs.verifying && !right) cbs.onLose({}); else cbs.onWin(n); }
    }),
    loseTitle: () => 'Not yet', loseText: () => 'No cup was right this time. Get at least one cup right to publish.',
    verifyMsg: 'Publish check: get one cup right',
    winTitle: n => n + ' points!', winText: () => overText(rec, got),
    playMsg: () => things(rec, rec.each) + ' in each cup',
    title: 'Make a Cup Count game', sub: 'Every cup starts with the same number of objects. They jump from cup to cup, one at a time, and players have to keep count. Then they set how many are in each cup: a right one is worth ' + RIGHT + ' points, plus a bonus of up to ' + BONUS + ' that drops by 1 every ' + BONUS_MS / 1000 + ' seconds until they check. One too high or too low takes ' + WRONG + ' off.',
    askText: 'To publish, play your game and get at least one cup right.',
    notPub: 'Not published. Get one cup right to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Hop Count', defName: 'My cup count'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg'); prev.appendChild(view);
  const drawPrev = () => { view.innerHTML = cupsSvg(rec, 'cr'); };                // built from the record's ids, looked up in the tables
  wrap.append(prev, mk('small', 'pxnote', 'Preview. The jumps are random, and different every time.'));
  const changed = () => { tidyCups(rec); goods(); texs(); faces.refresh(); drawPrev(); save(); };

  const slider = (title, key, { min, max }, label) => {
    const h = sec(title + ' '), v = mk('b', null, String(rec[key])), r = mk('input', 'pxrange'), rl = mk('div', 'pxrl'); h.appendChild(v);
    r.type = 'range'; r.min = min; r.max = max; r.step = 1; r.value = rec[key]; r.setAttribute('aria-label', label); rl.append(mk('span', null, String(min)), mk('span', null, String(max)));
    r.addEventListener('input', () => { rec[key] = +r.value; v.textContent = String(rec[key]); drawPrev(); }); r.addEventListener('change', save); wrap.append(r, rl);
  };
  const grid = (list, draw) => { const w = mk('div', 'tggoods'); wrap.appendChild(w); return () => { w.textContent = ''; list.forEach(c => { const b = pbtn('pxsbtn mtgoal'), ic = mk('span', 'mtgic'), on = draw(c, b, ic); b.classList.toggle('sel', on); b.setAttribute('aria-pressed', String(on)); b.append(ic, mk('span', null, c.name)); w.appendChild(b); }); }; };

  slider('Cups', 'cups', CUPS, 'Number of cups');
  slider('Objects in each cup', 'each', EACH, 'Number of objects in each cup at the start');
  slider('Jumps', 'jumps', JUMPS, 'Number of jumps');
  wrap.appendChild(mk('small', 'pxnote', 'Each jump takes a random object from its cup to another one.'));
  sec('Jump speed');
  const row = mk('div', 'pxsizes stk4'), btns = [];
  SPEEDS.forEach((c, i) => {
    const b = pbtn('pxsbtn'), ic = mk('span', 'stkic'); ic.innerHTML = '<svg viewBox="0 0 48 24">' + Array.from({ length: i + 1 }, (_, j) => `<path d="M${21 + (j - i / 2) * 10} 5l7 7-7 7"/>`).join('') + '</svg>';
    b.append(ic, mk('span', null, c.name)); b.addEventListener('click', () => { rec.speed = c.id; mark(); save(); }); btns.push([c.id, b]); row.appendChild(b);
  });
  const mark = () => btns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec.speed); b.setAttribute('aria-pressed', String(id === rec.speed)); });
  mark(); wrap.append(row);
  sec('Object');
  const goods = grid(OBJECTS, (o, b, ic) => { const on = o.id === rec.good; ic.innerHTML = objectIcon(o.id, rec.tex, on ? objImg(rec) : null); b.addEventListener('click', () => { rec.good = o.id; changed(); }); return on; });   // from the tables and the gallery
  sec('Its texture');
  const texs = grid(TEXTURES, (x, b, ic) => { ic.innerHTML = objectIcon(rec.good, x.id); b.addEventListener('click', () => { rec.tex = x.id; changed(); }); return x.id === rec.tex; });

  /* ---- Use Images (Premium): a picture on the objects (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, max: 1, count: () => 1, name: () => 'Object', colour: () => texOf(rec.tex).c, title: () => 'Picture on the objects',
    note: 'Tap it to pick a picture. It fills the object\u2019s shape in place of its texture.',
    lockMsg: 'Picture objects are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyCups, changed: () => { goods(); drawPrev(); save(); }
  });

  goods(); texs(); drawPrev();
  sh.finish(drawPrev);
}
