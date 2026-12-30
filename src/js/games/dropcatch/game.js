// A published Drop Catch game as a feed minigame (published.js calls this for records with mode 'dropcatch').
// Scored in blocks left on the pile, higher is better. def.canvas: a recorded run films the canvas (recorder.js).
import { BG, blockOf, catcherOf, playDropCatch, speedOf, tidyDropCatch } from './engine.js';

export function dropCatchDef(recIn) {
  const rec = tidyDropCatch({ ...recIn }), sp = speedOf(rec.speed), bk = blockOf(rec.size), ck = catcherOf(rec.catcher);
  const base = Math.max(4, Math.round(18 * Math.sqrt(210 / sp.fall) * (ck.f / .42) * Math.pow(.14 / bk.f, .4)));   // sample scores: harder settings score less
  const board = [['NovaFox', 1], ['Mochi', .82], ['LunaByte', .68], ['Zed', .55], ['Ghosty', .42]].map(([n, k]) => ({ n, s: Math.max(1, Math.round(base * k)) }));
  const fmt = v => v + (v === 1 ? ' block' : ' blocks');
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Blocks', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: 'Drag the box left and right to catch the falling blocks and pile them up. Move carefully: lean too far and the pile topples. Once a block falls off the bottom, it\u2019s over.',
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (the catcher goes there)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playDropCatch(ctx.stage, rec, {
          top,
          onStart: () => ctx.setInfo('Catch the blocks'),
          onScore: n => { ctx.setScore(n); ctx.live(n); },
          onOver: n => { stop(); ctx.finish({ score: n, title: fmt(n), detail: n >= 15 ? 'Tower master!' : 'How high can you pile them?' }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
