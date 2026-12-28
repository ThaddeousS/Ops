// A published Brick Buster as a feed minigame (published.js calls this for records with mode 'bricks').
// Scored in points, higher is better. def.canvas: a recorded run films the canvas (recorder.js).
import { RAMP_TEXT } from '../ramp.js';
import { goodScore } from './logic.js';
import { BG, CLEAR_PTS, bricksText, imgCredits, playBricks, tidyBricks } from './engine.js';

export const overText = (n, broken, walls) => broken + (broken === 1 ? ' brick' : ' bricks') + ' broken' + (walls ? ', wall cleared ' + (walls === 1 ? 'once' : walls + ' times') : '') + '.';
export const ballsLeft = n => 'Ball lost! ' + n + (n === 1 ? ' ball' : ' balls') + ' left';

export function bricksDef(recIn) {
  const rec = tidyBricks({ ...recIn, level: (recIn.level || []).map(o => ({ ...o })) }), base = goodScore(rec), many = rec.balls > 1;
  const board = [['NovaFox', 1], ['Mochi', .8], ['LunaByte', .64], ['Zed', .45], ['Ghosty', .3]].map(([n, k]) => ({ n, s: Math.round(base * k / 5) * 5 }));
  const fmt = v => v + ' pts', credits = imgCredits(rec);
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Points', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: 'Slide the paddle to bounce ' + (many ? rec.balls + ' balls' : 'the ball') + ' up at ' + bricksText(rec) + '. ' + (many ? 'Lose them all' : 'Miss it') + ' and it\u2019s over. Bricks score more when the ball breaks several without touching the paddle. Clear the wall for ' + CLEAR_PTS + ' points and a fresh one. ' + RAMP_TEXT
      + (credits.length ? ' Pictures: ' + credits.join('; ') + '.' : ''),   // searched pictures' credits (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playBricks(ctx.stage, rec, {
          top,
          onStart: () => ctx.setInfo(many ? 'Keep the balls up' : 'Keep the ball up'),
          onScore: n => { ctx.setScore(n); ctx.live(n); },
          onBall: n => ctx.setInfo(ballsLeft(n)), onClear: () => ctx.setInfo('Wall cleared!'), onFail: t => ctx.setInfo(t),
          onOver: (n, broken, walls) => { stop(); ctx.finish({ score: n, title: fmt(n), detail: overText(n, broken, walls) }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
