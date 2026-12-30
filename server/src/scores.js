// Plausibility checks for leaderboard scores.
//
// The games run in the browser, so the server can't prove a score is real. These checks only throw
// out values no honest run can produce: out of range, the wrong kind of number, or the wrong direction.
//
// Every board belongs to a published game (the app's built-in minigames were removed on 2026-12-14; the feed's
// starting games are published records too): "<name>" is a time in seconds (lower is better: levels, Pictured,
// Match, Pairs, Dig Down, Parked In, Leaky Pipes) and "<name>|score" a whole number, higher is better (level points, Stack floors, Target hits). When the
// player submitting owns a draft or published level with that name, its points are checked against the most that
// level can give.

const BUILTIN = {};                                                    // no games with fixed rules any more

const LEVEL_TIME = { lower: true, int: false, min: 0.1, max: 3600 };     // seconds to finish a level
const LEVEL_POINTS = { lower: false, int: true, min: 0, max: 1000 + 10000 * 200 };   // 1000 for finishing + up to 10000 per collectable
const FINISH_POINTS = 1000;                                            // same as createScene's win score

// The most points a saved level can give: finishing plus every collectable. Only platformers and mazes score that way;
// the puzzle and reflex games (Sling Shot points, Note Drop points, Stack floors...) have their own scales.
const GAME_MODES = ['pictured', 'match', 'stack', 'target', 'sling', 'copycat', 'balloon', 'notedrop', 'dropcatch', 'parking', 'pipes', 'archery', 'bricks', 'pairs', 'stickers', 'fruitdrop', 'wingit', 'shell', 'cupcount', 'digdown', 'recall', 'ghosts'];
function levelMaxPoints(rec) {
  if (!rec || !Array.isArray(rec.level) || GAME_MODES.includes(rec.mode)) return null;
  return FINISH_POINTS + rec.level.reduce((n, o) => n + (o && o.kind === 'collectable' ? (Number.isFinite(+o.pts) && o.pts != null ? Math.max(0, +o.pts) : 100) : 0), 0);
}

// ownLevel(name) -> the caller's draft or published record with that name, or null
function checkScore({ board, value }, ownLevel = () => null) {
  let rule = BUILTIN[board];
  if (!rule) {
    const isPoints = board.endsWith('|score');
    rule = isPoints ? { ...LEVEL_POINTS } : LEVEL_TIME;
    if (isPoints) {
      const max = levelMaxPoints(ownLevel(board.slice(0, -'|score'.length)));
      if (max != null) rule.max = max;
    }
  }
  if (rule.int && !Number.isInteger(value)) return { ok: false, reason: 'must be a whole number' };
  if (value < rule.min) return { ok: false, reason: `below the minimum of ${rule.min}` };
  if (value > rule.max) return { ok: false, reason: `above the maximum of ${rule.max}` };
  return { ok: true, score: { board, value: rule.int ? value : Math.round(value * 100) / 100, lower: rule.lower } };
}

module.exports = { checkScore, BUILTIN };
