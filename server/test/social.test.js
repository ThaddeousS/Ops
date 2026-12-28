// Accounts, leaderboards, search and friends.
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
  return { status: r.status, body: text ? JSON.parse(text) : null };
};
const G = (n) => 'guest_social_' + String(n).padStart(4, '0');
async function signUp(n, username, extra = {}) {
  const r = await call('POST', '/api/auth/register', { id: G(n), body: { email: username.toLowerCase() + '@example.com', username, password: 'password123', ...extra } });
  assert.strictEqual(r.status, 201, JSON.stringify(r.body));
  return r.body.token;
}

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-social-'));
  // an old JSON-file player, to check the one-time migration
  fs.mkdirSync(path.join(dataDir, 'players'));
  fs.writeFileSync(path.join(dataDir, 'players', 'old_player_0001.json'), JSON.stringify({ id: 'old_player_0001', kv: { 'runs:Flap': 5 }, drafts: [{ id: 'b', level: [] }, { id: 'a', level: [] }], published: [] }));
  db = createDb(dataDir);
  const app = createApp({ db, authLimit: { max: 1000, windowMs: 60e3 } });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); db.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });

test('old JSON-file data is migrated once', async () => {
  const me = await call('GET', '/api/me', { id: 'old_player_0001' });
  assert.strictEqual(me.body.kv['runs:Flap'], 5);
  assert.deepStrictEqual(me.body.drafts.map((d) => d.id), ['b', 'a']);
  assert.ok(fs.existsSync(path.join(dataDir, 'players.migrated')));
});

test('sign up keeps the guest data and returns a session', async () => {
  await call('PUT', '/api/kv/' + encodeURIComponent('runs:Stack'), { id: G(1), body: { value: 9 } });
  const token = await signUp(1, 'NovaFox');
  const me = await call('GET', '/api/me', { token });
  assert.deepStrictEqual(me.body.account, { username: 'NovaFox', email: 'novafox@example.com', color: me.body.account.color, premium: false, plan: 'free', avatar: null, strikes: 0, canRecord: true });
  assert.strictEqual(me.body.kv['runs:Stack'], 9);
  // the old guest id now belongs to an account and can't be used as a guest
  const asGuest = await call('GET', '/api/me', { id: G(1) });
  assert.strictEqual(asGuest.status, 401);
  assert.strictEqual(asGuest.body.code, 'not_guest');
});

test('sign-up validation and duplicates', async () => {
  const bad = (body) => call('POST', '/api/auth/register', { id: G(99), body: { email: 'x@example.com', username: 'Someone', password: 'password123', ...body } });
  assert.strictEqual((await bad({ email: 'nope' })).body.field, 'email');
  assert.strictEqual((await bad({ username: 'a b' })).body.field, 'username');
  assert.strictEqual((await bad({ password: 'short' })).body.field, 'password');
  const dupEmail = await bad({ email: 'NOVAFOX@example.com' });
  assert.deepStrictEqual([dupEmail.status, dupEmail.body.field], [409, 'email']);
  const dupName = await bad({ username: 'novafox' });
  assert.deepStrictEqual([dupName.status, dupName.body.field], [409, 'username']);
});

test('login, wrong password, logout', async () => {
  const wrong = await call('POST', '/api/auth/login', { body: { email: 'novafox@example.com', password: 'nope-nope' } });
  assert.strictEqual(wrong.status, 401);
  const unknown = await call('POST', '/api/auth/login', { body: { email: 'nobody@example.com', password: 'password123' } });
  assert.strictEqual(unknown.status, 401);
  const ok = await call('POST', '/api/auth/login', { body: { email: 'NovaFox@Example.com', password: 'password123' } });
  assert.strictEqual(ok.status, 200);
  assert.strictEqual((await call('GET', '/api/me', { token: ok.body.token })).body.kv['runs:Stack'], 9);   // same data on a "new device"
  assert.strictEqual((await call('POST', '/api/auth/logout', { token: ok.body.token })).status, 204);
  const after = await call('GET', '/api/me', { token: ok.body.token });
  assert.deepStrictEqual([after.status, after.body.code], [401, 'bad_token']);
});

test('login attempts are rate limited', async () => {
  const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-limit-'));
  const db2 = createDb(d2), app2 = createApp({ db: db2, authLimit: { max: 3, windowMs: 60e3 } });
  const s2 = await new Promise((r) => { const s = app2.listen(0, '127.0.0.1', () => r(s)); });
  const url = `http://127.0.0.1:${s2.address().port}/api/auth/login`;
  const codes = [];
  for (let i = 0; i < 5; i++) codes.push((await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email":"a@b.cd","password":"x"}' })).status);
  s2.close(); db2.close(); fs.rmSync(d2, { recursive: true, force: true });
  assert.deepStrictEqual(codes, [401, 401, 401, 429, 429]);
});

test('many leaderboards in one request are the same as one by one', async () => {
  const id = G(51), names = ['Sky Tower|score', 'Galaxy Glue', 'No Such Board'];
  const many = await call('POST', '/api/leaderboards', { id, body: { boards: names, limit: 5 } });
  assert.strictEqual(many.status, 200);
  for (let i = 0; i < names.length; i++) assert.deepStrictEqual(many.body[i], (await call('GET', '/api/leaderboard/' + encodeURIComponent(names[i]) + '?limit=5', { id })).body);
  assert.strictEqual((await call('POST', '/api/leaderboards', { id, body: { boards: 'x' } })).status, 400);
  assert.strictEqual((await call('POST', '/api/leaderboards', { id, body: { boards: Array(201).fill('x') } })).status, 400);
});

test('leaderboards: direction, only improvements, accounts only, ranks', async () => {
  const mochi = await signUp(2, 'Mochi'), luna = await signUp(3, 'LunaByte');
  const nova = (await call('POST', '/api/auth/login', { body: { email: 'novafox@example.com', password: 'password123' } })).body.token;
  const sub = (opts, scores) => call('POST', '/api/scores', { ...opts, body: { scores } });
  await sub({ token: nova }, [{ board: 'Sky Tower|score', value: 30, lower: false }, { board: 'Galaxy Glue', value: 250, lower: true }]);
  await sub({ token: mochi }, [{ board: 'Sky Tower|score', value: 41, lower: false }, { board: 'Galaxy Glue', value: 199, lower: true }]);
  await sub({ token: luna }, [{ board: 'Sky Tower|score', value: 30, lower: false }]);
  await sub({ id: G(50) }, [{ board: 'Sky Tower|score', value: 44, lower: false }]);          // a guest: not listed
  const worse = await sub({ token: mochi }, [{ board: 'Sky Tower|score', value: 10, lower: false }, { board: 'Galaxy Glue', value: 300, lower: true }]);
  assert.strictEqual(worse.body.improved, 0);
  // a later score can't flip the board's direction
  await sub({ token: nova }, [{ board: 'Galaxy Glue', value: 260, lower: false }]);

  const tr = (await call('GET', '/api/leaderboard/' + encodeURIComponent('Sky Tower|score'), { token: nova })).body;
  assert.deepStrictEqual(tr.top.map((r) => [r.rank, r.username, r.value, r.you]), [[1, 'Mochi', 41, false], [2, 'NovaFox', 30, true], [2, 'LunaByte', 30, false]]);
  assert.deepStrictEqual(tr.you, { value: 30, rank: 2 });
  const rx = (await call('GET', '/api/leaderboard/' + encodeURIComponent('Galaxy Glue'), { token: nova })).body;
  assert.deepStrictEqual([rx.lower, rx.top.map((r) => r.username), rx.you], [true, ['Mochi', 'NovaFox'], { value: 250, rank: 2 }]);
  const guest = (await call('GET', '/api/leaderboard/' + encodeURIComponent('Sky Tower|score'), { id: G(50) })).body;
  assert.deepStrictEqual(guest.you, { value: 44, rank: 1 });                             // where the guest would place
  assert.strictEqual(guest.top.length, 3);
  const empty = (await call('GET', '/api/leaderboard/Nothing', { token: nova })).body;
  assert.deepStrictEqual(empty, { board: 'Nothing', lower: null, top: [], you: null });
  assert.strictEqual((await sub({ token: nova }, [{ board: 'x', value: 'NaN' }])).status, 400);
});

test('scores: implausible values are rejected one by one', async () => {
  const id = G(70), sub = (scores) => call('POST', '/api/scores', { id, body: { scores } });
  const r = (await sub([
    { board: 'Sky Tower|score', value: 12.5 },        // floors, hits and points are whole numbers
    { board: 'Galaxy Glue', value: 0, lower: true },  // a time must be positive
    { board: 'Galaxy Glue', value: 4000 },            // more than an hour
    { board: 'Pop Shot|score', value: -1 },
    { board: 'Sky Tower|score', value: 12 },          // fine
    { board: 'Galaxy Glue', value: 9.876, lower: false } // fine; rounded, and the client's direction is ignored
  ])).body;
  assert.deepStrictEqual(r.rejected.map((x) => x.board), ['Sky Tower|score', 'Galaxy Glue', 'Galaxy Glue', 'Pop Shot|score']);
  assert.strictEqual(r.improved, 2);
  const cu = (await call('GET', '/api/leaderboard/' + encodeURIComponent('Galaxy Glue'), { id })).body;
  assert.deepStrictEqual([cu.lower, cu.you.value], [true, 9.88]);

  // a published level: time must be positive, points no more than the level can give
  await call('PUT', '/api/published/lvl1', { id, body: { id: 'lvl1', name: 'My Level', level: [{ kind: 'collectable', pts: 250 }, { kind: 'collectable' }, { kind: 'floor' }] } });
  const lv = (await sub([
    { board: 'My Level', value: 0, lower: true },
    { board: 'My Level', value: 14.2, lower: true },
    { board: 'My Level|score', value: 1351 },         // max is 1000 + 250 + 100
    { board: 'My Level|score', value: 1350 },
    { board: 'Other Level|score', value: 50000 },     // not this player's level: only the general limit
  ])).body;
  assert.deepStrictEqual(lv.rejected.map((x) => [x.board, x.value]), [['My Level', 0], ['My Level|score', 1351]]);
  assert.strictEqual(lv.improved, 3);
});

test('search: accounts only, partial match, relation, needs login', async () => {
  const nova = (await call('POST', '/api/auth/login', { body: { email: 'novafox@example.com', password: 'password123' } })).body.token;
  const r = await call('GET', '/api/players?q=o', { token: nova });
  assert.strictEqual(r.status, 400);
  const res = (await call('GET', '/api/players?q=' + encodeURIComponent('ch'), { token: nova })).body;
  assert.deepStrictEqual(res.map((p) => [p.username, p.relation]), [['Mochi', 'none']]);
  assert.ok(!('email' in res[0]) && !('id' in res[0]));                                  // nothing private in results
  const lun = (await call('GET', '/api/players?q=lun', { token: nova })).body;
  assert.deepStrictEqual(lun.map((p) => p.username), ['LunaByte']);
  assert.strictEqual((await call('GET', '/api/players?q=' + encodeURIComponent('%_'), { token: nova })).body.length, 0);
  assert.strictEqual((await call('GET', '/api/players?q=mochi', { id: G(60) })).status, 403);
});

test('friends: request, accept, lists, scores, decline, unfriend', async () => {
  const login = async (e) => (await call('POST', '/api/auth/login', { body: { email: e + '@example.com', password: 'password123' } })).body.token;
  const nova = await login('novafox'), mochi = await login('mochi'), luna = await login('lunabyte');
  assert.deepStrictEqual((await call('POST', '/api/friends/Mochi', { token: nova })).body, { relation: 'pending-out' });
  assert.deepStrictEqual((await call('POST', '/api/friends/Mochi', { token: nova })).body, { relation: 'pending-out' });   // no duplicates
  let m = (await call('GET', '/api/friends', { token: mochi })).body;
  assert.deepStrictEqual([m.incoming.map((x) => x.username), m.friends.length], [['NovaFox'], 0]);
  assert.strictEqual((await call('GET', '/api/players?q=nova', { token: mochi })).body[0].relation, 'pending-in');
  assert.deepStrictEqual((await call('POST', '/api/friends/NovaFox/accept', { token: mochi })).body, { relation: 'friends' });
  const n = (await call('GET', '/api/friends', { token: nova })).body;
  assert.deepStrictEqual(n.friends.map((f) => [f.username, f.scores['Sky Tower|score']]), [['Mochi', 41]]);
  // asking someone who already asked you accepts it
  await call('POST', '/api/friends/NovaFox', { token: luna });
  assert.deepStrictEqual((await call('POST', '/api/friends/LunaByte', { token: nova })).body, { relation: 'friends' });
  // friends-only leaderboard
  const fb = (await call('GET', '/api/leaderboard/' + encodeURIComponent('Sky Tower|score') + '?scope=friends', { token: mochi })).body;
  assert.deepStrictEqual(fb.top.map((r) => [r.username, r.friend, r.you]), [['Mochi', false, true], ['NovaFox', true, false]]);
  // unfriend, decline, errors
  assert.strictEqual((await call('DELETE', '/api/friends/Mochi', { token: nova })).status, 204);
  assert.strictEqual((await call('GET', '/api/friends', { token: mochi })).body.friends.length, 0);
  assert.strictEqual((await call('POST', '/api/friends/NovaFox', { token: nova })).status, 400);
  assert.strictEqual((await call('POST', '/api/friends/Nobody', { token: nova })).status, 404);
  assert.strictEqual((await call('POST', '/api/friends/Mochi/accept', { token: nova })).status, 404);
  assert.strictEqual((await call('GET', '/api/friends', { id: G(70) })).status, 403);
});

test('profiles: friends and yourself only; stats, ranked scores, published levels', async () => {
  const pete = await signUp(80, 'PixelPete'), rook = await signUp(81, 'Rook'), nova = (await call('POST', '/api/auth/login', { body: { email: 'novafox@example.com', password: 'password123' } })).body.token;
  await call('PUT', '/api/kv/' + encodeURIComponent('runs:Brick by Brick'), { token: pete, body: { value: 4 } });
  await call('PUT', '/api/kv/' + encodeURIComponent('runs:Pop Shot'), { token: pete, body: { value: 2 } });
  await call('PUT', '/api/kv/' + encodeURIComponent('runs:Pete Peak'), { token: pete, body: { value: 1 } });
  await call('POST', '/api/scores', { token: pete, body: { scores: [{ board: 'Brick by Brick|score', value: 999 }, { board: 'Pop Shot|score', value: 1 }] } });
  await call('PUT', '/api/published/pp1', { token: pete, body: { id: 'pp1', name: 'Pete Peak', mode: 'static', W: 800, H: 600, player: { fx: .5, fy: .5 }, level: [{ kind: 'collectable', pts: 100 }] } });
  await call('POST', '/api/scores', { token: pete, body: { scores: [{ board: 'Pete Peak|score', value: 1100 }] } });
  await call('PUT', '/api/drafts/pd1', { token: pete, body: { id: 'pd1', name: 'secret', level: [] } });
  await call('PUT', '/api/kv/profile', { token: pete, body: { value: { bg: 'ocean', badge: 'gold' } } });

  assert.strictEqual((await call('GET', '/api/players/PixelPete', { token: rook })).status, 403);      // not friends yet
  assert.strictEqual((await call('GET', '/api/players/PixelPete', { id: G(82) })).status, 403);        // guests can't
  assert.strictEqual((await call('GET', '/api/players/Nobody', { token: rook })).status, 404);
  await call('POST', '/api/friends/PixelPete', { token: rook });
  assert.strictEqual((await call('GET', '/api/players/PixelPete', { token: rook })).status, 403);      // a request isn't enough
  await call('POST', '/api/friends/Rook/accept', { token: pete });

  const p = (await call('GET', '/api/players/PixelPete', { token: rook })).body;
  assert.strictEqual(p.relation, 'friends');
  assert.deepStrictEqual(p.stats, { gamesTried: 3, totalRuns: 7, top5: 3, firsts: 3 });   // Brick by Brick, Pop Shot and Pete Peak: first on all three (nobody else has scores there)
  assert.deepStrictEqual(p.scores['Brick by Brick|score'], { value: 999, rank: 1, lower: false });
  assert.deepStrictEqual(p.published.map((r) => r.id), ['pp1']);                           // published only: drafts stay private
  assert.ok(!('email' in p) && !('id' in p));
  assert.deepStrictEqual(p.look, { bg: 'ocean', badge: 'gold' });
  assert.strictEqual(p.premium, false);
  const fl = (await call('GET', '/api/friends', { token: rook })).body.friends.find((f) => f.username === 'PixelPete');   // the friends list cards show it too
  assert.deepStrictEqual([fl.look, fl.premium], [{ bg: 'ocean', badge: 'gold' }, false]);
  db.setPremium(db.userByUsername('PixelPete').id, true);                                 // (only the seed script does this for now)
  assert.strictEqual((await call('GET', '/api/players/PixelPete', { token: rook })).body.premium, true);
  assert.strictEqual((await call('GET', '/api/me', { token: pete })).body.account.premium, true);                         // card background and badge from the Edit profile page
  assert.strictEqual((await call('GET', '/api/players/PixelPete', { token: pete })).body.relation, 'self');
  assert.strictEqual((await call('GET', '/api/players/PixelPete', { token: nova })).status, 403);
});

test('shared feed: every account\u2019s published games, newest first, with the maker; names stay unique', async () => {
  const ann = await signUp(90, 'FeedAnn'), bo = await signUp(91, 'FeedBo');
  db.setPremium(db.userByUsername('FeedAnn').id, true);                                             // more than one game needs a plan
  const pub = (opts, id, name, updated, extra = {}) => call('PUT', '/api/published/' + id, { ...opts, body: { id, name, mode: 'stack', updated, level: [], player: {}, ...extra } });
  assert.strictEqual((await pub({ token: ann }, 'fa1', 'Ann Tower', 1000)).status, 204);
  assert.strictEqual((await pub({ token: ann }, 'fa2', 'Ann Targets', 3000, { mode: 'target' })).status, 204);
  assert.strictEqual((await pub({ token: bo }, 'fb1', 'Bo Blocks', 2000)).status, 204);
  assert.strictEqual((await pub({ id: G(92) }, 'fg1', 'Guest Game', 4000)).status, 204);            // a guest's: not shared
  await call('PUT', '/api/drafts/fd1', { token: bo, body: { id: 'fd1', name: 'Bo Draft', level: [] } });   // drafts stay private

  const seen = (await call('GET', '/api/feed', { token: bo })).body.filter((r) => /^f[abg]/.test(r.id));
  assert.deepStrictEqual(seen.map((r) => [r.name, r.by, r.mode]), [['Ann Targets', 'FeedAnn', 'target'], ['Ann Tower', 'FeedAnn', 'stack']]);   // not Bo's own
  const asGuest = (await call('GET', '/api/feed', { id: G(93) })).body.filter((r) => /^f[abg]/.test(r.id));
  assert.deepStrictEqual(asGuest.map((r) => r.name), ['Ann Targets', 'Bo Blocks', 'Ann Tower']);

  // a name another player published is taken (any case); your own can be published again
  assert.deepStrictEqual((await call('POST', '/api/check-name', { token: bo, body: { name: 'ann tower' } })).body, { ok: false, reason: 'taken' });
  assert.deepStrictEqual((await call('POST', '/api/check-name', { token: ann, body: { name: 'Ann Tower' } })).body, { ok: true });
  const clash = await pub({ token: bo }, 'fb2', 'ANN TOWER', 5000);
  assert.deepStrictEqual([clash.status, clash.body.code], [409, 'name_taken']);
  assert.strictEqual((await pub({ token: ann }, 'fa1', 'Ann Tower', 6000)).status, 204);
  assert.strictEqual((await pub({ token: ann }, 'fa3', 'brick by brick', 7000)).status, 409);       // a seeded game's name
});
