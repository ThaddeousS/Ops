// Reflex games (Stack, Target, Balloon Pop) speed up as time passes, so a run can't go on forever: every RAMP_EVERY ms
// of play, every speed in the game goes up by RAMP_PCT of what it is then (speed = speed + speed * RAMP_PCT), on top of
// the game's own speed-ups (each floor, hit or pop) and past their caps. rampAt(ms) is the factor after ms of play:
// 1, then 1.1 at 5 s, 1.21 at 10 s, 1.33 at 15 s, ... (about 2.6 at 50 s, 6.7 at 100 s).
export const RAMP_EVERY = 5000, RAMP_PCT = .10;
export const rampAt = ms => Math.pow(1 + RAMP_PCT, Math.floor(Math.max(0, ms) / RAMP_EVERY));
export const RAMP_TEXT = 'It gets ' + Math.round(RAMP_PCT * 100) + '% faster every ' + RAMP_EVERY / 1000 + ' seconds.';
