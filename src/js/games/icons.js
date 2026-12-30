// The icon of a feed game, made from the game's own art and settings (its target's colour, its blocks, its picture, its
// character...): the feed card's start screen, the home tiles, the score lists and the recorded runs. Every icon is a
// 40 x 40 SVG with no background, so it sits on the game's card colours. Built from tables and tidied records only.
import { gico } from '../feed.js';
import { SKINS, collectArt, skinSvg } from './data.js';
import { isMat, matSrc } from './materials.js';
import { picOf, picturedSvg } from './pictured/engine.js';
import { FACES, faceImg, faceSvg, tidyMatch } from './match/engine.js';
import { blockColour, blockImg, paletteOf, tidyStack } from './stack/engine.js';
import { kindCol as tgCol, kindImg as tgImg, colourOf, targetIconSvg, tidyTarget } from './target/engine.js';
import { balloonIconSvg, kindCol as blCol, kindImg as blImg, tidyBalloon } from './balloon/engine.js';
import { laneCol, laneImg, noteIconSvg, tidyNoteDrop } from './notedrop/engine.js';
import { matOf as dcMat, tidyDropCatch, usedImgs } from './dropcatch/engine.js';
import { kindImg as arImg, targetIcon, tidyArchery } from './archery/engine.js';
import { ARCHERY_ART } from './archery/archery-data.js';
import { brickIcon, colImg, tidyBricks } from './bricks/engine.js';
import { COL_IDS } from './bricks/logic.js';
import { vehicleIcon } from './parking/engine.js';
import { tidyParking } from './parking/logic.js';
import { pieceSvg, texSvg } from './pipes/engine.js';
import { PARKING_ART } from './parking/parking-data.js';
import { cardSvg, tidyPairs } from './pairs/engine.js';
import { basketSvg, fruitIcon, kindImg as fdImg, tidyFruit } from './fruitdrop/engine.js';
import { birdIcon, texIcon, tidyWing, usedImgs as wiImgs } from './wingit/engine.js';
import { stickerSvg, tidyStickers } from './stickers/engine.js';
import { cupIcon, tidyShell } from './shell/engine.js';
import { cupsIcon, tidyCups } from './cupcount/engine.js';
import { digIcon, tidyDig } from './digdown/engine.js';
import { recallIcon, tidyRecall } from './recall/engine.js';
import { ghostsIcon } from './ghosts/engine.js';
import { copycatSvg } from './copycat/engine.js';
import { matOf as slMat, tidySling } from './sling/engine.js';
import { SLING_ART } from './sling/sling-data.js';

// one of the engines' SVGs placed inside an icon
const put = (svg, x, y, w, h, turn = 0) => `<g${turn ? ` transform="rotate(${turn} ${x + w / 2} ${y + h / 2})"` : ''}>${svg.replace('<svg ', `<svg x="${x}" y="${y}" width="${w}" height="${h}" `)}</g>`;
// a square block of a material's tile, or of a picture
const block = (x, y, s, src, rim, turn = 0) => `<g${turn ? ` transform="rotate(${turn} ${x + s / 2} ${y + s / 2})"` : ''}><image href="${src}" x="${x}" y="${y}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid slice"/><rect x="${x}" y="${y}" width="${s}" height="${s}" rx=".8" fill="none" stroke="${rim}" stroke-width="1.2"/></g>`;
const strip = (id, src, x, y, w, h, t = 10) => `<defs><pattern id="${id}" patternUnits="userSpaceOnUse" x="${x}" y="${y}" width="${t}" height="${t}"><image href="${src}" width="${t}" height="${t}"/></pattern></defs><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${id})"/>`;
const checks = (x, y, s, n) => Array.from({ length: n * n }, (_, i) => `<rect x="${x + (i % n) * s}" y="${y + (i / n | 0) * s}" width="${s}" height="${s}" fill="${(i % n + (i / n | 0)) % 2 ? '#1b1500' : '#fff'}"/>`).join('');
const copy = r => ({ ...r, level: (r.level || []).slice() });
const skinOf = r => { const k = SKINS[r.player && r.player.skin]; return k || SKINS[0]; };
// the material a level uses most, for the kinds given
const topMat = (r, kinds, def) => {
  const n = {}; (r.level || []).forEach(o => { if (kinds.includes(o.kind) && isMat(o.tex)) n[o.tex] = (n[o.tex] || 0) + 1; });
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || def;
};

const ICONS = {
  target(rec) {                                                                  // the target to tap, a wrong one behind it
    const r = tidyTarget(rec);
    return put(targetIconSvg(tgCol(r, 1), tgImg(r, 1)), 21, 0, 19, 19) + put(targetIconSvg(tgCol(r, 0), tgImg(r, 0)), 0, 7, 33, 33);
  },
  balloon(rec) {                                                                 // the balloon to pop, a wrong one behind it
    const r = tidyBalloon(rec);
    return put(balloonIconSvg(blCol(r, 1), blImg(r, 1)), 19, 1, 21, 21, 12) + put(balloonIconSvg(blCol(r, 0), blImg(r, 0)), 0, 3, 37, 37, -6);
  },
  archery(rec) {                                                                 // the target, and the bow with an arrow ready, aimed at it
    const r = tidyArchery(rec), b = ARCHERY_ART.bow, w = 42, h = w * b.h / b.w, x = -1, y = 17, p = [x + .012 * w, y + .035 * h], q = [x + .985 * w, y + .925 * h];
    const lean = Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI;           // the picture's bow is tilted: level it
    return put(targetIcon(colourOf(r.good), arImg(r, 0)), 6, 0, 28, 28) + `<g transform="rotate(${-lean.toFixed(1)} 20 ${y + h / 2})">` +
      `<path d="M${p}L${q}" stroke="#f5efe0" stroke-width=".8"/><image href="${b.src}" x="${x}" y="${y}" width="${w}" height="${h}"/></g>` +
      '<path d="M20 38V17" stroke="#d9a55f" stroke-width="1.5"/><path d="M20 12.5L22.4 18H17.6Z" fill="#e5e9f0" stroke="#475569" stroke-width=".5"/><path d="M20 33L23 35.4V40L20 37.6L17 40V35.4Z" fill="#ef4444"/>';
  },
  bricks(rec) {                                                                  // bricks in the wall's colours, the ball and the paddle
    const r = tidyBricks(copy(rec)), used = COL_IDS.filter(id => r.level.some(o => o.col === id)), cols = used.length ? used : [r.col];
    const at = (i, x, y) => { const id = cols[i % cols.length]; return put(brickIcon(colourOf(id), colImg(r, COL_IDS.indexOf(id))), x, y, 20, 14); };
    return at(0, 0, 0) + at(1, 20, 0) + at(2, 0, 11) + '<circle cx="27" cy="25" r="3.6" fill="#fff"/><rect x="8" y="33" width="26" height="5.4" rx="2.7" fill="#ffd23f" stroke="#a16207" stroke-width=".8"/>';
  },
  dropcatch(rec) {                                                               // the catcher with blocks in it, one more falling
    const r = tidyDropCatch(rec), m = dcMat(r.mat), pics = usedImgs(r), at = (i, x, y, t) => block(x, y, 11, pics.length ? picOf(pics[i % pics.length]).src : matSrc(m.id), pics.length ? m.c : m.d, t);
    return at(0, 8.5, 23.5) + at(1, 20.5, 23.5) + at(2, 15, 1.5, 14) +
      '<path d="M2 25V38.5H38V25H33.6V34.6H6.4V25Z" fill="#ffd23f" stroke="#b07800" stroke-width="1.2" stroke-linejoin="round"/>';
  },
  notedrop(rec) {                                                                // three lanes: their keys and a note above each
    const r = tidyNoteDrop(rec);
    return [[0, 13], [1, 2], [2, 9]].map(([k, y], i) => {
      const c = laneCol(r, k), x = 1 + i * 13;
      return put(noteIconSvg(c, laneImg(r, k)), x - .5, y, 13, 13) + `<rect x="${x}" y="28" width="12" height="12" rx="2" fill="${c.c}"/><rect x="${x}" y="28" width="12" height="2.6" rx="1.3" fill="#fff" opacity=".4"/>`;
    }).join('');
  },
  stack(rec, id) {                                                               // the top of a tower in the game's colours, the next block above it
    const r = tidyStack(rec), pal = paletteOf(r.colors);
    return [[4, 32, 32], [6, 28, 24], [5, 26, 16], [8, 22, 8]].map(([x, w, y], i) => {
      const im = blockImg(r, i % r.count);
      return im ? `<clipPath id="${id}${i}"><rect x="${x}" y="${y}" width="${w}" height="7.4" rx="1.4"/></clipPath><image href="${picOf(im).src}" x="${x}" y="${y}" width="${w}" height="7.4" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id}${i})"/>`
        : `<rect x="${x}" y="${y}" width="${w}" height="7.4" rx="1.4" fill="${blockColour(pal, i, r.count)}"/>`;
    }).join('') + '<rect x="17" y="0" width="21" height="7.4" rx="1.4" fill="#fff"/>';
  },
  match(rec) {                                                                   // four squares of the board, two on the goal
    const r = tidyMatch(rec), g = FACES.findIndex(f => f.id === r.goal), f = k => faceSvg(FACES[k % r.faces], faceImg(r, k % r.faces));
    return put(f(g), 0, 0, 20, 20) + put(f(g + 1), 20, 0, 20, 20) + put(f(g + 2), 0, 20, 20, 20) + put(f(g), 20, 20, 20, 20);
  },
  pictured: (rec, id) => `<clipPath id="${id}"><rect x="1" y="1" width="38" height="38" rx="6"/></clipPath><g clip-path="url(#${id})">${put(picturedSvg(rec), 1, 1, 38, 38)}</g><rect x="1" y="1" width="38" height="38" rx="6" fill="none" stroke="#fff" stroke-width="1.6"/>`,   // its picture, cracked
  pairs(rec, id) {                                                               // a card face down, its first pair's in front
    const r = tidyPairs(rec);
    return put(cardSvg(r, null, id + 'k'), 0, 1, 25.6, 32, -10) + put(cardSvg(r, 0, id + 'f'), 13, 6, 25.6, 32, 9);
  },
  fruitdrop(rec) {                                                               // the basket with its fruit in it, one more falling
    const r = tidyFruit(copy(rec)), f = () => fruitIcon(r.good, fdImg(r, 0));
    return put(f(), 13, 0, 15, 15, 14) + put(f(), 5, 12, 15, 15, -12) + put(f(), 20, 12, 15, 15, 10) + basketSvg(20, 20, 36);
  },
  wingit(rec) {                                                                  // the bird by an obstacle
    const r = tidyWing(copy(rec));
    return put(texIcon(r.tex, wiImgs(r)[0] || null), 9, 0, 40, 40) + put(birdIcon(r.bird), -1, 7, 27, 27, -10);
  },
  cupcount(rec, id) { return cupsIcon(tidyCups(copy(rec)), id + 'c'); },          // an upright cup with an object over it
  recall(rec, id) { return recallIcon(tidyRecall(copy(rec)), id + 'r'); },       // three of its bricks' colours, stacked
  ghosts() { return ghostsIcon(); },                                             // a ghost in the flashlight's beam
  digdown(rec, id) { return digIcon(tidyDig(copy(rec)), id + 'd'); },             // its character digging down to a treasure
  shell(rec, id) { return cupIcon(tidyShell(copy(rec)), id + 's'); },              // a tipped cup and the object to follow
  stickers(rec, id) {                                                            // its first two stickers
    const r = tidyStickers(copy(rec));
    return put(stickerSvg(r, 1, id + 'b'), 15, 1, 24, 24, 12) + put(stickerSvg(r, 0, id + 'a'), 1, 12, 27, 27, -10);
  },
  copycat: rec => put(copycatSvg(rec, '', false, true), 0, 0, 40, 40),            // its board
  sling(rec) {                                                                   // the slingshot with the ball in it, and two of the blocks
    const r = tidySling(copy(rec)), ms = [...new Set(r.level.map(o => o.m))], m = i => slMat(ms[i % ms.length] || r.mat), h = 36, w = h * SLING_ART.w / SLING_ART.h, y = 4;
    const L = [1 + SLING_ART.tieL[0] * w, y + SLING_ART.tieL[1] * h], R = [1 + SLING_ART.tieR[0] * w, y + SLING_ART.tieR[1] * h], cx = (L[0] + R[0]) / 2, cy = L[1] + 2;
    return block(24, 26, 14, matSrc(m(0).id), m(0).d) + block(24, 12, 14, matSrc(m(1).id), m(1).d) + `<image href="${SLING_ART.src}" x="1" y="${y}" width="${w}" height="${h}"/>` +
      `<path d="M${L.join(' ')}L${cx} ${cy + 2}L${R.join(' ')}" fill="none" stroke="#3b2412" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${cx}" cy="${cy - 1}" r="4" fill="#2b2f3a"/><circle cx="${cx - 1.2}" cy="${cy - 2.4}" r="1.2" fill="#fff" opacity=".35"/>`;
  },
  pipes(rec) {                                                                     // a pipe bending from corner to corner, half full
    const { tex, defs } = texSvg(rec, 'pitex', 12);
    return defs + pieceSvg(5, 2, 2, 18, true, true, tex) + pieceSvg(4, 20, 2, 18, true, true, tex) + pieceSvg(3, 20, 20, 18, true, false, tex) + pieceSvg(1, 2, 20, 18, true, true, tex);
  },
  parking(rec) {                                                                 // the player's red car between two of the parked ones
    const r = tidyParking(copy(rec)), cars = r.level.filter(o => o.kind === 'car'), a = PARKING_ART.hero, h = 36, w = h * a.w / a.h;
    const side = (o, x) => { if (!o) return ''; const v = PARKING_ART[o.t], l = 25, t = l * v.w / v.h; return put(vehicleIcon(o.t, o.col, o.t + x), x - l / 2, 23 - t / 2, l, t, -90); };
    return side(cars[0], 5.5) + side(cars[1], 34.5) + `<image href="${a.src}" x="${20 - w / 2}" y="2" width="${w}" height="${h}"/>`;
  },
  maze(rec, id) {                                                                // its character from above, on the way to the finish, between its walls
    const wall = matSrc(topMat(rec, ['wall'], 'stone'));
    return `<clipPath id="${id}"><rect width="40" height="40" rx="5"/></clipPath><g clip-path="url(#${id})"><rect width="40" height="40" fill="#2a3652"/>${strip(id + 'a', wall, 0, 0, 40, 10)}${strip(id + 'b', wall, 0, 30, 40, 10)}${strip(id + 'c', wall, 0, 10, 10, 30)}${checks(29, 10, 5, 4)}</g>` +
      skinSvg(skinOf(rec), 20, 20, .56, true);
  },
  level(rec, id) {                                                               // a platformer: its character on its ground, the finish flag, one of its collectables
    const lv = rec.level || [], coin = lv.find(o => o.kind === 'collectable'), fin = lv.some(o => o.kind === 'finish'), tex = topMat(rec, ['floor'], 'dirt');
    const grass = lv.some(o => o.kind === 'floor' && !o.plain) || !lv.some(o => o.kind === 'floor');
    return strip(id, matSrc(tex), 1, 31.5, 38, 8.5) + (grass ? strip(id + 'g', matSrc('grass'), 1, 31.5, 38, 2.6) : '') +
      (fin ? '<rect x="25" y="8" width="1.6" height="23.5" fill="#cfd6e4"/>' + checks(26.6, 8, 3, 4) : '') +
      (coin ? `<g transform="translate(${fin ? 28 : 26} ${fin ? 21.5 : 9}) scale(${fin ? .3 : .42})">${collectArt(coin.ctype)}</g>` : '') +
      skinSvg(skinOf(rec), 13, 18.7, .53);
  }
};

let n = 0;
// def: a feed game (GAMES), or null for one that isn't here any more (a plain flag). Ids inside the SVG are made unique
// per icon: the same game shows in several places, and an id in a hidden tab would otherwise win and draw nothing.
export function gameIcon(def) {
  const rec = def && def.rec;
  if (!rec) return gico('flag');
  const u = '-i' + (++n);
  return `<svg class="gi gart" viewBox="0 0 40 40" aria-hidden="true">${(ICONS[rec.mode] || ICONS.level)({ ...rec }, 'gi')}</svg>`
    .replace(/(\bid="|url\(#|href="#)([\w-]+)/g, (_, a, id) => a + id + u);
}
