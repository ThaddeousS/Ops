// A published Note Drop game as a feed minigame (published.js calls this for records with mode 'notedrop', without
// background music: the notes are the music). Scored in points, higher is better. def.canvas: a recorded run films the canvas.
import { BG, imgCredits, maxPoints, playNoteDrop, songOf, speedOf, tidyNoteDrop } from './engine.js';

export function noteDropDef(recIn) {
  const rec = tidyNoteDrop({ ...recIn }), song = songOf(rec.song), sp = speedOf(rec.speed), top = maxPoints(song);
  const hard = 1 - (rec.lanes - 3) * .04 - (2000 / sp.fall - 1) * .1;               // sample scores: more lanes and faster notes score less
  const board = [['NovaFox', .92], ['Mochi', .8], ['LunaByte', .66], ['Zed', .52], ['Ghosty', .4]].map(([n, k]) => ({ n, s: Math.max(10, Math.round(top * k * hard / 10) * 10) }));
  const fmt = v => v + (v === 1 ? ' pt' : ' pts');
  return {
    name: rec.name, pubId: rec.id, canvas: true, c1: BG[0], c2: BG[1],
    metrics: [{ label: 'Points', key: rec.name + '|score', lower: false, fmt, board }], lower: false, fmt, board, key: rec.name + '|score',   // '|score': the server's higher-is-better boards (scores.js)
    desc: 'Play ' + song.name + ': tap each note as it reaches the circle above its key, and hold the ones with a tail until it runs out, for up to 4 times the points. Perfect taps and streaks score more. ' + sp.name + ' notes, ' + rec.lanes + ' colours, ' + song.notes.length + ' notes.'
      + (imgCredits(rec).length ? ' Pictures: ' + imgCredits(rec).join('; ') + '.' : ''),   // searched pictures' credits (author, license)
    make(ctx) {
      let run = null;
      const card = ctx.stage.closest('.card');
      const stop = () => { if (run) { run.stop(); run = null; } if (card) card.classList.remove('padplay'); };
      const begin = () => {
        stop(); ctx.setScore(0); ctx.live(0); ctx.setInfo('');
        if (card) card.classList.add('padplay');                                    // the like / comment rail is hidden during a run (notes fall there)
        const hud = card && card.querySelector('.hud'), top = hud ? Math.max(0, hud.getBoundingClientRect().bottom - ctx.stage.getBoundingClientRect().top) : 0;
        run = playNoteDrop(ctx.stage, rec, {
          top, keys: true,
          onStart: () => ctx.setInfo(song.name),
          onScore: (p, s) => { ctx.setScore(p); ctx.live(p); ctx.setInfo(s.hit + ' of ' + s.total + ' notes'); },
          onOver: s => { stop(); ctx.finish({ score: s.points, title: fmt(s.points), detail: s.hit + ' of ' + s.total + ' notes, ' + s.held + ' of ' + s.long + ' long ones held to the end, best streak ' + s.best + (s.hit === s.total ? '. Every note!' : '') }); }
        });
      };
      return { begin, halt: stop };
    }
  };
}
