// Screen density for the canvas games: every puzzle and reflex engine (the Phaser levels have hidpi.js). A canvas gets
// d device pixels per CSS pixel: the screen's density, at most MAXD, held to the pixel budget and to the cap this device
// has shown it can draw (pxCap, shared with hidpi.js, so a device found slow in one game starts every game, Phaser
// levels included, at the lower size for the rest of the session).
//
// While a run plays, frame(now) counts frames over WINDOW_MS windows. When one runs under LOW_FPS, d drops a quarter
// (never below 1: the canvas is never smaller than its box on the page) and the new canvas size becomes the device's
// cap. Frames right after a start or a change (SETTLE_MS), after a gap (a hidden tab, a pause), or while the page is
// hidden don't count.
//
// Every canvas game must use it, new ones too:
//   const dens = canvasDensity();
//   d = dens.k(w, h)                  wherever the canvas is sized (w x h CSS px), in place of its own density sum
//   if (dens.frame(now)) resize       once per animation frame; true = d went down, size the canvas again with dens.k
// Engines that lay their canvas out every frame (checking whether w, h or d changed) only need dens.frame(now) there.
import { pxCap, rememberPx } from './hidpi.js';

const MAXD = 2, LOW_FPS = 48, WINDOW_MS = 1000, SETTLE_MS = 1500, GAP_MS = 250;

export function canvasDensity() {
  let limit = Infinity, d = 1, area = 1, start = 0, frames = 0, last = 0, calm = 0, lowered = 0;
  const dens = {
    k(w, h) {
      area = Math.max(1, w * h);
      d = Math.max(1, Math.min(MAXD, window.devicePixelRatio || 1, Math.sqrt(pxCap() / area), limit));
      return d;
    },
    frame(now) {
      const gap = now - last; last = now;
      if (!calm) calm = now + SETTLE_MS;                                          // the first frames: pictures decoding, the intro starting
      if (gap > GAP_MS || now < calm || document.hidden) { start = 0; return false; }
      if (!start) { start = now; frames = 0; return false; }
      frames++;
      if (now - start < WINDOW_MS) return false;
      const fps = frames * 1000 / (now - start); start = 0;
      if (fps >= LOW_FPS || d <= 1.001) return false;
      limit = Math.max(1, Math.round(d * .75 * 100) / 100); lowered++;
      rememberPx(area * limit * limit); calm = now + SETTLE_MS;                  // resizing costs a frame or two: let it settle before measuring again
      return true;
    },
    get d() { return d; },
    get lowered() { return lowered; },
  };
  return dens;
}
