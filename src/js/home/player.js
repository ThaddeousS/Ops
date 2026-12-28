// Another player's profile page (#player-<username>): opened from your friends list.
// Shows their stats, their published games (playable from here) and their scores on the built-in games.
// The server only shows a profile to that player's friends (and to themselves).
import { shared } from '../store/state.js';
import { GAMES } from '../games/index.js';
import { ago, mk } from '../feed.js';
import { gameIcon } from '../games/icons.js';
import { getProfile, isOnlineNow } from '../social.js';
import { avatar, fmtScore, grad, home, section } from './helpers.js';
import { draftThumb, kindLabel } from './page.js';
import { cleanRec } from '../store/storage.js';
import { show } from '../view.js';
import { applyLook, lookOf, paintAvatar, premiumTag } from './looks.js';
import { recordingsSection } from '../recorder.js';

shared.playerName = null;                          // whose profile is showing
shared.friendPub = null;                           // a friend's level being played (its record, with .by = their username)

const rankText = r => r == null ? '' : r === 1 ? '1st place' : 'Rank #' + r;

function gameTile(rec, p) {                         // one of their published levels: tap to play it
  const b = mk('button', 'tile dtile'); b.type = 'button';
  const th = mk('div', 'thumb dthumb'); th.innerHTML = draftThumb(rec, 'f');   // drawn from a cleaned record: plain numbers and words only
  th.appendChild(avatar({ n: p.username, c: p.color }, 'tav'));
  const best = p.scores[rec.name] || p.scores[rec.name + '|score'], time = !!p.scores[rec.name];
  const meta = kindLabel(rec) + (best ? ' \u00b7 Best ' + (time ? best.value.toFixed(2) + 's' : best.value + ' pts') : rec.updated ? ' \u00b7 ' + ago(rec.updated) : '');
  b.append(th, mk('div', 'tt', rec.name), mk('div', 'tm', meta));
  b.addEventListener('click', () => {
    shared.friendPub = { ...rec, by: p.username };
    show('platformer', rec.mode, false, null, rec.id);
  });
  return b;
}

function scoresList(p) {                            // their bests on the feed's seeded games; tap one to play it yourself
  const sc = mk('section', 'hsec'), sl = mk('div', 'slist');
  sc.appendChild(mk('div', 'hrowhead')).appendChild(mk('h2', null, p.username + '\u2019s scores'));
  const played = GAMES.filter(d => (!d.pubId || d.seeded || d.shared) && (p.scores[d.key || d.name] || p.runs[d.name]));
  if (!played.length) sl.appendChild(mk('div', 'sempty', p.username + ' hasn\u2019t played any games yet.'));
  played.forEach(d => {
    const s = p.scores[d.key || d.name], n = p.runs[d.name] || 0;
    const row = mk('button', 'srow'); row.type = 'button';
    const th = mk('div', 'sth'); th.innerHTML = gameIcon(d); th.style.background = grad(d);
    const nm = mk('div', 'sname'), right = mk('div', 'sscore');
    nm.append(mk('b', null, d.name), mk('small', null, n + (n === 1 ? ' run' : ' runs')));
    right.append(mk('b', null, s ? fmtScore(d, s.value) : '\u2014'), mk('small', s && s.rank <= 5 ? 'top' : '', s ? rankText(s.rank) : 'No score yet'));
    row.append(th, nm, right);
    row.addEventListener('click', () => show('feed', d));
    sl.appendChild(row);
  });
  sc.appendChild(sl);
  return sc;
}

function page(p) {
  const wrap = mk('div', 'hwrap');
  const prof = mk('div', 'prof'), top = mk('div', 'ptop'), info = mk('div', 'pinfo'), stats = mk('div', 'pstats');
  const online = isOnlineNow(p.lastSeen);
  const h1 = mk('h1', null, p.username); if (p.premium === true) h1.appendChild(premiumTag());   // the Premium tag (looks.js)
  info.append(h1, mk('p', online ? 'live' : null, (p.relation === 'self' ? 'You' : 'Friend') + ' \u00b7 ' + (online ? 'Online now' : 'Seen ' + ago(p.lastSeen))));
  const av = mk('div', 'pav', p.username[0].toUpperCase()); av.style.background = p.color; av.style.color = '#fff'; paintAvatar(av, p.avatar);
  top.append(av, info);
  [[p.stats.gamesTried, 'Games tried'], [p.stats.totalRuns, 'Total runs'], [p.stats.top5, 'Top-5 spots'], [p.stats.firsts, '1st-place spots']].forEach(([v, t]) => {
    const s = mk('div', 'pst'); s.append(mk('b', null, v), mk('span', null, t)); stats.appendChild(s);
  });
  prof.append(top, stats);
  applyLook(prof, av, lookOf(p.look, p.premium === true));              // their chosen background and badge (unknown or locked ones fall back to plain)
  wrap.appendChild(prof);

  const games = (p.published || []).map(cleanRec).filter(Boolean);
  if (games.length) wrap.appendChild(section(p.username + '\u2019s games', games.map(r => gameTile(r, p))));
  else {
    const gs = mk('section', 'hsec');
    gs.appendChild(mk('div', 'hrowhead')).appendChild(mk('h2', null, p.username + '\u2019s games'));
    gs.appendChild(mk('div', 'sempty', p.username + ' hasn\u2019t published any games yet.'));
    wrap.appendChild(gs);
  }
  wrap.appendChild(recordingsSection(p));
  wrap.appendChild(scoresList(p));
  return wrap;
}

export async function renderPlayer(username) {
  shared.playerName = username;
  home.textContent = '';
  const back = mk('button', 'pback'); back.type = 'button';
  back.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg><span>Profile</span>';   // static trusted markup
  back.addEventListener('click', () => show('home'));
  const body = mk('div', 'hwrap'); body.appendChild(mk('div', 'sempty', 'Loading ' + username + '\u2026'));
  home.append(back, body);
  let p;
  try { p = await getProfile(username); }
  catch (e) {
    if (shared.view !== 'player' || shared.playerName !== username) return;
    body.textContent = '';
    body.appendChild(mk('div', 'sempty', e.code === 'not_friends' ? 'Only ' + username + '\u2019s friends can see this profile.'
      : e.status === 404 ? 'There\u2019s no player called ' + username + '.' : e.code === 'login_required' ? 'Log in to see players\u2019 profiles.'
      : e.status ? e.message : 'Can\u2019t reach the server right now.'));
    return;
  }
  if (shared.view !== 'player' || shared.playerName !== username) return;   // went somewhere else while it loaded
  body.replaceWith(page(p));
}
