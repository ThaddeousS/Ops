// The Pictured creator (view 'pictured', #build-pictured / #edit-<id>; a published one, #game-<id>, just plays).
// Pick a picture, how many pieces it breaks into and how big it's drawn; Test play; Publish after solving it once.
// Saved as a draft on every change: { id, mode: 'pictured', pic, pieces, size, updated, level: [], player: {} }
// (the empty level and player keep the record valid for the shared storage checks in storage.js).
import { shared } from '../state.js';
import { mk } from '../feed.js';
import { toast } from '../home/helpers.js';
import { newDraftId } from '../home/page.js';
import { hasPremium } from '../home/looks.js';
import { getDrafts, getPubs, saveDraft, savePub } from '../storage.js';
import { createView } from '../view.js';
import { nameProblem } from '../pubname.js';
import { peekNote } from './game.js';
import { PICTURES, PIECES, PIC_SIZES, PW, PH, picOf, piecesOf, picturedSvg, playPictured, sizeOf } from './engine.js';

let run = null, keyFn = null;
export function stopPictured() {
  if (run) { run.stop(); run = null; }
  if (keyFn) { removeEventListener('keydown', keyFn); keyFn = null; }
  createView.classList.remove('pxview', 'playonly');
  createView.textContent = '';
}
const btn = (cls, text) => { const b = mk('button', cls, text); b.type = 'button'; return b; };

export function startPictured() {
  stopPictured();
  createView.classList.add('pxview');
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = { mode: 'pictured', pic: PICTURES[0].id, pieces: PIECES.def, size: 'medium', level: [], player: {}, ...(pub || dr || {}) };
  rec.pieces = piecesOf(rec.pieces); rec.size = sizeOf(rec.size).id; rec.pic = picOf(rec.pic).id;

  /* ---- the play layer: full screen over the editor */
  const play = mk('div', 'pxplay'); play.hidden = true;
  const bar = mk('div', 'pxbar'), time = mk('span', 'pxtime', '0.0s'), msg = mk('span', 'pxmsg'), close = btn('pxclose', 'Stop');
  bar.append(time, msg, close);
  const stage = mk('div', 'pxstage'); play.append(bar, stage);
  const winDlg = mk('div', 'cwin'); winDlg.hidden = true;
  const wcard = mk('div', 'cwcard'), wt = mk('h2', null, 'Picture complete!'), wp = mk('p'), wb = mk('div', 'cwbtns');
  const again = btn('cwb main', 'Play again'), back = btn('cwb', 'Back to editing');
  wb.append(again, back); wcard.append(wt, wp, wb); winDlg.appendChild(wcard); play.appendChild(winDlg);
  let verifying = false;
  const endRun = () => { if (run) { run.stop(); run = null; } };
  const startRun = () => {
    endRun(); winDlg.hidden = true; time.textContent = '0.0s'; msg.textContent = verifying ? 'Solve it to publish' : '';
    run = playPictured(stage, rec, {
      onStart: () => { msg.textContent = verifying ? 'Solve it to publish' : 'Drag the pieces back into the frame'; },
      onTick: ms => { time.textContent = (ms / 1000).toFixed(1) + 's'; },
      onWin: (ms, peeks) => {
        const secs = (ms / 1000).toFixed(2);
        if (verifying) { verifying = false; closePlay(); askName(); return; }
        wp.textContent = rec.pieces + ' pieces in ' + secs + 's' + peekNote(peeks) + '.'; winDlg.hidden = false;
      },
      onFail: m => { msg.textContent = m; }
    });
  };
  const openPlay = () => { play.hidden = false; createView.classList.add('pxplaying'); startRun(); };
  const closePlay = () => { endRun(); play.hidden = true; winDlg.hidden = true; createView.classList.remove('pxplaying'); };
  again.addEventListener('click', startRun);
  back.addEventListener('click', closePlay);
  close.addEventListener('click', () => { if (verifying) { verifying = false; toast('Not published. Solve your puzzle to publish it.'); } closePlay(); });
  keyFn = e => { if (e.key === 'Escape' && !play.hidden && !pub) close.click(); };
  addEventListener('keydown', keyFn);

  if (pub) {                                                                     // a published puzzle: just play it
    createView.classList.add('playonly'); close.hidden = true; back.hidden = true;
    createView.appendChild(play); openPlay(); return;
  }

  /* ---- the editor */
  const wrap = mk('div', 'pxwrap');
  wrap.append(mk('h1', null, 'Make a Pictured puzzle'), mk('p', 'pxsub', 'Pick a picture, how many pieces it breaks into and how big it is. Players see it whole, watch it crack and fly apart, then put it back together.'));
  const prev = mk('div', 'pxprev'), pic = mk('div', 'pxpic'); prev.appendChild(pic);
  const note = mk('small', 'pxnote', 'Preview of the play area. The cracks are different every time it\u2019s played.');
  const save = () => {
    if (!shared.curDraft.id) { shared.curDraft.id = newDraftId(); try { history.replaceState(null, '', '#edit-' + shared.curDraft.id); } catch (e) {} }
    rec.id = shared.curDraft.id; rec.updated = Date.now();
    const { name, ...draft } = rec; saveDraft(draft);                               // the name belongs to the published copy
  };
  const drawPrev = () => {
    const f = sizeOf(rec.size).f, a = 3 / 4, pw = Math.min(f, a * f * PW / PH * .75, 1 - 16 / 360), ph = pw * PH / PW / a;   // the same rule as the game, in a 4 : 3 frame
    pic.style.width = pw * 100 + '%'; pic.style.height = ph * 100 + '%'; pic.style.left = (1 - pw) * 50 + '%'; pic.style.top = (1 - ph) * 50 + '%';
    pic.innerHTML = picturedSvg(rec, 'cr');                                       // built from the gallery and a clamped number
  };
  const sec = title => { const h = mk('h2', 'pxh', title); wrap.appendChild(h); return h; };
  wrap.append(prev, note);
  sec('Picture');
  const pics = mk('div', 'pxpics'), picBtns = [];
  PICTURES.forEach(p => {
    const locked = p.premium && !hasPremium() && rec.pic !== p.id;               // premium pictures: Premium players only (a draft that already has one keeps it)
    const b = btn('pxpbtn' + (p.premium ? ' prem' : '') + (locked ? ' lock' : '')), im = mk('img'); im.src = p.src; im.alt = ''; b.append(im, mk('span', null, p.name));
    if (p.premium) { const tag = mk('em', 'pxprem'); tag.innerHTML = (locked ? '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>' : '') + 'Premium'; b.appendChild(tag); }   // static trusted markup
    b.setAttribute('aria-label', p.name + (p.premium ? ' (Premium' + (locked ? ', locked)' : ')') : ''));
    b.addEventListener('click', () => {
      if (locked) { toast(p.name + ' is a Premium picture. Get Premium to use it in your puzzles.'); return; }
      rec.pic = p.id; mark(); drawPrev(); save();
    });
    picBtns.push([p.id, b]); pics.appendChild(b);
  });
  wrap.appendChild(pics);
  const ph = sec('Pieces '), pv = mk('b', null, String(rec.pieces)); ph.appendChild(pv);
  const range = mk('input', 'pxrange'); range.type = 'range'; range.min = PIECES.min; range.max = PIECES.max; range.step = 1; range.value = rec.pieces; range.setAttribute('aria-label', 'Number of pieces');
  const rl = mk('div', 'pxrl'); rl.append(mk('span', null, PIECES.min + ' \u00b7 easy'), mk('span', null, PIECES.max + ' \u00b7 hard'));
  range.addEventListener('input', () => { rec.pieces = piecesOf(range.value); pv.textContent = String(rec.pieces); drawPrev(); });
  range.addEventListener('change', save);
  wrap.append(range, rl);
  sec('Picture size');
  const sizes = mk('div', 'pxsizes'), sizeBtns = [];
  PIC_SIZES.forEach(s => {
    const b = btn('pxsbtn'), ic = mk('span', 'pxsic'), inner = mk('i'); inner.style.width = inner.style.height = Math.round(s.f * 100) + '%'; ic.appendChild(inner);
    b.append(ic, mk('span', null, s.name));
    b.addEventListener('click', () => { rec.size = s.id; mark(); drawPrev(); save(); });
    sizeBtns.push([s.id, b]); sizes.appendChild(b);
  });
  wrap.appendChild(sizes);
  const mark = () => {
    picBtns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec.pic); b.setAttribute('aria-pressed', String(id === rec.pic)); });
    sizeBtns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec.size); b.setAttribute('aria-pressed', String(id === rec.size)); });
  };
  const btns = mk('div', 'pxbtns'), test = btn('pxgo', 'Test play'), pubBtn = btn('pxgo main', 'Publish');
  btns.append(test, pubBtn); wrap.appendChild(btns);
  test.addEventListener('click', () => { verifying = false; openPlay(); });

  /* ---- publishing: solve it once, then name it (same checks as the level creator: pubname.js) */
  const ask = mk('div', 'cwin cdlg'); ask.hidden = true;
  const acard = mk('div', 'cwcard'), ab = mk('div', 'cwbtns'), aPlay = btn('cwb main', 'Play'), aCancel = btn('cwb', 'Cancel');
  ab.append(aPlay, aCancel); acard.append(mk('h2', null, 'One more step'), mk('p', null, 'You have to solve your puzzle before it can be published. Put the picture back together to publish it.'), ab); ask.appendChild(acard);
  aCancel.addEventListener('click', () => { ask.hidden = true; });
  aPlay.addEventListener('click', () => { ask.hidden = true; save(); verifying = true; openPlay(); });
  pubBtn.addEventListener('click', () => { ask.hidden = false; });
  const nameDlg = mk('div', 'cwin cdlg'); nameDlg.hidden = true;
  const ncard = mk('div', 'cwcard'), ninput = mk('input', 'cname'), nrow = mk('div', 'cnrow'), nstat = mk('span', 'cnstat'), nerr = mk('div', 'cerr'), nb = mk('div', 'cwbtns');
  ninput.type = 'text'; ninput.maxLength = 30; ninput.placeholder = 'e.g. Broken Barn'; ninput.setAttribute('aria-label', 'Minigame name'); ninput.autocomplete = 'off';
  nstat.setAttribute('role', 'img'); nrow.append(ninput, nstat);
  const nok = btn('cwb main', 'Publish'), ncancel = btn('cwb', 'Don\u2019t publish'); nb.append(nok, ncancel);
  ncard.append(mk('h2', null, 'Name your minigame'), mk('p', null, 'This is the name players will see when it comes up in the swipe feed.'), nrow, nerr, nb); nameDlg.appendChild(ncard);
  let seq = 0, timer = 0, okName = null;
  const setStat = (st, m) => {
    nstat.className = 'cnstat' + (st ? ' ' + st : '');
    nstat.innerHTML = st === 'ok' ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : st === 'bad' ? '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>' : '';   // static trusted markup
    nstat.setAttribute('aria-label', st === 'ok' ? 'Name is OK' : st === 'bad' ? 'Name not allowed' : st === 'busy' ? 'Checking name' : '');
    nerr.textContent = m || '';
  };
  const check = async () => {
    const my = ++seq, v = ninput.value.trim(); okName = null; nok.disabled = true; setStat('busy');
    const m = await nameProblem(v, rec.id);
    if (my !== seq) return;
    if (m) setStat('bad', m); else { okName = v; setStat('ok'); nok.disabled = false; }
  };
  ninput.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') submit(); });
  ninput.addEventListener('input', () => { clearTimeout(timer); ++seq; okName = null; nok.disabled = true; setStat('busy'); timer = setTimeout(check, 300); });
  const submit = () => {
    const v = ninput.value.trim(); if (nok.disabled || okName !== v) return;
    save(); const { name, ...draft } = rec; savePub({ ...draft, name: v }); nameDlg.hidden = true;
    toast('Published as \u201c' + v + '\u201d! It\u2019s in the swipe feed and on your home screen.');
  };
  nok.addEventListener('click', submit);
  ncancel.addEventListener('click', () => { nameDlg.hidden = true; toast('Not published. Your puzzle is unchanged.'); });
  const askName = () => {
    const old = getPubs().find(x => x.id === rec.id);
    let n = getPubs().length + 1, def = old ? old.name : 'My puzzle ' + n;
    while (!old && getPubs().some(x => x.name.toLowerCase() === def.toLowerCase())) def = 'My puzzle ' + (++n);
    ninput.value = def; nameDlg.hidden = false; check(); setTimeout(() => { ninput.focus(); ninput.select(); }, 50);
  };

  mark(); drawPrev();
  createView.append(wrap, play, ask, nameDlg);
}
