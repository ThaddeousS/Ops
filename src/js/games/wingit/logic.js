// Wing It's rules that don't need a screen and no imports, so scripts/make-seeded.js can load it in Node: the settings, and
// how fast the bird flies and where each opening is.
// The world is H units tall on every screen, the ground from GROUND down; a wider screen just sees further ahead.
export const H = 900, GROUND = 800, PTS = 10;                                     // PTS: what an obstacle flown through scores
export const PW = 104, LIP = 11, LIP_H = 40, GAP = 232, R = 25;                   // an obstacle's width, how far its rim sticks out each side and its height, the opening, and the bird's size for hits (a circle's radius)
export const GRAV = 1650, FLAP = 500, FALL = 640;                                 // units/s/s, the speed up a tap gives, and the fastest fall
export const SPEED_UP = .025;                                                     // each obstacle cleared: this much faster than before
export const BIRDS = ['Canary', 'Bluebird', 'Parrot', 'Toucan', 'Owl', 'Penguin', 'Flamingo', 'Eagle'].map(name => ({ id: name.toLowerCase(), name }));
export const SPEEDS = [                                                           // v: units a second at the start
  { id: 'slow', name: 'Slow', v: 180 }, { id: 'normal', name: 'Normal', v: 230 }, { id: 'fast', name: 'Fast', v: 290 }, { id: 'crazy', name: 'Crazy', v: 360 }];
export const DISTS = [                                                            // d: from one obstacle's middle to the next one's
  { id: 'close', name: 'Close', d: 330 }, { id: 'medium', name: 'Medium', d: 440 }, { id: 'far', name: 'Far', d: 570 }];
// what the obstacles are made of: tiles from games/materials.js; c the rim's colour, snd the knock when hit
export const TEXTURES = [
  { id: 'brick', name: 'Brick', c: '#6e2a1c', snd: 'stone' }, { id: 'stone', name: 'Stone', c: '#4d535c', snd: 'stone' }, { id: 'wood', name: 'Wood', c: '#6e4520', snd: 'wood' },
  { id: 'grass', name: 'Grass', c: '#2f6b2f', snd: 'wood' }, { id: 'dirt', name: 'Dirt', c: '#5a3517', snd: 'wood' }, { id: 'sand', name: 'Sand', c: '#a47b32', snd: 'stone' },
  { id: 'ice', name: 'Ice', c: '#4f8fb0', snd: 'ice' }, { id: 'marble', name: 'Marble', c: '#8c857a', snd: 'stone' }, { id: 'gold', name: 'Gold', c: '#9a7413', snd: 'stone' }];
export const PICS = 4;                                                            // picture slots (Use Images)
export const birdOf = id => BIRDS.find(b => b.id === id) || BIRDS[0];
export const speedOf = id => SPEEDS.find(s => s.id === id) || SPEEDS[1];
export const distOf = id => DISTS.find(s => s.id === id) || DISTS[1];
export const texOf = id => TEXTURES.find(t => t.id === id) || TEXTURES[0];
export function tidyBase(r) {                                                     // everything but the pictures (engine.js tidyWing does those too)
  r.bird = birdOf(r.bird).id; r.speed = speedOf(r.speed).id; r.dist = distOf(r.dist).id; r.tex = texOf(r.tex).id;
  return r;
}
export const speedAt = (rec, cleared) => speedOf(rec.speed).v * Math.pow(1 + SPEED_UP, cleared);
// The middle of obstacle i's opening, given the one before (null: the first). top: the highest the bird can fly.
// Never further up or down than the bird has time for at that speed, so there's always a way through.
export function nextGap(rec, i, prev, top, rnd = Math.random) {
  const lo = top + GAP / 2 + 46, hi = GROUND - GAP / 2 - 46;
  if (prev == null) return (lo + hi) / 2 + (rnd() - .5) * 80;
  const secs = (distOf(rec.dist).d - PW) / speedAt(rec, i), far = Math.max(50, Math.min(330, secs * 260));
  const a = Math.max(lo, prev - far), b = Math.min(hi, prev + far);               // picked within both limits, so openings don't pile up at the top or bottom
  return a + rnd() * (b - a);
}
// a good player's points: the sample boards (server/scripts/seed.js copies this sum)
export const goodScore = r => Math.round(34 * Math.pow(230 / speedOf(r.speed).v, .8) * Math.pow(distOf(r.dist).d / 440, .7)) * PTS;
