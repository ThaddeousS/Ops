import { canvasSetup } from './canvas.js';

export const Stack = {
  name: 'Stack', canvas: true, icon: 'blocks', c1: '#1a1f4d', c2: '#7b3fa0', desc: 'Tap to drop the sliding block. Overhang gets sliced off.',
  make(ctx) {
    let raf = 0, alive = false, g, W, H, blocks, cur, chips, cam, last, speed, level;
    const BH = 30, stop = () => { alive = false; cancelAnimationFrame(raf); };
    const col = i => `hsl(${(200 + i * 14) % 360} 75% 60%)`;
    function spawn() {
      const b = blocks[blocks.length - 1];
      speed = Math.min(150 + level * 12, 430);
      cur = level % 2 ? { x: W - b.w, w: b.w, dir: -1 } : { x: 0, w: b.w, dir: 1 };
    }
    function drop() {
      if (!alive) return;
      const b = blocks[blocks.length - 1], l = Math.max(cur.x, b.x), r = Math.min(cur.x + cur.w, b.x + b.w);
      let nx = l, nw = r - l;
      if (nw <= 0) { stop(); draw(); ctx.finish({ score: level, title: level + ' floors', detail: level > 12 ? 'Skyscraper!' : 'How high can you go?' }); return; }
      if (Math.abs(cur.x - b.x) < 6) { nx = b.x; nw = b.w; }
      else {
        const lw = cur.w - nw, cx = cur.x < b.x ? cur.x : r;
        chips.push({ x: cx, w: lw, y: H - (blocks.length + 1) * BH, vy: 0, i: blocks.length });
      }
      blocks.push({ x: nx, w: nw }); level++; ctx.setScore(level); ctx.live(level); spawn();
    }
    function loop(now) {
      if (!alive) return;
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      cur.x += cur.dir * speed * dt;
      if (cur.x + cur.w > W) { cur.x = W - cur.w; cur.dir = -1; }
      if (cur.x < 0) { cur.x = 0; cur.dir = 1; }
      const camT = Math.max(0, (blocks.length - 5) * BH);
      cam += (camT - cam) * Math.min(1, dt * 6);
      chips.forEach(c => { c.vy += 1400 * dt; c.y += c.vy * dt; });
      chips = chips.filter(c => c.y < H + cam + 100);
      draw(); raf = requestAnimationFrame(loop);
    }
    function draw() {
      g.clearRect(0, 0, W, H);
      blocks.forEach((b, i) => { g.fillStyle = col(i); g.fillRect(b.x, H - (i + 1) * BH + cam, b.w, BH - 2); });
      chips.forEach(c => { g.fillStyle = col(c.i); g.fillRect(c.x, c.y + cam, c.w, BH - 2); });
      g.fillStyle = '#fff'; g.globalAlpha = .92;
      g.fillRect(cur.x, H - (blocks.length + 1) * BH + cam, cur.w, BH - 2); g.globalAlpha = 1;
    }
    function begin() {
      const s = canvasSetup(ctx.stage); g = s.g; W = s.W; H = s.H;
      const bw = Math.min(W * .5, 220);
      blocks = [{ x: (W - bw) / 2, w: bw }]; chips = []; level = 0; cam = 0;
      spawn(); ctx.setScore(0); ctx.live(0); ctx.setInfo(''); alive = true; last = performance.now();
      s.cv.addEventListener('pointerdown', drop); ctx.onSpace = drop;
      raf = requestAnimationFrame(loop);
    }
    return { begin, halt: stop };
  }
};

