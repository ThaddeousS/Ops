// Serves the built page compressed: index.html and the scripts and sounds in assets/ (the server build, webpack.config.js),
// or the single file of about 10 MB. Each file is compressed when it's first asked for (the page and its script at once),
// off the main thread, and kept in memory; anything else falls through to express.static.
// What's in assets/ is named after its contents, so browsers may keep it for good; index.html is always checked again.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { promisify } = require('util');
const gzip = promisify(zlib.gzip), brotli = promisify(zlib.brotliCompress);

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const FOREVER = 'public, max-age=31536000, immutable', MAX_KEPT = 30;
const NAMED = /^\/assets\/[\w.-]+$/;

function compressedPage(dir) {
  const kept = new Map();                               // 'file|encoding' -> { tag: the version it's of, body: a promise }
  const get = (file, enc, tag) => {
    const key = file + '|' + enc, had = kept.get(key);
    if (had && had.tag === tag) return had.body;
    const body = fs.promises.readFile(file).then((b) => (enc === 'br'
      ? brotli(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: b.length } }) : gzip(b)));
    kept.delete(key); kept.set(key, { tag, body });
    if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value);   // the oldest (files of earlier builds)
    body.catch(() => { if (kept.get(key) && kept.get(key).body === body) kept.delete(key); });
    return body;
  };
  const stamp = async (file) => { const s = await fs.promises.stat(file); return s.size.toString(36) + '-' + Math.floor(s.mtimeMs).toString(36); };
  const warm = async (file) => get(file, 'br', await stamp(file));
  // the first visitor doesn't wait for these
  (async () => {
    const page = path.join(dir, 'index.html'); await warm(page);
    for (const m of (await fs.promises.readFile(page, 'utf8')).matchAll(/<script src="(assets\/[\w.-]+\.js)"/g)) await warm(path.join(dir, m[1]));
  })().catch(() => {});
  return async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const name = req.path === '/' ? '/index.html' : req.path, type = TYPES[path.extname(name)], asset = NAMED.test(name);
    if (!type || (name !== '/index.html' && !asset)) return next();
    res.vary('Accept-Encoding');
    const enc = req.headers['accept-encoding'] ? req.acceptsEncodings('br') || req.acceptsEncodings('gzip') : null;   // not said: plain
    if (enc !== 'br' && enc !== 'gzip') return next();
    try {
      const file = path.join(dir, name), t = await stamp(file), body = await get(file, enc, t);
      res.set({ 'Cache-Control': asset ? FOREVER : 'public, max-age=0', ETag: `"${t}-${enc}"`, 'Content-Type': type });
      if (req.fresh) return res.status(304).end();
      res.set({ 'Content-Encoding': enc, 'Content-Length': String(body.length) });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch (e) { next(); }                             // being rebuilt just now, or gone: let static answer
  };
}
// express.static's setHeaders: the same for the files it sends itself (pictures, music)
const cacheAssets = (dir) => (res, file) => { if (path.dirname(file) === path.join(dir, 'assets')) res.setHeader('Cache-Control', FOREVER); };
module.exports = { cacheAssets, compressedPage };
