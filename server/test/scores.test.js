// Score plausibility checks (scores.js): a player's own level caps its points board at finishing plus its
// collectables, but the puzzle and reflex games keep their own scales (a Note Drop song scores thousands).
const { test } = require('node:test');
const assert = require('node:assert');
const { checkScore } = require('../src/scores');

const level = { mode: 'right', level: [{ kind: 'collectable', pts: 100 }, { kind: 'finish' }] };
const notedrop = { mode: 'notedrop', song: 'ode', level: [] };

test('a level caps its points at finishing plus its collectables', () => {
  assert.equal(checkScore({ board: 'Lvl|score', value: 1100 }, () => level).ok, true);
  assert.equal(checkScore({ board: 'Lvl|score', value: 1200 }, () => level).ok, false);
});

test('puzzle and reflex games are not capped like levels', () => {
  const r = checkScore({ board: 'Song|score', value: 8450 }, () => notedrop);
  assert.equal(r.ok, true);
  assert.deepEqual(r.score, { board: 'Song|score', value: 8450, lower: false });
  assert.equal(checkScore({ board: 'Song|score', value: 12.5 }, () => notedrop).ok, false);   // still whole numbers
});
