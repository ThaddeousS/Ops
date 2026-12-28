// Sticker Spot's rules that don't need a screen: how many stickers, where they may go, and what a guess is worth.
// Imports only Pairs' rules (its symbols are the stickers), because scripts/make-seeded.js loads this file in Node.
// A game is a background picture and a list of stickers, level: [{ kind: 'sticker', s, x, y }]: s a symbol's id, each
// once; x, y the sticker's middle as shares of the background's width and height. Later ones lie on top.
import { SYMS, mix } from '../pairs/logic.js';

export { SYMS, mix };
export const COUNT = { min: 2, max: 12, def: 5 };
export const SIZE = .15;                                                         // a sticker's width, as a share of the background's
export const ASPECT = .75;                                                       // the background's height for its width
export const MAX_PTS = 1000;                                                     // the most one sticker scores
const EXACT = .012, FAR = .4;                                                    // distances in background widths: full points up to EXACT, none from about FAR

const clampTo = (v, m) => Math.round(Math.max(m, Math.min(1 - m, v)) * 1e4) / 1e4;
export const fitX = x => clampTo(+x || 0, SIZE / 2 + .005), fitY = y => clampTo(+y || 0, SIZE / ASPECT / 2 + .005);   // the whole sticker on the background
export const gap = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * ASPECT);        // in background widths
export const pointsFor = d => Math.round(MAX_PTS * Math.pow(Math.max(0, 1 - Math.max(0, d - EXACT) / FAR), 1.5));   // 5% off about 860, 10% 690, 20% 390
// a random spot, away from the stickers already there
export function freeSpot(level, rnd = Math.random) {
  let best = null;
  for (let i = 0; i < 24; i++) {
    const p = { x: fitX(rnd()), y: fitY(rnd()) }, d = level.reduce((m, o) => Math.min(m, gap(o, p)), 9);
    if (!best || d > best.d) best = { p, d };
  }
  return best.p;
}
export const scatter = (list, rnd = Math.random) => list.reduce((out, o) => { out.push({ ...o, ...freeSpot(out, rnd) }); return out; }, []);
export const newStickers = (n, rnd = Math.random) => scatter(mix(SYMS, rnd).slice(0, n).map(s => ({ kind: 'sticker', s: s.id })), rnd);
export function tidyBase(r) {                                                    // everything but the pictures (engine.js tidyStickers does those too)
  const seen = new Set(), level = [];
  (Array.isArray(r.level) ? r.level : []).forEach(o => { if (o && SYMS.some(s => s.id === o.s) && !seen.has(o.s) && level.length < COUNT.max) { seen.add(o.s); level.push({ kind: 'sticker', s: o.s, x: fitX(o.x), y: fitY(o.y) }); } });
  SYMS.forEach((s, i) => { if (level.length < COUNT.min && !seen.has(s.id)) level.push({ kind: 'sticker', s: s.id, x: i ? .7 : .3, y: .5 }); });
  r.level = level;
  return r;
}
// a good player's points: the sample boards (server/scripts/seed.js copies this sum). More stickers are harder to keep in mind
export const goodScore = r => Math.round(r.level.length * MAX_PTS * (.96 - r.level.length * .025));
