import { rnd } from '../util.js';

export const Reaction = {
  name: 'Reflex', icon: 'bolt', c1: '#12304f', c2: '#1d7a8c', lower: true, fmt: v => v + ' ms',
  desc: 'Tap the instant the screen turns green. Three rounds, lowest average wins.',
  make(ctx) {
    let T = 0, alive = false, state = '', t0 = 0, times = [], box;
    const stop = () => { alive = false; clearTimeout(T); };
    function round() {
      state = 'wait'; box.className = 'rx wait';
      box.innerHTML = `Wait for green\u2026<small>Round ${times.length + 1} of 3</small>`;
      T = setTimeout(() => { state = 'go'; t0 = performance.now(); box.className = 'rx go'; box.textContent = 'TAP!'; }, rnd(1500, 3800));
    }
    function begin() {
      ctx.stage.innerHTML = '<div class="rx"></div>'; box = ctx.stage.firstChild;
      times = []; alive = true; ctx.setScore('\u2014'); ctx.setInfo('');
      const press = () => {
        if (!alive) return;
        if (state === 'wait') { stop(); ctx.finish({ score: null, title: 'Too early!', detail: 'Wait for the green screen.' }); }
        else if (state === 'go') {
          const ms = Math.round(performance.now() - t0); times.push(ms); state = 'show';
          box.className = 'rx show'; box.innerHTML = `${ms} ms<small>${times.length} of 3</small>`; ctx.setScore(ms + ' ms');
          ctx.live(Math.round(times.reduce((a, b) => a + b) / times.length));   // running average
          T = setTimeout(() => {
            if (!alive) return;
            if (times.length >= 3) {
              const avg = Math.round(times.reduce((a, b) => a + b) / 3); stop();
              ctx.setScore(avg + ' ms');
              ctx.finish({ score: avg, title: avg + ' ms', detail: 'Average \u00b7 ' + times.join(' / ') + ' ms' });
            } else round();
          }, 900);
        }
      };
      box.addEventListener('pointerdown', press);
      ctx.onSpace = press;
      round();
    }
    return { begin, halt: stop };
  }
};

