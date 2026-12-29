// A published Dig Down game as a feed minigame (published.js calls this for records with mode 'digdown').
// Scored on time, lower is better; a run that doesn't find everything has no score. def.canvas: a recorded run films the
// canvas (recorder.js).
import { countOf, goodTime } from './logic.js';
import { BG, imgCredits, loseText, playDig, tidyDig, treasures } from './engine.js';

export function digDownDef(recIn) {
  const rec = tidyDig({ ...recIn }), n = countOf(rec, 'good'), base = goodTime(rec), credits = imgCredits(rec);
  const board = [['LunaByte', 1], ['Mochi', 1.15], ['NovaFox', 1.35], ['Zed', 1.6], ['Ghosty', 1.95]].map(([nm, k]) => ({ n: nm, s: +(base * k).toFixed(2) }));
  const fmt = v => v.toFixed(2) + 's';
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Time', lower: true, fmt, board }], lower: true, fmt, board,
    desc: 'Look where the ' + treasures(n) + (countOf(rec, 'bad') ? ' and the bombs' : '') + ' are before the dirt covers them. Then dig left, right or down and find ' + (n === 1 ? 'it' : 'them all') + ' before you reach the bottom. You can\u2019t go back up' + (countOf(rec, 'bad') ? ', and digging up a bomb ends the run' : '') + '.'
      + (credits.length ? ' Pictures: ' + credits.join('; ') + '.' : ''),         // searched pictures' credits (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } ctx.stage.textContent = ''; if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore('0.0s'); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (it covers the board's edge)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playDig(ctx.stage, rec, {
          top,
          onFail: t => ctx.setInfo(t),
          onTick: ms => ctx.setScore((ms / 1000).toFixed(1) + 's'),
          onWin: ms => { const secs = +(ms / 1000).toFixed(2); stop(); ctx.finish({ score: secs, title: 'You dug them all up!', detail: treasures(n) + ' in ' + secs.toFixed(2) + 's.' }); },
          onLose: (why, left) => { stop(); ctx.finish({ score: null, title: why === 'bottom' ? 'End of the line' : 'Boom!', detail: loseText(why, left) }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
