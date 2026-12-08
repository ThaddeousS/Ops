import '../styles.css';
import { shared } from './state.js';
import { initStore } from './store.js';
import { backfillScores } from './social.js';
import { GAMES } from './games/index.js';
import { getDrafts, getPubs } from './storage.js';
import { syncPubGames } from './published.js';
import { curBlank, curScroll, show } from './view.js';
import { MODES, setupMode, templateMode } from './picker.js';

const fromHash = () => {                                  // -> [view, argument]
  const h = location.hash, m = /^#build-([a-z]+?)(-blank)?(-auto)?$/.exec(h), su = /^#setup-([a-z]+)$/.exec(h), e = /^#edit-([a-z0-9]+)$/.exec(h), g = /^#game-([a-z0-9]+)$/.exec(h);
  if (g) { const pb = getPubs().find(x => x.id === g[1]); if (pb) return ['platformer', pb.mode, null, pb.id]; }
  if (e) { const dr = getDrafts().find(x => x.id === e[1]); if (dr) return ['platformer', dr.mode, dr.id]; }
  if (h === '#play') return ['feed']; if (h === '#create') return ['create']; if (h === '#create-platformer') return ['direction']; if (h === '#create-puzzle') return ['puzzle']; if (h === '#create-tiles') return ['tiles']; if (h === '#create-static') return ['template', 'static']; if (h === '#create-maze') return ['template', 'maze']; if (su && MODES.includes(su[1]) && su[1] !== 'static') return ['setup', su[1]];
  if (m && MODES.includes(m[1])) return ['platformer', m[1], null, null, !!m[2], m[3] ? 'auto' : 'manual'];
  return ['home'];
};
document.getElementById('homeBtn').addEventListener('click', () => show('home'));
initStore().then(() => {                                  // player data first (server, or this browser when offline)
  addEventListener('hashchange', () => { const [v, a, id, pid, bl, sc] = fromHash(); if (v !== shared.view || (v === 'setup' && a !== setupMode) || (v === 'template' && a !== templateMode) || (v === 'platformer' && (a !== shared.scrollMode || (!!bl && !shared.curDraft.id) !== curBlank || (!shared.curDraft.id && !pid && a !== 'static' && a !== 'maze' && sc !== curScroll) || (id || null) !== shared.curDraft.id || (pid || null) !== (shared.curPub && shared.curPub.id || null)))) show(v, a, true, id, pid, bl, sc); });
  syncPubGames();
  backfillScores(GAMES);                                  // put bests this player already had on the leaderboards
  const [v, a, id, pid, bl, sc] = fromHash(); show(v, a, true, id, pid, bl, sc);
});
