// Dig Down's rules that don't need a screen, so scripts/make-seeded.js can load them in Node (no imports): the settings,
// what can be buried, and whether everything on a board can be dug up.
// A board is cols x rows squares of dirt, level: [{ kind: 'good' | 'bad', c, r, s }] (c, r from the top left, s an ITEMS
// id), at most one thing a square. The player starts on top, over any column, and digs left, right or down, never up.
export const COLS = { min: 4, max: 9, def: 6 }, ROWS = { min: 3, max: 10, def: 6 };
export const GOODS = { max: 15, def: 5 }, BADS = { max: 25, def: 5 };               // how many of each a board can have
// k: 'good' to find, 'bad' (only the bomb, since 2026-12-29) ends the run. The place in this list is the thing's picture slot (img0..img5)
export const ITEMS = [
  { id: 'chest', k: 'good', name: 'Treasure chest' }, { id: 'gem', k: 'good', name: 'Gem' }, { id: 'crown', k: 'good', name: 'Crown' }, { id: 'coins', k: 'good', name: 'Pot of gold' }, { id: 'bone', k: 'good', name: 'Bone' },
  { id: 'bomb', k: 'bad', name: 'Bomb' }];
export const WHO = [{ id: 'boy', name: 'Boy' }, { id: 'girl', name: 'Girl' }];
export const TONES = [{ id: 'light', name: 'Light' }, { id: 'medium', name: 'Medium' }, { id: 'dark', name: 'Dark' }];
export const itemOf = id => ITEMS.find(i => i.id === id) || ITEMS[0];
export const countOf = (r, k) => r.level.reduce((n, o) => n + (o.kind === k ? 1 : 0), 0);
const whole = (n, { min, max, def }) => { const v = n == null ? NaN : Math.round(+n); return Math.max(min, Math.min(max, Number.isFinite(v) ? v : def)); };
const oneOf = (list, id) => (list.find(x => x.id === id) || list[0]).id;
export function tidyBase(r) {                                                     // everything but the pictures (engine.js tidyDig does those too)
  r.cols = whole(r.cols, COLS); r.rows = whole(r.rows, ROWS); r.who = oneOf(WHO, r.who); r.tone = oneOf(TONES, r.tone);
  const seen = new Set(), n = { good: 0, bad: 0 }, most = { good: GOODS.max, bad: BADS.max };
  r.level = (Array.isArray(r.level) ? r.level : []).filter(o => {
    const at = o && o.c + ',' + o.r, it = o && (ITEMS.find(i => i.id === o.s) || (o.kind === 'bad' ? itemOf('bomb') : null));   // the snake, spider and poison of the first version are bombs now
    if (!it || !Number.isInteger(o.c) || !Number.isInteger(o.r) || o.c < 0 || o.r < 0 || o.c >= r.cols || o.r >= r.rows || seen.has(at) || n[it.k] >= most[it.k]) return false;
    seen.add(at); n[it.k]++; return true;
  }).map(o => { const s = o.kind === 'bad' && !ITEMS.some(i => i.id === o.s) ? 'bomb' : o.s; return { kind: itemOf(s).k, c: o.c, r: o.r, s }; });
  return r;
}
// the columns of row r that can be reached along it from column c, without digging into a bad thing (none if c has one)
const along = (bad, cols, r, c) => { if (bad.has(c + ',' + r)) return []; let a = c, b = c; while (a > 0 && !bad.has(a - 1 + ',' + r)) a--; while (b < cols - 1 && !bad.has(b + 1 + ',' + r)) b++; return Array.from({ length: b - a + 1 }, (_, i) => a + i); };
const badSet = rec => new Set(rec.level.filter(o => o.kind === 'bad').map(o => o.c + ',' + o.r));
// can everything good be dug up? A row's good things have to be on one stretch without a bad one, since there's no way back up
export function winnable(rec) {
  const bad = badSet(rec); let from = Array.from({ length: rec.cols }, (_, c) => c);
  for (let r = 0; r < rec.rows; r++) {
    const need = rec.level.filter(o => o.kind === 'good' && o.r === r).map(o => o.c), next = new Set();
    from.forEach(c => { const way = along(bad, rec.cols, r, c); if (need.every(n => way.includes(n))) way.forEach(x => next.add(x)); });
    if (!next.size) return !rec.level.some(o => o.kind === 'good' && o.r >= r);   // the way down ends here: fine if nothing's left to find
    from = [...next];
  }
  return true;
}
// from (c, r), on the bottom row: can the things still missing (a list) be reached?
export const inReach = (rec, c, r, missing) => { const way = along(badSet(rec), rec.cols, r, c); return missing.every(o => o.r === r && way.includes(o.c)); };
const free = rec => { const used = new Set(rec.level.map(o => o.c + ',' + o.r)), out = []; for (let r = 0; r < rec.rows; r++) for (let c = 0; c < rec.cols; c++) if (!used.has(c + ',' + r)) out.push({ c, r }); return out; };
const mix = (list, rnd) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// puts one more thing (an ITEMS id) on a random free square, one that keeps the board winnable if there is one. false: the board is full
export function bury(rec, s, rnd = Math.random) {
  const spots = mix(free(rec), rnd).map(p => ({ kind: itemOf(s).k, ...p, s })); if (!spots.length) return false;
  rec.level.push(spots.find(o => winnable({ ...rec, level: [...rec.level, o] })) || spots[0]); return true;
}
// every thing moved to a new random square: winnable whenever that can be done
export function rebury(rec, rnd = Math.random) {
  const things = rec.level.map(o => o.s), one = () => { const t = { ...rec, level: [] }; mix(things, rnd).forEach(s => bury(t, s, rnd)); return t.level; };
  let level = one(); for (let i = 0; i < 40 && !winnable({ ...rec, level }); i++) level = one();
  rec.level = level; return rec;
}
export const lookMs = r => Math.min(9000, 3000 + 350 * r.level.length);           // how long the things show before the dirt covers them
// about how long a good run takes, in seconds: the sample boards (server/scripts/seed.js copies this sum)
export const goodTime = r => 2 + r.rows * .8 + countOf(r, 'good') * 1.2;
