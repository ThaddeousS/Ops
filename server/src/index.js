// Starts the Minigame Shorts server.
// Environment variables (all optional):
//   PORT         port to listen on (default 3000)
//   HOST         interface (default 0.0.0.0, so phones on the same network can connect)
//   DATA_DIR     folder for the SQLite database mgs.db (default server/data)
//   STATIC_DIR   folder served at / (default ../dist, the built page); set to "" to serve the API only
//   CORS_ORIGIN  allowed browser origin for the API (default *)
//   MODERATION   "off" publishes recorded runs without the nudity check (default: on)
//   MOD_REJECT   score (0..1) at which a recording is rejected (default 0.6)
//   MOD_REVIEW   score at which it's held for a person to look at (default 0.3)
//   PICTURE_SEARCH  "off" turns off the Premium picture search (pictures.js; also off when MODERATION=off,
//                because every found picture must pass the same nudity check)
const path = require('path');
const { createDb } = require('./db');
const { createApp } = require('./app');
const { createModerator } = require('./moderation');
const { createPictures } = require('./pictures');
const { createAvatars } = require('./avatars');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const STATIC_DIR = process.env.STATIC_DIR === '' ? null : path.resolve(process.env.STATIC_DIR || path.join(__dirname, '..', '..', 'dist'));

const db = createDb(DATA_DIR);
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
const app = createApp({ db, staticDir: STATIC_DIR, corsOrigin: process.env.CORS_ORIGIN || '*', moderator: moderation, pictures, avatars });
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
