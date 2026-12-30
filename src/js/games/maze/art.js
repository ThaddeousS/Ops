// the maze's own drawing, seen from above.
import { PLAIN, bgImg, shrunk } from '../platformer/backgrounds.js';
import { dimOf, plainOf } from '../scenery.js';

// a pool's surface: no wavy top edge, but ripple rings (water), rising bubbles (slime) or a drifting sheen (oil) in every cell. g is the pool's
// graphics (cleared already), pt(lx, ly) a point in the pool's turned frame, T the time in the liquid's own rate.
export function mazePool(g, o, pt, T) {
  const cols = Math.max(1, Math.round(o.w / 40)), rows = Math.max(1, Math.round(o.h / 40));
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const h = ((i * 7 + j * 13) % 10) / 10, c = pt(-o.w / 2 + 20 + i * 40, -o.h / 2 + 20 + j * 40);
    if (o.tex === 'slime') {
      const p = (T * .35 + h) % 1, q = pt(-o.w / 2 + 20 + i * 40 + (h - .5) * 14, -o.h / 2 + 20 + j * 40 + (((i + j) % 3) - 1) * 6);
      g.fillStyle(0x3f9a2a, .16 + .06 * Math.sin(T * 1.2 + h * 6)); g.fillCircle(c.x + (h - .5) * 8, c.y, 11 + 2 * Math.sin(T * 1.4 + h * 9));   // slow dark blotch
      g.lineStyle(2, 0xf4ffe6, .9 * (1 - p * p)); g.strokeCircle(q.x, q.y, 2 + 7 * p);                                                          // bubble grows and pops
    } else if (o.tex === 'oil') {
      const r = 8 + 2.5 * Math.sin(T * 1.6 + h * 9), dx = (h - .5) * 10;
      const x0 = -o.w / 2 + i * 40, y0 = -o.h / 2 + j * 40;
      g.fillStyle(0x08060d, .8); g.fillPoints([pt(x0, y0), pt(x0 + 40, y0), pt(x0 + 40, y0 + 40), pt(x0, y0 + 40)], true);   // near black, or it's lost on the dark arena
      [[0xe07bc0, 0], [0xf5c542, 2.5], [0x5fd6d0, 5]].forEach(([col, d]) => { g.lineStyle(2, col, .6 + .2 * Math.sin(T * 2 + h * 7 + d)); g.strokeCircle(c.x + dx, c.y, r + d); });   // rainbow film
    } else {
      const p = (T * .45 + h) % 1;
      g.lineStyle(1.5, 0xffffff, .6 * (1 - p)); g.strokeCircle(c.x, c.y, 3 + 14 * p);                                                          // ring spreading out
      const l1 = pt(-o.w / 2 + 12 + i * 40, -o.h / 2 + 30 + j * 40 + 2 * Math.sin(T * 2 + h * 8)), l2 = pt(-o.w / 2 + 28 + i * 40, -o.h / 2 + 30 + j * 40 + 2 * Math.sin(T * 2 + h * 8));
      g.lineStyle(2, 0xe6f6ff, .22 + .18 * Math.sin(T * 2.4 + h * 7)); g.beginPath(); g.moveTo(l1.x, l1.y); g.lineTo(l2.x, l2.y); g.strokePath();   // shimmer dash
    }
  }
}

// the arena: a dark floor, the 640 x 640 square of 16 x 16 checkered cells at b, and a gold frame round it. bg: the background
// picture (scenery.js), darkened, as the floor, with the cells showing faintly on it; null: the plain floor.
export function mazeArena(s, W, H, b, bg) {
  const g = s.add.graphics().setDepth(-3), im = bg && bgImg(bg);
  if (s.tdPic) { s.tdPic.destroy(); s.tdPic = null; }
  if (im) {
    const key = 'maze_' + bg, R = 2, k = Math.max(W * R / im.naturalWidth, H * R / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
    if (!s.textures.exists(key)) {
      const t = s.textures.createCanvas(key, W * R, H * R), q = t.getContext(); q.imageSmoothingQuality = 'high'; q.drawImage(shrunk(im, h), (W * R - w) / 2, H * R - h, w, h);
      q.fillStyle = `rgba(10,14,36,${dimOf('maze')})`; q.fillRect(0, 0, W * R, H * R); t.refresh(); t.setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
    s.tdPic = s.add.image(0, 0, key).setOrigin(0).setDisplaySize(W, H).setDepth(-3.1); g.fillStyle(0xffffff, .07);
  } else if (bg === PLAIN) {                                                       // Original: a plain gradient
    if (!s.textures.exists('maze_plain')) { const t = s.textures.createCanvas('maze_plain', 2, 256), q = t.getContext(), f = q.createLinearGradient(0, 0, 0, 256); plainOf('maze').forEach((c, i) => f.addColorStop(i, c)); q.fillStyle = f; q.fillRect(0, 0, 2, 256); t.refresh(); }
    s.tdPic = s.add.image(0, 0, 'maze_plain').setOrigin(0).setDisplaySize(W, H).setDepth(-3.1); g.fillStyle(0xffffff, .05);
  } else { g.fillStyle(0x1b2436, 1); g.fillRect(0, 0, W, H); g.fillStyle(0x2a3652, 1); g.fillRect(b.x, b.y, b.w, b.h); g.fillStyle(0x31405f, 1); }
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) if ((i + j) % 2 === 0) g.fillRect(b.x + i * 40, b.y + j * 40, 40, 40);
  g.lineStyle(10, 0xffd23f, 1); g.strokeRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10);
  return g;
}
