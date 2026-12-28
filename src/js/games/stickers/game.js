// A published Sticker Spot game as a feed minigame (published.js calls this for records with mode 'stickers').
// Scored in points, higher is better. def.canvas: a recorded run films the canvas (recorder.js).
import { BG, imgCredits, overText, playStickers, stickersText, tidyStickers } from './engine.js';
import { MAX_PTS, goodScore } from './logic.js';

export function stickersDef(recIn) {
  const rec = tidyStickers({ ...recIn }), base = goodScore(rec), n = rec.level.length, credits = imgCredits(rec);
  const board = [['LunaByte', 1], ['Mochi', .9], ['NovaFox', .81], ['Zed', .68], ['Ghosty', .52]].map(([nm, k]) => ({ n: nm, s: Math.round(base * k) }));
  const fmt = v => v + ' pts';
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Points', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: 'You get 5 seconds to look at ' + stickersText(rec) + ' before they fade away. Drag each one back to where it was: the closer you get, the more it scores, up to ' + MAX_PTS + ' points each.'
      + (credits.length ? ' Pictures: ' + credits.join('; ') + '.' : ''),   // searched pictures' credits (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (it covers the picture's edge)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playStickers(ctx.stage, rec, {
          top,
          onLook: () => ctx.setInfo('Look closely'),
          onPlaced: k => ctx.setInfo(k < n ? k + ' of ' + n + ' placed' : 'Tap Done when you\u2019re happy'),
          onCount: () => ctx.setInfo('Here\u2019s where they were'),
          onScore: p => { ctx.setScore(p); ctx.live(p); },
          onOver: (p, spot) => { stop(); ctx.finish({ score: p, title: fmt(p), detail: overText(rec, p, spot) }); },
          onFail: t => { stop(); ctx.setInfo(t); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
