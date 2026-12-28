// The Pairs creator (view 'pairs', #build-pairs / #edit-<id>; a published one, #game-<id>, just plays), on the puzzle
// page (puzzshell.js): a preview with every card face up, how many pairs there are, what's on each pair (a button per
// pair opens a menu of the symbols), the card back (some Premium), and Use Images (games/faces.js: a picture on a pair
// in place of its symbol). The cards are shuffled every play, so there's nothing to place. Publishing: clear it once.
import { shared } from '../../store/state.js';
import { mk } from '../../feed.js';
import { toast } from '../../home/helpers.js';
import { hasPremium } from '../../home/looks.js';
import { getDrafts } from '../../store/storage.js';
import { createView } from '../../view.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { LOCK } from '../search.js';
import { cardSvg, pairsSvg, pairsText, playPairs, symSvg, tidyPairs } from './engine.js';
import { BACKS, PAIRS, SYMS, mix, newPairs, symOf } from './logic.js';
import { triesText } from './game.js';

export const stopPairs = () => stopShell('prview');

export function startPairs() {
  stopPairs();
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyPairs({ mode: 'pairs', back: BACKS[0].id, level: newPairs(PAIRS.def), player: {}, ...(pub || dr || {}) });
  let tries = 0;
  const sh = puzzleShell({
    rec, cls: 'prview',
    play: (stage, r, cbs) => playPairs(stage, r, { onStart: cbs.onStart, onTick: cbs.onTick, onWin: cbs.onWin, onPairs: (n, total, t) => { tries = t; if (t) cbs.onFail(n + ' of ' + total + ' found'); } }),
    winTitle: 'All paired up!', winText: ms => pairsText(rec) + ' in ' + (ms / 1000).toFixed(2) + 's, ' + triesText(tries) + '.',
    playMsg: () => 'Find the cards that match',
    title: 'Make a Pairs game', sub: 'Choose how many pairs there are and what\u2019s on each one. Players turn over two cards at a time and have to remember where things are: two the same leave the board, and the fastest to clear it wins.',
    askText: 'You have to clear your board before it can be published. Find every pair to publish it.', namePh: 'e.g. Double Take', defName: 'My pairs'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg'); prev.appendChild(view);
  const drawPrev = () => { view.innerHTML = pairsSvg(rec, 'cr', true); };           // built from the record's ids, looked up in the tables
  wrap.append(prev, mk('small', 'pxnote', 'Preview with the cards face up. Players see them face down, shuffled differently every time.'));

  /* ---- how many pairs: `all` keeps the ones slid away, so sliding back up brings them back */
  const all = [...rec.level, ...mix(SYMS.filter(s => !rec.level.some(o => o.s === s.id))).map(s => ({ kind: 'pair', s: s.id }))];
  const ph = sec('Pairs '), pv = mk('b'), pn = mk('small', 'pxnote'); ph.appendChild(pv);
  const r = mk('input', 'pxrange'); r.type = 'range'; r.min = PAIRS.min; r.max = PAIRS.max; r.step = 1; r.value = rec.level.length; r.setAttribute('aria-label', 'Number of pairs');
  const rl = mk('div', 'pxrl'); rl.append(mk('span', null, PAIRS.min + ' \u00b7 easy'), mk('span', null, PAIRS.max + ' \u00b7 hard'));
  const count = () => { pv.textContent = String(rec.level.length); pn.textContent = rec.level.length * 2 + ' cards. They\u2019re laid out to fit the player\u2019s screen.'; };
  r.addEventListener('input', () => { rec.level = all.slice(0, +r.value); count(); slots(); faces.refresh(); drawPrev(); });
  r.addEventListener('change', save);
  wrap.append(r, rl, pn);

  /* ---- what's on each pair: a button per pair, opening the menu of symbols */
  sec('What\u2019s on the cards');
  const sg = mk('div', 'prsyms');
  const slots = () => {
    sg.textContent = '';
    rec.level.forEach((o, k) => {
      const b = pbtn('pxsbtn prslot'), ic = mk('span', 'prsic'); ic.innerHTML = cardSvg(rec, k, 'ps' + k);   // from the tables and the gallery
      b.append(ic, mk('span', null, 'Pair ' + (k + 1))); b.setAttribute('aria-label', 'Pair ' + (k + 1) + ': ' + symOf(o.s).name + '. Change it');
      b.addEventListener('click', () => openMenu(k)); sg.appendChild(b);
    });
  };
  wrap.append(sg, mk('small', 'pxnote', 'Tap a pair to choose what its two cards show.'));
  const menu = mk('div', 'cwin cdlg mtmenu prmenu'); menu.hidden = true;
  const mcard = mk('div', 'cwcard'), mh = mk('h2'), mgrid = mk('div', 'mtmgrid'), mb = mk('div', 'cwbtns'), mclose = pbtn('cwb', 'Cancel');
  mb.appendChild(mclose); mcard.append(mh, mgrid, mb); menu.appendChild(mcard);
  const close = () => { menu.hidden = true; };
  const openMenu = k => {
    mh.textContent = 'What\u2019s on pair ' + (k + 1) + '?'; mgrid.textContent = '';
    SYMS.forEach(s => {
      const at = rec.level.findIndex(o => o.s === s.id), on = at === k, b = pbtn('pxsbtn prslot' + (on ? ' sel' : '')), ic = mk('span', 'prsic'); ic.innerHTML = symSvg(s.id);
      b.append(ic, mk('span', null, s.name)); if (at >= 0 && !on) b.appendChild(mk('small', 'prat', 'Pair ' + (at + 1)));
      b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', () => pick(k, s.id)); mgrid.appendChild(b);
    });
    menu.hidden = false; setTimeout(() => (mgrid.querySelector('.sel') || mgrid.firstChild).focus(), 30);
  };
  const pick = (k, s) => {                                                       // a symbol another pair has: the two swap
    const j = all.findIndex(o => o.s === s); all[j].s = all[k].s; all[k].s = s; rec.level = all.slice(0, rec.level.length);   // tidyPairs may have copied rec.level
    delete rec['img' + k]; delete rec['imgBy' + k];                                // the symbol picked shows, not the picture it had
    close(); slots(); faces.refresh(); drawPrev(); save();
  };
  mclose.addEventListener('click', close);
  menu.addEventListener('click', e => { if (e.target === menu) close(); });
  menu.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  createView.appendChild(menu);

  /* ---- Use Images (Premium): a picture on a pair in place of its symbol (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, max: PAIRS.max, count: () => rec.level.length, name: k => 'Pair ' + (k + 1), colour: () => '#ffd23f',
    title: k => 'Picture for pair ' + (k + 1), heading: 'Card pictures',
    note: 'Tap a pair to put a picture on its cards. Two pairs given the same picture match each other.',
    lockMsg: 'Picture cards are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyPairs, changed: () => { slots(); drawPrev(); save(); }
  });

  /* ---- the card back: premium ones locked on the free plan (a draft that already has one keeps it) */
  sec('Card back');
  const bg = mk('div', 'prbacks'), bbs = [];
  BACKS.forEach(k => {
    const locked = k.premium && !hasPremium() && rec.back !== k.id, b = pbtn('pxsbtn prback' + (locked ? ' lock' : '')), ic = mk('span', 'prsic'); ic.innerHTML = cardSvg({ ...rec, back: k.id }, null, 'pb' + k.id);
    b.append(ic, mk('span', null, k.name));
    if (k.premium) { const tag = mk('em', 'pxprem'); tag.innerHTML = (locked ? LOCK : '') + 'Premium'; b.appendChild(tag); }   // static trusted markup
    b.setAttribute('aria-label', k.name + (k.premium ? ' (Premium' + (locked ? ', locked)' : ')') : ''));
    b.addEventListener('click', () => {
      if (locked) { toast(k.name + ' is a Premium card back. Get Premium to use it in your games.'); return; }
      rec.back = k.id; mark(); save();
    });
    bbs.push([k.id, b]); bg.appendChild(b);
  });
  const mark = () => bbs.forEach(([id, b]) => { b.classList.toggle('sel', id === rec.back); b.setAttribute('aria-pressed', String(id === rec.back)); });
  mark(); wrap.append(bg, mk('small', 'pxnote', 'What players see while the cards lie face down.'));

  count(); slots(); drawPrev();
  sh.finish();
}
