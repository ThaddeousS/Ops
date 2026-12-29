// A published Drop Catch game as a feed minigame (published.js calls this for records with mode 'dropcatch').
// Scored in blocks left on the pile, higher is better. def.canvas: a recorded run films the canvas (recorder.js).
import { RAMP_TEXT } from '../ramp.js';
import { BG, blockOf, catcherOf, imgCredits, matOf, playDropCatch, speedOf, tidyDropCatch } from './engine.js';

export function dropCatchDef(recIn) {
  const rec = tidyDropCatch({ ...recIn }), sp = speedOf(rec.speed), bk = blockOf(rec.size), ck = catcherOf(rec.catcher), m = matOf(rec.mat);
  const base = Math.max(4, Math.round(18 * Math.sqrt(210 / sp.fall) * (ck.f / .42) * Math.pow(.14 / bk.f, .4)));   // sample scores: harder settings score less
  const board = [['NovaFox', 1], ['Mochi', .82], ['LunaByte', .68], ['Zed', .55], ['Ghosty', .42]].map(([n, k]) => ({ n, s: Math.max(1, Math.round(base * k)) }));
  const fmt = v => v + (v === 1 ? ' block' : ' blocks');
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Blocks', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: 'Catch the falling ' + m.name.toLowerCase() + ' blocks in your box and pile them up. They stick where they land, but the pile leans as you move, and leaning too far topples it. Reach the top of the screen and the view moves up, so you can keep building. Drag the box left and right carefully: once a block falls out of the bottom, it\u2019s over, and the blocks still on the pile are your score. ' + sp.name + ' starting speed, ' + RAMP_TEXT.replace('It gets', 'getting').replace(/\.$/, '') + ', ' + bk.name.toLowerCase() + ' blocks, a ' + ck.name.toLowerCase() + ' catcher.'
      + (imgCredits(rec).length ? ' Pictures: ' + imgCredits(rec).join('; ') + '.' : ''),   // searched pictures' credits (author, license)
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
