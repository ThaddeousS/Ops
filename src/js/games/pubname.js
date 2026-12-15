import { GAMES } from './index.js';
import { hasBadWords } from '../badwords.js';
import { api, storeMode } from '../../store/store.js';

// The checks a published minigame's name has to pass (the platformer / maze toolbar and the Pictured creator):
// not empty, not already taken by another minigame in the feed (or, on the server, by another player's published
// game), no cursing or slurs. In server mode the server has
// the last word (POST /api/check-name); if it can't be reached within 4 s, the page's own answer stands.
// Resolves to '' when the name is fine, else the message to show. selfId: the record being (re)published.
export async function nameProblem(v, selfId) {
  if (!v) return 'Give your minigame a name.';
  if (GAMES.some(g => g.name.toLowerCase() === v.toLowerCase() && g.pubId !== selfId)) return 'There\u2019s already a minigame with that name. Try another.';
  let ok = !hasBadWords(v), taken = false;
  if (ok && storeMode() === 'server') {
    try { ok = await Promise.race([api('POST', '/check-name', { name: v }).then(r => { taken = !!(r && r.reason === 'taken'); return !!(r && r.ok); }), new Promise(r => setTimeout(() => r(ok), 4000))]); }
    catch (e) { if (e.status === 400) ok = false; }                                   // unreachable: keep the page's own answer
  }
  if (taken) return 'Another player already published a game with that name. Try another.';   // the shared feed: names are leaderboard keys
  return ok ? '' : 'That name has words that aren\u2019t allowed. Try another.';
}
