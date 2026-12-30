// The picture chooser shared by the Pictured creator (the picture to break) and the Sticker Spot creator (the background):
// the gallery, or (Premium, server mode) up to 3 web pictures found with the search box above it: while a search runs
// the gallery's spot shows a loading indicator; a blank search box shows the gallery again. Premium pictures are locked
// on the free plan (a draft that already has one keeps it).
// pictureGallery({ rec, wrap, what, changed() }) adds it to wrap and writes rec.pic and rec.picBy (a web picture's credit);
// what: 'puzzles' or 'games', for the locked pictures' message. extra: more pictures, put first (scenery.js spotScenes).
import { mk } from '../feed.js';
import { toast } from '../home/helpers.js';
import { hasPremium } from '../home/looks.js';
import { pbtn } from './puzzshell.js';
import { PICTURES, isWebPic } from './pictured/engine.js';
import { LOCK, searchRow, webCard } from './search.js';

export function pictureGallery({ rec, wrap, what, changed, extra = [] }) {
  const pics = mk('div', 'pxpics');
  const mark = () => pics.querySelectorAll('.pxpbtn').forEach(b => { b.classList.toggle('sel', b.dataset.id === rec.pic); b.setAttribute('aria-pressed', String(b.dataset.id === rec.pic)); });
  const set = (id, by) => { rec.pic = id; if (by) rec.picBy = by; else delete rec.picBy; mark(); changed(); };
  // a searched picture deleted (search.js): if it was this one's, back to the first gallery picture
  const del = { draft: () => rec.id, done: id => { if (rec.pic === id) set(PICTURES[0].id); } };
  const showGallery = () => {
    pics.className = 'pxpics sqgrid'; pics.textContent = '';
    if (isWebPic(rec.pic)) pics.appendChild(webCard(rec.pic, 'Your web picture', rec.picBy || '', set, del));   // the one picked from a search, kept first
    [...extra, ...PICTURES].forEach(p => {
      const locked = p.premium && !hasPremium() && rec.pic !== p.id;
      const b = pbtn('pxpbtn' + (p.premium ? ' prem' : '') + (locked ? ' lock' : '')), im = mk('img'); im.src = p.src; im.alt = ''; b.dataset.id = p.id; b.append(im, mk('span', null, p.name));
      if (p.premium) { const tag = mk('em', 'pxprem'); tag.innerHTML = (locked ? LOCK : '') + 'Premium'; b.appendChild(tag); }   // static trusted markup
      b.setAttribute('aria-label', p.name + (p.premium ? ' (Premium' + (locked ? ', locked)' : ')') : ''));
      b.addEventListener('click', () => {
        if (locked) { toast(p.name + ' is a Premium picture. Get Premium to use it in your ' + what + '.'); return; }
        set(p.id);
      });
      pics.appendChild(b);
    });
    mark();
  };
  const row = searchRow({ pics, base: 'pxpics sqgrid', showGallery, pick: set, after: mark, del });
  if (row) wrap.appendChild(row);
  wrap.appendChild(pics);
  showGallery();
}
