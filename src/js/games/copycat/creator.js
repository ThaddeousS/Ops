// The Copy Cat creator (view 'copycat', #build-copycat / #edit-<id>; a published one, #game-<id>, just plays). The same
// page as the other puzzle creators (puzzshell.js): a preview of the board that lights its pads in turn at the chosen
// flash length and pause, then how many colours, how long the board waits for each tap, how long each pad flashes
// and the pause between them (the last two set how long watching the pattern takes), then (Premium) a picture per
// colour (games/faces.js, as in Match and Stack).
// Publishing needs a run that gets at least PUB_ROUNDS (3) rounds right; the check run goes on until it ends, then
// the name dialog opens. Saved as a draft on every change.
import { shared } from '../../../store/state.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../../store/storage.js';
import { puzzleShell, stopShell } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { COLOURS, FLASH, GAP_S, PADS, WAIT, copycatSvg, watchTime, playCopycat, secs, tidyCopycat } from './engine.js';

const PUB_ROUNDS = 3;                                                            // rounds a publish check must get right
const rounds = n => n + (n === 1 ? ' round' : ' rounds');
export const stopCopycat = () => stopShell('ccview');

export function startCopycat() {
  stopShell('ccview');
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyCopycat({ mode: 'copycat', pads: PADS.def, wait: WAIT.def, flash: FLASH.def, gap: GAP_S.def, level: [], player: {}, ...(pub || dr || {}) });
  const sh = puzzleShell({
    rec, cls: 'ccview', startText: '0 rounds',
    play: (stage, r, cbs) => playCopycat(stage, r, { keys: true, top: 6, onStart: cbs.onStart, onScore: n => { cbs.onScore(rounds(n)); if (cbs.verifying && n === PUB_ROUNDS) cbs.onFail('Check passed! Keep going, it publishes when the run ends'); },
      onOver: n => cbs.verifying && n < PUB_ROUNDS ? cbs.onLose({ n }) : cbs.onWin(n) }),
    loseTitle: () => 'Not yet',
    loseText: v => 'You got ' + rounds(v.n) + ' right. Get at least ' + PUB_ROUNDS + ' rounds right to publish.',
    verifyMsg: 'Publish check: get ' + PUB_ROUNDS + ' rounds right',
    winTitle: n => rounds(n) + '!', winText: n => n >= 10 ? 'What a memory!' : 'How long a pattern can you remember?',
    playMsg: () => matchMedia('(hover:none)').matches ? 'Tap the pads in the same order' : 'Click the pads in the same order (or press 1 to ' + rec.pads + ')',
    title: 'Make a Copy Cat game', sub: 'The board lights up a pattern of colours, and players tap it back in the same order. Each round adds one more colour. A wrong colour, or taking too long, ends the run.',
    askText: 'To publish, play your game and get at least ' + PUB_ROUNDS + ' rounds right. Keep going as long as you like: it publishes when the run ends.',
    notPub: 'Not published. Get ' + PUB_ROUNDS + ' rounds right to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Colour Echo', defName: 'My copy cat'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg'); prev.appendChild(view);
  let timer = 0, k = 0;
  // the preview lights the pads one after another for the flash length, like the pattern in a game
  const blink = () => {
    clearTimeout(timer);
    if (!view.isConnected && k) return;
    const pads = view.querySelectorAll('path[data-k]');
    pads.forEach(p => { p.style.opacity = '0'; });
    const p = pads[k++ % rec.pads];
    timer = setTimeout(() => { if (p) p.style.opacity = '1'; timer = setTimeout(blink, rec.flash * 1000); }, rec.gap * 1000);
  };
  const drawPrev = () => { view.innerHTML = copycatSvg(rec, 'cr', true); k = 0; blink(); };   // built from the record's numbers
  wrap.append(prev, mk('small', 'pxnote', 'Preview: the pads light one after another with the flash length and pause you pick.'));

  // a slider with its value in the heading, like the other creators
  const slider = (title, o, key, lo, hi, fmt, after) => {
    const h = sec(title + ' '), v = mk('b', null, fmt(rec[key])); h.appendChild(v);
    const r = mk('input', 'pxrange'); r.type = 'range'; r.min = o.min; r.max = o.max; r.step = o.step || 1; r.value = rec[key]; r.setAttribute('aria-label', title);
    const rl = mk('div', 'pxrl'); rl.append(mk('span', null, fmt(o.min) + ' \u00b7 ' + lo), mk('span', null, fmt(o.max) + ' \u00b7 ' + hi));
    r.addEventListener('input', () => { rec[key] = +r.value; tidyCopycat(rec); v.textContent = fmt(rec[key]); if (after) after(); });
    r.addEventListener('change', save);
    wrap.append(r, rl);
  };
  const sw = mk('div', 'stkrot ccrot');
  const swatches = () => { sw.textContent = ''; for (let i = 0; i < rec.pads; i++) { const d = mk('i'); d.style.background = COLOURS[i].c; d.title = COLOURS[i].name; sw.appendChild(d); } };
  slider('Colours', PADS, 'pads', 'fewer', 'more', String, () => { swatches(); faces.refresh(); drawPrev(); });
  wrap.appendChild(sw);
  slider('Time to respond', WAIT, 'wait', 'quick', 'relaxed', secs);
  wrap.appendChild(mk('small', 'pxnote', 'How long the board waits for each tap before the run ends.'));
  slider('Flash length', FLASH, 'flash', 'fast', 'slow', secs, () => { k = 0; blink(); pace(); });
  wrap.appendChild(mk('small', 'pxnote', 'How long each colour stays lit while the pattern plays.'));
  slider('Pause between colours', GAP_S, 'gap', 'quicker', 'slower', secs, () => { k = 0; blink(); pace(); });
  const paceNote = mk('small', 'pxnote'); wrap.appendChild(paceNote);
  const pace = () => { paceNote.textContent = 'Watching a pattern of 5 colours takes ' + watchTime(rec, 5).toFixed(1) + ' s.'; };
  pace();

  /* ---- Use Images (Premium): a picture per colour (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, max: PADS.max, count: () => rec.pads, name: k => COLOURS[k].name, colour: k => COLOURS[k].c,
    title: k => 'Picture for the ' + COLOURS[k].name.toLowerCase() + ' pad', heading: 'Pad pictures',
    note: 'Tap a colour to give its pad a picture. The picture sits inside a rim of its colour and glows in that colour when it lights up.',
    lockMsg: 'Picture pads are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyCopycat, changed: () => { drawPrev(); save(); }
  });
  swatches();

  drawPrev();
  sh.finish();
}
