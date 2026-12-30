// Premium picture search (pictures.js): who may search, bad words, the safety check, what is kept and served, cleanup.
// The search and the downloads are faked (no network); pictures are made with ffmpeg. The last test runs the real model.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ffmpeg = require('ffmpeg-static');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');
const { createPictures, openverse, publicIp } = require('../src/pictures');
const { createModerator } = require('../src/moderation');

let server, base, dataDir, db, pictures, imgDir;
const json = async (r) => { const t = await r.text(); try { return t ? JSON.parse(t) : null; } catch (e) { return t; } };
const call = async (method, url, { token, body, guest = 'guest_pic_anon' } = {}) => {
  const r = await fetch(base + url, {
    method, headers: { ...(token ? { Authorization: 'Bearer ' + token } : { 'X-Player-Id': guest }), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await json(r), headers: r.headers };
};
let n = 0;
async function signUp(username) {
  const r = await call('POST', '/api/auth/register', { guest: 'guest_pic_' + String(++n).padStart(4, '0'), body: { email: username.toLowerCase() + '@example.com', username, password: 'password123' } });
  assert.strictEqual(r.status, 201, JSON.stringify(r.body));
  return r.body.token;
}
// a picture file of one colour (any size, any format ffmpeg writes)
const make = (name, colour, size = '800x600') => {
  const f = path.join(imgDir, name);
  const r = spawnSync(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${colour}:s=${size}`, '-frames:v', '1', f]);
  assert.strictEqual(r.status, 0, String(r.stderr));
  return f;
};
// the colour of a picture, averaged
const colourOf = (file) => [...spawnSync(ffmpeg, ['-v', 'error', '-i', file, '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']).stdout];
// a JPEG's size, from its start-of-frame marker
const jpegSize = (buf) => { for (let i = 2; i < buf.length - 9; i++) if (buf[i] === 0xff && buf[i + 1] >= 0xc0 && buf[i + 1] <= 0xc2) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)]; return null; };

// fake web: http://img.test/<file> serves the file from imgDir; page.html is not a picture
const fakeFetch = async (url) => {
  const name = new URL(url).pathname.slice(1), f = path.join(imgDir, name);
  if (name === 'page.html') return new Response('<html></html>', { headers: { 'content-type': 'text/html' } });
  if (name === 'moved.png') return new Response(null, { status: 302, headers: { location: 'http://img.test/green.png' } });
  if (!fs.existsSync(f)) return new Response('nope', { status: 404 });
  return new Response(fs.readFileSync(f), { headers: { 'content-type': 'image/' + path.extname(f).slice(1) } });
};
const cand = (file, title) => ({ url: 'http://img.test/' + file, title: title || file, credit: 'Someone', license: 'CC BY', source: 'https://example.com/' + file });
let results = [];
const searches = [];
// stand-in safety check: red pictures are "unsafe"
const moderator = { image: async (file) => { const [r, g, b] = colourOf(file); return r > 200 && g < 60 && b < 60 ? { ok: false, reason: 'nudity', score: 0.9, sexy: 0 } : { ok: true, score: 0, sexy: 0 }; } };

let plain, prem;
before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-pic-'));
  imgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-picsrc-'));
  ['red', 'blue', 'green', 'yellow', 'purple'].forEach((c) => make(c + '.png', c));
  make('tiny.png', 'white', '8x8');
  fs.writeFileSync(path.join(imgDir, 'broken.png'), 'this is not a picture');
  db = createDb(dataDir);
  pictures = createPictures({ dataDir, moderator, fetchImpl: fakeFetch, checkHost: async (u) => new URL(u), log: { warn() {} },
    search: async (q, f, page) => { searches.push(q); return { list: results.map((c, at) => ({ ...c, at })).slice((page - 1) * 20, page * 20), more: results.length > page * 20 }; } });
  const app = createApp({ db, pictures, authLimit: { max: 1000, windowMs: 60e3 }, searchLimit: { max: 6, windowMs: 60e3 } });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
  plain = await signUp('Plain'); prem = await signUp('Prem');
  db.setPremium(db.userByEmail('prem@example.com').id, true);
});
after(() => { server.close(); db.close(); fs.rmSync(dataDir, { recursive: true, force: true }); fs.rmSync(imgDir, { recursive: true, force: true }); });

const kept = () => fs.readdirSync(path.join(dataDir, 'pictures')).sort();

test('only Premium accounts can search', async () => {
  results = [cand('blue.png')];
  assert.strictEqual((await call('POST', '/api/pictures/search', { body: { q: 'cats' } })).status, 403, 'guest');
  const r = await call('POST', '/api/pictures/search', { token: plain, body: { q: 'cats' } });
  assert.deepStrictEqual([r.status, r.body.code], [403, 'premium_required']);
  assert.deepStrictEqual(searches, [], 'nothing was searched');
  assert.strictEqual((await call('POST', '/api/pictures/search', { token: prem, body: { q: '' } })).status, 400);
  assert.strictEqual((await call('POST', '/api/pictures/search', { token: prem, body: { q: 'x'.repeat(81) } })).status, 400);
});

test('searches with cursing are refused before searching', async () => {
  const r = await call('POST', '/api/pictures/search', { token: prem, body: { q: 'fucking cats' } });
  assert.deepStrictEqual([r.status, r.body.code], [400, 'bad_words']);
  assert.deepStrictEqual(searches, []);
});

test('up to 3 pictures that pass the check, in the search\'s order; the rest are skipped and not kept', async () => {
  results = [cand('red.png', 'Unsafe'), cand('page.html'), cand('broken.png'), cand('missing.png'), cand('moved.png', 'Moved'), cand('blue.png', 'Blue'), cand('tiny.png', 'Tiny'), cand('yellow.png', 'Yellow'), cand('purple.png', 'Purple')];
  const r = await call('POST', '/api/pictures/search', { token: prem, body: { q: '  sunny  cats ' } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.deepStrictEqual(searches, ['sunny cats']);
  const got = r.body.pictures;
  assert.strictEqual(got.length, 3);
  assert.deepStrictEqual(got.map((p) => p.title), ['Moved', 'Blue', 'Tiny'], 'redirects are followed; a tiny picture is scaled up');
  got.forEach((p) => { assert.match(p.id, /^w[0-9a-f]{16}$/); assert.strictEqual(p.credit, 'Someone'); assert.strictEqual(p.license, 'CC BY'); });
  assert.deepStrictEqual(kept(), got.flatMap((p) => [p.id + '.jpg', p.id + '.json']).sort(), 'only the 3 shown are kept');
  const meta = JSON.parse(fs.readFileSync(path.join(dataDir, 'pictures', got[0].id + '.json'), 'utf8'));
  assert.strictEqual(meta.owner, db.userByEmail('prem@example.com').id);
  // served to anyone (no player id), as a 960 x 720 JPEG
  const res = await fetch(base + '/api/pictures/' + got[1].id);
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.headers.get('content-type'), 'image/jpeg');
  assert.strictEqual(res.headers.get('access-control-allow-origin'), '*', 'so the game canvas can use it');
  const buf = Buffer.from(await res.arrayBuffer());
  assert.deepStrictEqual(jpegSize(buf), [960, 720]);
  const [cr, cg, cb] = colourOf(path.join(dataDir, 'pictures', got[1].id + '.jpg'));
  assert.ok(cb > 200 && cr < 60 && cg < 60, 'it is the blue one');
  assert.strictEqual((await fetch(base + '/api/pictures/wffffffffffffffff')).status, 404);
  assert.strictEqual((await fetch(base + '/api/pictures/..%2Fmgs.db')).status, 404);
});

test('no safe pictures: an empty list', async () => {
  results = [cand('red.png'), cand('page.html')];
  const before = kept();
  const r = await call('POST', '/api/pictures/search', { token: prem, body: { q: 'red things' } });
  assert.deepStrictEqual([r.status, r.body.pictures], [200, []]);
  assert.deepStrictEqual(kept(), before);
});

test('searches are rate limited per player', async () => {
  results = [];
  let last;
  for (let i = 0; i < 4; i++) last = await call('POST', '/api/pictures/search', { token: prem, body: { q: 'more ' + i } });
  assert.strictEqual(last.status, 429);
});

test('unused pictures are cleaned up after a day; ones a saved record uses stay', async () => {
  const ids = [...new Set(kept().map((f) => f.split('.')[0]))];
  assert.strictEqual(ids.length, 3);
  const used = await call('PUT', '/api/drafts/d1', { token: prem, body: { id: 'd1', mode: 'pictured', pic: ids[0], pieces: 8, size: 'medium', level: [], player: {} } });
  assert.strictEqual(used.status, 204);
  assert.strictEqual(pictures.cleanup(db.pictureUsed), 0, 'nothing is a day old yet');
  assert.strictEqual(pictures.cleanup(db.pictureUsed, Date.now() + 25 * 3600e3), 2);
  assert.deepStrictEqual(kept(), [ids[0] + '.jpg', ids[0] + '.json']);
});

test('the player who searched a picture can delete it, unless another saved record uses it', async () => {
  const tok = await signUp('Deleter'), other = await signUp('Other'), me = db.userByEmail('deleter@example.com').id;
  db.setPremium(me, true);                                  // searching and publishing a web picture need a paid plan
  results = [cand('blue.png'), cand('green.png'), cand('yellow.png')];
  const [a, b, c] = (await pictures.find('things', me)).pictures.map(p => p.id);       // straight to find(): no search rate limit
  const del = (id, token, draft) => call('DELETE', '/api/pictures/' + id + (draft ? '?draft=' + draft : ''), { token });
  assert.strictEqual((await call('DELETE', '/api/pictures/' + a)).status, 403, 'guest');
  assert.deepStrictEqual([(await del(a, other)).status, (await del(a, other)).body.code], [403, 'not_owner']);
  // a: in the draft being edited (named in ?draft=) only: deleted
  assert.strictEqual((await call('PUT', '/api/drafts/d1', { token: tok, body: { id: 'd1', mode: 'pictured', pic: a, level: [], player: {} } })).status < 300, true);
  assert.deepStrictEqual([(await del(a, tok, 'd1')).status, fs.existsSync(pictures.file(a))], [200, false]);
  assert.deepStrictEqual([(await del(a, tok, 'd1')).status, (await del(a, tok, 'd1')).body.code], [404, 'not_found']);
  // b: also in another draft: refused, kept
  await call('PUT', '/api/drafts/d2', { token: tok, body: { id: 'd2', mode: 'match', img0: b, useImgs: true, level: [], player: {} } });
  await call('PUT', '/api/drafts/d3', { token: tok, body: { id: 'd3', mode: 'match', img1: b, useImgs: true, level: [], player: {} } });
  let r = await del(b, tok, 'd2');
  assert.deepStrictEqual([r.status, r.body.code, /another of your puzzles/.test(r.body.error)], [409, 'in_use', true]);
  assert.ok(fs.existsSync(pictures.file(b)), 'kept'); assert.ok(fs.existsSync(pictures.file(c)), 'kept');
  // c: in a published game: refused, even from that game's own draft
  await call('PUT', '/api/published/d4', { token: tok, body: { id: 'd4', mode: 'pictured', name: 'Pub Pic', pic: c, level: [], player: {} } });
  r = await del(c, tok, 'd4');
  assert.deepStrictEqual([r.status, r.body.code, /published game/.test(r.body.error)], [409, 'in_use', true]);
  // not a picture id at all
  assert.strictEqual((await del('../mgs', tok)).status, 404);
});

test('load more goes on where the last search stopped and never repeats a picture', async () => {
  const tok = await signUp('Loader'); db.setPremium(db.userByEmail('loader@example.com').id, true);
  const cols = ['0x101010', '0x202020', '0x303030', '0x404040', '0x505050', '0x606060', '0x707070'];
  cols.forEach((c, i) => make('m' + i + '.png', c));
  fs.copyFileSync(path.join(imgDir, 'm0.png'), path.join(imgDir, 'm0copy.png'));   // the same picture at another address
  const gap = Array.from({ length: 16 }, () => cand('red.png'));                    // one address over and over: tried once
  results = [cand('m0.png'), cand('m1.png'), cand('m2.png'), cand('m3.png'), cand('m0copy.png'), cand('m1.png'), ...gap, cand('m4.png'), cand('m5.png'), cand('m6.png')];
  const more = async (body) => (await call('POST', '/api/pictures/search', { token: tok, body: { q: 'greys', ...body } })).body;
  const titles = [], shown = []; let r = await more({}), rounds = 0;
  for (;;) {
    rounds++; titles.push(r.pictures.map((p) => p.title)); shown.push(...r.pictures.map((p) => p.id));
    if (r.next === null || rounds > 5) break;
    if (rounds === 1) await call('DELETE', '/api/pictures/' + shown[2], { token: tok });   // a deleted one doesn't come back either
    r = await more({ from: r.next, shown });
  }
  assert.deepStrictEqual(titles, [['m0.png', 'm1.png', 'm2.png'], ['m3.png', 'm4.png', 'm5.png'], ['m6.png']]);
  for (const bad of [{ from: -1 }, { from: 'x' }, { shown: 'w1' }, { shown: [1] }]) assert.strictEqual((await call('POST', '/api/pictures/search', { token: tok, body: { q: 'greys', ...bad } })).status, 400);
});

test('without a picture search the route says so', async () => {
  const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-pic2-')), db2 = createDb(d2);
  const app = createApp({ db: db2 }), s = await new Promise((r) => { const x = app.listen(0, '127.0.0.1', () => r(x)); });
  try {
    const reg = await fetch(`http://127.0.0.1:${s.address().port}/api/auth/register`, { method: 'POST', headers: { 'X-Player-Id': 'guest_pic_nosearch', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'x@example.com', username: 'Xyz', password: 'password123' }) });
    const { token } = await reg.json();
    db2.setPremium(db2.userByEmail('x@example.com').id, true);
    const r = await fetch(`http://127.0.0.1:${s.address().port}/api/pictures/search`, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ q: 'cats' }) });
    assert.strictEqual(r.status, 503);
  } finally { s.close(); db2.close(); fs.rmSync(d2, { recursive: true, force: true }); }
});

test('Openverse is asked for public domain pictures only, and anything else it returns is dropped', async () => {
  let asked;
  const res = (license, extra = {}) => ({ url: 'https://img.example/' + license + '.jpg', title: license, creator: 'Someone', license, width: 1024, height: 768, mature: false, ...extra });
  const fake = async (url) => { asked = new URL(url); return new Response(JSON.stringify({ page_count: 3, results: [res('by'), res('cc0'), res('by-nc-nd'), res('pdm'), res('by-sa'), res('cc0', { mature: true }), res('cc0', { width: 200 })] }), { headers: { 'content-type': 'application/json' } }); };
  const { list: got, more } = await openverse('red barn', fake, 2);
  assert.deepStrictEqual([asked.searchParams.get('page'), more, got.map((c) => c.at)], ['2', true, [21, 23]], 'places count every result');
  assert.strictEqual((await openverse('red barn', fake, 3)).more, false);
  assert.strictEqual(asked.searchParams.get('license'), 'cc0,pdm');
  assert.strictEqual(asked.searchParams.get('mature'), 'false');
  assert.deepStrictEqual(got.map((c) => [c.title, c.license]), [['cc0', 'CC0'], ['pdm', 'Public domain']]);
});

test('only public addresses are downloaded from', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) assert.strictEqual(publicIp(ip), false, ip);
  for (const ip of ['8.8.8.8', '151.101.1.69', '2606:4700::1111']) assert.strictEqual(publicIp(ip), true, ip);
});

test('the real model passes an ordinary picture', { timeout: 120e3 }, async () => {
  const m = createModerator({ audio: false, modelDir: path.join(dataDir, 'models') });
  const f = path.join(imgDir, 'scene.jpg');
  const r = spawnSync(ffmpeg, ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=960x720', '-frames:v', '1', f]);
  assert.strictEqual(r.status, 0);
  const v = await m.image(f);
  assert.strictEqual(v.ok, true, JSON.stringify(v));
  assert.deepStrictEqual(await m.image(path.join(imgDir, 'broken.png')), { ok: false, reason: 'unreadable' });
});
