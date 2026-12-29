// A published Leaky Pipes puzzle as a feed minigame (published.js calls this for records with mode 'pipes').
// Scored on time, lower is better; a run the water ends has no score. def.canvas: a recorded run films the canvas
// (recorder.js).
import { BG, imgCredits, playPipes, tidyPipes } from './engine.js';
import { goodTime, lastTime } from './logic.js';

export function pipesDef(recIn) {
  const rec = tidyPipes({ ...recIn }), base = goodTime(rec), most = lastTime(rec), credits = imgCredits(rec);
  const board = [['Mochi', 1], ['NovaFox', 1.2], ['Zed', 1.45], ['LunaByte', 1.7], ['Ghosty', 2.1]].map(([nm, k], i) => ({ n: nm, s: +Math.min(base * k, most - 5 + i).toFixed(2) }));
  const fmt = v => v.toFixed(2) + 's';
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Time', lower: true, fmt, board }], lower: true, fmt, board,
    desc: 'The pipe is in pieces. Drag them into place to join the entrance to the exit. The water starts after ' + rec.wait + ' seconds: don\u2019t let it reach an open end.' + (credits.length ? ' Pictures: ' + credits.join('; ') + '.' : ''),
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } ctx.stage.textContent = ''; if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore('0.0s'); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (it covers the board's edge)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playPipes(ctx.stage, rec, {
          top,
          onStart: () => ctx.setInfo('Join the entrance to the exit'),
          onFail: t => ctx.setInfo(t),
          onTick: ms => ctx.setScore((ms / 1000).toFixed(1) + 's'),
          onWater: () => ctx.setInfo('The water is running!'),
          onWin: ms => { const secs = +(ms / 1000).toFixed(2); stop(); ctx.finish({ score: secs, title: 'Not a drop spilled!', detail: 'You fixed the pipe in ' + secs.toFixed(2) + 's.' }); },
          onLose: () => { stop(); ctx.finish({ score: null, title: 'It sprang a leak', detail: 'The water got to an open end before the pipe was finished.' }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
