import { shared } from './store/state.js';
import { shuffle } from './util.js';
import { GAMES } from './games/index.js';
import { store, storeMode, getAccount, submitScore } from './store/store.js';
import { cachedBoard, challengeTry, fetchBoard, fetchFriendsBoard, sendChallenge } from './social.js';
import { canChallenge, celebrate, challengeFriends, openTab } from './challenge.js';
import { toast } from './home/helpers.js';
import { recAvailable, recButtonHtml, recFinish, recHalt, recStart, recordedPlay } from './recorder.js';

/* ------------------------------------------------------------------- feed */
export const feed = document.getElementById('feed');
const upBtn = document.getElementById('up'), downBtn = document.getElementById('down');
export const slides = []; export let openSlide = null; shared.cur = null; shared.idx = 0; shared.created = 0; shared.lastDef = null; shared.typesSeen = []; shared.typeQueue = {};
const GI = {                                                                     // game icons as SVG, so no device has to have the right emoji font
  target: '<circle cx="12" cy="12" r="10" opacity=".35"/><circle cx="12" cy="12" r="6.5" opacity=".6"/><circle cx="12" cy="12" r="3"/>',
  bolt: '<path d="M13.5 2 4.5 13.5H11L9.5 22 19.5 9.5H13z"/>',
  blocks: '<rect x="3" y="15" width="18" height="6" rx="1.5"/><rect x="5" y="8.5" width="14" height="5.5" rx="1.5" opacity=".75"/><rect x="8" y="2.5" width="9" height="5" rx="1.5" opacity=".5"/>',
  bird: '<ellipse cx="11" cy="13" rx="8" ry="7"/><path d="M18 11l5 2-5 2z" opacity=".7"/><circle cx="14" cy="10.5" r="1.8" fill="#0b0d12"/><path d="M4 12c2-3 5-3 7 0-2 3-5 3-7 0z" opacity=".45"/>',
  echo: '<rect x="2.5" y="2.5" width="9" height="9" rx="3"/><rect x="12.5" y="2.5" width="9" height="9" rx="3" opacity=".6"/><rect x="2.5" y="12.5" width="9" height="9" rx="3" opacity=".6"/><rect x="12.5" y="12.5" width="9" height="9" rx="3" opacity=".35"/>',
  count: '<rect x="2.5" y="14" width="5" height="7.5" rx="1.5" opacity=".5"/><rect x="9.5" y="8.5" width="5" height="13" rx="1.5" opacity=".75"/><rect x="16.5" y="2.5" width="5" height="19" rx="1.5"/>',
  trophy: '<path d="M7 3h10v6a5 5 0 0 1-10 0z"/><path d="M7 5H3.5v2a4 4 0 0 0 4 4M17 5h3.5v2a4 4 0 0 1-4 4" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="10.8" y="13.5" width="2.4" height="4"/><rect x="7" y="17.5" width="10" height="3.5" rx="1"/>',
  volcano: '<path d="M2 21 9 9h6l7 12z"/><path d="M10 7c-1-2 1-3 0-5M14 7c-1-2 1-3 0-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>',
  planet: '<circle cx="12" cy="12" r="6.5"/><ellipse cx="12" cy="12" rx="11" ry="3.6" transform="rotate(-20 12 12)" fill="none" stroke="currentColor" stroke-width="1.8" opacity=".75"/>',
  flask: '<path d="M9 2.5h6v1.8h-1V9l6 10a2 2 0 0 1-1.7 3H5.7A2 2 0 0 1 4 19l6-10V4.3H9z"/>',
  fish: '<ellipse cx="10.5" cy="12" rx="8" ry="5.5"/><path d="M17 12l6-5v10z" opacity=".75"/><circle cx="7" cy="10.5" r="1.4" fill="#0b0d12"/>',
  ghost: '<path d="M12 2.5a8 8 0 0 0-8 8v11l2.7-2.2L9.3 21.5 12 19.3l2.7 2.2 2.6-2.2L20 21.5v-11a8 8 0 0 0-8-8z"/><circle cx="9" cy="10.5" r="1.7" fill="#0b0d12"/><circle cx="15" cy="10.5" r="1.7" fill="#0b0d12"/>',
  target: '<circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="12" r="1.8"/>',
  note: '<path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="3.2"/><circle cx="17.5" cy="16" r="3.2"/>',
  dropcatch: '<path d="M3 11v9h18v-9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><rect x="9" y="13" width="6" height="5" rx="1"/><rect x="9" y="2.5" width="6" height="6" rx="1" opacity=".75"/>',
  balloon: '<path d="M12 2.5c4.2 0 7 3.2 7 7.2 0 4.6-3.6 8.3-7 8.3s-7-3.7-7-8.3c0-4 2.8-7.2 7-7.2z"/><path d="M12 18l1.4 1.6h-2.8z"/><path d="M12 19.6q-2 1.6 0 3.4" fill="none" stroke="currentColor" stroke-width="1.4"/><ellipse cx="9.3" cy="7.5" rx="1.3" ry="2" fill="#fff" opacity=".45"/>',
  copycat: '<path d="M12 2.5A9.5 9.5 0 0 0 2.5 12H8a4 4 0 0 1 4-4z"/><path d="M21.5 12A9.5 9.5 0 0 0 12 2.5V8a4 4 0 0 1 4 4z" opacity=".75"/><path d="M12 21.5A9.5 9.5 0 0 0 21.5 12H16a4 4 0 0 1-4 4z"/><path d="M2.5 12A9.5 9.5 0 0 0 12 21.5V16a4 4 0 0 1-4-4z" opacity=".75"/>',
  sling: '<path d="M7 22V13l-4-8M7 13l4-8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><rect x="14" y="15" width="7" height="7" rx="1.2"/><rect x="15" y="8" width="5.5" height="6" rx="1.2" opacity=".7"/><circle cx="10" cy="4.5" r="2.4"/>',
  archery: '<path d="M5 4c9 1 14 6 15 15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M5 4l15 15" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M4 20L19 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M21.5 2.5l-1.6 6-4.4-4.4z"/>',
  parking: '<rect x="2.5" y="2.5" width="19" height="19" rx="4.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M9.5 18V6.5h3.6a3.6 3.6 0 0 1 0 7.2H9.5" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/>',
  match: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2" opacity=".7"/><rect x="3" y="13" width="8" height="8" rx="2" opacity=".7"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
  picture: '<path d="M3 4h8l-1.5 4 2.5 3-2 4 1.5 5H3z"/><path d="M13.5 4H21v16h-7l-1.2-4.5 2-4-2.3-3.2z" opacity=".7"/>',
  flag: '<rect x="4" y="2.5" width="2.4" height="19" rx="1"/><path d="M7 4h13l-2.5 4.5L20 13H7z"/>',
  play: '<path d="M8 4.8v14.4L19.5 12z" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>',
  up: '<path d="M12 4 3 16h18z"/>', down: '<path d="M12 20 3 8h18z"/>', left: '<path d="M4 12l12-9v18z"/>', right: '<path d="M20 12 8 3v18z"/>'
};
export const gico = k => `<svg class="gi" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${GI[k] || GI.flag}</svg>`;
export const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
export const closeBoards = () => document.querySelectorAll('.lb.open').forEach(l => { l.classList.remove('open'); l.querySelector('.lbchip').setAttribute('aria-expanded', 'false'); });
document.addEventListener('pointerdown', e => {
  document.querySelectorAll('.lb.open').forEach(l => { if (!l.contains(e.target)) closeBoards(); });
});
export const ago = ts => {
  const s = (Date.now() - ts) / 1000;
  return s < 60 ? 'just now' : s < 3600 ? (s / 60 | 0) + 'm ago' : s < 86400 ? (s / 3600 | 0) + 'h ago' : (s / 86400 | 0) + 'd ago';
};


export const io = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (e.isIntersecting && e.intersectionRatio >= .6) activate(slides.find(s => s.el === e.target));
  });
}, { root: feed, threshold: [.6] });

export function addSlide(def, ch = null) {                                   // ch: a challenge to play (challenge.js), for the first slide
  const n = ++shared.created; shared.lastDef = def;
  const el = document.createElement('section'); el.className = 'slide';
  el.innerHTML = `<div class="card" style="--g1:${def.c1};--g2:${def.c2}">
    <div class="hud"><div class="ttl"><b>${def.name}</b><small>#${n}</small></div>
      <div class="stat"><span class="score"></span><span class="meta"><span class="info"></span><span class="best"></span></span></div></div>
    <div class="stage"></div>
    <div class="overlay"><div class="ico"></div><h2></h2><p></p><div class="cta"></div><div class="chbtns"></div>${recAvailable() ? recButtonHtml : ''}
      <div class="tip"><span class="t-touch">Swipe up for the next game</span><span class="t-key">Scroll or use the arrow buttons for the next game \u00b7 Space to play</span></div></div>
    <div class="lb">
      <button class="lbchip" aria-label="Leaderboard" aria-expanded="false"><svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg><span class="top1"></span></button>
      <div class="lbp" role="dialog" aria-label="Leaderboard"></div>
    </div>
    ${ch ? `<div class="lb lbf">
      <button class="lbchip" aria-label="Friends leaderboard" aria-expanded="false"><svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.6 6.5-5.6s5.9 2 6.5 5.6"/><circle cx="17" cy="9" r="2.8"/><path d="M16.5 14.4c2.6.2 4.4 2 4.9 4.8"/></svg><span class="top1">Friends</span></button>
      <div class="lbp" role="dialog" aria-label="Friends leaderboard"></div>
    </div>` : ''}
    <div class="rail">
      <button class="act like" aria-label="Like" aria-pressed="false"><span class="ib"><svg viewBox="0 0 24 24"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg></span><span class="lbl">Like</span></button>
      <button class="act dislike" aria-label="Dislike" aria-pressed="false"><span class="ib"><svg viewBox="0 0 24 24"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg></span><span class="lbl">Dislike</span></button>
      <button class="act cmt" aria-label="Comments"><span class="ib"><svg viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg></span><span class="lbl">Comment</span></button>
    </div>
    <div class="backdrop"></div>
    <div class="sheet" role="dialog" aria-label="Comments">
      <div class="sh-head"><span>Comments<span class="cc"></span></span><button class="x" aria-label="Close comments">\u00d7</button></div>
      <div class="clist"></div>
      <form class="cform"><input type="text" maxlength="300" placeholder="Add a comment\u2026" aria-label="Add a comment" autocomplete="off"><button class="post" type="submit" disabled>Post</button></form>
    </div>
  </div>`;
  feed.appendChild(el);
  const q = s => el.querySelector(s);
  const scoreEl = q('.score'), infoEl = q('.info'), bestEl = q('.best'), ov = q('.overlay');
  const recLabel = t => { const b = q('.recplay span'); if (b) b.textContent = t; };   // the recording button under Tap to play: "Recorded play", "Record again" after a run
  const icoEl = q('.ico'), h2 = q('h2'), pEl = q('.overlay p'), cta = q('.cta'), stage = q('.stage'), chBtns = q('.chbtns');
  const metrics = def.metrics || [{ lower: def.lower, fmt: def.fmt, board: def.board, key: def.key }];   // some games keep more than one leaderboard (time and score)
  const keyOf = m => m.key || def.name;
  const fmt = (v, m = metrics[0]) => m.fmt ? m.fmt(v) : String(v);
  let tab = 0;
  const showBest = () => {
    bestEl.textContent = metrics.map(m => { const b = store.get(keyOf(m)); return b == null ? '' : (metrics.length > 1 ? m.label + ' ' : 'Best ') + fmt(b, m); }).filter(Boolean).join(' \u00b7 ');
    refreshBoard();
  };

  const S = { el, def, playing: false, doneAt: 0 };
  const ctx = S.ctx = {
    stage, onSpace: null,
    setScore: v => { scoreEl.textContent = v; },
    setInfo: t => { infoEl.textContent = t; },
    setInfoHtml: h => { infoEl.innerHTML = h; },
    live: v => { S.liveScore = v; refreshBoard(); },   // numeric score of the run in progress, shown live on the leaderboard
    finish(r) {
      S.playing = false; ctx.onSpace = null; S.doneAt = performance.now(); S.liveScore = null;
      store.set('runs:' + def.name, (store.get('runs:' + def.name) || 0) + 1); store.set('last:' + def.name, Date.now());
      let nb = false; const places = [], vals = [r.score, r.score2];
      metrics.forEach((m, k) => {
        const v = vals[k]; if (v == null) return;
        const pre = metrics.length > 1 ? m.label + ': ' : '';
        if (beats(v, store.get(keyOf(m)), m)) {                                  // only ever replaced by a better score
          store.set(keyOf(m), v); nb = true; submitScore(keyOf(m), v, m.lower);
          const rank = boardRows(m).findIndex(x => x.you) + 1;
          if (rank <= 5) places.push(pre + (rank === 1 ? 'You took 1st place!' : 'You placed #' + rank + ' on the leaderboard!'));
        } else places.push(pre + 'Your best of ' + fmt(store.get(keyOf(m)), m) + ' stays on the board.');
      });
      showBest(); const place = places.join(' ');
      if (nb) setTimeout(() => loadBoards(true), 1500);                            // once the new best has reached the server
      icoEl.innerHTML = gico(nb ? 'trophy' : def.icon); h2.textContent = r.title;
      pEl.textContent = [nb ? 'New best!' : '', place, r.detail || ''].filter(Boolean).join(' '); cta.textContent = 'Tap to play again'; recLabel('Record again');
      ov.classList.remove('hide');      recFinish(S, r, def.pubId && r.score != null ? fmt(r.score) : r.title);   // a recording of this run ends with the result (built-in titles name the score: "12 pipes")
      endButtons(r);
    }
  };
  S.inst = def.make(ctx);
  S.start = () => {
    if (S.playing || (S.doneAt && performance.now() - S.doneAt < 450)) return;
    S.playing = true; S.liveScore = null; ov.classList.add('hide'); ctx.onSpace = null; S.inst.begin();
    recStart(S);                                                                  // films this run if the camera is on
  };
  S.halt = () => { S.inst.halt(); S.playing = false; ctx.onSpace = null; S.liveScore = null; recHalt(S); };
  S.reset = () => {
    S.halt(); stage.innerHTML = ''; S.doneAt = 0;
    ctx.setScore(metrics[0].lower ? '\u2014' : 0); ctx.setInfo(''); showBest(); if (S.refreshRail) S.refreshRail();
    icoEl.innerHTML = gico(def.icon); h2.textContent = def.name; pEl.textContent = def.desc; cta.textContent = 'Tap to play'; recLabel('Recorded play');
    chBtns.textContent = ''; cta.hidden = false;
    if (S.ch) { icoEl.innerHTML = gico('trophy'); pEl.textContent = S.ch.from.username + ' challenged you to beat ' + chFmt(S.ch.score) + '.'; cta.textContent = 'Tap to take it on'; }
    ov.classList.remove('hide');
  };

  /* challenges (challenge.js): a finished run with a score can be sent to friends; a challenge slide (S.ch) says who
     to beat, has a friends-only leaderboard, and ends with a celebration and "Send it back", or Try again / Exit */
  S.ch = ch && ch.game === def.name ? ch : null;
  const chM = () => metrics.find(m => S.ch && keyOf(m) === S.ch.board) || metrics[0];
  const chFmt = v => fmt(v, chM());
  const chBtn = (label, cls, fn) => { const b = mk('button', 'cwb' + (cls ? ' ' + cls : ''), label); b.type = 'button'; b.addEventListener('click', e => { e.stopPropagation(); fn(b); }); chBtns.appendChild(b); return b; };
  const exitChallenge = () => { S.ch = null; card.classList.remove('chmode'); const f = q('.lbf'); if (f) f.remove(); openTab('challenges'); };
  function endButtons(r) {
    chBtns.textContent = ''; cta.hidden = false;
    const m = metrics[0], v = r.score;                                           // the challenge is on the first board (time, or points / floors / hits)
    if (!S.ch) {
      if (canChallenge() && v != null) chBtn('Challenge a friend', 'chsend', () => challengeFriends({ game: def.name, board: keyOf(m), lower: !!m.lower, score: v, label: fmt(v, m) }));
      return;
    }
    const c = S.ch, won = v != null && (c.lower ? v < c.score : v > c.score), from = c.from.username;
    if (v != null) challengeTry(c.id, v).catch(() => {});                       // the sender sees tries and when it's beaten
    if (v != null && S.loadF) setTimeout(S.loadF, 1500);                         // the friends board, once the new score has reached the server
    cta.hidden = true;
    if (won) {
      icoEl.innerHTML = gico('trophy'); h2.textContent = 'You beat ' + from + '!';
      pEl.textContent = chFmt(v) + ' beats their ' + chFmt(c.score) + '. Send it back and see if they can beat yours.';
      ov.classList.add('chwon'); setTimeout(() => ov.classList.remove('chwon'), 1600);
      celebrate(card);
      chBtn('Send it back', 'main', async b => {
        b.disabled = true; b.textContent = 'Sending\u2026';
        try { await sendChallenge(from, { game: c.game, board: c.board, lower: c.lower, score: v, reply: c.id }); b.textContent = 'Sent!'; toast(from + ' has your challenge now'); }
        catch (e) { b.disabled = false; b.textContent = 'Send it back'; toast(e.status ? e.message : 'Can\u2019t reach the server'); }
      });
    } else {
      pEl.textContent = [from + '\u2019s ' + chFmt(c.score) + ' still stands.', r.detail || ''].filter(Boolean).join(' ');
      chBtn('Try again', 'main', () => { S.doneAt = 0; S.start(); });
    }
    chBtn('Exit challenge', '', exitChallenge);
  }
  /* social: like / dislike / comments (kept in this browser only) */
  const card = q('.card'), likeBtn = q('.like'), dislikeBtn = q('.dislike'), cmtBtn = q('.cmt');
  const clist = q('.clist'), cform = q('.cform'), cinput = q('.cform input'), post = q('.post');
  const comments = () => { const c = store.get('comments:' + def.name); return Array.isArray(c) ? c : []; };
  function refreshRail() {
    const r = store.get('react:' + def.name), n = comments().length;
    likeBtn.classList.toggle('on', r === 'up'); likeBtn.setAttribute('aria-pressed', r === 'up');
    dislikeBtn.classList.toggle('on', r === 'down'); dislikeBtn.setAttribute('aria-pressed', r === 'down');
    likeBtn.querySelector('.lbl').textContent = r === 'up' ? '1' : 'Like';
    cmtBtn.querySelector('.lbl').textContent = n || 'Comment';
    q('.cc').textContent = n ? n : '';
  }
  S.refreshRail = refreshRail;

  /* leaderboard: real players from the server (top 5), or sample scores without a server; plus this viewer's own best */
  const lb = q('.lb'), lbChip = q('.lbchip'), lbPanel = q('.lbp'), top1 = q('.top1');
  const online = () => storeMode() === 'server';
  const beats = (a, b, m = metrics[0]) => b == null || (m.lower ? a < b : a > b);
  function boardRows(m = metrics[0]) {
    // One row for this viewer: the saved high score. It is never replaced by a worse run; a run in
    // progress only takes the row over (tagged LIVE) while it is actually beating the high score.
    const best = store.get(keyOf(m)), live = m === metrics[0] ? S.liveScore : null;
    const me = getAccount(), myName = me ? me.username : online() ? 'You' : 'Player';
    let rows;
    if (online()) { const data = cachedBoard(keyOf(m)); rows = data ? data.top.filter(r => !r.you).map(r => ({ n: r.username, s: r.value, friend: r.friend })) : []; }
    else rows = m.board.map(r => ({ ...r }));
    if (live != null && beats(live, best, m)) rows.push({ n: myName, s: live, you: true, live: true });
    else if (best != null) rows.push({ n: myName, s: best, you: true });
    return rows.sort((a, b) => m.lower ? a.s - b.s : b.s - a.s);
  }
  function loadBoards(force) {
    if (online()) Promise.all(metrics.map(m => fetchBoard(keyOf(m), force))).then(refreshBoard);
  }
  function refreshBoard() {
    const m = metrics[tab], rows = boardRows(m), first = boardRows(metrics[0])[0];
    top1.textContent = first ? first.n + ' \u00b7 ' + fmt(first.s) : 'No scores yet';
    lbPanel.textContent = '';
    lbPanel.appendChild(mk('div', 'lbh', 'Top 5 \u00b7 ' + def.name));
    if (metrics.length > 1) {                                                    // time / score tabs
      const tabs = mk('div', 'lbtabs');
      metrics.forEach((mm, k) => { const b = mk('button', k === tab ? 'on' : '', mm.label); b.type = 'button'; b.addEventListener('click', e => { e.stopPropagation(); tab = k; refreshBoard(); }); tabs.appendChild(b); });
      lbPanel.appendChild(tabs);
    }
    rows.slice(0, 5).forEach((r, i) => {
      const row = mk('div', 'lbr r' + (i + 1) + (r.you ? ' you' : '') + (r.friend ? ' fr' : ''));
      const nm = mk('span', 'nm', r.n); if (r.live) nm.append(mk('span', 'lv', 'LIVE'));
      row.append(mk('span', 'rk', i + 1), nm, mk('span', 'sc', fmt(r.s, m)));
      lbPanel.appendChild(row);
    });
    if (!rows.length) lbPanel.appendChild(mk('div', 'lbme', 'No scores yet \u2014 be the first!'));
    const liveRank = rows.findIndex(r => r.live) + 1, idxRank = rows.findIndex(r => r.you && !r.live) + 1;
    const srv = online() && (cachedBoard(keyOf(m)) || {}).you;                    // the server knows the rank past the top 5
    const rank = idxRank > 5 && srv ? srv.rank : idxRank;
    if (liveRank > 5) lbPanel.appendChild(mk('div', 'lbme', online() ? `Playing now: ${fmt(rows[liveRank - 1].s, m)}` : `Playing now: ${fmt(rows[liveRank - 1].s, m)} \u00b7 rank #${liveRank}`));
    if (idxRank > 5) lbPanel.appendChild(mk('div', 'lbme', `Your best: ${fmt(rows[idxRank - 1].s, m)} \u00b7 rank #${rank}`));
    if (S.liveScore != null && !liveRank && tab === 0) lbPanel.appendChild(mk('div', 'lbme', `This run: ${fmt(S.liveScore)}`));
    lbPanel.appendChild(mk('div', 'lbn', !online() ? 'Sample scores. Your best is saved on this device.'
      : getAccount() ? 'Everyone with an account. Friends are highlighted.' : 'Guests aren\u2019t listed. Log in or sign up on your profile to join the leaderboard.'));
  }
  const lbf = q('.lbf');
  if (lbf) {                                                                     // the challenge's second board: friends only (and you)
    const fChip = lbf.querySelector('.lbchip'), fPanel = lbf.querySelector('.lbp'), fTop = lbf.querySelector('.top1');
    const drawF = data => {
      const m = chM(), c = S.ch; fPanel.textContent = '';
      fPanel.appendChild(mk('div', 'lbh', 'Friends \u00b7 ' + def.name));
      if (c) { const t = mk('div', 'lbr chto'); t.append(mk('span', 'rk', '\u2691'), mk('span', 'nm', c.from.username + '\u2019s challenge'), mk('span', 'sc', chFmt(c.score))); fPanel.appendChild(t); }
      const rows = data ? data.top : null;
      if (!rows) fPanel.appendChild(mk('div', 'lbn', 'Loading\u2026'));
      else if (!rows.length) fPanel.appendChild(mk('div', 'lbme', 'No friend has a score here yet.'));
      else rows.forEach((x, i) => {
        const row = mk('div', 'lbr r' + (i + 1) + (x.you ? ' you' : '') + (c && x.username === c.from.username ? ' fr' : ''));
        row.append(mk('span', 'rk', x.rank), mk('span', 'nm', x.you ? 'You' : x.username), mk('span', 'sc', fmt(x.value, m)));
        fPanel.appendChild(row);
      });
      fPanel.appendChild(mk('div', 'lbn', 'Only you and your friends.'));
      if (rows && rows[0]) fTop.textContent = (rows[0].you ? 'You' : rows[0].username) + ' \u00b7 ' + fmt(rows[0].value, m);
    };
    const loadF = () => { drawF(null); if (S.ch) fetchFriendsBoard(S.ch.board).then(drawF, () => drawF({ top: [] })); };
    S.loadF = loadF;
    fChip.addEventListener('click', () => {
      const open = !lbf.classList.contains('open'); closeBoards();
      if (open) { lbf.classList.add('open'); fChip.setAttribute('aria-expanded', 'true'); loadF(); }
    });
    lbf.addEventListener('pointerenter', () => { if (matchMedia('(hover:hover)').matches) loadF(); });
    if (S.ch) card.classList.add('chmode');
    loadF();
  }
  lbChip.addEventListener('click', () => {
    const open = !lb.classList.contains('open'); closeBoards();
    if (open) { lb.classList.add('open'); lbChip.setAttribute('aria-expanded', 'true'); loadBoards(); }
  });
  const syncAll = () => slides.forEach(s => { if (s.def === def) s.refreshRail(); });
  function react(kind) { store.set('react:' + def.name, store.get('react:' + def.name) === kind ? null : kind); syncAll(); }
  function renderComments() {
    clist.textContent = '';
    const list = comments();
    if (!list.length) {
      const e = document.createElement('div'); e.className = 'cempty'; e.textContent = 'No comments yet. Be the first!'; clist.appendChild(e); return;
    }
    list.slice().reverse().forEach(c => {
      const row = document.createElement('div'); row.className = 'crow';
      const av = document.createElement('div'); av.className = 'av'; av.textContent = 'P';
      const body = document.createElement('div'); body.className = 'cbody';
      const meta = document.createElement('div'); meta.className = 'cmeta'; meta.textContent = 'Player \u00b7 ' + ago(c.ts);
      const txt = document.createElement('div'); txt.className = 'ctext'; txt.textContent = c.t;
      const del = document.createElement('button'); del.className = 'cdel'; del.type = 'button'; del.textContent = 'Delete';
      del.addEventListener('click', () => { store.set('comments:' + def.name, comments().filter(x => x.id !== c.id)); renderComments(); syncAll(); });
      body.append(meta, txt, del); row.append(av, body); clist.appendChild(row);
    });
  }
  S.openComments = () => {
    if (openSlide) openSlide.closeComments();
    if (S.playing) S.reset();            // a run can't continue behind the comment sheet
    openSlide = S; renderComments(); card.classList.add('cm-open'); feed.style.overflowY = 'hidden';
    if (matchMedia('(hover:hover)').matches) cinput.focus();
  };
  S.closeComments = () => {
    card.classList.remove('cm-open'); cinput.blur(); feed.style.overflowY = '';
    if (openSlide === S) openSlide = null;
  };
  likeBtn.addEventListener('click', () => react('up'));
  dislikeBtn.addEventListener('click', () => react('down'));
  cmtBtn.addEventListener('click', S.openComments);
  const recBtn = q('.recplay');                                                   // "Recorded play": camera on, then the run starts recorded
  if (recBtn) recBtn.addEventListener('click', async e => {
    e.stopPropagation(); if (recBtn.disabled) return;
    recBtn.disabled = true;
    try { if (await recordedPlay(S)) { S.start(); if (!S.playing) recHalt(S); } } finally { recBtn.disabled = false; }   // didn't start: camera off again
  });
  q('.x').addEventListener('click', S.closeComments);
  q('.backdrop').addEventListener('click', S.closeComments);
  cinput.addEventListener('input', () => { post.disabled = !cinput.value.trim(); });
  cform.addEventListener('submit', e => {
    e.preventDefault();
    const t = cinput.value.trim(); if (!t) return;
    const list = comments();
    list.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), t: t.slice(0, 300), ts: Date.now() });
    store.set('comments:' + def.name, list.slice(-200));
    cinput.value = ''; post.disabled = true; renderComments(); clist.scrollTop = 0; syncAll();
  });

  ov.addEventListener('click', S.start);
  slides.push(S);
  S.reset();
  loadBoards();
  io.observe(el);
}

// Game types take turns (def.type from published.js: platformer, puzzle, reflex): the feed doesn't show a type again
// until the others have been seen. shared.typesSeen lists the types seen since the last reset; the next game is of a
// type not in it (picked at random among those), and when there's none (every type seen, or no games of the others) the
// list starts over. Each type has its own queue of games (shared.typeQueue), shuffled, refilled from GAMES when it runs
// out, so a type never runs dry while it has games, and a game comes back only after the rest of its type.
const typeOf = d => d.type || 'other';
function nextGame() {
  const types = [...new Set(GAMES.map(typeOf))];
  if (!types.length) return null;
  let open = types.filter(t => !shared.typesSeen.includes(t));
  if (!open.length) { shared.typesSeen = []; open = types; }
  const t = open[Math.floor(Math.random() * open.length)], q = shared.typeQueue;
  q[t] = (q[t] || []).filter(d => GAMES.includes(d));                           // games that left the feed drop out
  if (!q[t].length) {                                                            // refill: the type's games in a new order, not starting with the last one shown
    q[t] = shuffle(GAMES.filter(d => typeOf(d) === t));
    if (q[t].length > 1 && q[t][0] === shared.lastDef) q[t].push(q[t].shift());
  }
  shared.typesSeen.push(t);
  return q[t].shift();
}
export function addGames(n) { for (let k = 0; k < n; k++) { const d = nextGame(); if (!d) return; addSlide(d); } }
export function startTypes(first) {                                              // a new feed: the queues start over (first: a game shown first)
  shared.typesSeen = first ? [typeOf(first)] : []; shared.typeQueue = {};
  if (first) shared.typeQueue[typeOf(first)] = shuffle(GAMES.filter(d => typeOf(d) === typeOf(first) && d !== first));
}
function addBatch() { addGames(Math.max(12, GAMES.length)); }

function activate(s) {
  if (!s || shared.cur === s) return;
  if (shared.cur) shared.cur.halt();
  closeBoards();
  shared.cur = s; s.reset(); shared.idx = slides.indexOf(s);
  if (shared.idx >= slides.length - 3) addBatch();   // endless feed
  upBtn.disabled = shared.idx === 0;
}

function go(d) {
  if (openSlide) openSlide.closeComments();
  const i = shared.idx + d;
  if (i < 0 || i >= slides.length) return;
  feed.scrollTo({ top: i * feed.clientHeight, behavior: 'smooth' });
}

/* desktop: arrow buttons, keys, wheel. mobile: native swipe via scroll-snap */
upBtn.addEventListener('click', () => { go(-1); upBtn.blur(); });
downBtn.addEventListener('click', () => { go(1); downBtn.blur(); });

addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (k === 'Escape') closeBoards();
  if (shared.view !== 'feed') return;
  if (k === 'Escape' && openSlide) { e.preventDefault(); openSlide.closeComments(); return; }
  if (e.target.closest && e.target.closest('input,textarea')) return;   // typing a comment
  if (document.querySelector('.recdlg')) return;                        // a recording dialog is open over the feed
  // arrows belong to the games and no longer change slides. Stop them scrolling the feed too, except while a platformer is
  // running: Phaser ignores any key press that was already default-prevented, and it blocks the scrolling itself.
  if ((k === 'ArrowUp' || k === 'ArrowDown') && !(shared.cur && shared.cur.playing && shared.cur.def.pubId)) e.preventDefault();
  if (k === 'PageDown' || k === 'j') { e.preventDefault(); go(1); }
  else if (k === 'PageUp' || k === 'k') { e.preventDefault(); go(-1); }
  else if ((k === ' ' || k === 'Enter') && shared.cur && !openSlide && !(e.target.closest && e.target.closest('.nav,.rail,.recplay'))) {
    e.preventDefault(); if (e.repeat) return;
    if (shared.cur.playing) { shared.cur.ctx.onSpace && shared.cur.ctx.onSpace(); } else shared.cur.start();
  }
});

let busy = false, lastWheel = 0;
feed.addEventListener('wheel', e => {
  if (openSlide) return;   // let the comment list scroll
  e.preventDefault(); lastWheel = Date.now();
  if (busy || Math.abs(e.deltaY) < 8) return;
  busy = true; go(e.deltaY > 0 ? 1 : -1);
  const release = () => { if (Date.now() - lastWheel > 100) busy = false; else setTimeout(release, 60); };
  setTimeout(release, 550);
}, { passive: false });

