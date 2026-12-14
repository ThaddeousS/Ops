// The Premium web picture search box (server mode), shared by the Pictured creator and the Match creator's face
// picture menu. While a search runs, the gallery's spot (`pics`) shows a loading indicator; then up to 3 found
// pictures (title and credit as text only); a blank box shows the gallery again. Free accounts see it locked.
import { mk } from '../feed.js';
import { toast } from '../home/helpers.js';
import { hasPremium } from '../home/looks.js';
import { apiSlow, storeMode } from '../store.js';
import { webPicSrc } from './engine.js';

export const LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';   // static trusted markup
const btn = (cls, text) => { const b = mk('button', cls, text); b.type = 'button'; return b; };

// a searched picture as a card; pick(id, by) when tapped
export function webCard(id, title, by, pick) {
  const b = btn('pxpbtn web'), im = mk('img'); im.crossOrigin = 'anonymous'; im.src = webPicSrc(id); im.alt = ''; b.dataset.id = id;
  b.append(im, mk('span', null, title)); if (by) b.appendChild(mk('small', 'pxby', by));
  b.setAttribute('aria-label', title + (by ? ', ' + by : ''));
  b.addEventListener('click', () => pick(id, by));
  return b;
}

// The search row, or null when there's no server. o: pics (the gallery's element), base (its class), showGallery(),
// pick(id, by), after() (once found cards are in place, e.g. to mark the selected one).
export function searchRow(o) {
  if (storeMode() !== 'server') return null;                                     // the search needs the server (it fetches, checks and keeps the pictures)
  const { pics, base } = o;
  const message = (text, cls = '') => { pics.className = base + ' pxmsgs' + cls; pics.textContent = ''; pics.appendChild(mk('p', null, text)); };
  const row = mk('form', 'pxsearch'), q = mk('input', 'pxq'), go = btn('pxsgo', 'Search'), prem = hasPremium();
  row.setAttribute('role', 'search'); go.type = 'submit';
  q.type = 'search'; q.maxLength = 80; q.placeholder = 'Search the web for a picture'; q.setAttribute('aria-label', 'Search the web for a picture'); q.autocomplete = 'off'; q.enterKeyHint = 'search';
  q.addEventListener('keydown', e => { if (e.key !== 'Escape') e.stopPropagation(); });
  const tag = mk('em', 'pxprem'); tag.innerHTML = (prem ? '' : LOCK) + 'Premium';   // static trusted markup
  row.append(q, go, tag);
  let seq = 0;
  const upsell = () => toast('Searching the web for pictures is a Premium feature.');
  if (!prem) { row.classList.add('lock'); q.readOnly = true; q.addEventListener('focus', () => q.blur()); }
  q.addEventListener('input', () => { if (!q.value.trim()) { seq++; o.showGallery(); } });   // blank: the gallery again (a search still running is ignored)
  row.addEventListener('submit', async e => {
    e.preventDefault();
    if (!prem) return upsell();
    const text = q.value.trim(); if (!text) { o.showGallery(); return; }
    const my = ++seq;
    pics.className = base + ' pxloading'; pics.textContent = '';
    pics.append(mk('i', 'pxspin'), mk('p', null, 'Finding pictures and checking they\u2019re safe\u2026'));
    pics.setAttribute('aria-busy', 'true');
    let found;
    try { found = (await apiSlow('POST', '/pictures/search', { q: text }, 60000)).pictures || []; }
    catch (err) { if (my === seq) { pics.removeAttribute('aria-busy'); message(err.status === 400 || err.status === 429 || err.status === 403 ? err.message : 'The picture search didn\u2019t work. Try again in a minute.', ' err'); } return; }
    const credit = p => [p.credit, p.license].filter(Boolean).join(', ').replace(/[<>&"'`]/g, '').slice(0, 40);
    const cards = found.slice(0, 3).map(p => webCard(p.id, p.title, credit(p), o.pick));
    // wait until the pictures have loaded, then put them where the loading indicator is
    await Promise.all(cards.map(c => { const im = c.querySelector('img'); return im.complete ? null : new Promise(r => { im.onload = im.onerror = r; setTimeout(r, 15000); }); }));
    if (my !== seq) return;
    pics.removeAttribute('aria-busy');
    if (!cards.length) return message('No pictures for \u201c' + text + '\u201d passed the safety check. Try other words.');
    pics.className = base; pics.textContent = ''; cards.forEach(c => pics.appendChild(c)); if (o.after) o.after();
  });
  if (!prem) row.addEventListener('click', upsell);
  // clear(): an empty box (e.g. when a menu opens again)
  row.clear = () => { seq++; q.value = ''; pics.removeAttribute('aria-busy'); };
  return row;
}
