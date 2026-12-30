// "Use Images" (Premium), shared by the Match and Stack creators: a checkbox, then a row of slots (one per face or
// block colour in use; dashed when empty) that open a pop-out picture menu: the Premium web search (search.js), then
// the whole Pictured gallery with this slot's searched picture first as "Your web picture"; No picture, Cancel.
// The record keeps useImgs and img<k> (a gallery id or a web picture's id) with imgBy<k> (a web picture's credit),
// plain fields so cleanRec keeps them and the server's pictureUsed finds them.
// imageFaces({ rec, wrap, max, count(), name(k), colour(k), title(k), show(k) (optional: leave slot k out when false), note, lockMsg, tidy(rec), changed(), into }) adds the
// checkbox and the slots to the section whose look they change, and the menu to the page; returns { refresh() } (call it when count() changes).
// into: [[el, only(k)], ...]: right after el, with just the slots only(k) allows (all without it); a creator with a section for the right
// kind and one for the wrong kinds gives both, and their checkboxes move together. Without into: at the end of wrap, so in its last section.
import { mk } from '../feed.js';
import { toast } from '../home/helpers.js';
import { hasPremium } from '../home/looks.js';
import { createView } from '../view.js';
import { pbtn } from './puzzshell.js';
import { PICTURES, isWebPic, picOf } from './pictured/engine.js';
import { tileGrid } from './tiles.js';
import { LOCK, searchRow, webCard } from './search.js';

export function imageFaces(o) {
  const rec = o.rec;
  const locked = !hasPremium() && !rec.useImgs;                                  // a draft that already uses them keeps them
  const places = (o.into || [[o.wrap.lastChild]]).map(([after, only]) => {
    const opt = mk('label', 'mtuse' + (locked ? ' lock' : '')), cb = mk('input'), tag = mk('em', 'pxprem');
    cb.type = 'checkbox'; tag.innerHTML = (locked ? LOCK : '') + 'Premium';        // static trusted markup
    opt.append(cb, mk('span', null, 'Use Images'), tag);
    const imgSec = mk('div', 'mtimgs'), sw = mk('div', 'mtslots');
    imgSec.append(mk('p', 'pxnote', o.note), sw);
    cb.addEventListener('click', e => {
      if (locked) { e.preventDefault(); toast(o.lockMsg); return; }
      rec.useImgs = cb.checked; changed();
    });
    after.after(opt, imgSec);
    return { opt, cb, imgSec, sw, only };
  });
  const changed = () => { o.tidy(rec); slots(); o.changed(); };
  const imgOf = k => rec.useImgs && rec['img' + k] ? rec['img' + k] : null;
  const slots = () => places.forEach(({ opt, cb, imgSec, sw, only }) => {          // one slot per face in use: empty (dashed) or its picture
    sw.textContent = '';
    for (let k = 0; k < o.count(); k++) {
      if (only && !only(k)) continue;
      if (o.show && !o.show(k)) continue;                                         // Brick Buster: only the colours on the wall
      const id = imgOf(k), b = pbtn('mtslot' + (id ? ' set' : '')), ic = mk('span', 'mtsic');
      ic.style.borderColor = o.colour(k);
      if (id) { const im = mk('img'); if (isWebPic(id)) im.crossOrigin = 'anonymous'; im.src = picOf(id).src; im.alt = ''; ic.appendChild(im); }
      b.append(ic, mk('span', null, o.name(k))); b.setAttribute('aria-label', o.name(k) + ' picture: ' + (id ? picOf(id).name : 'none'));
      const kk = k; b.addEventListener('click', () => openMenu(kk));
      sw.appendChild(b);
    }
    cb.checked = !!rec.useImgs; opt.hidden = !!only && !sw.firstChild;              // nothing of its kind: Shell Game without wrong objects
    imgSec.hidden = !rec.useImgs || opt.hidden;
  });
  // the pop-out picture menu
  const menu = mk('div', 'cwin cdlg mtmenu'); menu.hidden = true;
  const mcard = mk('div', 'cwcard'), mh = mk('h2'), mgrid = mk('div', 'mtmgrid'), mb = mk('div', 'cwbtns'), mnone = pbtn('cwb', 'No picture'), mclose = pbtn('cwb', 'Cancel');
  let cur = 0;
  const setImg = (id, by) => { if (id) rec['img' + cur] = id; else delete rec['img' + cur]; if (by) rec['imgBy' + cur] = by; else delete rec['imgBy' + cur]; menu.hidden = true; changed(); };
  // a searched picture deleted (search.js): off every slot that had it
  const del = { draft: () => rec.id, done: id => {
    let hit = false;
    for (let k = 0; k < o.max; k++) if (rec['img' + k] === id) { delete rec['img' + k]; delete rec['imgBy' + k]; hit = true; }
    if (hit) { mnone.hidden = !rec['img' + cur]; changed(); }
  } };
  const markSel = () => mgrid.querySelectorAll('.pxpbtn').forEach(b => { const on = b.dataset.id === rec['img' + cur]; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', String(on)); });
  const showGallery = () => {
    const id = rec['img' + cur];
    mgrid.className = 'mtmgrid sqgrid'; mgrid.textContent = '';
    if (isWebPic(id)) mgrid.appendChild(webCard(id, 'Your web picture', rec['imgBy' + cur] || '', setImg, del));   // the one picked from a search, kept first
    PICTURES.forEach(p => {
      const b = pbtn('pxpbtn'), im = mk('img'); im.src = p.src; im.alt = ''; b.dataset.id = p.id; b.append(im, mk('span', null, p.name));
      b.addEventListener('click', () => setImg(p.id)); mgrid.appendChild(b);
    });
    markSel();
  };
  const srow = searchRow({ pics: mgrid, base: 'mtmgrid sqgrid', showGallery, pick: setImg, after: markSel, del });
  mb.append(mnone, mclose); mcard.append(mh); if (srow) mcard.append(srow); mcard.append(tileGrid(mgrid).arrows, mgrid, mb); menu.appendChild(mcard);
  const openMenu = k => {
    cur = k; mh.textContent = o.title(k);
    if (srow) srow.clear(); showGallery();
    mnone.hidden = !rec['img' + k]; menu.hidden = false; mgrid.scrollLeft = 0;
    const sel = mgrid.querySelector('.sel') || mgrid.firstChild; setTimeout(() => sel.focus(), 30);
  };
  mnone.addEventListener('click', () => setImg(null));
  mclose.addEventListener('click', () => { menu.hidden = true; });
  menu.addEventListener('click', e => { if (e.target === menu) menu.hidden = true; });
  menu.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); menu.hidden = true; } });
  createView.appendChild(menu);
  slots();
  return { refresh: slots };
}
