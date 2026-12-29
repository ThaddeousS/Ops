// Cup Count's rules that don't need a screen, so scripts/make-seeded.js can load them in Node: the settings, and the
// plan of a run (which cup each object jumps from and to). The objects and their textures are the Shell Game's.
import { objectOf, texOf } from '../shell/logic.js';
export const RIGHT = 100, WRONG = 50;                                             // a cup guessed right gives, one guessed too high or too low takes off (the total is never below 0)
export const BONUS = 100, BONUS_MS = 200;                                         // on top of every right cup: 1 less for every BONUS_MS from the last jump to Check (gone after 20 s)
export const bonusAt = ms => Math.max(0, BONUS - Math.floor(Math.max(0, ms) / BONUS_MS));
export const CUPS = { min: 2, max: 6, def: 3 }, EACH = { min: 1, max: 8, def: 3 }, JUMPS = { min: 2, max: 24, def: 8 };   // EACH: objects in every cup at the start
export const SPEEDS = [                                                           // ms: from one jump to the next
  { id: 'slow', name: 'Slow', ms: 1250 }, { id: 'normal', name: 'Normal', ms: 900 }, { id: 'fast', name: 'Fast', ms: 640 }, { id: 'crazy', name: 'Crazy', ms: 440 }];
export const speedOf = id => SPEEDS.find(s => s.id === id) || SPEEDS[1];
const whole = (n, { min, max, def }) => { const v = n == null ? NaN : Math.round(+n); return Math.max(min, Math.min(max, Number.isFinite(v) ? v : def)); };
export function tidyBase(r) {                                                     // everything but the picture (engine.js tidyCups does that too)
  r.cups = whole(r.cups, CUPS); r.each = whole(r.each, EACH); r.jumps = whole(r.jumps, JUMPS);
  r.speed = speedOf(r.speed).id; r.good = objectOf(r.good).id; r.tex = texOf(r.tex).id;
  return r;
}
// { hops: [[from, to], ...], counts: what's in each cup after them }. Every jump is a random object from a random cup
// that has one, to another random cup. At least one cup ends up different from the start.
export function plan(rec, rnd = Math.random) {
  for (let tries = 0; ; tries++) {
    const counts = Array(rec.cups).fill(rec.each), hops = [];
    while (hops.length < rec.jumps) {
      let k = Math.floor(rnd() * rec.cups * rec.each), from = 0;                  // a random object, wherever it is by now
      while (k >= counts[from]) k -= counts[from++];
      const to = (from + 1 + Math.floor(rnd() * (rec.cups - 1))) % rec.cups;
      counts[from]--; counts[to]++; hops.push([from, to]);
    }
    if (tries > 50 || counts.some(c => c !== rec.each)) return { hops, counts };
  }
}
// points with `right` of the cups guessed right, checked after ms
export const pointsFor = (rec, right, ms) => Math.max(0, right * (RIGHT + bonusAt(ms)) - (rec.cups - right) * WRONG);
