// Self-hosted moderation of recorded runs: nothing leaves this server.
//
// For each uploaded video, ffmpeg (the ffmpeg-static package) pulls out one frame per second at 224 x 224, and an
// NSFW image classifier (nsfwjs, its bundled MobileNetV2Mid model, on TensorFlow.js's WebAssembly backend) scores
// each frame: Neutral, Drawing, Sexy, Porn, Hentai. The worst frame decides:
//   rejected  any frame's Porn + Hentai >= rejectAt (0.6), or Sexy >= sexyAt (0.85) on 2+ frames
//   review    any frame's Porn + Hentai >= reviewAt (0.3): hidden until a person looks (npm run server:review)
//   approved  otherwise
// A file ffmpeg can't read is rejected as "unreadable" (no strike: it's not the player's fault).
//
// The model loads once (about 5 s, on the first check); a 30 s video then takes about 2 s. Checks run one at a
// time in the background (createQueue), so uploads answer at once with status "pending".
const { spawn } = require('child_process');
const fs = require('fs');

const SIZE = 224;

function createModerator({ rejectAt = 0.6, reviewAt = 0.3, sexyAt = 0.85, fps = 1, maxFrames = 40 } = {}) {
  let loading = null;
  const model = () => loading || (loading = (async () => {
    const tf = require('@tensorflow/tfjs');
    require('@tensorflow/tfjs-backend-wasm');
    await tf.setBackend('wasm'); await tf.ready();
    const nsfw = require('nsfwjs');
    const info = console.info; console.info = () => {};            // nsfwjs announces which model it uses
    try { return { tf, m: await nsfw.load('MobileNetV2Mid', { size: SIZE }) }; } finally { console.info = info; }
  })().catch((e) => { loading = null; throw e; }));

  // raw RGB frames, one per second (at most maxFrames)
  const frames = (file) => new Promise((resolve, reject) => {
    const ffmpeg = require('ffmpeg-static');
    const p = spawn(ffmpeg, ['-v', 'error', '-i', file, '-frames:v', String(maxFrames), '-vf', `fps=${fps},scale=${SIZE}:${SIZE}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
    const out = []; let err = '';
    p.stdout.on('data', (c) => out.push(c)); p.stderr.on('data', (c) => { err += c; });
    p.on('error', reject);
    p.on('close', (code) => {
      const buf = Buffer.concat(out), one = SIZE * SIZE * 3, n = Math.floor(buf.length / one);
      if (code !== 0 && !n) return reject(Object.assign(new Error(err.trim() || 'ffmpeg failed'), { unreadable: true }));
      resolve(Array.from({ length: n }, (_, i) => buf.subarray(i * one, (i + 1) * one)));
    });
  });

  async function check(file) {
    if (!fs.existsSync(file)) return { status: 'rejected', reason: 'unreadable', score: 0, strike: false };
    const { tf, m } = await model();
    let list;
    try { list = await frames(file); } catch (e) { if (e.unreadable) return { status: 'rejected', reason: 'unreadable', score: 0, strike: false }; throw e; }
    if (!list.length) return { status: 'rejected', reason: 'unreadable', score: 0, strike: false };
    let worst = 0, sexyFrames = 0;
    for (const raw of list) {
      const img = tf.tensor3d(new Uint8Array(raw), [SIZE, SIZE, 3], 'int32');
      let preds;
      try { preds = await m.classify(img); } finally { img.dispose(); }
      const p = Object.fromEntries(preds.map((x) => [x.className, x.probability]));
      worst = Math.max(worst, (p.Porn || 0) + (p.Hentai || 0));
      if ((p.Sexy || 0) >= sexyAt) sexyFrames++;
    }
    const score = +Math.max(worst, sexyFrames >= 2 ? 1 : 0).toFixed(3);
    if (worst >= rejectAt || sexyFrames >= 2) return { status: 'rejected', reason: 'nudity', score, strike: true, frames: list.length };
    if (worst >= reviewAt) return { status: 'review', reason: 'flagged', score, frames: list.length };
    return { status: 'approved', reason: null, score, frames: list.length };
  }
  return { check, warm: () => model().then(() => true) };
}

// Checks pending recordings one at a time. moderator: { check(file) } (createModerator, or a stand-in in tests).
// After a failure (the model wouldn't load, say) the recording stays pending and is tried again a minute later.
function createQueue({ db, moderator, retryMs = 60e3, log = console }) {
  const waiting = [];
  let running = null, retryTimer = null;
  const idleWaiters = [];
  async function pump() {
    if (running) return;
    while (waiting.length) {
      const id = waiting.shift(), rec = db.recording(id);
      if (!rec || rec.status !== 'pending') continue;
      running = id;
      try {
        const v = await moderator.check(db.videoPath(rec));
        const after = db.moderate(id, v);
        if (v.status !== 'approved') log.warn(`Recording ${id} by ${after.owner}: ${v.status} (${v.reason}, score ${v.score})` + (after.banned ? ' - recording is now turned off for this player' : after.strikes ? ` - strike ${after.strikes}` : ''));
      } catch (e) {
        log.error(`Moderation of ${id} failed, will retry:`, e.message);
        clearTimeout(retryTimer); retryTimer = setTimeout(() => add(id), retryMs);
        if (retryTimer.unref) retryTimer.unref();
      }
      running = null;
    }
    idleWaiters.splice(0).forEach((r) => r());
  }
  function add(id) { if (!waiting.includes(id) && running !== id) waiting.push(id); pump(); }
  return {
    add,
    start() { db.pendingRecordings().forEach(add); },              // anything left unchecked when the server stopped
    idle: () => (running || waiting.length ? new Promise((r) => idleWaiters.push(r)) : Promise.resolve()),
    stop() { clearTimeout(retryTimer); waiting.length = 0; },
  };
}

module.exports = { createModerator, createQueue };
