// Parked In's rules, with no drawing and no imports (scripts/make-seeded.js loads this file in Node too): the record's
// tables and limits, tidyParking, which squares are taken, the clear path to the exit, the solver and the random layouts.
//
// Record: { id, mode: 'parking', cols, rows, sc, sr, exs, exi, par, level, music, updated, name, player: {} }
//   sc, sr: the square the player's car waits on. exs ('right' | 'left' | 'top' | 'bottom') and exi: the side the exit
//   is on and the column or row along it. par: the fewest moves that clear a path (0 = not known), from solve().
//   level: { kind: 'car', c, r, t, d, col } a parked vehicle: its top left square, its type (VEHICLES), the way its
//   front points (0 right, 1 down, 2 left, 3 up; it slides along that line) and its colour (PAINTS);
//   { kind: 'wall', c, r } a planter, which never moves.
export const GRID = { min: 4, max: 10, def: 6 };
export const VEHICLES = [
  { id: 'car', name: 'Car', len: 2 }, { id: 'pickup', name: 'Pickup', len: 2 },
  { id: 'bus', name: 'Bus', len: 3 }, { id: 'truck', name: 'Truck', len: 3 }
];
export const PAINTS = [                                                            // no red: that's the player's car
  { id: 'blue', name: 'Blue', c: '#4d9bff' }, { id: 'yellow', name: 'Yellow', c: '#ffcf33' }, { id: 'green', name: 'Green', c: '#4fce6b' },
  { id: 'purple', name: 'Purple', c: '#b07bff' }, { id: 'orange', name: 'Orange', c: '#ff9a3d' }, { id: 'teal', name: 'Teal', c: '#35d0c4' },
  { id: 'pink', name: 'Pink', c: '#ff8ac4' }, { id: 'white', name: 'White', c: '#f4f6fb' }
];
export const SIDES = ['right', 'bottom', 'left', 'top'];
export const DIRS4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];                              // right, down, left, up
export const vehicleOf = id => VEHICLES.find(v => v.id === id) || VEHICLES[0];
export const paintOf = id => PAINTS.find(p => p.id === id) || PAINTS[0];
export const lenOf = o => o.kind === 'car' ? vehicleOf(o.t).len : 1;
export const isAcross = o => o.d % 2 === 0;                                       // slides left and right
const int = (v, lo, hi, def) => { const n = Math.round(+v); return v != null && Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def; };

export const cellsOf = o => Array.from({ length: lenOf(o) }, (_, i) => o.kind === 'car' && !isAcross(o) ? [o.c, o.r + i] : o.kind === 'car' ? [o.c + i, o.r] : [o.c, o.r]);
export const exitCell = r => r.exs === 'right' ? [r.cols - 1, r.exi] : r.exs === 'left' ? [0, r.exi] : r.exs === 'top' ? [r.exi, 0] : [r.exi, r.rows - 1];
// what stands on each square: 0 nothing, -1 a planter, n = level[n - 1]
export function gridOf(rec, skip = -1) {
  const g = new Int16Array(rec.cols * rec.rows);
  rec.level.forEach((o, i) => { if (i !== skip) cellsOf(o).forEach(([c, r]) => { g[r * rec.cols + c] = o.kind === 'wall' ? -1 : i + 1; }); });
  return g;
}
// can piece o stand there? (inside the board, off the player's car, off everything but level[skip]; no planter on the exit)
export function fits(rec, o, skip = -1) {
  const g = gridOf(rec, skip), [ec, er] = exitCell(rec);
  return cellsOf(o).every(([c, r]) => c >= 0 && r >= 0 && c < rec.cols && r < rec.rows && !(c === rec.sc && r === rec.sr) && !g[r * rec.cols + c] && !(o.kind === 'wall' && c === ec && r === er));
}
// clamps a record in place and drops pieces that overlap or are off the board
export function tidyParking(rec) {
  rec.cols = int(rec.cols, GRID.min, GRID.max, GRID.def); rec.rows = int(rec.rows, GRID.min, GRID.max, GRID.def);
  rec.exs = SIDES.includes(rec.exs) ? rec.exs : 'right';
  rec.sc = int(rec.sc, 0, rec.cols - 1, 0); rec.sr = int(rec.sr, 0, rec.rows - 1, 2);
  rec.exi = int(rec.exi, 0, (rec.exs === 'left' || rec.exs === 'right' ? rec.rows : rec.cols) - 1, 2);
  rec.par = int(rec.par, 0, 999, 0);
  const from = Array.isArray(rec.level) ? rec.level : []; rec.level = [];
  from.forEach(o => {
    const c = int(o.c, 0, 99, -1), r = int(o.r, 0, 99, -1);
    const p = o.kind === 'wall' ? { kind: 'wall', c, r } : o.kind === 'car' ? { kind: 'car', c, r, t: vehicleOf(o.t).id, d: int(o.d, 0, 3, 0), col: paintOf(o.col).id } : null;
    if (p && fits(rec, p)) rec.level.push(p);
  });
  return rec;
}
export const carCount = rec => rec.level.filter(o => o.kind === 'car').length;

// the player's car's way out over free squares: [[c, r], ...] from its square to the exit's, or null. The shortest one,
// and of those the one with the fewest turns.
export function findPath(rec, grid) {
  const { cols, rows } = rec, [ec, er] = exitCell(rec), out = SIDES.indexOf(rec.exs), cost = new Map(), prev = new Map();
  const start = rec.sr * cols + rec.sc, goal = er * cols + ec;
  let open = DIRS4.map((_, d) => [0, start * 4 + d]);
  open.forEach(([, k]) => cost.set(k, 0));
  let best = null, bestCost = Infinity;
  while (open.length) {
    let i = 0; for (let j = 1; j < open.length; j++) if (open[j][0] < open[i][0]) i = j;
    const [w, k] = open.splice(i, 1)[0]; if (w > cost.get(k)) continue;
    const cell = k >> 2, d = k & 3, c = cell % cols, r = (cell - c) / cols;
    if (cell === goal) { const t = w + (d === out ? 0 : .01); if (t < bestCost) { bestCost = t; best = k; } continue; }   // a turn at the exit counts too
    DIRS4.forEach(([dc, dr], nd) => {
      const nc = c + dc, nr = r + dr; if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || grid[nr * cols + nc]) return;
      const nk = (nr * cols + nc) * 4 + nd, nw = w + 1 + (nd === d || cell === start ? 0 : .01);
      if (nw < (cost.has(nk) ? cost.get(nk) : Infinity)) { cost.set(nk, nw); prev.set(nk, k); open.push([nw, nk]); }
    });
  }
  if (best == null) return null;
  const path = []; for (let k = best; k != null; k = prev.get(k)) { const cell = k >> 2; path.unshift([cell % cols, Math.floor(cell / cols)]); }
  return path;
}
// the fewest moves (one vehicle slid any distance = one move) that clear a path: { state: 'solved', moves, first }
// ('moves' 0: it's clear already), 'stuck' (it can't be cleared) or 'unknown' (gave up: too many positions, or out of time)
export function solve(rec, { maxStates = 60000, ms = Infinity } = {}) {
  const { cols, rows } = rec, N = cols * rows, cars = rec.level.filter(o => o.kind === 'car'), base = new Uint8Array(N);
  rec.level.forEach(o => { if (o.kind === 'wall') base[o.r * cols + o.c] = 1; });
  const step = cars.map(o => isAcross(o) ? 1 : cols), len = cars.map(lenOf), room = cars.map(o => isAcross(o) ? cols : rows);
  const line = cars.map(o => isAcross(o) ? o.r * cols : o.c), [ec, er] = exitCell(rec), start = rec.sr * cols + rec.sc, goal = er * cols + ec;
  const occ = new Uint8Array(N), seen = new Uint8Array(N), stack = new Int16Array(N);
  const fill = st => { occ.set(base); for (let i = 0; i < cars.length; i++) for (let j = 0; j < len[i]; j++) occ[line[i] + (st.charCodeAt(i) - 48 + j) * step[i]] = 1; };
  const clear = () => {
    if (occ[goal]) return false;
    seen.fill(0); let n = 0; stack[n++] = start; seen[start] = 1;
    while (n) {
      const k = stack[--n], c = k % cols; if (k === goal) return true;
      if (c + 1 < cols && !occ[k + 1] && !seen[k + 1]) { seen[k + 1] = 1; stack[n++] = k + 1; }
      if (c && !occ[k - 1] && !seen[k - 1]) { seen[k - 1] = 1; stack[n++] = k - 1; }
      if (k + cols < N && !occ[k + cols] && !seen[k + cols]) { seen[k + cols] = 1; stack[n++] = k + cols; }
      if (k >= cols && !occ[k - cols] && !seen[k - cols]) { seen[k - cols] = 1; stack[n++] = k - cols; }
    }
    return false;
  };
  const first = String.fromCharCode(...cars.map(o => 48 + (isAcross(o) ? o.c : o.r))), t0 = Date.now(), known = new Map([[first, null]]);
  fill(first); if (clear()) return { state: 'solved', moves: 0, steps: [] };
  let layer = [first], moves = 0;
  while (layer.length) {
    const next = []; moves++;
    for (const st of layer) {
      if (known.size > maxStates || Date.now() - t0 > ms) return { state: 'unknown' };
      for (let i = 0; i < cars.length; i++) {
        const p = st.charCodeAt(i) - 48;
        for (const dir of [1, -1]) for (let q = p + dir; q >= 0 && q + len[i] <= room[i]; q += dir) {
          fill(st);
          const lead = line[i] + (dir > 0 ? q + len[i] - 1 : q) * step[i];
          if (occ[lead] || lead === start) break;
          const ns = st.slice(0, i) + String.fromCharCode(48 + q) + st.slice(i + 1);
          if (known.has(ns)) continue;
          known.set(ns, st); fill(ns);
          if (clear()) {                                                         // steps: [car, new place] for each move
            const steps = []; for (let b = ns, a = st; a != null; b = a, a = known.get(a)) { const j = [...b].findIndex((x, y) => x !== a[y]); steps.unshift([j, b.charCodeAt(j) - 48]); }
            return { state: 'solved', moves, steps };
          }
          next.push(ns);
        }
      }
    }
    layer = next;
  }
  return { state: 'stuck' };
}
// a random layout for a board of this size: keeps the start and exit on opposite sides, scatters a few planters, parks
// vehicles until it's crowded, and of many tries keeps the solvable one that takes the most moves.
// rnd: a random number source; tries / ms: how long to look.
export function randomLayout(cols, rows, rnd = Math.random, { tries = 60, ms = Infinity, maxStates = 6000, most = 99 } = {}) {
  const ri = n => Math.floor(rnd() * n), t0 = Date.now();
  let best = null;
  for (let k = 0; k < tries || !best; k++) {
    if (best && Date.now() - t0 > ms) break;
    const exs = SIDES[ri(4)], side = exs === 'left' || exs === 'right', along = side ? rows : cols, rec = { mode: 'parking', cols, rows, exs, exi: ri(along), par: 0, level: [] };
    const at = ri(along); rec.sc = exs === 'right' ? 0 : exs === 'left' ? cols - 1 : at; rec.sr = exs === 'bottom' ? 0 : exs === 'top' ? rows - 1 : at;
    const area = cols * rows, walls = ri(Math.round(area * .1) + 1);
    for (let i = 0; i < walls; i++) { const w = { kind: 'wall', c: ri(cols), r: ri(rows) }; if (fits(rec, w)) rec.level.push(w); }
    let used = rec.level.length; const want = area * (.58 + rnd() * .16), shift = ri(PAINTS.length);
    for (let i = 0; i < area * 4 && used < want; i++) {
      const v = VEHICLES[ri(VEHICLES.length)], o = { kind: 'car', c: ri(cols), r: ri(rows), t: v.id, d: ri(4), col: PAINTS[(shift + carCount(rec)) % PAINTS.length].id };
      if (fits(rec, o)) { rec.level.push(o); used += v.len; }
    }
    const s = solve(rec, { maxStates });
    if (s.state === 'solved' && s.moves > 0 && s.moves <= most && (!best || s.moves > best.par)) { rec.par = s.moves; best = rec; }
    if (k > tries * 20) break;
  }
  return best;
}
// ready-made layouts (found with randomLayout, checked with solve): pieces as w = planter + square, or the vehicle's
// first letter + square + the way it points
const T = { c: 'car', p: 'pickup', b: 'bus', t: 'truck' };
export const LAYOUTS = [
  { id: 'starter', name: 'Starter', par: 2, cols: 5, rows: 5, sc: 4, sr: 1, exs: 'left', exi: 0, items: 'w13 w44 p021 c112 c301 p240 p421 p220 p230' },
  { id: 'classic', name: 'Classic', par: 6, cols: 6, rows: 6, sc: 0, sr: 2, exs: 'right', exi: 2, items: 'w45 t203 p303 t050 c111 c142 c401 p511 p031 c543 p432 p230' },
  { id: 'courtyard', name: 'Courtyard', par: 7, cols: 7, rows: 7, sc: 1, sr: 6, exs: 'top', exi: 3, items: 'w00 w41 w40 w62 w53 t641 c031 p303 b101 t250 p601 c462 p013 c320 b501 c232' },
  { id: 'jammed', name: 'Jammed', par: 7, cols: 8, rows: 8, sc: 3, sr: 7, exs: 'top', exi: 2, items: 'w64 w14 w60 w62 w76 p153 b111 b240 c250 b703 p543 t300 t220 b230 p102 p630 p512 c051 p070 b001' }
];
export function layoutRec(id) {                                                  // the fields of a record for that layout
  const { items, par, cols, rows, sc, sr, exs, exi } = LAYOUTS.find(l => l.id === id) || LAYOUTS[0]; let n = 0;
  return { par, cols, rows, sc, sr, exs, exi, level: items.split(' ').map(s => s[0] === 'w' ? { kind: 'wall', c: +s[1], r: +s[2] } : { kind: 'car', c: +s[1], r: +s[2], t: T[s[0]], d: +s[3], col: PAINTS[n++ % PAINTS.length].id }) };
}
