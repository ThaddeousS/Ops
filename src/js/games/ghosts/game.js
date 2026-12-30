// A published Ghost Hunt as a feed minigame (published.js calls this for records with mode 'ghosts').
// Scored in points, higher is better. def.canvas: a recorded run films the canvas (recorder.js).
import { goodScore } from './logic.js';
import { BG, overText, playGhosts, tidyGhosts } from './engine.js';

export function ghostsDef(recIn) {
  const rec = tidyGhosts({ ...recIn }), base = goodScore(rec);
  const board = [['Ghosty', 1], ['NovaFox', .9], ['LunaByte', .78], ['Mochi', .62], ['Zed', .45]].map(([n, k]) => ({ n, s: Math.round(base * k / 10) * 10 }));
  const fmt = v => v + ' pts';
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Points', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: 'Watch how the ghosts move before the lights go out. Then point your flashlight and hold it on each one to catch it. The faster you catch them all, the bigger your bonus.',
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (ghosts go there)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        let bonus = -1;
        run = playGhosts(ctx.stage, rec, {
          top,
          onLook: () => ctx.setInfo('Watch closely'),
          onTick: (left, b) => { if (b !== bonus) { bonus = b; ctx.setInfo('Speed bonus +' + b); } },
          onScore: p => { ctx.setScore(p); ctx.live(p); },
          onOver: (p, n, ms, total) => { stop(); ctx.finish({ score: p, title: fmt(p), detail: overText(n, total, ms) }); },
          onFail: t => ctx.setInfo(t)
        });
      };
      return { begin, halt: stop };
    }
  };
}
