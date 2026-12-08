import { shuffle } from '../util.js';

export const Numbers = {
  name: 'Count Up', icon: 'count', c1: '#0f4c3a', c2: '#2f8f5b', lower: true, fmt: v => v.toFixed(2) + 's',
  desc: 'Tap 1 to 16 in order, as fast as you can. Wrong taps cost 1 second.',
  make(ctx) {
    let clock = 0, alive = false;
    const stop = () => { alive = false; clearInterval(clock); };
    function begin() {
      ctx.stage.innerHTML = '<div class="grid4"></div>';
      const grid = ctx.stage.firstChild, t0 = performance.now();
      let next = 1, pen = 0; alive = true;
      const elapsed = () => (performance.now() - t0) / 1000 + pen;
      ctx.setScore('1 / 16');
      clock = setInterval(() => ctx.setInfo(elapsed().toFixed(2) + 's'), 50);
      shuffle(Array.from({ length: 16 }, (_, i) => i + 1)).forEach(n => {
        const b = document.createElement('button'); b.className = 'cell'; b.textContent = n;
        b.addEventListener('pointerdown', e => {
          e.preventDefault(); if (!alive) return;
          if (n === next) {
            b.classList.add('done'); next++;
            if (next > 16) {
              const t = Math.round(elapsed() * 100) / 100; stop(); ctx.setInfo(t.toFixed(2) + 's'); ctx.setScore('16 / 16');
              ctx.finish({ score: t, title: t.toFixed(2) + ' s', detail: pen ? pen + 's of penalties included' : 'No mistakes!' });
            } else {
              ctx.setScore(next + ' / 16');
              ctx.live(Math.round(elapsed() / (next - 1) * 16 * 100) / 100);   // projected finish time at your current pace
            }
          } else { pen += 1; b.classList.add('bad'); setTimeout(() => b.classList.remove('bad'), 260); }
        });
        grid.appendChild(b);
      });
    }
    return { begin, halt: stop };
  }
};

