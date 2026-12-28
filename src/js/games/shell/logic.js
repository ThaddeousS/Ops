// Shell Game's rules that don't need a screen and no imports, so scripts/make-seeded.js can load it in Node: the
// settings, and the plan of a round (what's under which cup, and the swaps).
export const RIGHT = 100, WRONG = 50;                                             // a right guess gives, a wrong one takes off (never below 0)
export const BONUS = 100;                                                         // on top of a right guess: 1 less for every tenth of a second since the shuffle ended
export const tenths = ms => Math.floor(Math.max(0, ms) / 100);
export const bonusAt = ms => Math.max(0, BONUS - tenths(ms));
export const CUPS = { min: 3, max: 7, def: 3 }, ROUNDS = { min: 1, max: 4, def: 3 }, WRONGS = 6;   // WRONGS: the most wrong objects; always at most one less than the cups
export const SPEEDS = [                                                           // ms: one swap in the first round; n: swaps in a round, one more for each cup over 3
  { id: 'slow', name: 'Slow', ms: 640, n: 6 }, { id: 'normal', name: 'Normal', ms: 450, n: 8 }, { id: 'fast', name: 'Fast', ms: 310, n: 10 }, { id: 'crazy', name: 'Crazy', ms: 215, n: 13 }];
// the objects: an outline on a 100 x 100 square, filled with a material tile or a picture; tex: what it's made of as a wrong object
const STAR = 'M' + Array.from({ length: 10 }, (_, i) => { const a = Math.PI * (i / 5 - .5), r = i % 2 ? 22 : 48; return (50 + r * Math.cos(a)).toFixed(1) + ' ' + (53 + r * Math.sin(a)).toFixed(1); }).join('L') + 'z';
export const OBJECTS = [
  { id: 'ball', name: 'Ball', tex: 'marble', d: 'M50 6A44 44 0 0 1 50 94A44 44 0 0 1 50 6z' },
  { id: 'block', name: 'Block', tex: 'wood', d: 'M20 10H80A10 10 0 0 1 90 20V80A10 10 0 0 1 80 90H20A10 10 0 0 1 10 80V20A10 10 0 0 1 20 10z' },
  { id: 'star', name: 'Star', tex: 'gold', d: STAR },
  { id: 'heart', name: 'Heart', tex: 'brick', d: 'M50 92C20 68 6 52 6 33C6 18 17 9 28 9C38 9 46 15 50 24C54 15 62 9 72 9C83 9 94 18 94 33C94 52 80 68 50 92z' },
  { id: 'gem', name: 'Gem', tex: 'grass', d: 'M26 12H74L95 38L50 92L5 38z' },
  { id: 'pyramid', name: 'Pyramid', tex: 'sand', d: 'M50 8L95 90H5z' },
  { id: 'moon', name: 'Moon', tex: 'stone', d: 'M60 7A44 44 0 1 0 93 66A37 37 0 0 1 60 7z' },
  { id: 'drop', name: 'Drop', tex: 'ice', d: 'M50 5C64 30 84 44 84 62A34 32 0 0 1 16 62C16 44 36 30 50 5z' }];
export const TEXTURES = [                                                         // tiles from games/materials.js; c: the outline
  { id: 'gold', name: 'Gold', c: '#7a5a08' }, { id: 'brick', name: 'Brick', c: '#5e2216' }, { id: 'stone', name: 'Stone', c: '#3f454e' }, { id: 'wood', name: 'Wood', c: '#5a371a' }, { id: 'marble', name: 'Marble', c: '#6e675d' },
  { id: 'ice', name: 'Ice', c: '#336f90' }, { id: 'grass', name: 'Grass', c: '#22562a' }, { id: 'sand', name: 'Sand', c: '#7f5c20' }, { id: 'dirt', name: 'Dirt', c: '#472a12' }];
export const objectOf = id => OBJECTS.find(o => o.id === id) || OBJECTS[0];
export const texOf = id => TEXTURES.find(t => t.id === id) || TEXTURES[0];
export const speedOf = id => SPEEDS.find(s => s.id === id) || SPEEDS[1];
export const FASTER = .2;                                                         // each round shuffles this much faster than the one before
export const swapTime = (id, round) => speedOf(id).ms / Math.pow(1 + FASTER, Math.max(0, round - 1));   // ms a swap takes in this round (from 1)
export const roundsText = n => n + (n === 1 ? ' round' : ' rounds');
const whole = (n, lo, hi, def) => { const v = n == null ? NaN : Math.round(+n); return Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : def)); };
export function tidyBase(r) {                                                     // everything but the pictures (engine.js tidyShell does those too)
  r.cups = whole(r.cups, CUPS.min, CUPS.max, CUPS.def); r.rounds = whole(r.rounds, ROUNDS.min, ROUNDS.max, ROUNDS.def); r.wrong = whole(r.wrong, 0, r.cups - 1, 0);
  r.speed = speedOf(r.speed).id; r.good = objectOf(r.good).id; r.tex = texOf(r.tex).id;
  const used = new Set([r.good]);                                                 // the right object and the wrong ones are all different
  for (let k = 0; k < WRONGS; k++) { let id = r['bad' + k]; if (!OBJECTS.some(o => o.id === id) || used.has(id)) id = OBJECTS.find(o => !used.has(o.id)).id; used.add(id); r['bad' + k] = id; }
  return r;
}
// A round: { under: what each cup hides (0 the right object, 1.. a wrong one, null nothing), swaps: a list of steps, each
// one or two pairs of places that trade cups at once }. A bit over half of the steps move the right cup, and no step
// repeats the one before (that would only undo it).
export function plan(rec, rnd = Math.random) {
  const n = rec.cups, sp = speedOf(rec.speed), under = Array.from({ length: n }, (_, i) => i <= rec.wrong ? i : null);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [under[i], under[j]] = [under[j], under[i]]; }
  let at = under.indexOf(0), last = '';
  const swaps = [], other = not => { let q; do q = Math.floor(rnd() * n); while (not.includes(q)); return q; };
  while (swaps.length < sp.n + n - 3) {
    const a = rnd() < .55 ? at : other([]), b = other([a]), key = Math.min(a, b) + '-' + Math.max(a, b); if (key === last) continue; last = key;
    const step = [[a, b]]; if (n > 3 && rnd() < .3) { const c = other([a, b]); step.push([c, other([a, b, c])]); }
    step.forEach(([p, q]) => { if (at === p) at = q; else if (at === q) at = p; });
    swaps.push(step);
  }
  return { under, swaps, at };                                                    // at: the place the right cup ends up in
}
// points with `right` of the rounds guessed right, each in ms (the wrong ones after them): the sample boards
export const pointsFor = (rec, right, ms) => Math.max(0, right * (RIGHT + bonusAt(ms)) - (rec.rounds - right) * WRONG);
