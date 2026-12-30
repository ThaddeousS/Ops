import { shared } from './store/state.js';
import { GAMES } from './games/index.js';
import { loadShared } from './games/published.js';
import { addGames, addSlide, closeBoards, startTypes, feed, io, mk, openSlide, slides } from './feed.js';
import { home } from './home/helpers.js';
import { getDrafts, getPubs } from './store/storage.js';
import { renderHome } from './home/page.js';
import { renderPlayer } from './home/player.js';
import { renderEditProfile } from './home/editprofile.js';
import { renderPlans } from './home/plans.js';
import { MODES, renderDirections, renderMemories, renderPicker, renderPuzzles, renderReflexes, renderSetup, renderTemplates } from './picker.js';
import { startPictured, stopPictured } from './games/pictured/creator.js';
import { startMatch, stopMatch } from './games/match/creator.js';
import { startPairs, stopPairs } from './games/pairs/creator.js';
import { startStickers, stopStickers } from './games/stickers/creator.js';
import { startShellGame, stopShellGame } from './games/shell/creator.js';
import { startCupCount, stopCupCount } from './games/cupcount/creator.js';
import { startDigDown, stopDigDown } from './games/digdown/creator.js';
import { startRecall, stopRecall } from './games/recall/creator.js';
import { startGhosts, stopGhosts } from './games/ghosts/creator.js';
import { startStack, stopStack } from './games/stack/creator.js';
import { startTarget, stopTarget } from './games/target/creator.js';
import { startArchery, stopArchery } from './games/archery/creator.js';
import { startBricks, stopBricks } from './games/bricks/creator.js';
import { startFruitDrop, stopFruitDrop } from './games/fruitdrop/creator.js';
import { startWing, stopWing } from './games/wingit/creator.js';
import { startBalloon, stopBalloon } from './games/balloon/creator.js';
import { startNoteDrop, stopNoteDrop } from './games/notedrop/creator.js';
import { startDropCatch, stopDropCatch } from './games/dropcatch/creator.js';
import { startSling, stopSling } from './games/sling/creator.js';
import { startParking, stopParking } from './games/parking/creator.js';
import { startPipes, stopPipes } from './games/pipes/creator.js';
import { startCopycat, stopCopycat } from './games/copycat/creator.js';
// the puzzle kinds with their own creator view (a record's mode is its view)
export const PUZ_VIEWS = ['pictured', 'match', 'stack', 'target', 'sling', 'copycat', 'balloon', 'notedrop', 'dropcatch', 'parking', 'pipes', 'archery', 'bricks', 'pairs', 'stickers', 'fruitdrop', 'wingit', 'shell', 'cupcount', 'digdown', 'recall', 'ghosts'];   // creators with their own view, named like the record's mode
import { startCreate, stopCreate } from './games/phaser.js';
import { closeRuns, openRuns, runsEl } from './runs.js';

/* ------------------------------------------------------------ view switch */
function teardownFeed() {
  if (shared.cur) shared.cur.halt();
  if (openSlide) openSlide.closeComments();
  closeBoards(); io.disconnect();
  feed.textContent = ''; slides.length = 0; shared.cur = null; shared.idx = 0; shared.created = 0;
}
function buildFeed(start) {
  teardownFeed(); feed.scrollTop = 0;
  startTypes(start);                                                             // every kind of game before any repeats (feedorder.js)
  const ch = shared.challenge; shared.challenge = null;                          // a challenge being played (challenge.js) goes with it
  if (start) addSlide(start, ch);                                                // a game asked for comes first
  addGames(Math.max(12, GAMES.length));
}
export let curScroll = null;                                                            // 'auto' | 'manual' for scrolling levels, null for static
export let curBlank = false;                                                            // start the new level empty instead of from the template
export function show(v, def, silent, draftId, pubId, blank, scroll) {
  let dr = null, pb = null;
  if (v === 'platformer' || PUZ_VIEWS.includes(v)) {                                  // a saved creation opens in the creator for its kind
    const fp = shared.friendPub; dr = draftId && getDrafts().find(x => x.id === draftId) || null; pb = pubId && (getPubs().find(x => x.id === pubId) || (fp && fp.id === pubId ? fp : null)) || null;   // friendPub: a friend's level, opened from their profile
    const rec = pb || dr; const k = rec ? rec.mode : PUZ_VIEWS.includes(def) ? def : v; v = PUZ_VIEWS.includes(k) ? k : 'platformer';
  }
  if (shared.view === 'editprofile' && v !== 'editprofile') shared.leaveGuard = null;   // the edit page's unsaved-changes check ends with the page
  if (shared.view === 'feed' && v !== 'feed') teardownFeed();
  if (shared.view === 'platformer' && v !== 'platformer') stopCreate();
  if (shared.view === 'runs' && v !== 'runs') closeRuns();
  if (shared.view === 'pictured' && v !== 'pictured') stopPictured();
  if (shared.view === 'match' && v !== 'match') stopMatch();
  if (shared.view === 'pairs' && v !== 'pairs') stopPairs();
  if (shared.view === 'stickers' && v !== 'stickers') stopStickers();
  if (shared.view === 'shell' && v !== 'shell') stopShellGame();
  if (shared.view === 'cupcount' && v !== 'cupcount') stopCupCount();
  if (shared.view === 'digdown' && v !== 'digdown') stopDigDown();
  if (shared.view === 'recall' && v !== 'recall') stopRecall();
  if (shared.view === 'ghosts' && v !== 'ghosts') stopGhosts();
  if (shared.view === 'stack' && v !== 'stack') stopStack();
  if (shared.view === 'target' && v !== 'target') stopTarget();
  if (shared.view === 'archery' && v !== 'archery') stopArchery();
  if (shared.view === 'fruitdrop' && v !== 'fruitdrop') stopFruitDrop();
  if (shared.view === 'wingit' && v !== 'wingit') stopWing();
  if (shared.view === 'bricks' && v !== 'bricks') stopBricks();
  if (shared.view === 'balloon' && v !== 'balloon') stopBalloon();
  if (shared.view === 'notedrop' && v !== 'notedrop') stopNoteDrop();
  if (shared.view === 'dropcatch' && v !== 'dropcatch') stopDropCatch();
  if (shared.view === 'sling' && v !== 'sling') stopSling();
  if (shared.view === 'parking' && v !== 'parking') stopParking();
  if (shared.view === 'pipes' && v !== 'pipes') stopPipes();
  if (shared.view === 'copycat' && v !== 'copycat') stopCopycat();
  shared.view = v;
  const f = v === 'feed', pk = v === 'create' || v === 'direction' || v === 'template' || v === 'setup' || v === 'puzzle' || v === 'memory' || v === 'reflex', pl = v === 'platformer', px = PUZ_VIEWS.includes(v), c = pk || pl || px, pr = v === 'player', ep = v === 'editprofile', pn = v === 'plans', h = v === 'home' || pr || ep || pn;
  if (px) { shared.curPub = pb; shared.curDraft = { id: dr ? dr.id : null }; }
  if (pl) {
    shared.curPub = pb || null;
    shared.scrollMode = pb ? pb.mode : dr ? dr.mode : MODES.includes(def) ? def : 'static';
    shared.curDraft = { id: dr ? dr.id : null }; curBlank = !!blank && !dr && !pb;
    curScroll = (shared.scrollMode === 'static' || shared.scrollMode === 'maze') ? null : ((dr || pb || {}).scroll || scroll || 'manual');
  }
  const rv = v === 'runs';                                                       // Watch runs: the feed of recorded runs
  document.body.classList.toggle('in-runs', rv); runsEl.classList.toggle('hidden', !rv);
  document.body.classList.toggle('in-feed', f); document.body.classList.toggle('in-create', c);
  feed.classList.toggle('hidden', !f); home.classList.toggle('hidden', !h);
  createView.classList.toggle('hidden', !c); createView.classList.toggle('picker', pk);
  if (f) loadShared(120000);                                                    // the shared feed, if it's over 2 minutes old: new games come in later batches
  if (f) buildFeed(def); else if (rv) openRuns(); else if (pl) startCreate(); else if (px) (v === 'match' ? startMatch : v === 'pairs' ? startPairs : v === 'stickers' ? startStickers : v === 'shell' ? startShellGame : v === 'cupcount' ? startCupCount : v === 'digdown' ? startDigDown : v === 'recall' ? startRecall : v === 'ghosts' ? startGhosts : v === 'stack' ? startStack : v === 'target' ? startTarget : v === 'sling' ? startSling : v === 'parking' ? startParking : v === 'pipes' ? startPipes : v === 'copycat' ? startCopycat : v === 'archery' ? startArchery : v === 'bricks' ? startBricks : v === 'fruitdrop' ? startFruitDrop : v === 'wingit' ? startWing : v === 'balloon' ? startBalloon : v === 'notedrop' ? startNoteDrop : v === 'dropcatch' ? startDropCatch : startPictured)(); else if (v === 'direction') renderDirections(); else if (v === 'puzzle') renderPuzzles(); else if (v === 'memory') renderMemories(); else if (v === 'reflex') renderReflexes(); else if (v === 'template') renderTemplates(def); else if (v === 'setup') renderSetup(def); else if (pk) renderPicker(); else if (pr) { renderPlayer(def); home.scrollTop = 0; } else if (pn) { renderPlans(def); home.scrollTop = 0; } else if (ep) { renderEditProfile(); home.scrollTop = 0; } else { renderHome(); home.scrollTop = 0; }
  if (pk && v !== 'create') {                                                    // a back arrow on every picker screen, to the screen before
    const to = v === 'template' && def !== 'maze' || v === 'setup' ? 'direction' : v === 'template' ? 'puzzle' : 'create';
    const bb = mk('button', 'homebtn pkback'); bb.type = 'button'; bb.setAttribute('aria-label', 'Back');
    bb.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>';     // static trusted markup
    bb.addEventListener('click', () => show(to)); createView.appendChild(bb);
  }
  if (!silent) { try { const want = f ? '#play' : rv ? '#runs' : v === 'create' ? '#create' : v === 'direction' ? '#create-platformer' : v === 'puzzle' ? '#create-puzzle' : v === 'memory' ? '#create-memory' : v === 'reflex' ? '#create-reflex' : v === 'template' ? (def === 'maze' ? '#create-maze' : '#create-static') : v === 'setup' ? '#setup-' + def : pr ? '#player-' + def : ep ? '#profile-edit' : pn ? '#plans' : px ? (shared.curPub ? '#game-' + shared.curPub.id : shared.curDraft.id ? '#edit-' + shared.curDraft.id : '#build-' + v) : pl ? (shared.curPub ? '#game-' + shared.curPub.id : shared.curDraft.id ? '#edit-' + shared.curDraft.id : '#build-' + shared.scrollMode + (curBlank ? '-blank' : '') + (curScroll === 'auto' ? '-auto' : '')) : '#home'; if (location.hash !== want) location.hash = want; } catch (e) {} }
}
export const createView = document.getElementById('create');

