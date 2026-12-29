// Drop Catch's sticky pile. A caught block is glued by its underside to what it lands on (the box's floor, or blocks
// already caught): it stays on the spot where it landed, but the glue stretches, so a tall or lopsided pile leans like a
// tower. Lean too far and the glue under a block snaps: from then on that block is loose (plain physics, its material's
// own grip), so the tower topples there.
// Tuned in a simulation at 240 physics steps a second (at 120 the springs are too stiff for the smallest blocks): a still
// tower stands about 9 or more high; swung hard from side to side, 5 lean about 15 degrees and hold, 6 or more topple.
// A joint is two springs, at the ends of the strip where the two faces touch. They only have to pull: the physics engine
// keeps the blocks from sinking into each other. No imports, so it can be tried out in Node (M is Matter.js).
export const GLUE = {
  reach: .14,                                                                      // how far a spring stretches before it snaps, in block sides (one side lifted by this is a lean of about 8 degrees between two blocks)
  pull: 15,                                                                        // a spring's pull at that point, in block weights
  damp: 7,                                                                         // how fast the swaying dies down (1/s)
  level: .3,                                                                       // radians: a block tilted more than this against what it touches doesn't stick
  grip: 1, hold: 8                                                                 // friction and static friction between glued blocks
};
const turn = (v, a) => ({ x: v.x * Math.cos(a) - v.y * Math.sin(a), y: v.x * Math.sin(a) + v.y * Math.cos(a) });
const QUARTER = Math.PI / 2;

// sz: a block's side; g: gravity in px/s/s; mat: { friction, frictionStatic }, a loose block's grip.
// isFloor(body, part): is that part of the body somewhere a block sticks to (the box's floor, not its walls)?
export function makeGlue(M, { sz, g, mat, isFloor }) {
  const { Body } = M, joints = [], reach = sz * GLUE.reach;
  const free = b => { b.loose = true; b.friction = mat.friction; b.frictionStatic = mat.frictionStatic; };
  // block b touches body o with its part: stick b's lower face to it, if it's lying (nearly) flat on top of it
  const stick = (b, o, part) => {
    if (b.loose || o.loose || joints.some(j => (j.b === b && j.o === o) || (j.b === o && j.o === b))) return false;
    if (o.isBlock ? o.position.y <= b.position.y : !isFloor(o, part)) return false;
    const rel = b.angle - o.angle, q = Math.round(rel / QUARTER) * QUARTER; if (Math.abs(rel - q) > GLUE.level) return false;
    const d = turn({ x: b.position.x - part.position.x, y: b.position.y - part.position.y }, -o.angle);   // in o's own frame
    const box = o.isBlock ? null : part.bounds, half = o.isBlock ? sz / 2 : (box.max.x - box.min.x) / 2, up = o.isBlock ? sz / 2 : (box.max.y - box.min.y) / 2;
    // o's top face is the one toward b: a block that landed on its side has another side up
    const f = o.isBlock ? Math.round(o.angle / QUARTER) * QUARTER : 0, e = turn(d, f);
    if (e.y > -up - sz * .3) return false;                                        // beside it, not on top
    const x0 = Math.max(-half, e.x - sz / 2), x1 = Math.min(half, e.x + sz / 2); if (x1 - x0 < sz * .08) return false;   // hardly touching
    const off = o === part || o.isBlock ? { x: 0, y: 0 } : { x: part.position.x - o.position.x, y: part.position.y - o.position.y };
    const pins = [x0, x1].map(x => {
      const on = turn({ x, y: -up }, -f);
      return { o: { x: on.x + off.x, y: on.y + off.y }, b: turn({ x: x - e.x, y: sz / 2 }, -(Math.round(b.angle / QUARTER) * QUARTER)) };
    });
    joints.push({ b, o, pins }); b.friction = GLUE.grip; b.frictionStatic = GLUE.hold;
    return true;
  };
  // before every physics step: pull stretched joints back, and snap the ones stretched too far
  const step = () => {
    for (let i = joints.length - 1; i >= 0; i--) {
      const { b, o, pins } = joints[i], k = GLUE.pull * g / reach; let snap = false;
      const vb = Body.getVelocity(b), vo = Body.getVelocity(o), wb = Body.getAngularVelocity(b), wo = Body.getAngularVelocity(o);   // per 1/60 s
      const pulls = pins.map(p => {
        const rb = turn(p.b, b.angle), ro = turn(p.o, o.angle);
        const dx = o.position.x + ro.x - b.position.x - rb.x, dy = o.position.y + ro.y - b.position.y - rb.y;
        if (Math.hypot(dx, dy) > reach) snap = true;
        const vx = (vo.x - wo * ro.y - vb.x + wb * rb.y) * 60, vy = (vo.y + wo * ro.x - vb.y - wb * rb.x) * 60, m = b.mass * 1e-6;   // px/s/s to Matter's px/ms/ms
        return { rb, ro, f: { x: (dx * k + vx * GLUE.damp) * m, y: (dy * k + vy * GLUE.damp) * m } };
      });
      if (snap) { joints.splice(i, 1); if (!joints.some(j => j.b === b)) free(b); continue; }   // still held by another block: not loose yet
      pulls.forEach(({ rb, ro, f }) => {
        Body.applyForce(b, { x: b.position.x + rb.x, y: b.position.y + rb.y }, f);
        if (o.isBlock) Body.applyForce(o, { x: o.position.x + ro.x, y: o.position.y + ro.y }, { x: -f.x, y: -f.y });   // the box is moved by the player only
      });
    }
  };
  const drop = b => { for (let i = joints.length - 1; i >= 0; i--) if (joints[i].b === b || joints[i].o === b) joints.splice(i, 1); };
  // block b becomes part of the box (the pile below the view, engine.js): nothing holds it any more, but others stick to it
  const fix = b => { for (let i = joints.length - 1; i >= 0; i--) if (joints[i].b === b) joints.splice(i, 1); b.loose = false; b.friction = GLUE.grip; b.frictionStatic = GLUE.hold; };
  return { stick, step, drop, fix, joints };
}
