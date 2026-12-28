// Challenges between friends: send, list, try, beat, send back, remove.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');

let server, base, dataDir, db;
const call = async (method, url, { id, token, body } = {}) => {
  const r = await fetch(base + url, {
    method,
    headers: { ...(id ? { 'X-Player-Id': id } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let out = null; try { out = text ? JSON.parse(text) : null; } catch (e) { out = text; }
  return { status: r.status, body: out };
};
const G = (n) => 'guest_chal_' + String(n).padStart(4, '0');
async function signUp(n, username) {
  const r = await call('POST', '/api/auth/register', { id: G(n), body: { email: username.toLowerCase() + '@example.com', username, password: 'password123' } });
  assert.strictEqual(r.status, 201, JSON.stringify(r.body));
  return r.body.token;
}
let A, B, C;

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-chal-'));
  db = createDb(dataDir);
  const app = createApp({ db, authLimit: { max: 1000, windowMs: 60e3 } });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
  A = await signUp(1, 'Ana'); B = await signUp(2, 'Ben'); C = await signUp(3, 'Cal');
  await call('POST', '/api/friends/Ben', { token: A });
  await call('POST', '/api/friends/Ana/accept', { token: B });
});
after(() => { server.close(); db.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });

test('only friends can be challenged, and guests not at all', async () => {
  const body = { to: 'Cal', game: 'Pebble Path', board: 'Pebble Path', lower: true, score: 12.5 };
  assert.strictEqual((await call('POST', '/api/challenges', { token: A, body })).status, 403);
  assert.strictEqual((await call('POST', '/api/challenges', { id: G(9), body: { ...body, to: 'Ben' } })).status, 403);
  assert.strictEqual((await call('POST', '/api/challenges', { token: A, body: { ...body, to: 'Ana' } })).status, 400);
  assert.strictEqual((await call('POST', '/api/challenges', { token: A, body: { ...body, to: 'Ben', board: 'Other' } })).status, 400);
  assert.strictEqual((await call('POST', '/api/challenges', { token: A, body: { ...body, to: 'Ben', score: 'x' } })).status, 400);
});

test('send, list both ways, a second one on the same board replaces the first', async () => {
  const body = { to: 'Ben', game: 'Pebble Path', board: 'Pebble Path', lower: true, score: 12.5 };
  assert.strictEqual((await call('POST', '/api/challenges', { token: A, body })).status, 201);
  assert.strictEqual((await call('POST', '/api/challenges', { token: A, body: { ...body, score: 11 } })).status, 201);
  const b = (await call('GET', '/api/challenges', { token: B })).body, a = (await call('GET', '/api/challenges', { token: A })).body;
  assert.strictEqual(b.incoming.length, 1); assert.strictEqual(b.outgoing.length, 0);
  assert.strictEqual(b.incoming[0].score, 11); assert.strictEqual(b.incoming[0].from.username, 'Ana'); assert.strictEqual(b.incoming[0].lower, true);
  assert.strictEqual(b.incoming[0].status, 'open'); assert.strictEqual(b.incoming[0].rec, undefined);   // a seeded game: no record needed
  assert.strictEqual(a.outgoing.length, 1); assert.strictEqual(a.outgoing[0].to.username, 'Ben');
});

test('tries keep the best; beating the score marks it beaten', async () => {
  const id = (await call('GET', '/api/challenges', { token: B })).body.incoming[0].id;
  assert.strictEqual((await call('POST', '/api/challenges/' + id + '/try', { token: A, body: { score: 1 } })).status, 404);   // only the challenged player
  let r = await call('POST', '/api/challenges/' + id + '/try', { token: B, body: { score: 14 } });
  assert.deepStrictEqual(r.body, { beaten: false, best: 14 });
  r = await call('POST', '/api/challenges/' + id + '/try', { token: B, body: { score: 10.2 } });
  assert.deepStrictEqual(r.body, { beaten: true, best: 10.2 });
  const a = (await call('GET', '/api/challenges', { token: A })).body.outgoing[0];
  assert.strictEqual(a.status, 'beaten'); assert.strictEqual(a.best, 10.2); assert.strictEqual(a.tries, 2);
});

test('sending one back replaces the one answered', async () => {
  const id = (await call('GET', '/api/challenges', { token: B })).body.incoming[0].id;
  assert.strictEqual((await call('POST', '/api/challenges', { token: B, body: { to: 'Ana', game: 'Pebble Path', board: 'Pebble Path', lower: true, score: 10.2, reply: id } })).status, 201);
  const b = (await call('GET', '/api/challenges', { token: B })).body, a = (await call('GET', '/api/challenges', { token: A })).body;
  assert.strictEqual(b.incoming.length, 0); assert.strictEqual(b.outgoing.length, 1);
  assert.strictEqual(a.incoming.length, 1); assert.strictEqual(a.incoming[0].score, 10.2); assert.strictEqual(a.outgoing.length, 0);
});

test('a challenge lasts 48 hours, beaten or not, then it is gone for both and can\'t be tried or sent back', async () => {
  const raw = new (require('node:sqlite').DatabaseSync)(path.join(dataDir, 'mgs.db')), H = 3600e3;
  const age = (id, ms) => raw.prepare('UPDATE challenges SET created = ? WHERE id = ?').run(Date.now() - ms, id);
  const send = async (game) => (await call('POST', '/api/challenges', { token: A, body: { to: 'Ben', game, board: game, lower: true, score: 9 } })).body.id;
  const list = async (token, k) => (await call('GET', '/api/challenges', { token })).body[k];
  const open = await send('Clock One'), beaten = await send('Clock Two');
  assert.ok(Math.abs((await list(B, 'incoming')).find((c) => c.id === open).left - 48 * H) < 5000);
  assert.strictEqual((await call('POST', '/api/challenges/' + beaten + '/try', { token: B, body: { score: 5 } })).body.beaten, true);
  age(open, 47 * H); age(beaten, 47 * H);
  const left = (await list(A, 'outgoing')).find((c) => c.id === open).left;
  assert.ok(left > 0.99 * H && left <= H, 'one hour left: ' + left);
  age(open, 48 * H); age(beaten, 48 * H);
  assert.strictEqual((await call('POST', '/api/challenges/' + open + '/try', { token: B, body: { score: 5 } })).status, 404);
  const back = await call('POST', '/api/challenges', { token: B, body: { to: 'Ana', game: 'Clock Two', board: 'Clock Two', lower: true, score: 5, reply: beaten } });
  assert.strictEqual(back.status, 410); assert.strictEqual(back.body.code, 'challenge_over');
  assert.ok(!(await list(B, 'incoming')).some((c) => c.id === open || c.id === beaten));
  assert.ok(!(await list(A, 'outgoing')).some((c) => c.id === open || c.id === beaten));
  assert.ok(!(await list(A, 'incoming')).some((c) => c.game === 'Clock Two'));
  raw.close();
});

test('a player game comes with its record; either side can remove a challenge', async () => {
  await call('PUT', '/api/published/lv1', { token: A, body: { id: 'lv1', mode: 'static', name: 'Ana Level', level: [{ kind: 'floor' }], player: { fx: 0, fy: 0 } } });
  await call('POST', '/api/challenges', { token: A, body: { to: 'Ben', game: 'Ana Level', board: 'Ana Level|score', lower: false, score: 1200 } });
  const c = (await call('GET', '/api/challenges', { token: B })).body.incoming.find((x) => x.game === 'Ana Level');
  assert.strictEqual(c.rec.id, 'lv1'); assert.strictEqual(c.by, 'Ana'); assert.strictEqual(c.lower, false);
  assert.strictEqual((await call('DELETE', '/api/challenges/' + c.id, { token: C })).status, 404);
  assert.strictEqual((await call('DELETE', '/api/challenges/' + c.id, { token: B })).status, 204);
  assert.ok(!(await call('GET', '/api/challenges', { token: A })).body.outgoing.some((x) => x.id === c.id));
});
