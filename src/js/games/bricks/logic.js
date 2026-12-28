// Brick Buster's rules that don't need a screen: the brick grid for each brick size, the settings, the ready-made walls
// and tidyBricks. No imports, because scripts/make-seeded.js loads this file in Node.
// The world is W x H units at every screen size, so a game plays the same everywhere. Bricks go in a fixed area near the
// top (AX, AY, AW x AH), split into cols x rows spots by the brick size; r is counted down from the top row.
export const W = 620, H = 980, WALL = 10, AX = 30, AY = 70, AW = 560, AH = 360;
export const BRICKS = [
  { id: 'small', name: 'Small', cols: 9, rows: 10 },
  { id: 'medium', name: 'Medium', cols: 7, rows: 8 },
  { id: 'large', name: 'Large', cols: 5, rows: 6 }
];
export const PADDLES = [{ id: 'narrow', name: 'Narrow', w: 84 }, { id: 'medium', name: 'Medium', w: 124 }, { id: 'wide', name: 'Wide', w: 172 }];
export const SPEEDS = [{ id: 'slow', name: 'Slow', v: 500 }, { id: 'normal', name: 'Normal', v: 640 }, { id: 'fast', name: 'Fast', v: 800 }, { id: 'crazy', name: 'Crazy', v: 1000 }];   // v: units a second at the start
export const BALLS = { min: 1, max: 3, def: 1 };
export const COL_IDS = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink'];   // ids of Target's COLOURS, in rainbow order; picture slot k is colour k's
const byId = (list, id, def) => list.find(x => x.id === id) || list[def];
export const brickOf = id => byId(BRICKS, id, 1), paddleOf = id => byId(PADDLES, id, 1), speedOf = id => byId(SPEEDS, id, 1);

// ready-made walls: cells(cols, rows, col) -> [[c, r, colour id]]; col is the colour picked in the creator
const rainbow = r => COL_IDS[r % COL_IDS.length];
const all = (cols, rows, f) => { const out = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const k = f(c, r); if (k) out.push([c, r, k]); } return out; };
const deep = rows => Math.ceil(rows * .6);                                       // how far down a full wall goes
export const LAYOUTS = [
  { id: 'rainbow', name: 'Rainbow', cells: (cols, rows) => all(cols, deep(rows), (c, r) => rainbow(r)) },
  { id: 'wall', name: 'One colour', cells: (cols, rows, col) => all(cols, deep(rows), () => col) },
  { id: 'pyramid', name: 'Pyramid', cells: (cols, rows) => all(cols, (cols + 1) / 2, (c, r) => Math.abs(c - (cols - 1) / 2) <= r && rainbow(r)) },
  { id: 'checks', name: 'Checks', cells: (cols, rows, col) => all(cols, rows - 1, (c, r) => (c + r) % 2 === 0 && col) },
  { id: 'towers', name: 'Towers', cells: (cols, rows) => all(cols, rows - 1, (c, r) => c % 2 === 0 && rainbow(c)) },
  { id: 'blank', name: 'Blank', cells: () => [] }
];
export const layoutLevel = (id, size, col) => { const b = brickOf(size); return byId(LAYOUTS, id, 0).cells(b.cols, b.rows, col).map(([c, r, k]) => ({ kind: 'brick', c, r, col: k })); };

// the same wall on another brick size's grid: each new spot takes the brick that was under its middle
export function regrid(level, from, to) {
  const a = brickOf(from), b = brickOf(to), at = new Map(level.map(o => [o.c + ',' + o.r, o.col]));
  return all(b.cols, b.rows, (c, r) => at.get(Math.floor((c + .5) / b.cols * a.cols) + ',' + Math.floor((r + .5) / b.rows * a.rows))).map(([c, r, col]) => ({ kind: 'brick', c, r, col }));
}

export function tidyBase(r) {                                                    // everything but the pictures (engine.js tidyBricks does those too)
  r.brick = brickOf(r.brick).id; r.paddle = paddleOf(r.paddle).id; r.speed = speedOf(r.speed).id;
  const n = Math.round(+r.balls); r.balls = n >= BALLS.min && n <= BALLS.max ? n : BALLS.def;
  if (!COL_IDS.includes(r.col)) r.col = 'red';                                   // the creator's colour for new bricks
  const { cols, rows } = brickOf(r.brick), seen = new Set();
  r.level = (Array.isArray(r.level) ? r.level : []).filter(o => {
    if (!o || o.kind !== 'brick' || !Number.isInteger(o.c) || !Number.isInteger(o.r) || o.c < 0 || o.r < 0 || o.c >= cols || o.r >= rows || seen.has(o.c + ',' + o.r)) return false;
    seen.add(o.c + ',' + o.r); if (!COL_IDS.includes(o.col)) o.col = 'red'; return true;
  });
  return r;
}
// about what a good run scores: the sample boards here and the fake players' in server/scripts/seed.js (which copies this sum)
export const goodScore = r => 700 * Math.sqrt(640 / speedOf(r.speed).v) * Math.sqrt(paddleOf(r.paddle).w / 124) * (1 + (r.balls - 1) * .25) * Math.min(1, .5 + r.level.length / 60);
