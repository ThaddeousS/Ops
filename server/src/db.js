// SQLite database (node:sqlite, built into Node 22.13+): one file, DATA_DIR/mgs.db.
// Holds every player (guests and accounts), their saved values and levels, sessions,
// leaderboard scores and friendships. The HTTP layer only talks to the methods returned
// by createDb(), so another database can replace this module later.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const { planOf, rankOf } = require('./plans');

const CHALLENGE_MS = 48 * 3600e3;              // how long a friend has to beat a challenge and send it back
const LIST_CAP = 30;
const LISTS = ['drafts', 'published'];
// the names of the app's seeded games (src/js/games/seeded.json), which no player may publish under
const SEEDED_NAMES = (() => {
  try { return new Set(JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'js', 'games', 'seeded.json'), 'utf8')).map((r) => String(r.name).toLowerCase())); }
  catch (e) { return new Set(); }                                     // deployed without the app's source: only players' names count
})();
const SESSION_DAYS = 30;
const STRIKES_TO_BAN = 3;                     // rejected recordings before a player can't record any more
const REPORTS_TO_HIDE = 3;                    // reports from different players that hide a run until someone reviews it
const COLORS = ['#e0457b', '#2f8f5b', '#7b3fa0', '#1d7a8c', '#5b6bd0', '#d9822b', '#c0392b', '#0e7c86'];

const SCHEMA = `
CREATE TABLE IF NOT EXISTS players (
  id        TEXT PRIMARY KEY,
  kind      TEXT NOT NULL DEFAULT 'guest' CHECK (kind IN ('guest', 'user')),
  email     TEXT UNIQUE COLLATE NOCASE,
  username  TEXT UNIQUE COLLATE NOCASE,
  pass_hash TEXT,
  color     TEXT NOT NULL,
  created   INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  premium   INTEGER NOT NULL DEFAULT 0,  -- 1 on any paid plan (kept in step with plan by setPlan)
  strikes   INTEGER NOT NULL DEFAULT 0,  -- recordings rejected by moderation
  rec_banned INTEGER NOT NULL DEFAULT 0  -- 1 once strikes reach STRIKES_TO_BAN: no more recording
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  player_id  TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created    INTEGER NOT NULL,
  expires    INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS kv (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  key       TEXT NOT NULL,
  value     TEXT NOT NULL,
  PRIMARY KEY (player_id, key)
);
CREATE TABLE IF NOT EXISTS records (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  list      TEXT NOT NULL,
  id        TEXT NOT NULL,
  seq       INTEGER NOT NULL,
  data      TEXT NOT NULL,
  PRIMARY KEY (player_id, list, id)
);
CREATE TABLE IF NOT EXISTS boards (
  key   TEXT PRIMARY KEY,
  lower INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS scores (
  board     TEXT NOT NULL REFERENCES boards(key),
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  value     REAL NOT NULL,
  updated   INTEGER NOT NULL,
  PRIMARY KEY (board, player_id)
);
CREATE INDEX IF NOT EXISTS scores_by_value ON scores (board, value);
CREATE TABLE IF NOT EXISTS friendships (
  requester TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  addressee TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  status    TEXT NOT NULL CHECK (status IN ('pending', 'accepted')),
  created   INTEGER NOT NULL,
  PRIMARY KEY (requester, addressee)
);
CREATE INDEX IF NOT EXISTS friendships_by_addressee ON friendships (addressee);
CREATE TABLE IF NOT EXISTS recordings (   -- recorded runs (camera + game video; how long depends on the plan); the video is DATA_DIR/videos/<id>.<webm|mp4>
  id        TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  game      TEXT NOT NULL,
  score     TEXT NOT NULL,
  duration  REAL NOT NULL,
  mime      TEXT NOT NULL,
  size      INTEGER NOT NULL,
  created   INTEGER NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'friends' CHECK (visibility IN ('private', 'friends', 'public'))   -- who may watch it, besides its owner
);
CREATE INDEX IF NOT EXISTS recordings_by_player ON recordings (player_id, created);
CREATE TABLE IF NOT EXISTS reports (       -- players reporting a recorded run
  recording_id TEXT NOT NULL REFERENCES recordings(id) ON DELETE CASCADE,
  reporter_id  TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  reason       TEXT NOT NULL,
  created      INTEGER NOT NULL,
  PRIMARY KEY (recording_id, reporter_id)
);
CREATE TABLE IF NOT EXISTS challenges (    -- a friend challenged to beat a score on one feed game
  id        TEXT PRIMARY KEY,
  from_id   TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  to_id     TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  game      TEXT NOT NULL,                 -- the game's name (names are unique: they're leaderboard keys)
  board     TEXT NOT NULL,                 -- the board the score is on: the name, or "<name>|score"
  lower     INTEGER NOT NULL,              -- 1: lower is better (a time)
  score     REAL NOT NULL,                 -- the score to beat
  status    TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'beaten')),
  best      REAL,                          -- the challenged player's best try so far
  tries     INTEGER NOT NULL DEFAULT 0,
  created   INTEGER NOT NULL,
  played    INTEGER                        -- the last try
);
CREATE INDEX IF NOT EXISTS challenges_to ON challenges (to_id, created);
CREATE INDEX IF NOT EXISTS challenges_from ON challenges (from_id, created);
CREATE TABLE IF NOT EXISTS billing_customers (   -- the payment provider's id for a player who has been to a checkout
  player_id   TEXT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS entitlements (        -- a copy of what the provider says each customer holds (billing.js)
  id        TEXT PRIMARY KEY,                    -- the provider's id of the subscription or checkout
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  kind      TEXT NOT NULL CHECK (kind IN ('subscription', 'purchase')),
  plan      TEXT NOT NULL,
  status    TEXT NOT NULL,
  granted   INTEGER NOT NULL,                    -- 1 while it gives the player its plan
  ends      INTEGER,                             -- a subscription's next renewal, or its end when cancel_at_end
  cancel_at_end INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS entitlements_by_player ON entitlements (player_id);
`;

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };

class DbError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; Object.assign(this, extra); }
}

function createDb(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'mgs.db'));
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  // columns added after the first release (CREATE TABLE IF NOT EXISTS doesn't add them to an existing table)
  const addColumn = (table, name, def) => { const isNew = !db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === name); if (isNew) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${def}`); return isNew; };
  addColumn('players', 'premium', 'INTEGER NOT NULL DEFAULT 0');
  if (addColumn('players', 'plan', "TEXT NOT NULL DEFAULT 'free'")) db.exec("UPDATE players SET plan = 'plus' WHERE premium = 1");   // Premium from before there were plans
  addColumn('players', 'strikes', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('players', 'rec_banned', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('players', 'avatar', 'TEXT');             // profile picture id (avatars.js), shown only while the player has Premium
  addColumn('recordings', 'visibility', "TEXT NOT NULL DEFAULT 'friends' CHECK (visibility IN ('private', 'friends', 'public'))");
  // moderation: pending (being checked), review (hidden until a person looks), approved, rejected (video deleted).
  // Recordings from before moderation existed count as approved.
  addColumn('recordings', 'status', "TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'review', 'approved', 'rejected'))");
  addColumn('recordings', 'reason', 'TEXT');          // why it was rejected or held: nudity, flagged, reported, unreadable, removed
  addColumn('recordings', 'mod_score', 'REAL');       // the worst frame's score from the classifier, 0..1
  addColumn('recordings', 'mod_heard', 'TEXT');       // what the speech check heard, kept only when it held the run for language (for reviewers)
  db.exec('CREATE INDEX IF NOT EXISTS recordings_by_time ON recordings (visibility, created)');

  const q = {};
  const prep = (name, sql) => { q[name] = db.prepare(sql); };
  prep('player', 'SELECT * FROM players WHERE id = ?');
  prep('byEmail', 'SELECT * FROM players WHERE email = ? AND kind = \'user\'');
  prep('byUsername', 'SELECT * FROM players WHERE username = ? AND kind = \'user\'');
  prep('nameTaken', 'SELECT 1 FROM players WHERE username = ?');
  prep('newGuest', 'INSERT INTO players (id, kind, color, created, last_seen) VALUES (?, \'guest\', ?, ?, ?)');
  prep('touch', 'UPDATE players SET last_seen = ? WHERE id = ?');
  prep('upgrade', 'UPDATE players SET kind = \'user\', email = ?, username = ?, pass_hash = ? WHERE id = ? AND kind = \'guest\'');
  prep('kvAll', 'SELECT key, value FROM kv WHERE player_id = ?');
  prep('kvGet', 'SELECT value FROM kv WHERE player_id = ? AND key = ?');
  prep('kvSet', 'INSERT INTO kv (player_id, key, value) VALUES (?, ?, ?) ON CONFLICT (player_id, key) DO UPDATE SET value = excluded.value');
  prep('kvDel', 'DELETE FROM kv WHERE player_id = ? AND key = ?');
  prep('recList', 'SELECT data FROM records WHERE player_id = ? AND list = ? ORDER BY seq DESC');
  prep('recMaxSeq', 'SELECT COALESCE(MAX(seq), 0) AS m FROM records WHERE player_id = ? AND list = ?');
  prep('recPut', 'INSERT INTO records (player_id, list, id, seq, data) VALUES (?, ?, ?, ?, ?) ON CONFLICT (player_id, list, id) DO UPDATE SET seq = excluded.seq, data = excluded.data');
  prep('recTrim', 'DELETE FROM records WHERE player_id = ? AND list = ? AND id NOT IN (SELECT id FROM records WHERE player_id = ? AND list = ? ORDER BY seq DESC LIMIT ' + LIST_CAP + ')');
  prep('recDel', 'DELETE FROM records WHERE player_id = ? AND list = ? AND id = ?');
  prep('counts', 'SELECT (SELECT COUNT(*) FROM kv WHERE player_id = ?) + (SELECT COUNT(*) FROM records WHERE player_id = ?) AS n');
  prep('sessNew', 'INSERT INTO sessions (token_hash, player_id, created, expires) VALUES (?, ?, ?, ?)');
  prep('sessGet', 'SELECT p.* FROM sessions s JOIN players p ON p.id = s.player_id WHERE s.token_hash = ? AND s.expires > ?');
  prep('sessDel', 'DELETE FROM sessions WHERE token_hash = ?');
  prep('sessPurge', 'DELETE FROM sessions WHERE expires <= ?');
  prep('boardGet', 'SELECT * FROM boards WHERE key = ?');
  prep('boardNew', 'INSERT OR IGNORE INTO boards (key, lower) VALUES (?, ?)');
  prep('scoreGet', 'SELECT value FROM scores WHERE board = ? AND player_id = ?');
  prep('scoreSet', 'INSERT INTO scores (board, player_id, value, updated) VALUES (?, ?, ?, ?) ON CONFLICT (board, player_id) DO UPDATE SET value = excluded.value, updated = excluded.updated');
  prep('scoresOf', 'SELECT board, value FROM scores WHERE player_id = ?');
  prep('pair', 'SELECT * FROM friendships WHERE (requester = ? AND addressee = ?) OR (requester = ? AND addressee = ?)');
  prep('friendReq', 'INSERT INTO friendships (requester, addressee, status, created) VALUES (?, ?, \'pending\', ?)');
  prep('friendAccept', 'UPDATE friendships SET status = \'accepted\' WHERE requester = ? AND addressee = ? AND status = \'pending\'');
  prep('friendDel', 'DELETE FROM friendships WHERE (requester = ? AND addressee = ?) OR (requester = ? AND addressee = ?)');
  prep('recOf', 'SELECT * FROM recordings WHERE player_id = ? ORDER BY created DESC');
  prep('recGet', 'SELECT * FROM recordings WHERE id = ?');
  prep('recNew', 'INSERT INTO recordings (id, player_id, game, score, duration, mime, size, created, visibility) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  prep('recVis', 'UPDATE recordings SET visibility = ? WHERE id = ? AND player_id = ?');
  prep('recMod', 'UPDATE recordings SET status = ?, reason = ?, mod_score = ? WHERE id = ?');
  prep('recHeard', 'UPDATE recordings SET mod_heard = ? WHERE id = ?');
  prep('strike', 'UPDATE players SET strikes = strikes + 1, rec_banned = CASE WHEN strikes + 1 >= ' + STRIKES_TO_BAN + ' THEN 1 ELSE rec_banned END WHERE id = ?');
  prep('reportAdd', 'INSERT OR IGNORE INTO reports (recording_id, reporter_id, reason, created) VALUES (?, ?, ?, ?)');
  prep('reportCount', 'SELECT COUNT(*) AS n FROM reports WHERE recording_id = ?');
  prep('recRemove', 'DELETE FROM recordings WHERE id = ? AND player_id = ?');
  prep('friendRows', 'SELECT * FROM friendships WHERE requester = ? OR addressee = ?');

  // recorded videos are files beside the database, not in it (30 s of video is a few MB)
  const videoDir = path.join(dataDir, 'videos');
  fs.mkdirSync(videoDir, { recursive: true });
  const videoPath = (row) => path.join(videoDir, row.id + (row.mime === 'video/mp4' ? '.mp4' : '.webm'));
  const unlink = (file) => { try { fs.unlinkSync(file); } catch (e) { if (e.code !== 'ENOENT') console.warn('Could not delete', file, e.message); } };
  const recLimit = (id) => planOf((q.player.get(id) || {}).plan).recordings;
  const setPlan = (id, plan) => { const p = planOf(plan).id; db.prepare('UPDATE players SET plan = ?, premium = ? WHERE id = ?').run(p, p === 'free' ? 0 : 1, id); };
  const recPublic = (r) => ({ id: r.id, game: r.game, score: r.score, duration: r.duration, created: r.created, size: r.size, visibility: r.visibility, status: r.status, reason: r.reason || null });
  const counts = (r) => r.status !== 'rejected';      // toward the plan's limit
  // who may watch a recording: its owner (unless it was rejected: the video is gone); others only once it's approved,
  // then friends unless it's private, and anyone (guests too) if it's public
  const canWatch = (r, viewerId) => !!r && r.status !== 'rejected' && (r.player_id === viewerId || (r.status === 'approved' && (r.visibility === 'public' || (r.visibility === 'friends' && !!viewerId && relation(viewerId, r.player_id) === 'friends'))));

  const sweepChallenges = () => db.prepare('DELETE FROM challenges WHERE created <= ?').run(Date.now() - CHALLENGE_MS).changes;
  const tx = (fn) => (...args) => {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(...args); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  const entitlementsOf = (id) => db.prepare('SELECT * FROM entitlements WHERE player_id = ?').all(id).map((r) => ({ id: r.id, kind: r.kind, plan: r.plan, status: r.status, granted: r.granted === 1, ends: r.ends, cancelAtEnd: r.cancel_at_end === 1 }));
  const pickColor = () => COLORS[crypto.randomInt(COLORS.length)];
  // what other players may see of a player: name, colour, last seen, and their profile look (card background and
  // avatar badge ids, chosen on the Edit profile page; the client ignores unknown ids, and premium ones without premium)
  const lookOf = (id) => {
    const lk = parse((q.kvGet.get(id, 'profile') || {}).value);
    return lk && typeof lk === 'object' ? { bg: String(lk.bg || '').slice(0, 24), badge: String(lk.badge || '').slice(0, 24) } : null;
  };
  const publicOf = (p) => ({ username: p.username, color: p.color, lastSeen: p.last_seen, look: lookOf(p.id), premium: p.premium === 1, avatar: p.premium === 1 ? p.avatar || null : null });

  function ensureGuest(id) {
    let p = q.player.get(id);
    if (!p) { const now = Date.now(); q.newGuest.run(id, pickColor(), now, now); p = q.player.get(id); }
    return p;
  }

  const putRecordRaw = (id, list, rec) => {
    const seq = q.recMaxSeq.get(id, list).m + 1;
    q.recPut.run(id, list, rec.id, seq, JSON.stringify(rec));
    q.recTrim.run(id, list, id, list);
  };

  // friendship status between the viewer and another player, from the viewer's side
  function relation(me, other) {
    const r = q.pair.get(me, other, other, me);
    if (!r) return 'none';
    if (r.status === 'accepted') return 'friends';
    return r.requester === me ? 'pending-out' : 'pending-in';
  }
  function friendIds(me) {
    return q.friendRows.all(me, me).filter((r) => r.status === 'accepted').map((r) => (r.requester === me ? r.addressee : r.requester));
  }

  // one-time move from the earlier JSON-file storage (DATA_DIR/players/*.json)
  const oldDir = path.join(dataDir, 'players');
  if (fs.existsSync(oldDir)) {
    tx(() => {
      for (const f of fs.readdirSync(oldDir).filter((n) => n.endsWith('.json'))) {
        const p = parse(fs.readFileSync(path.join(oldDir, f), 'utf8'));
        if (!p || !p.id || q.player.get(p.id)) continue;
        ensureGuest(p.id);
        for (const [k, v] of Object.entries(p.kv || {})) q.kvSet.run(p.id, k, JSON.stringify(v));
        for (const l of LISTS) for (const rec of (p[l] || []).slice().reverse()) putRecordRaw(p.id, l, rec);
      }
    })();
    fs.renameSync(oldDir, oldDir + '.migrated');
  }

  return {
    LIST_CAP,
    DbError,
    close() { db.close(); },

    /* ---- players and sessions */
    player: (id) => q.player.get(id) || null,
    ensureGuest,
    touch(id, at = Date.now()) { q.touch.run(at, id); },
    // moderation results. Rejected: the video is deleted, and the owner gets a strike unless it wasn't their fault
    moderate(recId, { status, reason = null, score = null, strike = status === 'rejected', heard = null }) {
      const r = q.recGet.get(recId);
      if (!r) return { owner: null };
      q.recMod.run(status, reason, score, recId);
      if (reason === 'language' || status === 'approved') q.recHeard.run(reason === 'language' ? String(heard || '').slice(0, 2000) : null, recId);
      if (status === 'rejected') { unlink(videoPath(r)); if (strike) q.strike.run(r.player_id); }
      const p = q.player.get(r.player_id) || {};
      return { owner: p.username || p.id, strikes: p.strikes || 0, banned: p.rec_banned === 1 };
    },
    pendingRecordings: () => db.prepare("SELECT id FROM recordings WHERE status = 'pending' ORDER BY created").all().map((r) => r.id),
    reviewList: () => db.prepare(`SELECT r.*, p.username, (SELECT COUNT(*) FROM reports x WHERE x.recording_id = r.id) AS reports,
      (SELECT GROUP_CONCAT(reason, ', ') FROM reports x WHERE x.recording_id = r.id) AS report_reasons
      FROM recordings r JOIN players p ON p.id = r.player_id WHERE r.status = 'review' ORDER BY r.created`).all(),
    // a player reports a run they can watch. Enough reports from different players hide it until someone reviews it.
    report(recId, reporterId, reason) {
      const r = q.recGet.get(recId);
      if (!r || r.player_id === reporterId || !canWatch(r, reporterId)) return null;
      q.reportAdd.run(recId, reporterId, reason, Date.now());
      const n = q.reportCount.get(recId).n;
      if (n >= REPORTS_TO_HIDE && r.status === 'approved') q.recMod.run('review', 'reported', r.mod_score, recId);
      return { reports: n, hidden: n >= REPORTS_TO_HIDE };
    },
    playersWithStrikes: () => db.prepare("SELECT username, strikes, rec_banned FROM players WHERE strikes > 0 AND kind = 'user' ORDER BY strikes DESC").all(),
    setStrikes(id, n) { db.prepare('UPDATE players SET strikes = ?, rec_banned = ? WHERE id = ?').run(n, n >= STRIKES_TO_BAN ? 1 : 0, id); },
    setPassword(id, passHash) { db.prepare('UPDATE players SET pass_hash = ? WHERE id = ? AND kind = \'user\'').run(passHash, id); },
    setAvatar(id, avatarId) { const old = (q.player.get(id) || {}).avatar || null; db.prepare('UPDATE players SET avatar = ? WHERE id = ?').run(avatarId || null, id); return old; },   // -> the old picture's id
    setPlan,
    setPremium(id, on) { setPlan(id, on ? 'plus' : 'free'); },                         // given, not bought (the seed script, tests)

    /* ---- paid plans (billing.js) */
    customerOf: (id) => (db.prepare('SELECT customer_id FROM billing_customers WHERE player_id = ?').get(id) || {}).customer_id || null,
    playerOfCustomer: (customerId) => (db.prepare('SELECT player_id FROM billing_customers WHERE customer_id = ?').get(customerId) || {}).player_id || null,
    setCustomer(id, customerId) {
      if (customerId) db.prepare('INSERT INTO billing_customers (player_id, customer_id) VALUES (?, ?) ON CONFLICT (player_id) DO UPDATE SET customer_id = excluded.customer_id').run(id, customerId);
      else db.prepare('DELETE FROM billing_customers WHERE player_id = ?').run(id);
    },
    entitlements: (id) => entitlementsOf(id),
    // replaces what the player holds; their plan becomes the best one granted. A given plan (setPremium) stays while they've never bought anything
    setEntitlements: tx((id, held) => {
      if (!held.length && !entitlementsOf(id).length) return;
      db.prepare('DELETE FROM entitlements WHERE player_id = ?').run(id);
      const add = db.prepare('INSERT INTO entitlements (id, player_id, kind, plan, status, granted, ends, cancel_at_end) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
      for (const h of held) add.run(h.id, id, h.kind, h.plan, h.status, h.granted ? 1 : 0, h.ends ?? null, h.cancelAtEnd ? 1 : 0);
      setPlan(id, held.filter((h) => h.granted).reduce((best, h) => (rankOf(h.plan) > rankOf(best) ? h.plan : best), 'free'));
    }),
    // takes back what was "bought" with pretend payments (fakepay.js). Returns how many players had some
    clearTestPlans: tx(() => {
      const ids = db.prepare("SELECT DISTINCT player_id FROM entitlements WHERE id LIKE 'test!_%' ESCAPE '!'").all().map((r) => r.player_id);
      for (const id of ids) {
        const real = entitlementsOf(id).filter((h) => !h.id.startsWith('test_'));
        db.prepare("DELETE FROM entitlements WHERE player_id = ? AND id LIKE 'test!_%' ESCAPE '!'").run(id);
        setPlan(id, real.filter((h) => h.granted).reduce((best, h) => (rankOf(h.plan) > rankOf(best) ? h.plan : best), 'free'));
      }
      db.prepare("DELETE FROM billing_customers WHERE customer_id LIKE 'test!_%' ESCAPE '!'").run();
      return ids.length;
    }),
    publishedRecord: (id, recId) => { const r = db.prepare("SELECT data FROM records WHERE player_id = ? AND list = 'published' AND id = ?").get(id, recId); return r ? parse(r.data) : null; },
    publishedIds: (id) => db.prepare("SELECT id FROM records WHERE player_id = ? AND list = 'published'").all(id).map((r) => r.id),
    deletePlayer(id) {                                     // everything of theirs goes too (cascade), and their video files
      const vids = q.recOf.all(id);
      const gone = db.prepare('DELETE FROM players WHERE id = ?').run(id).changes > 0;
      if (gone) vids.forEach((r) => unlink(videoPath(r)));
      return gone;
    },
    playersByEmailDomain: (domain) => db.prepare('SELECT * FROM players WHERE email LIKE ?').all('%@' + domain),
    register: tx((guestId, { email, username, passHash }) => {
      const p = q.player.get(guestId);
      if (!p || p.kind !== 'guest') throw new DbError(400, 'only a guest can sign up');
      if (q.byEmail.get(email)) throw new DbError(409, 'That email already has an account', { field: 'email' });
      if (q.nameTaken.get(username)) throw new DbError(409, 'That username is taken', { field: 'username' });
      q.upgrade.run(email, username, passHash, guestId);
      return q.player.get(guestId);
    }),
    userByEmail: (email) => q.byEmail.get(email) || null,
    userByUsername: (username) => q.byUsername.get(username) || null,
    createSession(playerId) {
      const token = crypto.randomBytes(32).toString('base64url'), now = Date.now();
      q.sessNew.run(sha256(token), playerId, now, now + SESSION_DAYS * 864e5);
      q.sessPurge.run(now);
      return token;
    },
    sessionPlayer: (token) => q.sessGet.get(sha256(token), Date.now()) || null,
    deleteSession(token) { q.sessDel.run(sha256(token)); },

    /* ---- saved data */
    getAll(id) {
      const kv = {};
      for (const r of q.kvAll.all(id)) kv[r.key] = parse(r.value);
      const out = { kv };
      for (const l of LISTS) out[l] = q.recList.all(id, l).map((r) => parse(r.data)).filter(Boolean);
      out.empty = q.counts.get(id, id).n === 0;
      return out;
    },
    // the shared feed: every account's published games, newest first (guests' stay private: they have no name to
    // show), each with its maker's username; not the viewer's own (the app has those)
    sharedFeed(viewerId, limit = 150) {
      return db.prepare(`SELECT r.data, p.username FROM records r JOIN players p ON p.id = r.player_id
        WHERE r.list = 'published' AND p.kind = 'user' AND r.player_id <> ?
        ORDER BY json_extract(r.data, '$.updated') DESC LIMIT ?`).all(viewerId || '', limit)
        .map((r) => { const rec = parse(r.data); return rec && typeof rec === 'object' ? { ...rec, by: r.username } : null; }).filter(Boolean);
    },
    // is this name taken by one of the feed's seeded games or another player's published game? (names are leaderboard keys)
    nameTaken(name, playerId) {
      if (SEEDED_NAMES.has(String(name).trim().toLowerCase())) return true;
      return !!db.prepare(`SELECT 1 FROM records WHERE list = 'published' AND player_id <> ?
        AND lower(json_extract(data, '$.name')) = lower(?) LIMIT 1`).get(playerId || '', String(name).trim());
    },
    // the player's own level with this name (published first, then drafts), for score checks
    levelByName(id, name) {
      for (const l of ['published', 'drafts']) {
        const rec = q.recList.all(id, l).map((r) => parse(r.data)).find((r) => r && r.name === name);
        if (rec) return rec;
      }
      return null;
    },
    // does any saved draft or published record use this searched picture (pictures.js)? Ids are "w" + 16 hex digits
    // the saved records that mention a searched picture: [{player_id, list, id}]
    pictureUses(picId) {
      if (!/^w[0-9a-f]{16}$/.test(picId)) return [];
      return db.prepare('SELECT player_id, list, id FROM records WHERE data LIKE ?').all('%"' + picId + '"%');
    },
    pictureUsed(picId) {
      if (!/^w[0-9a-f]{16}$/.test(picId)) return false;
      return !!db.prepare('SELECT 1 FROM records WHERE data LIKE ? LIMIT 1').get('%"' + picId + '"%');
    },
    setKv(id, key, value) {
      if (value === null || value === undefined) q.kvDel.run(id, key); else q.kvSet.run(id, key, JSON.stringify(value));
    },
    putRecord: tx((id, list, rec) => putRecordRaw(id, list, rec)),
    deleteRecord: (id, list, recId) => q.recDel.run(id, list, recId).changes > 0,
    importAll: tx((id, data) => {
      if (q.counts.get(id, id).n) return false;
      for (const [k, v] of Object.entries(data.kv)) if (v !== null && v !== undefined) q.kvSet.run(id, k, JSON.stringify(v));
      for (const l of LISTS) for (const rec of data[l].slice(0, LIST_CAP).reverse()) putRecordRaw(id, l, rec);
      return true;
    }),

    /* ---- leaderboards. A board's direction (lower is better or not) is fixed by its first score. */
    submitScores: tx((id, scores) => {
      const now = Date.now(); let improved = 0;
      for (const { board, value, lower } of scores) {
        q.boardNew.run(board, lower ? 1 : 0);
        const low = q.boardGet.get(board).lower === 1, old = q.scoreGet.get(board, id);
        if (!old || (low ? value < old.value : value > old.value)) { q.scoreSet.run(board, id, value, now); improved++; }
      }
      return improved;
    }),
    scoreBoards(id) { return q.scoresOf.all(id).map((r) => r.board); },             // the boards a player has a score on
    dropScore(id, board) { db.prepare('DELETE FROM scores WHERE board = ? AND player_id = ?').run(board, id); },   // (the seed script, for games no longer seeded)
    leaderboard(board, viewerId, { limit = 10, friendsOnly = false } = {}) {
      const b = q.boardGet.get(board);
      if (!b) return { board, lower: null, top: [], you: null };
      const low = b.lower === 1, cmp = low ? '<' : '>';
      const friends = new Set(viewerId ? friendIds(viewerId) : []);
      const scope = friendsOnly ? [...friends, viewerId].filter(Boolean) : null;
      const inScope = scope ? ` AND p.id IN (${scope.map(() => '?').join(',') || 'NULL'})` : '';
      const rows = db.prepare(`SELECT p.id, p.username, p.color, s.value FROM scores s JOIN players p ON p.id = s.player_id
        WHERE s.board = ? AND p.kind = 'user'${inScope} ORDER BY s.value ${low ? 'ASC' : 'DESC'}, s.updated ASC LIMIT ?`).all(board, ...(scope || []), limit);
      const rankOf = (value) => db.prepare(`SELECT COUNT(*) AS n FROM scores s JOIN players p ON p.id = s.player_id
        WHERE s.board = ? AND p.kind = 'user'${inScope} AND s.value ${cmp} ?`).get(board, ...(scope || []), value).n + 1;
      const top = rows.map((r) => ({ rank: rankOf(r.value), username: r.username, color: r.color, value: r.value, you: r.id === viewerId, friend: friends.has(r.id) }));
      const mine = viewerId ? q.scoreGet.get(board, viewerId) : null;
      return { board, lower: low, top, you: mine ? { value: mine.value, rank: rankOf(mine.value) } : null };
    },

    /* ---- players: search and friends (accounts only) */
    search(viewerId, text, limit = 20) {
      const like = '%' + text.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
      return db.prepare(`SELECT * FROM players WHERE kind = 'user' AND id != ? AND username LIKE ? ESCAPE '\\'
        ORDER BY (username LIKE ? ESCAPE '\\') DESC, username COLLATE NOCASE LIMIT ?`).all(viewerId, like, like.slice(1), limit)
        .map((p) => ({ ...publicOf(p), relation: relation(viewerId, p.id) }));
    },
    friends(me) {
      const rows = q.friendRows.all(me, me), out = { friends: [], incoming: [], outgoing: [] };
      for (const r of rows) {
        const other = q.player.get(r.requester === me ? r.addressee : r.requester);
        if (!other || other.kind !== 'user') continue;
        if (r.status === 'accepted') {
          const scores = {};
          for (const s of q.scoresOf.all(other.id)) scores[s.board] = s.value;
          out.friends.push({ ...publicOf(other), scores });
        } else (r.requester === me ? out.outgoing : out.incoming).push({ ...publicOf(other), since: r.created });
      }
      out.friends.sort((a, b) => b.lastSeen - a.lastSeen);
      return out;
    },
    // send a request; if they had already asked you, this accepts it instead
    requestFriend: tx((me, otherId) => {
      if (me === otherId) throw new DbError(400, 'You can\'t add yourself');
      const rel = relation(me, otherId);
      if (rel === 'none') q.friendReq.run(me, otherId, Date.now());
      else if (rel === 'pending-in') q.friendAccept.run(otherId, me);
      return relation(me, otherId);
    }),
    // a player's public profile: stats, best scores with ranks, and published levels. The route decides who may see it.
    profile(id, viewerId = id) {
      const p = q.player.get(id);
      if (!p || p.kind !== 'user') return null;
      const runs = {};
      for (const r of q.kvAll.all(id)) {
        if (!r.key.startsWith('runs:')) continue;
        const n = parse(r.value);
        if (typeof n === 'number' && n > 0) runs[r.key.slice(5)] = n;
      }
      const scores = {};
      for (const s of q.scoresOf.all(id)) {
        const b = q.boardGet.get(s.board), cmp = b && b.lower === 1 ? '<' : '>';
        const rank = db.prepare(`SELECT COUNT(*) AS n FROM scores s JOIN players p ON p.id = s.player_id
          WHERE s.board = ? AND p.kind = 'user' AND s.value ${cmp} ?`).get(s.board, s.value).n + 1;
        scores[s.board] = { value: s.value, rank, lower: !!(b && b.lower === 1) };
      }
      // games played: anything with runs or a score ("<level>|score" belongs to the level "<level>")
      const games = new Set(Object.keys(runs));
      for (const k of Object.keys(scores)) games.add(k.endsWith('|score') ? k.slice(0, -6) : k);
      const ranks = [...games].map((g) => (scores[g] || scores[g + '|score'] || {}).rank).filter((r) => r != null);
      return {
        ...publicOf(p),
        stats: { gamesTried: games.size, totalRuns: Object.values(runs).reduce((a, n) => a + n, 0), top5: ranks.filter((r) => r <= 5).length, firsts: ranks.filter((r) => r === 1).length },
        runs, scores,
        published: q.recList.all(id, 'published').map((r) => parse(r.data)).filter(Boolean),
        recordings: q.recOf.all(id).filter((r) => canWatch(r, viewerId)).map(recPublic),
      };
    },

    /* ---- recorded runs. How many are kept depends on the plan (plans.js); at the limit a new one must name one to replace. */
    recLimit,
    recordings: (id) => q.recOf.all(id).map(recPublic),    // your own, every status
    recording: (recId) => q.recGet.get(recId) || null,
    canWatch,
    setRecordingVisibility: (id, recId, visibility) => q.recVis.run(visibility, recId, id).changes > 0,
    // the "Watch runs" feed: other players' recordings this viewer may watch (public ones, and friends' unless private),
    // newest first, before the time `before` (for paging). Guests (no account) see public ones only.
    recordingFeed(viewerId, { before = Date.now() + 1, limit = 10, isUser = true } = {}) {
      const friends = isUser ? friendIds(viewerId) : [];
      const fr = friends.length ? ` OR (r.visibility = 'friends' AND r.player_id IN (${friends.map(() => '?').join(',')}))` : '';
      return db.prepare(`SELECT r.*, p.username, p.color, p.last_seen, p.premium, p.id AS pid FROM recordings r JOIN players p ON p.id = r.player_id
        WHERE p.kind = 'user' AND r.status = 'approved' AND r.player_id != ? AND r.created < ? AND (r.visibility = 'public'${fr})
        ORDER BY r.created DESC LIMIT ?`).all(viewerId, before, ...friends, limit)
        .map((r) => ({ ...recPublic(r), by: { ...publicOf({ id: r.pid, username: r.username, color: r.color, last_seen: r.last_seen, premium: r.premium }), friend: friends.includes(r.pid) } }));
    },
    videoPath,
    // saves the video file, then its row; replaceId (one of the player's own) is removed in the same transaction
    // new recordings start "pending" until moderation has checked them (the seed script adds its clips as approved)
    addRecording(id, { game, score, duration, mime, visibility = 'friends', created = Date.now(), status = 'pending' }, buf, replaceId) {   // created, status: only the seed script sets them
      const row = { id: 'r_' + crypto.randomBytes(12).toString('base64url'), mime };
      const file = videoPath(row);
      fs.writeFileSync(file, buf);
      let replaced = null;
      try {
        tx(() => {
          if (replaceId) {
            replaced = q.recGet.get(replaceId);
            if (!replaced || replaced.player_id !== id) throw new DbError(404, 'That recording doesn\'t exist any more', { code: 'no_such_recording' });
            q.recRemove.run(replaceId, id);
          }
          const limit = recLimit(id), have = q.recOf.all(id).filter(counts);
          if (have.length >= limit) throw new DbError(409, `You can keep ${limit} recorded run${limit === 1 ? '' : 's'}. Pick one to replace.`, { code: 'limit', limit, recordings: have.map(recPublic) });
          q.recNew.run(row.id, id, game, score, duration, mime, buf.length, created, visibility);
          if (status !== 'approved') q.recMod.run(status, null, null, row.id);
        })();
      } catch (e) { unlink(file); throw e; }
      if (replaced) unlink(videoPath(replaced));
      return recPublic(q.recGet.get(row.id));
    },
    deleteRecording(id, recId) {
      const r = q.recGet.get(recId);
      if (!r || r.player_id !== id) return false;
      q.recRemove.run(recId, id); unlink(videoPath(r));
      return true;
    },
    acceptFriend: (me, otherId) => q.friendAccept.run(otherId, me).changes > 0,
    removeFriend: (me, otherId) => q.friendDel.run(me, otherId, otherId, me).changes > 0,

    /* ---- challenges between friends: beat my score on this game. One open challenge per sender, receiver and board
       (sending another replaces it). Replying (sending one back) removes the one being answered. A challenge lasts
       CHALLENGE_MS from when it was sent, beaten or not, then it's removed (before every use here, and hourly in index.js). */
    sweepChallenges,
    challenge: tx((fromId, toId, { game, board, lower, score, reply = null }) => {
      if (relation(fromId, toId) !== 'friends') throw new DbError(403, 'You can only challenge friends', { code: 'not_friends' });
      sweepChallenges();
      if (reply && !db.prepare('DELETE FROM challenges WHERE id = ? AND to_id = ?').run(reply, fromId).changes) throw new DbError(410, 'That challenge is over, so it can\'t be sent back', { code: 'challenge_over' });
      db.prepare("DELETE FROM challenges WHERE from_id = ? AND to_id = ? AND board = ?").run(fromId, toId, board);
      const id = 'c_' + crypto.randomBytes(9).toString('base64url');
      db.prepare('INSERT INTO challenges (id, from_id, to_id, game, board, lower, score, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(id, fromId, toId, game, board, lower ? 1 : 0, score, Date.now());
      const extra = db.prepare('SELECT id FROM challenges WHERE to_id = ? ORDER BY created DESC LIMIT -1 OFFSET 50').all(toId);   // a player keeps the newest 50
      extra.forEach((r) => db.prepare('DELETE FROM challenges WHERE id = ?').run(r.id));
      return id;
    }),
    // the player's challenges: incoming (to beat) and outgoing (sent), newest first. A game that isn't seeded comes with
    // its published record (and maker), so the app can play it even when it isn't in the player's feed
    challenges(me) {
      sweepChallenges(); const now = Date.now();
      const rows = db.prepare(`SELECT c.*, f.username AS f_name, f.color AS f_color, f.last_seen AS f_seen, f.premium AS f_premium, f.avatar AS f_avatar,
          t.username AS t_name, t.color AS t_color, t.last_seen AS t_seen, t.premium AS t_premium, t.avatar AS t_avatar
        FROM challenges c JOIN players f ON f.id = c.from_id JOIN players t ON t.id = c.to_id
        WHERE (c.to_id = ? OR c.from_id = ?) ORDER BY c.created DESC LIMIT 100`).all(me, me);
      const recs = new Map();
      const recOf = (game) => {
        if (SEEDED_NAMES.has(game.toLowerCase())) return null;
        if (!recs.has(game)) {
          const r = db.prepare(`SELECT r.data, p.username FROM records r JOIN players p ON p.id = r.player_id
            WHERE r.list = 'published' AND p.kind = 'user' AND lower(json_extract(r.data, '$.name')) = lower(?) LIMIT 1`).get(game);
          recs.set(game, r ? { rec: parse(r.data), by: r.username } : null);
        }
        return recs.get(game);
      };
      const who = (r, k) => publicOf({ id: r[k + '_id'], username: r[k[0] + '_name'], color: r[k[0] + '_color'], last_seen: r[k[0] + '_seen'], premium: r[k[0] + '_premium'], avatar: r[k[0] + '_avatar'] });
      const out = { incoming: [], outgoing: [] };
      for (const r of rows) {
        const c = { id: r.id, game: r.game, board: r.board, lower: r.lower === 1, score: r.score, status: r.status, best: r.best, tries: r.tries, created: r.created, played: r.played, left: Math.max(0, r.created + CHALLENGE_MS - now) };
        if (r.to_id === me) { const g = recOf(r.game); out.incoming.push({ ...c, from: who(r, 'from'), ...(g ? { rec: g.rec, by: g.by } : {}) }); }
        else out.outgoing.push({ ...c, to: who(r, 'to') });
      }
      return out;
    },
    // the challenged player finished a try: keep their best, and mark it beaten once they beat the score
    challengeTry(me, id, value) {
      sweepChallenges();
      const c = db.prepare('SELECT * FROM challenges WHERE id = ? AND to_id = ?').get(id, me);
      if (!c) return null;
      const better = (a, b) => b == null || (c.lower ? a < b : a > b);
      const best = better(value, c.best) ? value : c.best, beaten = c.status === 'beaten' || (c.lower ? value < c.score : value > c.score);
      db.prepare('UPDATE challenges SET best = ?, tries = tries + 1, played = ?, status = ? WHERE id = ?').run(best, Date.now(), beaten ? 'beaten' : 'open', id);
      return { beaten, best };
    },
    // the sender takes it back, or the challenged player drops it
    removeChallenge: (me, id) => db.prepare('DELETE FROM challenges WHERE id = ? AND (to_id = ? OR from_id = ?)').run(id, me, me).changes > 0,
    relation,
  };
}

module.exports = { createDb, LISTS, DbError, STRIKES_TO_BAN, REPORTS_TO_HIDE };
