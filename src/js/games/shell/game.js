// A published Shell Game as a feed minigame (published.js calls this for records with mode 'shell').
// Scored in points, higher is better. def.canvas: a recorded run films the canvas (recorder.js).
import { pointsFor } from './logic.js';
import { BG, aimText, overText, playShell, tidyShell } from './engine.js';

export function shellDef(recIn) {
  const rec = tidyShell({ ...recIn }), n = rec.rounds;
  const board = [['LunaByte', n, 900], ['Mochi', n, 1700], ['NovaFox', n, 3100], ['Zed', n - 1, 1400], ['Ghosty', n - 1, 3800]].map(([nm, k, ms]) => ({ n: nm, s: pointsFor(rec, k, ms) }));
  const fmt = v => v + ' pts';
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Points', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: 'Follow ' + aimText(rec) + ' while the cups trade places, then tap the cup it\u2019s under. Be quick: faster guesses score more, and wrong ones lose points.',
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (it covers a cup)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playShell(ctx.stage, rec, {
          top,
          onScore: p => { ctx.setScore(p); ctx.live(p); },
          onOver: (p, right) => { stop(); ctx.finish({ score: p, title: fmt(p), detail: overText(rec, right) }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
