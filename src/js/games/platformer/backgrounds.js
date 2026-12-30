// Platformer backdrops: Clouds (the plain sky with cloud shapes, drawn by createScene) or a picture (backgrounds-data.js,
// built by scripts/make-backgrounds.js from assets/backgrounds). A level saves the id as `bg`.
// The pictures are 2560 px wide. A scene draws one as a texture made for its screen (the picture shrunk to the screen's
// height in device px, then its mirror image beside it, so it repeats sideways without a seam), behind the level, moving
// slower than the level (parallax), see addBackdrop.
import { BG_ART } from './backgrounds-data.js';
import { FRUIT_ART } from '../fruitdrop/fruitdrop-data.js';
import { loadPics } from '../art.js';

export const PLAIN = 'plain';                                       // Original: a plain colour gradient, no picture (each game has its own colours, scenery.js)
export const SKY = ['#6ec3ff', '#e3f6ff'];                         // a level's
export const BACKDROPS = [
  { id: 'farm', label: 'Farm', desc: 'A red barn on green hills' },   // Fruit Drop's own (fruitdrop-data.js)
  { id: 'clouds', label: 'Clouds', desc: 'Blue sky and soft clouds' },
  { id: 'mountains', label: 'Mountains', desc: 'Misty peaks and pine hills' },
  { id: 'forest', label: 'Forest', desc: 'Tall trees and sunbeams' }
];
export const DEFAULT_BG = 'clouds';
export const PARALLAX_X = .3;                                      // how far the backdrop moves for each px the level scrolls sideways
const TALL = 1.25;                                                 // up / down levels: the picture's height in screens (more = more movement, but larger)
const imgs = {}, tops = {};
// loads the pictures; loadPhaser waits for it. need.bg: only that one (a level that's just played); without need all of them
export const backdropsReady = need => loadPics(BACKDROPS.map(b => [b.id, sceneSrc(b.id)]).filter(([k]) => !need || need.bg === k), imgs);
export const bgImg = id => imgs[id];                               // the loaded picture
export const bgSrc = id => isPicture(id) ? sceneSrc(id) : null;
// Clouds as a picture too, for the games that aren't platformers (scenery.js)
const puff = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse rx="90" ry="50"/><ellipse cx="72" cy="-24" rx="70" ry="38"/><ellipse cx="-68" cy="12" rx="60" ry="33"/></g>`;
const CLOUDS = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="824" viewBox="0 0 1280 824" preserveAspectRatio="xMidYMax slice"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#6ec3ff"/><stop offset="1" stop-color="#e3f6ff"/></linearGradient></defs><rect width="1280" height="824" fill="url(#s)"/><g fill="#fff" fill-opacity=".85">' +
  [[170, 150, 1], [560, 130, .75], [760, 270, .9], [1080, 120, 1.05], [330, 350, .8], [1160, 430, .7], [560, 500, .65], [90, 580, .6], [860, 610, .6]].map(a => puff(...a)).join('') + '</g></svg>');
export const sceneSrc = id => id === 'clouds' ? CLOUDS : id === 'farm' ? FRUIT_ART.backdrop.src : BG_ART[id];
export const isPicture = id => id === 'farm' || Object.prototype.hasOwnProperty.call(BG_ART, id);
function topColour(img) {                                           // the colour along the picture's top edge, to fill above it
  const c = document.createElement('canvas'); c.width = 64; c.height = 2;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, img.naturalWidth, 4, 0, 0, 64, 2);
  const d = g.getImageData(0, 0, 64, 1).data; let r = 0, gg = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
  return ((r / 64) << 16) | ((gg / 64) << 8) | (b / 64);
}
// The picture at h device px tall (never more than its own height), then its mirror image beside it, as one canvas.
// Shrunk in halves first and then once with high-quality smoothing: one big shrink on the GPU looked pixelated.
export function shrunk(img, h) {                                     // img in halves, as small as still covers h px of height
  let src = img, sw = img.naturalWidth, sh = img.naturalHeight;
  while (sh / 2 >= h) {
    const c = document.createElement('canvas'); c.width = Math.round(sw / 2); c.height = Math.round(sh / 2);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
    src = c; sw = c.width; sh = c.height;
  }
  return src;
}
function scaled(img, h) {
  const src = shrunk(img, h), sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
  const w = Math.round(sw * h / sh), out = document.createElement('canvas'); out.width = w * 2; out.height = h;
  const g = out.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, w, h); g.translate(w * 2, 0); g.scale(-1, 1); g.drawImage(src, 0, 0, w, h);
  return out;
}
// The backdrop layer of a scene: fixed to the screen (scroll factor 0), under everything. set(id) shows a picture or
// hides it (Clouds); sync(cam, homeX, homeY) moves it: home = the camera scroll where the level's ground is in view, where
// the picture's bottom edge sits on the screen's bottom edge. climb() = how far the camera goes up from there (0: not at
// all); at the end of it the picture's top edge is at the screen's top, so its edges never show. Its texture is made for the screen's size and density
// (s.VH x s.K device px tall) and made again when those change.
export function addBackdrop(s, climb) {
  const fill = s.add.rectangle(0, 0, 10, 10, 0x87c7ff).setOrigin(0).setScrollFactor(0).setDepth(-4.9).setVisible(false);
  let spr = null, id = null, key = null, t = 1, dh = 0, builtFor = '';
  const H = () => s.VH * (climb() ? TALL : 1.05);                  // the picture's height on screen, over the screen's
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
      const up = climb() ? Math.min(1, Math.max(0, (homeY - cam.scrollY) / climb())) : 0;   // further up the level, the picture sinks
      spr.y = Math.round((s.VH - H()) * (1 - up) * 100) / 100;
      spr.tilePositionX = (cam.scrollX - homeX) * PARALLAX_X / t;
    },
    get id() { return id; }
  };
  return api;
}
