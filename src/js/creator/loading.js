// Loading screen for the Phaser games (the level editor, a published level full screen, and levels in the feed).
//
// Everything the games use is inside the page, but getting it ready still takes a moment, and doing it while the
// player is already moving made the first seconds stutter:
//   1. the art (character sheets, material tiles, balls and springs) is decoded (loadPhaser)
//   2. the scene is built (createScene: textures, bodies, the level's objects)
//   3. the first frames are drawn: the GPU compiles shaders (the cartoon filter's too) and takes the textures in;
//      meanwhile the sounds and the level's music track are decoded (sfx.js, the scene's s.audioReady)
// The screen covers the game until all of that is done. During 3 the scene is paused, so physics, the clock and an
// auto-scroll don't start, and it's let go once frames come out steadily for long enough (or after WARM_MAX ms).
import { mk } from '../feed.js';

// a loaded image, fully decoded (otherwise the browser may decode it on first use: in the middle of the first frames)
export const decoded = img => (img.decode ? img.decode().catch(() => {}) : Promise.resolve());

// frames drawn at least; steady frames in a row; ms a steady frame stays under; ms at least (the GPU keeps finishing
// its setup, shaders above all, for a few hundred ms after frames first look steady: slow frames 100 to 300 ms after a
// shorter warm-up); ms at most
const WARM_MIN = 6, WARM_STEADY = 5, WARM_SLOW = 40, WARM_MS = 700, WARM_MAX = 5000;

// The screen, covering `parent` (which must be positioned). set(step, text) moves the bar; done() fades it out.
export function loadingScreen(parent, dark) {
  const el = mk('div', 'gload' + (dark ? ' dark' : ''));
  el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  const box = mk('div', 'gbox'), spin = mk('div', 'gspin'), label = mk('div', 'glabel', 'Loading…'), bar = mk('div', 'gbar'), fill = mk('i');
  bar.appendChild(fill); box.append(spin, label, bar); el.appendChild(box); parent.appendChild(el);
  let gone = false;
  return {
    el,
    set(part, text) { if (gone) return; fill.style.width = Math.round(Math.max(0, Math.min(1, part)) * 100) + '%'; if (text) label.textContent = text; },
    fail(text) { if (gone) return; spin.remove(); bar.remove(); label.textContent = text; },
    done() {
      if (gone) return; gone = true;
      fill.style.width = '100%'; el.classList.add('out');
      setTimeout(() => el.remove(), 260);
    },
  };
}

// Holds a just-created scene paused until its first frames are drawn steadily, then resumes it and resolves.
// It also sizes the canvas for this device before play starts: the paused frames cost the GPU what play will (the
// whole level through the cartoon filter), so if they come too slowly (under 48 fps: the middle of the last
// SAMPLE frames over FRAME_OK ms), K is lowered a step (game.hiLower, remembered for later games) and it measures
// again. Before, a weak GPU played the first seconds of every level at full sharpness, slowly, until the in-game
// check caught up. onStep(part) reports progress (0..1) along the way.
const SAMPLE = 10, FRAME_OK = 21;
export function warmUp(s, onStep) {
  return new Promise(resolve => {
    const g = s.game;
    let t0 = performance.now(), last = 0, frames = 0, steady = 0, over = false, recent = [], tries = 0;
    let audio = !s.audioReady;                                         // the scene's sounds and music decoded (scene.js s.audioReady)
    if (s.audioReady) s.audioReady.then(() => { audio = true; }, () => { audio = true; });
    s.sys.pause();
    const tick = () => {
      if (over) return;
      const now = performance.now();
      if (last) { frames++; steady = now - last < WARM_SLOW ? steady + 1 : 0; if (frames > WARM_MIN) recent.push(now - last); }
      last = now;
      if (onStep) onStep(Math.min(1, (now - t0) / WARM_MS));
      if (recent.length >= SAMPLE) {                                   // fast enough at this size?
        const mid = recent.slice(-SAMPLE).sort((a, b) => a - b)[SAMPLE >> 1];
        if (mid > FRAME_OK && tries < 6 && g.hiLower && g.hiLower()) {
          tries++; if (s.syncK) s.syncK();                             // the camera zoom follows at once (the scene isn't updating)
          frames = steady = 0; recent = []; last = 0; t0 = Math.max(t0, now - WARM_MS * .6);   // measure the new size (a short extra wait)
          return;
        }
        recent = recent.slice(-SAMPLE);
      }
      const settled = recent.length >= SAMPLE || !g.hiLower;           // measured, or nothing to lower
      if ((frames >= WARM_MIN && steady >= WARM_STEADY && settled && audio && now - t0 >= WARM_MS) || now - t0 > WARM_MAX) finish();
    };
    const finish = () => {
      over = true; g.events.off('postrender', tick);
      if (s.sys && s.sys.settings && s.sys.isPaused()) s.sys.resume();
      resolve();
    };
    g.events.on('postrender', tick);
    g.events.once('destroy', () => { over = true; g.events.off('postrender', tick); });
  });
}
