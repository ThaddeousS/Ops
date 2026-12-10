import { shared } from './state.js';
import { shuffle } from './util.js';
import { GAMES } from './games/index.js';
import { addSlide, closeBoards, feed, io, mk, openSlide, slides } from './feed.js';
import { home } from './home/helpers.js';
import { getDrafts, getPubs } from './storage.js';
import { renderHome } from './home/page.js';
import { renderPlayer } from './home/player.js';
import { renderEditProfile } from './home/editprofile.js';
import { MODES, renderDirections, renderPicker, renderStyles, renderPuzzles, renderSetup, renderTemplates, renderTiles } from './picker.js';
import { startCreate, stopCreate } from './creator/phaser.js';
import { closeRuns, openRuns, runsEl } from './runs.js';

/* ------------------------------------------------------------ view switch */
function teardownFeed() {
  if (shared.cur) shared.cur.halt();
  if (openSlide) openSlide.closeComments();
  closeBoards(); io.disconnect();
  feed.textContent = ''; slides.length = 0; shared.cur = null; shared.idx = 0; shared.created = 0; shared.lastDef = null;
}
function buildFeed(start) {
  teardownFeed(); feed.scrollTop = 0;
  const order = shuffle(GAMES.slice());
  if (start) { order.splice(order.indexOf(start), 1); order.unshift(start); }
  order.forEach(addSlide);
}
export let curScroll = null;                                                            // 'auto' | 'manual' for scrolling levels, null for static
export let curBlank = false;                                                            // start the new level empty instead of from the template
export function show(v, def, silent, draftId, pubId, blank, scroll) {
  if (shared.view === 'editprofile' && v !== 'editprofile') shared.leaveGuard = null;   // the edit page's unsaved-changes check ends with the page
  if (shared.view === 'feed' && v !== 'feed') teardownFeed();
  if (shared.view === 'platformer' && v !== 'platformer') stopCreate();
  if (shared.view === 'runs' && v !== 'runs') closeRuns();
  shared.view = v;
  const f = v === 'feed', pk = v === 'create' || v === 'style' || v === 'direction' || v === 'template' || v === 'setup' || v === 'puzzle' || v === 'tiles', pl = v === 'platformer', c = pk || pl, pr = v === 'player', ep = v === 'editprofile', h = v === 'home' || pr || ep;
  if (pl) {
    const fp = shared.friendPub, dr = draftId && getDrafts().find(x => x.id === draftId), pb = pubId && (getPubs().find(x => x.id === pubId) || (fp && fp.id === pubId ? fp : null));   // friendPub: a friend's level, opened from their profile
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
  if (f) buildFeed(def); else if (rv) openRuns(); else if (pl) startCreate(); else if (v === 'style') renderStyles(); else if (v === 'direction') renderDirections(); else if (v === 'puzzle') renderPuzzles(); else if (v === 'tiles') renderTiles(); else if (v === 'template') renderTemplates(def); else if (v === 'setup') renderSetup(def); else if (pk) renderPicker(); else if (pr) { renderPlayer(def); home.scrollTop = 0; } else if (ep) { renderEditProfile(); home.scrollTop = 0; } else { renderHome(); home.scrollTop = 0; }
  if (pk && v !== 'create') {                                                    // a back arrow on every picker screen, to the screen before
    const to = v === 'template' && def !== 'maze' || v === 'setup' ? 'direction' : v === 'direction' ? 'style' : v === 'template' || v === 'tiles' ? 'puzzle' : 'create';
    const bb = mk('button', 'homebtn pkback'); bb.type = 'button'; bb.setAttribute('aria-label', 'Back');
    bb.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>';     // static trusted markup
    bb.addEventListener('click', () => show(to)); createView.appendChild(bb);
  }
  if (!silent) { try { const want = f ? '#play' : rv ? '#runs' : v === 'create' ? '#create' : v === 'style' ? '#create-style' : v === 'direction' ? '#create-platformer' : v === 'puzzle' ? '#create-puzzle' : v === 'tiles' ? '#create-tiles' : v === 'template' ? (def === 'maze' ? '#create-maze' : '#create-static') : v === 'setup' ? '#setup-' + def : pr ? '#player-' + def : ep ? '#profile-edit' : pl ? (shared.curPub ? '#game-' + shared.curPub.id : shared.curDraft.id ? '#edit-' + shared.curDraft.id : '#build-' + shared.scrollMode + (curBlank ? '-blank' : '') + (curScroll === 'auto' ? '-auto' : '')) : '#home'; if (location.hash !== want) location.hash = want; } catch (e) {} }
}
export const createView = document.getElementById('create');

