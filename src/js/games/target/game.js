// A published Target game as a feed minigame (published.js calls this for records with mode 'target').
// Scored in hits, higher is better. def.canvas: a recorded run films the canvas (recorder.js).
import { RAMP_TEXT } from '../ramp.js';
import { BG, STRIKES, aimText, imgCredits, playTarget, sizeOf, speedOf, tidyTarget } from './engine.js';

export function targetDef(recIn) {
  const rec = tidyTarget({ ...recIn }), sp = speedOf(rec.speed), sz = sizeOf(rec.size), aim = aimText(rec);
  const base = Math.round(40 * (1800 / sp.life) * Math.sqrt(sz.f / .09));       // sample scores: harder settings score less
  const board = [['NovaFox', 1], ['Mochi', .82], ['LunaByte', .68], ['Zed', .55], ['Ghosty', .42]].map(([n, k]) => ({ n, s: Math.max(1, Math.round(base * k)) }));
  const fmt = v => v + (v === 1 ? ' hit' : ' hits');
  return {
    name: rec.name, pubId: rec.id, canvas: true, icon: 'target', c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Hits', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: 'Tap only ' + aim + '. Tapping a wrong one, or letting a right one get away, is a strike; ' + STRIKES + ' strikes and you\u2019re out. ' + sp.name + ' starting speed, ' + RAMP_TEXT.replace('It gets', 'getting').replace(/\.$/, '') + ', ' + sz.name.toLowerCase() + ' targets.'
      + (imgCredits(rec).length ? ' Pictures: ' + imgCredits(rec).join('; ') + '.' : ''),   // searched pictures' credits (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (targets land there)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playTarget(ctx.stage, rec, {
          top,
          onStart: () => ctx.setInfo('Tap only ' + aim),
          onScore: n => { ctx.setScore(n); ctx.live(n); },
          onStrike: n => ctx.setInfo('Strike ' + n + ' of ' + STRIKES),
          onOver: n => { stop(); ctx.finish({ score: n, title: fmt(n), detail: n >= 40 ? 'Sharpshooter!' : 'How many can you hit?' }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
