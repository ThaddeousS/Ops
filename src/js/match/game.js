// A published Match puzzle as a feed minigame (published.js calls this for records with mode 'match').
// Scored on time, lower is better. def.canvas: a recorded run films the canvas (recorder.js).
import { goalText, imgCredits, playMatch, tidyMatch } from './engine.js';

export function matchDef(recIn) {
  const rec = tidyMatch({ ...recIn }), n = rec.cols * rec.rows, aim = goalText(rec);
  const base = 1.5 + n * (rec.faces - 1) * .22;                                  // sample times: about the taps needed
  const board = [['NovaFox', 1], ['Mochi', 1.15], ['LunaByte', 1.3], ['Zed', 1.5], ['Ghosty', 1.75]].map(([nm, k]) => ({ n: nm, s: +(base * k).toFixed(2) }));
  const fmt = v => v.toFixed(2) + 's';
  return {
    name: rec.name, pubId: rec.id, canvas: true, icon: 'match', c1: '#14183a', c2: '#2d4fa8',
    metrics: [{ label: 'Time', lower: true, fmt, board }], lower: true, fmt, board,
    desc: 'Tap the squares of a ' + rec.cols + ' \u00d7 ' + rec.rows + ' board to make ' + aim + '. Each square has ' + rec.faces + ' faces.'
      + (imgCredits(rec).length ? ' Pictures: ' + imgCredits(rec).join('; ') + '.' : ''),   // searched pictures' credits (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } ctx.stage.textContent = ''; if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore('0.0s'); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (it covers the board's edge)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playMatch(ctx.stage, rec, {
          top,
          onStart: () => ctx.setInfo('Make ' + aim),
          onTick: ms => ctx.setScore((ms / 1000).toFixed(1) + 's'),
          onWin: ms => { const secs = +(ms / 1000).toFixed(2); stop(); ctx.finish({ score: secs, title: 'All matched!', detail: rec.cols + ' \u00d7 ' + rec.rows + ' board in ' + secs.toFixed(2) + 's.' }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
