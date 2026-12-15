// A published Balloon Pop game as a feed minigame (published.js calls this for records with mode 'balloon').
// Scored in pops, higher is better. def.canvas: a recorded run films the canvas (recorder.js).
import { RAMP_TEXT } from '../ramp.js';
import { BG, STRIKES, aimText, imgCredits, playBalloon, speedOf, tidyBalloon } from './engine.js';

export function balloonDef(recIn) {
  const rec = tidyBalloon({ ...recIn }), sp = speedOf(rec.speed), aim = aimText(rec);
  const base = Math.round(36 * Math.pow(5000 / sp.rise, .6) * (1 - (rec.colors - 4) * .06));   // sample scores: harder settings score less
  const board = [['NovaFox', 1], ['Mochi', .82], ['LunaByte', .68], ['Zed', .55], ['Ghosty', .42]].map(([n, k]) => ({ n, s: Math.max(1, Math.round(base * k)) }));
  const fmt = v => v + (v === 1 ? ' pop' : ' pops');
  return {
    name: rec.name, pubId: rec.id, canvas: true, icon: 'balloon', c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Pops', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: 'Pop only ' + aim + '. Popping a wrong one, or letting a right one float away, is a strike; ' + STRIKES + ' strikes and you\u2019re out. ' + sp.name + ' starting speed, ' + RAMP_TEXT.replace('It gets', 'getting').replace(/\.$/, '') + ', ' + rec.colors + ' colours.'
      + (imgCredits(rec).length ? ' Pictures: ' + imgCredits(rec).join('; ') + '.' : ''),   // searched pictures' credits (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (balloons pass there)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playBalloon(ctx.stage, rec, {
          top,
          onStart: () => ctx.setInfo('Pop only ' + aim),
          onScore: n => { ctx.setScore(n); ctx.live(n); },
          onStrike: n => ctx.setInfo('Strike ' + n + ' of ' + STRIKES),
          onOver: n => { stop(); ctx.finish({ score: n, title: fmt(n), detail: n >= 40 ? 'Balloon buster!' : 'How many can you pop?' }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
