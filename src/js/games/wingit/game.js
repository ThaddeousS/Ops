// A published Wing It game as a feed minigame (published.js calls this for records with mode 'wingit').
// Scored in points, higher is better. def.canvas: a recorded run films the canvas (recorder.js).
import { PTS, SPEED_UP, birdOf, distOf, goodScore, speedOf } from './logic.js';
import { BG, imgCredits, overText, playWing, tidyWing } from './engine.js';

export function wingDef(recIn) {
  const rec = tidyWing({ ...recIn }), base = goodScore(rec), credits = imgCredits(rec);
  const board = [['NovaFox', 1], ['Mochi', .74], ['LunaByte', .55], ['Zed', .36], ['Ghosty', .2]].map(([n, k]) => ({ n, s: Math.max(1, Math.round(base * k / PTS)) * PTS }));
  const fmt = v => v + ' pts';
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Points', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: 'Tap to flap and fly the ' + birdOf(rec.bird).name.toLowerCase() + ' through the openings, ' + PTS + ' points each. ' + speedOf(rec.speed).name + ' start, obstacles ' + { close: 'close together', medium: 'a medium distance apart', far: 'far apart' }[distOf(rec.dist).id] + '. Every one you clear makes it ' + SPEED_UP * 100 + '% faster.'
      + (credits.length ? ' Pictures: ' + credits.join('; ') + '.' : ''),         // searched pictures' credits (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } ctx.onSpace = null; if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playWing(ctx.stage, rec, {
          top,
          onScore: n => { ctx.setScore(n); ctx.live(n); },
          onOver: (n, cleared) => { stop(); ctx.finish({ score: n, title: fmt(n), detail: overText(cleared) }); }
        });
        ctx.onSpace = () => run && run.flap();
      };
      return { begin, halt: stop };
    }
  };
}
