export function updateScene() {
  const s = this;
  if (s.scrollUi) s.scrollUi();
  if (s.editing && s.scrolls && s.drag && s.drag.moved) {                        // dragging an object to the screen edge scrolls along
    const pt = s.input.activePointer, E = 48, v = 12, W = s.scale.width, H = s.scale.height;
    const d = s.hz ? (pt.x < E ? -v : pt.x > W - E ? v : 0) : (pt.y < E + 70 ? -v : pt.y > H - E ? v : 0);
    if (d) { if (s.hz) s.scrollBy(d, 0); else s.scrollBy(0, d); s.dragTo(pt); }
  }
  if (s.editing || s.finished) return;
  if (s.tickEnemies) s.tickEnemies(s.time.now);
  if (s.t0 == null) s.t0 = s.time.now;                                           // the clock starts on the first frame
  if (s.onTick) { const all = s.level.filter(o => o.kind === 'collectable'); s.onTick(s.time.now - s.t0, all.filter(o => o.got).length, all.length, s.collectCounts(), all.reduce((n, x) => n + (x.got ? x.pts : 0), 0)); }
  const p = s.player, ptr = s.input.activePointer, now = s.time.now;
  if (s.topdown) {                                                               // maze: four directions only, one axis at a time
    if (s.sinkT) { s.pv(0, 0); return; }
    const k = s.cursors, w = s.keys;
    let dx = (k.right.isDown || w.D.isDown ? 1 : 0) - (k.left.isDown || w.A.isDown ? 1 : 0), dy = (k.down.isDown || w.S.isDown ? 1 : 0) - (k.up.isDown || w.W.isDown ? 1 : 0);
    if (s.steer && ptr.isDown && !dx && !dy) { const ex = ptr.x - p.x, ey = ptr.y - p.y; if (Math.hypot(ex, ey) > 14) { if (Math.abs(ex) > Math.abs(ey)) dx = Math.sign(ex); else dy = Math.sign(ey); } }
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
    if (dx < 0) p.setFlipX(true); else if (dx > 0) p.setFlipX(false);
    return;
  }
  const left = s.cursors.left.isDown || s.keys.A.isDown || (s.steer && ptr.isDown && ptr.x + s.cameras.main.scrollX < p.x - 14);
  const right = s.cursors.right.isDown || s.keys.D.isDown || (s.steer && ptr.isDown && ptr.x + s.cameras.main.scrollX > p.x + 14);
  if (s.auto && s.hz) { if (now > s.launchUntil && (s.autoAt == null || now < s.autoAt)) s.pvx(0); }   // sideways auto levels: autoStep moves the character with the screen
  else if (now > s.launchUntil) {                                                // a sideways spring launch isn't cancelled by steering
    const sand = s.inSand(), tgt = (left ? -s.speed : right ? s.speed : 0) * (sand ? .6 : s.inLiquid() ? s.inLiquid().spd : 1), onIce = s.surface() === 'ice';
    const vx = s.pb.velocity.x / (1 / 60);
    s.pvx(onIce ? vx + (tgt - vx) * (tgt ? .035 : .01) : tgt);                   // ice: slow to get going, slow to stop
  }
  if (!(s.auto && s.hz)) { if (left) p.setFlipX(true); else if (right) p.setFlipX(false); }
  const sand = s.inSand();
  const wet = s.inLiquid();
  if (wet && s.pb.velocity.y > wet.sink / 60) s.pvy(wet.sink);                               // water: you drift down slowly, and tapping jump swims you up
  if (sand && s.pb.velocity.y > 27 / 60) s.pvy(27);                              // sand: you sink through it slowly
  if (now - s.jumpAt < 140 && (s.feet() || sand || wet)) { s.pvy(-Math.sqrt(2 * 1100 * s.jumpH) * (wet ? wet.jmp : sand ? .7 : 1)); s.jumpAt = -1e9; }   // (a weaker jump to climb out of sand)
}
