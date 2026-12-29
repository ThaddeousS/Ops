// Character skins drawn with ComfyUI (art in assets/heroes, built into heroes-data.js by scripts/make-heroes.js).
// Each skin is a sprite sheet: frame 0 standing still, frames 1-8 a walk cycle facing right (mirrored for left), and for
// skins that have them an idle cycle (HERO_ART[id].anims.idle, animation idle_<id>) and jump frames (.anims.jump, rising to falling: 2 or 4).
// Mazes use a second, top-down sheet per skin (HERO_ART[id].td): for each of TD_DIRS a still, an 8-frame walk and, for some, an idle cycle (td.per: frames per direction).
import { HERO_ART } from './heroes-data.js';
import { loadPics } from './art.js';

export const HERO_H = 56;                                         // on-screen height of the standing figure in a platformer (the body is 48 tall)
export const TD_H = 46;                                           // on-screen height of the top-down figure in a maze (a cell is 40)
export const TD_DIRS = ['south', 'east', 'north', 'west'];       // the top-down sheet's direction order
const imgs = {};
// loads the sheets; loadPhaser waits for it, so createScene can use them at once. need: only these skins ({ skins: [id],
// td: true for the top-down sheets instead of the side views); without it all of them (the editor)
export const heroesReady = need => loadPics(Object.entries(HERO_ART).flatMap(([id, a]) => (!need ? [[id, a.sheet], a.td && ['td_' + id, a.td.sheet]]
  : !need.skins.includes(id) ? [] : [need.td && a.td ? ['td_' + id, a.td.sheet] : [id, a.sheet]]).filter(Boolean)), imgs);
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
      s.anims.create({ key: 'idle_' + id, frames: s.anims.generateFrameNumbers(key, { start: a.anims.idle[0], end: a.anims.idle[1] }), frameRate: a.anims.idle[1] - a.anims.idle[0] > 3 ? 5 : 3, repeat: -1 });
    const td = a.td, tk = 'herotd_' + id;                            // maze: the top-down sheet, one walk per direction (walktd_<id>_<dir>)
    if (td && !s.textures.exists(tk) && imgs['td_' + id] && imgs['td_' + id].complete) {
      s.textures.addSpriteSheet(tk, imgs['td_' + id], { frameWidth: td.fw, frameHeight: td.fh });
      s.textures.get(tk).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    if (s.textures.exists(tk)) TD_DIRS.forEach((d, n) => {
      if (!s.anims.exists('walktd_' + id + '_' + d)) s.anims.create({ key: 'walktd_' + id + '_' + d, frames: s.anims.generateFrameNumbers(tk, { start: n * td.per + 1, end: n * td.per + 8 }), frameRate: 12, repeat: -1 });
      if (td.per > 9 && !s.anims.exists('idletd_' + id + '_' + d)) s.anims.create({ key: 'idletd_' + id + '_' + d, frames: s.anims.generateFrameNumbers(tk, { start: n * td.per + 9, end: n * td.per + td.per - 1 }), frameRate: 3, repeat: -1 });
    });
  });
}
export const heroScale = id => HERO_H / HERO_ART[id].still;     // sheet pixels -> screen pixels
export const heroArt = id => HERO_ART[id];
export const heroTd = id => HERO_ART[id] && HERO_ART[id].td;      // the maze art, if this skin has it
export const heroTdScale = id => TD_H / HERO_ART[id].td.still;
