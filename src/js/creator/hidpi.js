// Full screen density for the Phaser games. Phaser draws one game pixel per canvas pixel and has no resolution
// setting, so on a 2x or 3x screen a canvas the size of its CSS box looks soft. Instead the canvas gets K game
// pixels per CSS pixel and the scene's main camera zooms by K (createScene: s.K, s.VW, s.VH), so the level is
// still laid out in the same logical pixels as before.

const MAXK = 3, MAXPX = 4096;                                                   // at most 3x, and no canvas side over 4096 px
export const dpr = () => Math.max(1, Math.min(MAXK, window.devicePixelRatio || 1));

// A FIT game of W x H logical pixels shown in `parent`: K = device pixels per logical pixel at the fitted size.
export function fitK(parent, W, H) {
  const r = parent.getBoundingClientRect(), f = Math.min(r.width / W, r.height / H);
  const k = (f > 0 && isFinite(f) ? f : 1) * dpr();
  return Math.max(1, Math.min(MAXK, k, MAXPX / Math.max(W, H)));
}

// Scale config for a FIT game, plus the preBoot callback that hands K to the scene.
export function fitScale(parent, W, H, center) {
  const K = fitK(parent, W, H);
  return { K, scale: { mode: Phaser.Scale.FIT, autoCenter: center, width: Math.round(W * K), height: Math.round(H * K) } };
}

// A game that fills `parent` (the level editor): NONE mode at the parent's size x K, shown at 1/K, kept in step
// with the parent's size. Returns the scale config and a function that starts watching (call it with the game).
export function fillScale(parent) {
  const K = dpr(), size = () => [Math.max(1, Math.round(parent.clientWidth * K)), Math.max(1, Math.round(parent.clientHeight * K))];
  const [w, h] = size();
  return {
    K, scale: { mode: Phaser.Scale.NONE, width: w, height: h, zoom: 1 / K },
    watch(game) {
      let last = w + 'x' + h;
      const ro = new ResizeObserver(() => {
        if (!game.scale || !game.isBooted) return;
        const [nw, nh] = size(), key = nw + 'x' + nh; if (key === last) return; last = key;
        game.scale.resize(nw, nh); game.scale.setZoom(1 / K);
      });
      ro.observe(parent);
      game.events.once('destroy', () => ro.disconnect());
    }
  };
}
