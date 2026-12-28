// The built page is served compressed, revalidates, and follows a rebuild.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');

let server, dir, db;
const page = (n) => '<!DOCTYPE html><p>build ' + n + '</p>' + 'abc '.repeat(5000);
const get = (headers = {}, url = '/') => new Promise((ok, no) => http.get({ host: '127.0.0.1', port: server.address().port, path: url, headers }, (r) => {
  const parts = []; r.on('data', (b) => parts.push(b)); r.on('end', () => ok({ status: r.statusCode, headers: r.headers, body: Buffer.concat(parts) }));
}).on('error', no));

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-page-'));
  fs.mkdirSync(path.join(dir, 'dist')); fs.writeFileSync(path.join(dir, 'dist', 'index.html'), page(1)); fs.writeFileSync(path.join(dir, 'dist', 'x.txt'), 'plain');
  db = createDb(path.join(dir, 'data'));
  await new Promise((r) => { server = createApp({ db, staticDir: path.join(dir, 'dist') }).listen(0, '127.0.0.1', r); });
});
after(() => { server.close(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('compressed for browsers that take it, plain otherwise', async () => {
  const g = await get({ 'Accept-Encoding': 'gzip' }), b = await get({ 'Accept-Encoding': 'gzip, deflate, br' }), p = await get();
  assert.strictEqual(g.headers['content-encoding'], 'gzip'); assert.strictEqual(zlib.gunzipSync(g.body).toString(), page(1));
  assert.strictEqual(b.headers['content-encoding'], 'br'); assert.strictEqual(zlib.brotliDecompressSync(b.body).toString(), page(1));
  assert.strictEqual(p.headers['content-encoding'], undefined); assert.strictEqual(p.body.toString(), page(1));
  assert.ok(g.body.length < p.body.length / 2); assert.match(g.headers.vary, /Accept-Encoding/); assert.match(g.headers['permissions-policy'], /camera/);
  assert.strictEqual((await get({ 'Accept-Encoding': 'gzip' }, '/x.txt')).body.toString(), 'plain');
});

test('unchanged: 304; a new build is served at once', async () => {
  const a = await get({ 'Accept-Encoding': 'gzip' });
  assert.strictEqual((await get({ 'Accept-Encoding': 'gzip', 'If-None-Match': a.headers.etag })).status, 304);
  fs.writeFileSync(path.join(dir, 'dist', 'index.html'), page('two'));
  const n = await get({ 'Accept-Encoding': 'gzip', 'If-None-Match': a.headers.etag });
  assert.strictEqual(n.status, 200); assert.strictEqual(zlib.gunzipSync(n.body).toString(), page('two'));
});

test('named files are kept by browsers for good; missing ones are not', async () => {
  const a = path.join(dir, 'dist', 'assets'); fs.mkdirSync(a);
  fs.writeFileSync(path.join(a, 'main.abc.js'), 'let a = 1;'.repeat(500)); fs.writeFileSync(path.join(a, 'kid-abc.webp'), 'picture');
  const js = await get({ 'Accept-Encoding': 'gzip, br' }, '/assets/main.abc.js'), pic = await get({ 'Accept-Encoding': 'gzip, br' }, '/assets/kid-abc.webp');
  assert.strictEqual(js.headers['content-encoding'], 'br'); assert.match(js.headers['content-type'], /javascript/); assert.strictEqual(zlib.brotliDecompressSync(js.body).toString(), 'let a = 1;'.repeat(500));
  assert.match(js.headers['cache-control'], /immutable/); assert.match(pic.headers['cache-control'], /immutable/); assert.strictEqual(pic.body.toString(), 'picture');
  assert.match((await get({}, '/assets/main.abc.js')).headers['cache-control'], /immutable/);
  for (const url of ['/assets/main.gone.js', '/assets/gone.webp', '/assets/..%2f..%2fdata%2fmgs.json']) {
    const r = await get({ 'Accept-Encoding': 'br' }, url); assert.strictEqual(r.status, 404, url); assert.doesNotMatch(r.headers['cache-control'] || '', /immutable/);
  }
  assert.match((await get({ 'Accept-Encoding': 'br' })).headers['cache-control'], /max-age=0/);
});
