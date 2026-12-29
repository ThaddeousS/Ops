// A published Sling Shot puzzle as a feed minigame (published.js calls this for records with mode 'sling').
// Scored in points, higher is better (blocks knocked down, plus a bonus per shot left when all are down).
// def.canvas: a recorded run films the canvas (recorder.js).
import { BG, SHOT_BONUS, blocksText, goodPoints, nearPoints, playSling, ptsText, tidySling } from './engine.js';

export function slingDef(recIn) {
  const rec = tidySling({ ...recIn, level: (recIn.level || []).slice() });
  const best = goodPoints(rec);                                                        // sample scores: shares of a very good run's, each one a real run could end on
  const board = [['Zed', .9], ['NovaFox', .78], ['Mochi', .64], ['Quark', .5], ['Ghosty', .36]].map(([nm, k]) => ({ n: nm, s: nearPoints(rec, best * k) }));
  const fmt = v => v + (v === 1 ? ' point' : ' points');
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Points', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: 'Pull back the slingshot and knock all ' + blocksText(rec) + ' off the platform in ' + rec.shots + (rec.shots === 1 ? ' shot' : ' shots')
      + (rec.dist !== 'close' ? ' from ' + (rec.dist === 'far' ? 'far' : 'a way') + ' away' : '') + '. Points a block: ' + ptsText() + '; ' + SHOT_BONUS + ' for each shot left over.',
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playSling(ctx.stage, rec, {
          top,
          onStart: () => ctx.setInfo(rec.shots + (rec.shots === 1 ? ' shot' : ' shots')),
          onScore: v => { ctx.setScore(v); ctx.live(v); },
          onShot: left => ctx.setInfo(left ? left + (left === 1 ? ' shot left' : ' shots left') : 'Last shot!'),
          onWin: v => { stop(); ctx.finish({ score: v, title: 'Cleared! ' + fmt(v), detail: 'Every block is down.' }); },
          onOver: v => { stop(); ctx.finish({ score: v, title: fmt(v), detail: 'Out of shots. Can you clear them all?' }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
