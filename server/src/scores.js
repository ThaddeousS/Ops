// Plausibility checks for leaderboard scores.
//
// The games run in the browser, so the server can't prove a score is real. These checks only throw
// out values no honest run can produce: out of range, the wrong kind of number, or the wrong direction.
//
// Built-in games have fixed rules below; the board name is the game's name. Anything else is a
// published level: "<level name>" is its time in seconds (lower is better) and "<level name>|score"
// its points (higher is better). When the player submitting owns a draft or published level with
// that name, its points are checked against the most that level can give.

const BUILTIN = {
  // 20 seconds, and the dots spawn at a fixed rate: at most 41 ever appear (a little slack for timers)
  'Tap Rush': { lower: false, int: true, min: 0, max: 45 },
  // average of three reactions in ms; a run under 100 ms is anticipation, not reaction
  'Reflex': { lower: true, int: true, min: 100, max: 10000 },
  // 16 taps in order, in seconds (penalties included)
  'Count Up': { lower: true, int: false, min: 2, max: 3600 },
  // floors, rounds and pipes have no hard limit; these are far beyond any human run
  'Stack': { lower: false, int: true, min: 0, max: 1000 },
  'Flappy Hop': { lower: false, int: true, min: 0, max: 1000 },
  'Echo': { lower: false, int: true, min: 0, max: 100 },
};

const LEVEL_TIME = { lower: true, int: false, min: 0.1, max: 3600 };     // seconds to finish a level
const LEVEL_POINTS = { lower: false, int: true, min: 0, max: 1000 + 10000 * 200 };   // 1000 for finishing + up to 10000 per collectable
const FINISH_POINTS = 1000;                                            // same as createScene's win score

// The most points a saved level can give: finishing plus every collectable.
function levelMaxPoints(rec) {
  if (!rec || !Array.isArray(rec.level)) return null;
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
