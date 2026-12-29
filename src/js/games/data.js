import { shared } from '../store/state.js';
import { HERO_H, heroArt, heroTd, TD_H } from './heroes.js';
import { isMat, matSrc } from './materials.js';
import { ballSrc, springSvg } from './platformer/interactables.js';

/* ---- right-click / long-press menu: add walls, floors and springs ---- */
export const SKINS = [                                                                  // character skins (sprites in heroes.js); saved as the index, so new ones go at the end. The Boy and Girl are Fruit Drop's characters
  { label: 'Boy', id: 'boy' },
  { label: 'Girl', id: 'girl' },                                                        // 1 and 2 were Knight and Blob until 2026-12-29: levels saved with them show the Girl
  { label: 'Girl (medium)', id: 'girl_medium' },
  { label: 'Boy (medium)', id: 'boy_medium' },                                          // the same skin tones as in Fruit Drop (scripts/make-hero-kids.py)
  { label: 'Boy (dark)', id: 'boy_dark' },
  { label: 'Girl (dark)', id: 'girl_dark' }
];
export const SKIN_MENU = [0, 3, 4, 1, 2, 5];                                           // the Skin menu's order: the Boys, then the Girls (SKINS stays in saved-index order)
export const ADDABLE = [
  ['player', 'Player', '<rect x="7" y="3" width="10" height="13" rx="4"/><path d="M9 20h6"/>'],
  ['geometry', 'Geometry', '<rect x="3" y="13" width="18" height="6" rx="1"/><rect x="8" y="3" width="4" height="10" rx="1"/>'],   // walls and floors live in here
  ['liquid', 'Liquids', '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'],
  ['interactable', 'Interactables', '<path d="M7 21h10M9 5h6M9 17l6-2-6-2 6-2-6-2"/>'],
  ['objective', 'Objectives', '<path d="M6 21V4M6 5h11l-2.5 4 2.5 4H6"/>'],
  ['enemy', 'Enemies', '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/><circle cx="12" cy="12" r="4.5"/>']
];
export const ENEMY_SKINS = {                                                            // free skins first, then two premium ones per type
  jump: [{ label: 'Slime', body: '#4caf6a', dark: '#2e7d4a' }, { label: 'Frost', body: '#5bc0eb', dark: '#2f8fb8' }, { label: 'Sunny', body: '#f5c542', dark: '#c9962a', acc: 'cyclops' },
    { label: 'Lava', body: '#ff7a30', dark: '#b8481a', acc: 'horns', premium: true }, { label: 'Royal', body: '#9b6bd6', dark: '#5e3d99', acc: 'crown', premium: true }],
  walk: [{ label: 'Grump', body: '#e0457b', dark: '#a02b57' }, { label: 'Brute', body: '#e67e22', dark: '#a85a10', acc: 'horns' }, { label: 'Zombie', body: '#7fa653', dark: '#4d6b30', acc: 'cyclops' },
    { label: 'Robo', body: '#aab4c4', dark: '#6b7587', acc: 'antenna', premium: true }, { label: 'Royal', body: '#f5c542', dark: '#b8860b', acc: 'crown', premium: true }],
  static: [{ label: 'Spikes', body: '#4a5568', dark: '#2d3748', core: '#ff6b6b' }, { label: 'Frost', body: '#8fd3f4', dark: '#4a8fb0', core: '#ffffff' }, { label: 'Lava', body: '#e0622d', dark: '#7a2d10', core: '#ffd23f' },
    { label: 'Gold', body: '#d4a017', dark: '#8a6a0b', core: '#ffffff', premium: true }, { label: 'Void', body: '#6b4aa3', dark: '#1b1230', core: '#e0457b', premium: true }]
};
export const enemySkin = (type, i) => { const l = ENEMY_SKINS[type] || ENEMY_SKINS.walk, k = l[i]; return k || l[0]; };   // premium ones too: only the creator's menus lock them, anyone can play a level that has them
export function enemyArt(type, k) {                                                     // enemy as SVG in the same 40x40 space as the in-game texture
  if (type === 'static') {
    return `<g fill="${k.body}">${Array.from({ length: 8 }, (_, i) => `<polygon points="20,1 15,11 25,11" transform="rotate(${i * 45} 20 20)"/>`).join('')}</g><circle cx="20" cy="20" r="11" fill="${k.dark}"/><circle cx="20" cy="20" r="4" fill="${k.core}"/>`;
  }
  const w = type === 'walk', top = w ? 3 : 6, h = w ? 30 : 28;
  let g = w ? `<rect x="7" y="31" width="10" height="8" rx="3" fill="${k.dark}"/><rect x="23" y="31" width="10" height="8" rx="3" fill="${k.dark}"/>` : `<rect x="8" y="32" width="8" height="6" fill="${k.dark}"/><rect x="24" y="32" width="8" height="6" fill="${k.dark}"/>`;
  if (k.acc === 'horns') g += `<polygon points="6,${top + 6} 11,0 17,${top + 4}" fill="${k.dark}"/><polygon points="34,${top + 6} 29,0 23,${top + 4}" fill="${k.dark}"/>`;
  if (k.acc === 'antenna') g += `<rect x="19" y="1" width="2.4" height="${top + 4}" fill="${k.dark}"/><circle cx="20.2" cy="2.5" r="3" fill="#e0457b"/>`;
  g += `<rect x="${w ? 3 : 4}" y="${top}" width="${w ? 34 : 32}" height="${h}" rx="12" fill="${k.body}"/>`;
  if (k.acc === 'crown') g += `<polygon points="9,${top + 3} 10,0 15,${top - 1} 20,-2 25,${top - 1} 30,0 31,${top + 3}" fill="#f5c542" stroke="#b8860b" stroke-width="1"/>`;
  if (k.acc === 'cyclops') g += `<circle cx="20" cy="17" r="8.5" fill="#fff"/><circle cx="21" cy="18" r="4" fill="#1b1500"/>`;
  else g += `<circle cx="14" cy="${w ? 16 : 18}" r="6" fill="#fff"/><circle cx="26" cy="${w ? 16 : 18}" r="6" fill="#fff"/><circle cx="15" cy="${w ? 17 : 19}" r="3" fill="#1b1500"/><circle cx="27" cy="${w ? 17 : 19}" r="3" fill="#1b1500"/>`;
  if (w) g += '<path d="M7 7l11 4M33 7L22 11" stroke="#1b1500" stroke-width="3" stroke-linecap="round" fill="none"/>';
  return g;
}
export function drawEnemy(g, type, k) {                                                 // the same art, drawn into a Phaser texture
  const c = h => parseInt(h.slice(1), 16);
  if (type === 'static') {
    g.fillStyle(c(k.body), 1);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, co = Math.cos(a), si = Math.sin(a); g.fillTriangle(20 + co * 19, 20 + si * 19, 20 + co * 9 - si * 5, 20 + si * 9 + co * 5, 20 + co * 9 + si * 5, 20 + si * 9 - co * 5); }
    g.fillStyle(c(k.dark), 1); g.fillCircle(20, 20, 11); g.fillStyle(c(k.core), 1); g.fillCircle(20, 20, 4); return;
  }
  const w = type === 'walk', top = w ? 3 : 6, h = w ? 30 : 28;
  g.fillStyle(c(k.dark), 1);
  if (w) { g.fillRoundedRect(7, 31, 10, 8, 3); g.fillRoundedRect(23, 31, 10, 8, 3); } else { g.fillRect(8, 32, 8, 6); g.fillRect(24, 32, 8, 6); }
  if (k.acc === 'horns') { g.fillTriangle(6, top + 6, 11, 0, 17, top + 4); g.fillTriangle(34, top + 6, 29, 0, 23, top + 4); }
  if (k.acc === 'antenna') { g.fillRect(19, 1, 2.4, top + 4); g.fillStyle(0xe0457b, 1); g.fillCircle(20.2, 3, 3); }
  g.fillStyle(c(k.body), 1); g.fillRoundedRect(w ? 3 : 4, top, w ? 34 : 32, h, 12);
  if (k.acc === 'crown') {                                                              // (kept inside the 40 x 40 texture)
    const pts = [[9, top + 3], [10, 1], [15, top - 1], [20, .5], [25, top - 1], [30, 1], [31, top + 3]].map(([x, y]) => ({ x, y }));
    g.fillStyle(0xf5c542, 1); g.fillPoints(pts, true); g.lineStyle(1, 0xb8860b, 1); g.strokePoints(pts, true);
  }
  if (k.acc === 'cyclops') { g.fillStyle(0xffffff, 1); g.fillCircle(20, 17, 8.5); g.fillStyle(0x1b1500, 1); g.fillCircle(21, 18, 4); }
  else { const ey = w ? 16 : 18; g.fillStyle(0xffffff, 1); g.fillCircle(14, ey, 6); g.fillCircle(26, ey, 6); g.fillStyle(0x1b1500, 1); g.fillCircle(15, ey + 1, 3); g.fillCircle(27, ey + 1, 3); }
  if (w) { g.lineStyle(3, 0x1b1500, 1); g.lineBetween(7, 7, 18, 11); g.lineBetween(33, 7, 22, 11); }
}
export const MAZE_ENEMIES = [{ label: 'Spikes', type: 'static' }, { label: 'Patrol \u2194', type: 'walk', axis: 'x' }, { label: 'Patrol \u2195', type: 'walk', axis: 'y' }];   // maze: spikes, and two kinds of mover
export const ENEMIES = [{ label: 'Jumping', type: 'jump' }, { label: 'Walking', type: 'walk' }, { label: 'Static', type: 'static' }];
export const COLLECTS = [                                                               // collectable types: one drawing spec feeds the menus, thumbnails and the game textures (28x28 box)
  { key: 'coin', label: 'Coin', layers: [{ c: [14, 14, 14], fill: '#b8860b' }, { c: [14, 14, 11.5], fill: '#f5c542' }, { c: [14, 14, 6.5], stroke: '#fff3b0', sw: 2.5 }] },
  { key: 'star', label: 'Star', layers: [{ p: [[14, 1], [17.4, 10], [27, 10.4], [19.4, 16.3], [22, 26], [14, 20.6], [6, 26], [8.6, 16.3], [1, 10.4], [10.6, 10]], fill: '#ffd23f', stroke: '#b8860b', sw: 2 }] },
  { key: 'gem', label: 'Gem', layers: [{ p: [[14, 1], [26, 10], [14, 27], [2, 10]], fill: '#4cc9f0', stroke: '#1d7fa5', sw: 2 }, { p: [[2, 10], [26, 10]], stroke: '#e8faff', sw: 1.5, open: true }, { p: [[9, 10], [14, 1], [19, 10], [14, 27]], stroke: '#e8faff', sw: 1, open: true }] },
  { key: 'ruby', label: 'Ruby', premium: true, layers: [{ p: [[14, 1], [26, 10], [14, 27], [2, 10]], fill: '#e0457b', stroke: '#8f1f4d', sw: 2 }, { p: [[2, 10], [26, 10]], stroke: '#ffd0e0', sw: 1.5, open: true }, { p: [[9, 10], [14, 1], [19, 10], [14, 27]], stroke: '#ffd0e0', sw: 1, open: true }] },
  { key: 'crown', label: 'Crown', premium: true, layers: [{ p: [[3, 23], [3, 9], [9, 15], [14, 4], [19, 15], [25, 9], [25, 23]], fill: '#f5c542', stroke: '#b8860b', sw: 2 }, { c: [14, 16, 2.5], fill: '#e0457b' }, { c: [8, 19, 1.8], fill: '#4cc9f0' }, { c: [20, 19, 1.8], fill: '#4cc9f0' }] }
];
COLLECTS.forEach(c => { c.pts = 100; });                                         // every type is worth the same by default; each placed one can be changed in Properties
export const collectOf = k => COLLECTS.find(c => c.key === k) || COLLECTS[0];
export const collectArt = k => collectOf(k).layers.map(l => {                          // SVG markup in the 28x28 box
  const f = l.fill ? `fill="${l.fill}"` : 'fill="none"', s = l.stroke ? ` stroke="${l.stroke}" stroke-width="${l.sw}" stroke-linejoin="round"` : '';
  return l.c ? `<circle cx="${l.c[0]}" cy="${l.c[1]}" r="${l.c[2]}" ${f}${s}/>` : `<${l.open ? 'polyline' : 'polygon'} points="${l.p.map(q => q.join(',')).join(' ')}" ${f}${s}/>`;
}).join('');
const arcPts = (cx, cy, r, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [+(cx + r * Math.cos(a)).toFixed(2), +(cy + r * Math.sin(a)).toFixed(2)]; });
const pent = (cx, cy, r, rot = -90) => Array.from({ length: 5 }, (_, i) => { const a = (rot + i * 72) * Math.PI / 180; return [+(cx + r * Math.cos(a)).toFixed(2), +(cy + r * Math.sin(a)).toFixed(2)]; });
export const BALLS = [                                                                  // ball types: drawing (28x28 box) + physical feel. d = diameter in px, rest = bounciness, dens = weight
  { key: 'soccer', label: 'Soccer ball', d: 32, rest: .65, dens: .0015, layers: [{ c: [14, 14, 13], fill: '#ffffff', stroke: '#2a2a2a', sw: 1.5 }, { p: pent(14, 14, 4.6), fill: '#222222' },
    ...pent(14, 14, 4.6).map((q, i) => ({ p: [q, pent(14, 14, 9.2)[i]], stroke: '#222222', sw: 1.2, open: true })), ...pent(14, 14, 10.2, -54).map(q => ({ p: pent(q[0], q[1], 2.3, -90), fill: '#222222' }))] },
  { key: 'basketball', label: 'Basketball', d: 38, rest: .8, dens: .0014, layers: [{ c: [14, 14, 13], fill: '#e8772e', stroke: '#7a3510', sw: 1.5 }, { p: [[14, 1.5], [14, 26.5]], stroke: '#5a2a0c', sw: 1.4, open: true },
    { p: [[1.5, 14], [26.5, 14]], stroke: '#5a2a0c', sw: 1.4, open: true }, { p: arcPts(-4, 14, 13, -46, 46), stroke: '#5a2a0c', sw: 1.4, open: true }, { p: arcPts(32, 14, 13, 134, 226), stroke: '#5a2a0c', sw: 1.4, open: true }] },
  { key: 'baseball', label: 'Baseball', d: 20, rest: .45, dens: .003, layers: [{ c: [14, 14, 13], fill: '#fafafa', stroke: '#8a8a8a', sw: 1.3 }, { p: arcPts(-3, 14, 12.5, -49, 49), stroke: '#d6342c', sw: 1.6, open: true }, { p: arcPts(31, 14, 12.5, 131, 229), stroke: '#d6342c', sw: 1.6, open: true }] },
  { key: 'bowling', label: 'Bowling ball', d: 28, rest: .1, dens: .008, premium: true, layers: [{ c: [14, 14, 13], fill: '#1d2a6b', stroke: '#0b1238', sw: 1.5 }, { c: [11.5, 9, 1.8], fill: '#050816' }, { c: [16.5, 9, 1.8], fill: '#050816' }, { c: [14, 13.5, 1.8], fill: '#050816' }, { p: arcPts(14, 14, 10, 195, 262), stroke: '#8d9bff', sw: 1.6, open: true }] },
  { key: 'tennis', label: 'Tennis ball', d: 18, rest: .72, dens: .0025, premium: true, layers: [{ c: [14, 14, 13], fill: '#c8e61a', stroke: '#8aa30c', sw: 1.3 }, { p: arcPts(-3, 14, 12.5, -49, 49), stroke: '#ffffff', sw: 1.9, open: true }, { p: arcPts(31, 14, 12.5, 131, 229), stroke: '#ffffff', sw: 1.9, open: true }] }
];
export const ballOf = k => BALLS.find(b => b.key === k) || BALLS[0];
export const ballArt = k => `<image href="${ballSrc(ballOf(k).key)}" width="28" height="28"/>`;   // PixelLab sprite (interactables.js) in the 28x28 box
export const collectHud = by => by.map(c => `<span class="ci"><svg viewBox="0 0 28 28" aria-label="${collectOf(c.k).label}">${collectArt(c.k)}</svg>${c.got} / ${c.total}</span>`).join('');   // one icon + counter per collectable type in the level (static trusted markup)
export const OBJECTIVES = [{ label: 'Collectable', kind: 'collectable' }, { label: 'Finish line', kind: 'finish' }];
// pop-out chain: kind -> size (short/medium/tall) -> material. Springs only pick a direction.
const SIZES = {
  floor: [['Short', 90], ['Medium', 160], ['Long', 280]],
  wall: [['Short', 80], ['Medium', 140], ['Tall', 240]],
  triangle: [['Small', 80], ['Medium', 140], ['Large', 220]],
  liquid: [['Small', 120], ['Medium', 200], ['Large', 320]]                       // pool widths
};
export const liquidH = w => Math.round(w * .6);
export const mazeNow = () => shared.scrollMode === 'maze';
const MAZE_SIZES = [['Small 1\u00d71', 40], ['Medium 2\u00d72', 80], ['Large 3\u00d73', 120]];   // maze sizes count grid cells
export const sizesOf = kind => mazeNow() && kind !== 'floor' ? MAZE_SIZES : SIZES[kind];
export const LIQUIDS = [{ label: 'Water', tex: 'water' }, { label: 'Slime', tex: 'slime' }, { label: 'Oil', tex: 'oil', premium: true }];
export const LQ = {                                                                     // how each liquid slows things: sink = max fall speed px/s, spd = walk speed, jmp = jump strength, dmp/vd = damping for loose objects
  water: { sink: 90, spd: .7, jmp: .6, dmp: .95, vd: .9, a: .55, crest: 0xe6f6ff, rate: 1 },
  slime: { sink: 40, spd: .45, jmp: .5, dmp: .88, vd: .8, a: .72, crest: 0xe2ffc9, rate: .55 },
  oil: { sink: 28, spd: .35, jmp: .5, dmp: .84, vd: .75, a: .74, crest: 0xb9a3e0, rate: .4 }   // the thickest one
};
export const triH = w => Math.round(w * .6);                                           // triangle height from its width
export const MATS = {                                                                   // look only: every material collides the same
  floor: [{ label: 'Grass', tex: 'dirt', grass: true }, { label: 'Dirt', tex: 'dirt' }, { label: 'Stone', tex: 'stone' }, { label: 'Sand', tex: 'sand' }, { label: 'Ice', tex: 'ice' },
    { label: 'Gold', tex: 'gold', premium: true }, { label: 'Lava', tex: 'lava', premium: true }],
  wall: [{ label: 'Stone', tex: 'stone' }, { label: 'Dirt', tex: 'dirt' }, { label: 'Wood', tex: 'wood' }, { label: 'Brick', tex: 'brick' }, { label: 'Ice', tex: 'ice' },
    { label: 'Marble', tex: 'marble', premium: true }, { label: 'Neon', tex: 'neon', premium: true }]
};
MATS.triangle = [{ label: 'Grass', tex: 'dirt', grass: true }, { label: 'Dirt', tex: 'dirt' }, { label: 'Stone', tex: 'stone' }, { label: 'Sand', tex: 'sand' }, { label: 'Ice', tex: 'ice' },
  { label: 'Wood', tex: 'wood' }, { label: 'Brick', tex: 'brick' }, { label: 'Gold', tex: 'gold', premium: true }, { label: 'Lava', tex: 'lava', premium: true },
  { label: 'Marble', tex: 'marble', premium: true }, { label: 'Neon', tex: 'neon', premium: true }];                  // everything walls and floors offer
export const SPRING_DIRS = [{ label: 'Up', rot: 0 }, { label: 'Right', rot: 1 }, { label: 'Left', rot: 3 }, { label: 'Down', rot: 2 }];
// in-game-looking previews (same colours as the textures drawn in createScene)
export const PV = { dirt: '#8b5a2b', stone: '#7b8394', grass: '#5bbf6a', sand: '#e3c77a', ice: '#9fdcf0', wood: '#a0703a', brick: '#b5523b', gold: '#f5c542', lava: '#e0562b', marble: '#e8e8f0', neon: '#39e6c4', water: '#3fa7ff', slime: '#6fd04a', oil: '#2b2433' };
let pmN = 0;
export function matFill(tex, sz = 10) {                                                 // an SVG fill with a material's tile repeated every sz units: {defs, fill}
  if (!isMat(tex)) return { defs: '', fill: PV[tex] || PV.dirt };
  const id = 'pm' + (++pmN);
  return { defs: `<defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="${sz}" height="${sz}"><image href="${matSrc(tex)}" width="${sz}" height="${sz}"/></pattern></defs>`, fill: `url(#${id})` };
}
export function skinSvg(k, cx, cy, sc, top) {                                           // character skin as SVG, centred on cx,cy at the size of a 40 x 48 body times sc (feet on its bottom edge)
  const t = top && heroTd((k && k.id) || 'boy');                                  // top: the maze (top-down) still, its cell point on cx,cy
  if (t) { const z = TD_H * sc / t.still, w = t.fw * z, h = t.fh * z; return `<image href="${t.idle}" x="${(cx - t.ox * w).toFixed(1)}" y="${(cy - t.oy * h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/>`; }
  const a = heroArt((k && k.id) || 'boy'), z = HERO_H / 48 * 48 * sc / a.still, w = a.fw * z, h = a.fh * z;
  return `<image href="${a.idle}" x="${(cx - w / 2).toFixed(1)}" y="${(cy + 24 * sc - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/>`;
}
export function pvIcon(kind, o) {                                                       // preview icon; premium options get a tag on it
  return o.premium ? `<span class="pvw">${preview(kind, o)}<i class="ptag" title="Premium"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2.5" fill="#f5c542"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="#f5c542" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="16" r="1.7" fill="#7a5a00"/></svg></i></span>` : preview(kind, o);
}
export function preview(kind, o) {
  let g;
  if (kind === 'collectable') {
    g = `<g transform="translate(10 2) scale(.9)">${collectArt(o.ctype)}</g>`;
  } else if (kind === 'ball') {
    g = `<g transform="translate(10 2) scale(.9)">${ballArt(o.btype)}</g>`;
  } else if (kind === 'finish' && mazeNow()) {
    g = Array.from({ length: 16 }, (_, i) => `<rect x="${6 + (i % 4) * 5}" y="${6 + (i >> 2) * 5}" width="5" height="5" fill="${(i % 4 + (i >> 2)) % 2 ? '#1b1500' : '#fff'}"/>`).join('');
  } else if (kind === 'finish') {
    g = '<rect x="14" y="3" width="2" height="25" fill="#cfd6e4"/><g>' + [0, 1, 2, 3, 4, 5].map(i => `<rect x="${16 + (i % 3) * 5}" y="${4 + (i / 3 | 0) * 5}" width="5" height="5" fill="${(i + (i / 3 | 0)) % 2 ? '#1b1500' : '#fff'}"/>`).join('') + '</g>';
  } else if (kind === 'enemy') {
    g = `<g transform="translate(22 15) scale(.62) translate(-20 -20)">${enemyArt(o.type, o.sk || enemySkin(o.type, 0))}</g>`;
  } else if (kind === 'player') {
    g = mazeNow() ? skinSvg(o, 22, 19, .55, true) : skinSvg(o, 22, 15, .5);
  } else if (kind === 'spring') {                                                       // the real spring art, turned to face the way it launches
    g = `<g transform="translate(22 15) rotate(${(o.rot || 0) * 90})">${springSvg(-13, -12, 26, 24)}</g>`;
  } else if (kind === 'liquid') {
    g = `<rect x="9" y="8" width="26" height="15" rx="2" fill="${PV[o.tex] || PV.water}" fill-opacity=".8"/><path d="M9 11q3.2-3 6.5 0t6.5 0 6.5 0 6.5 0" fill="none" stroke="#d9f0ff" stroke-width="1.6"/>`;
  } else if (kind === 'wall') {
    const len = Math.min(28, Math.round(o.w * .11));
    const m = matFill(o.tex);
    g = `${m.defs}<rect x="16" y="${15 - len / 2}" width="12" height="${len}" rx="1" fill="${m.fill}"/>`;
  } else if (kind === 'triangle') {
    const l = Math.min(34, Math.round(o.w * .15) + 6), a = 22 - l / 2, b = 22 + l / 2, top = 22 - l * .6;
    const px = o.flip ? a : b, qx = o.flip ? b : a;                              // flipped: the tall side is on the left
    const m = matFill(o.tex), gr = matFill('grass', 6);
    g = `${m.defs}${o.grass ? gr.defs : ''}<polygon points="${a},22 ${b},22 ${px},${top}" fill="${m.fill}"/>` + (o.grass ? `<line x1="${qx}" y1="22" x2="${px}" y2="${top}" stroke="${gr.fill}" stroke-width="3"/>` : '');
  } else {
    const len = Math.min(42, Math.round(o.w * .15)), x = 22 - len / 2;
    const m = matFill(o.tex), gr = matFill('grass', 6);
    g = `${m.defs}${o.grass ? gr.defs : ''}<rect x="${x}" y="11" width="${len}" height="8" rx="1" fill="${m.fill}"/>` + (o.grass ? `<rect x="${x}" y="11" width="${len}" height="3" rx="1" fill="${gr.fill}"/>` : '');
  }
  return `<svg class="pv" viewBox="0 0 44 30">${g}</svg>`;
}
