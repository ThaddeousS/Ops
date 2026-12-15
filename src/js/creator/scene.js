import { shared } from '../state.js';
import { gico, mk } from '../feed.js';
import { toast } from '../home/helpers.js';
import { getDrafts, saveDraft } from '../storage.js';
import { newDraftId } from '../home/page.js';
import { createView, curBlank, curScroll } from '../view.js';
import { BALLS, COLLECTS, ENEMY_SKINS, LIQUIDS, LQ, PV, SKINS, ballOf, collectHud, collectOf, drawEnemy } from './data.js';
import { openObjMenu } from './toolbar.js';
import { TD_DIRS, heroArt, heroScale, heroTd, heroTdScale, heroTextures } from './heroes.js';
import { REPEAT, isMat, matImg, matKey, matScale, materialTextures } from './materials.js';
import { DEFAULT_BG, addBackdrop } from './backgrounds.js';
import { DEFAULT_MUSIC, playMusic, playSfx, preloadMusic, preloadSfx, skinSfx, stopMusic } from './sfx.js';
import { addTouchPad, touchScreen } from './touchpad.js';
import { BOUNCE_MS, bounceAt, drawSpring, interTextures, springLayout } from './interactables.js';

export function createScene() {
  const s = this;
  // full screen density: the canvas has K game pixels per CSS pixel (hidpi.js), the camera zooms by K, and the
  // code below works in logical pixels: s.VW x s.VH is the view's size in world units, s.K the zoom
  // (K can drop while playing, see watchFps below, so it's read from the game each time)
  Object.defineProperty(s, 'K', { configurable: true, get: () => s.game.hiK || 1 });
  Object.defineProperty(s, 'VW', { configurable: true, get: () => s.scale.width / s.K });
  Object.defineProperty(s, 'VH', { configurable: true, get: () => s.scale.height / s.K });
  s.cameras.main.setOrigin(0, 0);
  // draw the textures in code, so the page needs no image files
  // shapes drawn here are baked at R x their size (R follows the screen density, s.K), so they stay sharp; sprites
  // using them set their display size (an enemy's scale is divided by R)
  const R = Math.min(4, Math.ceil(s.K - .05)), g = s.make.graphics({ x: 0, y: 0, add: false }).setScale(R);
  const gen = (key, w, h) => g.generateTexture(key, w * R, h * R);
  g.fillStyle(0x8b5a2b, 1); g.fillRect(0, 0, 4, 4); gen('dirt', 4, 4); g.clear();
  g.fillStyle(0x7b8394, 1); g.fillRect(0, 0, 4, 4); gen('stone', 4, 4); g.clear();
  [['water', 0x3fa7ff], ['slime', 0x6fd04a], ['sand', 0xe3c77a], ['ice', 0x9fdcf0], ['wood', 0xa0703a], ['brick', 0xb5523b]].forEach(([k, c]) => { g.fillStyle(c, 1); g.fillRect(0, 0, 4, 4); gen(k, 4, 4); g.clear(); });
  materialTextures(s);                                                         // floors, walls, slopes and the ground: repeating PixelLab tiles
  heroTextures(s);                                                             // the character skins: sprite sheets with a walk cycle
  interTextures(s);                                                            // ball sprites (interactables.js); springs are drawn per object by springTex
  // keeping up: the camera's zoom and the filter's sample spacing follow K, and when frames take too long (a weaker
  // GPU drawing a sharp canvas) K is lowered a step at a time, down to 1 (hidpi.js: game.hiLower makes the canvas
  // smaller). The loading screen already sized it for this device (loading.js warmUp); this catches what's left,
  // a busier part of the level for example, judged a second at a time.
  let zoomK = 0; const fps = { t: 0, n: 0, from: 0 };
  s.syncK = () => { if (zoomK === s.K) return; zoomK = s.K; s.cameras.main.setZoom(zoomK); };
  const watchFps = () => {
    const now = performance.now();
    if (document.hidden || !fps.t || now - fps.t > 250) { fps.t = now; fps.n = 0; fps.from = now; return; }   // first frame, or back from a pause: start over
    fps.t = now; fps.n++;
    if (now - fps.from < 1000) return;
    const rate = fps.n * 1000 / (now - fps.from); fps.n = 0; fps.from = now;
    if (rate < 48 && s.game.hiLower) s.game.hiLower();
  };
  // background music (sfx.js): the level's track while playing (not editing, not on the finish card), or while the
  // toolbar's Music menu previews it (s.musicPreview); stopped when the scene goes
  const syncMusic = () => {
    const on = s.music && s.music !== 'none' && (s.musicPreview || (!s.editing && !s.finished));
    if (on) playMusic(s.music, s); else stopMusic(s);
  };
  s.events.on('update', () => { watchFps(); s.syncK(); syncMusic(); });
  const unmusic = () => stopMusic(s);
  s.events.once('shutdown', unmusic); s.events.once('destroy', unmusic);
  s.syncK();
  g.fillStyle(0xb8860b, 1); g.fillCircle(14, 14, 14); g.fillStyle(0xf5c542, 1); g.fillCircle(14, 14, 11.5);   // collectable coin
  g.lineStyle(2.5, 0xfff3b0, 1); g.strokeCircle(14, 14, 6.5); gen('coin', 28, 28); g.clear();
  COLLECTS.forEach(ct => {                                                       // every collectable type gets its own texture
    const hx = c => parseInt(c.slice(1), 16);
    ct.layers.forEach(l => {
      const pts = l.p && l.p.map(([x, y]) => ({ x, y }));
      if (l.fill) { g.fillStyle(hx(l.fill), 1); if (l.c) g.fillCircle(...l.c); else g.fillPoints(pts, true); }
      if (l.stroke) { g.lineStyle(l.sw, hx(l.stroke), 1); if (l.c) g.strokeCircle(...l.c); else g.strokePoints(pts, !l.open); }
    });
    gen('col_' + ct.key, 28, 28); g.clear();
  });
  g.fillStyle(0xcfd6e4, 1); g.fillRect(2, 0, 4, 72);                                                           // finish line: pole + chequered flag
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { g.fillStyle((r + c) % 2 ? 0x1b1500 : 0xffffff, 1); g.fillRect(6 + c * 6, r * 6, 6, 6); }
  gen('flag', 32, 72); g.clear();
  for (let i = 0; i < 16; i++) { g.fillStyle((i % 4 + (i >> 2)) % 2 ? 0x1b1500 : 0xffffff, 1); g.fillRect((i % 4) * 10, (i >> 2) * 10, 10, 10); }
  g.lineStyle(2, 0x1b1500, 1); g.strokeRect(1, 1, 38, 38); gen('finish_tile', 40, 40); g.clear();       // maze finish: a 1 x 1 checkerboard tile
  ['jump', 'walk', 'static'].forEach(ty => ENEMY_SKINS[ty].forEach((k, n) => { if (k.premium) return; drawEnemy(g, ty, k); gen('enemy_' + ty + '_' + n, 40, 40); g.clear(); }));   // one texture per free enemy skin
  g.destroy();
  const WL = 44, HL = 34;                                                      // default spring box (older levels keep the 44 x 24 they were saved with)

  const gh = () => Math.max(64, s.VH * .13);                          // ground height
  const RECD = s.rec || shared.curPub, MODE = RECD ? RECD.mode : shared.scrollMode, SCR = RECD ? RECD.scroll : curScroll;
  const NS = 3, HZ = MODE === 'left' || MODE === 'right', cam = s.cameras.main;  // a manual-scroll level is at most 3 screens long, in the direction picked
  const TD = MODE === 'maze'; s.topdown = TD;                                    // maze: seen from above, no gravity, a square arena
  s.auto = !TD && MODE !== 'static' && SCR === 'auto';                                   // auto scroll: the screen moves on its own
  s.scrolls = !TD && MODE !== 'static' && (SCR === 'manual' || SCR === 'auto'); s.hz = HZ;
  const wb = () => {                                                             // world rectangle: the start screen is always at 0,0 and the level grows from it
    const W = s.VW, H = s.VH;
    if (TD) return { x: 40, y: 40, w: 640, h: 640 };                             // the maze arena inside the fixed 720 x 720 world
    if (!s.scrolls) return { x: 0, y: 0, w: W, h: H };
    return HZ ? { x: MODE === 'left' ? -(NS - 1) * W : 0, y: 0, w: NS * W, h: H } : { x: 0, y: MODE === 'top' ? -(NS - 1) * H : 0, w: W, h: NS * H };
  };
  const gTop = () => { const b = wb(); if (TD) return b.y + b.h; return (s.scrolls && MODE === 'bottom' ? b.y + b.h : s.VH) - gh(); };
  const setScroll = (x, y) => { if (TD) { cam.scrollX = 0; cam.scrollY = 0; return; } const b = wb(), W = s.VW, H = s.VH; cam.scrollX = Phaser.Math.Clamp(x, b.x, Math.max(b.x, b.x + b.w - W)); cam.scrollY = Phaser.Math.Clamp(y, b.y, Math.max(b.y, b.y + b.h - H)); };
  s.scrollBy = (dx, dy) => setScroll(cam.scrollX + dx, cam.scrollY + dy);
  const SPD = HZ ? 175 : 110, DIRV = { right: [1, 0], left: [-1, 0], bottom: [0, 1], top: [0, -1] };
  // ---- physics: Matter.js (via Phaser). Speeds below are in px/s and converted to Matter's px-per-step.
  const Mt = Phaser.Physics.Matter.Matter, MV = 1 / 60, DEG = Math.PI / 180;
  // Physics steps once per frame for the frame's real length (split into steps of at most 1/60 s, so nothing falls
  // through a thin floor). Phaser's own runner takes whole 1/60 s steps only, so some frames got none and the next got
  // two: moving things stood still for a frame and then leapt, which was very visible in a jump (and worse at 120 Hz+).
  // Step lengths now vary, so a body's raw .velocity is "distance in the last step": read speeds with vel(b), which
  // Matter normalises to px per 1/60 s, the same unit setVelocity takes (x MV from px/s).
  const vel = b => Mt.Body.getVelocity(b); s.vel = vel;
  { const w = s.matter.world;                                                   // swap Phaser's scene-update listener for this one
    s.events.off('update', w.update, w);
    let last = 0;
    w.update = function (time) {                                                // timed from the frame clock itself: Phaser's own delta is held
      const raw = last && time - last < 250 ? time - last : 1000 / 60; last = time;   // at 1/60 s while the page isn't focused and for 2 s after start;
                                                                                  // after a pause (loading warm-up, hidden tab) one normal step, not a jump
      if (!this.enabled || !this.autoUpdate) { s.physDt = 0; return; }
      const d = Math.min(Math.max(raw, 1), 50), n = Math.ceil(d / (1000 / 60));   // a long hitch (over 50 ms) plays a little slower instead of jumping
      for (let i = 0; i < n; i++) Mt.Engine.update(this.engine, d / n);
      s.physDt = d;                                                             // what this frame simulated (ms): autoStep moves the screen by the same
    };
    s.events.on('update', w.update, w); }
  const CAT = { S: 1, P: 2, E: 4, G: 8, D: 16 };                                 // collision groups: static solids, player, enemies, goals, free (dynamic) solids
  const under = (cx, cy, w, h, skip) => {                                        // the solid bodies a small box at this spot touches (asked of Matter itself)
    const box = Mt.Bodies.rectangle(cx, cy, w, h);
    const list = s.matter.world.getAllBodies().filter(b => b !== skip && !b.isSensor && b.label !== 'player' && b.label !== 'enemy' && b.label !== 'goal');
    return Mt.Query.collides(box, list).map(c => c.bodyA === box ? c.bodyB : c.bodyA);
  };
  const hits = (cx, cy, w, h, skip) => under(cx, cy, w, h, skip).length > 0;
  const solidAt = (px, py, self) => hits(px, py, 2, 2, self);
  s.feet = () => hits(s.player.x, s.player.y + 25, 30, 4, s.pb);
  s.surface = () => { const b = under(s.player.x, s.player.y + 25, 30, 4, s.pb).find(x => x.o); return b ? b.o.tex : null; };   // what material the character stands on
  const sandAt = b => Mt.Query.collides(b, s.matter.world.getAllBodies().filter(x => x !== b && x.o && x.o.tex === 'sand' && x.isSensor)).length > 0;   // sand is a sensor: things sink into it
  const liquidOf = b => { const c = Mt.Query.collides(b, s.matter.world.getAllBodies().filter(x => x !== b && x.o && x.o.kind === 'liquid')); return c.length ? LQ[(c[0].bodyA === b ? c[0].bodyB : c[0].bodyA).o.tex] : null; };   // which pool (if any) a body is in; pools are sensors
  s.inLiquid = () => liquidOf(s.pb);
  s.inSand = () => sandAt(s.pb);
  const onIceAt = (b, dy) => under(b.position.x, b.position.y + dy, 22, 4, b).some(x => x.o && x.o.tex === 'ice');
  s.side = d => hits(s.player.x + d * 22, s.player.y, 4, 34, s.pb);
  s.tickEnemies = now => {
    s.level.forEach(o => {
      if (o.kind !== 'enemy' || o.stat === false || !o.body || o.body.isStatic) return;   // a free enemy is just a physics body; a static one sits still
      const k = o.w / 40, b = o.body, sp = o.spr, x = b.position.x, y = b.position.y, grounded = hits(x, y + 17 * k, 22 * k, 4, b), sand = sandAt(b), ice = grounded && onIceAt(b, 17 * k);
      if (TD) {                                                                  // maze: patrols along one axis until a wall, then turns round
        if (o.type === 'walk') {
          const X = o.axis !== 'y'; let d = o.dir || 1;
          if (now > (o.turnAt || 0) && (X ? hits(x + d * 19 * k, y, 4, 24 * k, b) : hits(x, y + d * 19 * k, 24 * k, 4, b))) { d = -d; o.turnAt = now + 250; }
          const sp2 = d * 80 * MV * (sandAt(b) ? .6 : 1);
          o.dir = d; Mt.Body.setVelocity(b, X ? { x: sp2, y: 0 } : { x: 0, y: sp2 }); if (X) sp.setFlipX(d < 0);
        }
        return;
      }
      if (o.type === 'jump') {                                                   // hops on a timer
        if (o.nextJump == null) o.nextJump = now + 1200;
        if ((grounded || sand) && now >= o.nextJump) { Mt.Body.setVelocity(b, { x: ice ? vel(b).x : 0, y: -520 * MV * (sand ? .7 : 1) }); o.nextJump = now + 1500; }
      } else if (o.type === 'walk') {                                            // turns at a wall, at the edge of what it stands on, or after 160px
        let d = o.dir || 1;
        if (now > (o.turnAt || 0)) {
          if (hits(x + d * 18 * k, y, 4, 24 * k, b) || (grounded && !solidAt(x + d * 22 * k, y + 22 * k, b)) || (d > 0 ? x - o.x >= 160 : o.x - x >= 160)) { d = -d; o.turnAt = now + 300; }
        }
        const tgt = d * 70 * MV * (sand ? .6 : 1), vx = ice ? vel(b).x + (tgt - vel(b).x) * .035 : tgt;   // slow to get going on ice, slower in sand
        o.dir = d; Mt.Body.setVelocity(b, { x: vx, y: vel(b).y }); sp.setFlipX(d < 0);
      }
    });
  };
  s.autoReset = () => {                                                          // the run starts on the start screen; sideways levels start the character on the far side
    setScroll(0, 0); s.locked = false; s.stuckT = 0; s.autoAt = null;   // autoAt: when the screen starts moving
    if (HZ) { pReset((MODE === 'right' ? .2 : .8) * s.VW, s.player.y); s.player.setFlipX(MODE === 'left'); s.off = s.player.x; s.vcam = 0; }   // vcam: where the screen would be if it never stopped at the level's end
  };
  s.autoStep = () => {                                                           // runs after physics each frame
    const W = s.VW, H = s.VH, b = wb(), dt = (s.physDt || 1000 / 60) / 1000, v = DIRV[MODE], p = s.player;
    if (s.autoAt == null) s.autoAt = s.time.now + 500;                           // half a second to take in the level before it starts moving
    if (s.time.now < s.autoAt) return;
    if (HZ) {
      const sg = v[0], side = sg > 0 ? 'right' : 'left';
      const atEnd = sg > 0 ? cam.scrollX >= b.x + b.w - W - .5 : cam.scrollX <= b.x + .5;
      const blocked = s.side(sg);                                                // pushed against a wall
      // The screen moves at a fixed speed in real time, whatever the character does. vcam keeps going past the
      // level's end, where the real screen stops, so the character still runs on to the finish.
      const step = sg * SPD * dt;
      if (s.vcam == null) s.vcam = cam.scrollX;
      s.vcam += step; setScroll(s.vcam, cam.scrollY);
      if (s.off == null || blocked || s.time.now < s.launchUntil) s.off = p.x - s.vcam;   // a wall holds the character back (and a sideways spring throws it): it keeps the new place on screen
      // Free running: the character keeps its place on screen, so jumping and landing only move it up and down.
      // Its sideways speed is set for the next physics step: where the screen will be then, plus its place on screen.
      // (A small catch-up limit smooths out the nudges collisions give it.)
      if (s.time.now >= s.launchUntil) {
        const want = s.vcam + step + s.off - p.x;                               // px to move this frame; physics covers dt this frame, so
        Mt.Body.setVelocity(s.pb, { x: Phaser.Math.Clamp(want, step - 6, step + 6) / (dt * 60), y: vel(s.pb).y });   // the speed per 1/60 s is that / (dt * 60)
      }
      if (sg > 0 ? p.x - 20 <= cam.scrollX : p.x + 20 >= cam.scrollX + W) { s.lose('The screen caught up with you.'); return; }
      if (atEnd && (sg > 0 ? p.x >= b.x + b.w - 21 : p.x <= b.x + 21)) { s.lose(); return; }   // ran off the last screen
      s.stuckT = atEnd && blocked ? (s.stuckT || 0) + dt : 0;
      if (s.stuckT > 1.5) s.lose('You got stuck at the end of the level.');
    } else {
      s.scrollBy(v[0] * SPD * dt, v[1] * SPD * dt);
      if (MODE === 'bottom' && cam.scrollY < b.y + b.h - H - .5 && p.y + 24 >= cam.scrollY + H) { s.lose('You hit the bottom of the screen before the end of the level.'); return; }   // fell off the bottom while the screen is still scrolling
      if (v[1] > 0 ? p.y + 24 < cam.scrollY : p.y - 24 > cam.scrollY + H) { s.lose(v[1] > 0 ? 'The top of the screen caught up with you.' : 'The bottom of the screen caught up with you.'); return; }   // left behind: the run ends (Play again), like the other ways to lose
    }
  };
  s.view = () => { if (s.auto) s.autoReset(); else s.follow(); };
  s.follow = () => { if (s.scrolls) setScroll(HZ ? s.player.x - s.VW / 2 : cam.scrollX, HZ ? cam.scrollY : s.player.y - s.VH / 2); };
  s.events.on('postupdate', () => {                                              // water ripples: a moving sine crest along each pool's top edge, in both modes
    s.level.forEach(o => {
      const g = o.wave; if (!g || !g.scene) return;
      const lq = LQ[o.tex] || LQ.water, T = s.time.now / 1000 * lq.rate;
      const a = o.ang * DEG, cs = Math.cos(a), sn = Math.sin(a), n = Math.max(8, Math.round(o.w / 8)), top = -o.h / 2;
      const pt = (lx, ly) => ({ x: o.x + lx * cs - ly * sn, y: o.y + lx * sn + ly * cs });
      const crest = ph => { const r = []; for (let i = 0; i <= n; i++) { const lx = -o.w / 2 + o.w * i / n; r.push(pt(lx, top + 1 + 2.5 * Math.sin(lx * .09 + T * 2.2 + ph) + 1.5 * Math.sin(lx * .17 - T * 1.6 + ph))); } return r; };
      g.clear();
      if (TD) {                                                                  // maze: seen from above, so no wavy top edge. Ripple rings (water) or rising bubbles (slime) in every cell
        const cols = Math.max(1, Math.round(o.w / 40)), rows = Math.max(1, Math.round(o.h / 40));
        for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
          const h = ((i * 7 + j * 13) % 10) / 10, c = pt(-o.w / 2 + 20 + i * 40, -o.h / 2 + 20 + j * 40);
          if (o.tex === 'slime') {
            const p = (T * .35 + h) % 1, q = pt(-o.w / 2 + 20 + i * 40 + (h - .5) * 14, -o.h / 2 + 20 + j * 40 + (((i + j) % 3) - 1) * 6);
            g.fillStyle(0x3f9a2a, .16 + .06 * Math.sin(T * 1.2 + h * 6)); g.fillCircle(c.x + (h - .5) * 8, c.y, 11 + 2 * Math.sin(T * 1.4 + h * 9));   // slow dark blotch
            g.lineStyle(2, 0xf4ffe6, .9 * (1 - p * p)); g.strokeCircle(q.x, q.y, 2 + 7 * p);                                                          // bubble grows and pops
          } else {
            const p = (T * .45 + h) % 1;
            g.lineStyle(1.5, 0xffffff, .6 * (1 - p)); g.strokeCircle(c.x, c.y, 3 + 14 * p);                                                          // ring spreading out
            const l1 = pt(-o.w / 2 + 12 + i * 40, -o.h / 2 + 30 + j * 40 + 2 * Math.sin(T * 2 + h * 8)), l2 = pt(-o.w / 2 + 28 + i * 40, -o.h / 2 + 30 + j * 40 + 2 * Math.sin(T * 2 + h * 8));
            g.lineStyle(2, 0xe6f6ff, .22 + .18 * Math.sin(T * 2.4 + h * 7)); g.beginPath(); g.moveTo(l1.x, l1.y); g.lineTo(l2.x, l2.y); g.strokePath();   // shimmer dash
          }
        }
        return;
      }
      if (o.tex === 'slime') {                                                   // slime: thick, slow, blobby humps with bubbles rising and popping
        const sl = ph => { const r = []; for (let i = 0; i <= n; i++) { const lx = -o.w / 2 + o.w * i / n; r.push(pt(lx, top + 5 - 6 * Math.abs(Math.sin(lx * .05 + T * 1.4 + ph)) - 1.5 * Math.sin(lx * .13 - T + ph))); } return r; };
        const s1 = sl(0);
        g.fillStyle(0xd8ffb0, .3); g.beginPath(); g.moveTo(s1[0].x, s1[0].y); s1.forEach(q => g.lineTo(q.x, q.y));
        for (let i = n; i >= 0; i--) { const q = pt(-o.w / 2 + o.w * i / n, top + 14); g.lineTo(q.x, q.y); }
        g.closePath(); g.fillPath();
        g.lineStyle(4, lq.crest, .95); g.beginPath(); g.moveTo(s1[0].x, s1[0].y); s1.forEach(q => g.lineTo(q.x, q.y)); g.strokePath();
        g.lineStyle(2, 0x3f9a2a, .5); g.beginPath(); const s2 = sl(1.7); g.moveTo(s2[0].x, s2[0].y + 7); s2.forEach(q => g.lineTo(q.x, q.y + 7)); g.strokePath();
        const nb = Math.max(2, Math.round(o.w / 55));
        for (let i = 0; i < nb; i++) {                                           // each bubble drifts up from below the surface, grows, and pops
          const ph = (T * .35 + i * .37) % 1, lx = -o.w / 2 + o.w * ((i * .618 + .13) % 1), q = pt(lx, top + 4 + Math.min(o.h - 12, 34) * (1 - ph));
          g.lineStyle(1.5, 0xf4ffe6, .9 * (1 - ph * ph)); g.strokeCircle(q.x, q.y, 2 + 4 * ph);
        }
        return;
      }
      const c1 = crest(0), c2 = crest(2);
      g.fillStyle(0xffffff, .22); g.beginPath(); g.moveTo(c1[0].x, c1[0].y); c1.forEach(q => g.lineTo(q.x, q.y));
      for (let i = n; i >= 0; i--) { const lx = -o.w / 2 + o.w * i / n, q = pt(lx, top + 9); g.lineTo(q.x, q.y); }
      g.closePath(); g.fillPath();
      g.lineStyle(2.5, lq.crest, .9); g.beginPath(); g.moveTo(c1[0].x, c1[0].y); c1.forEach(q => g.lineTo(q.x, q.y)); g.strokePath();
      g.lineStyle(1.5, 0xffffff, .45); g.beginPath(); g.moveTo(c2[0].x, c2[0].y + 4); c2.forEach(q => g.lineTo(q.x, q.y + 4)); g.strokePath();
    });
  });
  s.events.on('postupdate', () => { if (!s.editing && !s.finished) { s.syncPhys(); s.pollHits(); if (s.finished) return; if (s.auto) s.autoStep(); else s.follow(); } });   // after physics has moved the sprite, so the camera never trails it by a frame
  s.clouds = [];
  s.ground = s.add.tileSprite(0, 0, 10, 10, 'mat_dirt').setTileScale(matScale());                        // picture only: the ground's body is rebuilt in layout()
  s.groundGrass = s.add.tileSprite(0, 0, 10, 12, 'mat_grass').setTileScale(matScale()).setDepth(1);
  s.player = s.add.sprite(s.VW / 2, s.VH - 140, 'hero_kid', 0); if (TD) s.player.setDepth(4);   // maze: the character is drawn above liquids
  s.sfx = kind => { if (kind === 'land') s.landAt = s.time.now; skinSfx((SKINS[s.skin] || SKINS[0]).id, kind); };   // the skin's sound: 'step', 'jump' or 'land'
  const footstep = (anim, frame) => {                                           // a footstep each time a foot touches down: walk frames 0 and 4
    if (!s.editing && !s.finished && /^walk/.test(anim.key) && (frame.index === 1 || frame.index === 5)) s.sfx('step');
  };
  s.player.on('animationupdate', footstep);
  s.player.on('animationstart', (anim, frame) => {                             // (the first frame of a walk gets no update event; not right after a landing's thump)
    if (!(s.landAt > s.time.now - 150)) footstep(anim, frame);
  });
  const PW = TD ? 30 : 40, PH = TD ? 36 : 48;
  s.jumpH = 172; s.speed = TD ? 170 : 221;                                                  // player: jump height (px) and run speed (px/s)
  // A maze uses the skin's top-down sheet (heroes.js): a still and a walk for each of south / east / north / west,
  // facing the way it last moved (s.face). A platformer uses the side view, mirrored for left.
  s.face = s.face || 'south';
  const tdOf = () => { const id = (SKINS[s.skin] || SKINS[0]).id; return TD && heroTd(id) && s.textures.exists('herotd_' + id) ? id : null; };
  const stillFrame = () => { const id = tdOf(); return id ? TD_DIRS.indexOf(s.face) * heroTd(id).per : 0; };
  s.setSkin = i => {                                                             // a skin from SKINS: its sheet, standing still, feet on the bottom of the body
    const k = SKINS[i] || SKINS[0], a = heroArt(k.id); s.skin = SKINS[i] ? i : 0;
    const td = tdOf();
    s.player.anims.stop();
    if (td) {                                                                    // maze: the top-down figure, its middle-to-feet point on the cell's centre
      const t = heroTd(td); s.pScale = heroTdScale(td); s.player.setFlipX(false);
      s.player.setTexture('herotd_' + td, stillFrame()).setScale(s.pScale).setOrigin(t.ox, t.oy);
      return;
    }
    s.pScale = heroScale(k.id) * (TD ? .75 : 1);
    s.player.setTexture('hero_' + k.id, 0).setScale(s.pScale);
    s.player.setOrigin(.5, TD ? .5 : 1 - PH / 2 / (a.fh * s.pScale));
  };
  // on: true = the walk cycle, false = the standing frame, 'idle' = the idle cycle (standing frame for skins without one),
  // 'up' / 'down' = the rising / falling jump frame (platformers; the standing frame for skins without them)
  s.walkAnim = on => {
    const p = s.player, td = tdOf(), id = (SKINS[s.skin] || SKINS[0]).id, a = heroArt(id), f0 = stillFrame();
    const play = key => { if (!p.anims.isPlaying || p.anims.currentAnim.key !== key) p.play(key); };
    if (on === true) return play(td ? 'walktd_' + td + '_' + s.face : 'walk_' + id);
    if (!td && on === 'idle' && a.anims.idle && s.anims.exists('idle_' + id)) { p.anims.timeScale = 1; return play('idle_' + id); }
    const f = !td && a.anims.jump && (on === 'up' || on === 'down') ? a.anims.jump[on === 'up' ? 0 : 1] : f0;
    if (p.anims.isPlaying || p.frame.name !== f) { p.anims.stop(); p.setFrame(f); }
  };
  s.setFace = d => { if (!TD || d === s.face) return; s.face = d; if (!s.player.anims.isPlaying) s.player.setFrame(stillFrame()); };   // maze: turn to face d
  s.setSkin(0);
  s.pb = Mt.Bodies.rectangle(s.player.x, s.player.y, PW, PH, { chamfer: { radius: TD ? 12 : 16 }, label: 'player', density: .004, friction: 0, frictionStatic: 0, frictionAir: 0, restitution: 0,
    collisionFilter: { category: CAT.P, mask: CAT.S | CAT.D, group: 0 } });
  Mt.Body.setInertia(s.pb, Infinity); s.matter.world.add(s.pb);                  // never tips over
  { const sp0 = s.player.setPosition; s.player.setPosition = function (x, y) { sp0.call(this, x, y); Mt.Body.setPosition(s.pb, { x, y }); return this; }; }   // moving the picture moves the body
  const pReset = (x, y) => { Mt.Body.setPosition(s.pb, { x, y }); Mt.Body.setVelocity(s.pb, { x: 0, y: 0 }); s.player.x = x; s.player.y = y; };
  s.pv = (x, y) => Mt.Body.setVelocity(s.pb, { x: x * MV, y: y * MV });
  s.pReset = pReset; s.cellC = v => 40 + (Math.floor((v - 40) / 40) + .5) * 40;   // maze: grid movement helpers
  s.cellFree = (x, y) => x > 40 && x < 680 && y > 40 && y < 680 && !hits(x, y, 28, 28, s.pb);   // a maze cell inside the arena with nothing solid in it
  s.pvx = x => Mt.Body.setVelocity(s.pb, { x: x * MV, y: vel(s.pb).y });
  s.pvy = y => Mt.Body.setVelocity(s.pb, { x: vel(s.pb).x, y: y * MV });
  s.launchUntil = 0;
  const springHit = o => {                                                       // a spring launches you if you land on its pad side, in the direction it faces (any angle)
    const now = s.time.now; if (now < (s.springAt || 0)) return;
    const a = o.ang * DEG, dx = Math.sin(a), dy = -Math.cos(a), b = o.body;
    if ((s.pb.position.x - b.position.x) * dx + (s.pb.position.y - b.position.y) * dy < o.h / 2 + 8) return;   // must be on the pad side, not beside / under it
    const S = [900, 800, 600, 800][o.rot];
    s.pv(dx * S, dy * S - (Math.abs(dx) > .5 ? 300 : 0)); if (Math.abs(dx) > .5) s.launchUntil = now + 350;
    s.springAt = now + 200; bounce(o); playSfx('spring', .7);
  };
  const calm = () => {                                                           // cancel all movement and any held input
    s.input.keyboard.resetKeys(); s.steer = false; s.jumpAt = -1e9; s.launchUntil = 0;
    s.pv(0, 0);
  };
  s.game.events.on('blur', calm);                                                // a key released while the window wasn't focused would otherwise stay "held"
  s.collectCounts = () => COLLECTS.map(c => { const all = s.level.filter(o => o.kind === 'collectable' && o.ctype === c.key); return { k: c.key, got: all.filter(o => o.got).length, total: all.length }; }).filter(c => c.total);   // per type, only types that are in the level
  const updateHud = () => {                                                      // one icon + "collected / total" per collectable type while playing
    if (!shared.scoreEl) return;
    const by = s.collectCounts();
    shared.scoreEl.hidden = s.editing || !by.length; shared.scoreEl.innerHTML = collectHud(by);
  };
  const resetBody = o => {                                                       // back to where the level puts it, standing still
    o.spr.setPosition(o.x, o.y).setAngle(o.ang); if (o.grass) grassAt(o, o.x, o.y, o.ang);
    const b = o.body; if (!b) return;
    const c = triOff(o, o.ang); Mt.Body.setAngle(b, o.ang * DEG); Mt.Body.setPosition(b, { x: o.x + c.x, y: o.y + c.y }); Mt.Body.setVelocity(b, { x: 0, y: 0 }); Mt.Body.setAngularVelocity(b, 0);
  };
  const resetEnemies = () => s.level.forEach(o => { resetBody(o); if (o.kind === 'enemy') { o.dir = 1; o.nextJump = null; o.turnAt = 0; o.spr.setFlipX(false); } });
  const resetGoals = () => { if (TD) { s.sinkT = false; s.gm = null; s.setFace('south'); s.tweens.killTweensOf(s.player); s.player.setScale(s.pScale).setAlpha(1).setAngle(0); } s.level.forEach(o => { if (o.got) { o.got = false; o.spr.setVisible(true); if (o.body) s.matter.world.add(o.body); } }); resetEnemies(); s.finished = false; if (shared.winEl) shared.winEl.hidden = true; };
  s.sink = pool => {                                                             // maze: water swallows the character, right in the water cell it touched
    if (s.sinkT || s.finished) return;
    s.sinkT = true; s.pv(0, 0);
    const cl = (v, c, len) => Phaser.Math.Clamp(cellC(v), c - len / 2 + 20, c + len / 2 - 20), tx = cl(s.player.x, pool.x, pool.w), ty = cl(s.player.y, pool.y, pool.h);
    s.tweens.add({ targets: s.player, x: tx, y: ty, duration: 180, ease: 'Sine.easeOut' });   // slide to the middle of that tile
    s.tweens.add({ targets: s.player, delay: 120, scale: .05, alpha: 0, angle: 120, duration: 650, ease: 'Sine.easeIn', onComplete: () => s.lose('You sank in the water.') });
  };
  s.lose = msg => {                                                               // auto side-scroller: ran out of level without finishing
    if (s.finished) return;
    s.finished = true; s.matter.world.pause(); calm(); playSfx('lose', .6);
    if (s.onLose) { s.onLose(msg); return; }                                        // played from the swipe feed
    if (shared.winEl) { shared.winEl._t.textContent = 'You lost'; shared.winEl._p.textContent = msg || 'You hit the edge of the last screen before finishing.'; shared.winEl.hidden = false; }
  };
  const complete = () => {                                                       // the level is done: finish line touched, or (with no finish line) every coin collected
    if (s.finished) return;
    const all = s.level.filter(x => x.kind === 'collectable'), got = all.filter(x => x.got).length, pts = 1000 + all.reduce((n, x) => n + (x.got ? x.pts : 0), 0);   // 1000 for finishing + each collected item's own points
    if (s.verify) { s.verify = false; s.finished = true; if (shared.verifyDone) shared.verifyDone(); return; }   // publishing check passed
    s.finished = true; s.matter.world.pause(); calm(); playSfx('win', .7);
    if (s.onWin) { s.onWin(s.time.now - s.t0, got, all.length, pts); return; }   // played from the swipe feed
    if (shared.winEl) { shared.winEl._t.textContent = 'Level complete!'; shared.winEl._p.textContent = all.length ? pts + ' points: ' + got + ' / ' + all.length + ' coins collected.' : 'You reached the finish line. ' + pts + ' points.'; shared.winEl.hidden = false; }
  };
  const goalHit = o => {
    if (s.editing || s.finished) return;
    if (o.kind === 'collectable' && !o.got) {
      o.got = true; o.spr.setVisible(false); s.matter.world.remove(o.body); updateHud();
      playSfx({ star: 'star', gem: 'gem', ruby: 'gem', crown: 'crown' }[o.ctype] || 'coin', .6);   // each kind its own pickup sound
      if (!s.level.some(x => x.kind === 'finish') && s.level.every(x => x.kind !== 'collectable' || x.got)) complete();   // no finish line: the last coin ends the level
    } else if (o.kind === 'finish') complete();                                  // coins are optional bonus points
  };
  s.syncPhys = () => {                                                           // pictures follow their Matter bodies
    const pb = s.pb; if (vel(pb).y > 15) Mt.Body.setVelocity(pb, { x: vel(pb).x, y: 15 });   // terminal speed: never faster than a thin floor is deep
    if (!s.sinkT) { s.player.x = pb.position.x; s.player.y = pb.position.y; }
    s.level.forEach(o => {
      const b = o.body; if (!b || o.got || b.isStatic) return;
      if (vel(b).y > 15) Mt.Body.setVelocity(b, { x: vel(b).x, y: 15 });
      if (sandAt(b)) Mt.Body.setVelocity(b, { x: o.kind === 'enemy' ? vel(b).x : vel(b).x * .94, y: Math.min(vel(b).y, 27 / 60) });   // free things sink slowly through sand too
      const lq = liquidOf(b); if (lq && o.kind === 'ball') Mt.Body.setVelocity(b, { x: vel(b).x * lq.dmp, y: Math.max(-1.2, vel(b).y * .9 - .45) });   // balls float and bob at the surface
      else if (lq) Mt.Body.setVelocity(b, { x: vel(b).x * lq.dmp, y: Math.max(-40 / 60, Math.min(vel(b).y * lq.vd, lq.sink / 60)) });   // free things are slowed and sink gently in liquid
      const c = triOff(o, b.angle / DEG), px = b.position.x - c.x, py = b.position.y - c.y;
      o.spr.setPosition(px, py).setRotation(b.angle);
      if (o.grass) grassAt(o, px, py, b.angle / DEG);
    });
  };
  s.pollHits = () => {                                                           // touching enemies / coins / flags / spring pads (Matter's own collision test)
    const pb = s.pb, big = Mt.Bodies.rectangle(pb.position.x, pb.position.y, 46, 54);
    for (const o of s.level) {
      if (!o.body || o.got) continue;
      if (o.kind === 'enemy') { if (Mt.Query.collides(pb, [o.body]).length) { playSfx('hurt', .7); s.lose('You touched an enemy.'); return; } }
      else if (isGoal(o)) { if (Mt.Query.collides(pb, [o.body]).length) { goalHit(o); if (s.finished) return; } }
      else if (TD && o.kind === 'liquid' && o.tex === 'water') { if (Mt.Query.collides(pb, [o.body]).length) { s.sink(o); return; } }
      else if (o.kind === 'spring' && Mt.Query.collides(big, [o.body]).length) springHit(o);
    }
  };
  // balls: a bounce sound when one hits something hard enough (a bowling ball a heavy thud), at most one every 70 ms
  let ballAt = 0;
  s.matter.world.on('collisionstart', ev => {
    if (s.editing || s.finished) return;
    const now = s.time.now; if (now - ballAt < 70) return;
    for (const { bodyA: a, bodyB: b } of ev.pairs) {
      const o = a.o && a.o.kind === 'ball' ? a.o : b.o && b.o.kind === 'ball' ? b.o : null; if (!o) continue;
      const va = vel(a), vb = vel(b), v = Math.hypot(va.x - vb.x, va.y - vb.y); if (v < 2.2) continue;
      ballAt = now; playSfx(o.btype === 'bowling' ? 'ball_heavy' : 'ball', Math.min(1, .2 + v / 12) * .6); return;
    }
  });
  s.cursors = s.input.keyboard.createCursorKeys();
  s.keys = s.input.keyboard.addKeys('W,A,S,D,SPACE');
  s.jumpAt = -1e9;
  if (TD) s.input.keyboard.on('keydown', e => {                                  // maze: remember a quick key tap so it still moves one cell
    const d = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[e.code];
    if (d) s.tap = { dx: d[0], dy: d[1], t: s.time.now };
  });
  s.editing = false; s.tool = 'select'; s.sel = null; s.drag = null;

  // the level is a list of editable objects: kind, centre x/y, size, and rotation in 90\u00b0 steps
  const DEF = { floor: { w: 160, h: 18, rot: 0 }, wall: { w: 140, h: 18, rot: 1 }, spring: { w: WL, h: HL, rot: 0 }, collectable: { w: 28, h: 28, rot: 0 }, finish: { w: 32, h: 72, rot: 0 }, liquid: { w: 200, h: 120, rot: 0 }, ball: { w: 32, h: 32, rot: 0 }, triangle: { w: 140, h: 84, rot: 0 }, enemy: { w: 40, h: 40, rot: 0 } };
  if (TD) DEF.finish = { w: 40, h: 40, rot: 0 };                                 // maze: one grid cell
  const isGoal = o => o.kind === 'collectable' || o.kind === 'finish';
  const rotOf = o => ((Math.round(o.ang / 90) % 4) + 4) % 4;                     // nearest 90\u00b0 step: used for spring strength and the old 90\u00b0 layouts; Matter bodies themselves rotate freely
  const TS = TD ? 40 / REPEAT : 1;                                               // tile scale: a maze cell is exactly one tile
  let triN = 0;
  const triTex = o => {                                                          // a slope's picture: the material clipped to the triangle, redrawn when its size, material or side changes
    const w = Math.max(2, Math.round(o.w)), h = Math.max(2, Math.round(o.h)), sig = [w, h, o.tex, !!o.flip].join();
    if (o.triSig === sig) return;
    const old = o.triKey, key = 'tri' + (++triN), ct = s.textures.createCanvas(key, w, h), g = ct.getContext();
    g.imageSmoothingEnabled = true;
    g.beginPath(); g.moveTo(0, h); g.lineTo(w, h); g.lineTo(o.flip ? 0 : w, 0); g.closePath();
    const pt = g.createPattern(matImg(o.tex), 'repeat'); pt.setTransform(new DOMMatrix().scale(matScale())); g.fillStyle = pt; g.fill();
    g.lineWidth = 2; g.strokeStyle = 'rgba(27,21,0,.35)'; g.stroke();
    ct.refresh(); ct.setFilter(Phaser.Textures.FilterMode.LINEAR);
    o.spr.setTexture(key); o.triKey = key; o.triSig = sig;
    if (old && s.textures.exists(old)) s.textures.remove(old);
  };
  let sprN = 0;
  const springTex = (o, k = 1) => {                                              // a spring's picture: pad, coil and base, the coil at k times its resting height (k != 1 while bouncing)
    const L = springLayout(o.w, o.h), sig = [L.W, L.H, L.coil.toFixed(2)].join();
    if (o.spSig !== sig) {
      const old = o.spKey, key = 'spr' + (++sprN), ct = s.textures.createCanvas(key, L.W, L.H);
      ct.setFilter(Phaser.Textures.FilterMode.LINEAR); o.spr.setTexture(key); o.spKey = key; o.spSig = sig; o.spL = L;
      if (old && s.textures.exists(old)) s.textures.remove(old);
    }
    const ct = s.textures.get(o.spKey); drawSpring(ct.getContext(), o.spL, k); ct.refresh();
    o.spr.setScale(L.sc).setOrigin(.5, (L.H - L.rest / 2) / L.H);                // the resting spring fills the box; a stretched coil reaches above it
  };
  const bounce = o => {                                                          // squash and stretch when it launches something
    if (o.bounceTw) o.bounceTw.stop();
    o.bounceTw = s.tweens.addCounter({ from: 0, to: BOUNCE_MS, duration: BOUNCE_MS,
      onUpdate: tw => { if (o.spr && o.spr.active) springTex(o, bounceAt(tw.getValue())); },
      onComplete: () => { o.bounceTw = null; if (o.spr && o.spr.active) springTex(o, 1); } });
  };
  const tiled = o => (o.kind === 'floor' || o.kind === 'wall') && isMat(o.tex);
  const mkSpr = o => {
    if (o.kind === 'triangle') {
      const sp = s.add.image(0, 0, '__WHITE'); o.triSig = null;
      sp.once('destroy', () => { try { if (o.triKey && o.spr === sp && s.textures.exists(o.triKey)) s.textures.remove(o.triKey); } catch (e) {} });
      return sp;
    }
    if (o.kind === 'spring') {
      const sp = s.add.image(0, 0, '__WHITE'); o.spSig = null;
      sp.once('destroy', () => { try { if (o.bounceTw) o.bounceTw.stop(); if (o.spKey && o.spr === sp && s.textures.exists(o.spKey)) s.textures.remove(o.spKey); } catch (e) {} });
      return sp;
    }
    if (tiled(o)) return s.add.tileSprite(0, 0, o.w, o.h, matKey(o.tex)).setTileScale(TS * matScale());
    return mkImg(o);
  };
  const mkImg = o => s.add.image(0, 0, o.kind === 'collectable' ? 'col_' + o.ctype : o.kind === 'ball' ? 'ball_' + o.btype : o.kind === 'finish' ? (TD ? 'finish_tile' : 'flag') : o.tex);   // the picture; place() builds the Matter body
  const makeObj = (kind, x, y, v = {}) => {
    const d = DEF[kind], ang0 = v.ang ?? (v.rot ?? d.rot) * 90, o = { kind, x, y, w: v.w || d.w, h: v.h || d.h, ang: ((ang0 % 360) + 360) % 360, rot: 0, tex: kind === 'liquid' ? (LIQUIDS.some(l => l.tex === v.tex && !l.premium) ? v.tex : 'water') : v.tex || (kind === 'wall' ? 'stone' : 'dirt'), plain: !!v.plain, solid: true, stat: kind === 'liquid' || (kind === 'ball' ? v.stat === true : v.stat !== false) };
    o.rot = rotOf(o);
    if (kind === 'ball') { o.btype = BALLS.some(b => b.key === v.btype && !b.premium) ? v.btype : 'soccer'; o.h = o.w; }
    if (kind === 'collectable') { o.ctype = COLLECTS.some(c => c.key === v.ctype && !c.premium) ? v.ctype : 'coin'; o.pts = Number.isFinite(+v.pts) && v.pts != null ? Math.max(0, Math.min(10000, Math.round(+v.pts))) : collectOf(o.ctype).pts; }
    if (kind === 'enemy') {                                                      // jumps on a timer / patrols / sits still
      o.type = v.type || 'walk'; o.axis = v.axis === 'y' ? 'y' : 'x'; o.dir = 1; o.nextJump = null; o.skin = ENEMY_SKINS[o.type][v.skin] && !ENEMY_SKINS[o.type][v.skin].premium ? v.skin : 0;
      o.spr = s.add.image(0, 0, 'enemy_' + o.type + '_' + o.skin);
      return o;
    }
    if (kind === 'triangle') o.flip = !!v.flip;                                  // a flipped slope rises to the left
    o.spr = mkSpr(o);
    if (kind === 'liquid') o.wave = s.add.graphics().setDepth(3);                // animated ripple along the surface (looks only)
    if ((kind === 'floor' || kind === 'triangle') && !v.plain && !TD) o.grass = s.add.tileSprite(0, 0, 10, 6, 'mat_grass').setTileScale(matScale()).setDepth(1);
    return o;
  };
  const W0 = s.VW, H0 = s.VH, k = Math.min(1, W0 / 720);
  const step = Math.min(105, (H0 - gh() - 60) / 3.3), pw = Math.max(100, 190 * k);
  const mazeLevel = () => {                                                      // arena starts at 40,40 and is 640 wide = 16 x 16 cells; the character starts in the top-left cell
    s.player.setPosition(60, 60);
    if (curBlank) return [];                                                     // blank: an empty arena
    const out = [], W1 = (c, r, n, m) => out.push(makeObj('wall', 40 + (c + n / 2) * 40, 40 + (r + m / 2) * 40, { w: n * 40, h: m * 40, ang: 0, tex: 'stone' }));   // wall block at cell (c, r), n x m cells
    W1(0, 2, 13, 1); W1(3, 5, 13, 1); W1(0, 8, 13, 1); W1(3, 11, 13, 1); W1(0, 14, 13, 1);   // five bars that make the maze snake back and forth
    [[6, 0], [10, 1], [8, 3], [4, 4], [9, 6], [5, 7], [7, 9], [11, 10], [4, 12], [9, 13]].forEach(([c, r]) => W1(c, r, 1, 1));   // single blocks to steer round
    out.push(makeObj('finish', 660, 660));                                       // bottom-right cell
    return out;
  };
  const REC = s.rec || shared.curPub;                                                   // a published level (feed or #game page), or the draft being edited
  const saved = REC || (shared.curDraft.id && getDrafts().find(x => x.id === shared.curDraft.id));
  s.music = saved && saved.music ? saved.music : DEFAULT_MUSIC;                // every level gets music unless turned off
  s.bgId = TD ? DEFAULT_BG : (saved && saved.bg) || DEFAULT_BG;                 // the backdrop (backgrounds.js): clouds, mountains or forest
  s.audioReady = Promise.all([preloadSfx(), s.music !== 'none' && preloadMusic(s.music)]);   // the skins' sounds and the level's music, decoded: the loading screen waits for them (loading.js)
  if (saved) {                                                                   // reopen a saved creation
    const ghOf = h => Math.max(64, h * .13), sW = saved.W || W0, sH = saved.H || H0;
    const dx = (W0 - sW) / 2, dy = (H0 - ghOf(H0)) - (sH - ghOf(sH));            // keep the layout as built: centred sideways, resting on the ground line
    const at = (fx, fy) => [fx * sW + dx, fy * sH + dy];
    s.level = saved.level.map(d => { const [x, y] = at(d.fx, d.fy); return makeObj(d.kind, x, y, d); });
    s.player.setPosition(...at(saved.player.fx, saved.player.fy));
    s.setSkin(SKINS[saved.player.skin] && !SKINS[saved.player.skin].premium ? saved.player.skin : 0);
    if (saved.player.jump) s.jumpH = saved.player.jump === 143 ? 172 : saved.player.jump; if (saved.player.speed) s.speed = saved.player.speed === 260 ? 221 : saved.player.speed;   // old defaults (jump 143, speed 260) map to the current ones
  } else s.level = TD ? mazeLevel() : curBlank ? [] : (s.scrolls && HZ) ? (() => {                    // side-scroller template (auto and manual): platforms to jump onto all the way along the 3 screens
    const S = Math.max(W0 * .28, pw * 1.45), cnt = Math.floor(W0 * 2.25 / S) + 1, out = [];
    for (let i = 0; i < cnt; i++) {
      const u = W0 * .55 + i * S, last = i === cnt - 1, n = last ? 1 : [1, 2, 3][i % 3];     // u = distance travelled from the start edge
      const o = makeObj('floor', MODE === 'right' ? u : W0 - u, H0 - gh() - step * n); o.w = last ? pw * 1.5 : pw; out.push(o);
    }
    return out;
  })() : (s.scrolls && MODE === 'top') ? (() => {                                  // climber template (auto and manual): a zig-zag of platforms up all 3 screens
    const G = 120, off = Math.max(W0 * .1, (pw + 30) / 2), out = [];             // 120px apart: within a jump, and quick enough to stay ahead of the screen
    for (let y = H0 - gh() - G, i = 0; y > wb().y + 140; y -= G, i++) { const o = makeObj('floor', W0 / 2 + (i % 2 ? -1 : 1) * off, y); o.w = pw; out.push(o); }   // zig-zag, leaving a gap to jump up through
    const last = out[out.length - 1]; last.x = W0 / 2; last.w = pw * 1.5;        // the topmost platform is wider and carries the flag
    return out;
  })() : (s.scrolls && MODE === 'bottom') ? (() => {                            // downward template: a ceiling, then a zig-zag of platforms all the way down
    const G = 150, off = Math.max(W0 * .1, (pw + 30) / 2), out = [], bot = wb().y + wb().h - gh();
    const ceil = makeObj('floor', W0 / 2, 12, { plain: true, tex: 'stone' }); ceil.w = W0; ceil.h = 24; out.push(ceil);
    const first = makeObj('floor', W0 / 2, 230); first.w = pw; out.push(first);  // the character starts on this one
    for (let y = 230 + G, i = 0; y < bot - 150; y += G, i++) { const o = makeObj('floor', W0 / 2 + (i % 2 ? 1 : -1) * off, y); o.w = pw; out.push(o); }
    const last = out[out.length - 1]; last.x = W0 / 2; last.w = pw * 1.5; last.y = bot - 140;   // the bottom platform sits just above the ground, is wider, and carries the flag
    return out;
  })() : [[-250, 1], [-20, 2], [210, 3]].map(([dx, n]) => { const o = makeObj('floor', W0 / 2 + dx * k, H0 - gh() - step * n); o.w = pw; return o; });
  if (!saved && !curBlank && s.scrolls && HZ) {                                     // the flag sits on the very last platform, at its far end
    const last = s.level[s.level.length - 1], sg = MODE === 'right' ? 1 : -1;
    s.level.push(makeObj('finish', last.x + sg * (last.w / 2 - 28), last.y - 9 - DEF.finish.h / 2));
    s.player.setPosition((MODE === 'right' ? .2 : .8) * W0, s.player.y);        // starts on the side it will be pinned to
  } else if (!saved && !curBlank && s.scrolls && MODE === 'top') {
    const last = s.level[s.level.length - 1];
    s.level.push(makeObj('finish', last.x, last.y - 9 - DEF.finish.h / 2));
    s.player.setPosition(W0 / 2 - Math.max(W0 * .1, (pw + 30) / 2), s.player.y);   // starts beside the first platform, not under it
  } else if (!saved && !curBlank && s.scrolls && MODE === 'bottom') {
    const last = s.level[s.level.length - 1];
    s.level.push(makeObj('finish', last.x, last.y - 9 - DEF.finish.h / 2));
    s.player.setPosition(W0 / 2, 230 - 9 - 24);
  } else if (!saved && !curBlank && !TD) {                                                     // the template ends with a finish line on the top platform
    const top = s.level[2];
    s.level.push(makeObj('finish', top.x + pw / 2 - 28, top.y - 9 - DEF.finish.h / 2));
  }
    s.grid = s.add.grid(0, 0, 10, 10, 40, 40, 0xffffff, 0, 0xffffff, .16).setDepth(-0.5).setVisible(false);
  s.selBox = s.add.rectangle(0, 0, 10, 10).setStrokeStyle(3, 0xffd23f).setFillStyle(0xffd23f, .12).setDepth(5).setVisible(false);
  const SCALE_PTS = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];   // corners and edge middles, in the object's own turned frame
  s.scH = SCALE_PTS.map(() => s.add.rectangle(0, 0, 14, 14, 0xffffff).setStrokeStyle(3, 0x1b1500).setDepth(6).setVisible(false));
  s.rotH = [0, 1, 2, 3].map(() => s.add.circle(0, 0, 10, 0xffd23f).setStrokeStyle(3, 0x1b1500).setDepth(6).setVisible(false));   // corner handles of the rotate tool

  const eff = o => (o.rot % 2 ? { w: o.h, h: o.w } : { w: o.w, h: o.h });       // size after rotating
  const rectOf = o => o === s.player ? { x: s.player.x, y: s.player.y, w: PW, h: PH } : { x: o.x, y: o.y, ...eff(o) };
  const ext = o => { const a = (o.ang || 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), n = Math.abs(Math.sin(a)); return { w: o.w * c + o.h * n, h: o.w * n + o.h * c }; };   // box that holds the turned picture
  const gsnap = o => {                                                           // maze: objects sit on the 40px grid (their corner on a grid line), small things in a cell's centre
    if (!TD) return;
    const e = ext(o), f = (pos, len) => { const n = Math.max(1, Math.round(len / 40)); return 40 + (Math.round((pos - 40) / 40 - n / 2) + n / 2) * 40; };
    o.x = f(o.x, e.w); o.y = f(o.y, e.h);
  };
  const cellC = v => 40 + (Math.floor((v - 40) / 40) + .5) * 40;                 // centre of the grid cell holding v
  const clampObj = o => {
    const { w, h } = ext(o);
    const b = wb();
    o.x = Phaser.Math.Clamp(o.x, b.x + w / 2, b.x + b.w - w / 2);
    o.y = Phaser.Math.Clamp(o.y, b.y + h / 2, gTop() - h / 2);
  };
  const grassAt = (o, cx, cy, deg = o.ang) => {                                   // grass strip on the floor's own top edge, turned with it
    const a = deg * DEG;
    if (o.kind === 'triangle') {                                                 // along the slope (bottom-left to top-right), on its outer side
      const f = o.flip ? -1 : 1, L = Math.hypot(o.w, o.h), nx = -f * o.h / L * 3, ny = -o.w / L * 3, sl = Math.atan2(-f * o.h, o.w);
      o.grass.setPosition(cx + nx * Math.cos(a) - ny * Math.sin(a), cy + nx * Math.sin(a) + ny * Math.cos(a)).setSize(L, 6).setAngle(deg + sl / DEG).updateDisplayOrigin(); return;
    }
    const oy = -o.h / 2 + 3;
    o.grass.setPosition(cx - oy * Math.sin(a), cy + oy * Math.cos(a)).setSize(o.w, 6).setAngle(deg).updateDisplayOrigin();
  };
  const triOff = (o, ang) => {                                                   // a triangle's centre of mass sits off its box centre; this is that offset, turned
    if (o.kind !== 'triangle') return { x: 0, y: 0 };
    const a = ang * DEG, cx = (o.flip ? -o.w : o.w) / 6, cy = o.h / 6; return { x: cx * Math.cos(a) - cy * Math.sin(a), y: cx * Math.sin(a) + cy * Math.cos(a) };
  };
  const mkBody = o => {                                                          // the Matter body for a model object (rotated boxes collide as rotated boxes)
    const enemy = o.kind === 'enemy', goal = isGoal(o), free = o.stat === false && o.solid !== false;
    const isStatic = enemy ? o.type === 'static' && o.stat !== false : !free || o.tex === 'sand' || o.kind === 'liquid';   // sand is a see-through sensor, so it stays put
    const cat = goal ? { category: CAT.G, mask: CAT.S } : enemy ? { category: CAT.E, mask: CAT.S | CAT.D } : free ? { category: CAT.D, mask: CAT.S | CAT.D | CAT.P | CAT.E } : { category: CAT.S, mask: CAT.P | CAT.E | CAT.G | CAT.D };
    const w = enemy ? 32 * o.w / 40 : o.w, h = enemy ? 32 * o.w / 40 : o.h;
    const tri = o.kind === 'triangle', c = triOff(o, o.ang);
    const bodyOpts = { angle: tri ? 0 : o.ang * DEG, isStatic, isSensor: !enemy && !goal && o.kind !== 'spring' && (o.tex === 'sand' || o.kind === 'liquid'), chamfer: enemy ? { radius: 6 * o.w / 40 } : undefined,
      label: goal ? 'goal' : enemy ? 'enemy' : o.kind === 'spring' ? 'spring' : 'solid', collisionFilter: { ...cat, group: 0 },
      friction: o.tex === 'ice' ? .01 : .5, frictionStatic: o.tex === 'ice' ? .02 : .6, frictionAir: free || enemy ? (TD ? (enemy ? 0 : .3) : .01) : 0, restitution: .05, density: free ? .0015 : .003 };
    const ball = o.kind === 'ball', bt = ball && ballOf(o.btype);
    if (ball) Object.assign(bodyOpts, { friction: .5, frictionStatic: .6, frictionAir: .004, restitution: bt.rest, density: bt.dens });
    const b = ball ? Mt.Bodies.circle(o.x, o.y, o.w / 2, bodyOpts) : tri ? Mt.Bodies.fromVertices(o.x + c.x, o.y + c.y, [[{ x: -w / 2, y: h / 2 }, { x: w / 2, y: h / 2 }, { x: (o.flip ? -w : w) / 2, y: -h / 2 }]], bodyOpts) : Mt.Bodies.rectangle(o.x, o.y, w, h, bodyOpts);
    if (tri) Mt.Body.setAngle(b, o.ang * DEG);                                   // spins about its centre of mass
    if (enemy) { b.friction = 0; b.frictionStatic = 0; Mt.Body.setInertia(b, Infinity); }   // enemies walk, they don't tumble
    b.o = o; return b;
  };
  const place = o => {                                                           // push the model into picture + Matter body
    o.rot = rotOf(o);
    o.spr.setPosition(o.x, o.y).setAngle(o.ang); if (o.kind === 'enemy') o.spr.setScale(o.w / 40 / R); else if (o.kind === 'triangle') triTex(o); else if (o.kind === 'spring') springTex(o); else if (o.spr.type === 'TileSprite') o.spr.setSize(o.w, o.h); else o.spr.setDisplaySize(o.w, o.h);
    if (o.body) s.matter.world.remove(o.body);
    o.body = mkBody(o); s.matter.world.add(o.body);
    if (o.kind === 'liquid') { o.spr.setAlpha(LQ[o.tex].a).setDepth(2); return; }           // see-through, drawn over the character
    if (o.kind === 'enemy' || isGoal(o) || o.kind === 'spring') return;
    o.spr.setAlpha(o.solid === false ? .4 : 1); if (o.grass) { o.grass.setAlpha(o.solid === false ? .4 : 1); grassAt(o, o.x, o.y); }   // not solid: the player passes through
  };
  const updateSel = () => {
    if (!s.sel || !s.editing) { s.selBox.setVisible(false); s.rotH.forEach(c => c.setVisible(false)); s.scH.forEach(c => c.setVisible(false)); return; }
    const o = s.sel, pl = o === s.player, w = pl ? PW : o.w, h = pl ? PH : o.h, a = pl ? 0 : o.ang, x = pl ? s.player.x : o.x, y = pl ? s.player.y : o.y;
    s.selBox.setPosition(x, y).setSize(w + 8, h + 8).setAngle(a).updateDisplayOrigin().setVisible(true);
    const rad = a * Math.PI / 180, cs = Math.cos(rad), sn = Math.sin(rad), show = s.tool === 'rotate' && !pl;
    s.rotH.forEach((c, i) => {                                                   // the four corners of the turned box
      const lx = (i % 2 ? 1 : -1) * (w + 8) / 2, ly = (i < 2 ? -1 : 1) * (h + 8) / 2;
      c.setPosition(x + lx * cs - ly * sn, y + lx * sn + ly * cs).setVisible(show);
    });
    const showS = s.tool === 'scale' && !pl;
    s.scH.forEach((c, i) => {
      const lx = SCALE_PTS[i][0] * (w + 8) / 2, ly = SCALE_PTS[i][1] * (h + 8) / 2;
      c.setPosition(x + lx * cs - ly * sn, y + lx * sn + ly * cs).setAngle(a).setVisible(showS);
    });
  };
  const snap = () => {                                                           // the level as plain numbers (positions as fractions of the screen)
    const W = s.VW, H = s.VH, at = s.editing ? s.player : (s.start || s.player);
    if (!shared.curDraft.id) shared.curDraft.id = newDraftId();
    return { id: shared.curDraft.id, mode: shared.scrollMode, scroll: curScroll, W, H, updated: Date.now(), music: s.music, bg: s.bgId, player: { fx: at.x / W, fy: at.y / H, skin: s.skin, jump: s.jumpH, speed: s.speed },
      level: s.level.map(o => ({ kind: o.kind, fx: o.x / W, fy: o.y / H, w: o.w, h: o.h, rot: o.rot, tex: o.tex, plain: o.plain, type: o.type, skin: o.skin, solid: o.solid, stat: o.stat, ang: o.ang, axis: o.axis, ctype: o.ctype, pts: o.pts, btype: o.btype, flip: o.flip })) };
  };
  const save = () => {                                                           // called after every user action in Create mode
    if (REC) return;
    saveDraft(snap());
    try { if (location.hash !== '#edit-' + shared.curDraft.id) history.replaceState(null, '', '#edit-' + shared.curDraft.id); } catch (e) {}
  };
  const layout = () => {
    const W = s.VW, H = s.VH, gnd = gh(), b = wb(), gt = gTop();
    const gx = s.scrolls && HZ ? b.x : 0, gw = s.scrolls && HZ ? b.w : W;
    s.matter.world.setBounds(b.x, b.y, b.w, b.h, 64, true, true, true, true); setScroll(cam.scrollX, cam.scrollY);
    s.ground.setPosition(gx + gw / 2, gt + gnd / 2).setSize(gw, gnd).setVisible(!TD); s.ground.tilePositionX = gx; s.groundGrass.setVisible(!TD);   // the pattern stays put as the ground grows; a maze has no ground
    if (s.groundBody) s.matter.world.remove(s.groundBody);
    if (!TD) { s.groundBody = Mt.Bodies.rectangle(gx + gw / 2, gt + gnd / 2, gw, gnd, { isStatic: true, label: 'solid', friction: .6, frictionStatic: .8 }); s.matter.world.add(s.groundBody); }
    s.groundGrass.setPosition(gx + gw / 2, gt + 6).setSize(gw, 12).updateDisplayOrigin();
    s.grid.setPosition(b.x + b.w / 2, b.y + b.h / 2).setSize(b.w, b.h).updateDisplayOrigin();
    s.backdrop.size();
    s.clouds.forEach(c => c.destroy()); s.clouds = [];
    const cloud = (x, y, sc) => [[0, 0, 90], [36, -12, 70], [-34, 6, 60]].forEach(([dx, dy, w]) =>
      s.clouds.push(s.add.ellipse(x + dx * sc, y + dy * sc, w * sc, w * .55 * sc, 0xffffff, .85).setDepth(-1)));
    for (let i = 0; i < (TD ? 0 : s.scrolls ? NS : 1); i++) {
      const ox = s.scrolls && HZ ? b.x + i * W : 0, oy = s.scrolls && !HZ ? b.y + i * H : 0;
      cloud(ox + W * .2, oy + H * .16, 1); cloud(ox + W * .72, oy + H * .1, 1.2); cloud(ox + W * .5, oy + H * .3, .8);
    }
    s.clouds.forEach(c => c.setVisible(s.bgId === 'clouds'));                    // a picture backdrop has its own sky
    if (TD) {                                                                    // floor tiles and a gold frame around the arena
      if (s.tdBg) s.tdBg.destroy();
      const g = s.add.graphics().setDepth(-3); g.fillStyle(0x1b2436, 1); g.fillRect(0, 0, W, H); g.fillStyle(0x2a3652, 1); g.fillRect(b.x, b.y, b.w, b.h); g.fillStyle(0x31405f, 1);
      for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) if ((i + j) % 2 === 0) g.fillRect(b.x + i * 40, b.y + j * 40, 40, 40);
      g.lineStyle(10, 0xffd23f, 1); g.strokeRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10); s.tdBg = g;
    }
    s.level.forEach(o => { clampObj(o); place(o); });
    s.player.setPosition(Phaser.Math.Clamp(s.player.x, b.x + 20, b.x + b.w - 20), Phaser.Math.Clamp(s.player.y, TD ? b.y + 20 : -1e9, gt - 30));
    updateSel();
  };
  if (s.rec && !TD) {                                                                   // the feed canvas isn't transparent: paint the same sky the editor shows
    const sky = s.textures.createCanvas('sky', 2, 256), c = sky.getContext(), gr = c.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#6ec3ff'); gr.addColorStop(1, '#e3f6ff'); c.fillStyle = gr; c.fillRect(0, 0, 2, 256); sky.refresh();
    s.add.image(0, 0, 'sky').setOrigin(0).setDisplaySize(s.VW, s.VH).setDepth(-5).setScrollFactor(0);
  }
  // the backdrop picture (not for Clouds): behind everything, moving slower than the level (parallax); its home is the
  // camera position that shows the level's ground (the bottom screen; sideways levels: the first screen)
  s.backdrop = addBackdrop(s);
  if (!TD) {
    s.backdrop.set(s.bgId);
    s.events.on('postupdate', () => { const b = wb(); s.backdrop.sync(cam, HZ ? (MODE === 'left' ? b.x + b.w - s.VW : b.x) : 0, b.y + b.h - s.VH); });
  }
  layout();
  s.scale.on('resize', layout);

  // ----- play mode: tap / click = jump (buffered for a moment); edit mode: use the current tool -----
  const pick = (px, py) => {
    const hit = (r, pad) => Math.abs(px - r.x) <= r.w / 2 + pad && Math.abs(py - r.y) <= r.h / 2 + pad;
    const hitO = (o, pad) => { const a = -o.ang * Math.PI / 180, dx = px - o.x, dy = py - o.y; return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= o.w / 2 + pad && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= o.h / 2 + pad; };   // inside the turned box
    if (!s.scrolls && hit(rectOf(s.player), 4)) return s.player;                 // in scrolling levels the character's start is fixed, so it can't be picked
    for (let i = s.level.length - 1; i >= 0; i--) if (hitO(s.level[i], 8)) return s.level[i];
    return null;
  };
  const overFixed = (px, py) => s.scrolls && Math.abs(px - s.player.x) <= PW / 2 + 4 && Math.abs(py - s.player.y) <= PH / 2 + 4;   // a scrolling level's character: menu only
  s.input.on('pointerdown', ptr => {
    if (ptr.rightButtonDown()) return;                                           // right-click is handled by the context menu
    if (!ptr.event || ptr.event.target !== s.game.canvas) return;                // a press on the toolbar / scroll buttons isn't a tap on the game
    if (!s.editing) {                                                            // playing: a maze steers toward the finger; a platformer is
      if (TD) s.steer = true; else if (!ptr.wasTouch) s.jumpAt = s.time.now;     // played with the touch controls (touchpad.js), a click jumps
      return;
    }
    if (s.tool === 'rotate' && s.sel && s.sel !== s.player) {                    // grab a corner handle: turn the object around its centre
      const wx = ptr.x / s.K + cam.scrollX, wy = ptr.y / s.K + cam.scrollY, so = s.sel, R = ptr.wasTouch ? 30 : 22;
      if (s.rotH.some(c => Math.hypot(c.x - wx, c.y - wy) <= R)) { s.rotDrag = { o: so, a0: so.ang, p0: Math.atan2(wy - so.y, wx - so.x) }; return; }
    }
    if (s.tool === 'scale' && s.sel && s.sel !== s.player) {                     // grab a square handle: resize from the opposite side
      const wx = ptr.x / s.K + cam.scrollX, wy = ptr.y / s.K + cam.scrollY, so = s.sel, R = ptr.wasTouch ? 28 : 16;
      let bi = -1, bd = R; s.scH.forEach((c, i) => { const d = Math.hypot(c.x - wx, c.y - wy); if (d <= bd) { bd = d; bi = i; } });
      if (bi >= 0) {
        const [sx, sy] = SCALE_PTS[bi], a = so.ang * DEG, cs = Math.cos(a), sn = Math.sin(a), ax = -sx * so.w / 2, ay = -sy * so.h / 2;
        s.scaleDrag = { o: so, sx, sy, w0: so.w, h0: so.h, cs, sn, anchor: { x: so.x + ax * cs - ay * sn, y: so.y + ax * sn + ay * cs } };
        return;
      }
    }
    let o = pick(ptr.x / s.K + cam.scrollX, ptr.y / s.K + cam.scrollY);
    const fixed = !o && overFixed(ptr.x / s.K + cam.scrollX, ptr.y / s.K + cam.scrollY); if (fixed) o = s.player;
    s.sel = o; updateSel();
    if (!o) { if (s.scrolls) s.pan = { sx: ptr.x, sy: ptr.y, cx: cam.scrollX, cy: cam.scrollY }; return; }   // dragging empty space scrolls a manual level
    if (ptr.wasTouch && s.tool === 'select') { clearTimeout(s.lp); s.lpAt = { x: ptr.x, y: ptr.y }; s.lp = setTimeout(() => { s.drag = null; const cr = s.game.canvas.getBoundingClientRect(), kk = cr.width / s.game.canvas.width; openObjMenu(cr.left + s.lpAt.x * kk, cr.top + s.lpAt.y * kk, o !== s.player, o); }, 550); }   // long-press = right-click
    if (fixed) return;                                                           // its start is fixed: a long-press opens the menu, nothing drags
    if (s.tool === 'select' || s.tool === 'scale') s.drag = { o, dx: ptr.x / s.K + cam.scrollX - (o === s.player ? s.player.x : o.x), dy: ptr.y / s.K + cam.scrollY - (o === s.player ? s.player.y : o.y) };
    if (s.tool === 'rotate' && o === s.player) toast('The character can\u2019t be rotated.');
    if (s.tool === 'scale' && o === s.player) toast('The character can\u2019t be scaled.');
  });
  s.input.on('pointermove', ptr => {
    if (s.scaleDrag) { s.doScale(ptr); return; }
    if (s.rotDrag) {                                                             // dragging a corner handle
      const d = s.rotDrag, o = d.o, wx = ptr.x / s.K + cam.scrollX, wy = ptr.y / s.K + cam.scrollY;
      let a = d.a0 + (Math.atan2(wy - o.y, wx - o.x) - d.p0) * 180 / Math.PI;
      const step = TD ? 45 : ptr.event && ptr.event.shiftKey ? 15 : 1; a = Math.round(a / step) * step;
      const near = Math.round(a / 45) * 45; if (Math.abs(a - near) <= 3) a = near;   // sticks to 0 / 45 / 90 ... when close
      o.ang = ((a % 360) + 360) % 360; d.moved = true; if (!TD) clampObj(o); place(o); updateSel();   // maze: turning never moves the object
      return;
    }
    if (s.lp && s.lpAt && Math.hypot(ptr.x - s.lpAt.x, ptr.y - s.lpAt.y) > 10 * s.K) { clearTimeout(s.lp); s.lp = null; }
    if (s.pan) {
      if (HZ) setScroll(s.pan.cx - (ptr.x - s.pan.sx) / s.K, cam.scrollY); else setScroll(cam.scrollX, s.pan.cy - (ptr.y - s.pan.sy) / s.K);
      return;
    }
    s.dragTo(ptr);
  });
  const SCALE_LIM = { ball: [14, 90], collectable: [14, 80], finish: [16, 80], enemy: [20, 80], liquid: [40, 900], spring: [20, 300] };   // smallest / largest width; others use 20..900 and 8..900 high
  const UNIFORM = { ball: 1, collectable: 1, finish: 1, enemy: 1 };                         // these keep their proportions
  const scaleOf = (o, X) => { const v = X ? o.w : o.h; return TD ? Math.max(1, Math.round(v / 40)) : Math.round(v / DEF[o.kind][X ? 'w' : 'h'] * 100) / 100; };   // the numbers shown as Scale x / Scale y (in the object's own turned frame)
  s.doScale = ptr => {
    const d = s.scaleDrag, o = d.o, wx = ptr.x / s.K + cam.scrollX, wy = ptr.y / s.K + cam.scrollY, ex = wx - d.anchor.x, ey = wy - d.anchor.y;
    const lx = ex * d.cs + ey * d.sn, ly = -ex * d.sn + ey * d.cs;                 // pointer in the object's turned frame, from the fixed opposite side
    const [lo, hi] = SCALE_LIM[o.kind] || [20, 900], loH = SCALE_LIM[o.kind] ? lo : 8, sn5 = v => TD ? Math.max(40, Math.round(v / 40) * 40) : Math.round(v / 5) * 5;
    let nw = d.sx ? d.sx * lx : d.w0, nh = d.sy ? d.sy * ly : d.h0;
    if (TD) {                                                                    // maze: only whole grid cells, one square at a time
      const g = v => Phaser.Math.Clamp(Math.max(40, Math.round(v / 40) * 40), 40, 640);
      nw = d.sx ? g(nw) : d.w0; nh = d.sy ? g(nh) : d.h0;
      if (o.kind === 'collectable') { const m = d.sx && d.sy ? Math.max(nw, nh) : d.sx ? nw : nh; nw = nh = m; }
    } else if (UNIFORM[o.kind] || (ptr.event && ptr.event.shiftKey && d.sx && d.sy)) {  // keep proportions
      let f = d.sx && d.sy ? Math.max(nw / d.w0, nh / d.h0) : d.sx ? nw / d.w0 : nh / d.h0;
      f = Phaser.Math.Clamp(f, lo / d.w0, hi / d.w0); nw = Math.round(d.w0 * f); nh = Math.round(d.h0 * f);
    } else { nw = d.sx ? Phaser.Math.Clamp(sn5(nw), lo, hi) : d.w0; nh = d.sy ? Phaser.Math.Clamp(sn5(nh), loH, 900) : d.h0; }   // only the dragged side snaps
    if (o.kind === 'collectable') nh = nw;
    o.w = nw; o.h = nh;
    const cx = d.sx * nw / 2, cy = d.sy * nh / 2;                                  // the centre sits half the new size from the fixed side
    o.x = d.anchor.x + cx * d.cs - cy * d.sn; o.y = d.anchor.y + cx * d.sn + cy * d.cs;
    d.moved = true; if (TD) { gsnap(o); clampObj(o); }
    if (o.kind === 'triangle') { o.spr.destroy(); o.spr = mkSpr(o); }              // a triangle's picture is built from its size
    place(o); updateSel();
  };
  s.dragTo = ptr => {
    const d = s.drag; if (!d) return;
    d.moved = true;
    const sn = v => Math.round(v / 10) * 10, b = wb(), wx = ptr.x / s.K + cam.scrollX, wy = ptr.y / s.K + cam.scrollY;
    if (d.o === s.player) {
      const nx = Phaser.Math.Clamp(wx - d.dx, b.x + 20, b.x + b.w - 20), ny = Phaser.Math.Clamp(wy - d.dy, b.y + 24, gTop() - 24);
      pReset(TD ? cellC(nx) : nx, TD ? cellC(ny) : ny);
    } else { d.o.x = sn(wx - d.dx); d.o.y = sn(wy - d.dy); gsnap(d.o); clampObj(d.o); place(d.o); }
    updateSel();
  };
  s.input.on('wheel', (p, over, dx, dy) => {                                     // mouse wheel / trackpad scrolls a manual level while editing
    if (!s.editing || !s.scrolls) return;
    const d = HZ ? (Math.abs(dx) > Math.abs(dy) ? dx : dy) : dy;
    if (HZ) s.scrollBy(d, 0); else s.scrollBy(0, d);
  });
  const endDrag = () => { clearTimeout(s.lp); s.lp = null; s.pan = null; s.steer = false; if (s.rotDrag) { const m = s.rotDrag.moved; s.rotDrag = null; if (m) save(); } if (s.scaleDrag) { const m = s.scaleDrag.moved; s.scaleDrag = null; if (m) save(); } const d = s.drag; s.drag = null; if (d && d.moved) save(); };
  s.input.on('pointerup', endDrag); s.input.on('pointerupoutside', endDrag);
  s.game.canvas.addEventListener('contextmenu', e => {                           // right-click: an object gets its own menu, empty space gets the add menu (+ tool)
    if (!s.editing) return;
    e.preventDefault();
    const r = s.game.canvas.getBoundingClientRect(), kk = r.width / s.VW, wx = (e.clientX - r.left) / kk + cam.scrollX, wy = (e.clientY - r.top) / kk + cam.scrollY;
    const o = pick(wx, wy) || (overFixed(wx, wy) ? s.player : null);
    if (o) { s.sel = o; updateSel(); openObjMenu(e.clientX, e.clientY, o !== s.player, o); }
  });
  ['SPACE', 'UP', 'W'].forEach(key => s.input.keyboard.on('keydown-' + key, e => { if (!e.repeat && !s.editing) s.jumpAt = s.time.now; }));
  const removeSel = () => {                                                      // removes the selected object (Delete / Backspace / right-click menu)
    const o = s.sel; if (!s.editing || !o) return;
    if (o === s.player) { toast('The character can\u2019t be deleted.'); return; }
    if (o.body) { s.matter.world.remove(o.body); o.body = null; }                // the physics body goes with the picture
    o.spr.destroy(); if (o.grass) o.grass.destroy(); if (o.wave) o.wave.destroy();
    s.level.splice(s.level.indexOf(o), 1); s.sel = null; updateSel(); save();
  };
  const nudge = (dx, dy, e) => {                                                 // arrow keys: fine moves with the pointer tool (1px, Shift = 10px)
    const o = s.sel; if (!s.editing || s.tool !== 'select' || !o) return;
    const n = TD ? 40 : e && e.shiftKey ? 10 : 1;                                // maze: one grid cell per key press
    const b = wb();
    if (o === s.player && s.scrolls) return;                                     // a scrolling level's character start is fixed
    if (o === s.player) pReset(Phaser.Math.Clamp(TD ? cellC(s.player.x + dx * n) : s.player.x + dx * n, b.x + 20, b.x + b.w - 20), Phaser.Math.Clamp(TD ? cellC(s.player.y + dy * n) : s.player.y + dy * n, b.y + 24, gTop() - 24));
    else { o.x += dx * n; o.y += dy * n; gsnap(o); clampObj(o); place(o); }
    updateSel(); save();
  };
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const onArrow = e => {                                                         // real DOM key events, so each key press moves exactly once
    if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) || !s.editing) return;
    if (!s.sel) {                                                                // nothing selected: the arrow keys scroll a manual level
      const a = ARROWS[e.key];
      if (a && s.scrolls) { e.preventDefault(); s.scrollBy(a[0] * (e.shiftKey ? 400 : 80), a[1] * (e.shiftKey ? 400 : 80)); }
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeSel(); return; }   // any tool
    const d = ARROWS[e.key];
    if (!d || s.tool !== 'select') return;
    e.preventDefault(); nudge(d[0], d[1], e);
  };
  addEventListener('keydown', onArrow);
  const unarrow = () => removeEventListener('keydown', onArrow);
  s.events.once('shutdown', unarrow); s.events.once('destroy', unarrow);

  s.api = {
    setEditing(on) {
      const was = s.editing; s.editing = on; s.drag = null; resetGoals();
      if (on && !was && s.start) { calm(); pReset(s.start.x, s.start.y); }       // back to Create: the character returns to its starting spot (in Create mode its position is the start)
      if (!on && (was || !s.start)) s.start = { x: s.player.x, y: s.player.y };                      // "Play again" returns here
      if (on) { s.matter.world.pause(); s.pv(0, 0); s.locked = false; }
      else { s.matter.world.resume(); pReset(s.player.x, s.player.y); s.sel = null; s.view(); }
      s.grid.setVisible(on); updateSel(); updateHud();
    },
    setTool(t) { s.tool = t; s.drag = null; s.rotDrag = null; s.scaleDrag = null; updateSel(); },
    removeSelected() { removeSel(); },
    duplicateSelected() {                                                        // an exact copy in the same place: same size, turn, material and settings
      const o = s.sel; if (!s.editing || !o || o === s.player) return;
      const c = makeObj(o.kind, o.x, o.y, { w: o.w, h: o.h, ang: o.ang, tex: o.tex, plain: o.plain, type: o.type, skin: o.skin, axis: o.axis, ctype: o.ctype, pts: o.pts, btype: o.btype, flip: o.flip });
      c.w = o.w; c.h = o.h; c.stat = o.stat; c.solid = o.solid;
      s.level.push(c); place(c); s.sel = c; updateSel(); updateHud(); save();
    },
    props(o) {                                                                   // the fields the Properties toolbox shows
      if (o === s.player) return [...(TD ? [] : [{ k: 'jump', label: 'Jump height', unit: 'px', value: s.jumpH, min: 20, max: 400 }]),
        { k: 'speed', label: 'Speed', unit: 'px/s', value: s.speed, min: 40, max: 600, disabled: s.auto && s.hz }];
      const b = wb(), f = [];
      if (o.kind === 'collectable') f.push({ k: 'pts', label: 'Points', value: o.pts, min: 0, max: 10000 });
      [['scalex', 'Scale x', true], ['scaley', 'Scale y', false]].forEach(([k, label, X]) => f.push(TD ? { k, label, value: scaleOf(o, X), min: 1, max: 16 } : { k, label, value: scaleOf(o, X), min: .1, max: 10, dec: true }));   // maze: whole grid cells; platformer: any factor
      if (o.kind !== 'liquid' && !TD) f.push({ k: 'stat', label: 'Static', bool: true, value: o.stat !== false });   // pools always stay put
      if (o.kind === 'triangle') f.push({ k: 'flip', label: 'Flip direction', bool: true, value: !!o.flip });
      if (TD) { const e = ext(o), cw = Math.max(1, Math.round(e.w / 40)), ch = Math.max(1, Math.round(e.h / 40));   // maze: top-left grid cell, counted from 1
        f.push({ k: 'gx', label: 'Column', value: Math.round((o.x - cw * 20 - 40) / 40) + 1, min: 1, max: 17 - cw }, { k: 'gy', label: 'Row', value: Math.round((o.y - ch * 20 - 40) / 40) + 1, min: 1, max: 17 - ch });
        return f; }
      f.push({ k: 'ang', label: 'Rotation', unit: '\u00b0', value: o.ang, min: 0, max: 360 });
      f.push({ k: 'x', label: 'x', value: o.x, min: Math.round(b.x), max: Math.round(b.x + b.w) }, { k: 'y', label: 'y', value: o.y, min: Math.round(b.y), max: Math.round(b.y + b.h) });
      return f;
    },
    setProp(o, k, v) {
      if (!s.editing || !o) return;
      if (o === s.player) {
        if (k === 'jump') s.jumpH = Phaser.Math.Clamp(Math.round(v), 20, 400); else if (k === 'speed') s.speed = Phaser.Math.Clamp(Math.round(v), 40, 600);
      } else if (k === 'flip') { o.flip = !!v; o.spr.destroy(); o.spr = mkSpr(o); place(o); }
      else if (k === 'pts') { o.pts = Math.max(0, Math.min(10000, Math.round(v))); }
      else if (k === 'solid') { o.solid = !!v; place(o); }
      else if (k === 'stat') {                                                   // static <-> free physics body
        o.stat = !!v;
        place(o);
      }
      else if (k === 'ang') { o.ang = ((Math.round(TD ? Math.round(v / 45) * 45 : v) % 360) + 360) % 360; if (!TD) clampObj(o); place(o); }
      else if (k === 'scalex' || k === 'scaley') {                               // maze = size in cells, platformer = factor of the default size
        const X = k === 'scalex', d0 = DEF[o.kind], L = SCALE_LIM[o.kind], lim = L || [20, 900], uni = UNIFORM[o.kind] || o.kind === 'enemy';
        const n = TD ? Phaser.Math.Clamp(Math.round(v), 1, 16) : Phaser.Math.Clamp(+v, .1, 10);
        if (TD && !uni && n === scaleOf(o, X)) { updateSel(); return; }
        let nw = o.w, nh = o.h;
        if (uni) { nw = Phaser.Math.Clamp(TD ? n * 40 : d0.w * n, lim[0], lim[1]); nh = TD || o.kind === 'collectable' || o.kind === 'ball' || o.kind === 'enemy' ? nw : nw * d0.h / d0.w; }
        else if (X) nw = Phaser.Math.Clamp(TD ? n * 40 : d0.w * n, lim[0], lim[1]);
        else nh = Phaser.Math.Clamp(TD ? n * 40 : d0.h * n, L ? lim[0] : 8, L ? lim[1] : 900);
        o.w = Math.round(nw * 10) / 10; o.h = Math.round(nh * 10) / 10;
        if (o.kind === 'triangle') { o.spr.destroy(); o.spr = mkSpr(o); }
        if (TD) gsnap(o); clampObj(o); place(o);
      }
      else if (k === 'gx' || k === 'gy') {                                         // maze: set the top-left grid cell
        const e = ext(o), n = Math.max(1, Math.round((k === 'gx' ? e.w : e.h) / 40)), c = Phaser.Math.Clamp(Math.round(v), 1, 17 - n);
        o[k === 'gx' ? 'x' : 'y'] = 40 + (c - 1) * 40 + n * 20; clampObj(o); place(o);
      }
      else if (k === 'x' || k === 'y') { o[k] = Math.round(v); gsnap(o); clampObj(o); place(o); }
      updateSel(); save();
    },
    screenRect(o) {                                                              // the object's box in page coordinates
      const r = o === s.player ? rectOf(o) : { x: o.x, y: o.y, ...ext(o) }, c = s.game.canvas.getBoundingClientRect(), kk = c.width / s.VW, x = c.left + (r.x - cam.scrollX) * kk, y = c.top + (r.y - cam.scrollY) * kk; r.w *= kk; r.h *= kk;
      return { left: x - r.w / 2, right: x + r.w / 2, top: y - r.h / 2, bottom: y + r.h / 2, width: r.w };
    },
    restyle(o, v) {                                                              // switch skin / material / direction in place: position never changes
      if (!s.editing || !o) return;
      if (o === s.player) s.setSkin(v.skin);
      else if (o.kind === 'enemy') { o.skin = v.skin; o.spr.setTexture('enemy_' + o.type + '_' + o.skin); }
      else if (o.kind === 'ball') { o.btype = v.btype; o.spr.setTexture('ball_' + o.btype); place(o); }
      else if (o.kind === 'liquid') { o.tex = v.tex; o.spr.setTexture(v.tex); place(o); }
      else if (o.kind === 'collectable') { o.ctype = v.ctype; o.spr.setTexture('col_' + o.ctype); }
      else if (o.kind === 'spring') { o.ang = v.rot * 90; clampObj(o); place(o); }
      else if (o.kind === 'floor' || o.kind === 'wall' || o.kind === 'triangle') {
        o.tex = v.tex; if (o.kind !== 'triangle') { if (o.spr.type === 'TileSprite' && isMat(v.tex)) o.spr.setTexture(matKey(v.tex)); else { o.spr.destroy(); o.spr = mkSpr(o); } }   // a slope is redrawn by place()
        if (o.kind !== 'wall') { if (v.plain && o.grass) { o.grass.destroy(); o.grass = null; } else if (!v.plain && !o.grass && !TD) o.grass = s.add.tileSprite(0, 0, 10, 6, 'mat_grass').setTileScale(matScale()).setDepth(1); o.plain = !!v.plain; }
        place(o);
      }
      updateSel(); save();
    },
    snapshot() { save(); return snap(); },
    music() { return s.music; },
    bg() { return s.bgId; },
    setBg(id) { s.bgId = id; s.backdrop.set(id); s.clouds.forEach(c => c.setVisible(id === 'clouds')); save(); },   // the toolbar's Background menu
    setMusic(id) { s.music = id; save(); },                                       // the toolbar's Music menu
    previewMusic(on) { s.musicPreview = on; },
    setVerify(on) { s.verify = on; },
    freeze() { s.finished = true; s.matter.world.pause(); calm(); },
    check() {                                                                    // is there an objective players can complete?
      if (TD) return s.level.some(o => o.kind === 'finish') ? { ok: true } : { ok: false, msg: 'Your maze needs a finish line before it can be published. Add one from the + menu (Objectives).' };
      if (s.level.some(o => o.kind === 'finish' || o.kind === 'collectable')) return { ok: true };   // a finish line, or coins to collect
      return { ok: false, msg: 'Your level needs an objective before it can be published. Add a finish line or some coins from the + menu (Objectives).' };
    },
    restart() {                                                                  // from the Level complete card
      resetGoals(); updateHud(); const st = s.start || { x: s.player.x, y: s.player.y };
      calm(); pReset(st.x, st.y); s.matter.world.resume(); s.view();
    },
    addObject(kind, x, y, variant) {
      if (kind === 'player') {                                                   // there is only one character: this moves it here and changes its skin
        s.setSkin(variant.skin);
        // changing the skin never moves the character: it stays exactly where it was
        if (!s.scrolls) { s.sel = s.player; updateSel(); }                        // (in scrolling levels the character can't be selected)
        save(); return;
      }
      if (TD) { x = y = 320 + (s.level.length % 5) * 20; }                          // new things land near the middle of the arena
      const o = makeObj(kind, Math.round((x + cam.scrollX) / 10) * 10, Math.round((y + cam.scrollY) / 10) * 10, variant);
      s.level.push(o); gsnap(o); clampObj(o); place(o); s.sel = o; updateSel(); updateHud(); save();
    }
  };
  if (s.scrolls && !s.rec && !shared.curPub) {                                          // "screen 1 / 3" bar with buttons, shown while editing
    const bar = mk('div', 'cscroll'), dots = mk('span', 'csdots'), lbl = mk('span'), W3 = () => (HZ ? s.VW : s.VH);
    for (let i = 0; i < NS; i++) dots.appendChild(document.createElement('i'));
    const go = d => {                                                            // one screen at a time, snapping to screen edges
      const ax = HZ ? 'scrollX' : 'scrollY', size = W3(), b = wb(), lo = HZ ? b.x : b.y, hi = lo + (HZ ? b.w : b.h) - size;
      s.tweens.add({ targets: cam, [ax]: Phaser.Math.Clamp(Math.round(cam[ax] / size) * size + d * size, lo, hi), duration: 220, ease: 'Sine.easeInOut' });
    };
    const mkb = (txt, d, title) => { const b = mk('button', 'csb'); b.innerHTML = gico(txt); b.type = 'button'; b.title = title; b.addEventListener('click', () => go(d)); return b; };
    const prev = mkb(HZ ? 'left' : 'up', -1, HZ ? 'Scroll left' : 'Scroll up'), next = mkb(HZ ? 'right' : 'down', 1, HZ ? 'Scroll right' : 'Scroll down');
    bar.append(prev, dots, lbl, next); createView.appendChild(bar);
    let last = '';
    s.scrollUi = () => {
      const size = W3(), v = HZ ? cam.scrollX : cam.scrollY, fwd = MODE === 'right' || MODE === 'bottom';
      const idx = Phaser.Math.Clamp(Math.round((fwd ? v : -v) / size), 0, NS - 1), key = s.editing + ':' + idx + ':' + Math.round(v);
      if (key === last) return; last = key;
      bar.hidden = !s.editing; lbl.textContent = 'Screen ' + (idx + 1) + ' / ' + NS;
      [...dots.children].forEach((d, i) => d.classList.toggle('on', i === (MODE === 'left' ? NS - 1 - idx : idx)));   // dots run in the direction you scroll
      const b = wb(); prev.disabled = v <= (HZ ? b.x : b.y) + 1; next.disabled = v >= (HZ ? b.x + b.w : b.y + b.h) - size - 1;
    };
  }
  s.padUi = touchScreen() ? addTouchPad(s) : null;                             // touch screens: left / right + jump (platformer), four-way d-pad (maze)
  if (!s.rec) shared.pscene = s;
  s.api.setEditing(s.rec ? false : shared.editState.on); s.api.setTool(s.rec ? 'select' : shared.editState.tool); s.t0 = null;
}

