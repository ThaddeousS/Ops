// Reviewing recorded runs that moderation held back: ones the nudity check wasn't sure about (score between
// MOD_REVIEW and MOD_REJECT), ones where the speech check heard one bad word (fewer than MOD_LANG_REJECT), and
// ones hidden after 3 reports. Also lifts a player's recording ban.
//
//   npm run server:review                          list held runs (with the video file to watch) and players with strikes
//   npm run server:review -- --approve <id>        show it again
//   npm run server:review -- --reject <id>         delete the video; the owner gets a strike (3 turn recording off)
//   npm run server:review -- --unban <username>    clear a player's strikes and let them record again
//
// Safe to run while the server is running.
const path = require('path');
const { createDb, STRIKES_TO_BAN } = require('../src/db');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };

const db = createDb(DATA_DIR);
try {
  const approve = opt('--approve'), reject = opt('--reject'), unban = opt('--unban');
  if (approve || reject) {
    const id = approve || reject, r = db.recording(id);
    if (!r) { console.log(`No recording ${id}.`); process.exitCode = 1; }
    else {
      const out = db.moderate(id, approve ? { status: 'approved', reason: null, score: r.mod_score } : { status: 'rejected', reason: 'removed', score: r.mod_score, strike: true });
      console.log(approve ? `Approved ${id} (${out.owner}).` : `Rejected ${id}: video deleted, ${out.owner} now has ${out.strikes} of ${STRIKES_TO_BAN} strikes${out.banned ? ' and can no longer record' : ''}.`);
    }
  } else if (unban) {
    const p = db.userByUsername(unban);
    if (!p) { console.log(`No player called ${unban}.`); process.exitCode = 1; }
    else { db.setStrikes(p.id, 0); console.log(`${p.username} can record again (strikes cleared).`); }
  } else {
    const list = db.reviewList();
    if (!list.length) console.log('Nothing waiting for review.');
    for (const r of list) {
      console.log(`${r.id}  ${r.username} - ${r.game} (${r.score}), ${r.visibility}, ${new Date(r.created).toLocaleString()}`);
      console.log(`  held because: ${r.reason === 'reported' ? `${r.reports} reports (${r.report_reasons})` : r.reason === 'language' ? `the speech check heard a bad word: "${r.mod_heard}"` : `the nudity check wasn't sure (score ${r.mod_score})`}${r.reason !== 'reported' && r.reports ? `; also ${r.reports} reports (${r.report_reasons})` : ''}`);
      console.log(`  watch: ${db.videoPath(r)}`);
      console.log(`  then:  npm run server:review -- --approve ${r.id}   or   --reject ${r.id}`);
    }
    const struck = db.playersWithStrikes();
    if (struck.length) {
      console.log('\nPlayers with removed recordings:');
      struck.forEach((p) => console.log(`  ${p.username}: ${p.strikes} of ${STRIKES_TO_BAN}${p.rec_banned ? ' - can\'t record (--unban ' + p.username + ' to undo)' : ''}`));
    }
  }
} finally { db.close(); }
