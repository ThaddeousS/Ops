// Recorded runs: upload, limits (1 free, 3 Premium), replacing, watching (owner and friends only), deleting.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');

let server, base, dataDir, db;
const json = async (r) => { const t = await r.text(); try { return t ? JSON.parse(t) : null; } catch (e) { return t; } };
const call = async (method, url, { token, body } = {}) => {
  const r = await fetch(base + url, {
    method,
    headers: { ...(token ? { Authorization: 'Bearer ' + token } : { 'X-Player-Id': 'guest_rec_anon' }), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await json(r) };
};
const WEBM = (tag) => Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(40, 1), Buffer.from(tag)]);
const MP4 = (tag) => Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(40, 2), Buffer.from(tag)]);
const upload = async (token, buf, { type = 'video/webm', game = 'Stack', score = '12', duration = 14.2, replace, visibility } = {}) => {
  const qs = new URLSearchParams({ game, score, duration: String(duration), ...(replace ? { replace } : {}), ...(visibility ? { visibility } : {}) });
  const r = await fetch(base + '/api/recordings?' + qs, { method: 'POST', headers: { ...(token ? { Authorization: 'Bearer ' + token } : { 'X-Player-Id': 'guest_rec_anon' }), 'Content-Type': type }, body: buf });
  return { status: r.status, body: await json(r) };
};
const files = () => fs.readdirSync(path.join(dataDir, 'videos')).sort();
let n = 0;
async function signUp(username) {
  const r = await fetch(base + '/api/auth/register', {
    method: 'POST', headers: { 'X-Player-Id': 'guest_rec_' + String(++n).padStart(4, '0'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: username.toLowerCase() + '@example.com', username, password: 'password123' }),
  });
  const b = await json(r);
  assert.strictEqual(r.status, 201, JSON.stringify(b));
  return b.token;
}

let ann, ben, cat;
before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-rec-'));
  db = createDb(dataDir);
  const app = createApp({ db, authLimit: { max: 1000, windowMs: 60e3 } });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
  ann = await signUp('Ann'); ben = await signUp('Ben'); cat = await signUp('Cat');
  await call('POST', '/api/friends/Ben', { token: ann });
  await call('POST', '/api/friends/Ann/accept', { token: ben });
});
after(() => { server.close(); db.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });

test('guests can\'t record; bad uploads are refused', async () => {
  assert.strictEqual((await upload(null, WEBM('x'))).status, 403);
  assert.strictEqual((await upload(ann, Buffer.from('not a video at all, really'))).status, 400);
  assert.strictEqual((await upload(ann, MP4('x'), { type: 'video/webm' })).status, 400, 'content type must match the bytes');
  assert.strictEqual((await upload(ann, WEBM('x'), { duration: 45 })).status, 400, 'over 30 seconds');
  assert.strictEqual((await upload(ann, WEBM('x'), { game: '' })).status, 400);
  const big = Buffer.concat([WEBM('x'), Buffer.alloc(21 * 1024 * 1024)]);
  assert.strictEqual((await upload(ann, big)).status, 413);
  assert.deepStrictEqual(files(), []);
});

test('free players keep one recording; at the limit they must pick one to replace', async () => {
  const first = await upload(ann, WEBM('first'), { game: 'Flappy <b>Hop</b>', score: '7 pipes' });
  assert.strictEqual(first.status, 201);
  assert.strictEqual(first.body.recording.game, 'Flappy bHop/b', 'markup characters are removed');
  assert.strictEqual(first.body.limit, 1);
  const list = await call('GET', '/api/recordings', { token: ann });
  assert.deepStrictEqual(list.body.recordings.map((r) => r.id), [first.body.recording.id]);

  const second = await upload(ann, WEBM('second'));
  assert.strictEqual(second.status, 409);
  assert.strictEqual(second.body.code, 'limit');
  assert.deepStrictEqual(second.body.recordings.map((r) => r.id), [first.body.recording.id]);
  assert.strictEqual(files().length, 1, 'the refused video is not kept');

  assert.strictEqual((await upload(ann, WEBM('second'), { replace: 'r_nope' })).status, 404);
  const replaced = await upload(ann, WEBM('second'), { replace: first.body.recording.id, type: 'video/webm' });
  assert.strictEqual(replaced.status, 201);
  assert.deepStrictEqual(replaced.body.recordings.map((r) => r.id), [replaced.body.recording.id]);
  assert.deepStrictEqual(files(), [replaced.body.recording.id + '.webm'], 'the replaced video file is deleted');
});

test('someone else\'s recording can\'t be replaced', async () => {
  const mine = (await call('GET', '/api/recordings', { token: ann })).body.recordings[0];
  const r = await upload(cat, WEBM('x'), { replace: mine.id });
  assert.strictEqual(r.status, 404);
  assert.strictEqual((await call('GET', '/api/recordings', { token: ann })).body.recordings[0].id, mine.id);
});

test('Premium players keep three, and MP4 works too', async () => {
  db.setPremium(db.userByUsername('Cat').id, true);
  for (const tag of ['a', 'b', 'c']) assert.strictEqual((await upload(cat, MP4(tag), { type: 'video/mp4' })).status, 201);
  const fourth = await upload(cat, MP4('d'), { type: 'video/mp4' });
  assert.strictEqual(fourth.status, 409);
  assert.strictEqual(fourth.body.limit, 3);
  assert.strictEqual(fourth.body.recordings.length, 3);
});

test('the video is for its owner and their friends only', async () => {
  const rec = (await call('GET', '/api/recordings', { token: ann })).body.recordings[0];
  const get = (token, extra = {}) => fetch(base + `/api/recordings/${rec.id}/video`, { headers: { Authorization: 'Bearer ' + token, ...extra } });
  const own = await get(ann);
  assert.strictEqual(own.status, 200);
  assert.strictEqual(own.headers.get('content-type'), 'video/webm');
  assert.ok(Buffer.from(await own.arrayBuffer()).equals(WEBM('second')));
  assert.strictEqual((await get(ben)).status, 200, 'a friend');
  assert.strictEqual((await get(cat)).status, 404, 'not a friend');
  const part = await get(ben, { Range: 'bytes=0-3' });
  assert.strictEqual(part.status, 206, 'seeking works (range requests)');
  assert.strictEqual(Buffer.from(await part.arrayBuffer()).length, 4);

  const prof = await call('GET', '/api/players/Ann', { token: ben });
  assert.deepStrictEqual(prof.body.recordings.map((r) => [r.id, r.game, r.score]), [[rec.id, rec.game, rec.score]]);
  assert.ok(!('player_id' in prof.body.recordings[0]) && !('mime' in prof.body.recordings[0]));
});

test('delete your own; deleting a player removes their files', async () => {
  const rec = (await call('GET', '/api/recordings', { token: ann })).body.recordings[0];
  assert.strictEqual((await call('DELETE', '/api/recordings/' + rec.id, { token: ben })).status, 404, 'not yours');
  assert.strictEqual((await call('DELETE', '/api/recordings/' + rec.id, { token: ann })).status, 204);
  assert.ok(!files().includes(rec.id + '.webm'));
  assert.deepStrictEqual((await call('GET', '/api/recordings', { token: ann })).body.recordings, []);

  assert.strictEqual(files().length, 3, 'Cat\'s three');
  assert.ok(db.deletePlayer(db.userByUsername('Cat').id));
  assert.deepStrictEqual(files(), []);
});

test('visibility: private, friends and public decide who can watch, and what the feed shows', async () => {
  const dan = await signUp('Dan'), eve = await signUp('Eve'), fay = await signUp('Fay');
  await call('POST', '/api/friends/Eve', { token: dan });
  await call('POST', '/api/friends/Dan/accept', { token: eve });
  for (const d of [dan, eve, fay]) db.setPremium(db.userByUsername(d === dan ? 'Dan' : d === eve ? 'Eve' : 'Fay').id, true);
  const up = async (token, visibility) => (await upload(token, WEBM(visibility), { visibility })).body.recording;
  assert.strictEqual((await upload(dan, WEBM('x'), { visibility: 'everyone' })).status, 400);
  const priv = await up(dan, 'private'), fr = await up(dan, 'friends'), pub = await up(dan, 'public');
  assert.strictEqual(pub.visibility, 'public');
  const status = async (token, id) => (await fetch(base + `/api/recordings/${id}/video`, { headers: token ? { Authorization: 'Bearer ' + token } : { 'X-Player-Id': 'guest_rec_viewer' } })).status;
  assert.deepStrictEqual([await status(dan, priv.id), await status(dan, fr.id), await status(dan, pub.id)], [200, 200, 200], 'the owner sees all');
  assert.deepStrictEqual([await status(eve, priv.id), await status(eve, fr.id), await status(eve, pub.id)], [404, 200, 200], 'a friend');
  assert.deepStrictEqual([await status(fay, priv.id), await status(fay, fr.id), await status(fay, pub.id)], [404, 404, 200], 'a stranger');
  assert.deepStrictEqual([await status(null, fr.id), await status(null, pub.id)], [404, 200], 'a guest');

  const prof = await call('GET', '/api/players/Dan', { token: eve });
  assert.deepStrictEqual(prof.body.recordings.map((r) => r.visibility).sort(), ['friends', 'public'], 'friends don\'t see private ones on the profile');
  const own = await call('GET', '/api/players/Dan', { token: dan });
  assert.strictEqual(own.body.recordings.length, 3);

  const feed = async (token, q = '') => (await call('GET', '/api/recordings/feed' + q, { token })).body.recordings.filter((r) => r.by.username === 'Dan');
  assert.deepStrictEqual((await feed(eve)).map((r) => r.id), [pub.id, fr.id], 'friend: public and friends, newest first');
  assert.strictEqual((await feed(eve))[0].by.friend, true);
  assert.deepStrictEqual((await feed(fay)).map((r) => r.id), [pub.id], 'stranger: public only');
  assert.deepStrictEqual((await feed(null)).map((r) => r.id), [pub.id], 'guest: public only');
  assert.deepStrictEqual(await feed(dan), [], 'your own aren\'t in your feed');
  assert.deepStrictEqual((await feed(eve, '?before=' + pub.created)).map((r) => r.id), [fr.id], 'paging');

  // changing it later
  assert.strictEqual((await call('PUT', '/api/recordings/' + fr.id, { token: eve, body: { visibility: 'public' } })).status, 404, 'not yours');
  assert.strictEqual((await call('PUT', '/api/recordings/' + fr.id, { token: dan, body: { visibility: 'nope' } })).status, 400);
  assert.strictEqual((await call('PUT', '/api/recordings/' + fr.id, { token: dan, body: { visibility: 'private' } })).status, 204);
  assert.strictEqual(await status(eve, fr.id), 404);
});

test('the page and the API allow the camera and microphone (Permissions-Policy)', async () => {
  for (const url of ['/api/health', '/']) {
    const h = (await fetch(base + url)).headers.get('permissions-policy');
    assert.match(h, /camera=\(self\)/, url);
    assert.match(h, /microphone=\(self\)/, url);
  }
});
