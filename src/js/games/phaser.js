import { PhaserLib, phaserLib } from './art.js';
import { fillScale, fitScale } from './hidpi.js';
import { shared } from '../store/state.js';
import { mk } from '../feed.js';
import { createView, curScroll } from '../view.js';
import { dirOf } from '../picker.js';
import { SKINS } from './data.js';
import { buildToolbar } from './toolbar.js';
import { createScene } from './scene.js';
import { updateScene } from './update.js';
import { heroesReady } from './heroes.js';
import { materialsReady } from './materials.js';
import { interReady } from './platformer/interactables.js';
import { backdropsReady } from './platformer/backgrounds.js';
import { loadingScreen, warmUp } from './loading.js';

/* ------------------------------------------- create page: Phaser sandbox */
let pgame = null; shared.pscene = null; shared.editState = { on: false, tool: 'select' };
// Phaser and the art, loaded before any scene starts (each only once: art.js). onPart(0..1) follows them as they come
// (a loading screen's bar). need: what a level that's only played uses (artOf); without it everything (the editor).
export function loadPhaser(onPart, need) {
  const parts = [phaserLib(), heroesReady(need), materialsReady(), interReady(), backdropsReady(need)];
  let done = 0; parts.forEach(p => p.then(() => { done++; if (onPart) onPart(done / parts.length); }, () => {}));
  return Promise.all(parts).then(() => { if (!window.Phaser) window.Phaser = PhaserLib; });   // scene code uses the global Phaser
}
export const artOf = rec => ({ skins: [(SKINS[rec.player && rec.player.skin] || SKINS[0]).id], td: rec.mode === 'maze', bg: rec.mode === 'maze' ? rec.back : rec.bg });
export function stopCreate() {
  if (pgame) { pgame.destroy(true); pgame = null; }
  createView.classList.remove('playonly', 'verifying', 'mazeview', 'fitpub', 'cedit', 'cpshut'); shared.fitEdit = null; document.body.classList.remove('verifying'); shared.verifyDone = null;
  shared.pscene = null; shared.winEl = null; shared.cobjEl = null; shared.cobjDel = null; shared.scoreEl = null; shared.cmenuEl = null; shared.csubEl = null; shared.cmatEl = null; shared.cobjProp = null; shared.cpropEl = null;
  createView.textContent = '';
}
export function startCreate() {
  stopCreate();
  // the loading screen stays until the art is decoded, the scene built and its first frames drawn (loading.js)
  const load = loadingScreen(createView, shared.scrollMode === 'maze');
  load.set(0, 'Loading art\u2026');
  loadPhaser(part => load.set(part * .5), shared.curPub ? artOf(shared.curPub) : undefined).then(() => {
    if (shared.view !== 'platformer') return;
    load.set(.55, 'Building the level\u2026');
    const touch = matchMedia('(hover:none)').matches;
    const stuck = curScroll === 'auto' && (shared.scrollMode === 'left' || shared.scrollMode === 'right');   // auto side-scrollers: the character only jumps
    const mz = shared.scrollMode === 'maze', playHint = mz ? (touch ? 'Use the d-pad to move' : 'Arrow keys or WASD to move') : stuck ? (touch ? 'Press Jump to jump' : 'Space, Up or click to jump') : touch ? 'Arrows to move \u00b7 Jump button to jump' : 'Arrow keys move \u00b7 Space, Up or click to jump';
    const hint = mk('div', 'chint', playHint); createView.appendChild(hint);
    const dm = dirOf(shared.scrollMode), chip = mk('div', 'cmode');
    chip.innerHTML = `<svg viewBox="92 62 56 56"><path d="${dm.arrow || 'M97 80V67H110M130 67H143V80M143 100V113H130M110 113H97V100'}"/></svg>`;   // static trusted markup
    chip.title = dm.name + (curScroll ? ' \u00b7 ' + (curScroll === 'auto' ? 'Auto' : 'Manual') + ' scroll' : '');
    chip.appendChild(mk('span', null, dm.name + (curScroll ? ' \u00b7 ' + (curScroll === 'auto' ? 'Auto' : 'Manual') : ''))); createView.appendChild(chip);
    buildToolbar(hint, playHint);
    createView.classList.toggle('mazeview', mz);
    createView.classList.toggle('playonly', !!shared.curPub);                                // a published game: just play it
    const fitPub = !mz && !!shared.curPub && shared.curPub.W > 0 && shared.curPub.H > 0;
    createView.classList.toggle('fitpub', fitPub);
    // a maze is always 720 x 720. A published level is shown whole, scaled to fit this screen, at the size it was built (as in the feed).
    // A draft fills the screen, so it can be edited at full size. All at full screen density (hidpi.js).
    const hs = mz ? fitScale(createView, 720, 720, Phaser.Scale.CENTER_BOTH)
      : fitPub ? fitScale(createView, shared.curPub.W, shared.curPub.H, Phaser.Scale.CENTER_HORIZONTALLY)   // (pinned to the bottom by CSS: .fitpub)
      : fillScale(createView);
    pgame = new Phaser.Game({
      type: Phaser.AUTO, parent: createView, transparent: true,
      scale: hs.scale,
      callbacks: { preBoot: hs.preBoot },
      physics: { default: 'matter', matter: { gravity: { y: mz ? 0 : 1.1 }, debug: false } },
      fps: { panicMax: 0 },                                     // Phaser otherwise holds each frame's time to 1/60 s for its first 120 frames: slow motion at the start on a device under 60 fps
      input: { touch: true },                                    // always listen for touch: Phaser otherwise decides once at start (DevTools device mode switched on later, touch laptops)
      scene: {
        create() {
          createScene.call(this);
          // (Phaser marks the scene running after create, so it's paused for the warm-up once that's done)
          this.events.once('create', () => { if (shared.fitEdit) shared.fitEdit(); load.set(.7, 'Getting ready\u2026'); warmUp(this, part => load.set(.7 + part * .3)).then(() => { load.done(); if (this.sys.isActive()) this.begin(); }); });
        },
        update: updateScene
      }
    });
  }).catch(() => { if (shared.view === 'platformer') load.fail('Couldn\u2019t load the game. Go back home and try again.'); });
}

