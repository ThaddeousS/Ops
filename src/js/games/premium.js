// What a creation needs Premium for, and whether it may be published. The server checks the same when a game is
// published: keep server/src/premium.js in step (server/test/billing.test.js compares the lists).
import { canPublish, getPubs } from '../store/storage.js';
import { hasPremium } from '../home/looks.js';
import { publishLimit, publishPremium } from '../home/plans.js';
import { BALLS, COLLECTS, ENEMY_SKINS, LIQUIDS, MATS } from './data.js';
import { BACKS } from './pairs/logic.js';
import { PICTURES, isWebPic } from './pictured/engine.js';
import { MUSIC_TRACKS } from './sfx.js';

const thing = o => o.kind === 'enemy' ? (ENEMY_SKINS[o.type || 'walk'] || [])[o.skin] : o.kind === 'liquid' ? LIQUIDS.find(l => l.tex === o.tex)
  : o.kind === 'collectable' ? COLLECTS.find(c => c.key === o.ctype) : o.kind === 'ball' ? BALLS.find(b => b.key === o.btype)
    : MATS[o.kind] ? MATS.triangle.find(m => m.tex === o.tex) : null;

// labels of the premium things a record uses: a level's materials and objects, a Pictured puzzle's picture, a Sticker Spot background, a Pairs game's card back, Use Images, the music
export function premiumIn(rec) {
  if (!rec) return [];
  const out = (rec.level || []).map(o => { const k = thing(o); return k && k.premium ? k.label + (o.kind === 'enemy' ? ' enemy' : '') : null; });
  if (rec.mode === 'pictured' || rec.mode === 'stickers') { const p = PICTURES.find(x => x.id === rec.pic); out.push(isWebPic(rec.pic) ? 'Web picture' : p && p.premium ? p.name + ' picture' : null); }
  if (rec.mode !== 'pictured' && rec.useImgs === true && Object.keys(rec).some(k => /^img\d+$/.test(k) && rec[k])) out.push('Use Images');
  if (rec.mode === 'pairs') { const b = BACKS.find(x => x.id === rec.back); if (b && b.premium) out.push(b.name + ' card back'); }
  const t = MUSIC_TRACKS.find(x => x.id === rec.music); if (t && t.premium) out.push(t.label + ' music');
  return [...new Set(out.filter(Boolean))];
}

// may this creation be published now? If not, a dialog says why. What its published version already has may stay.
export function mayPublish(id, rec) {
  if (!canPublish(id)) { publishLimit(); return false; }
  if (hasPremium()) return true;
  const had = premiumIn(getPubs().find(r => r.id === id)), items = premiumIn(rec()).filter(x => !had.includes(x));
  if (items.length) publishPremium(items);
  return !items.length;
}
