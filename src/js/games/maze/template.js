// a new maze's level: the arena starts at 40,40 and is 640 wide = 16 x 16 cells; the character starts in the top-left
// cell. The template is a snake: five bars it winds back and forth through, single blocks to steer round, and the finish
// in the bottom-right cell. blank: an empty arena.
export function mazeTemplate(s, makeObj, blank) {
  s.player.setPosition(60, 60);
  if (blank) return [];                                                        // blank: an empty arena
  const out = [], W1 = (c, r, n, m) => out.push(makeObj('wall', 40 + (c + n / 2) * 40, 40 + (r + m / 2) * 40, { w: n * 40, h: m * 40, ang: 0, tex: 'stone' }));   // wall block at cell (c, r), n x m cells
  W1(0, 2, 13, 1); W1(3, 5, 13, 1); W1(0, 8, 13, 1); W1(3, 11, 13, 1); W1(0, 14, 13, 1);   // five bars that make the maze snake back and forth
  [[6, 0], [10, 1], [8, 3], [4, 4], [9, 6], [5, 7], [7, 9], [11, 10], [4, 12], [9, 13]].forEach(([c, r]) => W1(c, r, 1, 1));   // single blocks to steer round
  out.push(makeObj('finish', 660, 660));                                       // bottom-right cell
  return out;
}
