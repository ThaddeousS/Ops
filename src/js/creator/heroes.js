// Character skins drawn with PixelLab (art in assets/heroes, built into heroes-data.js by scripts/make-heroes.js).
// Each skin is a sprite sheet: frame 0 standing still, frames 1-8 a walk cycle facing right (mirrored for left).
import { HERO_ART } from './heroes-data.js';

export const HERO_H = 56;                                         // on-screen height of the standing figure in a platformer (the body is 48 tall)
const imgs = {};
let ready = null;
export function heroesReady() {                                   // decodes the sheets once; loadPhaser waits for it, so createScene can use them at once
  if (!ready) ready = Promise.all(Object.entries(HERO_ART).map(([id, a]) => new Promise(ok => {
    const i = new Image(); i.onload = i.onerror = () => ok(); i.src = a.sheet; imgs[id] = i;
  })));
  return ready;
}
export function heroTextures(s) {                                 // createScene: each skin's sheet and walk animation, once per game
  Object.entries(HERO_ART).forEach(([id, a]) => {
    const key = 'hero_' + id;
    if (!s.textures.exists(key) && imgs[id] && imgs[id].complete) {
      s.textures.addSpriteSheet(key, imgs[id], { frameWidth: a.fw, frameHeight: a.fh });
      s.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);    // high-resolution art drawn smaller: smooth scaling
    }
    if (s.textures.exists(key) && !s.anims.exists('walk_' + id))
      s.anims.create({ key: 'walk_' + id, frames: s.anims.generateFrameNumbers(key, { start: 1, end: a.frames - 1 }), frameRate: 12, repeat: -1 });
  });
}
export const heroScale = id => HERO_H / HERO_ART[id].still;     // sheet pixels -> screen pixels
export const heroArt = id => HERO_ART[id];
