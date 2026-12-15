// Platformer backdrops: Clouds (the plain sky with cloud shapes, drawn by createScene) or a picture (backgrounds-data.js,
// built by scripts/make-backgrounds.js from assets/backgrounds). A level saves the id as `bg`.
// The pictures are 2560 px wide. A scene draws one as a texture made for its screen (the picture shrunk to the screen's
// height in device px, then its mirror image beside it, so it repeats sideways without a seam), behind the level, moving
// slower than the level (parallax), see addBackdrop.
import { BG_ART } from './backgrounds-data.js';
import { decoded } from '../loading.js';

export const BACKDROPS = [
  { id: 'clouds', label: 'Clouds', desc: 'Blue sky and soft clouds' },
  { id: 'mountains', label: 'Mountains', desc: 'Misty peaks and pine hills' },
  { id: 'forest', label: 'Forest', desc: 'Tall trees and sunbeams' }
];
export const DEFAULT_BG = 'clouds';
export const PARALLAX_X = .3, PARALLAX_Y = .2;                    // how far the backdrop moves for each px the level scrolls
const imgs = {}, tops = {};
let ready = null;
export function backdropsReady() {                                // decodes the pictures once; loadPhaser waits for it
  if (!ready) ready = Promise.all(Object.entries(BG_ART).map(([k, src]) => new Promise(ok => {
    const i = new Image(); i.onload = () => decoded(i).then(ok); i.onerror = () => ok(); i.src = src; imgs[k] = i;
  })));
  return ready;
}
export const bgSrc = id => BG_ART[id];
export const isPicture = id => Object.prototype.hasOwnProperty.call(BG_ART, id);
function topColour(img) {                                           // the colour along the picture's top edge, to fill above it
  const c = document.createElement('canvas'); c.width = 64; c.height = 2;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, img.naturalWidth, 4, 0, 0, 64, 2);
  const d = g.getImageData(0, 0, 64, 1).data; let r = 0, gg = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
  return ((r / 64) << 16) | ((gg / 64) << 8) | (b / 64);
}
// The picture at h device px tall (never more than its own height), then its mirror image beside it, as one canvas.
// Shrunk in halves first and then once with high-quality smoothing: one big shrink on the GPU looked pixelated.
function scaled(img, h) {
  let src = img, sw = img.naturalWidth, sh = img.naturalHeight;
  while (sh / 2 >= h) {
    const c = document.createElement('canvas'); c.width = Math.round(sw / 2); c.height = Math.round(sh / 2);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
    src = c; sw = c.width; sh = c.height;
  }
  const w = Math.round(sw * h / sh), out = document.createElement('canvas'); out.width = w * 2; out.height = h;
  const g = out.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, w, h); g.translate(w * 2, 0); g.scale(-1, 1); g.drawImage(src, 0, 0, w, h);
  return out;
}
// The backdrop layer of a scene: fixed to the screen (scroll factor 0), under everything. set(id) shows a picture or
// hides it (Clouds); sync(cam, homeX, homeY) moves it: home = the camera scroll where the level's ground is in view, where
// the picture's bottom edge sits on the screen's bottom edge. Its texture is made for the screen's size and density
// (s.VH x s.K device px tall) and made again when those change.
export function addBackdrop(s) {
  const fill = s.add.rectangle(0, 0, 10, 10, 0x87c7ff).setOrigin(0).setScrollFactor(0).setDepth(-4.9).setVisible(false);
  let spr = null, id = null, key = null, t = 1, dh = 0, builtFor = '';
  const H = () => s.VH * 1.05;                                     // the picture's height on screen, a little over the screen's
  const build = () => {                                            // (re)make the texture at the size the screen needs
    const img = imgs[id]; if (!img || !img.naturalWidth) return false;
    dh = Math.max(16, Math.round(Math.min(img.naturalHeight, H() * s.K)));
    const want = id + ':' + dh;
    if (want === builtFor && spr) return true;
    const old = key; key = 'bg_' + id + '_' + dh;
    if (!s.textures.exists(key)) { s.textures.addCanvas(key, scaled(img, dh)); s.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR); }
    if (spr) spr.setTexture(key); else spr = s.add.tileSprite(0, 0, 10, 10, key).setOrigin(0).setScrollFactor(0).setDepth(-4.8);
    if (old && old !== key && s.textures.exists(old)) s.textures.remove(old);
    builtFor = want; return true;
  };
  const api = {
    set(next) {
      id = isPicture(next) ? next : null;
      if (!id) { if (spr) { spr.destroy(); spr = null; } if (key && s.textures.exists(key)) s.textures.remove(key); key = null; builtFor = ''; fill.setVisible(false); return; }
      if (!tops[id] && imgs[id] && imgs[id].naturalWidth) tops[id] = topColour(imgs[id]);
      builtFor = ''; if (!build()) return;
      fill.setFillStyle(tops[id]).setVisible(true);
      api.size();
    },
    size() {
      if (!spr || !build()) return;
      t = H() / dh;                                                  // texture px -> screen px (about 1 / K)
      spr.setSize(s.VW, H()).setTileScale(t); fill.setSize(s.VW, s.VH);
    },
    sync(cam, homeX, homeY) {
      if (!spr) return;
      if (Math.round(Math.min(imgs[id].naturalHeight, H() * s.K)) !== dh) api.size();   // the density changed (hidpi.js lowers K when slow)
      const bottom = s.VH + (homeY - cam.scrollY) * PARALLAX_Y;    // further up the level, the picture sinks a little
      spr.y = Math.round((bottom - H()) * 100) / 100;
      spr.tilePositionX = (cam.scrollX - homeX) * PARALLAX_X / t;
    },
    get id() { return id; }
  };
  return api;
}
