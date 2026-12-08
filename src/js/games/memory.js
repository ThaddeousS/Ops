export const Memory = {
  name: 'Echo', icon: 'echo', c1: '#2b1a4d', c2: '#1d4f6b', desc: 'Watch the pattern, then repeat it. It grows every round.',
  make(ctx) {
    let T = 0, alive = false, seq = [], input = 0, accepting = false, pads = [];
    const colors = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f'];
    const stop = () => { alive = false; accepting = false; clearTimeout(T); };
    const flash = (k, ms) => { pads[k].classList.add('lit'); setTimeout(() => pads[k].classList.remove('lit'), ms); };
    function nextRound() {
      if (!alive) return;
      seq.push(Math.random() * 4 | 0); input = 0; accepting = false;
      ctx.setScore(seq.length - 1); ctx.live(seq.length - 1); ctx.setInfo('Watch\u2026');
      let i = 0;
      const step = () => {
        if (!alive) return;
        if (i >= seq.length) { accepting = true; ctx.setInfo('Your turn'); return; }
        flash(seq[i++], 280);
        T = setTimeout(step, Math.max(330, 640 - seq.length * 18));
      };
      T = setTimeout(step, 700);
    }
    function begin() {
      ctx.stage.innerHTML = '<div class="pads"></div>';
      const wrap = ctx.stage.firstChild; pads = []; seq = []; alive = true;
      colors.forEach((c, k) => {
        const b = document.createElement('button'); b.className = 'pad'; b.style.background = c;
        b.addEventListener('pointerdown', e => {
          e.preventDefault(); if (!accepting) return; flash(k, 160);
          if (k === seq[input]) {
            if (++input === seq.length) { accepting = false; ctx.setScore(seq.length); ctx.live(seq.length); ctx.setInfo('Nice!'); T = setTimeout(nextRound, 800); }
          } else {
            const sc = seq.length - 1; stop();
            ctx.finish({ score: sc, title: sc + (sc === 1 ? ' round' : ' rounds'), detail: 'Pattern length reached: ' + seq.length });
          }
        });
        wrap.appendChild(b); pads.push(b);
      });
      nextRound();
    }
    return { begin, halt: stop };
  }
};

