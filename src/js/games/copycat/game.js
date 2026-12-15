// A published Copy Cat game as a feed minigame (published.js calls this for records with mode 'copycat').
// Scored in rounds, higher is better. def.canvas: a recorded run films the canvas (recorder.js).
import { BG, imgCredits, playCopycat, secs, tidyCopycat } from './engine.js';

export function copycatDef(recIn) {
  const rec = tidyCopycat({ ...recIn });
  const base = Math.max(4, Math.round(13 - (rec.pads - 4) * .8 - Math.max(0, 2 - rec.wait) * 2));   // sample scores: more colours and less time score lower
  const board = [['Mochi', 1], ['NovaFox', .8], ['Kiwi', .66], ['Zed', .52], ['Sprout', .4]].map(([n, k]) => ({ n, s: Math.max(1, Math.round(base * k)) }));
  const fmt = v => v + (v === 1 ? ' round' : ' rounds');
  return {
    name: rec.name, pubId: rec.id, canvas: true, icon: 'copycat', c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Rounds', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: 'Watch the colours light up, then tap them back in the same order. One more each round. ' + rec.pads + ' colours, ' + secs(rec.wait) + ' to tap, ' + secs(rec.flash) + ' flashes, ' + secs(rec.gap) + ' apart.'
      + (imgCredits(rec).length ? ' Pictures: ' + imgCredits(rec).join('; ') + '.' : ''),   // searched pictures' credits (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playCopycat(ctx.stage, rec, {
          top, keys: true,
          onStart: () => ctx.setInfo('Repeat the pattern'),
          onScore: n => { ctx.setScore(n); ctx.live(n); },
          onOver: n => { stop(); ctx.finish({ score: n, title: fmt(n), detail: n >= 10 ? 'What a memory!' : 'How long a pattern can you remember?' }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
