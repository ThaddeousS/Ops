// Profile pictures (Premium): a photo a player takes with their camera on the Edit profile page, shown in the round
// avatar on their profile, friend cards and search results.
//
// 1. check(owner, buffer): the photo is made a 320 x 320 JPEG by ffmpeg (centre square) and checked by the same safe
//    image model as the picture search (moderation.js image()). One that passes is kept in DATA_DIR/avatars/pending
//    with its owner, and its id returned; one that doesn't is deleted.
// 2. publish(owner, id): the player's own pending photo moves to DATA_DIR/avatars and becomes their picture (the
//    caller saves the id on the player); the old one is deleted by remove(). Pending photos nobody published are
//    deleted after an hour (sweep(), from the hourly sweep in index.js).
// Served to anyone at GET /api/avatars/:id (an <img> can't send who's asking); ids are random. Pending photos are never
// served: the page shows its own copy while the check runs.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const ID_RE = /^a[0-9a-f]{16}$/;
const SIZE = 320;
const PENDING_MS = 60 * 60e3;

function toSquareJpeg(buf, out) {
  return new Promise((resolve) => {
    const ffmpeg = require('ffmpeg-static');
    const p = spawn(ffmpeg, ['-v', 'error', '-y', '-i', 'pipe:0', '-frames:v', '1', '-vf', `scale=${SIZE}:${SIZE}:force_original_aspect_ratio=increase,crop=${SIZE}:${SIZE}`, '-q:v', '3', '-f', 'image2', '-c:v', 'mjpeg', out]);
    p.stdin.on('error', () => {}); p.stderr.resume();
    p.on('error', () => resolve(false));
    p.on('close', (code) => resolve(code === 0 && fs.existsSync(out) && fs.statSync(out).size > 0));
    p.stdin.end(buf);
  });
}

function createAvatars({ dataDir, moderator, log = console }) {
  const dir = path.join(dataDir, 'avatars'), pend = path.join(dir, 'pending');
  fs.mkdirSync(pend, { recursive: true });
  const file = (id) => (ID_RE.test(String(id)) ? path.join(dir, id + '.jpg') : null);

  async function check(owner, buf) {
    const id = 'a' + crypto.randomBytes(8).toString('hex'), out = path.join(pend, id + '.jpg');
    if (!(await toSquareJpeg(buf, out))) { fs.rmSync(out, { force: true }); return { ok: false, reason: 'unreadable' }; }
    let v;
    try { v = await moderator.image(out); } catch (e) { fs.rmSync(out, { force: true }); throw e; }
    if (!v.ok) { log.warn(`Profile picture refused for ${owner} (${v.reason}, ${v.score} / ${v.sexy})`); fs.rmSync(out, { force: true }); return { ok: false, reason: v.reason || 'refused' }; }
    fs.writeFileSync(path.join(pend, id + '.json'), JSON.stringify({ owner, created: Date.now() }));
    return { ok: true, id };
  }
  function publish(owner, id) {                          // -> true when it was this player's pending photo
    if (!ID_RE.test(String(id))) return false;
    let meta; try { meta = JSON.parse(fs.readFileSync(path.join(pend, id + '.json'), 'utf8')); } catch (e) { return false; }
    if (meta.owner !== owner || !fs.existsSync(path.join(pend, id + '.jpg'))) return false;
    fs.renameSync(path.join(pend, id + '.jpg'), path.join(dir, id + '.jpg'));
    fs.rmSync(path.join(pend, id + '.json'), { force: true });
    return true;
  }
  function remove(id) { const f = file(id); if (f) fs.rmSync(f, { force: true }); }
  function sweep(now = Date.now()) {                     // pending photos nobody published
    let n = 0;
    for (const f of fs.readdirSync(pend)) {
      const p = path.join(pend, f);
      try { if (now - fs.statSync(p).mtimeMs > PENDING_MS) { fs.rmSync(p, { force: true }); if (f.endsWith('.jpg')) n++; } } catch (e) {}
    }
    return n;
  }
  return { file, check, publish, remove, sweep };
}

module.exports = { createAvatars, ID_RE };
