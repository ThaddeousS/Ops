import { records } from './store.js';
import { syncPubGames } from './published.js';

/* ---- in-progress creations: saved after every edit, listed on the home page.
   Stored on the server (or locally when offline): see store.js ---- */
const okRec = r => r && Array.isArray(r.level) && r.kind !== 'maze' && r.player;   // drops records from the old grid-maze build
const drafts = () => records('drafts'), pubs = () => records('published');   // looked up on use: no cross-module reads at load time
export const getDrafts = () => drafts().all().filter(okRec);
export const saveDraft = dr => drafts().put(dr);
export const deleteDraft = id => drafts().remove(id);
export const getPubs = () => pubs().all().filter(okRec);
export const savePub = rec => { pubs().put(rec); syncPubGames(); };                      // keyed by the draft it came from: publishing again replaces the old version
export const deletePub = id => { pubs().remove(id); syncPubGames(); };
