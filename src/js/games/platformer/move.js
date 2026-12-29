// the platformer's movement, one frame of it (updateScene calls it while playing): running, ice, sand and liquids,
// the walk / idle / jump frames, landing sounds and the jump itself. Sideways auto levels: autoStep in scene.js moves
// the character with the screen, so its sideways speed isn't set here.
export function platformerMove(s, now) {
  const p = s.player;
  const left = s.cursors.left.isDown || s.keys.A.isDown || (s.pad && s.pad.l);
  const right = s.cursors.right.isDown || s.keys.D.isDown || (s.pad && s.pad.r);
  if (s.auto && s.hz) { if (now > s.launchUntil && (s.autoAt == null || now < s.autoAt)) s.pvx(0); }   // sideways auto levels: autoStep moves the character with the screen
  else if (now > s.launchUntil) {                                                // a sideways spring launch isn't cancelled by steering
    const sand = s.inSand(), tgt = (left ? -s.speed : right ? s.speed : 0) * (sand ? .6 : s.inLiquid() ? s.inLiquid().spd : 1), onIce = s.surface() === 'ice';
    const vx = s.vel(s.pb).x / (1 / 60);
    s.pvx(onIce ? vx + (tgt - vx) * (tgt ? .035 : .01) : tgt);                   // ice: slow to get going, slow to stop
  }
  if (!(s.auto && s.hz)) { if (left) p.setFlipX(true); else if (right) p.setFlipX(false); }
  const vxNow = s.auto && s.hz ? 175 : Math.abs(s.vel(s.pb).x / (1 / 60)), grounded = s.feet();   // sideways auto levels: the screen moves at 175 px/s
  if (grounded && s.airSince != null && now - s.airSince > 260 && !s.inLiquid()) s.sfx('land');   // a thump after a real fall or jump
  if (grounded) s.airSince = null; else if (s.airSince == null) s.airSince = now;
  const vy = s.vel(s.pb).y / (1 / 60), air = !grounded && !s.inLiquid() && (vy < -60 || now - s.airSince > 90);   // (not for a moment's gap under the feet)
  s.walkAnim(air ? (vy < 0 ? 'up' : 'down') : grounded && vxNow > 30 ? true : 'idle', vy);   // walk on the ground, idle standing still, jump frames in the air
  p.anims.timeScale = grounded && vxNow > 30 ? Phaser.Math.Clamp(vxNow / 221, .5, 1.6) : 1;   // legs keep pace with the speed
  const sand = s.inSand();
  const wet = s.inLiquid();
  if (wet && s.vel(s.pb).y > wet.sink / 60) s.pvy(wet.sink);                               // water: you drift down slowly, and tapping jump swims you up
  if (sand && s.vel(s.pb).y > 27 / 60) s.pvy(27);                              // sand: you sink through it slowly
  if (now - s.jumpAt < 140 && (s.feet() || sand || wet)) { s.pvy(-Math.sqrt(2 * 1100 * s.jumpH) * (wet ? wet.jmp : sand ? .7 : 1)); s.jumpAt = -1e9; s.sfx('jump'); }   // (a weaker jump to climb out of sand)
}
