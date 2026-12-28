// The Wing It creator (view 'wingit', #build-wingit / #edit-<id>; a published one, #game-<id>, just plays), on the puzzle
// page (puzzshell.js): a preview, the bird, the starting speed, the distance between obstacles, what the obstacles are
// made of, and (Premium) pictures on them (games/faces.js, slots Obstacle 1..4, which they take turns through).
// Publishing needs a check run that clears at least PUB_CLEAR (3) obstacles, as in Balloon Pop: the run goes on after
// "Check passed!", then the name dialog opens.
import { shared } from '../../store/state.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { BIRDS, DISTS, PICS, PTS, SPEEDS, SPEED_UP, TEXTURES, texOf } from './logic.js';
import { birdIcon, overText, playWing, texIcon, tidyWing, wingSvg } from './engine.js';

const PUB_CLEAR = 3;                                                              // obstacles a publish check must clear
export const stopWing = () => stopShell('wiview');

export function startWing() {
  stopWing();
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyWing({ mode: 'wingit', bird: 'canary', speed: 'normal', dist: 'medium', tex: 'brick', level: [], player: {}, ...(pub || dr || {}) });
  let done = 0;
  const sh = puzzleShell({
    rec, cls: 'wiview', startText: '0 pts',
    play: (stage, r, cbs) => playWing(stage, r, {
      keys: true, onStart: cbs.onStart,
      onScore: (n, c) => { cbs.onScore(n + ' pts'); if (cbs.verifying && c) cbs.onFail(c < PUB_CLEAR ? c + ' of ' + PUB_CLEAR + ' cleared' : 'Check passed! Keep going, it publishes when the run ends'); },
      onOver: (n, c) => { done = c; if (cbs.verifying && c < PUB_CLEAR) cbs.onLose({ c }); else cbs.onWin(n); }
    }),
    loseTitle: () => 'Not yet',
    loseText: v => overText(v.c) + ' Clear at least ' + PUB_CLEAR + ' to publish.',
    verifyMsg: 'Publish check: clear ' + PUB_CLEAR + ' obstacles',
    winTitle: n => n + ' points!', winText: () => overText(done),
    playMsg: () => 'Tap to flap',
    title: 'Make a Wing It game', sub: 'Players tap to flap a bird through the openings between obstacles on the ground and above. Each one cleared is worth ' + PTS + ' points and makes the bird a little faster. Touch an obstacle or the ground and the run is over.',
    askText: 'To publish, play your game and clear at least ' + PUB_CLEAR + ' obstacles. Keep going as long as you like: it publishes when the run ends.',
    notPub: 'Not published. Clear ' + PUB_CLEAR + ' obstacles to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Feather Dash', defName: 'My bird game'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg'); prev.appendChild(view);
  const drawPrev = () => { view.innerHTML = wingSvg(rec, 'cr'); };                // built from the record's ids, looked up in the tables
  wrap.append(prev, mk('small', 'pxnote', 'Preview. Players tap anywhere, or press Space, to flap.'));
  const choices = (title, list, key, icon, cls) => {                              // a row of choice buttons
    sec(title);
    const row = mk('div', cls), btns = [];
    list.forEach((c, i) => {
      const b = pbtn('pxsbtn'), ic = mk('span', 'stkic'); ic.innerHTML = icon(c, i);   // static markup
      b.append(ic, mk('span', null, c.name)); b.addEventListener('click', () => { rec[key] = c.id; mark(); drawPrev(); faces.refresh(); save(); });
      btns.push([c.id, b]); row.appendChild(b);
    });
    const mark = () => btns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec[key]); b.setAttribute('aria-pressed', String(id === rec[key])); });
    mark(); wrap.appendChild(row);
  };
  choices('Bird', BIRDS, 'bird', c => birdIcon(c.id), 'pxsizes stk4 wipics');
  choices('Starting speed', SPEEDS, 'speed', (c, i) => '<svg viewBox="0 0 48 24">' + Array.from({ length: i + 1 }, (_, j) => `<path d="M${21 + (j - i / 2) * 10} 5l7 7-7 7"/>`).join('') + '</svg>', 'pxsizes stk4');
  wrap.appendChild(mk('small', 'pxnote', 'It gets ' + SPEED_UP * 100 + '% faster with every obstacle cleared. This sets how fast it starts.'));
  choices('Distance between obstacles', DISTS, 'dist', (c, i) => { const d = 7 + i * 5; return `<svg viewBox="0 0 48 24">${[24 - d, 24 + d].map(x => `<path d="M${x} 2v6M${x} 16v6"/>`).join('')}</svg>`; }, 'pxsizes');
  choices('Obstacle texture', TEXTURES, 'tex', c => texIcon(c.id), 'pxsizes wipics');

  /* ---- Use Images (Premium): pictures on the obstacles (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, max: PICS, count: () => PICS, name: k => 'Obstacle ' + (k + 1), colour: () => texOf(rec.tex).c,
    title: k => 'Picture for obstacle ' + (k + 1), heading: 'Obstacle pictures',
    note: 'Tap one to give it a picture. Obstacles take turns through the pictures you pick; the rim round the opening keeps the texture.',
    lockMsg: 'Picture obstacles are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyWing, changed: () => { drawPrev(); save(); }
  });
  drawPrev();
  sh.finish();
}
