import { rnd } from '../util.js';

export const TapRush = {
  name: 'Tap Rush', icon: 'target', c1: '#5b2a86', c2: '#e0457b', desc: 'Pop as many dots as you can in 20 seconds.',
  make(ctx) {
    let alive = false, spawnT = 0, clockT = 0, score = 0;
    const stop = () => { alive = false; clearTimeout(spawnT); clearInterval(clockT); };
    function begin() {
      const st = ctx.stage; st.innerHTML = '';
      const W = st.clientWidth, H = st.clientHeight, t0 = performance.now();
      score = 0; alive = true; ctx.setScore(0); ctx.live(0); ctx.setInfo('20.0s');
      clockT = setInterval(() => {
        const left = 20 - (performance.now() - t0) / 1000;
        if (left <= 0) { stop(); ctx.finish({ score, title: score + ' taps', detail: 'in 20 seconds' }); return; }
        ctx.setInfo(left.toFixed(1) + 's');
      }, 100);
      const spawn = () => {
        if (!alive) return;
        const el = document.createElement('button'), s = Math.round(rnd(54, 78)), el_t = (performance.now() - t0) / 1000;
        el.className = 'dot';
        let x, y, tries = 0;   // keep dots out from under the like/comment buttons
        do { x = rnd(6, W - s - 6); y = rnd(6, H - s - 6); } while (x + s > W - 72 && y + s > H - 210 && ++tries < 20);
        el.style.cssText = `width:${s}px;height:${s}px;left:${x}px;top:${y}px;background:hsl(${rnd(0, 360) | 0} 90% 60%)`;
        let hit = false;
        el.addEventListener('pointerdown', e => {
          e.preventDefault(); if (hit || !alive) return; hit = true;
          score++; ctx.setScore(score); ctx.live(score); el.classList.add('pop'); setTimeout(() => el.remove(), 160);
        });
        st.appendChild(el);
        setTimeout(() => { if (!hit) el.remove(); }, Math.max(650, 1250 - el_t * 25));
        spawnT = setTimeout(spawn, Math.max(260, 720 - el_t * 20));
      };
      spawn();
    }
    return { begin, halt: stop };
  }
};

