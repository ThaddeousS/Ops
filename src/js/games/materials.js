// Material textures for floors, walls, slopes and the ground (smooth cartoon tiles in assets/materials, built into
// materials-data.js by scripts/make-materials.js): tiles that repeat every REPEAT world px, plus the grass top.
import { MAT_ART } from './materials-data.js';
import { decoded } from './loading.js';

const imgs = {};
let ready = null;
export function materialsReady() {                                 // decodes the tiles once; loadPhaser waits for it
  if (!ready) ready = Promise.all(Object.entries(MAT_ART).map(([k, src]) => new Promise(ok => {
    const i = new Image(); i.onload = () => decoded(i).then(ok); i.onerror = () => ok(); i.src = src; imgs[k] = i;
  })));
  return ready;
}
export function materialTextures(s) {                              // createScene: one texture per material, 'mat_<name>'
  Object.keys(MAT_ART).forEach(k => {
    if (s.textures.exists('mat_' + k) || !imgs[k] || !imgs[k].complete) return;
    s.textures.addImage('mat_' + k, imgs[k]);
    s.textures.get('mat_' + k).setFilter(Phaser.Textures.FilterMode.LINEAR);    // high-resolution art drawn smaller: smooth scaling
  });
}
export const isMat = k => Object.prototype.hasOwnProperty.call(MAT_ART, k);
export const matImg = k => imgs[isMat(k) ? k : 'dirt'];
export const matKey = k => 'mat_' + (isMat(k) ? k : 'dirt');
export const REPEAT = 64;                                          // world px a tile covers (32 until the smooth tiles of 2026-12-15)
export const matScale = () => REPEAT / ((imgs.dirt && imgs.dirt.naturalWidth) || REPEAT);   // whatever the tiles' resolution
export const matSrc = k => MAT_ART[isMat(k) ? k : 'dirt'];
