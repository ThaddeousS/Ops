// The feed's order. No imports, so it can be tried in Node. A game's kind is what it is (def.kind: Stack, Pairs, Maze...;
// every platformer is one kind), its type the group it's in (def.type: platformer, puzzle, memory, reflex).
// - No kind comes back until every other kind in the feed has been shown (a round). A new round doesn't start with what
//   the last one ended on: a kind stays away for at least half as many games as there are kinds.
// - Two games of the same type don't follow each other, and one in between is avoided where the numbers allow it (there
//   are too many reflex kinds to always manage that).
// - Each kind has its own shuffled queue of games, so a game comes back only after the rest of its kind.
const kindOf = d => d.kind || 'other', typeOf = d => d.type || 'other';
export function feedOrder(rnd = Math.random) {
  let seen = new Set(), shown = [], queues = {};                                 // kinds seen this round; the last games shown, newest first: {kind, type}
  const mix = list => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const note = d => { seen.add(kindOf(d)); shown.unshift({ kind: kindOf(d), type: typeOf(d) }); shown.length = Math.min(shown.length, 60); };
  return {
    first(d, games) { queues[kindOf(d)] = mix(games.filter(g => kindOf(g) === kindOf(d) && g !== d)); note(d); },   // a game asked for, shown before the rest
    next(games) {                                                                // the next game; null when there are none
      const kinds = new Map(games.map(d => [kindOf(d), typeOf(d)]));
      if (!kinds.size) return null;
      if (![...kinds.keys()].some(k => !seen.has(k))) seen = new Set();          // all seen: a new round
      let open = [...kinds].filter(([k]) => !seen.has(k)).map(([kind, type]) => ({ kind, type }));
      const count = {}; open.forEach(o => { count[o.type] = (count[o.type] || 0) + 1; });
      const total = open.length, last = n => shown.slice(0, n);
      const prefer = ok => { const l = open.filter(ok); if (l.length) open = l; };   // each rule holds unless nothing would be left
      const away = last(Math.floor(kinds.size / 2)).map(o => o.kind);
      prefer(o => !away.includes(o.kind));
      prefer(o => !last(1).some(l => l.type === o.type));
      prefer(o => Object.entries(count).every(([t, n]) => t === o.type ? n - 1 <= total - n : n <= total - n));   // leaves enough of the others to go between the rest of the biggest type
      prefer(o => !last(2).some(l => l.type === o.type));
      const { kind } = open[Math.floor(rnd() * open.length)];
      let q = (queues[kind] || []).filter(d => games.includes(d));               // games that left the feed drop out
      if (!q.length) q = mix(games.filter(d => kindOf(d) === kind));
      const d = q.shift(); queues[kind] = q;
      note(d);
      return d;
    }
  };
}
