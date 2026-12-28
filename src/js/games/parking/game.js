// A published Parked In puzzle as a feed minigame (published.js calls this for records with mode 'parking').
// Scored on time, lower is better. def.canvas: a recorded run films the canvas (recorder.js).
import { BG, playParking } from './engine.js';
import { carCount, tidyParking } from './logic.js';

const movesTxt = n => n + (n === 1 ? ' move' : ' moves');
export function parkingDef(recIn) {
  const rec = tidyParking({ ...recIn }), n = carCount(rec), base = 4 + (rec.par || Math.ceil(n / 2)) * 2.2;   // sample times: about the moves needed
  const board = [['Mochi', 1], ['NovaFox', 1.2], ['Zed', 1.45], ['LunaByte', 1.7], ['Ghosty', 2.1]].map(([nm, k]) => ({ n: nm, s: +(base * k).toFixed(2) }));
  const fmt = v => v.toFixed(2) + 's';
  return {
    name: rec.name, pubId: rec.id, canvas: true, icon: 'parking', c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Time', lower: true, fmt, board }], lower: true, fmt, board,
    desc: 'The red car is parked in. Slide the ' + n + (n === 1 ? ' parked car' : ' parked cars') + ' to clear a way to the exit, and it drives out by itself.' + (rec.par ? ' Can be done in ' + movesTxt(rec.par) + '.' : ''),
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } ctx.stage.textContent = ''; if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore('0.0s'); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (it covers the board's edge)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playParking(ctx.stage, rec, {
          top,
          onStart: () => ctx.setInfo('Clear a way to the exit'),
          onFail: t => ctx.setInfo(t),
          onTick: ms => ctx.setScore((ms / 1000).toFixed(1) + 's'),
          onMove: m => ctx.setInfo(movesTxt(m)),
          onWin: (ms, m) => { const secs = +(ms / 1000).toFixed(2); stop(); ctx.finish({ score: secs, title: 'You\u2019re out!', detail: movesTxt(m) + ' in ' + secs.toFixed(2) + 's.' + (rec.par ? ' It can be done in ' + movesTxt(rec.par) + '.' : '') }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
