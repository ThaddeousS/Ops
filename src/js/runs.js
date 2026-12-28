// "Watch runs" (#runs): a swipe feed of recorded runs, like the games feed. It cycles through public recordings and
// friends' ones (not private ones, and not your own), newest first, a page at a time from GET /api/recordings/feed.
// A video is fetched when its slide comes into view (and the next one ahead of time); ones far behind are let go.
import { shared } from './store/state.js';
import { GAMES } from './games/index.js';
import { ago, mk } from './feed.js';
import { gameIcon } from './games/icons.js';
import { apiBlob, api, getAccount } from './store/store.js';
import { reportRun } from './recorder.js';
import { isOnlineNow } from './social.js';
import { show } from './view.js';

export const runsEl = document.getElementById('runs');
const PAGE = 8;
let slides = [], cur = null, gen = 0, loading = false, done = false, io = null, last = null, muted = false;

const gameOf = name => GAMES.find(d => d.name === name);
const grad = name => { const d = gameOf(name); return d ? `linear-gradient(160deg,${d.c1},${d.c2})` : 'linear-gradient(160deg,#0f3a5c,#2f8f5b)'; };
const clock = s => (s / 60 | 0) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

export function openRuns() {
  closeRuns();
  const mine = ++gen;
  io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && e.intersectionRatio >= .6) activate(slides.find(s => s.el === e.target)); }), { root: runsEl, threshold: [.6] });
  runsEl.scrollTop = 0;
  more(mine);
}
export function closeRuns() {
  gen++;
  if (io) io.disconnect();
  slides.forEach(unload);
  slides = []; cur = null; loading = false; done = false; last = null; io = null;
  runsEl.textContent = '';
}

async function more(mine) {
  if (loading || done) return;
  loading = true;
  let list;
  try { list = (await api('GET', '/recordings/feed?limit=' + PAGE + (last ? '&before=' + last : ''))).recordings; }
  catch (e) {
    if (mine !== gen) return;
    loading = false;
    if (!slides.length) note('Can\u2019t load runs', 'The server can\u2019t be reached right now. Try again in a moment.', 'Try again', () => openRuns());
    return;
  }
  if (mine !== gen) return;
  loading = false;
  list.forEach(addSlide);
  if (list.length) last = list[list.length - 1].created;
  if (list.length < PAGE) {
    done = true;
    if (!slides.length) note('No runs to watch yet', 'Runs your friends share, and public runs from anyone, show up here. Film your own with Recorded play on any game.', 'Play games', () => show('feed'));
    else note('You\u2019re all caught up', 'That\u2019s every run shared with you. Film your own with Recorded play on any game.', 'Play games', () => show('feed'));
  }
}

function note(title, text, btn, fn) {                 // a slide with a message (empty feed, end of the feed, an error)
  const el = mk('section', 'slide'), card = mk('div', 'card runcard runnote');
  const b = mk('button', 'cta', btn); b.type = 'button'; b.addEventListener('click', fn);
  card.append(mk('h2', null, title), mk('p', null, text), b);
  el.appendChild(card); runsEl.appendChild(el);
  const S = { el, note: true };
  slides.push(S); io.observe(el);
}

function addSlide(rec) {
  const el = mk('section', 'slide'), card = mk('div', 'card runcard');
  card.style.background = grad(rec.game);
  const v = document.createElement('video');
  v.className = 'runvid'; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
  const status = mk('div', 'runstatus', 'Loading\u2026');
  const paused = mk('div', 'runpaused hide'); paused.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';   // static trusted markup
  const sound = mk('button', 'runsound hide', 'Tap for sound'); sound.type = 'button';
  // who and what: the player (a link to their profile if they're a friend), the game, score and when
  const top = mk('div', 'runtop'), who = mk(rec.by.friend ? 'button' : 'div', 'runwho');
  const av = mk('div', 'runav', rec.by.username[0].toUpperCase()); av.style.background = rec.by.color;
  const nm = mk('div', 'runname'); nm.append(mk('b', null, rec.by.username), mk('small', null, rec.by.friend ? (isOnlineNow(rec.by.lastSeen) ? 'Friend \u00b7 online' : 'Friend') : 'Public run'));
  who.append(av, nm);
  if (rec.by.friend) { who.type = 'button'; who.addEventListener('click', e => { e.stopPropagation(); show('player', rec.by.username); }); }
  top.appendChild(who);
  if (getAccount()) {                                   // report it (accounts only)
    const flag = mk('button', 'runflag'); flag.type = 'button'; flag.setAttribute('aria-label', 'Report this run');
    flag.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>';   // static trusted markup
    flag.addEventListener('click', async e => {
      e.stopPropagation(); v.pause();
      if (await reportRun(rec)) {                       // reported: stop showing it
        unload(S); S.reported = true;
        card.textContent = ''; card.classList.add('runnote');
        card.append(mk('h2', null, 'Reported'), mk('p', null, 'Thanks. This run is hidden for you, and it will be reviewed.'));
      } else if (cur === S) v.play().catch(() => {});
    });
    top.appendChild(flag);
  }
  const bottom = mk('div', 'runinfo'), th = mk('div', 'runico'); th.innerHTML = gameIcon(gameOf(rec.game));
  const txt = mk('div', 'runtxt'); txt.append(mk('b', null, rec.game), mk('small', null, [rec.score, clock(rec.duration), ago(rec.created)].filter(Boolean).join(' \u00b7 ')));
  bottom.append(th, txt);
  card.append(v, status, paused, sound, top, bottom);
  el.appendChild(card); runsEl.appendChild(el);
  const S = { el, rec, v, status, paused, sound, url: null, fetching: null, reported: false };
  card.addEventListener('click', () => {                // tap: pause / play
    if (!S.url) return;
    if (v.paused) { v.play().catch(() => {}); paused.classList.add('hide'); } else { v.pause(); paused.classList.remove('hide'); }
  });
  sound.addEventListener('click', e => { e.stopPropagation(); muted = false; v.muted = false; sound.classList.add('hide'); v.play().catch(() => {}); });
  // Chrome's recordings don't store their length: jump to the end once so the video knows it (and loops cleanly)
  v.addEventListener('loadedmetadata', () => {
    if (v.duration !== Infinity) return;
    v.currentTime = 1e7;
    v.addEventListener('timeupdate', function back() { v.removeEventListener('timeupdate', back); v.currentTime = 0; });
  });
  slides.push(S); io.observe(el);
}

function load(S) {                                     // fetch the video (once); resolves when it's ready to play
  if (!S || S.note || S.reported || S.url) return Promise.resolve();
  if (!S.fetching) {
    const mine = gen;
    S.fetching = apiBlob('/recordings/' + encodeURIComponent(S.rec.id) + '/video').then(blob => {
      if (mine !== gen || !S.el.isConnected) return;
      S.url = URL.createObjectURL(blob); S.v.src = S.url; S.status.classList.add('hide');
    }).catch(e => {
      S.fetching = null;
      S.status.textContent = e.status === 404 ? 'This run isn\u2019t available any more.' : 'Couldn\u2019t load this run.';
    });
  }
  return S.fetching;
}
function unload(S) {
  if (!S || S.note) return;
  S.v.pause();
  if (S.url) { S.v.removeAttribute('src'); S.v.load(); URL.revokeObjectURL(S.url); }
  S.url = null; S.fetching = null; S.status.textContent = 'Loading\u2026'; S.status.classList.remove('hide');
}

async function activate(S) {
  if (!S || cur === S) return;
  if (cur && !cur.note) { cur.v.pause(); }
  cur = S;
  const i = slides.indexOf(S);
  slides.forEach((x, k) => { if (Math.abs(k - i) > 2) unload(x); });   // keep only the ones near by
  if (i >= slides.length - 3) more(gen);
  load(slides[i + 1]);                                                // the next one, ahead of time
  if (S.note || S.reported) return;
  await load(S);
  if (cur !== S || !S.url) return;
  S.v.currentTime = 0; S.paused.classList.add('hide');
  S.v.muted = muted;
  try { await S.v.play(); }
  catch (e) {                                                         // sound needs a tap first on this browser: play muted
    if (cur !== S) return;
    muted = true; S.v.muted = true; S.sound.classList.remove('hide');
    S.v.play().catch(() => {});
  }
  if (muted) S.sound.classList.remove('hide');
}

function go(d) {
  const i = slides.indexOf(cur) + d;
  if (i < 0 || i >= slides.length) return;
  runsEl.scrollTo({ top: i * runsEl.clientHeight, behavior: 'smooth' });
}
addEventListener('keydown', e => {
  if (shared.view !== 'runs' || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (k === 'ArrowDown' || k === 'PageDown' || k === 'j') { e.preventDefault(); go(1); }
  else if (k === 'ArrowUp' || k === 'PageUp' || k === 'k') { e.preventDefault(); go(-1); }
  else if (k === ' ' && cur && !cur.note && !(e.target.closest && e.target.closest('button'))) { e.preventDefault(); cur.el.querySelector('.card').click(); }
});
let busy = false, lastWheel = 0;
runsEl.addEventListener('wheel', e => {
  e.preventDefault(); lastWheel = Date.now();
  if (busy || Math.abs(e.deltaY) < 8) return;
  busy = true; go(e.deltaY > 0 ? 1 : -1);
  const release = () => { if (Date.now() - lastWheel > 100) busy = false; else setTimeout(release, 60); };
  setTimeout(release, 550);
}, { passive: false });
