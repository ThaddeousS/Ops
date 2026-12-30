// The Shell Game creator (view 'shell', #build-shell / #edit-<id>; a published one, #game-<id>, just plays), on the puzzle
// page (puzzshell.js): a preview, how many cups, the object to follow and its texture, how many wrong objects (0 to one
// less than the cups) and which, Use Images (games/faces.js: slot 0 the object to follow, 1.. the wrong ones), the
// starting speed and the rounds (each shuffles faster than the last). Publishing needs a check run with at least one right guess, like Arrow Alley's.
import { shared } from '../../store/state.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { BONUS, CUPS, FASTER, OBJECTS, RIGHT, ROUNDS, SPEEDS, TEXTURES, WRONG, WRONGS } from './logic.js';
import { aimText, kindImg, kindOf, kindTex, objectIcon, overText, playShell, shellSvg, tidyShell } from './engine.js';

export const stopShellGame = () => stopShell('shview');

export function startShellGame() {
  stopShellGame();
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyShell({ mode: 'shell', cups: CUPS.def, wrong: 0, rounds: ROUNDS.def, speed: 'normal', good: 'ball', tex: 'gold', level: [], player: {}, ...(pub || dr || {}) });
  let got = 0;
  const sh = puzzleShell({
    rec, cls: 'shview', startText: '0 pts',
    play: (stage, r, cbs) => playShell(stage, r, {
      onStart: cbs.onStart, onScore: n => cbs.onScore(n + ' pts'),
      onGuess: (right, ok) => { if (cbs.verifying && ok && right === 1) cbs.onFail('Check passed! It publishes when the last round ends'); },
      onOver: (n, right) => { got = right; if (cbs.verifying && !right) cbs.onLose({}); else cbs.onWin(n); }
    }),
    loseTitle: () => 'Not yet', loseText: () => 'No right guesses this time. Find the right cup at least once to publish.',
    verifyMsg: 'Publish check: find it at least once',
    winTitle: n => n + ' points!', winText: () => overText(rec, got),
    playMsg: () => 'Follow ' + aimText(rec),
    title: 'Make a Shell Game', sub: 'Players see what\u2019s under the cups, watch them shuffle, then tap the cup hiding the right object. Each round starts with a new reveal. A right guess is worth ' + RIGHT + ' points, plus a bonus of up to ' + BONUS + ' that drops by 1 every tenth of a second. A wrong one takes ' + WRONG + ' off.',
    askText: 'To publish, play your game and find the right cup at least once. It publishes when the last round ends.',
    notPub: 'Not published. Find the right cup once to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Cup Shuffle', defName: 'My shell game'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg'); prev.appendChild(view);
  const drawPrev = () => { view.innerHTML = shellSvg(rec, 'cr'); };               // built from the record's ids, looked up in the tables
  wrap.append(prev, mk('small', 'pxnote', 'Preview. Players tap a cup to guess, or press its number.'));
  const changed = () => { tidyShell(rec); goods(); texs(); bads(); faces.refresh(); drawPrev(); save(); };

  const slider = (title, key, min, max, label, show) => {
    const h = sec(title + ' '), v = mk('b', null, String(rec[key])), r = mk('input', 'pxrange'), rl = mk('div', 'pxrl'), hi = mk('span', null, String(max)); h.appendChild(v);
    r.type = 'range'; r.min = min; r.max = max; r.step = 1; r.value = rec[key]; r.setAttribute('aria-label', label); rl.append(mk('span', null, String(min)), hi);
    r.addEventListener('input', () => { rec[key] = +r.value; v.textContent = String(rec[key]); if (show) show(); }); r.addEventListener('change', save); wrap.append(r, rl);
    return m => { r.max = m; hi.textContent = String(m); r.value = rec[key]; v.textContent = String(rec[key]); };   // a new maximum
  };
  const grid = (list, draw) => { const w = mk('div', 'tggoods'); wrap.appendChild(w); return () => { w.textContent = ''; list.forEach(c => { const b = pbtn('pxsbtn mtgoal'), ic = mk('span', 'mtgic'), on = draw(c, b, ic); b.classList.toggle('sel', on); b.setAttribute('aria-pressed', String(on)); b.append(ic, mk('span', null, c.name)); w.appendChild(b); }); }; };

  slider('Cups', 'cups', CUPS.min, CUPS.max, 'Number of cups', () => { const was = rec.wrong; tidyShell(rec); wrongs(rec.cups - 1); if (rec.wrong !== was) { bads(); faces.refresh(); } drawPrev(); });
  sec('Object to follow');
  const goods = grid(OBJECTS, (o, b, ic) => {
    const on = o.id === rec.good; ic.innerHTML = objectIcon(o.id, rec.tex, on ? kindImg(rec, 0) : null);   // from the tables and the gallery
    b.addEventListener('click', () => { for (let j = 0; j < WRONGS; j++) if (rec['bad' + j] === o.id) rec['bad' + j] = rec.good; rec.good = o.id; changed(); });   // a wrong one: the two swap
    return on;
  });
  sec('Its texture');
  const texs = grid(TEXTURES, (x, b, ic) => { ic.innerHTML = objectIcon(rec.good, x.id); b.addEventListener('click', () => { rec.tex = x.id; changed(); }); return x.id === rec.tex; });
  const tw = wrap.lastChild;

  const wrongs = slider('Wrong objects', 'wrong', 0, rec.cups - 1, 'Number of wrong objects', () => { bads(); faces.refresh(); drawPrev(); });
  const note = mk('small', 'pxnote'), bw = mk('div', 'tgbads fdbads'); wrap.append(note, bw);
  const bads = () => {
    note.textContent = rec.wrong ? 'These hide under other cups. Finding one is a wrong guess.' : 'Only the object to follow is shown; every other cup is empty.';
    bw.textContent = ''; bw.hidden = !rec.wrong;
    for (let k = 0; k < rec.wrong; k++) {
      const row = mk('div', 'tgbad'), lab = mk('span', 'tgblab'), ic = mk('span', 'tgbic'), sws = mk('div', 'tgsws'), cur = kindOf(rec, k + 1);
      ic.innerHTML = objectIcon(cur.id, null, kindImg(rec, k + 1)); lab.append(ic, mk('span', null, cur.name));
      OBJECTS.forEach(o => {
        const on = o.id === cur.id, b = pbtn('tgsw arsw' + (on ? ' sel' : '')); b.innerHTML = objectIcon(o.id); b.disabled = o.id === rec.good;
        b.setAttribute('aria-label', 'Wrong object ' + (k + 1) + ': ' + o.name); b.title = o.name; b.setAttribute('aria-pressed', String(on));
        b.addEventListener('click', () => { for (let j = 0; j < WRONGS; j++) if (rec['bad' + j] === o.id) rec['bad' + j] = cur.id; rec['bad' + k] = o.id; changed(); });   // one that has it already takes this one's
        sws.appendChild(b);
      });
      row.append(lab, sws); bw.appendChild(row);
    }
  };

  /* ---- Use Images (Premium): a picture on each object (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, into: [[tw, k => !k], [bw, k => k > 0]], max: WRONGS + 1, count: () => rec.wrong + 1, name: k => k ? kindOf(rec, k).name : 'Follow this', colour: k => kindTex(rec, k).c,
    title: k => k ? 'Picture on the ' + kindOf(rec, k).name.toLowerCase() : 'Picture on the object to follow',
    note: 'Tap one to give it a picture. It fills the object\u2019s shape in place of its texture.',
    lockMsg: 'Picture objects are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyShell, changed: () => { goods(); bads(); drawPrev(); save(); }
  });

  sec('Starting speed');
  const row = mk('div', 'pxsizes stk4'), btns = [];
  SPEEDS.forEach((c, i) => {
    const b = pbtn('pxsbtn'), ic = mk('span', 'stkic'); ic.innerHTML = '<svg viewBox="0 0 48 24">' + Array.from({ length: i + 1 }, (_, j) => `<path d="M${21 + (j - i / 2) * 10} 5l7 7-7 7"/>`).join('') + '</svg>';
    b.append(ic, mk('span', null, c.name)); b.addEventListener('click', () => { rec.speed = c.id; mark(); save(); }); btns.push([c.id, b]); row.appendChild(b);
  });
  const mark = () => btns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec.speed); b.setAttribute('aria-pressed', String(id === rec.speed)); });
  mark(); wrap.append(row, mk('small', 'pxnote', 'Each round shuffles ' + Math.round(FASTER * 100) + '% faster than the one before. Faster starting speeds have more swaps too.'));
  slider('Rounds', 'rounds', ROUNDS.min, ROUNDS.max, 'Number of rounds');

  goods(); texs(); bads(); drawPrev();
  sh.finish(drawPrev);
}
