// Moderation of recorded runs: pending -> approved / review / rejected, strikes and the recording ban, reports.
// The app runs with a stand-in moderator whose verdict depends on the bytes; the last test runs the real model.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');
const { createModerator } = require('../src/moderation');

let server, base, dataDir, db, app, gate = null;
const VERDICTS = {
  ok: { status: 'approved', score: 0.01 },
  nude: { status: 'rejected', reason: 'nudity', score: 0.93, strike: true },
  flag: { status: 'review', reason: 'flagged', score: 0.4 },
  junk: { status: 'rejected', reason: 'unreadable', score: 0, strike: false },
  swear: { status: 'review', reason: 'language', score: 0.01, heard: 'oh shit I fell' },
};
const stand = {
  async check(file) {
    if (gate) await gate;                                  // lets a test look while a check is still running
    const tag = fs.readFileSync(file).subarray(44).toString();
    return VERDICTS[tag] || VERDICTS.ok;
  },
};
const json = async (r) => { const t = await r.text(); try { return t ? JSON.parse(t) : null; } catch (e) { return t; } };
const call = async (method, url, token, body) => {
  const r = await fetch(base + url, { method, headers: { ...(token ? { Authorization: 'Bearer ' + token } : { 'X-Player-Id': 'guest_mod_anon' }), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await json(r) };
};
const WEBM = (tag) => Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(40, 1), Buffer.from(tag)]);
const upload = async (token, tag, visibility = 'public') => {
  const r = await fetch(base + '/api/recordings?game=Stack&score=1&duration=3&visibility=' + visibility, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'video/webm' }, body: WEBM(tag) });
  return { status: r.status, body: await json(r) };
};
let n = 0;
async function signUp(username) {
  const r = await fetch(base + '/api/auth/register', { method: 'POST', headers: { 'X-Player-Id': 'guest_mod_' + String(++n).padStart(4, '0'), 'Content-Type': 'application/json' }, body: JSON.stringify({ email: username.toLowerCase() + '@example.com', username, password: 'password123' }) });
  const b = await json(r); assert.strictEqual(r.status, 201, JSON.stringify(b)); return b.token;
}
const mine = async (token) => (await call('GET', '/api/recordings', token)).body;
const settle = () => app.locals.moderation.idle();
const feedIds = async (token) => (await call('GET', '/api/recordings/feed?limit=20', token)).body.recordings.map((r) => r.id);
const video = async (token, id) => (await fetch(base + `/api/recordings/${id}/video`, { headers: { Authorization: 'Bearer ' + token } })).status;

let ann, ben;
before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-mod-'));
  db = createDb(dataDir);
  app = createApp({ db, moderator: stand, authLimit: { max: 1000, windowMs: 60e3 } });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
  ann = await signUp('ModAnn'); ben = await signUp('ModBen');
  db.setPremium(db.userByUsername('ModAnn').id, true);
});
after(() => { app.locals.moderation.stop(); server.close(); db.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });

test('a new recording is pending, hidden from others, then approved', async () => {
  let open; gate = new Promise((r) => { open = r; });
  const up = await upload(ann, 'ok');
  assert.strictEqual(up.status, 201);
  assert.strictEqual(up.body.recording.status, 'pending');
  const id = up.body.recording.id;
  assert.strictEqual(await video(ann, id), 200, 'the owner can watch it while pending');
  assert.strictEqual(await video(ben, id), 404, 'nobody else can yet');
  assert.ok(!(await feedIds(ben)).includes(id), 'not in the feed yet');
  open(); gate = null; await settle();
  assert.strictEqual((await mine(ann)).recordings.find((r) => r.id === id).status, 'approved');
  assert.strictEqual(await video(ben, id), 200);
  assert.ok((await feedIds(ben)).includes(id));
});

test('flagged: held for review, still hidden; rejected: video deleted and a strike', async () => {
  const flag = (await upload(ann, 'flag')).body.recording.id;
  await settle();
  let r = (await mine(ann)).recordings.find((x) => x.id === flag);
  assert.deepStrictEqual([r.status, r.reason], ['review', 'flagged']);
  assert.strictEqual(await video(ben, flag), 404);
  assert.strictEqual(await video(ann, flag), 200, 'the owner still can');

  const nude = (await upload(ann, 'nude')).body.recording.id;
  await settle();
  const me = await mine(ann);
  r = me.recordings.find((x) => x.id === nude);
  assert.deepStrictEqual([r.status, r.reason], ['rejected', 'nudity']);
  assert.strictEqual(me.strikes, 1);
  assert.strictEqual(me.canRecord, true);
  assert.strictEqual(await video(ann, nude), 404, 'the video is gone, even for the owner');
  assert.ok(!fs.readdirSync(path.join(dataDir, 'videos')).some((f) => f.startsWith(nude)));
  assert.strictEqual(me.recordings.filter((x) => x.status !== 'rejected').length, 2, 'rejected ones don\'t count toward the limit');
});

test('an unreadable file is rejected without a strike', async () => {
  const id = (await upload(ann, 'junk')).body.recording.id;
  await settle();
  const me = await mine(ann);
  assert.strictEqual(me.recordings.find((x) => x.id === id).reason, 'unreadable');
  assert.strictEqual(me.strikes, 1);
});

test('three rejections turn recording off for the account', async () => {
  // make room: Premium keeps 3 (two approved/held ones are stored)
  for (const r of (await mine(ann)).recordings) await call('DELETE', '/api/recordings/' + r.id, ann);
  for (let i = 0; i < 2; i++) { assert.strictEqual((await upload(ann, 'nude')).status, 201); await settle(); }
  const me = await mine(ann);
  assert.strictEqual(me.strikes, 3);
  assert.strictEqual(me.canRecord, false);
  assert.strictEqual((await call('GET', '/api/me', ann)).body.account.canRecord, false, 'the flag is part of the player data');
  const refused = await upload(ann, 'ok');
  assert.strictEqual(refused.status, 403);
  assert.strictEqual(refused.body.code, 'recording_banned');
  db.setStrikes(db.userByUsername('ModAnn').id, 0);                            // what the review script's --unban does
  assert.strictEqual((await mine(ann)).canRecord, true);
});

test('reports: friends-or-public viewers only, once each; three hide the run for review', async () => {
  const id = (await upload(ben, 'ok')).body.recording.id;
  await settle();
  assert.strictEqual((await call('POST', `/api/recordings/${id}/report`, ben, { reason: 'nudity' })).status, 404, 'not your own');
  assert.strictEqual((await call('POST', `/api/recordings/${id}/report`, ann, { reason: 'rude' })).status, 400);
  assert.strictEqual((await call('POST', `/api/recordings/${id}/report`, null, { reason: 'nudity' })).status, 403, 'accounts only');
  let r = await call('POST', `/api/recordings/${id}/report`, ann, { reason: 'nudity' });
  assert.deepStrictEqual(r.body, { reports: 1, hidden: false });
  r = await call('POST', `/api/recordings/${id}/report`, ann, { reason: 'nudity' });
  assert.strictEqual(r.body.reports, 1, 'one report per player');
  const c1 = await signUp('ModCy'), c2 = await signUp('ModDi');
  await call('POST', `/api/recordings/${id}/report`, c1, { reason: 'hate' });
  r = await call('POST', `/api/recordings/${id}/report`, c2, { reason: 'other' });
  assert.deepStrictEqual(r.body, { reports: 3, hidden: true });
  assert.strictEqual(await video(ann, id), 404, 'hidden from others');
  const own = (await mine(ben)).recordings.find((x) => x.id === id);
  assert.deepStrictEqual([own.status, own.reason], ['review', 'reported']);
  const review = db.reviewList().find((x) => x.id === id);
  assert.strictEqual(review.reports, 3);
  // a reviewer approves it again (npm run server:review -- --approve <id>)
  db.moderate(id, { status: 'approved', reason: null, score: 0 });
  assert.strictEqual(await video(ann, id), 200);
});

test('a run held for language keeps what was heard for the reviewer, never shown to players', async () => {
  for (const r of (await mine(ben)).recordings) await call('DELETE', '/api/recordings/' + r.id, ben);   // free players keep 1
  const id = (await upload(ben, 'swear')).body.recording.id;
  await settle();
  const own = (await mine(ben)).recordings.find((x) => x.id === id);
  assert.deepStrictEqual([own.status, own.reason, own.mod_heard], ['review', 'language', undefined]);
  assert.strictEqual(db.reviewList().find((x) => x.id === id).mod_heard, 'oh shit I fell');
  assert.strictEqual(await video(ann, id), 404, 'hidden from others');
  db.moderate(id, { status: 'approved', reason: null, score: 0 });          // a reviewer approves it: the transcript goes
  assert.strictEqual(db.recording(id).mod_heard, null);
});

test('a stopped server picks up recordings still pending', async () => {
  for (const r of (await mine(ben)).recordings) await call('DELETE', '/api/recordings/' + r.id, ben);   // free players keep 1
  const id = (await upload(ben, 'ok', 'friends')).body.recording.id;
  await settle();
  db.moderate(id, { status: 'pending' });                                    // as if the server stopped mid-check
  app.locals.moderation.start();
  await settle();
  assert.strictEqual((await mine(ben)).recordings.find((x) => x.id === id).status, 'approved');
});

test('the real model: a sample clip passes, a broken file is unreadable', { timeout: 120000 }, async () => {
  const m = createModerator();
  const clip = await m.check(path.join(__dirname, '..', 'scripts', 'sample-runs', 'stack.webm'));
  assert.strictEqual(clip.status, 'approved', JSON.stringify(clip));
  assert.ok(clip.score < 0.1 && clip.frames >= 5, JSON.stringify(clip));
  const junk = path.join(dataDir, 'junk.webm'); fs.writeFileSync(junk, WEBM('not really a video'));
  const bad = await m.check(junk);
  assert.deepStrictEqual([bad.status, bad.reason, bad.strike], ['rejected', 'unreadable', false]);
});

// speech clips made with Windows' text-to-speech over a sample run (test/fixtures):
//   speech-clean  "Okay, here we go. Jump over the wall, grab the coin, and run to the finish line. Yes, I made it!"
//   speech-curse  "Oh no, this level is shit. What the fuck, I keep falling in the water. Damn it."
//   no-audio      a few seconds of a sample run with no sound track
test('the real speech check: cursing is rejected with a strike, clean speech and no sound pass', { timeout: 300000 }, async () => {
  const m = createModerator(), fx = (n) => path.join(__dirname, 'fixtures', n + '.webm');
  const clean = await m.check(fx('speech-clean'));
  assert.strictEqual(clean.status, 'approved', JSON.stringify(clean));
  assert.match(clean.heard, /finish line/i);
  const curse = await m.check(fx('speech-curse'));
  assert.deepStrictEqual([curse.status, curse.reason, curse.strike], ['rejected', 'language', true], JSON.stringify(curse));
  assert.ok(curse.badWords >= 2);
  const silent = await m.check(fx('no-audio'));
  assert.deepStrictEqual([silent.status, silent.heard], ['approved', null], JSON.stringify(silent));
  // fewer than langRejectAt bad words: held for a person to look at, without a strike
  const one = createModerator({ langRejectAt: 9 });
  const held = await one.check(fx('speech-curse'));
  assert.deepStrictEqual([held.status, held.reason, held.strike], ['review', 'language', undefined], JSON.stringify(held));
});
