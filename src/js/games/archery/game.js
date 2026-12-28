// A published Arrow Alley game as a feed minigame (published.js calls this for records with mode 'archery').
// Scored in points, higher is better. def.canvas: a recorded run films the canvas (recorder.js).
import { RAMP_TEXT } from '../ramp.js';
import { BG, BULL, IDLE_MS, STRIKES, TIME_MS, TRACKS, aimText, imgCredits, mixOf, objectOf, playArchery, sizeOf, speedOf, tidyArchery } from './engine.js';

export function archeryDef(recIn) {
  const rec = tidyArchery({ ...recIn }), sp = speedOf(rec.speed), aim = aimText(rec);
  const base = 450 * Math.pow(1.8 / sp.v, .5) * Math.sqrt(sizeOf(rec.size).f) * (1.2 - mixOf(rec.mix).p * .6);   // sample scores: harder settings score less
  const board = [['NovaFox', 1], ['Mochi', .82], ['LunaByte', .68], ['Zed', .5], ['Ghosty', .36]].map(([n, k]) => ({ n, s: Math.round(base * k / 10) * 10 }));
  const fmt = v => v + ' pts', names = Array.from({ length: rec.objs }, (_, k) => objectOf(rec['bad' + k]).name.toLowerCase());
  const avoid = rec.useImgs ? 'anything else' : names.length > 1 ? names.slice(0, -1).join(', ') + ' or ' + names[names.length - 1] : names[0];
  return {
    name: rec.name, pubId: rec.id, canvas: true, icon: 'archery', c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Points', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: TIME_MS / 1000 + ' seconds on the clock. Shoot only ' + aim + ': ' + TRACKS.map(t => t.pts).join(', ') + ' points from the bottom track up, ' + (BULL === 2 ? 'double' : BULL + ' times') + ' for a bullseye. ' + mixOf(rec.mix).name + ' difficulty. Hitting ' + (rec.useImgs ? '' : 'a ') + avoid + ', or ' + IDLE_MS / 1000 + ' seconds without a hit, is a strike; ' + STRIKES + ' and you\u2019re out. A wrong hit also loses that track\u2019s points. ' + RAMP_TEXT
      + (imgCredits(rec).length ? ' Pictures: ' + imgCredits(rec).join('; ') + '.' : ''),   // searched pictures' credits (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (targets pass there)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playArchery(ctx.stage, rec, {
          top,
          onStart: () => ctx.setInfo('Shoot only ' + aim),
          onScore: n => { ctx.setScore(n); ctx.live(n); },
          onStrike: (n, t) => ctx.setInfo(t + ' Strike ' + n + ' of ' + STRIKES),
          onOver: (n, hits, timeUp) => { stop(); ctx.finish({ score: n, title: fmt(n), detail: (timeUp ? 'Time\u2019s up! ' : 'Three strikes. ') + hits + (hits === 1 ? ' target' : ' targets') + ' hit.' + (n >= 1000 ? ' Sharp shooting!' : '') }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
