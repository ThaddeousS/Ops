// The background of the puzzle, memory and reflex games and of mazes: Original (a plain colour gradient, the game's own
// colours) or one of the platformers' backdrops (Farm, Clouds, Mountains, Forest; platformer/backgrounds.js). A record saves the
// choice as `bg`; mazes save it as `back`: each has a `bg` of 'clouds' that was never used. Without one a game looks as it
// always did: for most that is Original; the ones with a painted look of their own (LOOKS) offer it too, and there Original is
// saved as PLAIN. Every engine draws it with scenery(rec), every thumbnail with bgSvg(rec, ...); the creators' Background tab is
// bgSec in puzzshell.js. Ghost Hunt has its own pictures instead (HAUNTED): the same places at Halloween, under the same ids, and
// haunted ones. Sticker Spot has the picture gallery (gallery.js) plus spotScenes.
import { BACKDROPS, PLAIN, sceneSrc, shrunk } from './platformer/backgrounds.js';
import { ARCHERY_ART } from './archery/archery-data.js';
import { SHELL_ART } from './shell/shell-data.js';
import { CUP_ART } from './cupcount/cupcount-data.js';
import { GHOST_SCENES } from './ghosts/ghosts-data.js';
import { matSrc } from './materials.js';
import { loadPic } from './art.js';

// each game's Original: the gradient's colours, top and bottom (the games without a painted look draw it themselves)
const OWN = {
  archery: ['#5b4a8a', '#c9694a'], balloon: ['#141a3a', '#2e4a7a'], bricks: ['#1b1446', '#0d2b52'], copycat: ['#1b1446', '#0f5e73'], cupcount: ['#6fbfe8', '#fff0cf'], digdown: ['#5fb4f0', '#dff3ff'],
  dropcatch: ['#203a6b', '#5fa8d3'], fruitdrop: ['#5fb4f0', '#dff3ff'], ghosts: ['#3b1c6e', '#c2571a'], match: ['#1e2a5a', '#14183a'], maze: ['#3a4a70', '#1b2436'], notedrop: ['#120f2a', '#2a1f4f'], pairs: ['#17635c', '#0c2f3a'], parking: ['#8fd071', '#4f9a3c'],
  pictured: ['#1d1640', '#3b1f5e'], pipes: ['#2b5876', '#1c2f45'], recall: ['#1f6f8b', '#132a4e'], shell: ['#3a1c5e', '#8a4fa8'], sling: ['#5aa9e6', '#bfe6ff'], stack: ['#1a1f4d', '#7b3fa0'], target: ['#10223f', '#0f5f63'], wingit: ['#5fb4f0', '#dff3ff']
};
const svgUri = (w, h, inner) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${inner}</svg>`);
const gradient = ([a, b]) => svgUri(1280, 960, `<defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1280" height="960" fill="url(#a)"/>`);
const squares = (a, b) => svgUri(160, 120, `<rect width="160" height="120" fill="${a}"/><path d="${Array.from({ length: 12 }, (_, i) => i).filter(i => (i % 4 + (i >> 2)) % 2).map(i => `M${i % 4 * 40} ${(i >> 2) * 40}h40v40h-40z`).join('')}" fill="${b}"/>`);
// the painted look of a game, shown while its record has no background set: a backdrop's id, or a look only that game has
const LOOKS = {
  digdown: 'farm', fruitdrop: 'farm', wingit: 'mountains',
  archery: { label: 'Fairground', desc: 'The shooting gallery\u2019s painted wall', src: () => ARCHERY_ART.backdrop.src },
  cupcount: { label: 'Picnic', desc: 'A table out in the sun', src: () => CUP_ART.table.src },
  shell: { label: 'Stage', desc: 'Curtains and warm lights', src: () => SHELL_ART.table.src },
  parking: { label: 'Lawn', desc: 'Freshly mown grass', src: () => matSrc('grass') },
  pipes: { label: 'Brick wall', desc: 'An old cellar wall', src: () => matSrc('brick') },
  maze: { label: 'Tiles', desc: 'A dark checkered floor', src: () => squares('#2a3652', '#31405f') }
};
// Ghost Hunt's pictures. Without a bg it's the first one's
const HAUNTED = [
  { id: 'graveyard', label: 'Graveyard', desc: 'Crooked tombstones under a full moon' }, { id: 'mansion', label: 'Haunted Mansion', desc: 'Someone left the lights on' },
  { id: 'hall', label: 'Mansion Hall', desc: 'Cobwebs, candles and a creaky staircase' }, { id: 'swamp', label: 'Witch\u2019s Swamp', desc: 'A crooked hut and a bubbling cauldron' },
  { id: 'carnival', label: 'Creepy Carnival', desc: 'The rides stopped years ago' }, { id: 'farm', label: 'Spooky Farm', desc: 'The barn, with a field of jack-o\u2019-lanterns' },
  { id: 'clouds', label: 'Spooky Clouds', desc: 'Bats around a harvest moon' }, { id: 'mountains', label: 'Spooky Mountains', desc: 'Dark peaks in green mist' },
  { id: 'forest', label: 'Haunted Forest', desc: 'The trees are watching' }];
const srcOf = (mode, id) => mode === 'ghosts' ? GHOST_SCENES[id] : sceneSrc(id);
// how much darker the picture is drawn, so the pieces and the text on it stay easy to see (none: as it is)
const DIM = { balloon: .12, bricks: .5, copycat: .25, dropcatch: .15, match: .3, maze: .62, notedrop: .55, pairs: .25, pictured: .4, pipes: .2, recall: .25, shell: .2, stack: .15, target: .25 };
export const CHIP = 'rgba(12,16,40,.72)';                          // behind a game's hint text when there's a picture: light on a light picture can't be read
export const dimOf = (mode, id) => id === PLAIN ? 0 : DIM[mode] || 0;

export const bgOf = rec => { const v = rec.mode === 'maze' ? rec.back : rec.bg; if (rec.mode === 'ghosts') return v === PLAIN || HAUNTED.some(b => b.id === v) ? v : HAUNTED[0].id; if (v === LOOKS[rec.mode]) return null; return BACKDROPS.some(b => b.id === v) || (v === PLAIN && LOOKS[rec.mode]) ? v : null; };
export const bgSrcOf = rec => { const id = bgOf(rec); return id === PLAIN ? gradient(OWN[rec.mode]) : srcOf(rec.mode, id); };
export const plainOf = mode => OWN[mode];
// what the Background tab offers for a kind of game: [{ id, label, desc, src }]; id null: what the game shows with none set
export const scenesFor = mode => {
  if (mode === 'ghosts') return [...HAUNTED.map(b => ({ ...b, src: GHOST_SCENES[b.id] })), { id: PLAIN, label: 'Original', desc: 'Plain colours', src: gradient(OWN.ghosts) }];
  const look = LOOKS[mode], id = v => v === look ? null : v;
  return [{ id: look ? PLAIN : null, label: 'Original', desc: 'Plain colours', src: gradient(OWN[mode]) }, ...(look && look.src ? [{ id: null, label: look.label, desc: look.desc, src: look.src() }] : []),
    ...BACKDROPS.map(b => ({ ...b, id: id(b.id), src: sceneSrc(b.id) }))];
};
// Sticker Spot's background is a gallery picture (rec.pic); these two are offered there as well
const spots = [];
export const spotScenes = () => { if (!spots.length) spots.push({ id: PLAIN, name: 'Original', src: gradient(['#5fb4f0', '#dff3ff']) }, { id: 'farmhill', name: 'Farm hill', src: sceneSrc('farm') }); return spots; };
// where a picture is cropped when its box is wider: most stand on the box's bottom edge; the Farm is half grass, so its middle shows
const standsAt = (id, mode) => id === 'farm' || mode === 'ghosts' ? .5 : 1;

// A run's background: { ready, draw(g, x, y, w, h) }. ready: wait for it with the game's other art. draw fills the box with the
// picture (cropped to fit, see standsAt) and returns true, or false when there's none to draw: then the
// game draws its own. The picture is made once per size, so drawing it every frame costs one copy.
export function scenery(rec, dim = dimOf(rec.mode, bgOf(rec))) {
  const id = bgOf(rec); let im = null, c = null, key = '';
  return {
    id, ready: id ? loadPic(bgSrcOf(rec)).then(i => { im = i; }) : Promise.resolve(),
    draw(g, x, y, w, h) {
      if (!im || !(w > 0 && h > 0)) return false;
      const k = g.getTransform().a, cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k)), now = cw + 'x' + ch;
      if (now !== key) {
        key = now; c = document.createElement('canvas'); c.width = cw; c.height = ch;
        const q = c.getContext('2d'), s = Math.max(cw / im.naturalWidth, ch / im.naturalHeight), iw = im.naturalWidth * s, ih = im.naturalHeight * s; q.imageSmoothingQuality = 'high';
        q.drawImage(shrunk(im, ih), (cw - iw) / 2, (ch - ih) * standsAt(id, rec.mode), iw, ih);
        if (dim) { q.fillStyle = `rgba(10,14,36,${dim})`; q.fillRect(0, 0, cw, ch); }
      }
      g.drawImage(c, x, y, w, h); return true;
    }
  };
}
// the same for a thumbnail: SVG for the box, '' when the record has none
export function bgSvg(rec, x, y, w, h, dim = dimOf(rec.mode)) {
  const id = bgOf(rec); if (!id) return ''; if (id === PLAIN) dim = 0;
  return `<image href="${bgSrcOf(rec)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidY${standsAt(id, rec.mode) < 1 ? 'Mid' : 'Max'} slice" pointer-events="none"/>` + (dim ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#0a0e24" fill-opacity="${dim}" pointer-events="none"/>` : '');
}
// for a drawing shown whole (meet) in a box of another shape: the picture reaches past its edges on every side
export const bgAround = (rec, x, y, w, h) => { const W = Math.max(w, h * 1.8), H = Math.max(h, w * .75); return bgSvg(rec, x - (W - w) / 2, y - (H - h) / 2, W, H); };

// The Shell Game and Cup Count stand on a table that's part of a 1024 x 1024 picture with its own scenery behind it. edge: the
// table's far edge in it, a curve from e at both sides to c in the middle. The background goes behind that edge.
export const TABLES = { shell: { c: 442, e: 500, curtain: 78 }, cupcount: { c: 346, e: 405 } };
const edgePath = ({ c, e }, x, y, s) => `M${x} ${y + e * s}Q${x + 512 * s} ${y + (2 * c - e) * s} ${x + 1024 * s} ${y + e * s}`;
export function behindTable(g, scene, table, edge, x, y, s, w) {                  // the table's picture is drawn already, at x, y, s times its size
  const h = y + edge.e * s; if (!scene.id || h <= 0) return;
  const m = edge.curtain;                                                          // the curtains hang down over the table's far corners: cover them with the table beside them
  if (m) for (const side of [0, 1]) { g.save(); g.translate(x + (side ? 1024 : 0) * s, y); g.scale(side ? -s : s, s); g.translate(m, 0); g.scale(-1, 1); g.drawImage(table, side ? 1024 - 2 * m : m, 470, m, 100, side ? m : 0, 470, side ? -m : m, 100); g.restore(); }
  const p = new Path2D(edgePath(edge, x, y, s) + `V${Math.min(0, y) - 1}H${x}Z`); g.save(); g.clip(p); scene.draw(g, 0, 0, w, h); g.restore();
}
export function tableSvg(rec, edge, src, id) {                                    // a 240 x 180 thumbnail's table and what's behind it
  const s = 240 / 1024, y = -30, own = `<image href="${src}" width="240" height="180" preserveAspectRatio="xMidYMid slice"/>`; if (!bgOf(rec)) return own;
  const m = (edge.curtain || 0) * s, flip = [0, 1].map(k => m ? `<clipPath id="${id}tb${k}"><rect x="${k ? 240 - m : 0}" y="${y + 470 * s}" width="${m}" height="${100 * s}"/></clipPath><g clip-path="url(#${id}tb${k})"><g transform="translate(${k ? 480 - 2 * m : 2 * m} 0) scale(-1 1)">${own}</g></g>` : '').join('');   // the table over the curtains' ends
  return own + flip + `<clipPath id="${id}bg"><path d="${edgePath(edge, 0, y, s)}V-1H0Z"/></clipPath><g clip-path="url(#${id}bg)">${bgSvg(rec, 0, 0, 240, y + edge.e * s)}</g>`;
}
