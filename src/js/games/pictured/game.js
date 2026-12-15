// A published Pictured puzzle as a feed minigame (published.js calls this for records with mode 'pictured').
// Scored on time, lower is better. def.canvas: a recorded run films the canvas (recorder.js).
import { picOf, piecesOf, playPictured } from './engine.js';

export function picturedDef(rec) {
  const n = piecesOf(rec.pieces), base = 5 + n * 2.4;
  const board = [['NovaFox', 1], ['Mochi', 1.15], ['LunaByte', 1.3], ['Zed', 1.5], ['Ghosty', 1.75]].map(([nm, k]) => ({ n: nm, s: +(base * k).toFixed(2) }));
  const fmt = v => v.toFixed(2) + 's';
  return {
    name: rec.name, pubId: rec.id, canvas: true, icon: 'picture', c1: '#1d1640', c2: '#7b3fa0',
    metrics: [{ label: 'Time', lower: true, fmt, board }], lower: true, fmt, board,
    desc: 'Watch ' + (picOf(rec.pic).web ? 'the picture' : 'the ' + picOf(rec.pic).name.toLowerCase() + ' picture') + ' break into ' + n + ' pieces, then drag them back into place.'
      + (picOf(rec.pic).web && typeof rec.picBy === 'string' && rec.picBy ? ' Picture: ' + rec.picBy + '.' : ''),   // a web picture's credit (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } ctx.stage.textContent = ''; if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore('0.0s'); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (pieces land there)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playPictured(ctx.stage, rec, {
          top,                                                                      // keep scattered pieces out from under the score bar
          onStart: () => ctx.setInfo('Drag the pieces back into the frame'),
          onTick: ms => ctx.setScore((ms / 1000).toFixed(1) + 's'),
          onWin: ms => { const secs = +(ms / 1000).toFixed(2); stop(); ctx.finish({ score: secs, title: 'Picture complete!', detail: n + ' pieces in ' + secs.toFixed(2) + 's.' }); },
          onFail: msg => { stop(); ctx.setInfo(msg); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
