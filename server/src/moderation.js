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
// Then the speech: ffmpeg pulls the sound out as 16 kHz mono, Whisper (OpenAI's speech-to-text model, run locally
// through transformers.js on ONNX Runtime; default onnx-community/whisper-base.en, 8-bit) writes down what was
// said, and badwords.js counts cursing and slurs in it:
//   rejected  langRejectAt (2) or more bad words: reason "language", a strike
//   review    one bad word (Whisper can mishear game noise, so one alone isn't worth a strike)
// Runs with no sound track, or only near silence, skip this step. The worse of the two verdicts wins.
// The Whisper model (about 80 MB) is downloaded from Hugging Face once, into modelDir; after that it runs offline.
//
// The models load once (about 5 s for the image model and 3 s for Whisper, on the first check); a 30 s video then
// takes about 2 s for the frames and 1 to 3 s for the speech. Checks run one at a time in the background
// (createQueue), so uploads answer at once with status "pending".
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { badWordCount } = require('./badwords');

const { MAX_SECONDS } = require('./plans');            // the checks must cover the longest recording a plan allows
const SIZE = 224;
const RANK = { approved: 0, review: 1, rejected: 2 };

function createModerator({ rejectAt = 0.6, reviewAt = 0.3, sexyAt = 0.85, fps = 1, maxFrames = MAX_SECONDS + 15,
  audio = true, whisperModel = 'onnx-community/whisper-base.en', modelDir = path.join(__dirname, '..', 'data', 'models'),
  langRejectAt = 2, maxSeconds = MAX_SECONDS + 15, silence = 0.02 } = {}) {
  let loading = null;
  const model = () => loading || (loading = (async () => {
    const tf = require('@tensorflow/tfjs');
    require('@tensorflow/tfjs-backend-wasm');
    await tf.setBackend('wasm'); await tf.ready();
    const nsfw = require('nsfwjs');
    const info = console.info; console.info = () => {};            // nsfwjs announces which model it uses
    try { return { tf, m: await nsfw.load('MobileNetV2Mid', { size: SIZE }) }; } finally { console.info = info; }
  })().catch((e) => { loading = null; throw e; }));

  // raw RGB frames, one per second (at most maxFrames); still: a single picture (the fps filter would drop it)
  const frames = (file, still = false) => new Promise((resolve, reject) => {
    const ffmpeg = require('ffmpeg-static');
    const p = spawn(ffmpeg, ['-v', 'error', '-i', file, '-frames:v', String(maxFrames), '-vf', still ? `scale=${SIZE}:${SIZE}` : `fps=${fps},scale=${SIZE}:${SIZE}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
    const out = []; let err = '';
    p.stdout.on('data', (c) => out.push(c)); p.stderr.on('data', (c) => { err += c; });
    p.on('error', reject);
    p.on('close', (code) => {
      const buf = Buffer.concat(out), one = SIZE * SIZE * 3, n = Math.floor(buf.length / one);
      if (code !== 0 && !n) return reject(Object.assign(new Error(err.trim() || 'ffmpeg failed'), { unreadable: true }));
      resolve(Array.from({ length: n }, (_, i) => buf.subarray(i * one, (i + 1) * one)));
    });
  });

  // speech to text
  let whisper = null;
  const listener = () => whisper || (whisper = (async () => {
    const t = require('@huggingface/transformers');
    t.env.cacheDir = modelDir;
    return t.pipeline('automatic-speech-recognition', whisperModel, { dtype: 'q8' });
  })().catch((e) => { whisper = null; throw e; }));

  // the sound as 16 kHz mono samples (at most maxSeconds); empty when the video has no sound track
  const sound = (file) => new Promise((resolve, reject) => {
    const ffmpeg = require('ffmpeg-static');
    const p = spawn(ffmpeg, ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '16000', '-t', String(maxSeconds), '-f', 'f32le', 'pipe:1']);
    const out = [];
    p.stdout.on('data', (c) => out.push(c)); p.stderr.resume();
    p.on('error', reject);
    p.on('close', () => {
      const buf = Buffer.concat(out), n = Math.floor(buf.length / 4), pcm = new Float32Array(n);
      for (let i = 0; i < n; i++) pcm[i] = buf.readFloatLE(i * 4);
      resolve(pcm);
    });
  });

  // what was said, and how many bad words; null when there's nothing to listen to
  async function listen(file) {
    const pcm = await sound(file);
    let peak = 0; for (let i = 0; i < pcm.length; i++) { const v = Math.abs(pcm[i]); if (v > peak) peak = v; }
    if (pcm.length < 8000 || peak < silence) return null;                   // under half a second, or silent
    const asr = await listener();
    const { text } = await asr(pcm, { chunk_length_s: 30, stride_length_s: 5 });
    const said = String(text || '').trim();
    return { text: said, bad: badWordCount(said) };
  }
  function byLanguage(heard) {
    if (!heard || !heard.bad) return null;
    if (heard.bad >= langRejectAt) return { status: 'rejected', reason: 'language', strike: true };
    return { status: 'review', reason: 'language' };
  }

  async function check(file) {
    const v = await look(file);
    if (!audio || v.status === 'rejected') return v;
    const heard = await listen(file);
    const lang = byLanguage(heard);
    const out = { ...v, heard: heard ? heard.text : null, badWords: heard ? heard.bad : 0 };
    return lang && RANK[lang.status] > RANK[v.status] ? { ...out, ...lang } : out;
  }

  async function look(file) {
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
  // One still picture (pictures.js: a web image a player wants to put in a Pictured puzzle), with the same model.
  // Stricter than a video, where the worst of many frames decides: anything a video would hold for review
  // (Porn + Hentai >= reviewAt) or a Sexy score of imageSexyAt or more is refused.
  async function image(file, { imageSexyAt = 0.4 } = {}) {
    const { tf, m } = await model();
    let list;
    try { list = await frames(file, true); } catch (e) { if (e.unreadable) return { ok: false, reason: 'unreadable' }; throw e; }
    if (list.length !== 1) return { ok: false, reason: 'unreadable' };
    const img = tf.tensor3d(new Uint8Array(list[0]), [SIZE, SIZE, 3], 'int32');
    let preds;
    try { preds = await m.classify(img); } finally { img.dispose(); }
    const p = Object.fromEntries(preds.map((x) => [x.className, x.probability]));
    const nsfw = (p.Porn || 0) + (p.Hentai || 0), sexy = p.Sexy || 0;
    return { ok: nsfw < reviewAt && sexy < imageSexyAt, reason: nsfw >= reviewAt ? 'nudity' : sexy >= imageSexyAt ? 'suggestive' : null, score: +nsfw.toFixed(3), sexy: +sexy.toFixed(3) };
  }
  return { check, listen, image, warm: () => Promise.all([model(), audio && listener()]).then(() => true) };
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
        let v = await moderator.check(db.videoPath(rec));
        // the length is what the browser said; a longer video could hide something past the part that's checked
        if (v.status !== 'rejected' && v.frames > Math.ceil(rec.duration) + 5) v = { status: 'rejected', reason: 'too_long', score: v.score, strike: false };
        const after = db.moderate(id, v);
        if (v.status !== 'approved') log.warn(`Recording ${id} by ${after.owner}: ${v.status} (${v.reason}, score ${v.score})` + (after.banned ? ' - recording is now turned off for this player' : after.strikes ? ` - strike ${after.strikes}` : '')
          + (v.reason === 'language' ? ` - heard: "${v.heard}"` : ''));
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
