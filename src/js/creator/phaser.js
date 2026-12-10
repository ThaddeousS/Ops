import PhaserLib from 'phaser-prebuilt';
import { fillScale, fitScale } from './hidpi.js';
import { shared } from '../state.js';
import { mk } from '../feed.js';
import { createView, curScroll } from '../view.js';
import { dirOf } from '../picker.js';
import { buildToolbar } from './toolbar.js';
import { createScene } from './scene.js';
import { updateScene } from './update.js';
import { heroesReady } from './heroes.js';
import { materialsReady } from './materials.js';
import { interReady } from './interactables.js';

/* ------------------------------------------- create page: Phaser sandbox */
let phaserP = null, pgame = null; shared.pscene = null; shared.editState = { on: false, tool: 'select' };
export function loadPhaser() {                                   // Phaser is bundled (npm "phaser"), so this resolves at once; kept async so callers need not change
  if (!phaserP) phaserP = Promise.resolve().then(() => { window.Phaser = PhaserLib; }).then(() => Promise.all([heroesReady(), materialsReady(), interReady()]));   // scene code uses the global Phaser; the character sheets are decoded first
  return phaserP;
}
export function stopCreate() {
  if (pgame) { pgame.destroy(true); pgame = null; }
  createView.classList.remove('playonly', 'verifying', 'mazeview', 'fitpub'); document.body.classList.remove('verifying'); shared.verifyDone = null;
  shared.pscene = null; shared.winEl = null; shared.cobjEl = null; shared.cobjDel = null; shared.scoreEl = null; shared.cmenuEl = null; shared.csubEl = null; shared.cmatEl = null; shared.cobjProp = null; shared.cpropEl = null;
  createView.textContent = '';
}
export function startCreate() {
  stopCreate();
  const msg = mk('div', 'cmsg', 'Loading Phaser\u2026'); createView.appendChild(msg);
  loadPhaser().then(() => {
    if (shared.view !== 'platformer') return;
    msg.remove();
    const touch = matchMedia('(hover:none)').matches;
    const stuck = curScroll === 'auto' && (shared.scrollMode === 'left' || shared.scrollMode === 'right');   // auto side-scrollers: the character only jumps
    const mz = shared.scrollMode === 'maze', playHint = mz ? (touch ? 'Hold a direction to move' : 'Arrow keys or WASD to move') : stuck ? (touch ? 'Press Jump to jump' : 'Space, Up or click to jump') : touch ? 'Arrows to move \u00b7 Jump button to jump' : 'Arrow keys move \u00b7 Space, Up or click to jump';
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
      callbacks: { preBoot: g => { g.hiK = hs.K; } },
      physics: { default: 'matter', matter: { gravity: { y: mz ? 0 : 1.1 }, debug: false } },
      input: { touch: true },                                    // always listen for touch: Phaser otherwise decides once at start (DevTools device mode switched on later, touch laptops)
      scene: { create: createScene, update: updateScene }
    });
    if (hs.watch) hs.watch(pgame);
  }).catch(() => { if (shared.view === 'platformer') msg.textContent = 'Couldn\u2019t load Phaser. Go back home and try again.'; });
}

