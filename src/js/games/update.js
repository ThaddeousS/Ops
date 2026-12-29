import { LQ } from './data.js';
import { playSfx } from './sfx.js';
import { mazeMove } from './maze/move.js';
import { platformerMove } from './platformer/move.js';

export function updateScene() {
  const s = this;
  if (s.scrollUi) s.scrollUi();
  if (s.padUi) s.padUi();
  if (s.editing && s.scrolls && s.drag && s.drag.moved) {                        // dragging an object to the screen edge scrolls along
    const pt = s.input.activePointer, E = 48, v = 12, W = s.VW, H = s.VH, px = pt.x / s.K, py = pt.y / s.K;
    const d = s.hz ? (px < E ? -v : px > W - E ? v : 0) : (py < E + 70 ? -v : py > H - E ? v : 0);
    if (d) { if (s.hz) s.scrollBy(d, 0); else s.scrollBy(0, d); s.dragTo(pt); }
  }
  if (s.editing || s.finished) { s.walkAnim(s.editing ? 'idle' : false); return; }      // the editor: the idle cycle; at the end: still
  if (s.counting) { s.walkAnim('idle'); return; }                                 // the countdown before a run
  if (s.tickEnemies) s.tickEnemies(s.time.now);
  if (s.t0 == null) s.t0 = s.time.now;                                           // the clock starts on the first frame
  if (s.onTick) { const all = s.level.filter(o => o.kind === 'collectable'); s.onTick(s.time.now - s.t0, all.filter(o => o.got).length, all.length, s.collectCounts(), all.reduce((n, x) => n + (x.got ? x.pts : 0), 0)); }
  const ptr = s.input.activePointer, now = s.time.now;
  const lq = s.inLiquid(); if (lq && !s.wasWet) playSfx(lq === LQ.water ? 'splash' : 'slime', .6); s.wasWet = lq;   // a splash or squelch on getting into a liquid
  if (s.topdown) mazeMove(s, ptr, now); else platformerMove(s, now);
}
