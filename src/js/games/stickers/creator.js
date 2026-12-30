// The Sticker Spot creator (view 'stickers', #build-stickers / #edit-<id>; a published one, #game-<id>, just plays), on
// the puzzle page (puzzshell.js): the preview is the editor (drag a sticker to place it, or focus it and use the arrow
// keys; a tap opens the menu of stickers), how many there are, which ones, the background (games/gallery.js) and Use
// Images (games/faces.js: a picture on a sticker). It can't be failed, so publishing needs one finished run.
import { shared } from '../../store/state.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { pictureGallery } from '../gallery.js';
import { spotScenes } from '../scenery.js';
import { symbolMenu } from '../symbols.js';
import { symOf } from '../pairs/logic.js';
import { isWebPic, picOf } from '../pictured/engine.js';
import { overText, playStickers, stickerImg, stickerSvg, symSticker, tidyStickers } from './engine.js';
import { COUNT, MAX_PTS, SIZE, SYMS, fitX, fitY, freeSpot, mix, newStickers, scatter } from './logic.js';

export const stopStickers = () => stopShell('skview');

export function startStickers() {
  stopStickers();
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyStickers({ mode: 'stickers', pic: 'bedroom', level: newStickers(COUNT.def), player: {}, ...(pub || dr || {}) });
  let spot = 0;
  const sh = puzzleShell({
    rec, cls: 'skview', startText: '0 pts', anyRun: true,
    play: (stage, r, cbs) => playStickers(stage, r, {
      onStart: cbs.onStart, onScore: n => cbs.onScore(n + ' pts'), onFail: cbs.onFail, onCount: () => cbs.onFail('Here\u2019s where they were'),
      onPlaced: (k, n) => { if (k) cbs.onFail(k < n ? k + ' of ' + n + ' placed' : 'Move any you\u2019re unsure of, then tap Done'); },
      onOver: (n, s) => { spot = s; cbs.onWin(n); }
    }),
    winTitle: n => n + ' points', winText: n => overText(rec, n, spot),
    playMsg: () => 'Drag the stickers back',
    title: 'Make a Sticker Spot game', sub: 'Choose a background and put stickers on it. Players get 5 seconds to look before the stickers fade away, then drag each one back to where they remember it. The closer they get, the more it scores: up to ' + MAX_PTS + ' points a sticker.',
    askText: 'Play your game once before it goes live. Any score will do.', notPub: 'Not published. Play it once to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Where Was Fox?', defName: 'My stickers'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, name = k => 'Sticker ' + (k + 1);

  /* ---- the editor: the background with a button per sticker on it */
  const img = mk('img', 'skbg'), spots = mk('div', 'skspots'); img.alt = ''; prev.append(img, spots);
  const drawBg = () => { const p = picOf(rec.pic); if (isWebPic(rec.pic)) img.crossOrigin = 'anonymous'; else img.removeAttribute('crossorigin'); img.src = p.src; };
  const drawPrev = () => {
    spots.textContent = '';
    rec.level.forEach((_, k) => {
      const b = pbtn('skone'); b.innerHTML = stickerSvg(rec, k, 'se' + k); b.style.width = SIZE * 100 + '%';   // from the tables and the gallery
      b.setAttribute('aria-label', name(k) + ', ' + symOf(rec.level[k].s).name + '. Drag or use the arrow keys to move it, press to change it');
      const at = () => { b.style.left = rec.level[k].x * 100 + '%'; b.style.top = rec.level[k].y * 100 + '%'; };
      const move = (x, y) => { rec.level[k].x = fitX(x); rec.level[k].y = fitY(y); at(); };
      let d = null, moved = false;
      b.addEventListener('pointerdown', e => { if (d || e.button) return; const o = rec.level[k]; d = { id: e.pointerId, px: e.clientX, py: e.clientY, x: o.x, y: o.y }; moved = false; try { b.setPointerCapture(e.pointerId); } catch (err) {} });
      b.addEventListener('pointermove', e => {
        if (!d || e.pointerId !== d.id) return;
        const dx = e.clientX - d.px, dy = e.clientY - d.py; if (!moved && Math.hypot(dx, dy) < 5) return;
        moved = true; b.classList.add('drag'); move(d.x + dx / spots.clientWidth, d.y + dy / spots.clientHeight);
      });
      const up = e => { if (!d || e.pointerId !== d.id) return; d = null; b.classList.remove('drag'); if (moved) save(); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
      b.addEventListener('click', e => { if (moved && e.detail) { moved = false; return; } menu.open(k); });   // a tap or Enter, not the end of a drag
      b.addEventListener('keydown', e => {
        const s = e.shiftKey ? .05 : .01, v = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (!v) return;
        e.preventDefault(); e.stopPropagation(); move(rec.level[k].x + v[0], rec.level[k].y + v[1]); save();
      });
      at(); spots.appendChild(b);
    });
  };
  wrap.append(prev, mk('small', 'pxnote', 'Drag the stickers to where you want them. Tap one to change it.'));

  /* ---- how many: `all` keeps the ones slid away, so sliding back up brings them back where they were */
  const all = rec.level.slice();
  mix(SYMS.filter(s => !rec.level.some(o => o.s === s.id))).forEach(s => { if (all.length < COUNT.max) all.push({ kind: 'sticker', s: s.id, ...freeSpot(all) }); });
  const keep = () => all.splice(0, rec.level.length, ...rec.level);               // tidyStickers makes new objects: take over what's changed
  const ph = sec('Stickers '), pv = mk('b'); ph.appendChild(pv);
  const r = mk('input', 'pxrange'); r.type = 'range'; r.min = COUNT.min; r.max = COUNT.max; r.step = 1; r.value = rec.level.length; r.setAttribute('aria-label', 'Number of stickers');
  const rl = mk('div', 'pxrl'); rl.append(mk('span', null, COUNT.min + ' \u00b7 easy'), mk('span', null, COUNT.max + ' \u00b7 hard'));
  const redraw = () => { pv.textContent = String(rec.level.length); slots(); drawPrev(); };
  r.addEventListener('input', () => { keep(); rec.level = all.slice(0, +r.value); redraw(); faces.refresh(); });
  r.addEventListener('change', save);
  const sg = mk('div', 'prsyms');
  const slots = () => {
    sg.textContent = '';
    rec.level.forEach((o, k) => {
      const b = pbtn('pxsbtn prslot'), ic = mk('span', 'prsic'); ic.innerHTML = stickerSvg(rec, k, 'ss' + k);
      b.append(ic, mk('span', null, stickerImg(rec, k) ? 'Picture' : symOf(o.s).name)); b.setAttribute('aria-label', name(k) + ': ' + symOf(o.s).name + '. Change it');
      b.addEventListener('click', () => menu.open(k)); sg.appendChild(b);
    });
  };
  const spread = pbtn('pxgo skmix', 'Shuffle positions');
  spread.addEventListener('click', () => { rec.level = scatter(rec.level); drawPrev(); save(); });
  wrap.append(r, rl, sg, mk('small', 'pxnote', 'Tap a sticker to swap it for another.'), spread);
  const menu = symbolMenu({
    title: k => 'Choose sticker ' + (k + 1), name, level: () => rec.level, icon: symSticker,
    pick: (k, s) => {                                                            // a sticker that's already out: the two swap
      keep(); const j = all.findIndex(o => o.s === s); if (j >= 0) all[j].s = all[k].s; all[k].s = s; rec.level = all.slice(0, rec.level.length);
      delete rec['img' + k]; delete rec['imgBy' + k];                              // the symbol picked shows, not the picture it had
      redraw(); faces.refresh(); save();
    }
  });

  sec('Background');
  pictureGallery({ rec, wrap, what: 'games', extra: spotScenes(), changed: () => { drawBg(); save(); } });

  /* ---- Use Images (Premium): a picture on a sticker in place of its symbol (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, into: [[sg.nextSibling]], max: COUNT.max, count: () => rec.level.length, name, colour: () => '#ffffff',
    title: k => 'Picture for sticker ' + (k + 1),
    note: 'Tap a sticker to put a picture on it. Stickers with the same picture can go in each other\u2019s places.',
    lockMsg: 'Picture stickers are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyStickers, changed: () => { redraw(); save(); }
  });

  drawBg(); redraw();
  sh.finish();
}
