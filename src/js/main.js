import './upright.js';                              // first: a phone on its side still shows the app upright
import '../styles/index.css';                       // every stylesheet, in cascade order (src/styles/)
import { shared } from './store/state.js';
import { initStore, profileShown, whenShown } from './store/store.js';
import { fetchSfx } from './games/sfx.js';
import { backfillScores } from './social.js';
import { GAMES } from './games/index.js';
import { getDrafts, getPubs } from './store/storage.js';
import { loadShared, syncPubGames } from './games/published.js';
import { PUZ_VIEWS, curBlank, curScroll, show } from './view.js';
const viewOf = r => PUZ_VIEWS.includes(r.mode) ? r.mode : 'platformer';   // the creator a record opens in
import { MODES, setupMode, templateMode } from './picker.js';

const fromHash = () => {                                  // -> [view, argument]
  const h = location.hash, m = /^#build-([a-z]+?)(-blank)?(-auto)?$/.exec(h), su = /^#setup-([a-z]+)$/.exec(h), e = /^#edit-([a-z0-9]+)$/.exec(h), g = /^#game-([a-z0-9]+)$/.exec(h), pr = /^#player-([A-Za-z0-9_]{3,20})$/.exec(h);
  if (g) { const fp = shared.friendPub, pb = getPubs().find(x => x.id === g[1]) || (fp && fp.id === g[1] ? fp : null); if (pb) return [viewOf(pb), pb.mode, null, pb.id]; }
  if (pr) return ['player', pr[1]];
  if (h === '#profile-edit') return ['editprofile'];
  if (h === '#plans' || h === '#plans-thanks') return ['plans', h === '#plans-thanks' ? 'thanks' : null];   // thanks: back from paying
  if (h === '#runs') return ['runs'];
  if (e) { const dr = getDrafts().find(x => x.id === e[1]); if (dr) return [viewOf(dr), dr.mode, dr.id]; }
  if (h === '#build-pictured') return ['pictured', 'pictured'];
  if (h === '#build-match') return ['match', 'match'];
  if (h === '#build-pairs') return ['pairs', 'pairs'];
  if (h === '#build-stickers') return ['stickers', 'stickers'];
  if (h === '#build-shell') return ['shell', 'shell'];
  if (h === '#build-cupcount') return ['cupcount', 'cupcount'];
  if (h === '#build-digdown') return ['digdown', 'digdown'];
  if (h === '#build-recall') return ['recall', 'recall'];
  if (h === '#build-ghosts') return ['ghosts', 'ghosts'];
  if (h === '#build-stack') return ['stack', 'stack'];
  if (h === '#build-target') return ['target', 'target'];
  if (h === '#build-sling') return ['sling', 'sling'];
  if (h === '#build-parking') return ['parking', 'parking'];
  if (h === '#build-pipes') return ['pipes', 'pipes'];
  if (h === '#build-copycat') return ['copycat', 'copycat'];
  if (h === '#build-archery') return ['archery', 'archery'];
  if (h === '#build-fruitdrop') return ['fruitdrop', 'fruitdrop'];
  if (h === '#build-wingit') return ['wingit', 'wingit'];
  if (h === '#build-bricks') return ['bricks', 'bricks'];
  if (h === '#build-balloon') return ['balloon', 'balloon'];
  if (h === '#build-notedrop') return ['notedrop', 'notedrop'];
  if (h === '#build-dropcatch') return ['dropcatch', 'dropcatch'];
  if (h === '#play') return ['feed']; if (h === '#create') return ['create']; if (h === '#create-style') return ['direction']; /* the art style screen is gone: old links go to the scroll direction */ if (h === '#create-platformer') return ['direction']; if (h === '#create-puzzle') return ['puzzle']; if (h === '#create-memory') return ['memory']; if (h === '#create-reflex') return ['reflex']; if (h === '#create-tiles') return ['puzzle']; /* Tiles was removed: old links go to the puzzle types */ if (h === '#create-static') return ['template', 'static']; if (h === '#create-maze') return ['template', 'maze']; if (su && MODES.includes(su[1]) && su[1] !== 'static') return ['setup', su[1]];
  if (m && MODES.includes(m[1])) return ['platformer', m[1], null, null, !!m[2], m[3] ? 'auto' : 'manual'];
  return ['home'];
};
document.getElementById('homeBtn').addEventListener('click', () => {   // from a friend's level: back to their profile
  if ((shared.view === 'platformer' || PUZ_VIEWS.includes(shared.view)) && shared.curPub && shared.curPub.by) show('player', shared.curPub.by); else show('home');
});
initStore().then(() => {                                  // player data first (server, or this browser when offline)
  addEventListener('hashchange', async () => {
    // leaving the Edit profile page with unapplied changes (browser back, a changed address): stay, and ask first
    const g = shared.leaveGuard;
    if (g && shared.view === 'editprofile' && location.hash !== '#profile-edit' && g.dirty()) {
      const target = location.hash;
      history.pushState(null, '', '#profile-edit');                     // back on the page while asking (pushState fires no hashchange)
      if (g.busy() || !await g.confirm()) return;
      shared.leaveGuard = null;
      location.hash = target;                                          // go on: this runs again, now without the check
      return;
    }
    const [v, a, id, pid, bl, sc] = fromHash(); if (v !== shared.view || (v === 'player' && a !== shared.playerName) || (v === 'setup' && a !== setupMode) || (v === 'template' && a !== templateMode) || (v === 'platformer' && (a !== shared.scrollMode || (!!bl && !shared.curDraft.id) !== curBlank || (!shared.curDraft.id && !pid && a !== 'static' && a !== 'maze' && sc !== curScroll) || (id || null) !== shared.curDraft.id || (pid || null) !== (shared.curPub && shared.curPub.id || null))) || (PUZ_VIEWS.includes(v) && ((id || null) !== shared.curDraft.id || (pid || null) !== (shared.curPub && shared.curPub.id || null)))) show(v, a, true, id, pid, bl, sc); });
  syncPubGames();
  const [v, a, id, pid, bl, sc] = fromHash(); show(v, a, true, id, pid, bl, sc);
  profileShown();                                         // the first screen is up: everything else loads in the background from here
  whenShown(() => {
    fetchSfx().catch(() => {});                           // the sounds, ready for the first game (server build)
    loadShared();                                         // everyone's published games
    backfillScores(GAMES);                                // put bests this player already had on the leaderboards
  });
});
