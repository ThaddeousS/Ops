// Note Drop, a reflex game made in the creator: coloured piano keys along the bottom, a ring (the hit circle) above
// each, and notes falling down the lanes in the keys' colours. Tapping a lane (or its key, or number keys 1..n) as its
// note crosses the hit circle plays that note, so playing it right plays the song: one of SONGS, public domain tunes,
// each note's lane coming from its pitch (laneOf: low notes left, high notes right). Perfect / Good by how close the tap
// is (PERFECT_MS / GOOD_MS), a streak bonus; a note that gets past is a Miss. A long note (hold > 0, drawn with a tail) has to be held
// until its tail has run into the circle: its points count once for the tap and again for each third of the tail held, so
// up to x4 (HOLD_MULT); letting go early cuts its sound off and keeps the multiplier reached. No speed-up and no strikes: the run ends
// when the song does. No background music (the notes are the music; games/sfx.js playPiano).
// Settings: the song (SONGS), how fast the notes fall (SPEEDS: ms from the top to the hit circle; the song's tempo stays
// the same), how many lanes (LANES, 3 to 6; colours LANE_COLS). Use Images (Premium, games/faces.js): img0..img5,
// one per lane, shown inside that lane's notes, rimmed in its colour; imgBy<k> a web picture's credit.
// Record: { id, mode: 'notedrop', song, speed, lanes, useImgs, img0..img5, imgBy0..5, updated, name, level: [], player: {} }.
import { bgSvg, scenery } from '../scenery.js';
import { PICTURES, isWebPic, picImg, picOf } from '../pictured/engine.js';
import { COLOURS, colourOf } from '../target/engine.js';
import { playPiano, playSfx } from '../sfx.js';
import { canvasDensity } from '../density.js';
import { countdown, onTouch } from '../countdown.js';

// a song: note names with octave, ':beats' when not one beat, 'R' a rest. hold: how long (ms) a note over a beat has to be
// held, a little less than it lasts so there's time to let go before the next one; 0 for a plain tap
const NOTE_NUM = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function parse(src, bpm) {
  const beat = 60000 / bpm, out = [];
  let t = 0;
  src.trim().split(/\s+/).forEach(tok => {
    const [nm, b] = tok.split(':'), beats = b ? +b : 1;
    if (nm !== 'R') {
      const m = /^([A-G])(#?)(\d)$/.exec(nm);
      out.push({ t, midi: 12 * (+m[3] + 1) + NOTE_NUM[m[1]] + (m[2] ? 1 : 0), dur: beats * beat, hold: beats > 1.2 ? beats * beat * .85 : 0 });
    }
    t += beats * beat;
  });
  return out;
}
const TW1 = 'C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2', TW2 = 'G4 G4 F4 F4 E4 E4 D4:2';
const ODE1 = 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4', ODE2 = ODE1 + ' D4:1.5 C4:.5 C4:2';
const FJ = 'C4 D4 E4 C4 C4 D4 E4 C4 E4 F4 G4:2 E4 F4 G4:2 G4:.5 A4:.5 G4:.5 F4:.5 E4 C4 G4:.5 A4:.5 G4:.5 F4:.5 E4 C4 C4 G3 C4:2 C4 G3 C4:2';
const JB = 'E4 E4 E4:2 E4 E4 E4:2 E4 G4 C4:1.5 D4:.5 E4:4';
export const SONGS = [
  { id: 'twinkle', name: 'Twinkle Twinkle Little Star', bpm: 100, src: [TW1, TW2, TW2, TW1].join(' ') },
  { id: 'ode', name: 'Ode to Joy', bpm: 112, src: ODE1 + ' E4:1.5 D4:.5 D4:2 ' + ODE2 + ' D4 D4 E4 C4 D4 E4:.5 F4:.5 E4 C4 D4 E4:.5 F4:.5 E4 D4 C4 D4 G3:2 ' + ODE2 },
  { id: 'mary', name: 'Mary Had a Little Lamb', bpm: 116, src: 'E4 D4 C4 D4 E4 E4 E4:2 D4 D4 D4:2 E4 G4 G4:2 E4 D4 C4 D4 E4 E4 E4 E4 D4 D4 E4 D4 C4:4' },
  { id: 'frere', name: 'Fr\u00e8re Jacques', bpm: 112, src: FJ },
  { id: 'jingle', name: 'Jingle Bells', bpm: 132, src: JB + ' F4 F4 F4:1.5 F4:.5 F4 E4 E4 E4:.5 E4:.5 E4 D4 D4 E4 D4:2 G4:2 ' + JB + ' F4 F4 F4:1.5 F4:.5 F4 E4 E4 E4:.5 E4:.5 G4 G4 F4 D4 C4:4' }
].map(s => ({ ...s, notes: parse(s.src, s.bpm) }));
export const songOf = id => SONGS.find(s => s.id === id) || SONGS[0];
// fall: ms a note takes from the top of the lanes to its hit circle
export const SPEEDS = [
  { id: 'slow', name: 'Slow', fall: 2600 },
  { id: 'normal', name: 'Normal', fall: 2000 },
  { id: 'fast', name: 'Fast', fall: 1500 },
  { id: 'crazy', name: 'Crazy', fall: 1100 }
];
export const speedOf = id => SPEEDS.find(x => x.id === id) || SPEEDS[1];
export const LANES = { min: 3, max: 6, def: 4 };
const LANE_COLS = { 3: ['red', 'green', 'blue'], 4: ['red', 'yellow', 'green', 'blue'], 5: ['red', 'orange', 'yellow', 'green', 'blue'], 6: ['red', 'orange', 'yellow', 'green', 'blue', 'purple'] };
export const BG = ['#120f2a', '#2a1f4f'];
export const PERFECT_MS = 70, GOOD_MS = 150;
export const PTS = { perfect: 100, good: 50, streak: 5, streakMax: 50 };         // streak: +5 per note of the streak, at most +50
export const HOLD_MULT = 4, HOLD_GRACE = 100;                                    // a held note's best multiplier; letting go this many ms early still counts
export { COLOURS };

export function tidyNoteDrop(r) {
  r.song = songOf(r.song).id; r.speed = speedOf(r.speed).id;
  const n = Math.round(+r.lanes); r.lanes = n >= LANES.min && n <= LANES.max ? n : LANES.def;
  r.useImgs = r.useImgs === true;
  for (let k = 0; k < LANES.max; k++) {
    const id = r['img' + k], web = typeof id === 'string' && isWebPic(id);
    if (!web && !PICTURES.some(p => p.id === id)) delete r['img' + k];             // gallery pictures and searched ones only
    const by = r['imgBy' + k];
    if (web && typeof by === 'string' && by) r['imgBy' + k] = by.replace(/[<>&"'`]/g, '').slice(0, 40); else delete r['imgBy' + k];
  }
  return r;
}
export const laneCol = (r, k) => colourOf(LANE_COLS[r.lanes][k]);
export const laneImg = (r, k) => r.useImgs && k < r.lanes && r['img' + k] ? r['img' + k] : null;
// the lane of each pitch of a song with n lanes: its rank among the song's pitches, spread over the lanes (or, with
// more pitches than lanes, neighbouring pitches sharing one)
export function laneOf(song, n) {
  const ps = [...new Set(song.notes.map(x => x.midi))].sort((a, b) => a - b), u = ps.length;
  const m = new Map(ps.map((p, i) => [p, u <= n ? (u === 1 ? 0 : Math.round(i * (n - 1) / (u - 1))) : Math.floor(i * n / u)]));
  return p => m.get(p);
}
export const songLen = s => { const l = s.notes[s.notes.length - 1]; return l.t + l.dur; };
export const maxPoints = s => s.notes.reduce((t, x, i) => t + (PTS.perfect + Math.min(PTS.streakMax, i * PTS.streak)) * (x.hold ? HOLD_MULT : 1), 0);
export const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);

const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16), ch = s => Math.round(f > 0 ? ((n >> s) & 255) + (255 - ((n >> s) & 255)) * f : ((n >> s) & 255) * (1 + f)); return `rgb(${ch(16)},${ch(8)},${ch(0)})`; };
const gradDef = (id, col) => `<radialGradient id="${id}" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="${shade(col.c, .5)}"/><stop offset=".55" stop-color="${col.c}"/><stop offset="1" stop-color="${col.d}"/></radialGradient>`;
const picSym = (id, img) => `<symbol id="${id}" viewBox="0 0 960 720" preserveAspectRatio="xMidYMid slice"><image href="${picOf(img).src}" width="960" height="720"/></symbol>`;
// one note (SVG): a glossy ball, or its picture in a ring of its colour
const noteAt = (cx, cy, r, col, gid, sym) => sym
  ? `<clipPath id="${sym}c${cx | 0}_${cy | 0}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath><g clip-path="url(#${sym}c${cx | 0}_${cy | 0})"><use href="#${sym}" x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}"/></g><circle cx="${cx}" cy="${cy}" r="${r * .93}" fill="none" stroke="${col.c}" stroke-width="${r * .16}"/>`
  : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${gid})"/><ellipse cx="${cx - r * .32}" cy="${cy - r * .38}" rx="${r * .3}" ry="${r * .2}" fill="#fff" opacity=".45" transform="rotate(-25 ${cx - r * .32} ${cy - r * .38})"/>`;
export function noteIconSvg(col, img) {                                          // a button icon (40 x 40); img: a picture id or null
  const id = 'ni' + col.id;
  return `<svg viewBox="0 0 40 40"><defs>${gradDef(id + 'g', col)}${img ? picSym(id, img) : ''}</defs>${noteAt(20, 20, 15, col, id + 'g', img ? id : null)}</svg>`;
}
// the thumbnail: the lanes, keys and hit circles, and the song's first notes falling
export function noteDropSvg(recIn, uid = '') {
  const r = tidyNoteDrop({ ...recIn }), id = 'nd' + String(uid).replace(/[^\w-]/g, ''), n = r.lanes, s = songOf(r.song), lane = laneOf(s, n);
  const lw = 240 / n, hitY = 128, keyY = 146, nr = Math.min(lw * .3, 13), px = (hitY - 8) / 1700;   // px per ms of song
  let defs = `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BG[0]}"/><stop offset="1" stop-color="${BG[1]}"/></linearGradient>`, t = '';
  for (let k = 0; k < n; k++) {
    const col = laneCol(r, k), x = k * lw;
    defs += gradDef(id + 'b' + k, col); if (laneImg(r, k)) defs += picSym(id + 's' + k, laneImg(r, k));
    t += `<rect x="${x}" y="0" width="${lw}" height="${keyY}" fill="${col.c}" opacity="${k % 2 ? .06 : .1}"/>`;
    t += `<circle cx="${x + lw / 2}" cy="${hitY}" r="${nr * 1.15}" fill="none" stroke="${col.c}" stroke-width="2.4"/>`;
    t += `<rect x="${x + 1.5}" y="${keyY}" width="${lw - 3}" height="${180 - keyY + 6}" rx="4" fill="${col.c}"/><rect x="${x + 1.5}" y="${keyY}" width="${lw - 3}" height="6" fill="#fff" opacity=".35"/>`;
  }
  s.notes.slice(0, 9).forEach((nt, i) => {                                        // the first note just reaching its circle
    const y = hitY - (nt.t - s.notes[0].t) * px * .9 - 4 * (i === 0 ? 0 : 1);
    if (y < -nr) return;
    const k = lane(nt.midi), x = k * lw + lw / 2, im = laneImg(r, k);
    t += noteAt(x, y, nr, laneCol(r, k), id + 'b' + k, im ? id + 's' + k : null);
  });
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs><rect width="240" height="180" fill="url(#${id}g)"/>${bgSvg(r, 0, 0, 240, 180)}${t}</svg>`;
}

// plays the start of a song on the piano (the creator's song buttons); returns a stop function
export function previewSong(id, notes = 10) {
  const s = songOf(id), ts = s.notes.slice(0, notes).map(n => setTimeout(() => playPiano(midiHz(n.midi), n.dur / 1000, .3), n.t));
  return () => ts.forEach(clearTimeout);
}

// playNoteDrop(parent, rec, opts) -> { stop }. opts: top (keep clear of a score bar), keys (number keys 1..n and
// A S D F G H play the lanes), onStart(), onScore(points, stats), onOver(stats). stats: { points, hit, perfect, good,
// miss, total, streak, best, long, held } (long: how many notes have a tail, held: how many were held to the end).
const LEAD_MS = 500, END_MS = 900;
const KEYS = 'asdfgh';
export function playNoteDrop(parent, recIn, opts = {}) {
  const rec = tidyNoteDrop({ ...recIn }), song = songOf(rec.song), n = rec.lanes, fall = speedOf(rec.speed).fall, lane = laneOf(song, n);
  parent.textContent = '';
  const cv = document.createElement('canvas'); cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none';
  parent.appendChild(cv);
  const g = cv.getContext('2d');
  const said = (k, f) => { for (let i = fx.length - 1; i >= 0; i--) if (fx[i].k === k) fx.splice(i, 1); fx.push({ k, ...f }); };   // one Perfect / Good / Miss per lane at a time
  const notes = song.notes.map(x => ({ ...x, k: lane(x.midi), res: null, at: 0, val: 0, mult: 1, holding: false, let: null, mute: null })), pics = [], fx = [], held = new Map(), pressAt = new Array(n).fill(-1e9);
  const st = { points: 0, hit: 0, perfect: 0, good: 0, miss: 0, total: notes.length, streak: 0, best: 0, long: notes.filter(x => x.hold).length, held: 0 };
  const isHeld = k => [...held.values()].includes(k);                            // held: pointer id or key code -> its lane
  let W = 0, H = 0, dpr = 1, stopped = false, count = null, raf = 0, phase = 'load', t0 = 0, songAt = 0, overAt = 0;
  const dens = canvasDensity();                                                  // device px per CSS px, lowered when frames run slow (density.js)
  const layout = () => {
    const w = parent.clientWidth, h = parent.clientHeight; if (!w || !h) return;
    const k = dens.k(w, h);
    if (w === W && h === H && k === dpr) return;
    W = w; H = h; dpr = k; cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  };
  // geometry: the lanes take at most 560 px in the middle; keys along the bottom, the hit circles just above them
  const top = () => Math.max(0, opts.top || 0) + 12, chipH = () => Math.max(34, Math.min(46, H * .06));
  const boardW = () => Math.min(W, 560), bx = () => (W - boardW()) / 2, lw = () => boardW() / n;
  const keyH = () => Math.max(64, Math.min(150, H * .15)), keyY = () => H - keyH();
  const nr = () => Math.max(14, Math.min(lw() * .32, 34)), hitY = () => keyY() - nr() * 1.6;
  const startY = () => top() + chipH() + 26;                                     // where notes come into view
  const yAt = (t, now) => hitY() - (t - (now - songAt)) / fall * (hitY() - startY());
  const scene = scenery(rec);                                                     // the background picture, if one is set (scenery.js)
  Promise.all([scene.ready, ...Array.from({ length: n }, (_, k) => { const id = laneImg(rec, k); return id ? picImg(id).then(im => { pics[k] = im; }, () => {}) : null; })])
    .then(() => { if (!stopped) { phase = 'intro'; t0 = performance.now(); count = countdown(parent, 'Play each note as it reaches its circle', (opts.keys ? onTouch('Tap its key', 'Click its key or press 1 to ' + n) : 'Tap its key') + ', and hold the ones with a tail', () => stopped); } });

  const judge = (k, now) => {                                                    // a tap on lane k: the nearest open note there in reach
    pressAt[k] = now;
    if (phase !== 'play') return;
    const st0 = now - songAt;
    let best = null;
    notes.forEach(x => { if (!x.res && x.k === k && Math.abs(x.t - st0) <= GOOD_MS && (!best || Math.abs(x.t - st0) < Math.abs(best.t - st0))) best = x; });
    if (!best) return;
    const d = Math.abs(best.t - st0), res = d <= PERFECT_MS ? 'perfect' : 'good';
    best.res = res; best.at = now; st[res]++; st.hit++;
    best.val = PTS[res] + Math.min(PTS.streakMax, st.streak * PTS.streak); st.points += best.val; st.streak++; st.best = Math.max(st.best, st.streak);
    best.mute = playPiano(midiHz(best.midi), best.dur / 1000, .34); best.holding = best.hold > 0;
    said(k, { kind: 'hit', at: now, res });
    if (opts.onScore) opts.onScore(st.points, { ...st });
  };
  const holdTo = (x, s, now) => {                                                // a held note's multiplier at song time s
    const m = Math.max(1, Math.min(HOLD_MULT, 1 + Math.floor((HOLD_MULT - 1) * (s - x.t) / x.hold)));
    if (m > x.mult) {
      st.points += x.val * (m - x.mult); x.mult = m; said(x.k, { kind: 'mult', at: now, m });
      if (m === HOLD_MULT) { x.holding = false; st.held++; }
      if (opts.onScore) opts.onScore(st.points, { ...st });
    }
  };
  const letGo = k => {                                                           // lane k was let go: a note still held there stops
    if (isHeld(k)) return;
    const now = performance.now(), s = now - songAt;
    notes.forEach(x => { if (x.holding && x.k === k) { holdTo(x, s + HOLD_GRACE, now); if (x.holding) { x.holding = false; x.let = s; x.at = now; x.mute(); } } });
  };
  const laneAtX = x => { const i = Math.floor((x - bx()) / lw()); return i >= 0 && i < n ? i : -1; };
  const down = e => {
    const b = cv.getBoundingClientRect(), k = laneAtX(e.clientX - b.left); if (k < 0) return;
    e.preventDefault(); held.set(e.pointerId, k); judge(k, performance.now());
  };
  const lift = id => { const k = held.get(id); if (held.delete(id)) letGo(k); };
  const up = e => lift(e.pointerId), keyUp = e => lift(e.code || e.key);
  const blur = () => [...held.keys()].forEach(lift);                             // the page lost focus: the release wouldn't be seen
  const noMenu = e => e.preventDefault();                                        // holding a finger down would open the menu
  const key = e => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const d = +e.key, k = d >= 1 && d <= n ? d - 1 : KEYS.indexOf(e.key.toLowerCase());
    if (k < 0 || k >= n || (e.target.closest && e.target.closest('input,textarea'))) return;
    e.preventDefault(); held.set(e.code || e.key, k); judge(k, performance.now());
  };
  cv.addEventListener('pointerdown', down); cv.addEventListener('contextmenu', noMenu); addEventListener('blur', blur); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  if (opts.keys) { addEventListener('keydown', key); addEventListener('keyup', keyUp); }

  const frame = now => {
    if (stopped) return;
    dens.frame(now); layout();
    if (W && H) {
      if (phase === 'intro' && count.over) { phase = 'play'; songAt = now + fall + LEAD_MS; if (opts.onStart) opts.onStart(); }
      if (phase === 'play') {
        const s = now - songAt;
        notes.forEach(x => { if (!x.res && s - x.t > GOOD_MS) { x.res = 'miss'; x.at = now; st.miss++; st.streak = 0; said(x.k, { kind: 'miss', at: now }); } });
        notes.forEach(x => { if (x.holding) holdTo(x, s, now); });
        if (notes.every(x => x.res) && s > songLen(song)) {
          phase = 'over'; overAt = now; playSfx('win', .6);
        }
      }
      for (let i = fx.length - 1; i >= 0; i--) if (now - fx[i].at > 650) fx.splice(i, 1);
      draw(now);
      if (phase === 'over' && now - overAt > END_MS) { phase = 'done'; if (opts.onOver) opts.onOver({ ...st }); return; }
    }
    raf = requestAnimationFrame(frame);
  };
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const ball = (k, x, y, r) => {                                                 // a note: a glossy ball, or its lane's picture in a ring
    const col = laneCol(rec, k), im = pics[k];
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
    if (im) {
      g.save(); g.clip(); const s = Math.max(2 * r / im.width, 2 * r / im.height); g.drawImage(im, x - im.width * s / 2, y - im.height * s / 2, im.width * s, im.height * s); g.restore();
      g.beginPath(); g.arc(x, y, r * .93, 0, Math.PI * 2); g.lineWidth = r * .16; g.strokeStyle = col.c; g.stroke();
    } else {
      const gr = g.createRadialGradient(x - r * .35, y - r * .35, r * .1, x, y, r * 1.1);
      gr.addColorStop(0, shade(col.c, .5)); gr.addColorStop(.55, col.c); gr.addColorStop(1, col.d); g.fillStyle = gr; g.fill();
      g.save(); g.translate(x - r * .32, y - r * .38); g.rotate(-.44); g.beginPath(); g.ellipse(0, 0, r * .3, r * .2, 0, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.45)'; g.fill(); g.restore();
    }
  };
  const draw = now => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, BG[0]); bg.addColorStop(1, BG[1]); g.fillStyle = bg; g.fillRect(0, 0, W, H); scene.draw(g, 0, 0, W, H);
    const X = bx(), L = lw(), R = nr(), hy = hitY(), ky = keyY(), kh = keyH(), sy = startY();
    // lanes: a faint stripe of each colour, brighter while pressed
    for (let k = 0; k < n; k++) {
      const col = laneCol(rec, k), p = Math.max(0, 1 - (now - pressAt[k]) / 220), on = isHeld(k);
      const gr = g.createLinearGradient(0, sy, 0, ky); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, col.c);
      g.globalAlpha = (k % 2 ? .1 : .14) + (on ? .14 : p * .2); g.fillStyle = gr; g.fillRect(X + k * L, sy - 20, L, ky - sy + 20); g.globalAlpha = 1;
    }
    g.fillStyle = 'rgba(255,255,255,.08)'; for (let k = 1; k < n; k++) g.fillRect(X + k * L - .5, sy - 20, 1, ky - sy + 20);
    // hit circles: a ring of each colour, pulsing on a hit
    for (let k = 0; k < n; k++) {
      const col = laneCol(rec, k), cx = X + k * L + L / 2, hit = fx.find(f => f.kind !== 'miss' && f.k === k), p = hit ? 1 - (now - hit.at) / 650 : 0;
      g.beginPath(); g.arc(cx, hy, R * 1.12, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.06)'; g.fill();
      g.lineWidth = Math.max(3, R * .16); g.strokeStyle = col.c; g.globalAlpha = .75 + p * .25; g.stroke(); g.globalAlpha = 1;
      if (p > 0) { g.beginPath(); g.arc(cx, hy, R * (1.12 + (1 - p) * .9), 0, Math.PI * 2); g.lineWidth = 5 * p; g.strokeStyle = hit.res === 'perfect' || hit.kind === 'mult' ? '#fff' : col.c; g.stroke(); }
    }
    // notes: a tail as long as the note is to be held, then the ball. Held: the ball stays in its circle, the tail runs
    // into it and an arc round the circle fills up; let go early: what's left of the tail falls on and fades
    if (phase === 'play' || phase === 'over') {
      const s = now - songAt, pxms = (hy - sy) / fall;
      g.save(); g.beginPath(); g.rect(0, sy - R * 1.5, W, ky - sy + R * 1.5); g.clip();
      notes.forEach(x => {
        const cx = X + x.k * L + L / 2, col = laneCol(rec, x.k), tw = R * .32;
        const tail = (yb, a) => { const yt = Math.max(yAt(x.t + x.hold, now), sy - R); if (yb - yt < 2) return; g.globalAlpha = a; g.fillStyle = col.c; rr(cx - tw, yt, tw * 2, yb - yt, Math.min(tw, (yb - yt) / 2)); g.fill(); };
        if (x.holding) {
          tail(hy, .85); g.globalAlpha = 1; ball(x.k, cx, hy, R);
          g.beginPath(); g.arc(cx, hy, R * 1.36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, (s - x.t) / x.hold))); g.lineWidth = Math.max(3, R * .16); g.strokeStyle = '#fde68a'; g.stroke();
          g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 ' + Math.round(R * .8) + 'px system-ui, sans-serif';
          g.lineWidth = R * .16; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.55)'; g.strokeText('\u00d7' + x.mult, cx, hy); g.fillStyle = '#fff'; g.fillText('\u00d7' + x.mult, cx, hy);
          return;
        }
        if (x.let !== null && now - x.at < 500) { tail(yAt(x.let, now), .3 * (1 - (now - x.at) / 500)); g.globalAlpha = 1; }
        if (x.res === 'perfect' || x.res === 'good') return;
        const y = yAt(x.t, now); if (y < sy - R * 1.2 || y - x.hold * pxms > ky + R) return;
        const fade = Math.min(1, (y - (sy - R)) / (R * 2.5));
        const al = Math.max(0, x.res === 'miss' ? .3 * Math.max(0, 1 - (now - x.at) / 500) : fade);
        if (x.hold) tail(y, al * .55);
        g.globalAlpha = al;
        ball(x.k, cx, y, R);
        g.globalAlpha = 1;
      });
      g.restore();
      if (s < 0 && phase === 'play') {                                           // a count-in before the first note
        g.fillStyle = 'rgba(255,255,255,.85)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 ' + Math.round(Math.min(W, H) * .06) + 'px system-ui, sans-serif';
        g.globalAlpha = Math.min(1, -s / 400); g.fillText('Here it comes\u2026', W / 2, (sy + hy) / 2 - R * 2); g.globalAlpha = 1;
      }
    }
    // keys: a piano key per lane, pressed down while held
    for (let k = 0; k < n; k++) {
      const col = laneCol(rec, k), x = X + k * L + 2, w = L - 4, on = isHeld(k) || now - pressAt[k] < 120, dy = on ? 4 : 0;
      g.fillStyle = col.d; rr(x, ky + 6, w, kh, 10); g.fill();
      const kg = g.createLinearGradient(0, ky + dy, 0, ky + kh); kg.addColorStop(0, shade(col.c, on ? .45 : .25)); kg.addColorStop(1, col.c);
      g.fillStyle = kg; rr(x, ky + dy, w, kh - 6, 10); g.fill();
      g.fillStyle = 'rgba(255,255,255,.3)'; rr(x + w * .12, ky + dy + 6, w * .76, Math.max(4, kh * .08), 4); g.fill();
      if (opts.keys) { g.fillStyle = 'rgba(0,0,0,.35)'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 ' + Math.round(Math.min(18, L * .2)) + 'px system-ui, sans-serif'; g.fillText(String(k + 1), x + w / 2, ky + dy + kh * .62); }
    }
    // Perfect / Good / Miss over the hit circles
    fx.forEach(f => {
      const p = (now - f.at) / 650, cx = X + f.k * L + L / 2;
      g.globalAlpha = Math.max(0, 1 - p * p); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 ' + Math.round(Math.max(13, Math.min(20, L * .17))) + 'px system-ui, sans-serif';
      g.fillStyle = f.kind === 'miss' ? '#f87171' : f.kind === 'mult' || f.res === 'perfect' ? '#fde68a' : '#a7f3d0';
      g.fillText(f.kind === 'miss' ? 'Miss' : f.kind === 'mult' ? '\u00d7' + f.m : f.res === 'perfect' ? 'Perfect!' : 'Good', cx, hy - R * 1.9 - p * 22);
      g.globalAlpha = 1;
    });
    // the chip: the song's name and how far through it is
    const ch = chipH(), ty = top(), fs = Math.round(ch * .4);
    g.font = '800 ' + fs + 'px system-ui, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left';
    const title = '\u266a ' + song.name, tw = Math.min(g.measureText(title).width, W - ch * 2), cw = tw + ch * 1.1, cx = (W - cw) / 2;
    rr(cx, ty, cw, ch, ch / 2); g.fillStyle = 'rgba(10,8,30,.6)'; g.fill();
    g.fillStyle = '#fff'; g.fillText(title, cx + ch * .55, ty + ch / 2, tw);
    const prog = phase === 'play' || phase === 'over' ? Math.max(0, Math.min(1, (now - songAt) / songLen(song))) : 0;
    rr(cx + ch * .5, ty + ch - 6, cw - ch, 3, 1.5); g.fillStyle = 'rgba(255,255,255,.18)'; g.fill();
    if (prog > 0) { rr(cx + ch * .5, ty + ch - 6, (cw - ch) * prog, 3, 1.5); g.fillStyle = '#fde68a'; g.fill(); }
    if (st.streak >= 5) { g.textAlign = 'center'; g.font = '800 ' + Math.round(fs * .9) + 'px system-ui, sans-serif'; g.fillStyle = '#fde68a'; g.fillText(st.streak + ' in a row', W / 2, ty + ch + 16); }
    if (phase === 'load') {
      g.fillStyle = 'rgba(255,255,255,.85)'; g.textAlign = 'center'; g.font = '900 ' + Math.round(Math.min(W, H) * .07) + 'px system-ui, sans-serif';
      g.fillText('Loading\u2026', W / 2, (sy + hy) / 2);
    }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  };
  raf = requestAnimationFrame(frame);
  if (window.__pxTest) cv.ndState = () => {
    const b = cv.getBoundingClientRect(), s = performance.now() - songAt;
    return { phase, ...st, songMs: phase === 'play' || phase === 'over' ? s : null, n,
      notes: notes.map(x => ({ t: x.t, k: x.k, midi: x.midi, res: x.res, hold: x.hold, mult: x.mult, holding: x.holding })), lane: k => [b.left + bx() + k * lw() + lw() / 2, b.top + hitY()] };
  };
  return { stop: () => { stopped = true; cancelAnimationFrame(raf); notes.forEach(x => { if (x.holding) x.mute(); }); cv.removeEventListener('pointerdown', down); cv.removeEventListener('contextmenu', noMenu); removeEventListener('blur', blur); removeEventListener('keyup', keyUp); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('keydown', key); } };
}
