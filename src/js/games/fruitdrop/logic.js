// Fruit Drop's rules that don't need a screen: the settings, and the plan of a run (what falls where, and when).
// Imports only ramp.js, so it can be loaded in Node (scripts/make-seeded.js, tests).
// The play area is W wide on every screen; a fruit falls from HANG (its middle, in the trees) to RIM (the basket).
import { rampAt } from '../ramp.js';

export const TIME_MS = 30000, PTS = 10;                                          // a run's length; what a right fruit scores, and what catching a wrong one or dropping a right one takes off
export const W = 600, HANG = 205, RIM = 672, FEET = 890, HALF = 66;               // HALF: how far from the basket's middle a fruit is still caught
// name, plural, colour (a picture's rim). Art: fruitdrop-data.js
export const FRUITS = [
  ['apple', 'Apple', 'apples', '#e5383b'], ['orange', 'Orange', 'oranges', '#fb8b24'], ['banana', 'Banana', 'bananas', '#ffd23f'], ['pear', 'Pear', 'pears', '#a7c957'],
  ['cherry', 'Cherry', 'cherries', '#b5123b'], ['lemon', 'Lemon', 'lemons', '#fff04d'], ['peach', 'Peach', 'peaches', '#ff9e9e'], ['plum', 'Plum', 'plums', '#7b3fa0'],
  ['coconut', 'Coconut', 'coconuts', '#8b5a2b'], ['avocado', 'Avocado', 'avocados', '#4f7942']
].map(([id, name, many, c]) => ({ id, name, many, c }));
export const SPEEDS = [                                                          // ms: how long a fruit takes to fall at the start of a run
  { id: 'slow', name: 'Slow', ms: 2700 }, { id: 'normal', name: 'Normal', ms: 2100 }, { id: 'fast', name: 'Fast', ms: 1600 }, { id: 'crazy', name: 'Crazy', ms: 1200 }];
export const RUNS = [                                                            // v: the character's top speed, in units a second
  { id: 'slow', name: 'Slow', v: 260 }, { id: 'normal', name: 'Normal', v: 380 }, { id: 'fast', name: 'Fast', v: 520 }, { id: 'crazy', name: 'Crazy', v: 720 }];
export const WHO = [{ id: 'boy', name: 'Boy' }, { id: 'girl', name: 'Girl' }];       // the character, and its skin
export const TONES = [{ id: 'light', name: 'Light' }, { id: 'medium', name: 'Medium' }, { id: 'dark', name: 'Dark' }];
export const COUNT = { min: 5, max: 40, def: 20 };                               // right fruit in a run
export const BADS = { min: 1, max: 5, def: 3 };                                  // kinds of wrong fruit
export const fruitOf = id => FRUITS.find(f => f.id === id) || FRUITS[0];
export const speedOf = id => SPEEDS.find(s => s.id === id) || SPEEDS[1];
export const runOf = id => RUNS.find(s => s.id === id) || RUNS[1];
const whole = (n, r) => Math.max(r.min, Math.min(r.max, Math.round(+n) || r.def));
export function tidyBase(r) {                                                    // everything but the pictures (engine.js tidyFruit does those too)
  r.speed = speedOf(r.speed).id; r.run = runOf(r.run).id; r.good = fruitOf(r.good).id;
  r.who = (WHO.find(w => w.id === r.who) || WHO[0]).id; r.tone = (TONES.find(t => t.id === r.tone) || TONES[0]).id;
  r.count = whole(r.count, COUNT); r.bads = whole(r.bads, BADS);
  const used = new Set([r.good]);                                                // the right fruit and the wrong ones are all different
  for (let k = 0; k < BADS.max; k++) { let id = r['bad' + k]; if (!FRUITS.some(f => f.id === id) || used.has(id)) id = FRUITS.find(f => !used.has(f.id)).id; used.add(id); r['bad' + k] = id; }
  return r;
}
// The run: [{ k: 0 the right fruit, 1.. a wrong one, x, drop, land }] in ms of play, in the order they drop. Exactly
// rec.count right ones, spread over the whole run, each close enough to the one before that the character can run there
// in time, so all of them can be caught. Wrong ones fall in between, never on top of a right one's landing.
export function plan(rec, rnd = Math.random) {
  const ms = speedOf(rec.speed).ms, v = runOf(rec.run).v, n = rec.count, from = ms + 200, span = TIME_MS - 300 - from;
  const fall = at => { let d = at - ms; for (let i = 0; i < 4; i++) d = at - ms / rampAt(d); d = Math.max(0, d); return { drop: d, land: Math.min(TIME_MS - 100, d + ms / rampAt(d)) }; };   // falls get quicker as the run goes on (ramp.js)
  const good = Array.from({ length: n }, (_, i) => ({ k: 0, ...fall(from + (i + .2 + rnd() * .6) * span / n) })).sort((a, b) => a.land - b.land);
  let x = W / 2, t = 0;
  good.forEach(o => { const far = v * (o.land - t) / 1000 * .7, a = Math.max(60, x - far), b = Math.min(W - 60, x + far); o.x = x = a + rnd() * (b - a); t = o.land; });
  const bad = [], m = Math.max(14, Math.round(n * .9));
  for (let i = 0; i < m; i++) {
    const f = fall(from - ms * .3 + (i + rnd()) * (span + ms * .3) / m), k = 1 + Math.floor(rnd() * rec.bads);
    for (let j = 0; j < 20; j++) {
      const q = 45 + rnd() * (W - 90), near = (o, dt, dx) => Math.abs(o.land - f.land) < dt && Math.abs(o.x - q) < dx;
      if (good.some(o => near(o, 450, HALF * 2 + 10)) || bad.some(o => near(o, 260, 80))) continue;
      bad.push({ k, x: q, ...f }); break;                                         // no free spot found: this one is left out
    }
  }
  return [...good, ...bad].sort((a, b) => a.drop - b.drop);
}
// a good player's points: the sample boards (server/scripts/seed.js copies this sum)
// The bracket is the share caught; each one missed takes as much off as a caught one gives.
export const goodScore = r => Math.round(r.count * (2 * (.98 - (r.count - 5) * .004 - (2700 - speedOf(r.speed).ms) / 1500 * .12) - 1)) * PTS;
