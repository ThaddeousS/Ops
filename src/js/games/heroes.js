// Character skins drawn with ComfyUI (art in assets/heroes, built into heroes-data.js by scripts/make-heroes.js).
// Each skin is a sprite sheet: frame 0 standing still, frames 1-8 a walk cycle facing right (mirrored for left), and for
// skins that have them an idle cycle (HERO_ART[id].anims.idle, animation idle_<id>) and a rising and a falling jump frame (.anims.jump).
// Mazes use a second, top-down sheet per skin (HERO_ART[id].td): for each of TD_DIRS a still and an 8-frame walk.
import { HERO_ART } from './heroes-data.js';
import { decoded } from './loading.js';

export const HERO_H = 56;                                         // on-screen height of the standing figure in a platformer (the body is 48 tall)
export const TD_H = 46;                                           // on-screen height of the top-down figure in a maze (a cell is 40)
export const TD_DIRS = ['south', 'east', 'north', 'west'];       // the top-down sheet's direction order
const imgs = {};
let ready = null;
export function heroesReady() {                                   // decodes the sheets once; loadPhaser waits for it, so createScene can use them at once
  if (!ready) ready = Promise.all(Object.entries(HERO_ART).flatMap(([id, a]) => [[id, a.sheet], a.td && ['td_' + id, a.td.sheet]].filter(Boolean)).map(([k, src]) => new Promise(ok => {
    const i = new Image(); i.onload = () => decoded(i).then(ok); i.onerror = () => ok(); i.src = src; imgs[k] = i;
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
      s.anims.create({ key: 'walk_' + id, frames: s.anims.generateFrameNumbers(key, { start: a.anims.walk[0], end: a.anims.walk[1] }), frameRate: 12, repeat: -1 });
    if (a.anims.idle && s.textures.exists(key) && !s.anims.exists('idle_' + id))     // standing still: a slow breath (skins that have one)
      s.anims.create({ key: 'idle_' + id, frames: s.anims.generateFrameNumbers(key, { start: a.anims.idle[0], end: a.anims.idle[1] }), frameRate: 3, repeat: -1 });
    const td = a.td, tk = 'herotd_' + id;                            // maze: the top-down sheet, one walk per direction (walktd_<id>_<dir>)
    if (td && !s.textures.exists(tk) && imgs['td_' + id] && imgs['td_' + id].complete) {
      s.textures.addSpriteSheet(tk, imgs['td_' + id], { frameWidth: td.fw, frameHeight: td.fh });
      s.textures.get(tk).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    if (s.textures.exists(tk)) TD_DIRS.forEach((d, n) => {
      if (!s.anims.exists('walktd_' + id + '_' + d)) s.anims.create({ key: 'walktd_' + id + '_' + d, frames: s.anims.generateFrameNumbers(tk, { start: n * td.per + 1, end: n * td.per + td.per - 1 }), frameRate: 12, repeat: -1 });
    });
  });
}
export const heroScale = id => HERO_H / HERO_ART[id].still;     // sheet pixels -> screen pixels
export const heroArt = id => HERO_ART[id];
export const heroTd = id => HERO_ART[id] && HERO_ART[id].td;      // the maze art, if this skin has it
const TD_FIT = { blob: .78 };                                     // skins as wide as they are tall look bigger at the same height
export const tdH = id => TD_H * (TD_FIT[id] || 1);               // the skin's on-screen height in a maze
export const heroTdScale = id => tdH(id) / HERO_ART[id].td.still;
