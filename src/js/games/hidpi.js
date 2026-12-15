// Screen density for the Phaser games. Phaser draws one game pixel per canvas pixel and has no resolution setting,
// so on a 2x or 3x screen a canvas the size of its CSS box looks soft. Instead the canvas gets K game pixels per
// CSS pixel and the scene's main camera zooms by K (createScene: s.K, s.VW, s.VH), so the level is still laid out in
// the same logical pixels as before.
//
// Every canvas pixel is drawn each frame, so the cost grows with K squared. K is therefore held to a pixel budget (BUDGET, about a 1080p screen's worth), and lowered further when the device can't
// keep up: first while the loading screen is up (loading.js warmUp), then while playing (createScene: watchFps); both
// call game.hiLower. K is never below 1: the canvas is never smaller than its box on the page.

const MAXK = 3, MAXPX = 4096, BUDGET = 2.2e6;                  // at most 3x, no canvas side over 4096 px, about 2.2 million pixels
export const dpr = () => Math.max(1, Math.min(MAXK, window.devicePixelRatio || 1));

// What this device has shown it can draw smoothly: when a game had to lower K (game.hiLower, from the loading warm-up or
// while playing), the canvas size it settled on caps the next games too, for the rest of the session, so they start
// at a size that keeps up instead of finding out again. (sessionStorage: a device setting, not player data.)
const CAP_KEY = 'mgs:pxcap';
let cap = BUDGET;
try { cap = Math.min(BUDGET, +sessionStorage.getItem(CAP_KEY) || BUDGET); } catch (e) { /* storage off: the budget alone */ }
// the canvas games (density.js) share the cap: pxCap() is it, rememberPx(px) lowers it
export const pxCap = () => cap;
export function rememberPx(px) { remember(px); }
function remember(px) { cap = Math.min(cap, Math.max(1, Math.round(px))); try { sessionStorage.setItem(CAP_KEY, String(cap)); } catch (e) { /* fine */ } }

// K for a canvas showing w x h logical pixels: the screen's density, within the budget, the cap and the size limits
const kFor = (w, h, want) => Math.max(1, Math.min(MAXK, want, Math.sqrt(cap / Math.max(1, w * h)), MAXPX / Math.max(1, w, h)));
const step = k => Math.max(1, Math.round(k * .75 * 100) / 100);  // one step down: 25 % fewer pixels per side, never below 1

// game.hiLower(): one step down if K is above 1 (true), remembered for later games; false when it can't go lower
function lowering(game, area) {
  return () => {
    if (game.hiK <= 1.001) return false;
    const k = step(game.hiK); game.hiSet(k); remember(area() * k * k);
    return true;
  };
}

// A FIT game of W x H logical pixels shown in `parent`: K = device pixels per logical pixel at the fitted size.
export function fitK(parent, W, H) {
  const r = parent.getBoundingClientRect(), f = Math.min(r.width / W, r.height / H);
  return kFor(W, H, (f > 0 && isFinite(f) ? f : 1) * dpr());
}

// Scale config for a FIT game, and the preBoot callback that hands K (game.hiK) and a way to change it
// (game.hiSet(k): a new canvas size, the scene sets its own zoom) to the game. game.hiPadSet(px) fits it into the
// parent minus px at the bottom (the creator's panel in Create mode: toolbar.js fitEdit); Phaser measures the parent's
// whole box, padding included, so its getParentBounds is replaced the first time.
export function fitScale(parent, W, H, center) {
  const K = fitK(parent, W, H);
  return {
    K, scale: { mode: Phaser.Scale.FIT, autoCenter: center, width: Math.round(W * K), height: Math.round(H * K) },
    preBoot(game) {
      game.hiK = K;
      game.hiSet = k => { game.hiK = k; game.scale.setGameSize(Math.round(W * k), Math.round(H * k)); };
      game.hiLower = lowering(game, () => W * H);
      game.hiPad = 0;
      game.hiPadSet = px => {
        const sm = game.scale; if (!sm || px === game.hiPad) return;
        if (!sm.hiPadded) {
          sm.hiPadded = true;
          sm.getParentBounds = function () {
            if (!this.parent) return false;
            const r = this.parent.getBoundingClientRect(), w = r.width, h = Math.max(1, r.height - game.hiPad);
            if (this.parentSize.width === w && this.parentSize.height === h) return false;
            this.parentSize.setSize(w, h); return true;
          };
        }
        game.hiPad = px; sm.getParentBounds(); sm.refresh();
      };
    },
  };
}

// A game that fills `parent` (the level editor): NONE mode at the parent's size x K, shown at 1/K, kept in step
// with the parent's size. game.hiFit(f) shows it at f of that size (the game itself keeps its size, so the level
// doesn't move): the creator's Create mode makes room for its bottom panel this way (toolbar.js fitEdit).
export function fillScale(parent) {
  const css = () => [Math.max(1, parent.clientWidth), Math.max(1, parent.clientHeight)];
  const size = k => css().map(v => Math.max(1, Math.round(v * k)));
  const K = kFor(...css(), dpr()), [w, h] = size(K);
  return {
    K, scale: { mode: Phaser.Scale.NONE, width: w, height: h, zoom: 1 / K },
    preBoot(game) {
      game.hiK = K; game.hiView = 1;
      let last = w + 'x' + h;
      const fit = (force) => {
        if (!game.scale || !game.isBooted) return;
        const [nw, nh] = size(game.hiK), key = nw + 'x' + nh; if (key === last && !force) return; last = key;
        game.scale.resize(nw, nh); game.scale.setZoom(game.hiView / game.hiK);
      };
      game.hiSet = k => { game.hiK = k; fit(true); };
      game.hiFit = f => { if (f === game.hiView) return; game.hiView = f; if (game.scale && game.isBooted) game.scale.setZoom(f / game.hiK); };
      game.hiLower = lowering(game, () => { const [cw, ch] = css(); return cw * ch; });
      const ro = new ResizeObserver(() => {
        const [cw, ch] = css(), k = kFor(cw, ch, dpr());
        if (k < game.hiK) game.hiK = k;                        // a bigger box: stay within the budget (never back up, once lowered)
        fit(false);
      });
      ro.observe(parent);
      game.events.once('destroy', () => ro.disconnect());
    },
  };
}
