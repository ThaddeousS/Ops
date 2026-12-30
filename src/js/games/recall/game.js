// A published Brick Recall game as a feed minigame (published.js calls this for records with mode 'recall').
// Scored in points, higher is better. def.canvas: a recorded run films the canvas (recorder.js).
import { BG, bricksText, overText, playRecall, tidyRecall } from './engine.js';
import { goodScore } from './logic.js';

export function recallDef(recIn) {
  const rec = tidyRecall({ ...recIn }), base = goodScore(rec);
  const board = [['LunaByte', 1], ['Mochi', .88], ['NovaFox', .77], ['Zed', .61], ['Ghosty', .44]].map(([n, k]) => ({ n, s: Math.round(base * k) }));
  const fmt = v => v + ' pts';
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Points', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: 'Remember where the bricks are before they scatter. Then drag each one back into place. The faster you finish, the more each right brick scores, but bricks in the wrong place lose points.',
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } ctx.stage.textContent = ''; if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore('0.0s'); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (it covers the board's edge)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        let left = -1, on = 0;
        const info = () => ctx.setInfo(on + ' of ' + bricksText(rec) + ' \u00b7 speed bonus +' + left);
        run = playRecall(ctx.stage, rec, {
          top,
          onLook: () => ctx.setInfo('Look closely'),
          onTick: (ms, bonus) => { ctx.setScore((ms / 1000).toFixed(1) + 's'); if (bonus !== left) { left = bonus; info(); } },
          onPlaced: k => { on = k; if (left >= 0) info(); },
          onCount: () => { ctx.setScore(0); ctx.setInfo('Here\u2019s how you did'); },
          onScore: p => { ctx.setScore(p); ctx.live(p); },
          onOver: (p, right, ms) => { stop(); ctx.finish({ score: p, title: fmt(p), detail: overText(rec, right, ms) }); },
          onFail: t => ctx.setInfo(t)
        });
      };
      return { begin, halt: stop };
    }
  };
}
