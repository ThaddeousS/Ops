// Ghost Hunt's rules that don't need a screen, so scripts/make-seeded.js can load them in Node: the settings, the patrol
// patterns and where a ghost is on one, and the points. No imports.
// Places are shares of the play area (0 to 1 both ways), which fills the player's screen: a path stretches with it, so a
// ghost takes as long round it on every screen.
export const LOOK_MS = 3000, TIME_MS = 30000;                                     // how long the ghosts show, and how long there is to catch them
export const RIGHT = 100, BONUS = 20;                                             // points a ghost; and, once all are caught, for every second left (counted in tenths)
export const LIGHT = .115;                                                        // the light's radius at 100% (of the square root of the play area's size)
export const GLOW = { min: 75, max: 125, def: 100 };                              // the light's radius the maker picks, in percent (rec.light)
export const HOLD = { min: 1, max: 2, def: 1 };                                   // how long it must be on a ghost to catch it, in seconds, by tenths (rec.hold)
export const COUNT = { min: 2, max: 12, def: 5 };
export const SPEEDS = [                                                           // v: shares of the play area a second
  { id: 'slow', name: 'Slow', v: .15 }, { id: 'normal', name: 'Normal', v: .24 }, { id: 'fast', name: 'Fast', v: .35 }, { id: 'crazy', name: 'Crazy', v: .5 }];
export const REACH = { min: 6, max: 41, def: 20 };                                // a pattern's size: how far it reaches from its middle, in hundredths of the play area
export const SIZE = { min: 60, max: 180, def: 100 };                              // a ghost's size, in percent
const OLD = { small: 12, medium: 20, large: 32 };                                 // records from the first version have s, one of these, instead of r
export const EDGE = .09;                                                          // ghosts keep this far from the play area's edges, where they have to stay on it
export const speedOf = id => SPEEDS.find(s => s.id === id) || SPEEDS[1];

// A pattern: its corners or curve in a box from -1 to 1, as a list of points. back: at the end it returns the way it came;
// otherwise the end joins the start.
const TAU = Math.PI * 2, curve = (n, f) => Array.from({ length: n }, (_, i) => f(i / n)), open = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
export const PATTERNS = [
  { id: 'side', name: 'Side to side', back: true, pts: [[-1, 0], [1, 0]] },
  { id: 'up', name: 'Up and down', back: true, pts: [[0, -1], [0, 1]] },
  { id: 'slant', name: 'Diagonal', back: true, pts: [[-.8, .8], [.8, -.8]] },
  { id: 'zigzag', name: 'Zigzag', back: true, pts: [[-1, .45], [-.6, -.45], [-.2, .45], [.2, -.45], [.6, .45], [1, -.45]] },
  { id: 'wave', name: 'Wave', back: true, pts: open(48, t => [2 * t - 1, -.42 * Math.sin(t * TAU * 1.5)]) },
  { id: 'loop', name: 'Loop', pts: curve(48, t => [.85 * Math.cos(t * TAU), .85 * Math.sin(t * TAU)]) },
  { id: 'eight', name: 'Figure eight', pts: curve(64, t => [Math.sin(t * TAU), .5 * Math.sin(t * TAU * 2)]) },
  { id: 'curls', name: 'Loop the loop', back: true, pts: open(96, t => [(2 * t - 1) * .7 - .3 * Math.sin(t * TAU * 3), .1 - .38 * (Math.cos(t * TAU * 3) - .2)]) },
  { id: 'box', name: 'Square', pts: [[-.8, -.8], [.8, -.8], [.8, .8], [-.8, .8]] },
  { id: 'star', name: 'Star', pts: curve(5, t => [Math.sin(t * TAU * 2), .05 - Math.cos(t * TAU * 2)]) },
  { id: 'spiral', name: 'Spiral', back: true, pts: open(72, t => [(.12 + .88 * t) * Math.cos(t * TAU * 2.25), (.12 + .88 * t) * Math.sin(t * TAU * 2.25)]) },
  { id: 'heart', name: 'Heart', pts: curve(56, t => { const a = t * TAU; return [.9 * Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17 * .9 - .1]; }) }
];
export const patternOf = id => PATTERNS.find(p => p.id === id) || PATTERNS[0];
const span = (p, k) => { const v = p.pts.map(q => q[k]); return [Math.min(...v), Math.max(...v)]; };   // how far it goes each way from its middle: sideways (0) or up and down (1)
const whole = (n, { min, max, def }) => { const v = n == null ? NaN : Math.round(+n); return Math.max(min, Math.min(max, Number.isFinite(v) ? v : def)); }, round = v => Math.round(v * 1000) / 1000;
// Up to half of a pattern may be off the screen, each way it goes; one that doesn't move that way (Side to side: up and down,
// Up and down: sideways) stays on it, or its ghost would never be seen. full: all of it on the screen (random ones).
export function tidyGhost(o, full = false) {
  const p = patternOf(o.p), q = { kind: 'ghost', p: p.id, r: whole(o.r ?? OLD[o.s], REACH), g: whole(o.g, SIZE) }, e = EDGE * Math.max(1, q.g / 100);   // e: a big ghost stays further in
  const inside = (v, k) => {
    const [a, b] = span(p, k).map(n => n * q.r / 100), half = !full && b > a, lo = half ? -(a + b) / 2 : e - a, hi = half ? 1 - (a + b) / 2 : 1 - e - b;
    return round(lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, Number.isFinite(+v) ? +v : .5)));
  };
  q.x = inside(o.x, 0); q.y = inside(o.y, 1); return q;
}
export function tidyGhosts(r) {
  r.speed = speedOf(r.speed).id; r.light = whole(r.light, GLOW);
  r.hold = whole(r.hold == null ? null : r.hold * 10, { min: HOLD.min * 10, max: HOLD.max * 10, def: HOLD.def * 10 }) / 10;
  r.level = (Array.isArray(r.level) ? r.level : []).filter(o => o && o.kind === 'ghost').slice(0, COUNT.max).map(tidyGhost);
  return r;
}
export const ghostsText = n => n + (n === 1 ? ' ghost' : ' ghosts');

// A ghost's path: { one, pts, len, at(d) }. one: its line, once (to draw); pts: all the way round. at(d): where it is after going d along it, for any d; it goes round and round.
export function pathOf(o) {
  const p = patternOf(o.p), r = o.r / 100, one = p.pts.map(([x, y]) => [o.x + x * r, o.y + y * r]);
  const pts = p.back ? [...one, ...one.slice(1, -1).reverse(), one[0]] : [...one, one[0]], sum = [0];
  for (let i = 1; i < pts.length; i++) sum.push(sum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = sum[sum.length - 1];
  return {
    one: p.back ? one : pts, pts, len,
    at(d) {
      d = ((d % len) + len) % len; let a = 0, b = sum.length - 1;
      while (b - a > 1) { const m = (a + b) >> 1; if (sum[m] <= d) a = m; else b = m; }
      const f = (d - sum[a]) / (sum[b] - sum[a] || 1); return [pts[a][0] + (pts[b][0] - pts[a][0]) * f, pts[a][1] + (pts[b][1] - pts[a][1]) * f];
    }
  };
}

// a free spot for one more ghost, away from the others' middles (or for every one of them: spread)
export function freeSpot(level, rnd = Math.random) {
  let best = null;
  for (let i = 0; i < 24; i++) { const x = .15 + rnd() * .7, y = .15 + rnd() * .7, d = Math.min(1, ...level.map(o => Math.hypot(o.x - x, o.y - y))); if (!best || d > best.d) best = { x, y, d }; }
  return { x: best.x, y: best.y };
}
export const newGhost = (level, rnd = Math.random) => tidyGhost({ p: PATTERNS[Math.floor(rnd() * PATTERNS.length)].id, r: [12, 20, 32][Math.floor(rnd() * 3)], ...freeSpot(level, rnd) }, true);
export function newGhosts(n, rnd) { const out = []; while (out.length < n) out.push(newGhost(out, rnd)); return out; }
export const STARTER = [['side', .5, .2, 20], ['loop', .3, .48, 20], ['zigzag', .55, .76, 20], ['up', .84, .5, 20], ['eight', .62, .48, 12]].map(([p, x, y, r]) => tidyGhost({ p, x, y, r }));

export const bonusAt = left => Math.round(Math.max(0, left) / 100) * BONUS / 10;  // left: ms still on the clock
export const pointsFor = (caught, total, left) => caught * RIGHT + (caught === total ? bonusAt(left) : 0);
// a good player's points: the sample boards (server/scripts/seed.js copies this sum). Quicker ghosts, more of them, a longer hold and a smaller light take longer
export const goodTime = r => Math.min(27, 1.5 + r.level.length * (.75 + r.hold + speedOf(r.speed).v * 1.6 + (100 - r.light) / 100));
export const goodScore = r => pointsFor(r.level.length, r.level.length, TIME_MS - goodTime(r) * 1000);
