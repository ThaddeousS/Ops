// HTTP API for Minigame Shorts. All /api routes except /api/health need an
// X-Player-Id header: an anonymous id the browser makes once (no accounts yet).
const path = require('path');
const fs = require('fs');
const express = require('express');
const { LISTS } = require('./db');

const PLAYER_RE = /^[A-Za-z0-9_-]{8,64}$/;
const REC_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_KEY = 200;

function createApp({ db, staticDir, corsOrigin = '*', bodyLimit = '2mb' }) {
  const app = express();
  app.disable('x-powered-by');

  // CORS: the page may be opened from file:// (origin "null") or another host while developing.
  app.use('/api', (req, res, next) => {
    res.set('Access-Control-Allow-Origin', corsOrigin);
    res.set('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE,OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, X-Player-Id');
    res.set('Access-Control-Max-Age', '600');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use('/api', express.json({ limit: bodyLimit }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  // every other /api route: identify the player
  app.use('/api', (req, res, next) => {
    const id = req.get('X-Player-Id');
    if (!id || !PLAYER_RE.test(id)) return res.status(400).json({ error: 'missing or invalid X-Player-Id header' });
    req.playerId = id;
    next();
  });

  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
  const listOf = (req, res) => {
    const list = req.params.list;
    if (!LISTS.includes(list)) { res.status(404).json({ error: 'unknown list' }); return null; }
    return list;
  };

  // everything for one player, used by the client at startup
  app.get('/api/me', wrap(async (req, res) => {
    const p = await db.get(req.playerId);
    res.json({ playerId: req.playerId, kv: p.kv, drafts: p.drafts, published: p.published, empty: p.empty });
  }));

  // small values: scores ("best"), run counts, last played, likes, comments...
  app.put('/api/kv/:key', wrap(async (req, res) => {
    const key = req.params.key;
    if (key.length > MAX_KEY) return res.status(400).json({ error: 'key too long' });
    if (!req.body || !('value' in req.body)) return res.status(400).json({ error: 'body must be {"value": ...}' });
    await db.setKv(req.playerId, key, req.body.value);
    res.sendStatus(204);
  }));
  app.delete('/api/kv/:key', wrap(async (req, res) => { await db.setKv(req.playerId, req.params.key, null); res.sendStatus(204); }));

  // level records: /api/drafts and /api/published
  app.get('/api/:list', wrap(async (req, res, next) => {
    const list = listOf(req, res); if (!list) return;
    res.json((await db.get(req.playerId))[list]);
  }));
  app.put('/api/:list/:id', wrap(async (req, res) => {
    const list = listOf(req, res); if (!list) return;
    const rec = req.body, id = req.params.id;
    if (!REC_RE.test(id)) return res.status(400).json({ error: 'invalid id' });
    if (!rec || typeof rec !== 'object' || rec.id !== id || !Array.isArray(rec.level)) return res.status(400).json({ error: 'body must be a level record with a matching id' });
    await db.putRecord(req.playerId, list, rec);
    res.sendStatus(204);
  }));
  app.delete('/api/:list/:id', wrap(async (req, res) => {
    const list = listOf(req, res); if (!list) return;
    const found = await db.deleteRecord(req.playerId, list, req.params.id);
    res.sendStatus(found ? 204 : 404);
  }));

  // one-time move of a browser's old localStorage data into an empty player
  app.post('/api/import', wrap(async (req, res) => {
    const b = req.body || {};
    const data = { kv: b.kv && typeof b.kv === 'object' && !Array.isArray(b.kv) ? b.kv : {} };
    for (const l of LISTS) data[l] = Array.isArray(b[l]) ? b[l].filter((r) => r && typeof r === 'object' && REC_RE.test(r.id || '')) : [];
    const done = await db.importAll(req.playerId, data);
    res.status(done ? 200 : 409).json({ imported: done });
  }));

  app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));

  // the built page (dist/index.html), so one server serves app and API from the same origin
  if (staticDir && fs.existsSync(staticDir)) app.use(express.static(staticDir));

  // errors (bad JSON, too large, disk problems)
  app.use((err, req, res, next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'server error' : err.message });
  });

  return app;
}

module.exports = { createApp };
