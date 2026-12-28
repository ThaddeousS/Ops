// A published Pairs game as a feed minigame (published.js calls this for records with mode 'pairs').
// Scored on time, lower is better. def.canvas: a recorded run films the canvas (recorder.js).
import { BG, imgCredits, pairsText, playPairs, tidyPairs } from './engine.js';
import { goodTime } from './logic.js';

export const triesText = n => n + (n === 1 ? ' try' : ' tries');
export function pairsDef(recIn) {
  const rec = tidyPairs({ ...recIn }), base = goodTime(rec);
  const board = [['LunaByte', 1], ['NovaFox', 1.15], ['Mochi', 1.35], ['Zed', 1.6], ['Ghosty', 1.9]].map(([n, k]) => ({ n, s: +(base * k).toFixed(2) }));
  const fmt = v => v.toFixed(2) + 's';
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[1], c2: BG[0],
    metrics: [{ label: 'Time', lower: true, fmt, board }], lower: true, fmt, board,
    desc: 'Turn the cards over two at a time and remember where they are. Two the same leave the board: find all ' + pairsText(rec) + ' as fast as you can. The board is shuffled every time.'
      + (imgCredits(rec).length ? ' Pictures: ' + imgCredits(rec).join('; ') + '.' : ''),   // searched pictures' credits (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } ctx.stage.textContent = ''; if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore('0.0s'); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (it covers the board's edge)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playPairs(ctx.stage, rec, {
          top,
          onTick: ms => ctx.setScore((ms / 1000).toFixed(1) + 's'),
          onPairs: (n, total) => ctx.setInfo(n + ' of ' + total + (total === 1 ? ' pair' : ' pairs')),
          onWin: (ms, tries) => { const secs = +(ms / 1000).toFixed(2); stop(); ctx.finish({ score: secs, title: 'All paired up!', detail: pairsText(rec) + ' in ' + secs.toFixed(2) + 's, ' + triesText(tries) + '.' }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
