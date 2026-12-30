// Drop Catch, a reflex game made in the creator and played in Phaser (added 2026-12-16). The player moves an open-top
// box (the catcher) left and right along the bottom of the screen; blocks fall from the top one at a time, and every
// block caught sticks where it lands, in the box or on the blocks already there (glue.js). The pile is real physics
// (Matter, from the bundled Phaser; fixed steps): moving the catcher makes it lean, and leaning too far topples it. The run ends the moment any block leaves the bottom of the
// screen (one that slid off the pile, or one that was missed); the score is the blocks still on the pile.
// A pile that gets to the top of the screen scrolls the view up (climb) until its last block is at the bottom: the pile so
// far is then fixed to the box (it can't topple any more) and what shows of it is what new blocks have to land on. From
// then on a block that touches the bottom of the screen has fallen off.
// Settings: the catcher's width (CATCHERS), how fast blocks fall and how soon the next comes (SPEEDS; ramp.js on top:
// 10% faster every 5 s), the blocks' size (BLOCKS) and material (MATS: how heavy, how grippy, how bouncy, and the
// material tile it's drawn with, games/materials.js). Use Images (Premium, games/faces.js): img0..img3, imgBy<k>;
// the blocks take turns through the pictures picked, each shown cover-cropped inside a rim of the material's colour.
// Record: { id, mode: 'dropcatch', catcher, speed, size, mat, useImgs, img0..img3, imgBy0..3, music, updated, name,
// level: [], player: {} }. tidyDropCatch(rec) clamps a record.
// Screen density: hidpi.js, as the Phaser levels (fillScale: K device px per CSS px, lowered while frames run slow).
import { bgSvg, scenery } from '../scenery.js';
import { PhaserLib, phaserLib, showWhile } from '../art.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { playSfx } from '../sfx.js';
import { rampAt } from '../ramp.js';
import { loadPhaser } from '../phaser.js';
import { fillScale } from '../hidpi.js';
import { loadingScreen } from '../loading.js';
import { countdown, onTouch } from '../countdown.js';
import { matImg, matSrc } from '../materials.js';
import { makeGlue } from './glue.js';

// block materials: density, friction (once a block has come loose: glue.js) and bounce for the physics, the rim / fallback colours, and the knock sound
export const MATS = [
  { id: 'wood', name: 'Wood', density: .001, friction: .7, rest: .04, c: '#b07a43', d: '#6e4520', snd: 'wood' },
  { id: 'stone', name: 'Stone', density: .0024, friction: .8, rest: 0, c: '#8d939c', d: '#4d535c', snd: 'stone' },
  { id: 'brick', name: 'Brick', density: .002, friction: .95, rest: 0, c: '#b5523b', d: '#6e2a1c', snd: 'stone' },
  { id: 'ice', name: 'Ice', density: .0009, friction: .05, rest: .02, c: '#9fd8f0', d: '#4f8fb0', snd: 'ice' },
  { id: 'marble', name: 'Marble', density: .0022, friction: .25, rest: .03, c: '#e9e4dc', d: '#8c857a', snd: 'stone' },
  { id: 'gold', name: 'Gold', density: .0045, friction: .5, rest: .02, c: '#f2c94c', d: '#9a7413', snd: 'stone' }
];
// fall: px/s a block falls at the start; gap: ms from a catch to the next block
export const SPEEDS = [
  { id: 'slow', name: 'Slow', fall: 150, gap: 900 },
  { id: 'normal', name: 'Normal', fall: 210, gap: 700 },
  { id: 'fast', name: 'Fast', fall: 290, gap: 550 },
  { id: 'crazy', name: 'Crazy', fall: 390, gap: 420 }
];
export const BLOCKS = [                                                            // a block's side: a share of the screen width, at most max px
  { id: 'small', name: 'Small', f: .1, max: 44 },
  { id: 'medium', name: 'Medium', f: .14, max: 62 },
  { id: 'large', name: 'Large', f: .19, max: 84 }
];
export const CATCHERS = [                                                          // the catcher's width: a share of the screen width, at most max px
  { id: 'narrow', name: 'Narrow', f: .3, max: 150 },
  { id: 'medium', name: 'Medium', f: .42, max: 210 },
  { id: 'wide', name: 'Wide', f: .56, max: 280 }
];
export const PICS = 4;                                                             // picture slots (Use Images)
export const BG = ['#203a6b', '#5fa8d3'];
const CATCH_COL = { body: '#ffd23f', light: '#fff1a8', dark: '#b07800' };
// MOVE: the catcher's top speed (px/s); ACC: how fast it gets there or stops (px/s/s): at full pace towers more than
// about 5 high lean too far and topple. STEP: 240 physics steps a second, which tall piles and the glue's stiff springs need.
const GRAVITY = 2;
const OVER_MS = 900, MOVE = 440, ACC = 420, WALL = 10, BASE = 14, STEP = 1000 / 240, CLIMB_MS = 900;

const pick = (list, id) => list.find(x => x.id === id) || list[1] || list[0];
export const speedOf = id => pick(SPEEDS, id);
export const blockOf = id => pick(BLOCKS, id);
export const catcherOf = id => pick(CATCHERS, id);
export const matOf = id => MATS.find(m => m.id === id) || MATS[0];
export function tidyDropCatch(r) {
  r.speed = speedOf(r.speed).id; r.size = blockOf(r.size).id; r.catcher = catcherOf(r.catcher).id; r.mat = matOf(r.mat).id; r.useImgs = r.useImgs === true;
  for (let k = 0; k < PICS; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id);
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    const by = r['imgBy' + k];
    if (web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  }
  for (let k = PICS; k < 8; k++) { delete r['img' + k]; delete r['imgBy' + k]; }
  return r;
}
// slot k's picture id, or null; the pictures in use, in slot order (block i shows pics[i % pics.length]); credits
export const slotImg = (r, k) => r.useImgs && k < PICS && r['img' + k] ? r['img' + k] : null;
export const usedImgs = r => Array.from({ length: PICS }, (_, k) => slotImg(r, k)).filter(Boolean);

// the thumbnail: the catcher at the bottom with a leaning pile in it, and a block falling in from the top
export function dropCatchSvg(recIn, uid = '') {
  const rec = tidyDropCatch({ ...recIn }), m = matOf(rec.mat), id = 'dc' + String(uid).replace(/[^\w-]/g, '') + rec.mat;
  const s = { small: 17, medium: 23, large: 30 }[rec.size], cw = catcherOf(rec.catcher).f * 240 * 1.05, cx = 120, by = 160, wh = Math.max(18, s * .9);
  const pics = usedImgs(rec);
  let defs = `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BG[0]}"/><stop offset="1" stop-color="${BG[1]}"/></linearGradient>` +
    `<pattern id="${id}m" patternUnits="objectBoundingBox" width="1" height="1"><image href="${matSrc(m.id)}" width="${s}" height="${s}" preserveAspectRatio="none"/></pattern>`;
  pics.forEach((p, k) => { defs += `<symbol id="${id}i${k}" viewBox="120 0 720 720" preserveAspectRatio="xMidYMid slice"><image href="${picOf(p).src}" width="960" height="720"/></symbol>`; });
  const block = (i, x, y, a) => {
    const t = `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a})`, h = s / 2;
    const face = pics.length ? `<use href="#${id}i${i % pics.length}" x="${-h}" y="${-h}" width="${s}" height="${s}"/><rect x="${-h + s * .05}" y="${-h + s * .05}" width="${s * .9}" height="${s * .9}" fill="none" stroke="${m.c}" stroke-width="${(s * .1).toFixed(1)}"/>`
      : `<rect x="${-h}" y="${-h}" width="${s}" height="${s}" fill="url(#${id}m)"/>`;
    return `<g transform="${t}">${face}<rect x="${-h}" y="${-h}" width="${s}" height="${s}" rx="2" fill="none" stroke="${m.d}" stroke-width="1.6"/></g>`;
  };
  const inner = by - BASE * .7, pile = [[-.55, 0, 0], [.55, 0, 0], [0, 1, 0], [.15, 2, 6], [-.2, 3, -5]];
  let g = '';
  pile.forEach(([dx, row, a], i) => { g += block(i, cx + dx * s * 1.02, inner - s / 2 - row * s, a); });
  g += block(5, cx + s * 1.6, 34, 0) + `<path d="M${cx + s * 1.6} ${34 - s * .9}v-14M${cx + s * 1.6 - s * .3} ${34 - s * .85}v-9M${cx + s * 1.6 + s * .3} ${34 - s * .85}v-9" stroke="#fff" stroke-opacity=".55" stroke-width="2.4" stroke-linecap="round"/>`;
  const x0 = cx - cw / 2, x1 = cx + cw / 2, t = 6, b = 9;
  g += `<path d="M${x0} ${by - wh}V${by}H${x1}V${by - wh}H${x1 - t}V${by - b}H${x0 + t}V${by - wh}Z" fill="${CATCH_COL.body}" stroke="${CATCH_COL.dark}" stroke-width="2" stroke-linejoin="round"/>`;
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs><rect width="240" height="180" fill="url(#${id})"/>${bgSvg(rec, 0, 0, 240, 180)}${g}</svg>`;
}
// a material swatch for the creator's buttons
export const matIconSvg = m => `<svg viewBox="0 0 48 24"><defs><pattern id="dcmi${m.id}" patternUnits="userSpaceOnUse" width="20" height="20"><image href="${matSrc(m.id)}" width="20" height="20"/></pattern></defs><rect x="14" y="2" width="20" height="20" rx="3" fill="url(#dcmi${m.id})" stroke="${m.d}" stroke-width="1.5"/></svg>`;

// playDropCatch(parent, rec, opts) -> { stop }. opts: top (px kept free at the top, under the feed's score bar), onStart(),
// onScore(blocks), onOver(blocks). The only control is dragging: the catcher glides to the finger (or the mouse).
export function playDropCatch(parent, rec, opts = {}) {
  let run = null, stopped = false;
  if (PhaserLib) return playNow(parent, rec, opts);
  showWhile(parent, phaserLib()).then(() => { if (!stopped) run = playNow(parent, rec, opts); }, () => { if (!stopped) loadingScreen(parent, true).fail('Couldn\u2019t load the game.'); });
  return { stop: () => { stopped = true; if (run) run.stop(); } };
}
function playNow(parent, recIn, opts) {
  const rec = tidyDropCatch({ ...recIn }), sp = speedOf(rec.speed), bk = blockOf(rec.size), ck = catcherOf(rec.catcher), mat = matOf(rec.mat);
  const M = PhaserLib.Physics.Matter.Matter, { Engine, Bodies, Body, Composite, Events } = M;
  parent.textContent = '';
  const host = document.createElement('div'); host.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;touch-action:none;background:' + BG[0];
  parent.appendChild(host);
  const load = loadingScreen(host, true); load.set(0, 'Loading\u2026');
  let stopped = false, count = null, game = null, s = null, phase = 'load', playAt = 0, overAt = 0, nextAt = 0, caughtN = 0, score = 0, tx = null;
  const pics = [], blocks = [];
  let falling = null, catcher = null, glue = null, cv = 0, VW = 0, VH = 0, CY = 0, sz = 40, cw = 160, wh = 36, acc = 0, last = 0, lastHit = 0;
  let camY = 0, view = null, tallAt = 0, calmAt = 0;                               // camY: the world y at the screen's top; view: after a climb, { floor, dx, from, t0, done }
  const engine = Engine.create({ positionIterations: 10, velocityIterations: 8 });
  engine.gravity.y = GRAVITY;                                                     // 2000 px/s/s: piles of 40 to 80 px blocks sit firm (a falling block's speed is set, not gravity's)

  // the art: Phaser and the material tiles (loadPhaser), the pictures, then the game
  const scene = scenery(rec); let bgPic = null;                                    // the maker's background picture, if any
  Promise.all([Promise.all([loadPhaser(p => load.set(p * .7), { skins: [] }), scene.ready]), ...usedImgs(rec).map(id => picImg(id).then(im => im, () => null))]).then(([, ...ims]) => {
    if (stopped) return;
    ims.forEach(im => { if (im) pics.push(im); });
    load.set(.85, 'Getting ready\u2026');
    const sc = fillScale(host);
    game = new Phaser.Game({
      type: Phaser.AUTO, parent: host, backgroundColor: BG[0], banner: false, audio: { noAudio: true },
      scale: sc.scale, callbacks: { preBoot: sc.preBoot }, render: { preserveDrawingBuffer: true, antialias: true },   // recorded runs copy the canvas (recorder.js)
      fps: { panicMax: 0 }, input: { touch: true },
      scene: { create() { s = this; build(); }, update(time) { tick(time); } }
    });
  }, () => load.fail('Couldn\u2019t load the game.'));

  const K = () => (game && game.hiK) || 1;
  // textures, drawn on canvases at R device px per CSS px
  const R = () => Math.min(3, Math.max(1, Math.ceil(K())));
  const canvasTex = (key, w, h, draw) => {
    if (s.textures.exists(key)) s.textures.remove(key);
    const r = R(), t = s.textures.createCanvas(key, Math.ceil(w * r), Math.ceil(h * r)), g = t.getContext();
    g.setTransform(r, 0, 0, r, 0, 0); draw(g); t.refresh();
    return key;
  };
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const blockKey = i => {                                                         // block i's texture: the material tile, or its picture
    const k = pics.length ? i % pics.length : -1, key = 'dc_b' + k;
    if (s.textures.exists(key)) return key;
    return canvasTex(key, sz, sz, g => {
      const im = k >= 0 ? pics[k] : matImg(mat.id), q = sz;
      g.save(); rr(g, 0, 0, q, q, 3); g.clip();
      if (k >= 0) { const c = Math.min(im.width, im.height); g.drawImage(im, (im.width - c) / 2, (im.height - c) / 2, c, c, 0, 0, q, q); }
      else { g.fillStyle = mat.c; g.fillRect(0, 0, q, q); if (im && im.naturalWidth) g.drawImage(im, 0, 0, q, q); }
      g.restore();
      if (k >= 0) { g.lineWidth = q * .1; g.strokeStyle = mat.c; rr(g, q * .05, q * .05, q * .9, q * .9, 2); g.stroke(); }   // the picture's rim in the material's colour
      else {                                                                     // a bevel: light top and left, dark bottom and right
        g.lineWidth = Math.max(2, q * .06);
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(q * .04, q * .96); g.lineTo(q * .04, q * .04); g.lineTo(q * .96, q * .04); g.stroke();
        g.strokeStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.moveTo(q * .96, q * .04); g.lineTo(q * .96, q * .96); g.lineTo(q * .04, q * .96); g.stroke();
      }
      g.lineWidth = 1.5; g.strokeStyle = mat.d; rr(g, .75, .75, q - 1.5, q - 1.5, 3); g.stroke();
    });
  };
  const catcherTex = () => canvasTex('dc_catcher', cw + 4, wh + 4, g => {        // the open-top box: a U, drawn as one shape
    const x0 = 2, x1 = cw + 2, y0 = 2, y1 = wh + 2, r = 4;
    g.beginPath(); g.moveTo(x0 + r, y0); g.lineTo(x0 + WALL - r, y0); g.arcTo(x0 + WALL, y0, x0 + WALL, y0 + r, r); g.lineTo(x0 + WALL, y1 - BASE);
    g.lineTo(x1 - WALL, y1 - BASE); g.lineTo(x1 - WALL, y0 + r); g.arcTo(x1 - WALL, y0, x1 - WALL + r, y0, r); g.lineTo(x1 - r, y0); g.arcTo(x1, y0, x1, y0 + r, r);
    g.lineTo(x1, y1 - r); g.arcTo(x1, y1, x1 - r, y1, r); g.lineTo(x0 + r, y1); g.arcTo(x0, y1, x0, y1 - r, r); g.lineTo(x0, y0 + r); g.arcTo(x0, y0, x0 + r, y0, r); g.closePath();
    const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, CATCH_COL.light); gr.addColorStop(.35, CATCH_COL.body); gr.addColorStop(1, '#f0a500');
    g.fillStyle = gr; g.fill(); g.lineWidth = 2.5; g.lineJoin = 'round'; g.strokeStyle = CATCH_COL.dark; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x0 + 3, y0 + 3, 3, wh - BASE - 2); g.fillRect(x1 - WALL + 3, y0 + 3, 3, wh - BASE - 2);   // shine on the walls
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x0 + WALL, y1 - BASE, cw - WALL * 2, 3);                                               // the floor's shadow line
  });

  let bg = null, chip = null;
  const layout = () => {                                                          // the view's size; moves everything if it changed
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    if (w === VW && h === VH) return;
    const first = !VW, cy = h - Math.max(18, h * .035) - BASE / 2;
    if (!first) { const dy = cy - CY; Composite.allBodies(engine.world).forEach(b => Body.setPosition(b, { x: b.position.x, y: b.position.y + dy })); }
    VW = w; VH = h; CY = cy;
    if (first) { sz = Math.round(Math.max(24, Math.min(bk.max, w * bk.f))); cw = Math.round(Math.max(sz * 1.6, Math.min(ck.max, w * ck.f))); wh = Math.round(Math.max(26, sz * .9)) + BASE; }
    if (catcher) Body.setPosition(catcher, { x: Math.max(cw / 2, Math.min(VW - cw / 2, catcher.position.x)), y: CY });
    if (bg) { bg.clear(); bg.fillGradientStyle(0x203a6b, 0x203a6b, 0x5fa8d3, 0x5fa8d3, 1); bg.fillRect(0, 0, VW, VH); }
    if (bg && scene.id) { if (bgPic) bgPic.destroy(); bgPic = s.add.image(0, 0, canvasTex('dc_bg', VW, VH, g => scene.draw(g, 0, 0, VW, VH))).setOrigin(0).setDisplaySize(VW, VH).setDepth(-4.9).setScrollFactor(0); }
    if (chip) chip.setPosition(VW / 2, Math.max(0, opts.top || 0) + 26);
  };

  function build() {
    layout();
    const cam = s.cameras.main; cam.setOrigin(0, 0).setZoom(K());
    bg = s.add.graphics().setDepth(-5).setScrollFactor(0); VW = 0; layout();
    // the catcher: a base and two walls as one body, moved by setting its speed each step (heavy, can't turn)
    const part = (x, y, w, h) => Bodies.rectangle(x, y, w, h, { friction: .9, frictionStatic: 1, restitution: 0 });
    const cx = VW / 2, by = CY;                                                    // CY: the middle of the base
    catcher = Body.create({ parts: [part(cx, by, cw, BASE), part(cx - cw / 2 + WALL / 2, by + BASE / 2 - wh / 2, WALL, wh), part(cx + cw / 2 - WALL / 2, by + BASE / 2 - wh / 2, WALL, wh)], frictionAir: 0, label: 'catcher' });
    Body.setMass(catcher, 600); Body.setInertia(catcher, Infinity);
    Composite.add(engine.world, catcher);
    glue = makeGlue(M, { sz, g: GRAVITY * 1000, mat: { friction: mat.friction, frictionStatic: Math.min(1, mat.friction * 1.3) }, isFloor: (o, part) => part === catcher.parts[1] });   // parts[1]: the base (parts[0] is the whole)
    catcher.yOff = catcher.position.y - CY;                                          // the compound's centre of mass sits above the base's middle
    catcher.img = s.add.image(0, 0, catcherTex()).setDisplaySize(cw + 4, wh + 4).setDepth(2);
    const ts = n => Math.round(n) + 'px';
    const label = s.add.text(0, 0, 'Drag to move the catcher', { fontFamily: 'system-ui, sans-serif', fontStyle: '800', fontSize: ts(15), color: '#ffffff' }).setOrigin(.5).setResolution(R());
    const pill = s.add.graphics(), pw = label.width + 32, ph = 36;                  // a rounded chip, as the other games' hint chips
    if (scene.id) pill.fillStyle(0x0c1028, .72); else pill.fillStyle(0xffffff, .14); pill.fillRoundedRect(-pw / 2, 0, pw, ph, ph / 2); label.setY(ph / 2);
    chip = s.add.container(0, 0, [pill, label]).setDepth(5).setScrollFactor(0, 0, true);
    VW = 0; layout();
    // a caught block sticks to what it's lying on; checked while they touch too, as a block can settle flat after landing
    const stick = p => [[p.bodyA, p.bodyB], [p.bodyB, p.bodyA]].forEach(([q, part]) => {
      const b = q.parent, o = part.parent;
      if (b.isBlock && !b.fixed && (b.caught || b.landed) && (o === catcher || o.caught)) glue.stick(b, o, part);
    });
    Events.on(engine, 'collisionActive', e => e.pairs.forEach(stick));
    Events.on(engine, 'collisionStart', e => e.pairs.forEach(p => {
      const a = p.bodyA.parent, b = p.bodyB.parent;
      [[a, b], [b, a]].forEach(([x, y]) => { if (x === falling && (y === catcher || y.caught)) x.landed = true; });
      stick(p);
      if ((a.caught || a === catcher) && (b.caught || b === catcher)) {           // knocks within the pile, louder for harder ones
        const v = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y), now = performance.now();
        if (v > 2.2 && now - lastHit > 90) { lastHit = now; playSfx('hit_' + mat.snd, Math.min(.5, .12 + v * .04)); }
      }
    }));
    // input: dragging (the catcher heads for the finger)
    s.input.on('pointerdown', p => { tx = p.x / K(); });
    s.input.on('pointermove', p => { if (p.isDown) tx = p.x / K(); });
    s.input.on('pointerup', () => { tx = null; });
    s.input.on('pointerupoutside', () => { tx = null; });
    load.done(); phase = 'intro'; last = performance.now(); count = countdown(host, 'Catch the blocks and pile them up', onTouch('Drag', 'Hold the mouse button and drag') + ' to move the box. The run ends when a block falls out', () => stopped);
    watch.t = 0;
  }

  const spawn = now => {
    const off = view ? view.dx : 0, lo = Math.max(sz / 2 + 4, cw / 2 + off), hi = Math.min(VW - sz / 2 - 4, VW - cw / 2 + off);   // only where the catcher's middle (after a climb, the top block) can get under it
    const x = hi > lo ? lo + Math.random() * (hi - lo) : VW / 2;
    const b = Bodies.rectangle(x, camY - sz / 2 - 4, sz, sz, { density: mat.density, friction: mat.friction, frictionStatic: Math.min(1, mat.friction * 1.3), restitution: mat.rest, frictionAir: .004, chamfer: { radius: Math.min(2, sz * .04) } });
    b.img = s.add.image(x, b.position.y, blockKey(blocks.length)).setDisplaySize(sz, sz).setDepth(1);
    b.isBlock = true;
    b.fall = sp.fall * rampAt(now - playAt);                                       // 10% faster every 5 s (ramp.js)
    Composite.add(engine.world, b); blocks.push(b); falling = b;
  };
  /* ---- the view climbs when the pile gets to the top of the screen */
  const onPile = b => b.caught && !b.gone && !b.fell && b.position.y < CY + BASE;
  const bottom = () => camY + VH;
  // is the pile up there? No new block comes then; once it's still (or after a while anyway) the view climbs
  const climbing = now => {
    if (view && !view.done) return true;
    if (falling) return false;
    const pile = blocks.filter(b => onPile(b) && !b.fixed), limit = camY + Math.max(0, opts.top || 0) + sz * 1.5;
    if (!pile.some(b => b.position.y - sz / 2 < limit)) { tallAt = calmAt = 0; return false; }
    if (!tallAt) tallAt = now;
    const vx = Body.getVelocity(catcher).x, fast = Math.max(...pile.map(b => { const v = Body.getVelocity(b); return Math.hypot(v.x - vx, v.y) * 60; }));   // px/s, against the box
    if (fast > 40) calmAt = 0; else if (!calmAt) calmAt = now;
    if ((calmAt && now - calmAt > 250) || (now - tallAt > 2500 && fast < 200)) climb(now, pile);
    return true;
  };
  const climb = (now, pile) => {
    tallAt = calmAt = 0;
    pile.forEach(b => {
      glue.fix(b); b.fixed = { dx: b.position.x - catcher.position.x, dy: b.position.y - CY, a: b.angle, to: Math.round(b.angle / (Math.PI / 2)) * Math.PI / 2 };   // it straightens up on the way
      Body.setStatic(b, true);
    });
    const top = pile.reduce((a, b) => b.position.y < a.position.y ? b : a);
    view = { floor: top.fixed.dy + sz * .75, dx: top.fixed.dx, from: camY, t0: now, done: false };   // floor: the new bottom of the screen, a quarter of a block under the last one
    playSfx('rise', .4);
  };
  const moveView = now => {
    if (!view) return;
    const k = Math.min(1, (now - view.t0) / CLIMB_MS), e = k * k * (3 - 2 * k), to = CY + view.floor - VH;
    camY = view.from + (to - view.from) * e;
    if (!view.done) { blocks.forEach(b => { if (b.fixed) Body.setAngle(b, b.fixed.a + (b.fixed.to - b.fixed.a) * e); }); if (k === 1) { view.done = true; blocks.forEach(b => { if (b.fixed) b.fixed.a = b.fixed.to; }); } }
    s.cameras.main.setScroll(0, camY);
  };
  // the fixed blocks go where the box goes, at its speed (which the glue and the grip of the blocks on top read)
  const carry = () => blocks.forEach(b => {
    if (!b.fixed || b.gone) return;
    const x = catcher.position.x + b.fixed.dx, y = CY + b.fixed.dy;
    Body.setPosition(b, { x, y }); b.positionPrev.x = x - cv * STEP / 1000; b.positionPrev.y = y;
  });
  const pileCount = () => blocks.filter(onPile).length;
  const end = now => {
    phase = 'over'; overAt = now; if (falling) falling = null;
    score = pileCount();                                                              // what's still on the pile
    if (opts.onScore) opts.onScore(score);
    playSfx('lose', .6);
  };
  const stepOnce = () => {
    // the catcher: its speed eases toward where the finger wants it
    const d = tx != null ? tx - catcher.position.x : 0;                         // dragging: no faster than it can still stop at the finger (no overshoot)
    const want = tx != null && Math.abs(d) > .5 ? Math.sign(d) * Math.min(MOVE, Math.sqrt(2 * ACC * Math.abs(d)) * .95) : 0;
    const dv = ACC * STEP / 1000; cv += Math.max(-dv, Math.min(dv, want - cv));
    const room = cv > 0 ? VW - cw / 2 - catcher.position.x : catcher.position.x - cw / 2, cap = Math.sqrt(2 * ACC * Math.max(0, room));   // slow down before an edge, never a sudden stop
    if (Math.abs(cv) > cap) cv = Math.sign(cv) * cap;
    if (phase === 'over') cv = 0;
    Body.setVelocity(catcher, { x: cv / 60, y: 0 });
    if (falling) { Body.setVelocity(falling, { x: 0, y: falling.fall / 60 }); Body.setAngularVelocity(falling, 0); Body.setAngle(falling, 0); }
    carry(); glue.step();
    Engine.update(engine, STEP);
    const lo = cw / 2, hi = VW - cw / 2, x = Math.max(lo, Math.min(hi, catcher.position.x));
    if (x !== catcher.position.x) cv = 0;
    Body.setPosition(catcher, { x, y: CY + catcher.yOff }); Body.setAngle(catcher, 0); carry();
    if (falling && falling.landed) {                                               // caught: it joins the pile
      const b = falling; b.caught = true; falling = null; caughtN++;
      playSfx('drop', .45); playSfx('hit_' + mat.snd, .35);
      score = blocks.filter(q => q.caught && !q.gone).length; if (opts.onScore) opts.onScore(score);
      nextAt = performance.now() + sp.gap / rampAt(performance.now() - playAt);
    }
  };
  // frame rate: as the levels' watchFps (scene.js): 1 s windows, not the first 1.5 s; under 48 fps K steps down
  const watch = { t: 0, n: 0, from: 0 };
  const watchFps = now => {
    if (!watch.from) watch.from = now + 1500;
    if (now < watch.from || document.hidden) { watch.t = 0; return; }
    if (!watch.t) { watch.t = now; watch.n = 0; return; }
    watch.n++;
    if (now - watch.t < 1000) return;
    const fps = watch.n * 1000 / (now - watch.t); watch.t = 0;
    if (fps < 48 && game.hiLower && game.hiLower()) watch.from = now + 1500;
  };
  function tick() {
    if (stopped || !s) return;
    const now = performance.now();
    watchFps(now); layout();
    const cam = s.cameras.main; if (cam.zoom !== K()) cam.setZoom(K());           // K can drop while playing (hidpi.js)
    if (phase === 'intro' && count.over) { phase = 'play'; playAt = nextAt = now; if (opts.onStart) opts.onStart(); }
    moveView(now);
    if (phase === 'play' && !climbing(now) && !falling && now >= nextAt) spawn(now);
    if (phase === 'play' && now - playAt > 4000) chip.setAlpha(Math.max(0, 1 - (now - playAt - 4000) / 600));
    acc += Math.min(100, now - last); last = now;                                  // fixed physics steps; a long gap counts as one frame
    while (acc >= STEP) { stepOnce(); acc -= STEP; }
    blocks.forEach(b => {
      if (b.gone) return;
      if (view && !b.fixed && !b.fell && b.position.y + sz / 2 >= bottom()) {      // after a climb, touching the bottom of the screen is falling off
        b.fell = true;
        if (phase === 'play') end(now); else if (phase === 'over' && b.caught) { score = pileCount(); if (opts.onScore) opts.onScore(score); }
      }
      if (!b.fixed && b.position.y - sz > bottom() + 10) {                                           // out of the bottom of the screen: the run is over
        b.gone = true; glue.drop(b); Composite.remove(engine.world, b); b.img.destroy();
        if (b === falling) falling = null;
        if (phase === 'play') end(now);
        return;
      }
      b.img.setPosition(b.position.x, b.position.y).setRotation(b.angle);
    });
    catcher.img.setPosition(catcher.position.x, CY + BASE / 2 - wh / 2);
    if (phase === 'over' && now - overAt > OVER_MS) { phase = 'done'; if (opts.onOver) opts.onOver(score); }
  }

  const stop = () => {
    stopped = true;
    if (game) { game.destroy(true); game = null; }
    Engine.clear(engine);
  };
  if (window.__pxTest) host.dcState = () => {
    const b = host.getBoundingClientRect();
    return { phase, score, caught: caughtN, falling: !!falling, sz, K: K(), VW, VH, catcher: catcher && { x: catcher.position.x, y: CY, w: cw, page: [b.left + catcher.position.x, b.top + CY] },
      blocks: blocks.filter(q => !q.gone).map(q => ({ x: q.position.x, y: q.position.y, a: q.angle, caught: !!q.caught, loose: !!q.loose, fixed: !!q.fixed, fell: !!q.fell })), camY, climbs: view ? view.done : null,
      fallingX: falling ? falling.position.x : null, aim: x => { tx = x; } };
  };
  return { stop };
}
