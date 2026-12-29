import { getLimits, records } from './store.js';
import { syncPubGames } from '../games/published.js';

/* ---- in-progress creations: saved after every edit, listed on the home page.
   Stored on the server (or locally when offline): see store.js ---- */
const okRec = r => r && Array.isArray(r.level) && r.kind !== 'maze' && r.player;   // drops records from the old grid-maze build
const drafts = () => records('drafts'), pubs = () => records('published');   // looked up on use: no cross-module reads at load time
// A level another player made (a friend's published level) is drawn as SVG markup and played, so keep only plain values:
// finite numbers, booleans, and short strings without markup characters. Anything else (objects, markup, huge lists) is dropped. (80 fields: a Pairs game can have a picture and a credit for each of 20 pairs.)
const plain = v => typeof v === 'number' ? (Number.isFinite(v) ? v : undefined) : typeof v === 'boolean' ? v
  : typeof v === 'string' && v.length <= 40 && !/[<>&"'`]/.test(v) ? v : undefined;
const plainObj = o => { const out = {}; if (o && typeof o === 'object' && !Array.isArray(o)) for (const k of Object.keys(o).slice(0, 80)) { const v = plain(o[k]); if (v !== undefined) out[k] = v; } return out; };
export function cleanRec(r) {
  if (!okRec(r) || typeof r.id !== 'string' || !/^[a-z0-9]{1,40}$/i.test(r.id)) return null;
  const out = plainObj(r);
  out.name = (typeof r.name === 'string' ? r.name.replace(/[<>&"`]/g, '').slice(0, 40) : '') || 'Untitled';
  out.player = plainObj(r.player);
  out.level = r.level.slice(0, 400).map(plainObj).filter(o => typeof o.kind === 'string');
  return out;
}
export const getDrafts = () => drafts().all().filter(okRec);
export const saveDraft = dr => drafts().put(dr);
export const deleteDraft = id => drafts().remove(id);
export const getPubs = () => pubs().all().filter(okRec);
export const savePub = rec => { pubs().put(rec); syncPubGames(); };                      // keyed by the draft it came from: publishing again replaces the old version
// is a draft the same game as its published copy? The name and save time don't count, nor do key order, empty fields
// or the last digits of positions (a level saved again without a change can differ there)
const sameKey = r => JSON.stringify(r, (k, v) => typeof v === 'number' ? Math.round(v * 1e6) / 1e6
  : v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().filter(x => v[x] != null).map(x => [x, v[x]])) : v);
const bare = ({ name, updated, ...rest }) => rest;
export const sameGame = (dr, pb) => sameKey(bare(dr)) === sameKey(bare(pb));
// may this creation go live? One that's already published may always be published again
export const canPublish = id => pubs().all().some(r => r.id === id) || pubs().all().length < getLimits().games;
export const deletePub = id => { pubs().remove(id); syncPubGames(); };
