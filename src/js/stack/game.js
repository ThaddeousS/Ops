// A published Stack game as a feed minigame (published.js calls this for records with mode 'stack').
// Scored in floors, higher is better, like the built-in Stack. def.canvas: a recorded run films the canvas.
import { RAMP_TEXT } from '../ramp.js';
import { BG, imgCredits, paletteOf, playStack, speedOf, tidyStack, widthOf } from './engine.js';

export function stackDef(recIn) {
  const rec = tidyStack({ ...recIn }), sp = speedOf(rec.speed), wd = widthOf(rec.width);
  const base = Math.round(34 * (150 / sp.v0) * (wd.f / .5));                     // sample scores: the built-in board, scaled by speed and width
  const board = [['Quark', 1], ['LunaByte', .82], ['Zed', .68], ['PixelPete', .56], ['Ghosty', .44]].map(([n, k]) => ({ n, s: Math.max(1, Math.round(base * k)) }));
  const fmt = v => v + (v === 1 ? ' floor' : ' floors');
  return {
    name: rec.name, pubId: rec.id, canvas: true, icon: 'blocks', c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Floors', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: 'Tap to drop the sliding block. Overhang gets sliced off. ' + sp.name + ' starting speed, ' + RAMP_TEXT.replace('It gets', 'getting').replace(/\.$/, '') + ', ' + wd.name.toLowerCase() + ' blocks, ' + paletteOf(rec.colors).name.toLowerCase() + ' colours.'
      + (imgCredits(rec).length ? ' Pictures: ' + imgCredits(rec).join('; ') + '.' : ''),   // searched pictures' credits (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } ctx.onSpace = null; if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run
        run = playStack(ctx.stage, rec, {
          onScore: n => { ctx.setScore(n); ctx.live(n); },
          onOver: n => { stop(); ctx.finish({ score: n, title: fmt(n), detail: n > 12 ? 'Skyscraper!' : 'How high can you go?' }); }
        });
        ctx.onSpace = () => run && run.drop();
      };
      return { begin, halt: stop };
    }
  };
}
