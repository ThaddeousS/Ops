// The Dig Down creator (view 'digdown', #build-digdown / #edit-<id>; a published one, #game-<id>, just plays), on the
// puzzle page (puzzshell.js). The preview is the board editor: pick a thing under it and tap a square to bury it there,
// tap it again to take it out, drag one to move it. A line under the board says whether everything good can be dug up.
// Then how many treasures and bombs (more are buried on random squares, fewer takes the last ones out), Shuffle, the board's
// size, the character and Use Images (games/faces.js: a slot per kind of thing on the board). Publishing: win it once.
import { svgMap } from '../../upright.js';
import { shared } from '../../store/state.js';
import { mk } from '../../feed.js';
import { toast } from '../../home/helpers.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { BADS, COLS, GOODS, ITEMS, ROWS, TONES, WHO, bury, countOf, itemOf, rebury, winnable } from './logic.js';
import { boardSvg, characterSvg, itemIcon, loseText, playDig, tidyDig, treasures } from './engine.js';

export const stopDigDown = () => stopShell('dgview');
const START = [['chest', 1, 1], ['gem', 4, 2], ['coins', 2, 3], ['crown', 4, 4], ['bone', 1, 5], ['bomb', 3, 1], ['bomb', 0, 3], ['bomb', 5, 3], ['bomb', 2, 4], ['bomb', 4, 5]];

export function startDigDown() {
  stopDigDown();
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyDig({ mode: 'digdown', cols: COLS.def, rows: ROWS.def, who: 'boy', tone: 'light', level: START.map(([s, c, r]) => ({ kind: itemOf(s).k, c, r, s })), player: {}, ...(pub || dr || {}) });
  const sh = puzzleShell({
    rec, cls: 'dgview',
    play: (stage, r, cbs) => playDig(stage, r, { onStart: cbs.onStart, onTick: cbs.onTick, onFail: cbs.onFail, onWin: cbs.onWin, onLose: (why, left) => cbs.onLose({ why, left }) }),
    winTitle: 'You dug them all up!', winText: ms => treasures(countOf(rec, 'good')) + ' in ' + (ms / 1000).toFixed(2) + 's.',
    loseTitle: v => v.why === 'bottom' ? 'End of the line' : 'Boom!', loseText: v => loseText(v.why, v.left) + ' Try again.',
    playMsg: () => 'Dig up ' + treasures(countOf(rec, 'good')), verifyMsg: 'Find them all to publish',
    title: 'Make a Dig Down game', sub: 'Players see what\u2019s buried for a few seconds, then dirt covers it. They dig left, right and down to find every treasure from memory. Digging up a bomb blows it up and ends the run, and so does reaching the bottom without all the treasure.',
    askText: 'You have to dig up every treasure once before your game can be published.', notPub: 'Not published. Find every treasure to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Buried Bounty', defName: 'My dig'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg dggrid'); prev.appendChild(view);
  let pick = 'chest';

  const stat = mk('div', 'pjstat'), amounts = []; stat.setAttribute('role', 'status');
  const drawPrev = () => {
    view.innerHTML = boardSvg(rec);                                                // built from clamped numbers and the tables
    view.querySelectorAll('.dgcell').forEach(e => e.classList.toggle('has', rec.level.some(o => o.c === +e.dataset.c && o.r === +e.dataset.r)));
  };
  const shown = () => {
    drawPrev(); amounts.forEach(f => f());
    const n = countOf(rec, 'good'), ok = n > 0 && winnable(rec);
    stat.className = 'pjstat ' + (ok ? 'ok' : 'bad');
    stat.textContent = !n ? 'Bury at least one treasure to find.' : ok ? 'It can be won: there\u2019s a way to every treasure.' : 'It can\u2019t be won: bombs block the way to a treasure. Remember, there\u2019s no way back up.';
  };
  const changed = () => { tidyDig(rec); shown(); faces.refresh(); save(); };

  /* ---- the board: tap to bury or take out, drag to move */
  const spot = e => { const m = svgMap(view.firstElementChild); if (!m) return null; const c = Math.floor((e.clientX - m.e) / m.a / 40), r = Math.floor((e.clientY - m.f) / m.d / 40); return c >= 0 && r >= 0 && c < rec.cols && r < rec.rows ? { c, r } : null; };
  const thing = p => p && rec.level.find(o => o.c === p.c && o.r === p.r);
  const room = k => countOf(rec, k) < (k === 'good' ? GOODS.max : BADS.max) || (toast('That\u2019s as many ' + (k === 'good' ? 'treasures' : 'bombs') + ' as a board can have.'), false);
  let from = null;
  view.addEventListener('pointerdown', e => { from = e.button > 0 ? null : spot(e); });
  view.addEventListener('pointercancel', () => { from = null; });
  view.addEventListener('pointerup', e => {
    const a = from, b = spot(e); from = null; if (!a || !b) return;
    const o = thing(a), there = thing(b);
    if (a.c !== b.c || a.r !== b.r) { if (!o) return; if (there) { there.c = a.c; there.r = a.r; } o.c = b.c; o.r = b.r; changed(); return; }   // onto another one: the two swap
    const k = itemOf(pick).k;
    if (o && o.s === pick) rec.level.splice(rec.level.indexOf(o), 1);
    else if (o) { if (o.kind !== k && !room(k)) return; o.s = pick; o.kind = k; }
    else { if (!room(k)) return; rec.level.push({ kind: k, ...b, s: pick }); }
    changed();
  });
  // what a tap buries
  const pal = mk('div', 'dgpal');
  const palette = () => {
    pal.textContent = '';
    [['good', 'Treasures'], ['bad', 'Bombs']].forEach(([k, name]) => {
      const row = mk('div', 'dgrow'); row.appendChild(mk('span', 'dglab', name));
      ITEMS.filter(i => i.k === k).forEach(i => {
        const b = pbtn('dgpick' + (i.id === pick ? ' sel' : '')); b.innerHTML = itemIcon(rec, i.id); b.title = i.name; b.setAttribute('aria-label', i.name); b.setAttribute('aria-pressed', String(i.id === pick));   // from the tables and the gallery
        b.addEventListener('click', () => { pick = i.id; palette(); }); row.appendChild(b);
      });
      pal.appendChild(row);
    });
  };
  wrap.append(prev, stat, pal, mk('small', 'pxnote', 'Pick a thing, then tap a square to bury it there. Tap it again to take it out, or drag it to another square.'));

  /* ---- sliders */
  const slider = (title, get, { min, max }, input, done) => {
    const lab = mk('div', 'dgslide'), v = mk('b', null, String(get())), r = mk('input', 'pxrange'), rl = mk('div', 'pxrl'); lab.append(mk('span', null, title), v);
    r.type = 'range'; r.min = min; r.max = max; r.step = 1; r.value = get(); r.setAttribute('aria-label', title); rl.append(mk('span', null, String(min)), mk('span', null, String(max)));
    r.addEventListener('input', () => { input(+r.value); shown(); }); r.addEventListener('change', () => { if (done) done(); changed(); });
    amounts.push(() => { v.textContent = String(get()); r.value = get(); }); wrap.append(lab, r, rl);
  };
  // more: buried on random squares, of the picked thing if it's that kind, else a random one; fewer: the last ones come out
  const amount = k => n => {
    while (countOf(rec, k) > n) rec.level.splice(rec.level.map(o => o.kind).lastIndexOf(k), 1);
    const kinds = ITEMS.filter(i => i.k === k);
    while (countOf(rec, k) < n) if (!bury(rec, itemOf(pick).k === k ? pick : kinds[Math.floor(Math.random() * kinds.length)].id)) { toast('The board is full. Make it bigger or take something out.'); break; }
  };
  sec('How many');
  slider('Treasures', () => countOf(rec, 'good'), { min: 1, max: GOODS.max }, amount('good'));
  slider('Bombs', () => countOf(rec, 'bad'), { min: 0, max: BADS.max }, amount('bad'));
  wrap.appendChild(mk('small', 'pxnote', 'More are buried on random squares. New treasures are the picked kind, or random ones while the bomb is picked.'));
  const mixb = pbtn('pxgo skmix', 'Shuffle positions'); mixb.addEventListener('click', () => { rebury(rec); changed(); }); wrap.appendChild(mixb);
  // shrinking the board drops what no longer fits; until the slider is let go, growing back brings it back
  let was = null; const size = key => n => { was = was || rec.level.map(o => ({ ...o })); rec[key] = n; rec.level = was.map(o => ({ ...o })); tidyDig(rec); };
  sec('Board size');
  slider('Columns', () => rec.cols, COLS, size('cols'), () => { was = null; });
  slider('Rows', () => rec.rows, ROWS, size('rows'), () => { was = null; });
  wrap.appendChild(mk('small', 'pxnote', 'More rows make a deeper dig. A smaller board drops what no longer fits.'));

  const choices = (title, list, key, icon) => {
    sec(title); const row = mk('div', 'pxsizes stk4 fdwho'), btns = []; wrap.appendChild(row);
    list.forEach(c => { const b = pbtn('pxsbtn'), ic = mk('span', 'stkic'); b.append(ic, mk('span', null, c.name)); b.addEventListener('click', () => { rec[key] = c.id; looks.forEach(f => f()); drawPrev(); save(); }); btns.push([c, b, ic]); row.appendChild(b); });
    return () => btns.forEach(([c, b, ic]) => { ic.innerHTML = icon(c.id); b.classList.toggle('sel', c.id === rec[key]); b.setAttribute('aria-pressed', String(c.id === rec[key])); });   // static markup; each row shows the other's pick
  };
  const looks = [choices('Character', WHO, 'who', id => characterSvg(id, rec.tone)), choices('Skin tone', TONES, 'tone', id => characterSvg(rec.who, id))];

  /* ---- Use Images (Premium): a picture in place of each kind of thing on the board */
  sec('Pictures'); wrap.appendChild(mk('small', 'pxnote', 'Use your own pick of pictures for what\u2019s buried.'));
  const faces = imageFaces({
    rec, wrap, max: ITEMS.length, count: () => ITEMS.length, show: k => rec.level.some(o => o.s === ITEMS[k].id), name: k => ITEMS[k].name, colour: k => ITEMS[k].k === 'good' ? '#22c55e' : '#ef4444',
    title: k => 'Picture instead of the ' + ITEMS[k].name.toLowerCase(),
    note: 'Tap one to give it a picture. Treasures keep a green frame and bombs a red one.',
    lockMsg: 'Buried pictures are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyDig, changed: () => { palette(); drawPrev(); save(); }
  });

  palette(); looks.forEach(f => f()); shown();
  sh.finish();
}
