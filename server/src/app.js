// HTTP API for Minigame Shorts.
//
// Who is calling (every /api route except /api/health and /api/auth/login):
//   - an account: "Authorization: Bearer <token>" from sign-up or login
//   - a guest:    "X-Player-Id: <id>", an anonymous id the browser makes once
// Signing up turns the calling guest into an account, keeping all of its data.
// Search, friends and friends-only leaderboards need an account.
const fs = require('fs');
const express = require('express');
const { LISTS } = require('./db');
const { hashPassword, verifyPassword, dummyVerify, createLimiter } = require('./auth');
const { checkScore } = require('./scores');
const { hasBadWords } = require('./badwords');
const { createQueue } = require('./moderation');
const { STRIKES_TO_BAN } = require('./db');
const { ID_RE: AVATAR_RE } = require('./avatars');
const { PLANS, OFFERS, CURRENCY, planOf } = require('./plans');
const { premiumIn, newPremium } = require('./premium');
const { BillingError } = require('./billing');
const { cacheAssets, compressedPage } = require('./page');

const PLAYER_RE = /^[A-Za-z0-9_-]{8,64}$/;
const REC_RE = /^[A-Za-z0-9_-]{1,64}$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const MAX_KEY = 200;

// moderator: { check(videoFile) } from moderation.js (or a stand-in in tests). Without one, recordings are approved at once.
// pictures: pictures.js createPictures() for the Premium picture search; without one the search answers 503.
// billing: billing.js createBilling() for buying plans; without one the plans are listed but can't be bought.
function createApp({ db, billing = null, billingLimit = { max: 30, windowMs: 10 * 60e3 }, staticDir, corsOrigin = '*', bodyLimit = '2mb', videoLimit = '20mb', authLimit = { max: 20, windowMs: 15 * 60e3 }, moderator = null,
  pictures = null, searchLimit = { max: 20, windowMs: 10 * 60e3 }, avatars = null, avatarLimit = { max: 20, windowMs: 10 * 60e3 } }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');
  const limited = createLimiter(authLimit), searchLimited = createLimiter(searchLimit), avatarLimited = createLimiter(avatarLimit), billingLimited = createLimiter(billingLimit);

  // the page records runs with the camera and microphone (src/js/recorder.js): say so explicitly, so no proxy or
  // host default can switch either off. "self" = this site, including the page served from here.
  app.use((req, res, next) => { res.set('Permissions-Policy', 'camera=(self), microphone=(self), autoplay=(self), fullscreen=(self)'); next(); });

  // CORS: the page may be opened from file:// (origin "null") or another host while developing.
  app.use('/api', (req, res, next) => {
    res.set('Access-Control-Allow-Origin', corsOrigin);
    res.set('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE,OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, X-Player-Id, Authorization');
    res.set('Access-Control-Max-Age', '600');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  // payment events from the provider. The signature covers the exact bytes, so this comes before the JSON parser.
  // Any failure but a bad signature answers 500, and the provider sends the event again later.
  app.post('/api/billing/webhook', express.raw({ type: () => true, limit: '1mb' }), async (req, res) => {
    if (!billing) return res.status(503).json({ error: 'billing is off' });
    try { await billing.event(req.body, req.get('Stripe-Signature')); res.json({ received: true }); }
    catch (e) {
      if (e.badSignature) return res.status(400).json({ error: 'bad signature' });
      console.error('Payment event failed:', e.message); res.status(500).json({ error: 'try again' });
    }
  });
  app.use('/api', express.json({ limit: bodyLimit }));

  const fail = (res, status, error, extra = {}) => res.status(status).json({ error, ...extra });
  const account = (p) => (p.kind === 'user' ? { username: p.username, email: p.email, color: p.color, premium: p.premium === 1, plan: planOf(p.plan).id, avatar: p.premium === 1 ? p.avatar || null : null, strikes: p.strikes || 0, canRecord: p.rec_banned !== 1 } : null);
  // recorded runs are checked one at a time in the background; app.locals.moderation lets tests wait for it
  const queue = moderator ? createQueue({ db, moderator }) : null;
  if (queue) queue.start();
  app.locals.moderation = queue;
  const rateLimit = (req, res) => { if (limited(req.ip)) return true; fail(res, 429, 'Too many attempts. Try again in a few minutes.'); return false; };

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  // a searched picture (pictures.js), for anyone: Pictured puzzles that use one are played by other players, and an
  // <img> can't send who's asking. Only pictures that passed the safety check are kept; ids are random.
  app.get('/api/pictures/:id', (req, res) => {
    const f = pictures && pictures.file(req.params.id);
    if (!f || !fs.existsSync(f)) return fail(res, 404, 'No such picture');
    res.set('Cache-Control', 'public, max-age=604800, immutable');
    res.type('image/jpeg').sendFile(f);
  });

  // a profile picture (avatars.js), for anyone, like searched pictures: only published ones, which passed the check
  app.get('/api/avatars/:id', (req, res) => {
    const f = avatars && avatars.file(req.params.id);
    if (!f || !fs.existsSync(f)) return fail(res, 404, 'No such picture');
    res.set('Cache-Control', 'public, max-age=604800, immutable');
    res.type('image/jpeg').sendFile(f);
  });

  // log in from any device (no guest id needed)
  app.post('/api/auth/login', async (req, res) => {
    if (!rateLimit(req, res)) return;
    const email = String((req.body || {}).email || '').trim(), password = String((req.body || {}).password || '');
    const user = email ? db.userByEmail(email) : null;
    const ok = user ? await verifyPassword(password, user.pass_hash) : await dummyVerify(password);
    if (!ok) return fail(res, 401, 'Wrong email or password');
    db.touch(user.id);
    res.json({ token: db.createSession(user.id), account: account(user) });
  });

  // identify the caller
  app.use('/api', (req, res, next) => {
    const auth = req.get('Authorization');
    if (auth) {
      const m = /^Bearer (\S+)$/.exec(auth), p = m && db.sessionPlayer(m[1]);
      if (!p) return fail(res, 401, 'Your session has ended. Please log in again.', { code: 'bad_token' });
      req.player = p; req.token = m[1];
    } else {
      const id = req.get('X-Player-Id');
      if (!id || !PLAYER_RE.test(id)) return fail(res, 400, 'missing or invalid X-Player-Id header');
      const p = db.ensureGuest(id);
      if (p.kind !== 'guest') return fail(res, 401, 'This id belongs to an account; log in instead', { code: 'not_guest' });
      req.player = p;
    }
    if (Date.now() - req.player.last_seen > 60e3) db.touch(req.player.id);   // for "online" in friend lists
    next();
  });
  const needUser = (req, res, next) => (req.player.kind === 'user' ? next() : fail(res, 403, 'Log in to use this', { code: 'login_required' }));
  const userParam = (req, res) => {
    const u = db.userByUsername(req.params.username || '');
    if (!u) { fail(res, 404, 'No player with that name'); return null; }
    return u;
  };

  /* ---- account */
  app.post('/api/auth/register', async (req, res) => {
    if (!rateLimit(req, res)) return;
    if (req.player.kind !== 'guest') return fail(res, 400, 'You are already logged in');
    const b = req.body || {};
    const email = String(b.email || '').trim().toLowerCase(), username = String(b.username || '').trim(), password = String(b.password || '');
    if (!EMAIL_RE.test(email) || email.length > 254) return fail(res, 400, 'Enter a valid email address', { field: 'email' });
    if (!USERNAME_RE.test(username)) return fail(res, 400, 'Username: 3 to 20 letters, numbers or _', { field: 'username' });
    if (password.length < 8 || password.length > 200) return fail(res, 400, 'Password: at least 8 characters', { field: 'password' });
    const user = db.register(req.player.id, { email, username, passHash: await hashPassword(password) });
    res.status(201).json({ token: db.createSession(user.id), account: account(user) });
  });
  app.post('/api/auth/logout', (req, res) => { if (req.token) db.deleteSession(req.token); res.sendStatus(204); });

  // everything for the caller, used by the client at startup
  app.get('/api/me', (req, res) => {
    const d = db.getAll(req.player.id);
    res.json({ playerId: req.player.id, account: account(req.player), limits: planOf(req.player.plan), kv: d.kv, drafts: d.drafts, published: d.published, empty: d.empty });
  });

  /* ---- plans (plans.js) and buying them (billing.js) */
  app.get('/api/plans', (req, res) => res.json({ plans: PLANS, offers: OFFERS, currency: CURRENCY, open: !!billing, test: !!billing && !!billing.test }));
  const needBilling = (req, res, next) => (!billing ? fail(res, 503, 'Plans can\'t be bought yet', { code: 'billing_off' })
    : req.method !== 'GET' || req.query.refresh ? (billingLimited(req.player.id) ? next() : fail(res, 429, 'Too many tries. Wait a few minutes.')) : next());
  const billed = (fn) => async (req, res) => {
    try { res.json(await fn(req)); }
    catch (e) {
      if (!(e instanceof BillingError)) { console.error('Billing failed:', e.message); return fail(res, 502, 'The payment service didn\'t answer. Try again in a minute.', { code: 'provider' }); }
      fail(res, e.status, e.message, { code: e.code });
    }
  };
  // what the caller holds; ?refresh=1 asks the provider first (after coming back from paying)
  app.get('/api/billing', needUser, needBilling, billed(async (req) => { if (req.query.refresh) await billing.sync(req.player.id); return billing.summary(req.player.id); }));
  app.post('/api/billing/checkout', needUser, needBilling, billed(async (req) => ({ url: await billing.checkout(req.player, String((req.body || {}).offer || '')) })));
  app.post('/api/billing/portal', needUser, needBilling, billed(async (req) => ({ url: await billing.portal(req.player) })));

  /* ---- small values: run counts, last played, likes, comments, best scores */
  app.put('/api/kv/:key', (req, res) => {
    const key = req.params.key;
    if (key.length > MAX_KEY) return fail(res, 400, 'key too long');
    if (!req.body || !('value' in req.body)) return fail(res, 400, 'body must be {"value": ...}');
    db.setKv(req.player.id, key, req.body.value);
    res.sendStatus(204);
  });
  app.delete('/api/kv/:key', (req, res) => { db.setKv(req.player.id, req.params.key, null); res.sendStatus(204); });

  /* ---- leaderboards */
  app.post('/api/scores', (req, res) => {
    const list = (req.body || {}).scores;
    if (!Array.isArray(list) || list.length > 100) return fail(res, 400, 'body must be {"scores": [{board, value, lower}]} (at most 100)');
    for (const s of list) {
      if (!s || typeof s.board !== 'string' || !s.board || s.board.length > MAX_KEY || typeof s.value !== 'number' || !Number.isFinite(s.value)) return fail(res, 400, 'each score needs a board name and a number');
    }
    // implausible scores are left out one by one (and listed), so one bad value doesn't lose the rest
    const clean = [], rejected = [];
    const ownLevel = (name) => db.levelByName(req.player.id, name);
    for (const s of list) {
      const r = checkScore(s, ownLevel);
      if (r.ok) clean.push(r.score); else rejected.push({ board: s.board, value: s.value, reason: r.reason });
    }
    if (rejected.length) console.warn(`Rejected scores from ${req.player.username || req.player.id.slice(0, 14)}:`, rejected.map((r) => `${r.board} = ${r.value} (${r.reason})`).join('; '));
    res.json({ improved: clean.length ? db.submitScores(req.player.id, clean) : 0, rejected });
  });
  app.get('/api/leaderboard/:board', (req, res) => {
    const friendsOnly = req.query.scope === 'friends';
    if (friendsOnly && req.player.kind !== 'user') return fail(res, 403, 'Log in to see friends', { code: 'login_required' });
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    res.json(db.leaderboard(req.params.board, req.player.id, { limit, friendsOnly }));
  });

  // many boards at once (the profile page asks for every game's)
  app.post('/api/leaderboards', (req, res) => {
    const { boards, limit } = req.body || {};
    if (!Array.isArray(boards) || boards.length > 200 || boards.some((b) => typeof b !== 'string' || !b || b.length > MAX_KEY)) return fail(res, 400, 'body must be {"boards": [names]} (at most 200)');
    const n = Math.min(50, Math.max(1, Number(limit) || 10));
    res.json(boards.map((b) => db.leaderboard(b, req.player.id, { limit: n })));
  });

  /* ---- players and friends (accounts only) */
  app.get('/api/players', needUser, (req, res) => {
    const text = String(req.query.q || '').trim();
    if (text.length < 2) return fail(res, 400, 'Type at least 2 characters');
    res.json(db.search(req.player.id, text.slice(0, 20)));
  });
  app.get('/api/friends', needUser, (req, res) => res.json(db.friends(req.player.id)));
  // a friend's profile (or your own): stats, scores and published levels, which they can be played from
  app.get('/api/players/:username', needUser, (req, res) => {
    const u = userParam(req, res); if (!u) return;
    const rel = u.id === req.player.id ? 'self' : db.relation(req.player.id, u.id);
    if (rel !== 'self' && rel !== 'friends') return fail(res, 403, 'Only friends can see this profile', { code: 'not_friends' });
    res.json({ ...db.profile(u.id, req.player.id), relation: rel });
  });
  app.post('/api/friends/:username', needUser, (req, res) => {
    const u = userParam(req, res); if (!u) return;
    res.json({ relation: db.requestFriend(req.player.id, u.id) });
  });
  app.post('/api/friends/:username/accept', needUser, (req, res) => {
    const u = userParam(req, res); if (!u) return;
    if (!db.acceptFriend(req.player.id, u.id)) return fail(res, 404, 'No request from that player');
    res.json({ relation: 'friends' });
  });
  // decline a request, cancel your own, or unfriend
  app.delete('/api/friends/:username', needUser, (req, res) => {
    const u = userParam(req, res); if (!u) return;
    res.sendStatus(db.removeFriend(req.player.id, u.id) ? 204 : 404);
  });

  /* ---- challenges (accounts only): beat a friend's score on one game */
  app.get('/api/challenges', needUser, (req, res) => res.json(db.challenges(req.player.id)));
  // {to: username, game, board, lower, score, reply?}: board is the game's name (a time) or "<name>|score"
  app.post('/api/challenges', needUser, (req, res) => {
    const b = req.body || {};
    const game = typeof b.game === 'string' ? b.game.trim() : '', board = typeof b.board === 'string' ? b.board : '';
    if (!game || game.length > 40 || /[<>&"`]/.test(game)) return fail(res, 400, 'game must be a game\'s name');
    if (board !== game && board !== game + '|score') return fail(res, 400, 'board must be the game\'s name or "<name>|score"');
    if (typeof b.score !== 'number' || !Number.isFinite(b.score) || b.score < 0 || b.score > 1e7) return fail(res, 400, 'score must be a number');
    if (b.reply != null && (typeof b.reply !== 'string' || !REC_RE.test(b.reply))) return fail(res, 400, 'bad reply id');
    const u = db.userByUsername(String(b.to || ''));
    if (!u || u.kind !== 'user') return fail(res, 404, 'No player with that name');
    if (u.id === req.player.id) return fail(res, 400, 'You can\'t challenge yourself');
    res.status(201).json({ id: db.challenge(req.player.id, u.id, { game, board, lower: !!b.lower, score: b.score, reply: b.reply || null }) });
  });
  // the challenged player finished a try: {score}
  app.post('/api/challenges/:id/try', needUser, (req, res) => {
    const v = (req.body || {}).score;
    if (typeof v !== 'number' || !Number.isFinite(v)) return fail(res, 400, 'score must be a number');
    const r = db.challengeTry(req.player.id, req.params.id, v);
    if (!r) return fail(res, 404, 'No such challenge');
    res.json(r);
  });
  app.delete('/api/challenges/:id', needUser, (req, res) => res.sendStatus(db.removeChallenge(req.player.id, req.params.id) ? 204 : 404));

  /* ---- recorded runs (accounts only): a video as long as the player's plan allows, kept on the player's profile for friends to watch */
  const VIDEO_TYPES = ['video/webm', 'video/mp4'];
  const VISIBILITY = ['private', 'friends', 'public'];   // who may watch: only you, your friends, anyone
  // the size cap grows with the plan's length (the app records about 0.2 MB a second)
  const rawVideos = new Map(PLANS.map((p) => [p.id, express.raw({ type: VIDEO_TYPES, limit: p.seconds > 40 ? p.seconds * 5e5 : videoLimit })]));
  const rawVideo = (req, res, next) => rawVideos.get(planOf(req.player.plan).id)(req, res, next);
  const cleanText = (v, max) => String(v == null ? '' : v).replace(/[<>&"'`\u0000-\u001f]/g, '').trim().slice(0, max);
  // what the file really is, from its first bytes: WebM (EBML header) or MP4 ("ftyp" box)
  const sniff = (b) => (b.length > 12 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 ? 'video/webm'
    : b.length > 12 && b.toString('latin1', 4, 8) === 'ftyp' ? 'video/mp4' : null);
  const recState = (p) => ({ recordings: db.recordings(p.id), limit: db.recLimit(p.id), strikes: p.strikes || 0, maxStrikes: STRIKES_TO_BAN, canRecord: p.rec_banned !== 1 });
  app.get('/api/recordings', needUser, (req, res) => res.json(recState(db.player(req.player.id))));
  // body: the video itself (Content-Type video/webm or video/mp4). Query: game, score (display text), duration (seconds),
  // replace (id of one of your recordings to replace, needed once you're at your limit)
  app.post('/api/recordings', needUser, rawVideo, (req, res) => {
    if (req.player.rec_banned === 1) return fail(res, 403, `Recording is turned off for your account: ${STRIKES_TO_BAN} of your recordings were removed by moderation.`, { code: 'recording_banned' });
    const buf = req.body, type = String(req.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
    if (!Buffer.isBuffer(buf) || !buf.length) return fail(res, 400, 'Send the video as the request body (video/webm or video/mp4)');
    const mime = sniff(buf);
    if (!mime || mime !== type) return fail(res, 400, 'That isn\'t a WebM or MP4 video');
    const game = cleanText(req.query.game, 60), score = cleanText(req.query.score, 40), duration = Number(req.query.duration);
    if (!game) return fail(res, 400, 'game is required');
    if (!Number.isFinite(duration) || duration <= 0 || duration > planOf(req.player.plan).seconds + 1) return fail(res, 400, `On your plan a recording can be at most ${planOf(req.player.plan).seconds} seconds`);
    const replace = req.query.replace ? String(req.query.replace) : null;
    const visibility = req.query.visibility == null ? 'friends' : String(req.query.visibility);
    if (!VISIBILITY.includes(visibility)) return fail(res, 400, 'visibility must be private, friends or public');
    try {
      const rec = db.addRecording(req.player.id, { game, score, duration: Math.min(duration, planOf(req.player.plan).seconds), mime, visibility }, buf, replace);
      if (queue) queue.add(rec.id); else db.moderate(rec.id, { status: 'approved' });   // no moderator: nothing to wait for
      res.status(201).json({ ...recState(db.player(req.player.id)), recording: recState(db.player(req.player.id)).recordings.find((r) => r.id === rec.id) });
    } catch (e) {
      if (e.code === 'limit' || e.code === 'no_such_recording') return fail(res, e.status, e.message, { code: e.code, limit: e.limit, recordings: e.recordings });
      throw e;
    }
  });
  // the "Watch runs" feed: public recordings and friends' ones, newest first. ?before=<created> for the next page
  app.get('/api/recordings/feed', (req, res) => {
    const before = Number(req.query.before) || Date.now() + 1, limit = Math.min(20, Math.max(1, Number(req.query.limit) || 10));
    res.json({ recordings: db.recordingFeed(req.player.id, { before, limit, isUser: req.player.kind === 'user' }) });
  });
  // the video: for its owner, their friends unless it's private, and anyone (guests too) if it's public
  app.get('/api/recordings/:id/video', (req, res) => {
    const r = db.recording(req.params.id);
    if (!db.canWatch(r, req.player.id)) return fail(res, 404, 'No such recording');
    res.set('Cache-Control', 'private, max-age=86400');
    res.type(r.mime).sendFile(db.videoPath(r), (err) => { if (err && !res.headersSent) fail(res, 404, 'The video file is missing'); });
  });
  // report a run you can watch (not your own): {reason}. Enough reports hide it until someone reviews it
  const REPORT_REASONS = ['nudity', 'violence', 'hate', 'other'];
  app.post('/api/recordings/:id/report', needUser, (req, res) => {
    const reason = String((req.body || {}).reason || '');
    if (!REPORT_REASONS.includes(reason)) return fail(res, 400, 'reason must be one of ' + REPORT_REASONS.join(', '));
    const r = db.report(req.params.id, req.player.id, reason);
    if (!r) return fail(res, 404, 'No such recording');
    res.json(r);
  });
  app.put('/api/recordings/:id', needUser, (req, res) => {          // change who may watch it: {visibility}
    const v = (req.body || {}).visibility;
    if (!VISIBILITY.includes(v)) return fail(res, 400, 'visibility must be private, friends or public');
    res.sendStatus(db.setRecordingVisibility(req.player.id, req.params.id, v) ? 204 : 404);
  });
  app.delete('/api/recordings/:id', needUser, (req, res) => res.sendStatus(db.deleteRecording(req.player.id, req.params.id) ? 204 : 404));

  // Delete a searched picture: only the player who searched it, and only while no saved record uses it, except the
  // draft named in ?draft= (the creator takes the picture out of it after this answers). Premium isn't needed: a
  // player who no longer has it can still clean up. 404 if it's already gone (the hourly sweep, an earlier delete).
  app.delete('/api/pictures/:id', needUser, (req, res) => {
    if (!pictures) return fail(res, 503, 'Picture search isn\u2019t available on this server', { code: 'no_search' });
    const id = req.params.id, owner = pictures.owner(id);
    if (!owner) return fail(res, 404, 'That picture is already gone', { code: 'not_found' });
    if (owner !== req.player.id) return fail(res, 403, 'You can only delete pictures you searched for', { code: 'not_owner' });
    const draft = typeof req.query.draft === 'string' ? req.query.draft : '';
    const uses = db.pictureUses(id).filter(u => !(u.player_id === req.player.id && u.list === 'drafts' && u.id === draft));
    if (uses.length) {
      const pub = uses.some(u => u.list === 'published');
      return fail(res, 409, pub ? 'This picture is in a published game. Change the picture there and publish again, or delete that game, first.'
        : 'This picture is used in another of your puzzles. Change it there first.', { code: 'in_use' });
    }
    pictures.remove(id);
    res.json({ ok: true });
  });

  // Premium: search the web for pictures for a Pictured puzzle. {q} -> {pictures: [{id, title, credit, license, source}]},
  // at most 3, each safe-searched and passed by the nudity check (pictures.js). The picture itself: GET /api/pictures/:id
  app.post('/api/pictures/search', needUser, async (req, res) => {
    if (req.player.premium !== 1) return fail(res, 403, 'Picture search is a Premium feature', { code: 'premium_required' });
    if (!pictures) return fail(res, 503, 'Picture search isn\u2019t available on this server', { code: 'no_search' });
    const { q, from = 0, shown = [] } = req.body || {};        // from, shown: Load more, the last answer's next and the ids on screen
    if (typeof q !== 'string' || !q.trim() || q.length > 80) return fail(res, 400, 'q must be 1 to 80 characters');
    if (!Number.isInteger(from) || from < 0 || from > 1000) return fail(res, 400, 'from must be the next of the last search');
    if (!Array.isArray(shown) || shown.length > 300 || shown.some((id) => typeof id !== 'string')) return fail(res, 400, 'shown must be a list of picture ids');
    if (!searchLimited(req.player.id)) return fail(res, 429, 'That\u2019s a lot of searches. Try again in a few minutes.');
    try { res.json(await pictures.find(q, req.player.id, { from, shown })); }
    catch (e) {
      if (e.status && e.status < 500) return fail(res, e.status, e.message, e.code ? { code: e.code } : {});
      console.error('Picture search failed:', e.message); fail(res, 502, 'Picture search failed. Try again in a minute.');
    }
  });

  // is this name fine for a published level? {name} -> {ok}; false when it has cursing or slurs (badwords.js)
  /* ---- profile picture (Premium, avatars.js): check a photo, then publish it, or remove the current one */
  const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const rawImage = express.raw({ type: IMAGE_TYPES, limit: '6mb' });
  const sniffImage = (b) => (b.length > 12 && b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b.length > 12 && b.toString('latin1', 1, 4) === 'PNG' ? 'image/png'
    : b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : null);
  const needPremium = (req, res, next) => (req.player.premium === 1 ? next() : fail(res, 403, 'Profile pictures are a Premium feature.', { code: 'premium_required' }));
  const needAvatars = (req, res, next) => (avatars ? next() : fail(res, 503, 'Profile pictures are turned off on this server (they need the picture check).', { code: 'avatars_off' }));
  // body: the photo (image/jpeg, png or webp). -> { ok: true, id } once it passed the check, or { ok: false, reason }
  app.post('/api/avatar/check', needUser, needPremium, needAvatars, rawImage, async (req, res) => {
    if (!avatarLimited(req.player.id)) return fail(res, 429, 'Too many pictures. Try again in a few minutes.');
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || !buf.length || !sniffImage(buf)) return fail(res, 400, 'Send the photo as the request body (JPEG, PNG or WebP)');
    res.json(await avatars.check(req.player.id, buf));
  });
  // { id }: a photo of yours that passed the check becomes your profile picture -> { avatar }
  app.post('/api/avatar', needUser, needPremium, needAvatars, (req, res) => {
    const id = String((req.body || {}).id || '');
    if (!AVATAR_RE.test(id) || !avatars.publish(req.player.id, id)) return fail(res, 400, 'That picture hasn\'t been checked. Take it again.', { code: 'not_checked' });
    const old = db.setAvatar(req.player.id, id);
    if (old && old !== id) avatars.remove(old);
    res.json({ avatar: id });
  });
  app.delete('/api/avatar', needUser, (req, res) => {
    const old = db.setAvatar(req.player.id, null);
    if (old && avatars) avatars.remove(old);
    res.sendStatus(204);
  });

  app.post('/api/check-name', (req, res) => {
    const name = req.body && req.body.name;
    if (typeof name !== 'string' || name.length > 100) return fail(res, 400, 'name must be a string');
    if (hasBadWords(name)) return res.json({ ok: false, reason: 'bad_name' });
    if (db.nameTaken(name, req.player && req.player.id)) return res.json({ ok: false, reason: 'taken' });   // another player's published game has it
    res.json({ ok: true });
  });

  /* ---- the shared feed: every account's published games, newest first, with the maker's username */
  app.get('/api/feed', (req, res) => res.json(db.sharedFeed(req.player && req.player.id)));

  /* ---- level records: /api/drafts and /api/published */
  const listOf = (req, res) => {
    if (!LISTS.includes(req.params.list)) { fail(res, 404, 'unknown list'); return null; }
    return req.params.list;
  };
  app.get('/api/:list', (req, res) => {
    const list = listOf(req, res); if (!list) return;
    res.json(db.getAll(req.player.id)[list]);
  });
  app.put('/api/:list/:id', (req, res) => {
    const list = listOf(req, res); if (!list) return;
    const rec = req.body, id = req.params.id;
    if (!REC_RE.test(id)) return fail(res, 400, 'invalid id');
    if (!rec || typeof rec !== 'object' || rec.id !== id || !Array.isArray(rec.level)) return fail(res, 400, 'body must be a level record with a matching id');
    if (list === 'published' && hasBadWords(rec.name)) return fail(res, 400, 'That name isn\u2019t allowed', { code: 'bad_name', field: 'name' });
    if (list === 'published' && typeof rec.name === 'string' && db.nameTaken(rec.name, req.player.id)) return fail(res, 409, 'Another player\u2019s game already has that name', { code: 'name_taken', field: 'name' });
    if (list === 'published') {                              // publishing one that's already up again is always fine, also over the limit after a downgrade
      const up = db.publishedIds(req.player.id), max = planOf(req.player.plan).games;
      if (!up.includes(id) && up.length >= max) return fail(res, 403, `Your plan allows ${max} published game${max === 1 ? '' : 's'}. Unpublish one, or get a bigger plan.`, { code: 'plan_limit', limit: max });
      if (req.player.premium !== 1) {                        // premium materials, objects and pictures need a paid plan (premium.js); what the published version already has may stay
        const items = newPremium(rec, up.includes(id) ? db.publishedRecord(req.player.id, id) : null);
        if (items.length) return fail(res, 403, `This game uses Premium items: ${items.join(', ')}. Get a paid plan, or take them out, to publish it.`, { code: 'premium_required', items });
      }
    }
    db.putRecord(req.player.id, list, rec);
    res.sendStatus(204);
  });
  app.delete('/api/:list/:id', (req, res) => {
    const list = listOf(req, res); if (!list) return;
    res.sendStatus(db.deleteRecord(req.player.id, list, req.params.id) ? 204 : 404);
  });

  // one-time move of a browser's old localStorage data into an empty player
  app.post('/api/import', (req, res) => {
    const b = req.body || {};
    const data = { kv: b.kv && typeof b.kv === 'object' && !Array.isArray(b.kv) ? b.kv : {} };
    for (const l of LISTS) data[l] = Array.isArray(b[l]) ? b[l].filter((r) => r && typeof r === 'object' && REC_RE.test(r.id || '') && !(l === 'published' && hasBadWords(r.name))) : [];
    // published games over the plan's limit, or with premium things the plan doesn't have, come along as drafts, so nothing is lost
    const locked = req.player.premium === 1 ? [] : data.published.filter((r) => premiumIn(r).size);
    data.published = data.published.filter((r) => !locked.includes(r));
    const extra = [...locked, ...data.published.splice(planOf(req.player.plan).games)];
    data.drafts.push(...extra.filter((r) => !data.drafts.some((d) => d.id === r.id)));
    const done = db.importAll(req.player.id, data);
    res.status(done ? 200 : 409).json({ imported: done });
  });

  app.use('/api', (req, res) => fail(res, 404, 'not found'));

  // the built page (dist-server/ or dist/), so one server serves app and API from the same origin
  if (staticDir && fs.existsSync(staticDir)) { app.use(compressedPage(staticDir)); app.use(express.static(staticDir, { setHeaders: cacheAssets(staticDir) })); }

  // errors (bad JSON, too large, conflicts from the database, disk problems)
  app.use((err, req, res, next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'server error' : err.message, ...(err.field ? { field: err.field } : {}), ...(status < 500 && err.code ? { code: err.code } : {}) });
  });

  return app;
}

module.exports = { createApp };
