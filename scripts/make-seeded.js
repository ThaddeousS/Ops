// Makes the feed's starting games: 34 creations made with the in-app creators (Pictured, Match, Stack, Target, then
// Sling Shot and Copy Cat) with random settings, credited to the sample players. Writes src/js/games/seeded.json, which the app turns into feed
// games (published.js, syncPubGames) and the server's seed script uses for fake leaderboard scores and sample runs.
//
//   npm run seeded                 (the same 34 every time: the random numbers come from SEED)
//
// The Sling Shot games (seed26 on) and the Copy Cat games (seed31 on) were added later. They're made after the first 25 are shuffled, so those kept their
// names, ids and leaderboards.
//   npm run seeded -- --seed 42    another set
//
// Names are leaderboard keys: changing a game's name starts its leaderboard over. Pictures come from the Pictured
// gallery only (searched web pictures live on one server).
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'src/js/games/seeded.json');
const i = process.argv.indexOf('--seed');
let seed = i >= 0 ? +process.argv[i + 1] || 1 : 20261214;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };   // repeatable random numbers
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = list => list[Math.floor(rnd() * list.length)];
const shuffle = list => { const a = list.slice(); for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };

// the gallery's picture ids, read from the generated data file (it's an ES module with big data URIs)
const PICS = [...fs.readFileSync(path.join(ROOT, 'src/js/pictured/pictures-data.js'), 'utf8').matchAll(/"id": "([a-z]+)"/g)].map(m => m[1]);
// the same tables as the engines (kept in step by hand: an unknown id would just fall back to the default)
const PIC_SIZES = ['small', 'medium', 'large'];
const MATCH_FACES = ['red', 'blue', 'green', 'yellow', 'purple'];
const SPEEDS = ['slow', 'normal', 'fast', 'crazy'];
const WIDTHS = ['narrow', 'medium', 'wide'];
const PALETTES = ['rainbow', 'sunset', 'ocean', 'candy', 'forest', 'neon', 'mono'];
const T_SIZES = ['small', 'medium', 'large'];
const T_COLOURS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'teal'];
// Sling Shot (src/js/sling/engine.js: HEIGHTS, MATS, DISTS, PRESETS; the layouts' cells copied here, 7 x 7 grid)
const S_HEIGHTS = ['low', 'medium', 'high'];
const S_MATS = ['wood', 'ice', 'stone'];
const S_DISTS = ['close', 'medium', 'far'];
const S_LAYOUTS = {
  tower: () => [2, 3, 4].flatMap(c => [0, 1, 2, 3, 4].map(r => [c, r])),
  pyramid: () => [0, 1, 2, 3].flatMap(r => Array.from({ length: 7 - 2 * r }, (_, i) => [r + i, r])),
  wall: () => [1, 2].flatMap(c => [0, 1, 2, 3, 4, 5].map(r => [c, r])),
  castle: () => [...[0, 1, 2, 3, 4, 5, 6].flatMap(c => [[c, 0], [c, 1]]), ...[0, 6].flatMap(c => [[c, 2], [c, 3], [c, 4]]), [3, 2], [3, 3]]
};
// the sample players (server/scripts/seed.js makes accounts with these names)
const MAKERS = ['NovaFox', 'Mochi', 'LunaByte', 'Zed', 'Ghosty', 'PixelPete', 'Quark', 'Turbo', 'Sprout', 'Comet', 'Kiwi', 'Marble', 'Nimbus', 'Jinx', 'Waffles'];

const NAMES = {
  pictured: ['Shattered Farm', 'Reef Repair', 'Cosmic Crack-Up', 'Sweet Smash', 'Jungle Jigsaw', 'Castle Crumble', 'Town Patch-Up', 'Dino Pieces', 'Galaxy Glue', 'Deep Sea Fix', 'Volcano Rebuild'],
  match: ['Colour Flip', 'Square Dance', 'Flip Frenzy', 'Tile Twister', 'Match Maker', 'Board Bash', 'Face Off', 'Flip Side'],
  stack: ['Sky Tower', 'Tower Time', 'Block Party', 'Stack Attack', 'High Rise', 'Teetering Tower', 'Brick by Brick', 'Up We Go'],
  copycat: ['Colour Echo', 'Copy That', 'Follow the Glow', 'Pattern Party', 'Light Show', 'Memory Lane', 'Flash Back', 'Repeat Beat'],
  sling: ['Tower Toppler', 'Brick Breaker', 'Knock Out', 'Castle Crasher', 'Rock Launch', 'Pebble Pelt', 'Topple Time', 'Smash Hit'],
  target: ['Bullseye Blitz', 'Quick Draw', 'Pop Shot', 'Sharp Eye', 'Tap Trap', 'Spot On', 'Target Practice', 'Eagle Eye']
};
const COUNTS = { pictured: 7, match: 6, stack: 6, target: 6 };

const used = new Set();
const nameFor = kind => { const n = shuffle(NAMES[kind]).find(x => !used.has(x)); used.add(n); return n; };

function pictured() {
  const pic = pick(PICS);
  const named = { farm: 'Shattered Farm', reef: 'Reef Repair', space: 'Cosmic Crack-Up', candy: 'Sweet Smash', jungle: 'Jungle Jigsaw', castle: 'Castle Crumble', town: 'Town Patch-Up', dinos: 'Dino Pieces', galaxy: 'Galaxy Glue', deepsea: 'Deep Sea Fix', volcano: 'Volcano Rebuild' }[pic];
  const name = named && !used.has(named) ? (used.add(named), named) : nameFor('pictured');
  return { mode: 'pictured', name, pic, pieces: int(5, 18), size: pick(PIC_SIZES) };
}
function match() {
  const faces = int(2, 4), r = { mode: 'match', name: nameFor('match'), cols: int(3, 6), rows: int(3, 7), faces, goal: MATCH_FACES[int(0, faces - 1)], useImgs: rnd() < .4 };
  if (r.useImgs) { const ps = shuffle(PICS); for (let k = 0; k < faces; k++) if (k === MATCH_FACES.indexOf(r.goal) || rnd() < .5) r['img' + k] = ps[k]; }
  return r;
}
function stack() {
  const count = int(2, 7), r = { mode: 'stack', name: nameFor('stack'), speed: pick(SPEEDS), width: pick(WIDTHS), colors: pick(PALETTES), count, useImgs: rnd() < .35 };
  if (r.useImgs) { const ps = shuffle(PICS); const n = int(1, Math.min(3, count)); for (let k = 0; k < n; k++) r['img' + int(0, count - 1)] = ps[k]; }
  return r;
}
function target() {
  const bad = int(1, 4), good = pick(T_COLOURS), others = shuffle(T_COLOURS.filter(c => c !== good));
  const r = { mode: 'target', name: nameFor('target'), speed: pick(SPEEDS), size: pick(T_SIZES), good, bad, useImgs: rnd() < .35 };
  for (let k = 0; k < 5; k++) r['bad' + k] = others[k];
  if (r.useImgs) { const ps = shuffle(PICS); r.img0 = ps[0]; for (let k = 1; k <= bad; k++) if (rnd() < .5) r['img' + k] = ps[k]; }
  return r;
}
// a layout in one material, or mixed: by rows (heavy at the bottom) or random per block
// the k-th one: the layouts in turn, so each shows up
function sling(k) {
  const layout = Object.keys(S_LAYOUTS)[k % 4], mix = pick(['one', 'one', 'rows', 'random']), mat = pick(S_MATS);
  const rows = shuffle(S_MATS).sort((a, b) => S_MATS.indexOf(b) - S_MATS.indexOf(a));   // stone, wood, ice from the bottom
  const level = S_LAYOUTS[layout]().map(([c, r]) => ({ kind: 'block', c, r, m: mix === 'one' ? mat : mix === 'rows' ? rows[Math.min(2, Math.floor(r / 2))] : pick(S_MATS) }));
  return { mode: 'sling', name: nameFor('sling'), shots: int(2, 5), height: pick(S_HEIGHTS), mat, dist: pick(S_DISTS), level };
}
// Copy Cat (src/js/copycat/engine.js: PADS 2..8, WAIT, FLASH, GAP_S in seconds); some with a gallery picture on a few pads
function copycat() {
  const pads = int(3, 6), r = { mode: 'copycat', name: nameFor('copycat'), pads, wait: pick([2, 2.5, 3, 4]), flash: pick([.3, .4, .5, .6, .8]), gap: pick([.15, .2, .25, .3, .4]), useImgs: rnd() < .4 };
  if (r.useImgs) { const ps = shuffle(PICS); const m = int(1, pads); for (let k = 0; k < m; k++) r['img' + int(0, pads - 1)] = ps[k]; }
  return r;
}
const MAKE = { pictured, match, stack, target, sling, copycat };
const LATER = { sling: 5, copycat: 4 };   // made after the first shuffle, appended (see the top)

const list = [];
Object.entries(COUNTS).forEach(([kind, n]) => { for (let k = 0; k < n; k++) list.push(MAKE[kind]()); });
const makers = shuffle(MAKERS);
const first = shuffle(list), later = [];
Object.entries(LATER).forEach(([kind, n]) => { for (let k = 0; k < n; k++) later.push(MAKE[kind](k)); });
const out = [...first, ...later].map((r, k) => ({
  ...r, id: 'seed' + String(k + 1).padStart(2, '0'), by: makers[k % makers.length],
  updated: Date.UTC(2026, 11, 1) + k * 3600e3, level: r.level || [], player: {}
}));
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
console.log(out.length + ' games written to ' + path.relative(ROOT, OUT));
out.forEach(r => console.log('  ' + r.id + '  ' + r.mode.padEnd(9) + r.name.padEnd(18) + 'by ' + r.by + (r.useImgs ? '  (pictures)' : '')));
