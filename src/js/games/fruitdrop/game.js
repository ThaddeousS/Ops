// A published Fruit Drop game as a feed minigame (published.js calls this for records with mode 'fruitdrop').
// Scored in points, higher is better. def.canvas: a recorded run films the canvas (recorder.js).
import { RAMP_TEXT } from '../ramp.js';
import { PTS, TIME_MS, goodScore } from './logic.js';
import { BG, aimText, imgCredits, overText, playFruit, tidyFruit } from './engine.js';

export function fruitDropDef(recIn) {
  const rec = tidyFruit({ ...recIn }), base = goodScore(rec), aim = aimText(rec), credits = imgCredits(rec);
  const board = [['NovaFox', 1], ['Mochi', .88], ['LunaByte', .76], ['Zed', .6], ['Ghosty', .45]].map(([n, k]) => ({ n, s: Math.round(base * k / 10) * 10 }));
  const fmt = v => v + ' pts';
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Points', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: TIME_MS / 1000 + ' seconds under the trees. Run left and right to catch ' + aim + ' in your basket: ' + rec.count + ' will fall, ' + PTS + ' points each. Dropping one, or catching anything else, takes ' + PTS + ' points off. ' + RAMP_TEXT
      + (credits.length ? ' Pictures: ' + credits.join('; ') + '.' : ''),         // searched pictures' credits (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (fruit falls there)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playFruit(ctx.stage, rec, {
          top,
          onCatch: (n, all) => ctx.setInfo(n + ' of ' + all + ' caught'),
          onScore: n => { ctx.setScore(n); ctx.live(n); },
          onOver: (n, got, wrong) => { stop(); ctx.finish({ score: n, title: fmt(n), detail: overText(rec, got, wrong) }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
