// Fills the database with fake players for testing search, friends and leaderboards.
//
//   npm run seed                      add the fake players (skips ones that already exist)
//   npm run seed -- --with <username> also make them friends with your account and send it requests
//   npm run seed -- --reset           remove every fake player (and their scores and friendships) and the test account
//
// It also makes a Premium test account to log in with: test@gmail.com / 12345678 (username PremiumTester), friends
// with NovaFox, Mochi and LunaByte.
// Local testing only: don't seed a public server with it.
//
// Each fake player also gets a random profile look (card background and avatar badge); a few have Premium
// (see PREMIUM) and use premium looks.
//
// Most fake players also get recorded runs (sample clips from scripts/sample-runs, copied into DATA_DIR/videos), some
// public, some for friends only, a few private, so Watch runs and friends' profiles have something to show.
//
// Fake players use emails ending in @seed.mgs.test and the password "password123", so you can
// also log in as any of them, e.g. novafox@seed.mgs.test. Safe to run while the server is running.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createDb } = require('../src/db');
const { hashPassword } = require('../src/auth');

const DOMAIN = 'seed.mgs.test';
const TEST = { email: 'test@gmail.com', username: 'PremiumTester', password: '12345678' };
const PASSWORD = 'password123';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };

// the feed's starting games (src/js/games/seeded.json, from `npm run seeded`): their leaderboards as [board, lower is
// better, best possible, typical]. Times (Pictured, Match) are boards named after the game; floors, hits, points and
// rounds (Stack, Target, Sling Shot, Copy Cat) are "<name>|score", higher is better (see src/scores.js). Numbers follow the app's
// sample boards.
const SEEDED = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'js', 'games', 'seeded.json'), 'utf8'));
const STACK_V0 = { slow: 110, normal: 150, fast: 210, crazy: 280 }, STACK_W = { narrow: .3, medium: .5, wide: .7 };
const SLING_PTS = { ice: 50, wood: 100, stone: 200 }, SLING_BONUS = 250;   // src/js/games/sling/engine.js: MATS pts, SHOT_BONUS
const BALLOON_RISE = { slow: 6500, normal: 5000, fast: 3800, crazy: 2800 };   // src/js/games/balloon/engine.js SPEEDS rise
const ND_TOP = { twinkle: 8665, ode: 12175, mary: 5350, frere: 6325, jingle: 13000 };   // src/js/games/notedrop/engine.js maxPoints of each of SONGS
const ND_FALL = { slow: 2600, normal: 2000, fast: 1500, crazy: 1100 };         // src/js/games/notedrop/engine.js SPEEDS fall
const DC_FALL = { slow: 150, normal: 210, fast: 290, crazy: 390 }, DC_CATCH = { narrow: .3, medium: .42, wide: .56 }, DC_BLOCK = { small: .1, medium: .14, large: .19 };   // src/js/games/dropcatch/engine.js SPEEDS fall, CATCHERS f, BLOCKS f
const TARGET_LIFE = { slow: 2300, normal: 1800, fast: 1400, crazy: 1050 }, TARGET_F = { small: .065, medium: .09, large: .12 };
// platformer levels and mazes: a time board (not for auto-scroll levels: they have only points) and a points board
// ("<name>|score": 1000 for finishing plus each collectable's points). Times are estimated from the level: how far it is
// to the flag (sideways), how many platforms (up or down), or the shortest way through the maze (40 px cells, 170 px/s).
const LEVEL_PTS = (r) => 1000 + r.level.reduce((n, o) => n + (o.kind === 'collectable' ? (o.pts ?? 100) : 0), 0);
function mazeSteps(r) {                                                         // the shortest path in cells, start to finish
  const N = 16, wall = Array.from({ length: N }, () => Array(N).fill(false)), cell = (f) => Math.floor((f * 720 - 40) / 40);
  r.level.filter((o) => o.kind === 'wall').forEach((o) => {
    const c0 = Math.round((o.fx * 720 - o.w / 2 - 40) / 40), r0 = Math.round((o.fy * 720 - o.h / 2 - 40) / 40);
    for (let y = 0; y < o.h / 40; y++) for (let x = 0; x < o.w / 40; x++) if (wall[r0 + y]) wall[r0 + y][c0 + x] = true;
  });
  const fin = r.level.find((o) => o.kind === 'finish'), goal = [cell(fin.fx), cell(fin.fy)], start = [cell(r.player.fx), cell(r.player.fy)];
  const dist = { [start]: 0 }, queue = [start];
  while (queue.length) {
    const [c, w] = queue.shift();
    if (c === goal[0] && w === goal[1]) return dist[[c, w]];
    for (const [dc, dw] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = c + dc, b = w + dw;
      if (a >= 0 && b >= 0 && a < N && b < N && !wall[b][a] && dist[[a, b]] === undefined) { dist[[a, b]] = dist[[c, w]] + 1; queue.push([a, b]); }
    }
  }
  return 40;
}
// Sling Shot: scores a real run could end on; the same sums as goodPoints and nearPoints in src/js/games/sling/engine.js
function slingScores(r) {
  const pts = r.level.map((o) => SLING_PTS[o.m || r.mat] || 100), all = pts.reduce((t, p) => t + p, 0), n = pts.length;
  const need = n <= 3 ? 1 : n < 8 ? 2 : Math.max(3, Math.ceil(n / 6));          // shots a very good player needs to clear it
  let sums = new Set([0]);
  pts.forEach((p) => { sums = new Set([...sums, ...[...sums].map((x) => x + p)]); });
  const near = (v) => (v >= all ? all + Math.min(r.shots - 1, Math.floor((v - all) / SLING_BONUS)) * SLING_BONUS
    : [...sums].filter((x) => x > 0).reduce((b, x) => (Math.abs(x - v) < Math.abs(b - v) ? x : b), all));
  return { all, near, best: near(r.shots < need ? all * r.shots / need : all + (r.shots - need) * SLING_BONUS) };
}
function levelBoards(r) {
  const pts = LEVEL_PTS(r), coins = pts - 1000, auto = r.scroll === 'auto';
  const boards = [[r.name + '|score', false, pts, 1000 + Math.round(coins * .4 / 50) * 50 - (auto ? 400 : 0), 50]];
  if (auto) return boards;
  const floors = r.level.filter((o) => o.kind === 'floor' && o.w < r.W * .9).length, fin = r.level.find((o) => o.kind === 'finish');
  const best = r.mode === 'maze' ? mazeSteps(r) * 40 / 170 + .4
    : r.mode === 'right' || r.mode === 'left' ? Math.abs(fin.fx - r.player.fx) * r.W / (r.player.speed || 221) * 1.15 + .8
      : r.mode === 'static' ? 2.4 : floors * .55 + 1;
  boards.push([r.name, true, +best.toFixed(2), +(best * 1.8).toFixed(2)]);
  return boards;
}
function gameBoard(r) {
  if (r.mode === 'pictured') { const base = 5 + r.pieces * 2.4; return [r.name, true, +(base * .75).toFixed(2), +(base * 1.4).toFixed(2)]; }
  if (r.mode === 'match') { const base = 1.5 + r.cols * r.rows * (r.faces - 1) * .22; return [r.name, true, +(base * .75).toFixed(2), +(base * 1.4).toFixed(2)]; }
  if (r.mode === 'pairs') { const base = 2 + r.level.length * 2; return [r.name, true, +(base * .6).toFixed(2), +(base * 1.7).toFixed(2)]; }   // seconds; as goodTime in src/js/games/pairs/logic.js (2 a pair)
  if (r.mode === 'recall') { const n = r.level.length, base = n * 165 * (1 - n * .03); return [r.name + '|score', false, Math.round(base), Math.round(base * .35)]; }   // points; as goodScore in src/js/games/recall/logic.js
  if (r.mode === 'ghosts') {   // points: 100 a ghost, and 20 for every second left once all are caught; as goodScore in src/js/games/ghosts/logic.js
    const n = r.level.length, at = (secs) => n * 100 + Math.round(Math.max(0, 30 - secs) * 10) * 2, s = Math.min(27, 1.5 + n * (.75 + (r.hold || 1) + ({ slow: .15, normal: .24, fast: .35, crazy: .5 }[r.speed] || .24) * 1.6 + (100 - (r.light || 100)) / 100));
    const near = (v) => (v >= n * 100 ? Math.round(v / 2) * 2 : Math.max(0, Math.min(n - 1, Math.round(v / 100))) * 100);   // not all caught: whole hundreds
    return [r.name + '|score', false, at(s * .8), Math.max(100, (n - 1) * 60), near];
  }
  if (r.mode === 'digdown') { const base = 2 + r.rows * .8 + r.level.filter((o) => o.kind === 'good').length * 1.2; return [r.name, true, +(base * .9).toFixed(2), +(base * 1.8).toFixed(2)]; }   // seconds; as goodTime in src/js/games/digdown/logic.js
  if (r.mode === 'stickers') { const base = r.level.length * 1000 * (.96 - r.level.length * .025); return [r.name + '|score', false, Math.round(base * 1.02), Math.round(base * .5)]; }   // points; as goodScore in src/js/games/stickers/logic.js
  if (r.mode === 'pipes') { const base = 6 + r.par * 1.6, most = r.wait + 3 * (r.par + .5) - 2; return [r.name, true, +Math.min(base * .8, most * .6).toFixed(2), +Math.min(base * 1.9, most).toFixed(2)]; }   // seconds, before the water gets away; as pipes/logic.js goodTime, lastTime
  if (r.mode === 'parking') { const base = 4 + r.par * 2.2; return [r.name, true, +(base * .8).toFixed(2), +(base * 1.9).toFixed(2)]; }   // seconds; as parking/game.js's sample board
  if (r.mode === 'archery') {   // points, in tens; as archery/game.js's sample board: faster, smaller and more objects score less
    const b = 450 * Math.pow(1.8 / ({ slow: 1.3, normal: 1.8, fast: 2.5, crazy: 3.4 }[r.speed] || 1.8), .5) * Math.sqrt({ small: .8, medium: 1, large: 1.2 }[r.size] || 1) * (1.2 - ({ few: .2, some: .35, many: .55, most: .75 }[r.mix] || .35) * .6);
    return [r.name + '|score', false, Math.round(b * .115) * 10, Math.round(b * .045) * 10, 10];
  }
  if (r.mode === 'fruitdrop') {   // points, in tens; the same sum as goodScore in src/js/games/fruitdrop/logic.js
    const n = r.count * (2 * (.98 - (r.count - 5) * .004 - (2700 - ({ slow: 2700, normal: 2100, fast: 1600, crazy: 1200 }[r.speed] || 2100)) / 1500 * .12) - 1);
    return [r.name + '|score', false, Math.min(r.count, Math.round(n * 1.02)) * 10, Math.round(n * .4) * 10, 10];
  }
  if (r.mode === 'shell') return [r.name + '|score', false, r.rounds * 190, Math.max(1, r.rounds - 1) * 150];   // points: 100 a right guess plus up to 100 for speed (src/js/games/shell/logic.js)
  if (r.mode === 'cupcount') {   // points: 100 a cup guessed right plus up to 100 for speed, 50 off a wrong one (pointsFor in src/js/games/cupcount/logic.js)
    const n = r.cups, at = (k, bonus) => Math.max(0, k * (100 + bonus) - (n - k) * 50);
    const near = (v) => Array.from({ length: n }, (_, i) => at(i + 1, Math.max(0, Math.min(100, Math.round((v + (n - i - 1) * 50) / (i + 1)) - 100)))).reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), 0);
    return [r.name + '|score', false, at(n, 85), at(n - 1, 40), near];
  }
  if (r.mode === 'wingit') {   // points, in tens; the same sum as goodScore in src/js/games/wingit/logic.js
    const n = 34 * Math.pow(230 / ({ slow: 180, normal: 230, fast: 290, crazy: 360 }[r.speed] || 230), .8) * Math.pow(({ close: 330, medium: 440, far: 570 }[r.dist] || 440) / 440, .7);
    return [r.name + '|score', false, Math.round(n * 1.1) * 10, Math.max(1, Math.round(n * .15)) * 10, 10];
  }
  if (r.mode === 'bricks') {   // points, in fives; the same sum as goodScore in src/js/games/bricks/logic.js
    const b = 700 * Math.sqrt(640 / ({ slow: 500, normal: 640, fast: 800, crazy: 1000 }[r.speed] || 640)) * Math.sqrt(({ narrow: 84, medium: 124, wide: 172 }[r.paddle] || 124) / 124) * (1 + (r.balls - 1) * .25) * Math.min(1, .5 + r.level.length / 60);
    return [r.name + '|score', false, Math.round(b * 1.15 / 5) * 5, Math.round(b * .35 / 5) * 5, 5];
  }
  if (r.mode === 'copycat') {   // rounds; as copycat/game.js's sample board: more colours and less time score lower
    const base = Math.max(4, Math.round(13 - (r.pads - 4) * .8 - Math.max(0, 2 - r.wait) * 2));
    return [r.name + '|score', false, Math.round(base * 1.15), Math.max(1, Math.round(base * .45))];
  }
  if (r.mode === 'balloon') {   // pops; as balloon/game.js's sample board: quicker balloons and more colours score lower
    const base = 36 * Math.pow(5000 / (BALLOON_RISE[r.speed] || 5000), .6) * (1 - (r.colors - 4) * .06);
    return [r.name + '|score', false, Math.round(base * 1.15), Math.max(1, Math.round(base * .5))];
  }
  if (r.mode === 'notedrop') {   // points; as notedrop/game.js's sample board: a whole song perfect with every long note held (x4), less with more lanes and faster notes
    const top = ND_TOP[r.song] || 8000;
    const hard = 1 - (r.lanes - 3) * .04 - (2000 / (ND_FALL[r.speed] || 2000) - 1) * .1;
    return [r.name + '|score', false, Math.round(top * .95 * hard / 10) * 10, Math.round(top * .45 * hard / 10) * 10, 10];
  }
  if (r.mode === 'dropcatch') {   // blocks left on the pile; as dropcatch/game.js's sample board: faster, smaller-catcher and big-block games score less
    const b = 18 * Math.sqrt(210 / (DC_FALL[r.speed] || 210)) * ((DC_CATCH[r.catcher] || .42) / .42) * Math.pow(.14 / (DC_BLOCK[r.size] || .14), .4);
    return [r.name + '|score', false, Math.round(b * 1.15), Math.max(1, Math.round(b * .5))];
  }
  if (r.mode === 'sling') {   // best: what a very good player gets; typical: about half the blocks
    const { all, near, best } = slingScores(r);
    return [r.name + '|score', false, best, near(all * .45), near];
  }
  const base = r.mode === 'stack' ? 34 * (150 / STACK_V0[r.speed]) * ((STACK_W[r.width] || .5) / .5) : 40 * (1800 / TARGET_LIFE[r.speed]) * Math.sqrt((TARGET_F[r.size] || .09) / .09);
  return [r.name + '|score', false, Math.round(base * 1.15), Math.max(1, Math.round(base * .5))];
}
// [board, lower is better, best, typical, step]: step is what scores come in (10: tens), or a function giving the closest possible score
const fit = (v, step) => (typeof step === 'function' ? step(v) : step ? Math.round(v / step) * step : v);
const BOARDS = SEEDED.flatMap((r) => (r.level.length && !['sling', 'parking', 'pipes', 'bricks', 'pairs', 'stickers', 'digdown', 'recall', 'ghosts'].includes(r.mode) ? levelBoards(r) : [gameBoard(r)]));
const NAMES = ['NovaFox', 'Mochi', 'LunaByte', 'Zed', 'Ghosty', 'PixelPete', 'Quark', 'Turbo', 'Sprout', 'Comet',
  'Biscuit', 'Waffles', 'Jinx', 'Pebble', 'Rocket_Rae', 'Kiwi', 'Echo_Eli', 'Marble', 'Nimbus', 'Tofu_Tim'];
// how recently each one was around: most online now or today, a few gone for days
const SEEN_MIN = [0, 1, 2, 0, 45, 130, 300, 600, 1, 900, 1500, 2880, 30, 4320, 0, 200, 7200, 75, 10080, 2];

// profile looks (ids from src/js/home/looks.js in the app). Premium players get at least one premium item.
const LOOKS = {
  freeBg: ['default', 'ocean', 'forest', 'ember', 'grape', 'slate'],
  premiumBg: ['starry', 'waves', 'confetti', 'sunrise'],
  freeBadge: ['none', 'gold', 'mint', 'sky', 'rose'],
  premiumBadge: ['crown', 'flame', 'rainbow', 'royal'],
};
const PREMIUM = ['NovaFox', 'LunaByte', 'Rocket_Rae', 'Nimbus', 'Comet', 'Jinx'];   // these have Premium unlocked
const pick = (list) => list[crypto.randomInt(list.length)];

// sample recorded runs: one short clip per kind of creator game, named after a seeded game (made in a browser, like the
// app's own recordings, with a cartoon player in the camera; `npm run server:samples` remakes them and samples.json,
// which says which game each clip belongs to and the score it ends on).
const SAMPLES = JSON.parse(fs.readFileSync(path.join(__dirname, 'sample-runs', 'samples.json'), 'utf8'));
const FRIENDS_ONLY = ['NovaFox', 'Mochi', 'LunaByte', 'Zed'];   // their runs are for friends (NovaFox, Mochi and LunaByte are the test account's friends)
const NO_RUNS = ['Biscuit', 'Pebble', 'Tofu_Tim'];                 // some players haven't recorded anything
function randomLook(premium) {
  if (!premium) return { bg: pick(LOOKS.freeBg), badge: pick(LOOKS.freeBadge) };
  const both = crypto.randomInt(3) > 0;          // usually premium background and badge; sometimes just one of them
  const bgFirst = crypto.randomInt(2) === 0;
  return {
    bg: both || bgFirst ? pick(LOOKS.premiumBg) : pick(LOOKS.freeBg),
    badge: both || !bgFirst ? pick(LOOKS.premiumBadge) : pick(LOOKS.freeBadge),
  };
}

const rand = (a, b) => a + crypto.randomInt(1e6) / 1e6 * (b - a);
const score = (best, typical, lower, skill) => {      // skill 0..1: 1 = near the best possible
  const v = typical + (best - typical) * skill * rand(0.85, 1.05);
  const clamped = lower ? Math.max(best, v) : Math.min(best, v);
  return best % 1 || typical % 1 ? +clamped.toFixed(2) : Math.round(clamped);
};

async function main() {
  const db = createDb(DATA_DIR);
  try {
    if (flag('--reset')) {
      const fake = db.playersByEmailDomain(DOMAIN);
      fake.forEach((p) => db.deletePlayer(p.id));
      const test = db.userByEmail(TEST.email);
      if (test) db.deletePlayer(test.id);
      console.log(`Removed ${fake.length} fake players${test ? ' and the test account' : ''}.`);
      return;
    }

    const passHash = await hashPassword(PASSWORD);
    const ids = {};
    let added = 0;
    NAMES.forEach((name, i) => {
      const email = name.toLowerCase() + '@' + DOMAIN;
      const existing = db.userByEmail(email);
      if (existing) { ids[name] = existing.id; return; }
      if (db.userByUsername(name)) { console.log(`Skipped ${name}: a real account already has that username.`); return; }
      const id = 'seed_' + crypto.randomBytes(12).toString('hex');
      db.ensureGuest(id);
      db.register(id, { email, username: name, passHash });
      ids[name] = id; added++;
    });

    // saved data, like a real player's: best scores, run counts, last played. Also for fake players from an earlier
    // seed, on the games they have no score on yet (new seeded games), so their boards fill too. Whether a player has
    // played a game and how good they are come from a hash of their id, so running this again adds nothing.
    const frac = (text) => crypto.createHash('sha1').update(text).digest().readUInt32BE(0) / 2 ** 32;
    let newScores = 0, repaired = 0;
    // fake players' scores on games that are no longer seeded (the feed went from 34 to 3 of each kind on 2026-12-15),
    // unless a player has published a game by that name since: the score, the saved best and the run count go
    const boards = new Set(BOARDS.map(([board]) => board));
    let dropped = 0;
    Object.values(ids).forEach((id) => {
      db.scoreBoards(id).forEach((board) => {
        const game = board.replace(/\|score$/, '');
        if (boards.has(board) || db.nameTaken(game, '')) return;
        db.dropScore(id, board); db.setKv(id, board, null); db.setKv(id, 'runs:' + game, null); db.setKv(id, 'last:' + game, null);
        dropped++;
      });
    });
    if (dropped) console.log(`Removed ${dropped} fake scores on games that are no longer seeded.`);
    Object.values(ids).forEach((id) => {
      const kv = db.getAll(id).kv, skill = 0.15 + frac(id + ':skill') * 0.85;
      // Sling Shot scores no run can end on, from before 2026-12-29: taken off here, and given again below
      BOARDS.filter(([board, , best, , step]) => typeof step === 'function' && kv[board] !== undefined && (kv[board] > best || step(kv[board]) !== kv[board])).forEach(([board]) => {
        db.dropScore(id, board); db.setKv(id, board, null); delete kv[board]; repaired++;
      });
      const played = BOARDS.filter(([board]) => kv[board] === undefined && frac(id + ':' + board) < 0.85);
      const scores = played.map(([board, lower, best, typical, step]) => ({ board, lower, value: fit(score(best, typical, lower, skill), step) }));
      if (!scores.length) return;
      db.submitScores(id, scores);
      scores.forEach((s) => {
        const game = s.board.replace(/\|score$/, '');                                   // run counts go by the game's name
        db.setKv(id, s.board, s.value);
        if (kv['runs:' + game] !== undefined) return;                                     // a repaired score: the run count stays
        db.setKv(id, 'runs:' + game, crypto.randomInt(1, 60));
        db.setKv(id, 'last:' + game, Date.now() - crypto.randomInt(1, 14 * 24 * 60) * 60e3);
      });
      newScores += scores.length;
    });

    // profile looks (card background and avatar badge) and Premium. Also given to fake players from an earlier
    // seed that have no look yet; a look someone picked by logging in as a fake player is kept.
    let looks = 0;
    Object.entries(ids).forEach(([name, id]) => {
      const premium = PREMIUM.includes(name);
      db.setPremium(id, premium);
      if (db.getAll(id).kv.profile) return;
      db.setKv(id, 'profile', randomLook(premium)); looks++;
    });

    // recorded runs, for players that have none yet: Premium players up to 3, others 1
    let runs = 0;
    Object.entries(ids).forEach(([name, id]) => {
      if (NO_RUNS.includes(name) || db.recordings(id).length) return;
      const n = Math.min(db.recLimit(id), PREMIUM.includes(name) ? 1 + crypto.randomInt(3) : 1);
      const games = SAMPLES.slice();
      for (let i = games.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [games[i], games[j]] = [games[j], games[i]]; }
      games.length = n;
      games.forEach((smp) => {
        const visibility = FRIENDS_ONLY.includes(name) ? 'friends' : crypto.randomInt(10) < 7 ? 'public' : crypto.randomInt(2) ? 'friends' : 'private';
        const created = Date.now() - crypto.randomInt(5, 4 * 24 * 60) * 60e3;   // within the last 4 days
        db.addRecording(id, { game: smp.game, score: smp.score, duration: smp.duration, mime: 'video/webm', visibility, created, status: 'approved' }, fs.readFileSync(path.join(__dirname, 'sample-runs', smp.file)));
        runs++;
      });
    });

    // friendships among the fake players: a few accepted, a few still pending
    const names = Object.keys(ids);
    const link = (a, b, accept) => {
      if (!ids[a] || !ids[b]) return;
      if (db.relation(ids[a], ids[b]) !== 'none') return;
      db.requestFriend(ids[a], ids[b]);
      if (accept) db.acceptFriend(ids[b], ids[a]);
    };
    for (let i = 0; i < names.length; i++) {
      link(names[i], names[(i + 1) % names.length], true);
      link(names[i], names[(i + 3) % names.length], true);
      if (i % 4 === 0) link(names[i], names[(i + 7) % names.length], false);
    }

    // last seen times last, so the steps above don't count as activity
    names.forEach((n, i) => db.touch(ids[n], Date.now() - SEEN_MIN[NAMES.indexOf(n) % SEEN_MIN.length] * 60e3));

    // the Premium test account (kept if it exists; its password and Premium are set again)
    let test = db.userByEmail(TEST.email);
    if (!test) {
      if (db.userByUsername(TEST.username)) console.log(`Skipped the test account: the username ${TEST.username} is taken.`);
      else {
        const id = 'seed_' + crypto.randomBytes(12).toString('hex');
        db.ensureGuest(id);
        test = db.register(id, { email: TEST.email, username: TEST.username, passHash: await hashPassword(TEST.password) });
      }
    } else db.setPassword(test.id, await hashPassword(TEST.password));
    if (test) {
      db.setPremium(test.id, true);
      ['NovaFox', 'Mochi', 'LunaByte'].forEach((n) => { if (ids[n] && db.relation(test.id, ids[n]) === 'none') { db.requestFriend(ids[n], test.id); db.acceptFriend(test.id, ids[n]); } });
      console.log(`Test account with Premium: ${TEST.email} / ${TEST.password} (username ${test.username}).`);
    }

    // optional: connect them to your own account
    const mine = opt('--with');
    if (mine) {
      const me = db.userByUsername(mine);
      if (!me) console.log(`No account named "${mine}" - sign up in the app first, then run this again.`);
      else {
        let friends = 0, requests = 0;
        ['NovaFox', 'Mochi', 'LunaByte'].forEach((n) => { if (ids[n] && db.relation(me.id, ids[n]) === 'none') { db.requestFriend(ids[n], me.id); db.acceptFriend(me.id, ids[n]); friends++; } });
        ['Zed', 'Ghosty', 'Kiwi'].forEach((n) => { if (ids[n] && db.relation(me.id, ids[n]) === 'none') { db.requestFriend(ids[n], me.id); requests++; } });
        ['Quark', 'Turbo', 'Comet'].forEach((n) => db.touch(ids[n], Date.now()));   // a few more people online right now
        console.log(`Connected to ${me.username}: ${friends} new friends, ${requests} friend requests waiting.`);
      }
    }

    console.log(`Added ${added} fake players (${names.length} in total). Log in as any of them with <name>@${DOMAIN} / ${PASSWORD}.`);
    if (repaired) console.log(`Replaced ${repaired} fake Sling Shot scores that no run could end on.`);
    if (newScores) console.log(`Gave fake players ${newScores} scores on the seeded games' leaderboards.`);
    if (runs) console.log(`Gave fake players ${runs} recorded runs (public, friends-only and private) for Watch runs and their profiles.`);
    if (looks) console.log(`Gave ${looks} fake players a profile look (${PREMIUM.join(', ')} have Premium, so theirs can use premium items).`);
    console.log('Try searching for: nova, mo, pixel, rocket, tofu');
  } finally {
    db.close();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
