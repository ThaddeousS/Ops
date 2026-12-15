// Premium profile pictures (avatars.js): who may upload, the safety check, publishing, what players see, removing,
// cleanup. Photos are made with ffmpeg; the check is a stand-in (red photos are "unsafe").
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ffmpeg = require('ffmpeg-static');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');
const { createAvatars } = require('../src/avatars');

let server, base, dataDir, db, avatars, imgDir;
const json = async (r) => { const t = await r.text(); try { return t ? JSON.parse(t) : null; } catch (e) { return t; } };
const call = async (method, url, { token, body, guest = 'guest_av_anon' } = {}) => {
  const r = await fetch(base + url, {
    method, headers: { ...(token ? { Authorization: 'Bearer ' + token } : { 'X-Player-Id': guest }), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await json(r) };
};
const upload = async (token, buf, type = 'image/jpeg') => {
  const r = await fetch(base + '/api/avatar/check', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': type }, body: buf });
  return { status: r.status, body: await json(r) };
};
let n = 0;
async function signUp(username) {
  const r = await call('POST', '/api/auth/register', { guest: 'guest_av_' + String(++n).padStart(4, '0'), body: { email: username.toLowerCase() + '@example.com', username, password: 'password123' } });
  assert.strictEqual(r.status, 201, JSON.stringify(r.body));
  return r.body.token;
}
const photo = (colour, size = '640x480') => {
  const f = path.join(imgDir, colour + size + '.jpg');
  const r = spawnSync(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${colour}:s=${size}`, '-frames:v', '1', f]);
  assert.strictEqual(r.status, 0, String(r.stderr));
  return fs.readFileSync(f);
};
const colourOf = (file) => [...spawnSync(ffmpeg, ['-v', 'error', '-i', file, '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']).stdout];
const moderator = { image: async (file) => { const [r, g, b] = colourOf(file); return r > 200 && g < 60 && b < 60 ? { ok: false, reason: 'nudity', score: 0.9, sexy: 0 } : { ok: true, score: 0, sexy: 0 }; } };

let plain, prem, friend;
before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-av-'));
  imgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-avsrc-'));
  db = createDb(dataDir);
  avatars = createAvatars({ dataDir, moderator, log: { warn() {} } });
  const app = createApp({ db, avatars, authLimit: { max: 1000, windowMs: 60e3 }, avatarLimit: { max: 8, windowMs: 60e3 } });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
  plain = await signUp('PlainAv'); prem = await signUp('PremAv'); friend = await signUp('FriendAv');
  db.setPremium(db.userByEmail('premav@example.com').id, true);
  assert.strictEqual((await call('POST', '/api/friends/PremAv', { token: friend })).status < 300, true);
  assert.strictEqual((await call('POST', '/api/friends/FriendAv/accept', { token: prem })).status < 300, true);
});
after(() => { server.close(); db.close(); fs.rmSync(dataDir, { recursive: true, force: true }); fs.rmSync(imgDir, { recursive: true, force: true }); });

test('only Premium accounts can upload a profile picture', async () => {
  assert.strictEqual((await fetch(base + '/api/avatar/check', { method: 'POST', headers: { 'X-Player-Id': 'guest_av_x0000001', 'Content-Type': 'image/jpeg' }, body: photo('blue') })).status, 403, 'guest');
  const r = await upload(plain, photo('blue'));
  assert.deepStrictEqual([r.status, r.body.code], [403, 'premium_required']);
  assert.strictEqual((await upload(prem, Buffer.from('not a picture at all'))).status, 400);
});

test('an unsafe photo is refused and not kept; a safe one is pending until published', async () => {
  const bad = await upload(prem, photo('red'));
  assert.deepStrictEqual([bad.status, bad.body.ok, bad.body.reason], [200, false, 'nudity']);
  assert.deepStrictEqual(fs.readdirSync(path.join(dataDir, 'avatars', 'pending')), []);
  const ok = await upload(prem, photo('blue'));
  assert.strictEqual(ok.body.ok, true); assert.match(ok.body.id, /^a[0-9a-f]{16}$/);
  assert.strictEqual((await fetch(base + '/api/avatars/' + ok.body.id)).status, 404, 'not served before it is published');
  // someone else can't publish it, nor a made-up id
  db.setPremium(db.userByEmail('plainav@example.com').id, true);
  assert.strictEqual((await call('POST', '/api/avatar', { token: plain, body: { id: ok.body.id } })).body.code, 'not_checked');
  db.setPremium(db.userByEmail('plainav@example.com').id, false);
  assert.strictEqual((await call('POST', '/api/avatar', { token: prem, body: { id: 'a0000000000000000' } })).status, 400);
  const pub = await call('POST', '/api/avatar', { token: prem, body: { id: ok.body.id } });
  assert.deepStrictEqual([pub.status, pub.body.avatar], [200, ok.body.id]);
  const res = await fetch(base + '/api/avatars/' + ok.body.id);
  assert.deepStrictEqual([res.status, res.headers.get('content-type')], [200, 'image/jpeg']);
  // what players see: the account, a friend's view of the profile and the friends list
  assert.strictEqual((await call('GET', '/api/me', { token: prem })).body.account.avatar, ok.body.id);
  assert.strictEqual((await call('GET', '/api/players/PremAv', { token: friend })).body.avatar, ok.body.id);
  assert.strictEqual((await call('GET', '/api/friends', { token: friend })).body.friends[0].avatar, ok.body.id);
  // a new one replaces it and the old file goes
  const two = await upload(prem, photo('green'));
  await call('POST', '/api/avatar', { token: prem, body: { id: two.body.id } });
  assert.strictEqual((await fetch(base + '/api/avatars/' + ok.body.id)).status, 404);
  assert.strictEqual((await call('GET', '/api/players/PremAv', { token: friend })).body.avatar, two.body.id);
});

test('without Premium the picture is not shown; removing it deletes it', async () => {
  const id = (await call('GET', '/api/me', { token: prem })).body.account.avatar;
  const premId = db.userByEmail('premav@example.com').id;
  db.setPremium(premId, false);
  assert.strictEqual((await call('GET', '/api/players/PremAv', { token: friend })).body.avatar, null);
  db.setPremium(premId, true);
  assert.strictEqual((await call('DELETE', '/api/avatar', { token: prem })).status, 204);
  assert.strictEqual((await call('GET', '/api/me', { token: prem })).body.account.avatar, null);
  assert.strictEqual((await fetch(base + '/api/avatars/' + id)).status, 404);
});

test('pending photos nobody published are swept after an hour', async () => {
  const r = await upload(prem, photo('yellow'));
  assert.strictEqual(r.body.ok, true);
  assert.strictEqual(avatars.sweep(), 0);
  assert.strictEqual(avatars.sweep(Date.now() + 2 * 3600e3), 1);
  assert.deepStrictEqual(fs.readdirSync(path.join(dataDir, 'avatars', 'pending')), []);
});

test('uploads are rate limited', async () => {
  let last;
  for (let i = 0; i < 6; i++) last = await upload(prem, photo('blue', '64x64'));
  assert.strictEqual(last.status, 429);
});
