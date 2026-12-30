// Character sounds (footsteps and jumps per skin) and the background music loops. The audio is sfx-data.js, built by
// scripts/make-sfx.js from assets/sfx and assets/music. In the server build they aren't in the page: SFX is the address of
// one file with all the short sounds, and each of MUSIC an address (scripts/asset-loader.js).
// One shared Web Audio context, made on first use; each sound is decoded once. Every play gets a little random pitch and
// volume, so repeated footsteps don't sound mechanical. Browsers only start audio after a tap or key press: the context
// is resumed on the first one.
import { MUSIC, MUSIC_LEN, MUSIC_LICENSE, SFX } from './sfx-data.js';
import { loadFile } from './art.js';

// background music for every game: a level or puzzle saves one of these ids, or 'none' (old platformer levels without
// one get the first; old puzzle and reflex games get defaultMusic(mode)). premium: only paid plans may pick it (keep
// server/src/premium.js in step)
export const MUSIC_TRACKS = [
  { id: 'sunny_hop', label: 'Sunny Hop', desc: 'Ukulele, xylophone and whistling' },
  { id: 'jelly_jam', label: 'Jelly Jam', desc: 'Marimba, plucked strings and tuba' },
  { id: 'sky_dash', label: 'Sky Dash', desc: 'Brass, banjo and drums, fast' },
  { id: 'puzzle_pop', label: 'Puzzle Pop', desc: 'Pizzicato strings, celesta and music box' },
  { id: 'turbo_tap', label: 'Turbo Tap', desc: 'Slap bass, synth and claps, fast' },
  { id: 'neon_rush', label: 'Neon Rush', desc: 'EDM: big synth lead and a pumping beat' },
  { id: 'laser_loop', label: 'Laser Loop', desc: 'Electronic: bubbly retro synths and drums' },
  { id: 'swing_street', label: 'Swing Street', desc: 'Swing jazz: trumpet, piano and walking bass' },
  { id: 'moonlight_lounge', label: 'Moonlight Lounge', desc: 'Lounge jazz: electric piano and vibraphone, relaxed' },
  { id: 'stick_arr', label: 'I Got a Stick', desc: 'By Kevin MacLeod, arranged by Bryan Teoh', premium: true },
  { id: 'mesmerizing_galaxy', label: 'Mesmerizing Galaxy', desc: 'By Kevin MacLeod, a minute and a half long', premium: true },
  { id: 'brain_dance', label: 'Brain Dance', desc: 'By Kevin MacLeod, cut to a loop', premium: true },
  { id: 'cloud_dancer', label: 'Cloud Dancer', desc: 'By Kevin MacLeod, cut to a loop', premium: true },
  { id: 'funin_and_sunin', label: 'Funin and Sunin', desc: 'By Kevin MacLeod, cut to a loop', premium: true },
  { id: 'metalmania', label: 'Metalmania', desc: 'By Kevin MacLeod, cut to a loop', premium: true }
];
export const DEFAULT_MUSIC = MUSIC_TRACKS[0].id;
// the track a puzzle or reflex game plays: its own choice, else by kind (reflex games the fast one, puzzles the gentle one)
export const defaultMusic = mode => mode === 'notedrop' ? 'none' : mode === 'stack' || mode === 'target' || mode === 'balloon' || mode === 'dropcatch' || mode === 'archery' || mode === 'bricks' || mode === 'fruitdrop' || mode === 'wingit' ? 'turbo_tap' : 'puzzle_pop';
export const musicOf = rec => rec.mode === 'notedrop' ? 'none' : rec.music === 'none' || MUSIC_TRACKS.some(t => t.id === rec.music) ? rec.music : defaultMusic(rec.mode);
// a track's license text, when it has one that must be shown with it (license.js), and the short credit for a game's text in the feed
export const licenseOf = id => (Object.hasOwn(MUSIC_LICENSE, String(id)) ? MUSIC_LICENSE[id] : '');
const MUSIC_VOL = .32;

const SKIN_SFX = {                                                  // skin id -> its sounds (step: one of these at random)
  kid: { step: ['kid_step_0', 'kid_step_1'], jump: 'kid_jump', stepVol: .21 }
};
let ctx = null, out = null, mus = null;
const bufs = {};
function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC(); out = ctx.createGain(); out.gain.value = .5; out.connect(ctx.destination);
    mus = ctx.createGain(); mus.gain.value = MUSIC_VOL; mus.connect(ctx.destination);
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); });   // silent in a hidden tab
    const wake = () => { if (ctx.state !== 'running') ctx.resume().catch(() => {}); };
    ['pointerdown', 'keydown', 'touchend'].forEach(e => window.addEventListener(e, wake, { capture: true, passive: true }));
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
let pack = null;
export function fetchSfx() {                                        // a promise of the short sounds, name -> base64
  if (typeof SFX !== 'string') return Promise.resolve(SFX);
  if (!pack) { pack = loadFile(SFX, r => r.json()); pack.catch(() => { pack = null; }); }
  return pack;
}
const decode = data => new Promise(ok => ctx.decodeAudioData(data, ok, () => ok(null))).catch(() => null);
const bytesOf = b64 => { const bin = atob(b64), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return bytes.buffer; };
// a promise of the decoded sound or, with track, music loop (null if it can't be; one that didn't arrive is asked for again next time)
function buffer(name, track) {
  const key = (track ? 'music:' : '') + name;
  if (!bufs[key]) {
    const data = track ? (MUSIC[name].startsWith('assets/') ? loadFile(MUSIC[name], r => r.arrayBuffer()) : Promise.resolve(bytesOf(MUSIC[name]))) : fetchSfx().then(all => all[name] && bytesOf(all[name]));
    bufs[key] = data.then(d => d ? decode(d) : null, () => { delete bufs[key]; return null; });
  }
  return bufs[key];
}
// a plain synthesized tone (Copy Cat's pads): freq Hz for dur seconds, with short fades so it doesn't click
export function playTone(freq, dur, type = 'triangle', vol = .35) {
  const c = audio(); if (!c) return;
  const o = c.createOscillator(), gn = c.createGain(), t = c.currentTime, d = Math.max(.08, dur);
  o.type = type; o.frequency.value = freq;
  gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vol, t + .015);
  gn.gain.setValueAtTime(vol, t + d - .05); gn.gain.linearRampToValueAtTime(0, t + d);
  o.connect(gn); gn.connect(out); o.start(t); o.stop(t + d + .02);
}
// a piano note (Note Drop): a few slightly stretched harmonics through a low-pass that closes as the note dies away,
// a quick hammer attack and a long decay. dur: how long the note is held (s); it rings a little past that.
// Returns a function that damps it at once, as when the key is let go.
export function playPiano(freq, dur = .5, vol = .3) {
  if (window.__pxTest) (window.__sfxLog = window.__sfxLog || []).push('piano:' + Math.round(freq));
  const c = audio(); if (!c || document.hidden) return () => {};
  const t = c.currentTime, len = Math.min(2.4, Math.max(.5, dur + .6)), g = c.createGain(), lp = c.createBiquadFilter(), damp = c.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .005);
  g.gain.exponentialRampToValueAtTime(vol * .4, t + .18); g.gain.exponentialRampToValueAtTime(vol * .18, t + Math.max(.25, dur)); g.gain.exponentialRampToValueAtTime(.0005, t + len);
  lp.type = 'lowpass'; lp.Q.value = .5; lp.frequency.setValueAtTime(Math.min(12000, freq * 10), t); lp.frequency.exponentialRampToValueAtTime(Math.max(500, freq * 2.2), t + len);
  lp.connect(g); g.connect(damp); damp.connect(out);
  [[1, 1, 0], [1, .5, 4], [2, .42, 0], [3, .2, 0], [4, .1, 0], [5, .05, 0], [6, .03, 0]].forEach(([h, a, cents]) => {
    const o = c.createOscillator(), og = c.createGain();
    o.type = h === 1 && cents ? 'triangle' : 'sine'; o.frequency.value = freq * h * (1 + .0003 * h * h); o.detune.value = cents;   // piano strings: overtones a touch sharp
    og.gain.value = a * .5; o.connect(og); og.connect(lp); o.start(t); o.stop(t + len + .05);
  });
  return () => damp.gain.setTargetAtTime(0, c.currentTime, .04);
}
const LATE_MS = 600;                                                // a sound still loading this long after its moment isn't played
export function playSfx(name, vol = 1, rate = 1) {
  if (window.__pxTest) (window.__sfxLog = window.__sfxLog || []).push(name);   // tests: which sounds played, in order
  const c = audio();
  if (!c || document.hidden) return;
  const asked = performance.now();
  buffer(name).then(b => {
    if (!b || c.state !== 'running' || performance.now() - asked > LATE_MS) return;
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = b; src.playbackRate.value = rate * (1 + (Math.random() - .5) * .12);    // +-6% pitch
    g.gain.value = vol * (.9 + Math.random() * .2);
    src.connect(g); g.connect(out); src.start();
  });
}
// music: one loop at a time, faded in and out. owner (a scene) lets a scene stop only the music it started.
let cur = null, musicSeq = 0;
export function playMusic(id, owner) {
  const c = audio();
  if (!c || !MUSIC[id]) return stopMusic();
  if (cur && cur.id === id) { cur.owner = owner; return; }
  stopMusic(); const seq = ++musicSeq;
  cur = { id, owner, src: null, g: null };
  const me = cur;
  buffer(id, true).then(b => {
    if (!b || seq !== musicSeq) return;
    const src = c.createBufferSource(), g = c.createGain(), t = c.currentTime;
    src.buffer = b; src.loop = true; src.loopStart = 0; src.loopEnd = Math.min(b.duration, MUSIC_LEN[id] || b.duration);   // the exact loop length (no codec padding)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .8);
    src.connect(g); g.connect(mus); src.start(); me.src = src; me.g = g;
  });
}
export function stopMusic(owner) {
  if (!cur || (owner && cur.owner !== owner)) return;
  const { src, g } = cur; cur = null; musicSeq++;
  if (src && ctx) { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + .4); src.stop(t + .45); }
}
export const musicPlaying = () => cur && cur.id;
if (typeof window !== 'undefined' && window.__pxTest) window.__music = () => cur && cur.id;   // tests: the track playing now
export function preloadMusic(id) {                                 // decode a track ahead of time (the loading screen waits for it)
  return audio() && MUSIC[id] ? buffer(id, true) : Promise.resolve(null);
}
export function preloadSfx() {                                      // decode every sound ahead of time (the loading screen)
  if (!audio()) return Promise.resolve();
  return fetchSfx().then(all => Promise.all(Object.keys(all).map(n => buffer(n))), () => {});
}
// a skin's sound: kind 'step', 'jump' or 'land' (a footstep, louder and lower)
export function skinSfx(id, kind) {
  const k = SKIN_SFX[id] || SKIN_SFX[String(id).split('_')[0]] || SKIN_SFX.kid;   // the Boy and Girl, every skin tone: the kid sounds
  if (kind === 'jump') playSfx(k.jump, .4);
  else if (kind === 'step') playSfx(k.step[Math.random() * k.step.length | 0], k.stepVol);
  else if (kind === 'land') playSfx(k.step[0], k.stepVol * 1.4, .85);
}
