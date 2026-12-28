import { shared } from '../store/state.js';
import { mk } from '../feed.js';
import { gameIcon } from '../games/icons.js';
import { store, storeMode } from '../store/store.js';
import { cachedBoard } from '../social.js';
import { show } from '../view.js';

/* ---------------------------------------------------- home / profile page */
export const home = document.getElementById('home');
shared.view = '';
export const runsOf = d => store.get('runs:' + d.name) || 0;
export const bestOf = d => store.get(d.key || d.name);
export const hasPlayed = d => bestOf(d) != null || runsOf(d) > 0;
export const fmtScore = (d, v) => d.fmt ? d.fmt(v) : String(v);
export const grad = d => `linear-gradient(160deg,${d.c1},${d.c2})`;
export function rankOf(d) {                       // sample scores win ties, same as the leaderboard
  const b = bestOf(d); if (b == null) return null;
  if (storeMode() === 'server') { const data = cachedBoard(d.key || d.name); return data && data.you ? data.you.rank : null; }   // real rank (guests: where they would place)
  return d.board.filter(e => d.lower ? e.s <= b : e.s >= b).length + 1;
}
export function tile(d) {
  const b = mk('button', 'tile'); b.type = 'button';
  const th = mk('div', 'thumb'); th.innerHTML = gameIcon(d); th.style.background = grad(d);
  if (!hasPlayed(d)) th.prepend(mk('span', 'badge', 'NEW'));
  b.append(th, mk('div', 'tt', d.name), mk('div', 'tm', bestOf(d) != null ? 'Best ' + fmtScore(d, bestOf(d)) : 'Not played yet'));
  b.addEventListener('click', () => show('feed', d));
  return b;
}
/* sample friends and friend-made games (placeholders: real friends would need accounts) */
export const FRIENDS = [
  { n: 'NovaFox', c: '#e0457b', st: 'playing', g: 'Galaxy Glue' },   // g: a seeded game (games/seeded.json)
  { n: 'Mochi', c: '#2f8f5b', st: 'online' },
  { n: 'LunaByte', c: '#7b3fa0', st: 'online' },
  { n: 'Zed', c: '#1d7a8c', st: 'offline', ago: '2h ago' },
  { n: 'Ghosty', c: '#5b6bd0', st: 'offline', ago: '1d ago' }
];
const friendOf = n => FRIENDS.find(f => f.n === n);
export const avatar = (f, cls) => { const a = mk('div', cls, f.n[0]); a.style.background = f.c; return a; };
export function friendTile(d, f, score) {                 // a real game, with a friend's score on it
  const b = mk('button', 'tile'); b.type = 'button';
  const th = mk('div', 'thumb'); th.innerHTML = gameIcon(d); th.style.background = grad(d); th.appendChild(avatar(f, 'tav'));
  b.append(th, mk('div', 'tt', d.name), mk('div', 'tm', f.n + ' \u00b7 ' + fmtScore(d, score)));
  b.addEventListener('click', () => show('feed', d));
  return b;
}
export function madeTile(g) {                             // a game a sample friend made (a seeded game): plays it in the feed
  const b = mk('button', 'tile'); b.type = 'button';
  const th = mk('div', 'thumb'); th.innerHTML = gameIcon(g); th.style.background = `linear-gradient(160deg,${g.c1},${g.c2})`;
  th.appendChild(avatar(friendOf(g.by), 'tav'));
  b.append(th, mk('div', 'tt', g.name), mk('div', 'tm', 'by ' + g.by));
  b.addEventListener('click', () => show('feed', g));
  return b;
}
let toastEl, toastT = 0;
export function toast(msg) {
  if (!toastEl) { toastEl = mk('div', 'toast'); document.body.appendChild(toastEl); }
  toastEl.textContent = msg; toastEl.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 2600);
}
export function section(title, items, note) {
  const sec = mk('section', 'hsec'), head = mk('div', 'hrowhead'), row = mk('div', 'hrow'), arrows = mk('div', 'arrows');
  const l = mk('button', null, '\u2039'), r = mk('button', null, '\u203a');
  l.type = r.type = 'button'; l.setAttribute('aria-label', 'Scroll left'); r.setAttribute('aria-label', 'Scroll right');
  l.addEventListener('click', () => row.scrollBy({ left: -row.clientWidth * .8, behavior: 'smooth' }));
  r.addEventListener('click', () => row.scrollBy({ left: row.clientWidth * .8, behavior: 'smooth' }));
  const h2 = mk('h2', null, title); if (note) h2.appendChild(mk('small', 'hnote', note));
  arrows.append(l, r); head.append(h2, arrows);
  items.forEach(el => row.appendChild(el));
  sec.append(head, row);
  return sec;
}
