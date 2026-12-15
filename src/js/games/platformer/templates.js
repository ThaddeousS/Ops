// a new platformer's level (not a blank one): platforms laid out for the scroll direction, and a finish on the last one.
// Sideways: platforms all the way along the 3 screens; up: a zig-zag climb; down: a ceiling and a zig-zag down; static:
// three steps. Also puts the character where it starts. c: the scene's helpers and sizes (createScene).
export function platformerTemplate(s, c) {
  const { makeObj, MODE, HZ, W0, H0, k, step, pw, gh, wb, DEF } = c;
  if (c.blank) return [];
  const level = (s.scrolls && HZ) ? (() => {                    // side-scroller template (auto and manual): platforms to jump onto all the way along the 3 screens
    const S = Math.max(W0 * .28, pw * 1.45), cnt = Math.floor(W0 * 2.25 / S) + 1, out = [];
    for (let i = 0; i < cnt; i++) {
      const u = W0 * .55 + i * S, last = i === cnt - 1, n = last ? 1 : [1, 2, 3][i % 3];     // u = distance travelled from the start edge
      const o = makeObj('floor', MODE === 'right' ? u : W0 - u, H0 - gh() - step * n); o.w = last ? pw * 1.5 : pw; out.push(o);
    }
    return out;
  })() : (s.scrolls && MODE === 'top') ? (() => {                                  // climber template (auto and manual): a zig-zag of platforms up all 3 screens
    const G = 120, off = Math.max(W0 * .1, (pw + 30) / 2), out = [];             // 120px apart: within a jump, and quick enough to stay ahead of the screen
    for (let y = H0 - gh() - G, i = 0; y > wb().y + 140; y -= G, i++) { const o = makeObj('floor', W0 / 2 + (i % 2 ? -1 : 1) * off, y); o.w = pw; out.push(o); }   // zig-zag, leaving a gap to jump up through
    const last = out[out.length - 1]; last.x = W0 / 2; last.w = pw * 1.5;        // the topmost platform is wider and carries the flag
    return out;
  })() : (s.scrolls && MODE === 'bottom') ? (() => {                            // downward template: a ceiling, then a zig-zag of platforms all the way down
    const G = 150, off = Math.max(W0 * .1, (pw + 30) / 2), out = [], bot = wb().y + wb().h - gh();
    const ceil = makeObj('floor', W0 / 2, 12, { plain: true, tex: 'stone' }); ceil.w = W0; ceil.h = 24; out.push(ceil);
    const first = makeObj('floor', W0 / 2, 230); first.w = pw; out.push(first);  // the character starts on this one
    for (let y = 230 + G, i = 0; y < bot - 150; y += G, i++) { const o = makeObj('floor', W0 / 2 + (i % 2 ? 1 : -1) * off, y); o.w = pw; out.push(o); }
    const last = out[out.length - 1]; last.x = W0 / 2; last.w = pw * 1.5; last.y = bot - 140;   // the bottom platform sits just above the ground, is wider, and carries the flag
    return out;
  })() : [[-250, 1], [-20, 2], [210, 3]].map(([dx, n]) => { const o = makeObj('floor', W0 / 2 + dx * k, H0 - gh() - step * n); o.w = pw; return o; });
  if (s.scrolls && HZ) {                                     // the flag sits on the very last platform, at its far end
    const last = level[level.length - 1], sg = MODE === 'right' ? 1 : -1;
    level.push(makeObj('finish', last.x + sg * (last.w / 2 - 28), last.y - 9 - DEF.finish.h / 2));
    s.player.setPosition((MODE === 'right' ? .2 : .8) * W0, s.player.y);        // starts on the side it will be pinned to
  } else if (s.scrolls && MODE === 'top') {
    const last = level[level.length - 1];
    level.push(makeObj('finish', last.x, last.y - 9 - DEF.finish.h / 2));
    s.player.setPosition(W0 / 2 - Math.max(W0 * .1, (pw + 30) / 2), s.player.y);   // starts beside the first platform, not under it
  } else if (s.scrolls && MODE === 'bottom') {
    const last = level[level.length - 1];
    level.push(makeObj('finish', last.x, last.y - 9 - DEF.finish.h / 2));
    s.player.setPosition(W0 / 2, 230 - 9 - 24);
  } else {                                                              // the template ends with a finish line on the top platform
    const top = level[2];
    level.push(makeObj('finish', top.x + pw / 2 - 28, top.y - 9 - DEF.finish.h / 2));
  }
  return level;
}
