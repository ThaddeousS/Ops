import { rnd } from '../util.js';
import { canvasSetup } from './canvas.js';

export const Flap = {
  name: 'Flappy Hop', canvas: true, icon: 'bird', c1: '#0e5a8a', c2: '#79d2de', desc: 'Tap to flap through the gaps. Don\u2019t touch anything.',
  make(ctx) {
    let raf = 0, alive = false, g, W, H, bird, pipes, t, last, score;
    const stop = () => { alive = false; cancelAnimationFrame(raf); };
    const flap = () => { if (alive) bird.vy = -430; };
    function die() { stop(); draw(); ctx.finish({ score, title: score + (score === 1 ? ' pipe' : ' pipes'), detail: 'Tap to try again.' }); }
    function loop(now) {
      if (!alive) return;
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      bird.vy += 1400 * dt; bird.y += bird.vy * dt; t -= dt;
      if (t <= 0) {
        const gap = Math.max(150, H * .27), top = rnd(60, H - gap - 90);
        pipes.push({ x: W + 10, w: 58, top, gap, passed: false }); t = 1.7;
      }
      for (const p of pipes) {
        p.x -= 165 * dt;
        if (!p.passed && p.x + p.w < bird.x - bird.r) { p.passed = true; score++; ctx.setScore(score); ctx.live(score); }
        if (bird.x + bird.r > p.x && bird.x - bird.r < p.x + p.w && (bird.y - bird.r < p.top || bird.y + bird.r > p.top + p.gap)) return die();
      }
      pipes = pipes.filter(p => p.x + p.w > -10);
      if (bird.y + bird.r > H - 22 || bird.y - bird.r < 0) return die();
      draw(); raf = requestAnimationFrame(loop);
    }
    function draw() {
      g.clearRect(0, 0, W, H);
      for (const p of pipes) {
        g.fillStyle = '#2ecc71'; g.strokeStyle = '#1b7f46'; g.lineWidth = 3;
        g.fillRect(p.x, -4, p.w, p.top + 4); g.strokeRect(p.x, -4, p.w, p.top + 4);
        g.fillRect(p.x, p.top + p.gap, p.w, H); g.strokeRect(p.x, p.top + p.gap, p.w, H);
      }
      g.fillStyle = '#e8c36a'; g.fillRect(0, H - 22, W, 22);
      g.save(); g.translate(bird.x, bird.y); g.rotate(Math.max(-.5, Math.min(.9, bird.vy / 600)));
      g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(0, 0, bird.r, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(5, -4, 5, 0, 7); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(7, -4, 2.2, 0, 7); g.fill();
      g.fillStyle = '#ff8a3d'; g.beginPath(); g.moveTo(bird.r - 2, 0); g.lineTo(bird.r + 9, 3); g.lineTo(bird.r - 2, 6); g.fill();
      g.restore();
    }
    function begin() {
      const s = canvasSetup(ctx.stage); g = s.g; W = s.W; H = s.H;
      bird = { x: W * .28, y: H * .45, vy: -300, r: 14 }; pipes = []; t = 1; score = 0;
      ctx.setScore(0); ctx.live(0); ctx.setInfo(''); alive = true; last = performance.now();
      s.cv.addEventListener('pointerdown', flap); ctx.onSpace = flap;
      raf = requestAnimationFrame(loop);
    }
    return { begin, halt: stop };
  }
};

