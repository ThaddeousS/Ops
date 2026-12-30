// Makes the feed's starting games: 3 of every kind (puzzles, reflex games, platformers in each direction, mazes), first 34 creations from the in-app creators (Pictured, Match, Stack, Target, then
// Sling Shot and Copy Cat) with random settings, credited to the sample players. Writes src/js/games/seeded.json, which the app turns into feed
// games (published.js, syncPubGames) and the server's seed script uses for fake leaderboard scores and sample runs.
//
//   npm run seeded                 (the same 90 every time: the random numbers come from fixed seeds; of the first 34, 3 per kind are kept)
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
const PICS = [...fs.readFileSync(path.join(ROOT, 'src/js/games/pictured/pictures-data.js'), 'utf8').matchAll(/"id": "([a-z]+)"/g)].map(m => m[1]).slice(0, 11);   // the first 11: ones added since would change every random pick
// the same tables as the engines (kept in step by hand: an unknown id would just fall back to the default)
const PIC_SIZES = ['small', 'medium', 'large'];
const MATCH_FACES = ['red', 'blue', 'green', 'yellow', 'purple'];
const SPEEDS = ['slow', 'normal', 'fast', 'crazy'];
const WIDTHS = ['narrow', 'medium', 'wide'];
const PALETTES = ['rainbow', 'sunset', 'ocean', 'candy', 'forest', 'neon', 'mono'];
const T_SIZES = ['small', 'medium', 'large'];
const T_COLOURS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'teal'];
// Sling Shot (src/js/games/sling/engine.js: HEIGHTS, MATS, DISTS, PRESETS; the layouts' cells copied here, 7 x 7 grid)
const S_HEIGHTS = ['low', 'medium', 'high'];
const S_MATS = ['wood', 'ice', 'stone'];
const S_DISTS = ['close', 'medium', 'far'];
const S_LAYOUTS = {
  tower: () => [2, 3, 4].flatMap(c => [0, 1, 2, 3, 4].map(r => [c, r])),
  pyramid: () => [0, 1, 2, 3].flatMap(r => Array.from({ length: 7 - 2 * r }, (_, i) => [r + i, r])),
  wall: () => [1, 2].flatMap(c => [0, 1, 2, 3, 4, 5].map(r => [c, r])),
  castle: () => [...[0, 1, 2, 3, 4, 5, 6].flatMap(c => [[c, 0], [c, 1]]), ...[0, 6].flatMap(c => [[c, 2], [c, 3], [c, 4]]), [3, 2], [3, 3]]
};
// background music (src/js/games/sfx.js MUSIC_TRACKS), one picked per game from a hash of its id, so it never uses
// the random numbers above (adding it didn't change any game's name). Only the first five tracks: a longer list here
// would change the music of the games that exist
const TRACKS = ['sunny_hop', 'jelly_jam', 'sky_dash', 'puzzle_pop', 'turbo_tap'];
const trackFor = id => { let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return TRACKS[(h >>> 0) % TRACKS.length]; };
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
// Copy Cat (src/js/games/copycat/engine.js: PADS 2..8, WAIT, FLASH, GAP_S in seconds); some with a gallery picture on a few pads
function copycat() {
  const pads = int(3, 6), r = { mode: 'copycat', name: nameFor('copycat'), pads, wait: pick([2, 2.5, 3, 4]), flash: pick([.3, .4, .5, .6, .8]), gap: pick([.15, .2, .25, .3, .4]), useImgs: rnd() < .4 };
  if (r.useImgs) { const ps = shuffle(PICS); const m = int(1, pads); for (let k = 0; k < m; k++) r['img' + int(0, pads - 1)] = ps[k]; }
  return r;
}
// ---- platformer levels and mazes (added 2026-12-15) ----------------------------------------------------------------
// 3 of each: sideways right and left, up and down (each manual and auto-scroll), one screen (static), and mazes. They
// start from the creator's own templates (scripts/seed-templates.json, from scripts/capture-seed-templates.js), then get a
// random character, backdrop, floor or wall material, collectables and run speed; a static level may be mirrored. Mazes
// are new random mazes. Their own random numbers (lrnd), so the games above never change.
const TEMPLATES = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed-templates.json'), 'utf8'));
let lseed = 7071;
const lrnd = () => { lseed = (lseed * 1103515245 + 12345) % 2147483648; return lseed / 2147483648; };
const lint = (lo, hi) => lo + Math.floor(lrnd() * (hi - lo + 1)), lpick = list => list[Math.floor(lrnd() * list.length)];
const lshuffle = list => { const a = list.slice(); for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(lrnd() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
const VARIANTS = ['right', 'right-auto', 'left', 'left-auto', 'top', 'top-auto', 'bottom', 'bottom-auto', 'static', 'maze'];
const LEVEL_NAMES = {   // per kind of level; names must be new (they're leaderboard keys)
  side: ['Sunny Sprint', 'Hop Along', 'Ledge Leap', 'Meadow Dash', 'Breezy Run', 'Skyline Skip', 'Bounce Path', 'Pebble Path', 'Cliff Hopper', 'Runaway Ridge', 'Leap Frog Lane', 'Dash Away'],
  top: ['Up and Away', 'Sky Climb', 'Cloud Ladder', 'Rooftop Rise', 'Treetop Trek', 'Beanstalk Bound'],
  bottom: ['Down We Go', 'Deep Drop', 'Tumble Town', 'Falling Leaves', 'Cave Descent', 'Step Down'],
  static: ['Three Steps', 'Quick Hop', 'Stairway Skip', 'Little Leaps'],
  maze: ['Lost and Found', 'Twisty Turns', 'Corner Maze', 'Winding Way', 'Labyrinth Lane']
};
const SKIN_N = 6;                                   // src/js/games/data.js SKINS: the Boy and Girl in three skin tones
const BGS = ['clouds', 'mountains', 'forest'];      // src/js/games/platformer/backgrounds.js BACKDROPS
const FLOORS = [{ tex: 'dirt', plain: false }, { tex: 'dirt', plain: true }, { tex: 'stone', plain: true }];   // grass, dirt, stone (no sand or ice: they change how it plays)
const WALLS = ['stone', 'dirt', 'wood', 'brick', 'ice'];                       // free wall materials (data.js MATS.wall)
const CTYPES = ['coin', 'star', 'gem'];                                        // free collectables
const PTS = [50, 100, 100, 100, 150, 200];
const usedL = new Set();
const levelName = kind => { const n = lshuffle(LEVEL_NAMES[kind]).find(x => !usedL.has(x)); usedL.add(n); return n; };
const coin = (fx, fy, ctype, pts, size = 28) => ({ kind: 'collectable', fx, fy, w: size, h: size, rot: 0, tex: 'dirt', plain: false, solid: true, stat: true, ang: 0, ctype, pts });

function platformer(variant) {
  const t = JSON.parse(JSON.stringify(TEMPLATES[variant])), dir = variant.replace('-auto', ''), W = t.W, H = t.H;
  const kind = dir === 'right' || dir === 'left' ? 'side' : dir;
  const floor = lpick(FLOORS), ctype = lpick(CTYPES), pts = lpick(PTS), dense = lrnd();
  if (dir === 'static' && lrnd() < .5) { t.level.forEach(o => { o.fx = 1 - o.fx; }); t.player.fx = 1 - t.player.fx; }   // rising to the left instead
  const plats = t.level.filter(o => o.kind === 'floor' && o.w < W * .9);       // not the downward level's ceiling
  plats.forEach(o => { o.tex = floor.tex; o.plain = floor.plain; });
  const under = o => Math.abs(o.fx - t.player.fx) * W < o.w / 2 + 20 && Math.abs(o.fy - t.player.fy) * H < 60;   // the one the character starts on
  plats.forEach(o => {                                                          // collectables resting on platforms (not the start one: they'd be picked up at once)
    if (lrnd() > .25 + dense * .6 || under(o)) return;
    const n = o.w > 150 ? 1 : lint(1, 2), top = o.fy * H - o.h / 2 - 22;
    for (let j = 0; j < n; j++) t.level.push(coin(o.fx + (n === 1 ? 0 : (j ? .22 : -.22) * o.w / W), top / H, ctype, pts));
  });
  if (!t.level.some(o => o.kind === 'collectable')) { const o = plats[Math.floor(plats.length / 2)]; t.level.push(coin(o.fx, (o.fy * H - o.h / 2 - 22) / H, ctype, pts)); }
  t.player.skin = lint(0, SKIN_N - 1);
  t.player.jump = lint(172, 190);
  t.player.speed = lint(205, 250);
  t.bg = lpick(BGS);
  return { ...t, name: levelName(kind) };
}

// a random maze on the 16 x 16 grid: rooms on the even cells (8 x 8), carved by a random depth-first walk from the
// character's corner; the odd cells between two rooms are wall unless the walk went through. The last row and column are
// pockets off the rooms beside them. The finish goes in the room farthest from the start; a few dead ends get collectables.
function maze() {
  const t = JSON.parse(JSON.stringify(TEMPLATES.maze)), N = 16, R = 8;
  const open = Array.from({ length: N }, () => Array(N).fill(false));
  const seen = Array.from({ length: R }, () => Array(R).fill(false)), stack = [[0, 0]];
  seen[0][0] = true; open[0][0] = true;
  while (stack.length) {
    const [c, r] = stack[stack.length - 1];
    const next = lshuffle([[1, 0], [-1, 0], [0, 1], [0, -1]]).map(([dc, dr]) => [c + dc, r + dr, dc, dr]).find(([a, b]) => a >= 0 && b >= 0 && a < R && b < R && !seen[b][a]);
    if (!next) { stack.pop(); continue; }
    const [a, b, dc, dr] = next;
    seen[b][a] = true; open[b * 2][a * 2] = true; open[r * 2 + dr][c * 2 + dc] = true; stack.push([a, b]);
  }
  for (let k = 0; k < R; k++) { if (lrnd() < .6) open[k * 2][15] = true; if (lrnd() < .6) open[15][k * 2] = true; }   // pockets off the last row and column
  for (let k = 0; k < 3; k++) {                                                 // a few extra openings, so there's more than one way round
    const r = lint(0, 7) * 2, c = lint(0, 6) * 2 + 1; if (open[r][c - 1] && open[r][c + 1]) open[r][c] = true;
  }
  const dist = Array.from({ length: N }, () => Array(N).fill(-1)), q = [[0, 0]]; dist[0][0] = 0;   // distances from the start
  while (q.length) { const [c, r] = q.shift(); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dc, dr]) => { const a = c + dc, b = r + dr; if (a >= 0 && b >= 0 && a < N && b < N && open[b][a] && dist[b][a] < 0) { dist[b][a] = dist[r][c] + 1; q.push([a, b]); } }); }
  let far = [0, 0];
  for (let r = 0; r < N; r += 2) for (let c = 0; c < N; c += 2) if (dist[r][c] > dist[far[1]][far[0]]) far = [c, r];
  const tex = lpick(WALLS), at = (c, n) => (40 + (c + n / 2) * 40) / 720, level = [];
  for (let r = 0; r < N; r++) {                                                 // walls: each row's runs of closed cells as one wall (single cells joined up and down when they line up)
    for (let c = 0; c < N;) {
      if (open[r][c]) { c++; continue; }
      let n = 1; while (c + n < N && !open[r][c + n]) n++;
      level.push({ kind: 'wall', fx: at(c, n), fy: at(r, 1), w: n * 40, h: 40, rot: 0, tex, plain: false, solid: true, stat: true, ang: 0 });
      c += n;
    }
  }
  const ends = [];                                                              // dead ends (one way out), not the start or finish
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (!open[r][c] || (!c && !r) || (c === far[0] && r === far[1])) continue;
    const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dc, dr]) => open[r + dr] && open[r + dr][c + dc]).length;
    if (ways === 1) ends.push([c, r]);
  }
  const ctype = lpick(CTYPES), pts = lpick(PTS);
  lshuffle(ends).slice(0, lint(2, 5)).forEach(([c, r]) => level.push(coin(at(c, 1), at(r, 1), ctype, pts, 40)));
  level.push({ ...t.level.find(o => o.kind === 'finish'), fx: at(far[0], 1), fy: at(far[1], 1) });
  t.level = level;
  t.player.skin = lint(0, SKIN_N - 1);
  return { ...t, name: levelName('maze') };
}

// Balloon Pop (src/js/games/balloon/engine.js: SPEEDS, COLOR_N 2..6, the colours of Target), added 2026-12-15 after the
// levels (ids after theirs, their own random numbers after the levels'), so nothing above changed
const BALLOON_NAMES = ['Pop Party', 'Sky Poppers', 'Balloon Bonanza', 'Float Away', 'Up Up and Pop'];
function balloons(start) {
  const makersB = lshuffle(MAKERS), names = lshuffle(BALLOON_NAMES);
  return Array.from({ length: PER_KIND }, (_, k) => {
    const colors = lint(2, 6), good = lpick(T_COLOURS), others = lshuffle(T_COLOURS.filter(c => c !== good)), id = 'seed' + String(start + k + 1).padStart(2, '0');
    const r = { mode: 'balloon', name: names[k], speed: lpick(SPEEDS), good, colors, useImgs: k === 2 };
    for (let j = 0; j < 5; j++) r['bad' + j] = others[j];
    if (r.useImgs) { const ps = lshuffle(PICS); r.img0 = ps[0]; for (let j = 1; j < colors; j++) if (lrnd() < .5) r['img' + j] = ps[j]; }
    return { ...r, id, by: makersB[k], updated: Date.UTC(2026, 11, 15, 12) + k * 3600e3, level: [], player: {}, music: trackFor(id) };
  });
}
// Note Drop (src/js/games/notedrop/engine.js: SONGS, SPEEDS, LANES 3..6), added 2026-12-15 after Balloon Pop, the same way.
// Each of the 3 plays a different song. No music: the notes are the music.
const ND_SONGS = ['twinkle', 'ode', 'mary', 'frere', 'jingle'];
const NOTEDROP_NAMES = ['Piano Rain', 'Falling Tunes', 'Key Catcher', 'Melody Drop', 'Note Shower'];
function noteDrops(start) {
  const makersN = lshuffle(MAKERS), names = lshuffle(NOTEDROP_NAMES), songs = lshuffle(ND_SONGS);
  return Array.from({ length: PER_KIND }, (_, k) => {
    const lanes = lint(3, 6), id = 'seed' + String(start + k + 1).padStart(2, '0');
    const r = { mode: 'notedrop', name: names[k], song: songs[k], speed: lpick(SPEEDS), lanes, useImgs: k === 1 };
    if (r.useImgs) { const ps = lshuffle(PICS); for (let j = 0; j < lanes; j++) r['img' + j] = ps[j]; }   // every lane, so every note has one
    return { ...r, id, by: makersN[k], updated: Date.UTC(2026, 11, 15, 18) + k * 3600e3, level: [], player: {}, music: 'none' };
  });
}
// Drop Catch (src/js/games/dropcatch/engine.js: CATCHERS, SPEEDS, BLOCKS, MATS), added 2026-12-16 after Note Drop, the
// same way, so nothing above changed. One with pictures (a gallery picture on two of its four slots).
const DC_MATS = ['wood', 'stone', 'brick', 'ice', 'marble', 'gold'], DC_SIZES = ['small', 'medium', 'large'], DC_CATCHERS = ['narrow', 'medium', 'wide'];
const DROPCATCH_NAMES = ['Block Basket', 'Tumble Tower', 'Catch and Pile', 'Wobble Stack', 'Crate Catcher'];
function dropCatches(start) {
  const makersD = lshuffle(MAKERS), names = lshuffle(DROPCATCH_NAMES), mats = lshuffle(DC_MATS);
  return Array.from({ length: PER_KIND }, (_, k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0');
    const r = { mode: 'dropcatch', name: names[k], catcher: lpick(DC_CATCHERS), speed: lpick(SPEEDS), size: lpick(DC_SIZES), mat: mats[k], useImgs: k === 0 };
    if (r.useImgs) { const ps = lshuffle(PICS); r.img0 = ps[0]; r.img1 = ps[1]; }
    return { ...r, id, by: makersD[k], updated: Date.UTC(2026, 11, 16, 12) + k * 3600e3, level: [], player: {}, music: trackFor(id) };
  });
}
// Parked In (src/js/games/parking/logic.js, loaded here: its random layouts and solver), added 2026-12-28 after Drop
// Catch, the same way: an easy, a middling and a harder one.
const PARKING = require('../src/js/games/parking/logic.js');
const PARKING_NAMES = ['Boxed In', 'Tight Squeeze', 'Exit Strategy', 'Bumper to Bumper', 'Car Park Chaos'];
function parkings(start) {
  const makersP = lshuffle(MAKERS), names = lshuffle(PARKING_NAMES);
  return [[5, 5, 3], [6, 6, 5], [6, 8, 9]].map(([cols, rows, most], k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0');
    return { ...PARKING.randomLayout(cols, rows, lrnd, { tries: 60, most }), id, name: names[k], by: makersP[k], updated: Date.UTC(2026, 11, 28, 12) + k * 3600e3, player: {}, music: trackFor(id) };
  });
}
// Arrow Alley (src/js/games/archery/engine.js: SPEEDS, SIZES, MIXES, OBJECTS), added 2026-12-28 after Parked In, the same
// way. One with pictures (the target's and one object's).
const AR_OBJECTS = ['bear', 'duck', 'pig', 'fish', 'gift', 'cactus', 'bomb'];
const ARCHERY_NAMES = ['Teddy Trouble', 'Straight Arrow', 'Fairground Feathers', 'Spare the Duck', 'Quiver Quest'];
function archeries(start) {
  const makersA = lshuffle(MAKERS), names = lshuffle(ARCHERY_NAMES), speeds = lshuffle(SPEEDS);
  return Array.from({ length: PER_KIND }, (_, k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0'), objects = lshuffle(AR_OBJECTS), name = names[k];
    const want = name === 'Teddy Trouble' ? 'bear' : name === 'Spare the Duck' ? 'duck' : null;                // the object the name is about comes first
    if (want) { objects.splice(objects.indexOf(want), 1); objects.unshift(want); }
    const r = { mode: 'archery', name, speed: speeds[k], size: lpick(T_SIZES), mix: lpick(['few', 'some', 'many']), good: lpick(T_COLOURS), objs: lint(2, 5), useImgs: k === 1 };
    for (let j = 0; j < 5; j++) r['bad' + j] = objects[j];
    if (r.useImgs) { const ps = lshuffle(PICS); r.img0 = ps[0]; r.img2 = ps[1]; }
    return { ...r, id, by: makersA[k], updated: Date.UTC(2026, 11, 28, 18) + k * 3600e3, level: [], player: {}, music: trackFor(id) };
  });
}
// Brick Buster (src/js/games/bricks/logic.js, loaded here: its ready-made walls), added 2026-12-28 after Arrow Alley, the
// same way: a different wall, brick size and number of balls each; the one-colour wall is a gallery picture to smash.
const BRICKS = require('../src/js/games/bricks/logic.js');
function bricks(start) {
  const makersB = lshuffle(MAKERS), speeds = lshuffle(['slow', 'normal', 'fast']);
  return [['Rainbow Wrecker', 'rainbow', 'medium', 1], ['Picture Smash', 'wall', 'small', 2], ['Tower Trouble', 'towers', 'small', 3]].map(([name, layout, brick, balls], k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0'), col = lpick(BRICKS.COL_IDS);
    const r = { mode: 'bricks', name, brick, paddle: lpick(['narrow', 'medium', 'wide']), speed: speeds[k], balls, col, useImgs: layout === 'wall' };
    if (r.useImgs) r['img' + BRICKS.COL_IDS.indexOf(col)] = lpick(PICS);
    return { ...r, id, by: makersB[k], updated: Date.UTC(2026, 11, 28, 21) + k * 3600e3, level: BRICKS.layoutLevel(layout, brick, col), player: {}, music: trackFor(id) };
  });
}
// Pairs (src/js/games/pairs/logic.js, loaded here: its symbols), added 2026-12-28 after Brick Buster, the same way:
// 6, 8 and 15 pairs, the second with gallery pictures on its cards, the third with a premium card back.
const PAIRS = require('../src/js/games/pairs/logic.js');
function pairs(start) {
  const makersC = lshuffle(MAKERS);
  return [['Double Take', 6, 'waves'], ['Snapshot Pairs', 8, 'rays'], ['Total Recall', 15, 'stardust']].map(([name, n, back], k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0'), level = PAIRS.newPairs(n, lrnd), r = { mode: 'pairs', name, back, useImgs: k === 1 };
    if (r.useImgs) { const ps = lshuffle(PICS); level.forEach((_, j) => { r['img' + j] = ps[j]; }); }   // 8 pairs, 11 pictures: all different
    return { ...r, id, by: makersC[k], updated: Date.UTC(2026, 11, 28, 23) + k * 3600e3, level, player: {}, music: trackFor(id) };
  });
}
// Sticker Spot (src/js/games/stickers/logic.js, loaded here: random stickers in random spots), added 2026-12-28 after
// Pairs, the same way: 4, 6 and 9 stickers, the second with gallery pictures on two of them.
const STICKERS = require('../src/js/games/stickers/logic.js');
function stickers(start) {
  const makersD = lshuffle(MAKERS);
  return [['Bedtime Mess', 4, 'bedroom'], ['Beach Clean-Up', 6, 'beach'], ['Funfair Frenzy', 9, 'fair']].map(([name, n, pic], k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0'), r = { mode: 'stickers', name, pic, useImgs: k === 1 };
    if (r.useImgs) { const ps = lshuffle(PICS); r.img1 = ps[0]; r.img4 = ps[1]; }
    return { ...r, id, by: makersD[k], updated: Date.UTC(2026, 11, 29, 2) + k * 3600e3, level: STICKERS.newStickers(n, lrnd), player: {}, music: trackFor(id) };
  });
}
// Fruit Drop (src/js/games/fruitdrop/logic.js, loaded here: its fruit), added 2026-12-28 after Sticker Spot, the same way:
// easy to hard, the second with gallery pictures for the fruit to catch and one to avoid.
const FRUITDROP = require('../src/js/games/fruitdrop/logic.js');
function fruitDrops(start) {
  const makersE = lshuffle(MAKERS);
  return [['Apple Avalanche', 'apple', 'slow', 'normal', 15, 2], ['Picture Harvest', 'orange', 'normal', 'fast', 20, 3], ['Plum Panic', 'plum', 'fast', 'fast', 30, 5]].map(([name, good, speed, run, count, bads], k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0'), r = { mode: 'fruitdrop', name, speed, run, who: ['girl', 'boy', 'girl'][k], tone: ['medium', 'dark', 'light'][k], good, count, bads, useImgs: k === 1 };
    lshuffle(FRUITDROP.FRUITS.map(f => f.id).filter(f => f !== good)).slice(0, 5).forEach((f, j) => { r['bad' + j] = f; });
    if (r.useImgs) { const ps = lshuffle(PICS); r.img0 = ps[0]; r.img2 = ps[1]; }
    return { ...r, id, by: makersE[k], updated: Date.UTC(2026, 11, 29, 5) + k * 3600e3, level: [], player: {}, music: trackFor(id) };
  });
}
// Wing It (src/js/games/wingit/logic.js), added 2026-12-28 after Fruit Drop, the same way: easy to hard, the second with
// two gallery pictures on its obstacles.
function wings(start) {
  const makersF = lshuffle(MAKERS);
  return [['Feather Dash', 'bluebird', 'slow', 'far', 'wood'], ['Picture Pass', 'toucan', 'normal', 'medium', 'marble'], ['Eagle Rush', 'eagle', 'fast', 'close', 'stone']].map(([name, bird, speed, dist, tex], k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0'), r = { mode: 'wingit', name, bird, speed, dist, tex, useImgs: k === 1 };
    if (r.useImgs) { const ps = lshuffle(PICS); r.img0 = ps[0]; r.img1 = ps[1]; }
    return { ...r, id, by: makersF[k], updated: Date.UTC(2026, 11, 29, 8) + k * 3600e3, level: [], player: {}, music: trackFor(id) };
  });
}
// Shell Games (src/js/games/shell/logic.js), added 2026-12-28 after Wing It, the same way: easy to hard, the second with
// a gallery picture on the object to follow and on a wrong one.
function shells(start) {
  const makersG = lshuffle(MAKERS);
  return [['Star Shuffle', 'star', 'gold', 3, 0, 'slow', 3], ['Picture Switch', 'ball', 'marble', 4, 2, 'normal', 4], ['Sleight of Hand', 'gem', 'ice', 6, 4, 'fast', 4]].map(([name, good, tex, cups, wrong, speed, rounds], k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0'), r = { mode: 'shell', name, cups, wrong, rounds, speed, good, tex, useImgs: k === 1 };
    lshuffle(['ball', 'block', 'star', 'heart', 'gem', 'pyramid', 'moon', 'drop'].filter(o => o !== good)).slice(0, 6).forEach((o, j) => { r['bad' + j] = o; });
    if (r.useImgs) { const ps = lshuffle(PICS); r.img0 = ps[0]; r.img1 = ps[1]; }
    return { ...r, id, by: makersG[k], updated: Date.UTC(2026, 11, 29, 11) + k * 3600e3, level: [], player: {}, music: trackFor(id) };
  });
}
// Leaky Pipes (src/js/games/pipes/logic.js), added 2026-12-29 after Shell Game, the same way: easy to hard. The pieces are
// dealt in play, so a game is its board, its blocked squares, its two ends the time before the water, and what it's made of (the last has
// pictures on its blocked squares).
const PIPES = require('../src/js/games/pipes/logic.js');
const PIPES_NAMES = ['Plumb Crazy', 'Drip Drop Dash', 'Pipe Dream Team', 'Mind the Leak', 'Tap Dance'];
function pipes(start) {
  const makersP = lshuffle(MAKERS), names = lshuffle(PIPES_NAMES);
  return [[5, 5, 2, 25], [6, 7, 6, 20], [7, 8, 10, 15]].map(([cols, rows, blocks, wait], k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0'), across = k !== 1;
    const r = PIPES.tidyBase({ mode: 'pipes', cols, rows, wait, ens: across ? 'left' : 'top', eni: Math.floor(lrnd() * 3), exs: across ? 'right' : 'bottom', exi: (across ? rows : cols) - 1 - Math.floor(lrnd() * 2) });
    Object.assign(r, [{}, { pipe: 'wood', tex: 'brick' }, { pipe: 'marble', tex: 'grass', useImgs: true, img0: PICS[0], img1: PICS[4] }][k]);
    r.level = PIPES.randomBlocks(r, blocks, lrnd); r.par = PIPES.findRoute(r).length;
    return { ...r, id, name: names[k], by: makersP[k], updated: Date.UTC(2026, 11, 29, 14) + k * 3600e3, player: {}, music: trackFor(id) };
  });
}
// Cup Count (src/js/games/cupcount/logic.js), added 2026-12-29 after Leaky Pipes, the same way: easy to hard, the second
// with a gallery picture on its objects.
function cupCounts(start) {
  const makersQ = lshuffle(MAKERS);
  return [['Hop Count', 'ball', 'brick', 3, 3, 6, 'slow'], ['Picture Hoppers', 'block', 'marble', 4, 3, 9, 'normal'], ['Star Leap', 'star', 'gold', 5, 4, 14, 'fast']].map(([name, good, tex, cups, each, jumps, speed], k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0'), r = { mode: 'cupcount', name, cups, each, jumps, speed, good, tex, useImgs: k === 1 };
    if (r.useImgs) r.img0 = lshuffle(PICS)[0];
    return { ...r, id, by: makersQ[k], updated: Date.UTC(2026, 11, 29, 17) + k * 3600e3, level: [], player: {}, music: trackFor(id) };
  });
}
// Dig Down (src/js/games/digdown/logic.js), added 2026-12-29 after Cup Count, the same way: easy to hard, the second with
// gallery pictures on two of its things. The things lie on random squares, always with a way to every treasure.
const DIG = require('../src/js/games/digdown/logic.js');
function digDowns(start) {
  const makersR = lshuffle(MAKERS);
  return [['Buried Bounty', 5, 4, ['chest', 'gem', 'bone'], 3, 'girl', 'light'], ['Picture This Dig', 6, 6, ['coins', 'crown', 'coins', 'gem', 'bone'], 6, 'boy', 'medium'],
    ['Deep Trouble', 7, 9, ['chest', 'gem', 'crown', 'coins', 'bone', 'gem', 'chest', 'coins'], 12, 'girl', 'dark']].map(([name, cols, rows, good, bad, who, tone], k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0'), r = DIG.tidyBase({ mode: 'digdown', name, cols, rows, who, tone, useImgs: k === 1, level: [] });
    if (r.useImgs) { r.img3 = PICS[5]; r.img1 = PICS[7]; }                        // the pots of gold's and the gem's places in ITEMS
    [...Array(bad).fill('bomb'), ...good].forEach(s => DIG.bury(r, s, lrnd)); DIG.rebury(r, lrnd);
    if (!DIG.winnable(r)) throw new Error(name + ' cannot be won');
    return { ...r, id, by: makersR[k], updated: Date.UTC(2026, 11, 29, 20) + k * 3600e3, player: {}, music: trackFor(id) };
  });
}
// Brick Recall (src/js/games/recall/logic.js), added 2026-12-30 after Dig Down, the same way: two templates and a random
// stack, easy to hard, the second with two gallery pictures.
const RECALL = require('../src/js/games/recall/logic.js');
function recalls(start) {
  const makersR = lshuffle(MAKERS);
  return [['Tiny Tower Recall', RECALL.template('tower')], ['Castle in Pieces', { ...RECALL.template('castle'), useImgs: true, img4: PICS[5], img6: PICS[7] }],
    ['Total Brickdown', { cols: 8, rows: 7, level: RECALL.randomStack(8, 7, 11, lrnd) }]].map(([name, o], k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0'), r = RECALL.tidyBase({ mode: 'recall', name, useImgs: false, ...o });
    return { ...r, id, by: makersR[k], updated: Date.UTC(2026, 11, 30, 12) + k * 3600e3, player: {}, music: trackFor(id) };
  });
}
// Ghost Hunt (src/js/games/ghosts/logic.js), added 2026-12-30 after Brick Recall, the same way: easy to hard, each in
// another place, with patterns picked for it on random spots.
const GHOSTS = require('../src/js/games/ghosts/logic.js');
function ghostHunts(start) {
  const makersG = lshuffle(MAKERS);
  return [['Boo Who?', 'graveyard', 'slow', ['side', 'up', 'loop']], ['Midnight Manor', 'mansion', 'normal', ['zigzag', 'eight', 'side', 'box', 'wave']],
    ['Carnival of Boos', 'carnival', 'fast', ['curls', 'star', 'zigzag', 'spiral', 'loop', 'eight', 'heart']]].map(([name, bg, speed, pats], k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0'), level = [];
    pats.forEach((p, i) => level.push(GHOSTS.tidyGhost({ p, s: i % 3 === 2 ? 'small' : 'medium', ...GHOSTS.freeSpot(level, lrnd) })));
    return { ...GHOSTS.tidyGhosts({ mode: 'ghosts', name, speed, bg, level }), id, by: makersG[k], updated: Date.UTC(2026, 11, 30, 16) + k * 3600e3, player: {}, music: trackFor(id) };
  });
}
function levels(start) {
  const list = [];
  VARIANTS.forEach(v => { for (let k = 0; k < PER_KIND; k++) list.push(v === 'maze' ? maze() : platformer(v)); });
  const makersL = lshuffle(MAKERS);
  return list.map((r, k) => {
    const id = 'seed' + String(start + k + 1).padStart(2, '0');
    return { ...r, id, by: makersL[k % makersL.length], updated: Date.UTC(2026, 11, 15) + k * 3600e3, music: trackFor(id) };
  });
}

const MAKE = { pictured, match, stack, target, sling, copycat };
const LATER = { sling: 5, copycat: 4 };   // made after the first shuffle, appended (see the top)

const list = [];
Object.entries(COUNTS).forEach(([kind, n]) => { for (let k = 0; k < n; k++) list.push(MAKE[kind]()); });
const makers = shuffle(MAKERS);
const first = shuffle(list), later = [];
Object.entries(LATER).forEach(([kind, n]) => { for (let k = 0; k < n; k++) later.push(MAKE[kind](k)); });
const all = [...first, ...later].map((r, k) => ({
  ...r, id: 'seed' + String(k + 1).padStart(2, '0'), by: makers[k % makers.length],
  updated: Date.UTC(2026, 11, 1) + k * 3600e3, level: r.level || [], player: {}
}));
all.forEach(r => { r.music = trackFor(r.id); });
// 3 of each kind: the games with a sample recorded run first (server/scripts/sample-runs/samples.json), then the lowest
// ids. The rest of those 34 were dropped on 2026-12-15; the kept ones keep their ids, names and boards.
const SAMPLES = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/scripts/sample-runs/samples.json'), 'utf8')).map(x => x.game);
const PER_KIND = 3;
const keep = new Set();
[...new Set(all.map(r => r.mode))].forEach(kind => {
  const of = all.filter(r => r.mode === kind);
  [...of.filter(r => SAMPLES.includes(r.name)), ...of].forEach(r => { if ([...keep].filter(x => x.mode === kind).length < PER_KIND) keep.add(r); });
});
const out = all.filter(r => keep.has(r));
out.push(...levels(all.length));
out.push(...balloons(all.length + VARIANTS.length * PER_KIND));
out.push(...noteDrops(all.length + VARIANTS.length * PER_KIND + PER_KIND));
out.push(...dropCatches(all.length + VARIANTS.length * PER_KIND + PER_KIND * 2));
out.push(...parkings(all.length + VARIANTS.length * PER_KIND + PER_KIND * 3));
out.push(...archeries(all.length + VARIANTS.length * PER_KIND + PER_KIND * 4));
out.push(...bricks(all.length + VARIANTS.length * PER_KIND + PER_KIND * 5));
out.push(...pairs(all.length + VARIANTS.length * PER_KIND + PER_KIND * 6));
out.push(...stickers(all.length + VARIANTS.length * PER_KIND + PER_KIND * 7));
out.push(...fruitDrops(all.length + VARIANTS.length * PER_KIND + PER_KIND * 8));
out.push(...wings(all.length + VARIANTS.length * PER_KIND + PER_KIND * 9));
out.push(...shells(all.length + VARIANTS.length * PER_KIND + PER_KIND * 10));
out.push(...pipes(all.length + VARIANTS.length * PER_KIND + PER_KIND * 11));
out.push(...cupCounts(all.length + VARIANTS.length * PER_KIND + PER_KIND * 12));
out.push(...digDowns(all.length + VARIANTS.length * PER_KIND + PER_KIND * 13));
out.push(...recalls(all.length + VARIANTS.length * PER_KIND + PER_KIND * 14));
out.push(...ghostHunts(all.length + VARIANTS.length * PER_KIND + PER_KIND * 15));
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
console.log(out.length + ' games written to ' + path.relative(ROOT, OUT));
out.forEach(r => console.log('  ' + r.id + '  ' + (r.mode + (r.scroll === 'auto' ? '-auto' : '')).padEnd(12) + r.name.padEnd(18) + 'by ' + r.by.padEnd(10) + r.music.padEnd(11) + (r.useImgs ? '  (pictures)' : '')));
