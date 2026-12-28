// Starts the Minigame Shorts server.
// Environment variables (all optional):
//   PORT         port to listen on (default 3000)
//   HOST         interface (default 0.0.0.0, so phones on the same network can connect)
//   DATA_DIR     folder for the SQLite database mgs.db (default server/data)
//   STATIC_DIR   folder served at / (default ../dist-server, the server build, or ../dist, the single-file page, when
//                that hasn't been built); set to "" to serve the API only
//   CORS_ORIGIN  allowed browser origin for the API (default *)
//   MODERATION   "off" publishes recorded runs without the nudity check (default: on)
//   MOD_REJECT   score (0..1) at which a recording is rejected (default 0.6)
//   MOD_REVIEW   score at which it's held for a person to look at (default 0.3)
//   PICTURE_SEARCH  "off" turns off the Premium picture search (pictures.js; also off when MODERATION=off,
//                because every found picture must pass the same nudity check)
//   BILLING_FAKE "on" sells plans with pretend payments (fakepay.js), until there's a STRIPE_SECRET_KEY; never with NODE_ENV=production
//   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, PUBLIC_URL, BILLING_LIVE   selling plans: see .env.example
// npm's start scripts also read them from server/.env.
const fs = require('fs');
const path = require('path');
const { createDb } = require('./db');
const { createApp } = require('./app');
const { createModerator } = require('./moderation');
const { createPictures } = require('./pictures');
const { createAvatars } = require('./avatars');
const { createBilling } = require('./billing');
const { createStripe } = require('./stripe');
const { createFakePay } = require('./fakepay');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const STATIC_DIR = process.env.STATIC_DIR === '' ? null : path.resolve(process.env.STATIC_DIR || ['dist-server', 'dist'].map((d) => path.join(__dirname, '..', '..', d)).find((d, i) => i || fs.existsSync(path.join(d, 'index.html'))));

const db = createDb(DATA_DIR);
{ const sweep = () => { try { db.sweepChallenges(); } catch (e) { console.error('Challenge cleanup failed:', e.message); } }; sweep(); setInterval(sweep, 3600e3).unref(); }   // challenges last 48 hours
// recorded runs are checked for nudity and bad language on this server before others can see them
// (MODERATION=off approves them unchecked; MOD_AUDIO=off skips the speech check)
const moderation = process.env.MODERATION === 'off' ? null : createModerator({
  rejectAt: Number(process.env.MOD_REJECT) || undefined, reviewAt: Number(process.env.MOD_REVIEW) || undefined,
  audio: process.env.MOD_AUDIO !== 'off', whisperModel: process.env.WHISPER_MODEL || undefined,
  langRejectAt: Number(process.env.MOD_LANG_REJECT) || undefined, modelDir: path.join(DATA_DIR, 'models'),
});
if (!moderation) console.warn('MODERATION=off: recorded runs are published without being checked.');
// Premium picture search for Pictured puzzles: web pictures, each checked by the same model before anyone sees it
const pictures = moderation && process.env.PICTURE_SEARCH !== 'off' ? createPictures({ dataDir: DATA_DIR, moderator: moderation }) : null;
if (pictures) {                                           // pictures found but never used in a saved puzzle go after a day
  const sweep = () => { try { const n = pictures.cleanup(db.pictureUsed); if (n) console.log(`  pictures: removed ${n} unused`); } catch (e) { console.error('Picture cleanup failed:', e.message); } };
  sweep(); setInterval(sweep, 3600e3).unref();
}
// Premium profile pictures: photos from the player's camera, each checked by the same model before it can be published
const avatars = moderation ? createAvatars({ dataDir: DATA_DIR, moderator: moderation }) : null;
if (avatars) { const sweep = () => { try { avatars.sweep(); } catch (e) { console.error('Profile picture cleanup failed:', e.message); } }; sweep(); setInterval(sweep, 3600e3).unref(); }
// selling plans through Stripe: off without a key, and a live key also needs BILLING_LIVE=on
const { STRIPE_SECRET_KEY: stripeKey, STRIPE_WEBHOOK_SECRET: webhookSecret } = process.env;
let billing = null;
const fakePay = process.env.BILLING_FAKE === 'on' && !stripeKey && process.env.NODE_ENV !== 'production';
if (!fakePay) { const n = db.clearTestPlans(); if (n) console.log(`  plans:  took back the pretend purchases of ${n} player${n === 1 ? '' : 's'}`); }
if (stripeKey && /_live_/.test(stripeKey) && process.env.BILLING_LIVE !== 'on') console.warn('Plans can\'t be bought: STRIPE_SECRET_KEY is a live key, and BILLING_LIVE isn\'t "on".');
else if (stripeKey && !webhookSecret) console.warn('Plans can\'t be bought: STRIPE_WEBHOOK_SECRET is missing.');
else if (stripeKey) {
  billing = createBilling({ db, provider: createStripe({ secretKey: stripeKey, webhookSecret }), publicUrl: process.env.PUBLIC_URL || `http://localhost:${PORT}` });
  console.log(`  plans:  on sale through Stripe (${/_live_/.test(stripeKey) ? 'LIVE' : 'sandbox'})`);
} else if (fakePay) {
  billing = createBilling({ db, provider: createFakePay({ db }), publicUrl: '', test: true });   // no address: the page goes straight to what comes after paying
  console.warn('  plans:  BILLING_FAKE=on: anyone can "buy" a plan, no money is taken');
}
const app = createApp({ db, billing, staticDir: STATIC_DIR, corsOrigin: process.env.CORS_ORIGIN || '*', moderator: moderation, pictures, avatars });
if (moderation) moderation.warm().then(() => console.log('  moderation: ready (self-hosted nudity' + (process.env.MOD_AUDIO !== 'off' ? ' and speech' : '') + ' check of recorded runs)'), (e) => console.error('  moderation: the model failed to load:', e.message));

// (Express 5 calls this callback with the error when listening fails.)
const server = app.listen(PORT, HOST, (err) => {
  if (err) return portError(err);
  console.log(`Minigame Shorts server on http://localhost:${PORT}`);
  console.log(`  data:   ${DATA_DIR}`);
  if (STATIC_DIR) console.log(`  serves: ${STATIC_DIR}`);
});

// Port taken: if it is this server already running (e.g. started from another terminal or task), say so and exit cleanly.
async function portError(err) {
  if (err.code !== 'EADDRINUSE') throw err;
  let ours = false;
  try { ours = (await (await fetch(`http://localhost:${PORT}/api/health`)).json()).ok === true; } catch (e) {}
  if (ours) { console.log(`Minigame Shorts server already running on http://localhost:${PORT}`); process.exit(0); }
  console.error(`Port ${PORT} is used by another program. Set PORT to use a different one.`);
  process.exit(1);
}

const stop = () => { server.close(); db.close(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
