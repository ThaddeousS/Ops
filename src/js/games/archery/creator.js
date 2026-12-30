// The Arrow Alley creator (view 'archery', #build-archery / #edit-<id>; a published one, #game-<id>, just plays). The
// same page as the Balloon Pop creator (puzzshell.js): a preview, how fast the tracks start, target size, the target's
// colour, the difficulty (how many objects against targets), which objects, and (Premium) pictures (games/faces.js: slot 0 is the target, 1..
// the objects). Publishing needs a run that hits at least
// one target: the check run goes on until it ends, then the name dialog opens (as in Balloon Pop). Saved as a draft on every change.
import { shared } from '../../store/state.js';
import { RAMP_TEXT } from '../ramp.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { COLOURS, IDLE_MS, MIXES, OBJECTS, OBJ_N, SIZES, SPEEDS, STRIKES, TIME_MS, TRACKS, aimText, archerySvg, kindImg, objectIcon, objectOf, playArchery, targetIcon, tidyArchery } from './engine.js';
import { colourOf } from '../target/engine.js';

export const stopArchery = () => stopShell('arview');

export function startArchery() {
  stopShell('arview');
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyArchery({ mode: 'archery', speed: 'normal', size: 'medium', mix: 'some', good: 'red', objs: OBJ_N.def, level: [], player: {}, ...(pub || dr || {}) });
  let hits = 0, timeUp = false;
  const sh = puzzleShell({
    rec, cls: 'arview', startText: '0 pts',
    play: (stage, r, cbs) => {
      let hit = false;                                                         // a target was hit (points can go back down to 0)
      return playArchery(stage, r, {
        onStart: cbs.onStart,
        onScore: n => { cbs.onScore(n + ' pts'); if (n > 0 && !hit) { hit = true; if (cbs.verifying) cbs.onFail('Check passed! Keep going, it publishes when the run ends'); } },
        onStrike: (n, t) => cbs.onFail(t + ' Strike ' + n + ' of ' + STRIKES + (cbs.verifying ? hit ? ' \u00b7 check passed!' : ' \u00b7 hit a target to publish' : '')),
        onOver: (n, h, t) => { hits = h; timeUp = t; if (cbs.verifying && !h) cbs.onLose(); else cbs.onWin(n); }
      });
    },
    loseTitle: () => 'Not yet', loseText: () => 'You didn\u2019t hit a target. Hit at least 1 target to publish.',
    verifyMsg: 'Publish check: hit at least 1 target',
    winTitle: n => n + ' points!', winText: () => (timeUp ? 'Time\u2019s up! ' : 'Three strikes. ') + hits + (hits === 1 ? ' target' : ' targets') + ' hit. How many can you get?',
    playMsg: () => 'Shoot only ' + aimText(rec),
    title: 'Make an Arrow Alley game', sub: 'A shooting gallery with a bow and arrow. Targets ride three tracks, each faster than the one below. Pick the target, and the objects mixed in that players must not shoot. A run lasts ' + TIME_MS / 1000 + ' seconds, or until ' + STRIKES + ' strikes.',
    askText: 'To publish, play your game and hit at least 1 target. It publishes when the run ends.',
    notPub: 'Not published. Hit at least 1 target to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Teddy Bear Trouble', defName: 'My arrow alley'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg'); prev.appendChild(view);
  const drawPrev = () => { view.innerHTML = archerySvg(rec, 'cr'); };             // built from the record's ids, looked up in the tables
  wrap.append(prev, mk('small', 'pxnote', 'Preview. Hits score ' + TRACKS.map(t => t.pts).join(', ') + ' points from the bottom track up, double in the middle. ' + IDLE_MS / 1000 + ' seconds without a hit is a strike too, so nobody can wait it out.'));
  const changed = () => { tidyArchery(rec); goods(); bads(); faces.refresh(); drawPrev(); save(); };

  // a row of choice buttons, as in the Target creator
  const choices = (title, list, key, icon, cls = '') => {
    sec(title);
    const row = mk('div', 'pxsizes' + cls), btns = [];
    list.forEach((c, i) => {
      const b = pbtn('pxsbtn'), ic = mk('span', 'stkic'); ic.innerHTML = icon(c, i);   // static markup from the tables
      b.append(ic, mk('span', null, c.name)); b.addEventListener('click', () => { rec[key] = c.id; mark(); drawPrev(); save(); });
      btns.push([c.id, b]); row.appendChild(b);
    });
    const mark = () => btns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec[key]); b.setAttribute('aria-pressed', String(id === rec[key])); });
    mark(); wrap.appendChild(row);
  };
  // the difficulty: how many of the things on the tracks are objects (red squares) and how many targets
  choices('Difficulty', MIXES, 'mix', (c, i) => '<svg viewBox="0 0 48 24">' + [0, 1, 2, 3, 4].map(j => { const x = 4 + j * 10; return j <= i ? `<rect x="${x - 2.6}" y="9.4" width="5.2" height="5.2" rx="1" style="fill:#ff7a7a;stroke:#ff7a7a"/>` : `<circle cx="${x}" cy="12" r="2.6"/>`; }).join('') + '</svg>', ' stk4');
  wrap.appendChild(mk('small', 'pxnote', 'How crowded the tracks are with objects players must not shoot, against targets. Hitting one is a strike and takes off that track\u2019s points.'));
  choices('Starting track speed', SPEEDS, 'speed', (c, i) => '<svg viewBox="0 0 48 24">' + Array.from({ length: i + 1 }, (_, j) => `<path d="M${21 - i * 5 + j * 10} 5l7 7-7 7"/>`).join('') + '</svg>', ' stk4');
  wrap.appendChild(mk('small', 'pxnote', RAMP_TEXT + ' This sets how fast it starts.'));   // the speed-up over time (ramp.js)
  choices('Target size', SIZES, 'size', c => `<svg viewBox="0 0 48 24"><circle cx="24" cy="12" r="${8.5 * c.f}" fill="none"/><circle cx="24" cy="12" r="${2.5 * c.f}"/></svg>`);

  // the target: one button per colour (its picture when it has one)
  sec('Target to shoot');
  const gw = mk('div', 'tggoods');
  const goods = () => {
    gw.textContent = '';
    COLOURS.forEach(c => {
      const on = c.id === rec.good, b = pbtn('pxsbtn mtgoal' + (on ? ' sel' : '')), ic = mk('span', 'mtgic');
      ic.innerHTML = targetIcon(c, on ? kindImg(rec, 0) : null);                   // from the COLOURS table and the gallery
      b.append(ic, mk('span', null, c.name)); b.setAttribute('aria-pressed', String(on));
      b.addEventListener('click', () => { rec.good = c.id; changed(); }); gw.appendChild(b);
    });
  };
  wrap.appendChild(gw);

  // how many kinds of object (a slider like Balloon Pop's), then a row to pick each one
  const wh = sec('Kinds of object '), wv = mk('b', null, String(rec.objs)); wh.appendChild(wv);
  const r = mk('input', 'pxrange'); r.type = 'range'; r.min = OBJ_N.min; r.max = OBJ_N.max; r.step = 1; r.value = rec.objs; r.setAttribute('aria-label', 'Kinds of object not to shoot');
  const rl = mk('div', 'pxrl'); rl.append(mk('span', null, String(OBJ_N.min)), mk('span', null, String(OBJ_N.max)));
  r.addEventListener('input', () => { rec.objs = +r.value; wv.textContent = String(rec.objs); tidyArchery(rec); bads(); faces.refresh(); drawPrev(); });
  r.addEventListener('change', save);
  wrap.append(r, rl);
  sec('Objects not to shoot');
  const bw = mk('div', 'tgbads');
  const bads = () => {
    bw.textContent = '';
    for (let k = 0; k < rec.objs; k++) {
      const row = mk('div', 'tgbad'), lab = mk('span', 'tgblab'), ic = mk('span', 'tgbic'), sws = mk('div', 'tgsws');
      ic.innerHTML = objectIcon(rec['bad' + k], null); lab.append(ic, mk('span', null, objectOf(rec['bad' + k]).name));
      OBJECTS.forEach(c => {
        const on = rec['bad' + k] === c.id, b = pbtn('tgsw arsw' + (on ? ' sel' : '')); b.innerHTML = objectIcon(c.id, null);
        b.setAttribute('aria-label', 'Object ' + (k + 1) + ': ' + c.name); b.title = c.name; b.setAttribute('aria-pressed', String(on));
        b.addEventListener('click', () => {
          const was = rec['bad' + k]; for (let j = 0; j < OBJ_N.max; j++) if (rec['bad' + j] === c.id) rec['bad' + j] = was;   // one that has it already takes this one's
          rec['bad' + k] = c.id; changed();
        });
        sws.appendChild(b);
      });
      row.append(lab, sws); bw.appendChild(row);
    }
  };
  wrap.appendChild(bw);

  /* ---- Use Images (Premium): a picture for the target and each object (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, into: [[gw, k => !k], [bw, k => k > 0]], max: OBJ_N.max + 1, count: () => rec.objs + 1, name: k => k === 0 ? 'Shoot this' : objectOf(rec['bad' + (k - 1)]).name, colour: k => k === 0 ? colourOf(rec.good).c : '#94a3b8',
    title: k => k === 0 ? 'Picture for the target' : 'Picture instead of the ' + objectOf(rec['bad' + (k - 1)]).name.toLowerCase(),
    note: 'Tap one to give it a picture. The target\u2019s is round with a rim of its colour, the objects\u2019 are square with a dark frame.',
    lockMsg: 'Picture targets are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyArchery, changed: () => { goods(); drawPrev(); save(); }
  });

  goods(); bads(); drawPrev();
  sh.finish(drawPrev);
}
