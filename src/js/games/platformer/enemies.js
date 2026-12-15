// a platformer enemy's move for one frame: a jumper hops on a timer; a walker turns at a wall, at the edge of what it
// stands on, or after 160 px. Slower in sand, slippery on ice. Static ones never get here (tickEnemies in scene.js).
export function platformerEnemy(o, now, { k, grounded, sand, ice, hits, solidAt, vel }) {
  const Mt = Phaser.Physics.Matter.Matter, MV = 1 / 60, b = o.body, sp = o.spr, x = b.position.x, y = b.position.y;
  if (o.type === 'jump') {                                                   // hops on a timer
    if (o.nextJump == null) o.nextJump = now + 1200;
    if ((grounded || sand) && now >= o.nextJump) { Mt.Body.setVelocity(b, { x: ice ? vel(b).x : 0, y: -520 * MV * (sand ? .7 : 1) }); o.nextJump = now + 1500; }
  } else if (o.type === 'walk') {                                            // turns at a wall, at the edge of what it stands on, or after 160px
    let d = o.dir || 1;
    if (now > (o.turnAt || 0)) {
      if (hits(x + d * 18 * k, y, 4, 24 * k, b) || (grounded && !solidAt(x + d * 22 * k, y + 22 * k, b)) || (d > 0 ? x - o.x >= 160 : o.x - x >= 160)) { d = -d; o.turnAt = now + 300; }
    }
    const tgt = d * 70 * MV * (sand ? .6 : 1), vx = ice ? vel(b).x + (tgt - vel(b).x) * .035 : tgt;   // slow to get going on ice, slower in sand
    o.dir = d; Mt.Body.setVelocity(b, { x: vx, y: vel(b).y }); sp.setFlipX(d < 0);
  }
}
