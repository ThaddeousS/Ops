import { GAMES } from './index.js';
import { cleanRec, getPubs } from '../store/storage.js';
import { api, storeMode } from '../store/store.js';
import { artOf, loadPhaser } from './phaser.js';
import { fitScale } from './hidpi.js';
import { loadingScreen, warmUp } from './loading.js';
import { collectHud } from './data.js';
import { createScene } from './scene.js';
import { updateScene } from './update.js';
import { picturedDef } from './pictured/game.js';
import { matchDef } from './match/game.js';
import { pairsDef } from './pairs/game.js';
import { stickersDef } from './stickers/game.js';
import { shellDef } from './shell/game.js';
import { cupCountDef } from './cupcount/game.js';
import { digDownDef } from './digdown/game.js';
import { stackDef } from './stack/game.js';
import { targetDef } from './target/game.js';
import { slingDef } from './sling/game.js';
import { parkingDef } from './parking/game.js';
import { pipesDef } from './pipes/game.js';
import { copycatDef } from './copycat/game.js';
import { archeryDef } from './archery/game.js';
import { bricksDef } from './bricks/game.js';
import { fruitDropDef } from './fruitdrop/game.js';
import { wingDef } from './wingit/game.js';
import { balloonDef } from './balloon/game.js';
import { noteDropDef } from './notedrop/game.js';
import { dropCatchDef } from './dropcatch/game.js';
import SEEDED from './seeded.json';
import { musicCredit, musicOf, playMusic, stopMusic } from './sfx.js';

// a puzzle or reflex game's background music in the feed: it starts with a run and stops when the run ends or the
// slide is left (platformer levels play theirs from the scene)
function withMusic(def, rec) {
  const make = def.make, id = musicOf(rec);
  def.make = ctx => {
    const owner = {}, fin = ctx.finish;
    ctx.finish = (...a) => { stopMusic(owner); return fin.apply(ctx, a); };
    const g = make(ctx);
    return { ...g, begin: (...a) => { if (id !== 'none') playMusic(id, owner); return g.begin(...a); }, halt: (...a) => { stopMusic(owner); return g.halt(...a); } };
  };
  return def;
}
// the feed's game types, as in the create picker: platformers (every scroll direction and static), puzzles (Maze,
// Match, Sling Shot, Parked In, Leaky Pipes), memory games (Pairs, Sticker Spot, Shell Game, Cup Count, Dig Down, Copy Cat, Pictured) and reflex games (Stack, Target, Balloon Pop, Note Drop, Drop Catch, Arrow Alley, Brick Buster, Fruit Drop, Wing It). The feed mixes them (feedorder.js), and shows every kind before one comes back.
const REFLEX_MODES = ['stack', 'target', 'balloon', 'notedrop', 'dropcatch', 'archery', 'bricks', 'fruitdrop', 'wingit'], PUZZLE_MODES = ['maze', 'match', 'sling', 'parking', 'pipes'], MEMORY_MODES = ['pairs', 'stickers', 'shell', 'cupcount', 'digdown', 'copycat', 'pictured'];
export const gameType = mode => REFLEX_MODES.includes(mode) ? 'reflex' : PUZZLE_MODES.includes(mode) ? 'puzzle' : MEMORY_MODES.includes(mode) ? 'memory' : 'platformer';
function pubDef(rec) { const d = pubDef1(rec); d.desc += musicCredit(rec); d.type = gameType(rec.mode); d.kind = d.type === 'platformer' ? 'platformer' : rec.mode; d.rec = rec; return d; }
function pubDef1(rec) {                                                          // a published level as a feed minigame
  const puz = { pictured: picturedDef, pairs: pairsDef, stickers: stickersDef, shell: shellDef, cupcount: cupCountDef, digdown: digDownDef, copycat: copycatDef, sling: slingDef, parking: parkingDef, pipes: pipesDef, target: targetDef, balloon: balloonDef, archery: archeryDef, bricks: bricksDef, fruitdrop: fruitDropDef, wingit: wingDef, stack: stackDef, match: matchDef, dropcatch: dropCatchDef }[rec.mode];   // (pictured/, copycat/, sling/, target/, balloon/, stack/, match/, dropcatch/ game.js)
  if (puz) return withMusic(puz(rec), rec);
  if (rec.mode === 'notedrop') return noteDropDef(rec);                         // no background music: the notes are the music
  const scrolling = (rec.scroll === 'manual' || rec.scroll === 'auto') && rec.mode !== 'static', auto = scrolling && rec.scroll === 'auto';
  const base = rec.mode === 'maze' ? 6 + .25 * rec.level.length : 6 + 2.2 * rec.level.length + (scrolling ? 9 : 0);   // a 3-screen level takes longer to cross; a maze's walls are many small pieces
  const coins = rec.level.filter(o => o.kind === 'collectable').length, hasFin = rec.level.some(o => o.kind === 'finish'), maxPts = 1000 + rec.level.reduce((n, o) => n + (o.kind === 'collectable' ? (o.pts ?? 100) : 0), 0);
  const timeM = { label: 'Time', lower: true, fmt: v => v.toFixed(2) + 's', board: [['NovaFox', 1], ['Mochi', 1.15], ['LunaByte', 1.3], ['Zed', 1.5], ['Ghosty', 1.75]].map(([n, k]) => ({ n, s: +(base * k).toFixed(2) })) };
  const scoreM = { label: 'Score', key: rec.name + '|score', lower: false, fmt: v => v + ' pts', board: [['NovaFox', 1], ['Mochi', .9], ['LunaByte', .8], ['Zed', .65], ['Ghosty', .5]].map(([n, k]) => ({ n, s: Math.round(maxPts * k / 10) * 10 })) };
  const metrics = auto ? [scoreM] : [timeM, scoreM];                             // manual and static: time and high score. auto: high score only
  return {
    name: rec.name, pubId: rec.id, c1: '#0f3a5c', c2: '#2f8f5b', metrics, lower: metrics[0].lower, fmt: metrics[0].fmt, board: metrics[0].board, key: metrics[0].key,
    desc: hasFin ? 'Made by you. Reach the finish line.' + (coins ? ' Coins add to your score.' : '') : 'Made by you. Collect every coin.',
    make(ctx) {
      let game = null, token = 0;
      const stop = () => { token++; if (game) { game.destroy(true); game = null; } ctx.stage.textContent = ''; };
      const begin = () => {
        stop(); const mine = token; ctx.setScore(auto ? '0 pts' : '0.0s'); ctx.setInfo('');
        const load = loadingScreen(ctx.stage, rec.mode === 'maze');                 // until the level is ready to play (loading.js)
        load.set(0, 'Loading art\u2026');
        loadPhaser(part => load.set(part * .5), artOf(rec)).then(() => {
          if (mine !== token) return;
          load.set(.55, 'Building the level\u2026');
          let last = 0;
          const hs = fitScale(ctx.stage, rec.W, rec.H, Phaser.Scale.CENTER_BOTH);   // the level's own size, scaled to fit: same shape as in the editor, at full screen density
          game = new Phaser.Game({
            type: Phaser.AUTO, parent: ctx.stage, transparent: false, backgroundColor: rec.mode === 'maze' ? '#1b2436' : '#bfe6ff',
            scale: hs.scale, callbacks: { preBoot: hs.preBoot },
            physics: { default: 'matter', matter: { gravity: { y: rec.mode === 'maze' ? 0 : 1.1 }, debug: false } },
            fps: { panicMax: 0 },                                     // Phaser otherwise holds each frame's time to 1/60 s for its first 120 frames: slow motion at the start on a device under 60 fps
            input: { touch: true },                              // always listen for touch, whatever was detected at start
            render: { preserveDrawingBuffer: true },             // so a recorded run (recorder.js) can copy the picture
            scene: {
              init() {
                this.rec = rec;
                this.onTick = (ms, got, total, by, earned) => { if (ms - last < 100) return; last = ms; ctx.setScore(auto ? earned + ' pts' : (ms / 1000).toFixed(1) + 's'); ctx.setInfoHtml(total ? collectHud(by) : ''); };
                this.onLose = msg => setTimeout(() => {
                  if (mine !== token) return;
                  stop(); ctx.finish({ score: null, title: 'You lost', detail: msg || 'You hit the edge of the last screen before finishing.' });
                }, 0);
                this.onWin = (ms, got, total, pts) => setTimeout(() => {
                  if (mine !== token) return;
                  const secs = +(ms / 1000).toFixed(2), detail = pts + ' points' + (total ? ' (' + got + ' / ' + total + ' coins)' : '') + (auto ? '.' : ' in ' + secs.toFixed(2) + 's.');
                  stop(); ctx.finish(auto ? { score: pts, title: 'Level complete!', detail } : { score: secs, score2: pts, title: 'Level complete!', detail });
                }, 0);
              },
              create() {
                createScene.call(this);
                this.events.once('create', () => { load.set(.7, 'Getting ready\u2026'); warmUp(this, part => load.set(.7 + part * .3)).then(() => { if (mine === token) { load.done(); this.begin(); } }); });
              },
              update: updateScene
            }
          });
        }).catch(() => { load.fail('Couldn\u2019t load the game.'); ctx.setInfo('Couldn\u2019t load the game engine.'); });
      };
      return { begin, halt: stop };
    }
  };
}
// the seeded games (games/seeded.json), made once so each keeps its identity (feed slides and tiles hold them)
let seeded = null;
const seededDefs = () => seeded || (seeded = SEEDED.map(r => {
  const d = pubDef(r); d.seeded = true; d.by = r.by;
  d.desc = d.desc.replace('Made by you. ', '') + ' Made by ' + r.by + '.';
  return d;
}));
// the shared feed (server mode): every other account's published games, from GET /api/feed. Each goes through
// cleanRec (thumbnails and texts are built from it), and its def is kept while the record is unchanged.
let sharedRecs = [], sharedAt = 0, sharedBusy = null;
const sharedDefs = new Map();                                                     // id -> { updated, def }
const byName = v => typeof v === 'string' ? v.replace(/[^\w.-]/g, '').slice(0, 30) : '';
export function loadShared(maxAge = 0) {                                          // fetch it (again if older than maxAge ms); the feed picks it up from its next batch
  if (storeMode() !== 'server' || sharedBusy || (sharedAt && Date.now() - sharedAt < maxAge)) return sharedBusy || Promise.resolve();
  sharedBusy = api('GET', '/feed').then(list => {
    sharedRecs = (Array.isArray(list) ? list : []).map(r => { const by = byName(r && r.by), rec = cleanRec(r); return rec && by ? { rec, by } : null; }).filter(Boolean);
    sharedAt = Date.now(); syncPubGames();
  }, () => {}).finally(() => { sharedBusy = null; });
  return sharedBusy;
}
const sharedDef = ({ rec, by }) => {
  const old = sharedDefs.get(rec.id);
  if (old && old.updated === rec.updated && old.by === by) return old.def;
  const d = pubDef(rec); d.shared = true; d.by = by;
  d.desc = d.desc.replace('Made by you. ', '') + ' Made by ' + by + '.';
  sharedDefs.set(rec.id, { updated: rec.updated, by, def: d });
  return d;
};
// the feed game a challenge is about (challenge.js): found by name, or made from the record the server sent with it
// (another player's game that isn't in this player's feed). null when it can't be played here.
export function challengeGame(c) {
  const n = String(c.game || '').toLowerCase(), d = GAMES.find(g => g.name.toLowerCase() === n);
  if (d) return d;
  const rec = c.rec && cleanRec(c.rec), by = byName(c.by);
  if (!rec || !by || rec.name.toLowerCase() !== n) return null;
  try { return sharedDef({ rec, by }); } catch (e) { return null; }
}
export function syncPubGames() {                                                        // the player's published games, the seeded ones, then everyone else's
  GAMES.length = 0;
  getPubs().slice().reverse().forEach(r => GAMES.push(pubDef(r)));
  seededDefs().forEach(d => GAMES.push(d));
  const names = new Set(GAMES.map(d => d.name.toLowerCase()));                    // names are leaderboard keys: the first of a name wins
  sharedRecs.forEach(s => {
    if (names.has(s.rec.name.toLowerCase())) return;
    let d; try { d = sharedDef(s); } catch (e) { return; }                         // a record this version can't play
    names.add(d.name.toLowerCase()); GAMES.push(d);
  });
}
