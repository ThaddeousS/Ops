// Brick Recall's rules that don't need a screen: the bricks' shapes, where they fit on the board, the templates, random
// patterns and what a run is worth. Imports only Pairs' rules, because scripts/make-seeded.js loads this file in Node.
// A game is a board of cols x rows squares and the bricks on it, level: [{ kind: 'brick', s, d, c, r, col }]: s a shape's
// id, d how far it's turned (quarter turns clockwise), c, r the square of its box's top left corner (r counted down from
// the top), col a colour's id. Bricks never overlap. Brick k's picture is img<k> (imgBy<k> its credit), so the picture
// fields move along when a brick goes (dropBricks).
import { mix } from '../pairs/logic.js';

export { mix };
export const COLS = { min: 3, max: 10, def: 5 }, ROWS = { min: 3, max: 10, def: 5 };
export const MOST = 14;                                                          // the most bricks on a board
export const LEAST = 3;                                                         // the fewest a board may be published with
export const RIGHT = 100, BONUS = 100, WRONG = 50;                               // a brick in its place, the most a quick finish adds to each of those, and what a brick in the wrong place takes off
export const COL_IDS = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink'];   // Target's colours
// each shape's squares, as [column, row] in its own box
export const SHAPES = [
  { id: 'one', name: 'Small', at: [[0, 0]] },
  { id: 'two', name: 'Short', at: [[0, 0], [1, 0]] },
  { id: 'three', name: 'Medium', at: [[0, 0], [1, 0], [2, 0]] },
  { id: 'four', name: 'Long', at: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { id: 'square', name: 'Square', at: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { id: 'slab', name: 'Slab', at: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]] },
  { id: 'corner', name: 'Corner', at: [[0, 0], [0, 1], [1, 1]] },
  { id: 'ell', name: 'L', at: [[0, 0], [0, 1], [0, 2], [1, 2]] },
  { id: 'jay', name: 'J', at: [[1, 0], [1, 1], [1, 2], [0, 2]] },
  { id: 'tee', name: 'T', at: [[0, 0], [1, 0], [2, 0], [1, 1]] },
  { id: 'ess', name: 'S', at: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  { id: 'zed', name: 'Z', at: [[0, 0], [1, 0], [1, 1], [2, 1]] },
  { id: 'arch', name: 'Arch', at: [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1]] },
  { id: 'plus', name: 'Plus', at: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]] }
];
const byRow = (a, b) => a[1] - b[1] || a[0] - b[0];
const turned = at => { const h = Math.max(...at.map(q => q[1])); return at.map(([c, r]) => [h - r, c]).sort(byRow); };   // a quarter turn clockwise
const TURNS = Object.fromEntries(SHAPES.map(s => {                               // the ways round that look different: 1, 2 or 4
  const list = [[...s.at].sort(byRow)];
  for (let t = turned(list[0]); list.length < 4 && String(t) !== String(list[0]); t = turned(t)) list.push(t);
  return [s.id, list];
}));
export const turnsOf = s => TURNS[s].length;
export const squares = o => TURNS[o.s][o.d];                                     // in its own box
export const boxOf = o => { const q = squares(o); return [Math.max(...q.map(p => p[0])) + 1, Math.max(...q.map(p => p[1])) + 1]; };
export const squaresOn = o => squares(o).map(([c, r]) => [c + o.c, r + o.r]);    // on the board
export function fits(rec, o, skip = -1) {                                        // is there room for o (leaving out brick `skip`)
  const taken = new Set(); rec.level.forEach((b, k) => { if (k !== skip) squaresOn(b).forEach(q => taken.add(q[0] + ',' + q[1])); });
  return squaresOn(o).every(([c, r]) => c >= 0 && r >= 0 && c < rec.cols && r < rec.rows && !taken.has(c + ',' + r));
}
export const brickAt = (rec, c, r) => rec.level.findIndex(o => squaresOn(o).some(q => q[0] === c && q[1] === r));
// o placed so that it covers (c, r): the first of its squares that fits there, or null
export function placeOver(rec, o, c, r, skip = -1) {
  for (const [x, y] of squares(o)) { const p = { ...o, c: c - x, r: r - y }; if (fits(rec, p, skip)) return p; }
  return null;
}
// leaves only the bricks in `keep` (their places in the list), each with its own picture
export function dropBricks(rec, keep) {
  const old = rec.level, pics = old.map((_, k) => [rec['img' + k], rec['imgBy' + k]]);
  rec.level = keep.map(k => old[k]);
  for (let k = 0; k < Math.max(MOST, old.length); k++) {
    const [im, by] = (k < keep.length && pics[keep[k]]) || [];
    if (im) rec['img' + k] = im; else delete rec['img' + k];
    if (by) rec['imgBy' + k] = by; else delete rec['imgBy' + k];
  }
}
const whole = (v, { min, max, def }) => Math.max(min, Math.min(max, Math.round(+v) || def));
export function tidyBase(r) {                                                    // everything but the pictures (engine.js tidyRecall does those too)
  r.cols = whole(r.cols, COLS); r.rows = whole(r.rows, ROWS);
  const all = Array.isArray(r.level) ? r.level : [], keep = [], on = { cols: r.cols, rows: r.rows, level: [] };
  all.forEach((o, k) => {
    if (!o || !Object.prototype.hasOwnProperty.call(TURNS, o.s) || on.level.length >= MOST) return;
    const n = turnsOf(o.s), b = { kind: 'brick', s: o.s, d: ((Math.round(+o.d) || 0) % n + n) % n, c: Math.round(+o.c), r: Math.round(+o.r), col: COL_IDS.includes(o.col) ? o.col : COL_IDS[k % COL_IDS.length] };
    if (fits(on, b)) { on.level.push(b); keep.push(k); }                         // off the board, or over another: out
  });
  if (keep.length < all.length) { r.level = all; dropBricks(r, keep); }
  r.level = on.level;
  return r;
}

/* ---- templates: a picture of the board, a letter per brick */
const draw = (id, name, map, cols) => {
  const at = {}; map.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') (at[ch] = at[ch] || []).push([c, r]); }));
  const level = Object.values(at).map((q, k) => {
    const c = Math.min(...q.map(p => p[0])), r = Math.min(...q.map(p => p[1])), key = String(q.map(([x, y]) => [x - c, y - r]).sort(byRow));
    for (const s of SHAPES) { const d = TURNS[s.id].findIndex(t => String(t) === key); if (d >= 0) return { kind: 'brick', s: s.id, d, c, r, col: (cols || COL_IDS)[k % (cols || COL_IDS).length] }; }
    throw new Error('No brick has the shape of brick ' + k + ' in ' + id);
  });
  return { id, name, cols: map[0].length, rows: map.length, level };
};
export const TEMPLATES = [
  draw('starter', 'Starter', ['.....', '.A...', 'AAA.B', 'CCDDB', 'CCDDE'], ['purple', 'orange', 'blue', 'green', 'red']),
  draw('tower', 'Tower', ['..A..', '.BBB.', '.CDD.', '.CDD.', '.EEE.', 'FFGGG'], ['yellow', 'red', 'teal', 'blue', 'orange', 'green', 'purple']),
  draw('pyramid', 'Pyramid', ['.......', '...A...', '..BBB..', '.CCDEE.', 'FFFGHHH'], ['yellow', 'orange', 'red', 'yellow', 'pink', 'purple', 'yellow', 'blue']),
  draw('house', 'House', ['..AA..', '.BBCC.', 'DDDEEE', 'FGGGGH', 'FIIJJH', 'KIIJJL'], ['red', 'orange', 'red', 'red', 'orange', 'blue', 'yellow', 'blue', 'teal', 'green', 'purple', 'purple']),
  draw('castle', 'Castle', ['A.B.C.D', 'EEEFGGG', 'HH.F.II', 'HHJJJII', 'KKJ.JLL'], ['red', 'yellow', 'yellow', 'red', 'blue', 'pink', 'blue', 'purple', 'purple', 'orange', 'teal', 'teal']),
  draw('robot', 'Robot', ['.A..B.', '.CCCC.', '.DEEF.', 'GHHJJI', 'GHHJJI', '.K..L.', 'KK..LL'], ['red', 'red', 'blue', 'yellow', 'teal', 'yellow', 'orange', 'purple', 'pink', 'orange', 'green', 'green']),
  draw('heart', 'Heart', ['.AA.BB.', 'CAADBBE', 'CFFDGGE', '.FFHGG.', '..IHJ..', '...H...'], ['pink', 'red', 'purple', 'orange', 'purple', 'red', 'pink', 'yellow', 'purple', 'purple'])
];
export const template = id => { const t = TEMPLATES.find(x => x.id === id) || TEMPLATES[0]; return { cols: t.cols, rows: t.rows, level: t.level.map(o => ({ ...o })) }; };
// n random bricks stacked up from the bottom: each falls in the column where it lands lowest (of a few tries)
export function randomStack(cols, rows, n, rnd = Math.random) {
  const rec = { cols, rows, level: [] }, any = list => list[Math.floor(rnd() * list.length)];
  for (let misses = 0; rec.level.length < Math.min(n, MOST) && misses < 30;) {
    let best = null;
    for (let i = 0; i < 6; i++) {
      const s = any(SHAPES).id, o = { kind: 'brick', s, d: Math.floor(rnd() * turnsOf(s)), c: 0, r: 0, col: any(COL_IDS) }, [w] = boxOf(o);
      o.c = Math.floor(rnd() * (cols - w + 1)); if (!fits(rec, o)) continue;
      while (fits(rec, { ...o, r: o.r + 1 })) o.r++;
      const low = o.r + Math.max(...squares(o).map(q => q[1])); if (!best || low > best.low) best = { o, low };
    }
    if (best) rec.level.push(best.o); else misses++;
  }
  return rec.level;
}

/* ---- points */
export const fullTime = n => (10 + n * 5) * 1000;                                // from here on finishing quickly adds nothing
export const bonusAt = (ms, n) => Math.max(0, Math.round(BONUS * (1 - ms / fullTime(n))));   // on each right brick
export const pointsFor = (right, wrong, bonus) => Math.max(0, right * (RIGHT + bonus) - wrong * WRONG);
// a good player's points: the sample boards (server/scripts/seed.js copies this sum). More bricks are harder to keep in mind
export const goodScore = r => Math.round(r.level.length * 165 * (1 - r.level.length * .03));
