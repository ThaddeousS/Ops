// The Pictured creator (view 'pictured', #build-pictured / #edit-<id>; a published one, #game-<id>, just plays).
// Pick a picture, how many pieces it breaks into and how big it's drawn; Test play; Publish after solving it once.
// Saved as a draft on every change: { id, mode: 'pictured', pic, pieces, size, updated, level: [], player: {} }
// (the empty level and player keep the record valid for the shared storage checks in storage.js).
import { shared } from '../../store/state.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn as btn } from '../puzzshell.js';
import { PICTURES, PIECES, PIC_SIZES, PW, PH, picOf, piecesOf, picturedSvg, playPictured, sizeOf } from './engine.js';
import { pictureGallery } from '../gallery.js';

export const stopPictured = () => stopShell();

export function startPictured() {
  stopShell();
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = { mode: 'pictured', pic: PICTURES[0].id, pieces: PIECES.def, size: 'medium', level: [], player: {}, ...(pub || dr || {}) };
  rec.pieces = piecesOf(rec.pieces); rec.size = sizeOf(rec.size).id; rec.pic = picOf(rec.pic).id;
  const sh = puzzleShell({
    rec, play: playPictured, winTitle: 'Picture complete!', winText: ms => rec.pieces + ' pieces in ' + (ms / 1000).toFixed(2) + 's.',
    playMsg: () => 'Drag the pieces back into the frame',
    title: 'Make a Pictured puzzle', sub: 'Pick a picture, how many pieces it breaks into and how big it is. Players see it whole, watch it crack and fly apart, then put it back together.',
    askText: 'You have to solve your puzzle before it can be published. Put the picture back together to publish it.', namePh: 'e.g. Broken Barn'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, pic = mk('div', 'pxpic'); prev.appendChild(pic);
  const note = mk('small', 'pxnote', 'Preview of the play area. The cracks are different every time it\u2019s played.');
  const drawPrev = () => {
    const f = sizeOf(rec.size).f, a = 3 / 4, pw = Math.min(f, a * f * PW / PH * .75, 1 - 16 / 360), ph = pw * PH / PW / a;   // the same rule as the game, in a 4 : 3 frame
    pic.style.width = pw * 100 + '%'; pic.style.height = ph * 100 + '%'; pic.style.left = (1 - pw) * 50 + '%'; pic.style.top = (1 - ph) * 50 + '%';
    pic.innerHTML = picturedSvg(rec, 'cr');                                       // built from the gallery and a clamped number
  };
  wrap.append(prev, note);
  sec('Picture');
  pictureGallery({ rec, wrap, what: 'puzzles', changed: () => { drawPrev(); save(); } });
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
    sizeBtns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec.size); b.setAttribute('aria-pressed', String(id === rec.size)); });
  };
  mark(); drawPrev();
  sh.finish(drawPrev);
}
