// a maze enemy's move for one frame: a patrol goes along one axis until a wall, then turns round; spikes sit still.
export function mazePatrol(o, now, hits, sandAt) {
  const Mt = Phaser.Physics.Matter.Matter, MV = 1 / 60, k = o.w / 40, b = o.body, sp = o.spr, x = b.position.x, y = b.position.y;
  if (o.type === 'walk') {
    const X = o.axis !== 'y'; let d = o.dir || 1;
    if (now > (o.turnAt || 0) && (X ? hits(x + d * 19 * k, y, 4, 24 * k, b) : hits(x, y + d * 19 * k, 24 * k, 4, b))) { d = -d; o.turnAt = now + 250; }
    const sp2 = d * 80 * MV * (sandAt(b) ? .6 : 1);
    o.dir = d; Mt.Body.setVelocity(b, X ? { x: sp2, y: 0 } : { x: 0, y: sp2 }); if (X) sp.setFlipX(d < 0);
  }
}
