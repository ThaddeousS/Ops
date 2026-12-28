// Pairs' rules that don't need a screen: how many pairs, the symbols, the card backs, dealing and laying out the cards.
// No imports, because scripts/make-seeded.js loads this file in Node.
// A game is a list of pairs, level: [{ kind: 'pair', s }], s a symbol's id, each symbol once. Where the cards lie isn't
// saved: they're shuffled every play.
export const PAIRS = { min: 2, max: 20, def: 8 };
// the symbols on the cards (art: pairs-data.js SYM_ART): more than PAIRS.max, so there's always a choice
export const SYMS = [
  ['fox', 'Fox'], ['cat', 'Cat'], ['frog', 'Frog'], ['penguin', 'Penguin'], ['bee', 'Bee'], ['octopus', 'Octopus'], ['apple', 'Apple'], ['strawberry', 'Strawberry'],
  ['pineapple', 'Pineapple'], ['pizza', 'Pizza'], ['cupcake', 'Cupcake'], ['donut', 'Donut'], ['star', 'Star'], ['heart', 'Heart'], ['moon', 'Moon'], ['sun', 'Sun'],
  ['rainbow', 'Rainbow'], ['rocket', 'Rocket'], ['sailboat', 'Sailboat'], ['crown', 'Crown'], ['gem', 'Gem'], ['mushroom', 'Mushroom'], ['cactus', 'Cactus'], ['robot', 'Robot']
].map(([id, name]) => ({ id, name }));
// what a face-down card shows. premium: a paid plan to publish with it (server/src/premium.js has the same list)
export const BACKS = [
  { id: 'lattice', name: 'Lattice' },
  { id: 'waves', name: 'Waves' },
  { id: 'dots', name: 'Dots' },
  { id: 'rays', name: 'Rays' },
  { id: 'royal', name: 'Royal', premium: true },
  { id: 'stardust', name: 'Stardust', premium: true },
  { id: 'dragon', name: 'Dragon', premium: true },
  { id: 'koi', name: 'Koi Pond', premium: true },
  { id: 'neon', name: 'Neon', premium: true }
];
export const symOf = id => SYMS.find(s => s.id === id) || SYMS[0];
export const backOf = id => BACKS.find(b => b.id === id) || BACKS[0];

export const mix = (list, rnd = Math.random) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const newPairs = (n, rnd) => mix(SYMS, rnd).slice(0, n).map(s => ({ kind: 'pair', s: s.id }));   // n different symbols
export function tidyBase(r) {                                                    // everything but the pictures (engine.js tidyPairs does those too)
  r.back = backOf(r.back).id;
  const seen = new Set(), level = [];
  (Array.isArray(r.level) ? r.level : []).forEach(o => { if (o && SYMS.some(s => s.id === o.s) && !seen.has(o.s) && level.length < PAIRS.max) { seen.add(o.s); level.push({ kind: 'pair', s: o.s }); } });
  SYMS.forEach(s => { if (level.length < PAIRS.min && !seen.has(s.id)) level.push({ kind: 'pair', s: s.id }); });
  r.level = level;
  return r;
}
// n cards laid out in w x h: the rows and columns that make them largest (ratio: a card's width for its height), with
// the last row centred. Rows that come out full are preferred. Returns { cw, ch, at: [[x, y] of each card's middle] }.
export function layOut(n, w, h, ratio, most = Infinity) {
  let best = null;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols), ch = Math.min(h / rows, w / cols / ratio, most), score = ch * (n % cols ? .88 : 1);
    if (!best || score > best.score + .01) best = { cols, rows, ch, score };
  }
  const { cols, rows, ch } = best, cw = ch * ratio, last = n - cols * (rows - 1);
  return { cw, ch, at: Array.from({ length: n }, (_, i) => { const r = Math.floor(i / cols), k = r === rows - 1 ? last : cols; return [w / 2 + (i % cols - (k - 1) / 2) * cw, h / 2 + (r - (rows - 1) / 2) * ch]; }) };
}
// about how long a good first run takes, in seconds: the sample boards (server/scripts/seed.js copies this sum)
export const goodTime = r => 2 + r.level.length * 2;
