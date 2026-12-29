// Leaky Pipes, a puzzle (added 2026-12-29): pipe pieces lie scattered over a board; swap them until they make one pipe
// from the entrance to the exit, before the water, which starts after a while, runs out of an open end. This file is
// the rules only (its one import has none itself), because scripts/make-seeded.js loads it in Node.
//
// Directions are 0 right, 1 down, 2 left, 3 up, and a side of the board is the direction it lies in. A record says where
// the pipe comes in (ens the side, eni the row or column) and goes out (exs, exi), how long before the water starts
// (wait, seconds), and which squares are blocked (level). The pieces aren't saved: scramble() deals new ones every play.
import { TEXTURES } from '../wingit/logic.js';

export const GRID = { min: 4, max: 10, def: 6 };
export const WAIT = { min: 5, max: 60, step: 5, def: 20 };                        // seconds before the water starts
export const STEP_MS = 3000;                                                      // the water's time through one piece (and the entrance pipe)
export const PIPES = [{ id: 'copper', name: 'Copper', c: '#b4643a' }, ...TEXTURES], BLOCKS = [...TEXTURES].sort((a, b) => (b.id === 'stone') - (a.id === 'stone'));   // what the pipes and the blocked squares are made of (copper is drawn, the rest are the material tiles, all free), the defaults first
export const PICS = 4;                                                            // picture slots for the blocked squares (Use Images)
export const pipeOf = id => PIPES.find(t => t.id === id) || PIPES[0], blockOf = id => BLOCKS.find(t => t.id === id) || BLOCKS[0];
export const SIDES = ['right', 'bottom', 'left', 'top'];
export const DIRS4 = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const PIECES = [[0, 2], [1, 3], [2, 3], [0, 3], [1, 2], [0, 1]];             // the two openings of each: across, up and down, up-left, up-right, down-left, down-right
const kindOf = (a, b) => PIECES.findIndex(p => p[0] === Math.min(a, b) && p[1] === Math.max(a, b));

export const endCell = (r, side, i) => side === 'right' ? [r.cols - 1, i] : side === 'left' ? [0, i] : side === 'top' ? [i, 0] : [i, r.rows - 1];
export const inCell = r => endCell(r, r.ens, r.eni), outCell = r => endCell(r, r.exs, r.exi);
export const sideLen = (r, side) => side === 'left' || side === 'right' ? r.rows : r.cols;
const at = (r, [c, y]) => y * r.cols + c;

export function tidyBase(r) {                                                     // everything but the pictures (engine.js tidyBase does those too)
  const num = (v, lo, hi, def) => Number.isFinite(+v) && v != null && v !== '' ? Math.max(lo, Math.min(hi, Math.round(+v))) : def;
  r.cols = num(r.cols, GRID.min, GRID.max, GRID.def); r.rows = num(r.rows, GRID.min, GRID.max, GRID.def);
  r.wait = Math.round(num(r.wait, WAIT.min, WAIT.max, WAIT.def) / WAIT.step) * WAIT.step;
  if (!SIDES.includes(r.ens)) r.ens = 'left';
  if (!SIDES.includes(r.exs)) r.exs = 'right';
  r.eni = num(r.eni, 0, sideLen(r, r.ens) - 1, 0); r.exi = num(r.exi, 0, sideLen(r, r.exs) - 1, sideLen(r, r.exs) - 1);
  const a = at(r, inCell(r));
  if (at(r, outCell(r)) === a) r.exi += r.exi ? -1 : 1;                             // never on the same square
  const seen = new Set([a, at(r, outCell(r))]);                                   // nor blocked
  r.level = (Array.isArray(r.level) ? r.level : []).filter(o => o && o.kind === 'block' && Number.isInteger(o.c) && Number.isInteger(o.r) && o.c >= 0 && o.r >= 0 && o.c < r.cols && o.r < r.rows)
    .map(o => ({ kind: 'block', c: o.c, r: o.r })).filter(o => { const k = at(r, [o.c, o.r]); return !seen.has(k) && seen.add(k); });
  r.pipe = pipeOf(r.pipe).id; r.tex = blockOf(r.tex).id;
  r.par = num(r.par, 0, GRID.max * GRID.max, 0);
  return r;
}
export const blockedOf = r => { const b = new Uint8Array(r.cols * r.rows); r.level.forEach(o => { b[at(r, [o.c, o.r])] = 1; }); return b; };
// the square next to i in direction d, or -1 (off the board or blocked)
export const nextTo = (r, blocked, i, d) => { const c = i % r.cols + DIRS4[d][0], y = Math.floor(i / r.cols) + DIRS4[d][1]; return c < 0 || y < 0 || c >= r.cols || y >= r.rows || blocked[y * r.cols + c] ? -1 : y * r.cols + c; };

// the cheapest way from the entrance to the exit as squares, or null. With rnd every square has a random cost, so the
// way wanders and differs each time; without, it's the shortest.
export function findRoute(r, rnd) {
  const n = r.cols * r.rows, blocked = blockedOf(r), goal = at(r, outCell(r)), cost = Array.from({ length: n }, () => rnd ? .1 + rnd() * rnd() * 4 : 1);
  const far = new Array(n).fill(Infinity), from = new Array(n).fill(-1), done = new Uint8Array(n), start = at(r, inCell(r));
  far[start] = 0;
  for (;;) {
    let i = -1; for (let k = 0; k < n; k++) if (!done[k] && far[k] < Infinity && (i < 0 || far[k] < far[i])) i = k;
    if (i < 0) return null;
    if (i === goal) break;
    done[i] = 1;
    for (let d = 0; d < 4; d++) { const j = nextTo(r, blocked, i, d); if (j >= 0 && far[i] + cost[j] < far[j]) { far[j] = far[i] + cost[j]; from[j] = i; } }
  }
  const way = []; for (let i = goal; i >= 0; i = from[i]) way.unshift(i);
  return way;
}
// the pieces a route needs: [[square, piece], ...]
export function piecesOn(r, way) {
  const dir = (a, b) => DIRS4.findIndex(([c, y]) => b - a === y * r.cols + c && (y || Math.floor(a / r.cols) === Math.floor(b / r.cols)));
  return way.map((i, k) => [i, kindOf(k ? dir(i, way[k - 1]) : SIDES.indexOf(r.ens), k < way.length - 1 ? dir(i, way[k + 1]) : SIDES.indexOf(r.exs))]);
}
// follows the pipe from the entrance over a board of pieces (-1: none): the squares joined up, each with the opening
// the water comes in and goes out by, and whether it gets to the exit
export function trace(r, board) {
  const blocked = blockedOf(r), goal = at(r, outCell(r)), out = SIDES.indexOf(r.exs), run = [];
  let i = at(r, inCell(r)), a = SIDES.indexOf(r.ens);
  while (i >= 0 && run.length < board.length) {
    const p = PIECES[board[i]]; if (!p || !p.includes(a)) break;
    const b = p[0] === a ? p[1] : p[0]; run.push({ i, a, b });
    if (i === goal && b === out) return { run, whole: true };
    i = nextTo(r, blocked, i, b); a = (b + 2) % 4;
  }
  return { run, whole: false };
}
const mix = (a, rnd) => { for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
// a board with a pipe in place: a random route's pieces, and random ones on every other free square. null: no route
export function solved(r, rnd) {
  const way = findRoute(r, rnd); if (!way) return null;
  const blocked = blockedOf(r), board = Array.from(blocked, b => b ? -1 : Math.floor(rnd() * PIECES.length));
  piecesOn(r, way).forEach(([i, k]) => { board[i] = k; });
  return board;
}
// a board to play: the same pieces, shuffled, with at most 2 joined to the entrance already. null: there's no route, or
// no way to lay the pieces that isn't already a pipe (a straight corridor of blocked squares)
export function scramble(r, rnd) {
  let best = null, few = Infinity;
  for (let k = 0; k < 200 && few > 2; k++) {
    const board = solved(r, rnd); if (!board) return null;
    const free = board.map((p, i) => i).filter(i => board[i] >= 0), ps = mix(free.map(i => board[i]), rnd);
    free.forEach((i, j) => { board[i] = ps[j]; });
    const t = trace(r, board); if (!t.whole && t.run.length < few) { best = board; few = t.run.length; }
  }
  return best;
}
// blocks n random squares, always leaving a way through
export function randomBlocks(r, n, rnd) {
  const s = { ...r, level: [] }, ends = [at(r, inCell(r)), at(r, outCell(r))];
  for (const i of mix(Array.from({ length: r.cols * r.rows }, (_, k) => k).filter(k => !ends.includes(k)), rnd)) {
    if (s.level.length >= n) break;
    s.level.push({ kind: 'block', c: i % r.cols, r: Math.floor(i / r.cols) }); if (!findRoute(s)) s.level.pop();
  }
  return s.level;
}
// sample boards: a good player's seconds for a pipe of rec.par squares, and the last moment before the water gets away
// (server/scripts/seed.js has a copy)
export const goodTime = r => 6 + (r.par || 8) * 1.6;
export const lastTime = r => r.wait + (STEP_MS / 1000) * ((r.par || 8) + .5);
