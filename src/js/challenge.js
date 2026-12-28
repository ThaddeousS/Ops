// Challenges between friends (server mode, accounts). A player who finishes a run with a score (a failed platformer
// or maze run has none) can send it from the feed's end card ("Challenge a friend") to friends; each friend finds it
// in the Challenges tab on their profile, and Play opens the game first in the feed in challenge mode (feed.js: the
// slide shows who to beat, a second leaderboard of friends only, and at the end either a celebration with "Send it
// back", or "Try again" / "Exit challenge"). A challenge lasts 48 hours from when it was sent; its card counts down. Server: /api/challenges (server/src/app.js, db.js).
import { shared } from './store/state.js';
import { getAccount, storeMode } from './store/store.js';
import { dropChallenge, getChallenges, getFriends, isOnlineNow, retryLoad, sendChallenge } from './social.js';
import { lookOf, paintAvatar, paintBadge, paintBg, premiumTag } from './home/looks.js';
import { avatar, toast } from './home/helpers.js';
import { challengeGame } from './games/published.js';
import { show } from './view.js';
import { playSfx } from './games/sfx.js';

const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (label, cls, fn) => { const b = mk('button', cls, label); b.type = 'button'; if (fn) b.addEventListener('click', e => { e.stopPropagation(); fn(b); }); return b; };
export const canChallenge = () => storeMode() === 'server' && !!getAccount();

// how a challenge's score reads: the game's own format for that board
export function boardFmt(def, board) {
  const m = def && (def.metrics || []).find(x => (x.key || def.name) === board) || def || {};
  return v => m.fmt ? m.fmt(v) : String(v);
}
// a friend's look on a card: background, badge ring, picture
function face(p, cls) {
  const av = avatar({ n: p.username, c: p.color }, cls);
  const look = lookOf(p.look, p.premium === true);
  paintBadge(av, look.badge); paintAvatar(av, p.avatar);
  return { av, look };
}
const nameEl = p => { const b = mk('b', null, p.username); return p.premium === true ? [b, premiumTag(true)] : [b]; };

function dialog(label) {
  const back = mk('div', 'lkdlg chdlg'), card = mk('div', 'cwcard chcard');
  back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true'); back.setAttribute('aria-label', label);
  back.appendChild(card); document.body.appendChild(back);
  const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const close = () => { removeEventListener('keydown', key, true); back.remove(); };
  addEventListener('keydown', key, true);
  back.addEventListener('pointerdown', e => { if (e.target === back) close(); });
  return { back, card, close };
}

// the friends list with a Challenge button on each card. c: {game, board, lower, score, label}
export function challengeFriends(c) {
  const d = dialog('Challenge a friend');
  const x = btn('\u00d7', 'chx', d.close); x.setAttribute('aria-label', 'Close');
  const list = mk('div', 'chlist');
  list.appendChild(mk('div', 'sempty', 'Loading friends\u2026'));
  d.card.append(x, mk('h2', null, 'Challenge a friend'), mk('p', null, 'Who can beat your ' + c.label + ' on ' + c.game + '?'), list);
  getFriends().then(f => {
    list.textContent = '';
    if (!f.friends.length) {
      const e = mk('div', 'sempty');
      e.append(mk('p', null, 'No friends yet. Find players on your profile and add them as friends to challenge them.'),
        btn('Find friends', 'fbtn', () => { d.close(); openTab('friends'); }));
      list.appendChild(e); return;
    }
    f.friends.forEach(p => {
      const card = mk('div', 'fcard chf'), nm = mk('div', 'fname'), { av, look } = face(p, 'fav ' + (isOnlineNow(p.lastSeen) ? 'online' : 'offline'));
      paintBg(card, look.bg);
      nm.append(...nameEl(p), mk('small', isOnlineNow(p.lastSeen) ? 'live' : null, isOnlineNow(p.lastSeen) ? 'Online' : 'Friend'));
      const go = btn('Challenge', 'fbtn', async b => {
        b.disabled = true; b.textContent = 'Sending\u2026';
        try { await sendChallenge(p.username, c); b.textContent = 'Sent!'; b.classList.add('ghost'); toast('Challenge sent to ' + p.username); }
        catch (e) { b.disabled = false; b.textContent = 'Challenge'; toast(e.status ? e.message : 'Can\u2019t reach the server'); }
      });
      const acts = mk('div', 'facts'); acts.appendChild(go);
      card.append(av, nm, acts); list.appendChild(card);
    });
  }, e => { list.textContent = ''; list.appendChild(mk('div', 'sempty', e && e.status ? e.message : 'Can\u2019t reach the server')); });
}

// back to the profile page with one of the social tabs open (home/page.js remembers the open tab in shared.homeTab)
export function openTab(id) { shared.homeTab = id; show('home'); }

export const isOver = c => Date.now() >= c.ends;
function leftText(ms) {
  const m = Math.floor(ms / 60000), h = Math.floor(m / 60);
  return h ? h + 'h ' + m % 60 + 'm left' : m ? m + 'm left' : 'Under 1m left';
}

// play a challenge: its game first in the feed, in challenge mode
export function playChallenge(c) {
  if (isOver(c)) { toast('Time\u2019s up for that challenge'); return; }
  const def = challengeGame(c);
  if (!def) { toast('That game isn\u2019t available any more'); return; }
  shared.challenge = c;                                        // buildFeed (view.js) hands it to the first slide
  show('feed', def);
}

// the Challenges tab: challenges to beat, then the ones you sent. onCount(n): how many are waiting to be played
export function challengesSection(onCount) {
  const fs = mk('section', 'hsec'), head = mk('div', 'hrowhead'), arrows = mk('div', 'arrows'), row = mk('div', 'flist chrow');
  const l = btn('\u2039', null, () => row.scrollBy({ left: -row.clientWidth * .8, behavior: 'smooth' })), r = btn('\u203a', null, () => row.scrollBy({ left: row.clientWidth * .8, behavior: 'smooth' }));
  l.setAttribute('aria-label', 'Scroll left'); r.setAttribute('aria-label', 'Scroll right');
  arrows.append(l, r); head.append(mk('h2', null, 'Challenges'), arrows); fs.append(head, row);
  row.appendChild(mk('div', 'sempty', 'Loading challenges\u2026'));
  const remove = (c, label, confirm) => {                       // a second tap within 2.5 s does it
    let armed = 0;
    return btn(label, 'fbtn ghost', async b => {
      if (!armed) { b.textContent = confirm; armed = setTimeout(() => { armed = 0; b.textContent = label; }, 2500); return; }
      clearTimeout(armed); b.disabled = true;
      try { await dropChallenge(c.id); load(); } catch (e) { b.disabled = false; armed = 0; b.textContent = label; toast(e.status ? e.message : 'Can\u2019t reach the server'); }
    });
  };
  let clocks = [];                                              // [challenge, its time-left label]
  const tick = () => {
    if (!row.isConnected) { clearInterval(timer); return; }
    if (clocks.some(([c]) => isOver(c))) { clocks = []; load(); return; }   // run out: the server has removed it
    clocks.forEach(showLeft);
  };
  const showLeft = ([c, el]) => { const ms = c.ends - Date.now(); el.textContent = leftText(ms); el.classList.toggle('low', ms < 3 * 3600e3); };
  const timer = setInterval(tick, 5000);
  const card = (ch, p, lines, ...btns) => {
    const c = mk('div', 'fcard chc'), nm = mk('div', 'fname'), acts = mk('div', 'facts'), { av, look } = face(p, 'fav ' + (isOnlineNow(p.lastSeen) ? 'online' : 'offline'));
    paintBg(c, look.bg);
    nm.append(...nameEl(p), ...lines); acts.append(...btns);
    c.append(av, nm, acts);
    if (ch.ends < Infinity) { const t = mk('span', 'chleft'); clocks.push([ch, t]); showLeft([ch, t]); c.prepend(t); }
    return c;
  };
  async function load() {
    let d;
    try { d = await getChallenges(); } catch (e) { row.replaceChildren(mk('div', 'sempty', 'Couldn\u2019t load your challenges right now. Trying again\u2026')); retryLoad(e, row, load); return; }
    const cards = []; clocks = [];
    d.incoming.forEach(c => {
      const def = challengeGame(c), f = boardFmt(def, c.board), beaten = c.status === 'beaten';
      const lines = [mk('small', 'chg', c.game), mk('small', beaten ? 'live' : 'ask', beaten ? 'You beat ' + f(c.score) + '!' : 'Beat ' + f(c.score))];
      const play = btn(beaten ? 'Again' : 'Play', 'fbtn', () => playChallenge(c)); if (!def) { play.disabled = true; lines[1].textContent = 'Not available'; }
      const el = card(c, c.from, lines, play, remove(c, 'Drop', 'Drop?')); if (!beaten) el.prepend(mk('span', 'chtag new', 'To beat'));
      cards.push({ open: !beaten, el });
    });
    d.outgoing.forEach(c => {
      const def = challengeGame(c), f = boardFmt(def, c.board), beaten = c.status === 'beaten';
      const lines = [mk('small', 'chg', c.game), mk('small', beaten ? 'live' : null, beaten ? 'Beat you: ' + f(c.best) : c.tries ? 'Your ' + f(c.score) + ' holds' : 'Your ' + f(c.score) + ' \u00b7 sent')];
      const el = card(c, c.to, lines, remove(c, 'Remove', 'Remove?')); el.classList.add('sent'); el.prepend(mk('span', 'chtag', 'Sent'));
      cards.push({ open: false, el });
    });
    const waiting = cards.filter(x => x.open).length;
    // waiting ones first, then the rest in the server's order (newest first)
    row.replaceChildren(...cards.filter(x => x.open).map(x => x.el), ...cards.filter(x => !x.open).map(x => x.el));
    if (!cards.length) row.replaceChildren(mk('div', 'sempty', 'No challenges yet. Finish a game in the feed and tap Challenge a friend.'));
    row.scrollLeft = 0;
    onCount(waiting);
  }
  load();
  return fs;
}

// the flourish when a challenge is beaten: confetti bursting over the card and a cheer
export function celebrate(host) {
  playSfx('perfect', .8); setTimeout(() => playSfx('nice', .7), 260);
  const cv = mk('canvas', 'confetti'), g = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  const W = host.clientWidth, H = host.clientHeight; cv.width = W * dpr; cv.height = H * dpr; host.appendChild(cv);
  const cols = ['#ffd23f', '#ff4f7b', '#3ddc84', '#4fb3ff', '#b277ff', '#ff9f3d', '#ffffff'], parts = [];
  const burst = (x, y, n, dir, spread, sp) => { for (let i = 0; i < n; i++) { const a = dir + (Math.random() - .5) * spread, v = sp * (.55 + Math.random() * .7); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.3, vr: (Math.random() - .5) * .4, w: 6 + Math.random() * 6, h: 3 + Math.random() * 4, c: cols[i % cols.length], round: Math.random() < .25 }); } };
  burst(0, H * .95, 70, -Math.PI / 3, .9, H * .032); burst(W, H * .95, 70, -Math.PI * 2 / 3, .9, H * .032);   // from both bottom corners
  setTimeout(() => burst(W / 2, H * .38, 90, -Math.PI / 2, Math.PI * 2, H * .02), 220);                       // and from the middle
  const t0 = performance.now(); let last = t0;
  const step = now => {
    const dt = Math.min(2, (now - last) / 16.7), age = now - t0; last = now;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.globalAlpha = age > 2600 ? Math.max(0, 1 - (age - 2600) / 600) : 1;
    parts.forEach(p => {
      p.vy += .32 * dt; p.vx *= Math.pow(.985, dt); p.vy *= Math.pow(.985, dt); p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c;
      if (p.round) { g.beginPath(); g.arc(0, 0, p.h, 0, Math.PI * 2); g.fill(); } else g.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.r * 2)), p.w, p.h * Math.abs(Math.cos(p.r * 2)) + .5);
      g.restore();
    });
    if (age < 3200 && cv.isConnected) requestAnimationFrame(step); else cv.remove();
  };
  requestAnimationFrame(step);
}
