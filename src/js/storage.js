import { store } from './feed.js';
import { syncPubGames } from './published.js';

/* ---- in-progress creations: saved after every edit, listed on the home page ---- */
const okRec = r => r && Array.isArray(r.level) && r.kind !== 'maze' && r.player;   // drops records from the old grid-maze build
export const getDrafts = () => { const d = store.get('drafts'); return Array.isArray(d) ? d.filter(okRec) : []; };
export const saveDraft = dr => store.set('drafts', [dr, ...getDrafts().filter(x => x.id !== dr.id)].slice(0, 30));
export const deleteDraft = id => store.set('drafts', getDrafts().filter(x => x.id !== id));
export const getPubs = () => { const d = store.get('published'); return Array.isArray(d) ? d.filter(okRec) : []; };
export const savePub = rec => {                                                         // keyed by the draft it came from: publishing again replaces the old version
  store.set('published', [rec, ...getPubs().filter(x => x.id !== rec.id)].slice(0, 30)); syncPubGames();
};
export const deletePub = id => { store.set('published', getPubs().filter(x => x.id !== id)); syncPubGames(); };
