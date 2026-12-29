// A published Cup Count game as a feed minigame (published.js calls this for records with mode 'cupcount').
// Scored in points, higher is better. def.canvas: a recorded run films the canvas (recorder.js).
import { BONUS, RIGHT, WRONG, pointsFor, speedOf } from './logic.js';
import { BG, imgCredits, overText, playCups, things, tidyCups } from './engine.js';

export function cupCountDef(recIn) {
  const rec = tidyCups({ ...recIn }), n = rec.cups, credits = imgCredits(rec);
  const board = [['LunaByte', n, 2600], ['Mochi', n, 5200], ['NovaFox', n, 9400], ['Zed', n - 1, 4800], ['Ghosty', n - 1, 11000]].map(([nm, k, ms]) => ({ n: nm, s: pointsFor(rec, k, ms) }));
  const fmt = v => v + ' pts';
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Points', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: n + ' cups start with ' + things(rec, rec.each) + ' in each. ' + rec.jumps + ' times, one jumps from its cup into another, at ' + speedOf(rec.speed).name.toLowerCase() + ' speed. Keep count, then set how many each cup holds. A right cup is ' + RIGHT + ' points plus up to ' + BONUS + ' for speed, one too high or too low takes ' + WRONG + ' off.'
      + (credits.length ? ' Pictures: ' + credits.join('; ') + '.' : ''),         // a searched picture's credit (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (it covers a cup)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playCups(ctx.stage, rec, {
          top,
          onScore: p => { ctx.setScore(p); ctx.live(p); },
          onOver: (p, right) => { stop(); ctx.finish({ score: p, title: fmt(p), detail: overText(rec, right) }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
