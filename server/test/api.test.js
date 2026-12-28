// API tests: node --test test/   (uses a temporary data folder and a random port)
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');

let server, base, dataDir, db;
const P = 'player_test_0001', Q = 'player_test_0002';
const call = (method, url, { id = P, body } = {}) => fetch(base + url, {
  method, headers: { ...(id ? { 'X-Player-Id': id } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
  body: body !== undefined ? JSON.stringify(body) : undefined,
});
const rec = (id, extra = {}) => ({ id, mode: 'static', level: [{ kind: 'floor' }], player: { fx: 0, fy: 0 }, ...extra });

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-test-'));
  db = createDb(dataDir);
  const app = createApp({ db });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); db.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });

test('health needs no player id', async () => {
  const r = await call('GET', '/api/health', { id: null });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.headers.get('access-control-allow-origin'), '*');
});

test('player id is required and validated', async () => {
  assert.strictEqual((await call('GET', '/api/me', { id: null })).status, 400);
  assert.strictEqual((await call('GET', '/api/me', { id: 'bad id!' })).status, 400);
});

test('new player is empty', async () => {
  const me = await (await call('GET', '/api/me')).json();
  assert.deepStrictEqual(me, { playerId: P, account: null, limits: { id: 'free', name: 'Free', recordings: 1, seconds: 30, games: 1 }, kv: {}, drafts: [], published: [], empty: true });
});

test('kv set, overwrite, delete; keys with spaces and colons', async () => {
  assert.strictEqual((await call('PUT', '/api/kv/' + encodeURIComponent('runs:Tap Rush'), { body: { value: 3 } })).status, 204);
  await call('PUT', '/api/kv/' + encodeURIComponent('comments:Flap'), { body: { value: [{ id: 'a', text: 'hi' }] } });
  await call('PUT', '/api/kv/' + encodeURIComponent('runs:Tap Rush'), { body: { value: 4 } });
  let me = await (await call('GET', '/api/me')).json();
  assert.deepStrictEqual(me.kv, { 'runs:Tap Rush': 4, 'comments:Flap': [{ id: 'a', text: 'hi' }] });
  await call('PUT', '/api/kv/' + encodeURIComponent('comments:Flap'), { body: { value: null } });
  me = await (await call('GET', '/api/me')).json();
  assert.deepStrictEqual(me.kv, { 'runs:Tap Rush': 4 });
  assert.strictEqual((await call('PUT', '/api/kv/x', { body: {} })).status, 400);
});

test('drafts: newest first, replace by id, delete, cap of 30', async () => {
  await call('PUT', '/api/drafts/a1', { body: rec('a1', { name: 'one' }) });
  await call('PUT', '/api/drafts/b2', { body: rec('b2') });
  await call('PUT', '/api/drafts/a1', { body: rec('a1', { name: 'one v2' }) });
  let d = await (await call('GET', '/api/drafts')).json();
  assert.deepStrictEqual(d.map((r) => r.id), ['a1', 'b2']);
  assert.strictEqual(d[0].name, 'one v2');
  assert.strictEqual((await call('DELETE', '/api/drafts/b2')).status, 204);
  assert.strictEqual((await call('DELETE', '/api/drafts/b2')).status, 404);
  for (let i = 0; i < 35; i++) await call('PUT', '/api/drafts/n' + i, { body: rec('n' + i) });
  d = await (await call('GET', '/api/drafts')).json();
  assert.strictEqual(d.length, 30);
  assert.strictEqual(d[0].id, 'n34');
});

test('record validation and unknown lists', async () => {
  assert.strictEqual((await call('PUT', '/api/drafts/x1', { body: rec('other') })).status, 400);
  assert.strictEqual((await call('PUT', '/api/drafts/x1', { body: { id: 'x1' } })).status, 400);
  assert.strictEqual((await call('GET', '/api/secrets')).status, 404);
});

test('players are separate; published list works', async () => {
  await call('PUT', '/api/published/p1', { id: Q, body: rec('p1', { name: 'Pub' }) });
  const q = await (await call('GET', '/api/me', { id: Q })).json();
  assert.deepStrictEqual(q.published.map((r) => r.id), ['p1']);
  const p = await (await call('GET', '/api/me')).json();
  assert.deepStrictEqual(p.published, []);
});

test('level names with cursing or slurs are refused', async () => {
  const check = async (name) => (await (await call('POST', '/api/check-name', { body: { name } })).json()).ok;
  assert.deepStrictEqual([await check('Coin Canyon'), await check('sh1t run'), await check('F u c k'), await check('Damn it')], [true, false, false, false]);
  assert.strictEqual((await call('POST', '/api/check-name', { body: {} })).status, 400);
  const r = await call('PUT', '/api/published/b1', { body: rec('b1', { name: 'fuuuck' }) });
  assert.strictEqual(r.status, 400);
  assert.strictEqual((await r.json()).code, 'bad_name');
  assert.strictEqual((await call('PUT', '/api/drafts/b1', { body: rec('b1', { name: 'fuuuck' }) })).status, 204);   // drafts stay private
});

test('import only fills an empty player', async () => {
  const R = 'player_test_0003';
  const body = { kv: { 'runs:Flap': 2 }, drafts: [rec('d1')], published: [rec('p9')] };
  assert.strictEqual((await call('POST', '/api/import', { id: R, body })).status, 200);
  assert.strictEqual((await call('POST', '/api/import', { id: R, body })).status, 409);
  const me = await (await call('GET', '/api/me', { id: R })).json();
  assert.deepStrictEqual([me.kv, me.drafts.length, me.published.length, me.empty], [{ 'runs:Flap': 2 }, 1, 1, false]);
});

test('data survives a restart (written to disk)', async () => {
  const db2 = createDb(dataDir);
  const p = db2.getAll(P); db2.close();
  assert.strictEqual(p.kv['runs:Tap Rush'], 4);
  assert.strictEqual(p.drafts.length, 30);
});
