// the maze's movement, one frame of it (updateScene calls it while playing): four directions only, one axis at a time,
// gliding from cell to cell on the 40 px grid. Keys, the on-screen d-pad (touchpad.js), a held pointer or a quick tap.
export function mazeMove(s, ptr, now) {
  const p = s.player;
  if (s.sinkT) { s.pv(0, 0); return; }
  const k = s.cursors, w = s.keys;
  const pd = s.pad || {};                                                      // the on-screen d-pad on touch screens (touchpad.js)
  let dx = (k.right.isDown || w.D.isDown || pd.r ? 1 : 0) - (k.left.isDown || w.A.isDown || pd.l ? 1 : 0), dy = (k.down.isDown || w.S.isDown || pd.d ? 1 : 0) - (k.up.isDown || w.W.isDown || pd.u ? 1 : 0);
  if (s.steer && ptr.isDown && !dx && !dy) { const ex = ptr.x / s.K - p.x, ey = ptr.y / s.K - p.y; if (Math.hypot(ex, ey) > 14) { if (Math.abs(ex) > Math.abs(ey)) dx = Math.sign(ex); else dy = Math.sign(ey); } }
  if (!dx && !dy && s.tap && now - s.tap.t < 160) { dx = s.tap.dx; dy = s.tap.dy; } if (s.tap && (dx || dy) && now - s.tap.t >= 160) s.tap = null;
  if (dx && !s.pdx) s.axis = 'x'; if (dy && !s.pdy) s.axis = 'y'; s.pdx = dx; s.pdy = dy;
  if (dx && dy) { if (s.axis === 'y') dx = 0; else dy = 0; }
  const m = (s.inSand() ? .6 : 1) * (s.inLiquid() ? s.inLiquid().spd : 1);
  if (s.gm) {                                                                  // gliding from one cell to the next
    const q = Math.min(1, (now - s.gm.t0) / s.gm.dur);
    s.pReset(s.gm.fx + (s.gm.tx - s.gm.fx) * q, s.gm.fy + (s.gm.ty - s.gm.fy) * q);
    if (q >= 1) s.gm = null;
  }
  if (!s.gm) {                                                                 // on a cell: start the next step if a direction is held and the cell is free
    const cx = s.cellC(p.x), cy = s.cellC(p.y);
    if (Math.abs(p.x - cx) > .5 || Math.abs(p.y - cy) > .5) s.pReset(cx, cy);
    if ((dx || dy) && s.tap && s.cellFree(cx + dx * 40, cy + dy * 40) || (dx || dy) && s.cellFree(cx + dx * 40, cy + dy * 40)) s.tap = null;
    if ((dx || dy) && s.cellFree(cx + dx * 40, cy + dy * 40)) s.gm = { fx: cx, fy: cy, tx: cx + dx * 40, ty: cy + dy * 40, t0: now, dur: 40 / (s.speed * m) * 1000 };
  }
  s.pv(0, 0);
  if (dx || dy) s.setFace(dx < 0 ? 'west' : dx > 0 ? 'east' : dy < 0 ? 'north' : 'south');   // face the way it is going (top-down art per direction)
  s.walkAnim(s.gm || dx || dy ? true : 'idle');                                // walk while stepping between cells, idle standing still
}
