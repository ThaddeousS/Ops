// The Premium web picture search box (server mode), shared by the Pictured creator and the Match creator's face
// picture menu. While a search runs, the gallery's spot (`pics`) shows a loading indicator; then up to 3 found
// pictures (title and credit as text only) and Load more, which adds 3 new ones for the same words; a blank box shows the gallery again. Free accounts see it locked.
// Searched pictures can be deleted from their card (the x, then a second tap): DELETE /api/pictures/:id, which only the
// player who searched it may do, and only while no other saved record uses it (?draft= is the draft being edited).
import { mk } from '../feed.js';
import { toast } from '../home/helpers.js';
import { hasPremium } from '../home/looks.js';
import { api, apiSlow, getAccount, storeMode } from '../store/store.js';
import { webPicSrc } from './pictured/engine.js';

export const LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';   // static trusted markup
const btn = (cls, text) => { const b = mk('button', cls, text); b.type = 'button'; return b; };

// a searched picture as a card; pick(id, by) when tapped. del (accounts in server mode): { draft() -> the draft's id,
// done(id) once the server has deleted it } adds the delete button; the card is then wrapped (a button can't hold one)
export function webCard(id, title, by, pick, del) {
  const b = btn('pxpbtn web'), im = mk('img'); im.crossOrigin = 'anonymous'; im.src = webPicSrc(id); im.alt = ''; b.dataset.id = id;
  b.append(im, mk('span', null, title)); if (by) b.appendChild(mk('small', 'pxby', by));
  b.setAttribute('aria-label', title + (by ? ', ' + by : ''));
  b.addEventListener('click', () => pick(id, by));
  if (!del || storeMode() !== 'server' || !getAccount()) return b;
  const w = mk('div', 'pxwc'), x = btn('pxdel'), X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';   // static trusted markup
  let timer = 0;
  const disarm = () => { clearTimeout(timer); x.classList.remove('armed'); x.innerHTML = X; x.setAttribute('aria-label', 'Delete this picture'); };
  disarm();
  x.addEventListener('click', async e => {
    e.stopPropagation();
    if (!x.classList.contains('armed')) {                                          // first tap: ask
      x.classList.add('armed'); x.textContent = 'Delete?'; x.setAttribute('aria-label', 'Tap again to delete this picture');
      timer = setTimeout(disarm, 3000); return;
    }
    clearTimeout(timer); x.disabled = true;
    try { await api('DELETE', '/pictures/' + id + (del.draft() ? '?draft=' + encodeURIComponent(del.draft()) : '')); }
    catch (err) {
      if (err.status !== 404) {                                                    // 404: already gone, so it's deleted anyway
        x.disabled = false; disarm();
        toast(err.status === 409 || err.status === 403 ? err.message : 'Couldn\u2019t delete the picture. Try again in a minute.'); return;
      }
    }
    w.remove(); toast('Picture deleted.'); del.done(id);
  });
  w.append(b, x);
  return w;
}

// The search row, or null when there's no server. o: pics (the gallery's element), base (its class), showGallery(),
// pick(id, by), after() (once found cards are in place, e.g. to mark the selected one), del (see webCard).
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
  const box = mk('div', 'pxmorebox'), more = el => { box.replaceChildren(...(el ? [el] : [])); if (el && !box.isConnected) pics.after(box); };   // Load more, under the pictures
  const upsell = () => toast('Searching the web for pictures is a Premium feature.');
  if (!prem) { row.classList.add('lock'); q.readOnly = true; q.addEventListener('focus', () => q.blur()); }
  q.addEventListener('input', () => { if (!q.value.trim()) { seq++; more(); o.showGallery(); pics.scrollLeft = 0; } });   // blank: the gallery again (a search still running is ignored)
  const problem = err => err.status === 400 || err.status === 429 || err.status === 403 ? err.message : 'The picture search didn\u2019t work. Try again in a minute.';
  const credit = p => [p.credit, p.license].filter(Boolean).join(', ').replace(/[<>&"'`]/g, '').slice(0, 40);
  // up to 3 pictures as cards, once they have loaded; shown gets their ids; next: where Load more goes on (null: no more)
  const search = async (text, from, shown) => {
    const res = await apiSlow('POST', '/pictures/search', { q: text, from, shown }, 60000), found = res.pictures || [];
    shown.push(...found.map(p => p.id));
    const cards = found.map(p => webCard(p.id, p.title, credit(p), o.pick, o.del));
    await Promise.all(cards.map(c => { const im = c.querySelector('img'); return im.complete ? null : new Promise(r => { im.onload = im.onerror = r; setTimeout(r, 15000); }); }));
    return { cards, next: res.next };
  };
  // Load more, after the found pictures: 3 new ones for the same words, added after the ones already there
  const moreButton = (text, next, shown, my) => {
    const b = btn('pxmore', 'Load more');
    b.addEventListener('click', async () => {
      b.disabled = true; b.textContent = ''; b.append(mk('i', 'pxspin'), mk('span', null, 'Finding more pictures\u2026'));
      let r = null;
      try { r = await search(text, next, shown); } catch (err) { if (my === seq) toast(problem(err)); }
      if (my !== seq) return;                                                      // another search, or the gallery, took over
      b.disabled = false; b.textContent = 'Load more';
      if (!r) return;
      next = r.next;
      if (r.cards.length) {
        if (pics.classList.contains('pxmsgs')) { pics.className = base; pics.textContent = ''; }   // there were none so far
        pics.append(...r.cards); if (o.after) o.after();
        const first = r.cards[0]; (first.matches('button') ? first : first.querySelector('button')).focus({ preventScroll: true });
        r.cards[0].scrollIntoView({ inline: 'start', block: 'nearest' });          // the grid scrolls sideways to the new ones
      } else if (next != null) toast('None of those passed the safety check. Load more to look further.');
      if (next == null) b.replaceWith(mk('p', 'pxend', 'That\u2019s every picture for \u201c' + text + '\u201d.'));
    });
    return b;
  };
  row.addEventListener('submit', async e => {
    e.preventDefault();
    if (!prem) return upsell();
    const text = q.value.trim(); if (!text) { more(); o.showGallery(); return; }
    const my = ++seq; more();
    pics.className = base + ' pxloading'; pics.textContent = '';
    pics.append(mk('i', 'pxspin'), mk('p', null, 'Finding pictures and checking they\u2019re safe\u2026'));
    pics.setAttribute('aria-busy', 'true');
    const shown = [];
    let r;
    try { r = await search(text, 0, shown); }
    catch (err) { if (my === seq) { pics.removeAttribute('aria-busy'); message(problem(err), ' err'); } return; }
    if (my !== seq) return;
    pics.removeAttribute('aria-busy');
    if (r.cards.length) { pics.className = base; pics.textContent = ''; pics.append(...r.cards); if (o.after) o.after(); }
    else message('No pictures for \u201c' + text + '\u201d passed the safety check. Try other words.');
    if (r.next != null) more(moreButton(text, r.next, shown, my));
  });
  if (!prem) row.addEventListener('click', upsell);
  // clear(): an empty box (e.g. when a menu opens again)
  row.clear = () => { seq++; more(); q.value = ''; pics.removeAttribute('aria-busy'); };
  return row;
}
