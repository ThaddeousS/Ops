// The Match creator (view 'match', #build-match / #edit-<id>; a published one, #game-<id>, just plays). The same
// page as the Pictured creator (puzzshell.js): board columns and rows (2 to 10), faces per square (2 to 5) and the
// colour every square must show to win; Test play; Publish after solving it once. Saved as a draft on every change.
// Use Images (Premium): each face gets a picture from the Pictured gallery, picked in a pop-out menu from a row of
// slots under the goal colours; the goal button shows it too.
import { shared } from '../state.js';
import { mk } from '../feed.js';
import { toast } from '../home/helpers.js';
import { hasPremium } from '../home/looks.js';
import { createView } from '../view.js';
import { PICTURES, isWebPic, picOf } from '../pictured/engine.js';
import { LOCK, searchRow, webCard } from '../pictured/search.js';
import { getDrafts } from '../storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { BOARD, FACES, FACE_N, faceImg, faceSvg, goalText, matchSvg, playMatch, tidyMatch } from './engine.js';

export const stopMatch = () => stopShell('mtview');

export function startMatch() {
  stopShell('mtview');
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyMatch({ mode: 'match', cols: BOARD.def, rows: BOARD.def, faces: FACE_N.def, goal: FACES[0].id, level: [], player: {}, ...(pub || dr || {}) });
  const sh = puzzleShell({
    rec, cls: 'mtview', play: playMatch, winTitle: 'All matched!',
    winText: ms => rec.cols + ' \u00d7 ' + rec.rows + ' board in ' + (ms / 1000).toFixed(2) + 's.',
    playMsg: () => 'Tap the squares to make ' + goalText(rec),
    title: 'Make a Match puzzle', sub: 'Set the board size, how many faces each square has and the colour to match. Every tap turns a square to its next face; players win when every square shows your colour.',
    askText: 'You have to solve your puzzle before it can be published. Turn every square to the goal colour to publish it.', namePh: 'e.g. Red Alert'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, board = mk('div', 'mtprevsvg'); prev.appendChild(board);
  const drawPrev = () => { board.innerHTML = matchSvg(rec, 'cr'); };                // built from clamped numbers and the FACES table
  wrap.append(prev, mk('small', 'pxnote', 'Preview of the board. The squares are scrambled differently every time it\u2019s played.'));

  const slider = (title, label, key, lo, hi, easy, hard, after) => {
    const h = sec(title + ' '), v = mk('b', null, String(rec[key])); h.appendChild(v);
    const r = mk('input', 'pxrange'); r.type = 'range'; r.min = lo; r.max = hi; r.step = 1; r.value = rec[key]; r.setAttribute('aria-label', label);
    const rl = mk('div', 'pxrl'); rl.append(mk('span', null, lo + ' \u00b7 ' + easy), mk('span', null, hi + ' \u00b7 ' + hard));
    r.addEventListener('input', () => { rec[key] = +r.value; tidyMatch(rec); v.textContent = String(rec[key]); if (after) after(); drawPrev(); });
    r.addEventListener('change', save);
    wrap.append(r, rl);
  };
  slider('Columns', 'Board columns', 'cols', BOARD.min, BOARD.max, 'narrow', 'wide');
  slider('Rows', 'Board rows', 'rows', BOARD.min, BOARD.max, 'short', 'tall');
  slider('Faces per square', 'Faces per square', 'faces', FACE_N.min, FACE_N.max, 'easy', 'hard', () => { goals(); slots(); });
  sec('Colour to match');
  const gw = mk('div', 'mtgoals');
  const goals = () => {                                                          // one button per face in use (the goal moves to the first if its face is gone)
    gw.textContent = '';
    FACES.slice(0, rec.faces).forEach(f => {
      const b = pbtn('pxsbtn mtgoal' + (f.id === rec.goal ? ' sel' : '')), ic = mk('span', 'mtgic'); ic.innerHTML = faceSvg(f, faceImg(rec, FACES.indexOf(f)));   // from the FACES table and the gallery
      b.append(ic, mk('span', null, f.name)); b.setAttribute('aria-pressed', String(f.id === rec.goal));
      b.addEventListener('click', () => { rec.goal = f.id; goals(); drawPrev(); save(); });
      gw.appendChild(b);
    });
  };
  wrap.appendChild(gw);

  /* ---- Use Images (Premium): a picture per face */
  const locked = !hasPremium() && !rec.useImgs;                                  // a draft that already uses them keeps them
  const opt = mk('label', 'mtuse' + (locked ? ' lock' : '')), cb = mk('input'), tag = mk('em', 'pxprem');
  cb.type = 'checkbox'; cb.checked = rec.useImgs; tag.innerHTML = (locked ? LOCK : '') + 'Premium';   // static trusted markup
  opt.append(cb, mk('span', null, 'Use Images'), tag);
  const imgSec = mk('div', 'mtimgs'), sw = mk('div', 'mtslots');
  imgSec.append(mk('h2', 'pxh', 'Face pictures'), mk('p', 'pxnote', 'Tap a face to give it a picture. Each square shows its own part of it, so a board all on that face makes the whole picture.'), sw);
  const showImgs = () => { imgSec.hidden = !rec.useImgs; };
  cb.addEventListener('click', e => {
    if (locked) { e.preventDefault(); toast('Picture faces are a Premium feature. Get Premium to use them in your puzzles.'); return; }
    rec.useImgs = cb.checked; showImgs(); goals(); slots(); drawPrev(); save();
  });
  wrap.append(opt, imgSec);
  const slots = () => {                                                          // one slot per face in use: empty (dashed) or its picture
    sw.textContent = '';
    FACES.slice(0, rec.faces).forEach((f, k) => {
      const id = faceImg(rec, k), b = pbtn('mtslot' + (id ? ' set' : '')), ic = mk('span', 'mtsic');
      ic.style.borderColor = f.c;
      if (id) { const im = mk('img'); if (isWebPic(id)) im.crossOrigin = 'anonymous'; im.src = picOf(id).src; im.alt = ''; ic.appendChild(im); }
      b.append(ic, mk('span', null, f.name)); b.setAttribute('aria-label', f.name + ' face picture: ' + (id ? picOf(id).name : 'none'));
      b.addEventListener('click', () => openMenu(k));
      sw.appendChild(b);
    });
  };
  // the pop-out picture menu: the Premium web search (as in the Pictured creator), then the gallery or the found pictures
  const menu = mk('div', 'cwin cdlg mtmenu'); menu.hidden = true;
  const mcard = mk('div', 'cwcard'), mh = mk('h2'), mgrid = mk('div', 'mtmgrid'), mb = mk('div', 'cwbtns'), mnone = pbtn('cwb', 'No picture'), mclose = pbtn('cwb', 'Cancel');
  let menuFace = 0;
  const setImg = (id, by) => { if (id) rec['img' + menuFace] = id; else delete rec['img' + menuFace]; if (by) rec['imgBy' + menuFace] = by; else delete rec['imgBy' + menuFace]; tidyMatch(rec); menu.hidden = true; goals(); slots(); drawPrev(); save(); };
  // a searched picture deleted (search.js): off every face that had it
  const del = { draft: () => rec.id, done: id => {
    let hit = false;
    FACES.forEach((f, k) => { if (rec['img' + k] === id) { delete rec['img' + k]; delete rec['imgBy' + k]; hit = true; } });
    if (hit) { mnone.hidden = !rec['img' + menuFace]; goals(); slots(); drawPrev(); save(); }
  } };
  const markSel = () => mgrid.querySelectorAll('.pxpbtn').forEach(b => { const on = b.dataset.id === rec['img' + menuFace]; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', String(on)); });
  const showGallery = () => {
    const k = menuFace, cur = rec['img' + k];
    mgrid.className = 'mtmgrid'; mgrid.textContent = '';
    if (isWebPic(cur)) mgrid.appendChild(webCard(cur, 'Your web picture', rec['imgBy' + k] || '', setImg, del));   // the one picked from a search, kept first
    PICTURES.forEach(p => {
      const b = pbtn('pxpbtn'), im = mk('img'); im.src = p.src; im.alt = ''; b.dataset.id = p.id; b.append(im, mk('span', null, p.name));
      b.addEventListener('click', () => setImg(p.id)); mgrid.appendChild(b);
    });
    markSel();
  };
  const srow = searchRow({ pics: mgrid, base: 'mtmgrid', showGallery, pick: setImg, after: markSel, del });
  mb.append(mnone, mclose); mcard.append(mh); if (srow) mcard.append(srow); mcard.append(mgrid, mb); menu.appendChild(mcard);
  const openMenu = k => {
    menuFace = k; mh.textContent = 'Picture for the ' + FACES[k].name.toLowerCase() + ' face';
    if (srow) srow.clear(); showGallery();
    mnone.hidden = !rec['img' + k]; menu.hidden = false;
    const sel = mgrid.querySelector('.sel') || mgrid.firstChild; setTimeout(() => sel.focus(), 30);
  };
  mnone.addEventListener('click', () => setImg(null));
  mclose.addEventListener('click', () => { menu.hidden = true; });
  menu.addEventListener('click', e => { if (e.target === menu) menu.hidden = true; });
  menu.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); menu.hidden = true; } });

  goals(); slots(); showImgs(); drawPrev();
  sh.finish();
  createView.appendChild(menu);
}
