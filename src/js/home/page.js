import { bgOf, bgSvg } from '../games/scenery.js';
import { shared } from '../store/state.js';
import { GAMES } from '../games/index.js';
import { ago, gico, mk } from '../feed.js';
import { gameIcon } from '../games/icons.js';
import { store, storeMode, getAccount, logOut } from '../store/store.js';
import { fetchBoards, getFriends, searchPlayers, addFriend, acceptFriend, removeFriend, isOnlineNow, retryLoad } from '../social.js';
import { openAccount } from '../account.js';
import { recordingsSection } from '../recorder.js';
import { challengesSection } from '../challenge.js';
import { applyLook, lookOf, myLook, paintAvatar, paintBadge, paintBg, premiumTag } from './looks.js';
import { FRIENDS, avatar, bestOf, fmtScore, friendTile, grad, hasPlayed, home, madeTile, rankOf, runsOf, section, tile, toast } from './helpers.js';
import { deleteDraft, deletePub, getDrafts, getPubs, sameGame } from '../store/storage.js';
import { show } from '../view.js';
import { dirOf } from '../picker.js';
import { PV, SKINS, ballArt, collectArt, enemyArt, enemySkin, skinSvg } from '../games/data.js';
import { springSvg } from '../games/platformer/interactables.js';
import { isMat, matSrc } from '../games/materials.js';
import { picOf, piecesOf, picturedSvg } from '../games/pictured/engine.js';
import { FACES, matchSvg, tidyMatch } from '../games/match/engine.js';
import { pairsSvg, pairsText, tidyPairs } from '../games/pairs/engine.js';
import { backOf as prBack } from '../games/pairs/logic.js';
import { stickersSvg, stickersText, tidyStickers } from '../games/stickers/engine.js';
import { aimText as shAim, shellSvg, tidyShell } from '../games/shell/engine.js';
import { speedOf as shSpeed } from '../games/shell/logic.js';
import { cupsSvg, things as cuThings, tidyCups } from '../games/cupcount/engine.js';
import { speedOf as cuSpeed } from '../games/cupcount/logic.js';
import { digSvg, digText, tidyDig } from '../games/digdown/engine.js';
import { bricksText as rcBricks, recallSvg, tidyRecall } from '../games/recall/engine.js';
import { paletteOf, speedOf, stackSvg, widthOf } from '../games/stack/engine.js';
import { blocksText, slingSvg, tidySling } from '../games/sling/engine.js';
import { balloonSvg, speedOf as blSpeed, tidyBalloon } from '../games/balloon/engine.js';
import { noteDropSvg, songOf, speedOf as ndSpeed, tidyNoteDrop } from '../games/notedrop/engine.js';
import { blockOf as dcBlock, catcherOf as dcCatcher, dropCatchSvg, matOf as dcMat, speedOf as dcSpeed } from '../games/dropcatch/engine.js';
import { pipesSvg, tidyPipes } from '../games/pipes/engine.js';
import { archerySvg, objectOf as arObject, speedOf as arSpeed, tidyArchery } from '../games/archery/engine.js';
import { bricksSvg, bricksText } from '../games/bricks/engine.js';
import { fruitSvg, tidyFruit } from '../games/fruitdrop/engine.js';
import { fruitOf as fdFruit, runOf as fdRun, speedOf as fdSpeed } from '../games/fruitdrop/logic.js';
import { wingSvg } from '../games/wingit/engine.js';
import { birdOf as wiBird, distOf as wiDist, speedOf as wiSpeed, texOf as wiTex } from '../games/wingit/logic.js';
import { speedOf as bkSpeed } from '../games/bricks/logic.js';
import { parkingSvg } from '../games/parking/engine.js';
import { carCount as pjCars, tidyParking } from '../games/parking/logic.js';
import { ghostsSvg, tidyGhosts } from '../games/ghosts/engine.js';
import { ghostsText, speedOf as ghSpeed } from '../games/ghosts/logic.js';
import { bgOf as sceneOf, scenesFor } from '../games/scenery.js';
import { copycatSvg, secs as ccSecs, tidyCopycat } from '../games/copycat/engine.js';
import { colourOf as tgColour, speedOf as tgSpeed, targetSvg, tidyTarget } from '../games/target/engine.js';

shared.curPub = null;                                                               // set while playing a published game
shared.curDraft = { id: null };                                                     // id stays null until the first edit, so nothing empty is saved
export const newDraftId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
export function draftThumb(dr, uid = '') {                                                        // the saved level drawn to scale
  if (dr.mode === 'pictured') return picturedSvg(dr, uid);
  if (dr.mode === 'pairs') return pairsSvg(dr, uid);                             // a Pairs game: its cards
  if (dr.mode === 'stickers') return stickersSvg(dr, uid);                       // a Sticker Spot game: its picture
  if (dr.mode === 'cupcount') return cupsSvg(dr, uid);                           // a Cup Count: its cups at the start
  if (dr.mode === 'recall') return recallSvg(dr, uid);                            // a Brick Recall game: its board with the bricks on
  if (dr.mode === 'ghosts') return ghostsSvg(dr, uid);                            // a Ghost Hunt: a ghost in the flashlight's beam
  if (dr.mode === 'digdown') return digSvg(dr, uid);                              // a Dig Down game: a hole being dug
  if (dr.mode === 'shell') return shellSvg(dr, uid);                             // a Shell Game: its cups
  if (dr.mode === 'target') return targetSvg(dr, uid);                           // a Target game: its targets
  if (dr.mode === 'fruitdrop') return fruitSvg(dr, uid);                         // a Fruit Drop game: its orchard
  if (dr.mode === 'wingit') return wingSvg(dr, uid);                            // a Wing It game: its bird and obstacles
  if (dr.mode === 'archery') return archerySvg(dr, uid);                         // an Arrow Alley game: its gallery
  if (dr.mode === 'bricks') return bricksSvg(dr, uid);                           // a Brick Buster game: its wall
  if (dr.mode === 'pipes') return pipesSvg(dr, uid);                             // a Leaky Pipes puzzle: its board, one way through
  if (dr.mode === 'parking') return parkingSvg(dr, uid);                         // a Parked In puzzle: its car park
  if (dr.mode === 'copycat') return copycatSvg(dr, uid);
  if (dr.mode === 'dropcatch') return dropCatchSvg(dr, uid);                    // a Drop Catch game: its catcher and pile
  if (dr.mode === 'notedrop') return noteDropSvg(dr, uid);                      // a Note Drop game: its lanes and keys
  if (dr.mode === 'balloon') return balloonSvg(dr, uid);                        // a Balloon Pop game: its balloons                        // a Copy Cat game: its board
  if (dr.mode === 'sling') return slingSvg(dr, uid);                             // a Sling Shot puzzle: its platform and blocks
  if (dr.mode === 'stack') return stackSvg(dr, uid);                             // a Stack game: its tower
  if (dr.mode === 'match') return matchSvg(dr, uid);                             // a Match puzzle: its board                     // a Pictured puzzle: its picture, cracked
  const W = dr.W || 800, H = dr.H || 600, gnd = Math.max(64, H * .13);
  const sc = (dr.scroll === 'manual' || dr.scroll === 'auto') && dr.mode && dr.mode !== 'static', hzm = dr.mode === 'left' || dr.mode === 'right';
  let x0 = 0, y0 = 0, vw = W, vh = H;                                            // a scrolling level is drawn whole: 3 screens long
  if (sc) { if (hzm) { vw = 3 * W; if (dr.mode === 'left') x0 = -2 * W; } else { vh = 3 * H; if (dr.mode === 'top') y0 = -2 * H; } }
  const gx = sc && hzm ? x0 : 0, gw = sc && hzm ? vw : W, gy = (sc && dr.mode === 'bottom' ? vh : H) - gnd;
  const mz = dr.mode === 'maze', used = new Set(), pid = 'pm' + uid + dr.id;
  const pat = t => { if (!isMat(t)) return PV[t] || PV.dirt; used.add(t); return `url(#${pid}${t})`; };   // a material's tile, repeated (unknown ones: a flat colour)
  let g = mz ? `<rect width="${W}" height="${H}" fill="#1b2436"/>${bgSvg(dr, 0, 0, W, H)}<rect x="40" y="40" width="640" height="640" fill="${bgOf(dr) ? 'none' : '#2a3652'}" stroke="#ffd23f" stroke-width="10"/>` : `<rect x="${x0}" y="${y0}" width="${vw}" height="${vh}" fill="url(#dk${uid}${dr.id})"/><rect x="${gx}" y="${gy}" width="${gw}" height="${gnd}" fill="${pat('dirt')}"/><rect x="${gx}" y="${gy}" width="${gw}" height="12" fill="${pat('grass')}"/>`;
  dr.level.forEach(o => {
    const x = o.fx * W, y = o.fy * H, w = o.w, h = o.h, an = o.ang ?? (o.rot || 0) * 90;
    if (o.kind === 'collectable') {
      g += `<g transform="translate(${x - o.w / 2} ${y - o.w / 2}) scale(${o.w / 28})">${collectArt(o.ctype)}</g>`;
    } else if (o.kind === 'ball') {
      g += `<g transform="translate(${x - o.w / 2} ${y - o.w / 2}) scale(${o.w / 28})">${ballArt(o.btype)}</g>`;
    } else if (o.kind === 'finish' && mz) {
      g += `<g transform="translate(${x - o.w / 2} ${y - o.h / 2}) scale(${o.w / 40} ${o.h / 40})">` + Array.from({ length: 16 }, (_, i) => `<rect x="${(i % 4) * 10}" y="${(i >> 2) * 10}" width="10" height="10" fill="${(i % 4 + (i >> 2)) % 2 ? '#1b1500' : '#fff'}"/>`).join('') + '</g>';
    } else if (o.kind === 'finish') {
      g += `<g transform="rotate(${an} ${x} ${y})"><rect x="${x - 14}" y="${y - o.h / 2}" width="4" height="${o.h}" fill="#cfd6e4"/><rect x="${x - 10}" y="${y - o.h / 2}" width="24" height="24" fill="#fff"/><rect x="${x - 10}" y="${y - o.h / 2}" width="12" height="12" fill="#1b1500"/><rect x="${x + 2}" y="${y - o.h / 2 + 12}" width="12" height="12" fill="#1b1500"/></g>`;
    } else if (o.kind === 'enemy') {
      g += `<g transform="rotate(${an} ${x} ${y}) translate(${x - 20} ${y - 20})">${enemyArt(o.type || 'walk', enemySkin(o.type || 'walk', o.skin || 0))}</g>`;
    } else if (o.kind === 'spring') {
      g += `<g transform="translate(${x} ${y}) rotate(${an})">${springSvg(-o.w / 2, -o.h / 2, o.w, o.h)}</g>`;
    } else if (o.kind === 'triangle') {
      const fl = o.flip ? -1 : 1;                                                // a flipped slope rises to the left
      g += `<g transform="rotate(${an} ${x} ${y})"><polygon points="${x - w / 2},${y + h / 2} ${x + w / 2},${y + h / 2} ${x + fl * w / 2},${y - h / 2}" fill="${pat(o.tex)}"/>`;
      if (!o.plain) g += `<line x1="${x - fl * w / 2}" y1="${y + h / 2}" x2="${x + fl * w / 2}" y2="${y - h / 2}" stroke="${pat('grass')}" stroke-width="6"/>`;
      g += '</g>';
    } else {
      g += `<g transform="rotate(${an} ${x} ${y})"><rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" fill="${o.kind === 'liquid' ? PV[o.tex] || PV.water : pat(o.tex)}"/>`;
      if (o.kind === 'floor' && !o.plain) g += `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="6" fill="${pat('grass')}"/>`;   // grass on the floor's top edge
      g += '</g>';
    }
  });
  const px = dr.player.fx * W, py = dr.player.fy * H;
  g += skinSvg(SKINS[dr.player.skin] || SKINS[0], px, py, 1, mz);   // a maze shows the top-down figure
  return `<svg viewBox="${x0} ${y0} ${vw} ${vh}" preserveAspectRatio="xMidYMid ${sc || mz ? 'meet' : 'slice'}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="dk${uid}${dr.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6ec3ff"/><stop offset="1" stop-color="#e3f6ff"/></linearGradient>${[...used].map(t => `<pattern id="${pid}${t}" patternUnits="userSpaceOnUse" width="${mz ? 40 : 32}" height="${mz ? 40 : 32}"><image href="${matSrc(t)}" width="${mz ? 40 : 32}" height="${mz ? 40 : 32}"/></pattern>`).join('')}</defs>${g}</svg>`;
}
// what kind of game a saved record is, for its tile
export const kindLabel = r => r.mode === 'ghosts' ? 'Ghost Hunt \u00b7 ' + ghSpeed(r.speed).name : r.mode === 'recall' ? 'Brick Recall \u00b7 ' + tidyRecall({ ...r }).cols + ' \u00d7 ' + tidyRecall({ ...r }).rows : r.mode === 'digdown' ? 'Dig Down \u00b7 ' + tidyDig({ ...r }).cols + ' \u00d7 ' + tidyDig({ ...r }).rows : r.mode === 'cupcount' ? 'Cup Count \u00b7 ' + cuSpeed(r.speed).name : r.mode === 'shell' ? 'Shell Game \u00b7 ' + shSpeed(r.speed).name : r.mode === 'wingit' ? 'Wing It \u00b7 ' + wiSpeed(r.speed).name : r.mode === 'fruitdrop' ? 'Fruit Drop \u00b7 ' + fdSpeed(r.speed).name : r.mode === 'stickers' ? 'Sticker Spot \u00b7 ' + stickersText(tidyStickers({ ...r })) : r.mode === 'pairs' ? 'Pairs \u00b7 ' + pairsText(tidyPairs({ ...r })) : r.mode === 'bricks' ? 'Brick Buster \u00b7 ' + bkSpeed(r.speed).name : r.mode === 'archery' ? 'Arrow Alley \u00b7 ' + arSpeed(r.speed).name : r.mode === 'parking' ? 'Parked In \u00b7 ' + tidyParking({ ...r }).cols + ' \u00d7 ' + tidyParking({ ...r }).rows : r.mode === 'pipes' ? 'Leaky Pipes \u00b7 ' + tidyPipes({ ...r }).cols + ' \u00d7 ' + tidyPipes({ ...r }).rows : r.mode === 'dropcatch' ? 'Drop Catch \u00b7 ' + dcSpeed(r.speed).name : r.mode === 'notedrop' ? 'Note Drop \u00b7 ' + ndSpeed(r.speed).name : r.mode === 'balloon' ? 'Balloon Pop \u00b7 ' + blSpeed(r.speed).name : r.mode === 'copycat' ? 'Copy Cat \u00b7 ' + tidyCopycat({ ...r }).pads + ' colours' : r.mode === 'sling' ? 'Sling Shot \u00b7 ' + tidySling({ ...r }).shots + (tidySling({ ...r }).shots === 1 ? ' shot' : ' shots') : r.mode === 'target' ? 'Target \u00b7 ' + tgSpeed(r.speed).name : r.mode === 'stack' ? 'Stack \u00b7 ' + speedOf(r.speed).name : r.mode === 'match' ? 'Match \u00b7 ' + tidyMatch({ ...r }).cols + ' \u00d7 ' + tidyMatch({ ...r }).rows : r.mode === 'pictured' ? 'Pictured \u00b7 ' + piecesOf(r.pieces) + ' pieces' : r.mode === 'maze' ? 'Maze' : 'Platformer \u00b7 ' + dirOf(r.mode).name;
// dr: its draft, when that has no changes since publishing: it gets no tile of its own, so this one has the Edit button
function pubTile(pb, dr) {
  const b = mk('button', 'tile dtile'); b.type = 'button';
  const th = mk('div', 'thumb dthumb'); th.innerHTML = draftThumb(pb, 'p');
  th.prepend(mk('span', 'badge pubd', 'Published'));
  const del = mk('span', 'ddel', '\u00d7'); del.setAttribute('role', 'button'); del.title = 'Unpublish'; del.setAttribute('aria-label', 'Unpublish this minigame');
  let armed = 0;
  del.addEventListener('click', e => {
    e.stopPropagation();
    if (armed) { deletePub(pb.id); renderHome(); return; }
    armed = setTimeout(() => { armed = 0; del.textContent = '\u00d7'; del.classList.remove('arm'); }, 2500); del.textContent = 'Unpublish?'; del.classList.add('arm');
  });
  th.appendChild(del);
  if (dr) {
    const ed = mk('span', 'dedit', 'Edit'); ed.setAttribute('role', 'button'); ed.tabIndex = 0; ed.setAttribute('aria-label', 'Edit ' + pb.name);
    const open = e => { e.preventDefault(); e.stopPropagation(); show('platformer', dr.mode, false, dr.id); };
    ed.addEventListener('click', open);
    ed.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') open(e); });
    th.appendChild(ed);
  }
  b.append(th, mk('div', 'tt', pb.name), mk('div', 'tm', kindLabel(pb) + ' \u00b7 ' + ago(pb.updated)));
  b.addEventListener('click', () => show('feed', GAMES.find(g => g.pubId === pb.id)));
  return b;
}
function draftTile(dr) {
  const b = mk('button', 'tile dtile'); b.type = 'button';
  const th = mk('div', 'thumb dthumb'); th.innerHTML = draftThumb(dr);           // built from numbers we saved ourselves
  const del = mk('span', 'ddel', '\u00d7'); del.setAttribute('role', 'button'); del.title = 'Delete this creation'; del.setAttribute('aria-label', 'Delete this creation');
  let armed = 0;
  del.addEventListener('click', e => {                                           // two taps to delete: the first one asks
    e.stopPropagation();
    if (armed) { deleteDraft(dr.id); renderHome(); return; }
    armed = setTimeout(() => { armed = 0; del.textContent = '\u00d7'; del.classList.remove('arm'); }, 2500); del.textContent = 'Delete?'; del.classList.add('arm');
  });
  th.prepend(mk('span', 'badge wip', 'In progress'));
  th.appendChild(del);
  const n = dr.level.length;
  b.append(th, mk('div', 'tt', kindLabel(dr)), mk('div', 'tm', (dr.mode === 'ghosts' ? ghostsText(tidyGhosts({ ...dr }).level.length) + ', ' + scenesFor('ghosts').find(b => b.id === sceneOf(dr)).label.toLowerCase() : dr.mode === 'recall' ? rcBricks(tidyRecall({ ...dr })) : dr.mode === 'digdown' ? digText(tidyDig({ ...dr })) : dr.mode === 'cupcount' ? tidyCups({ ...dr }).cups + ' cups of ' + cuThings(tidyCups({ ...dr }), tidyCups({ ...dr }).each) + ', ' + tidyCups({ ...dr }).jumps + ' jumps' : dr.mode === 'shell' ? tidyShell({ ...dr }).cups + ' cups, ' + tidyShell({ ...dr }).rounds + ' rounds, ' + shAim(tidyShell({ ...dr })).slice(4) : dr.mode === 'wingit' ? wiBird(dr.bird).name + ', ' + wiTex(dr.tex).name.toLowerCase() + ', ' + wiDist(dr.dist).name.toLowerCase() : dr.mode === 'fruitdrop' ? tidyFruit({ ...dr }).count + ' ' + fdFruit(dr.good).many + ', ' + fdRun(dr.run).name.toLowerCase() + ' runner' : dr.mode === 'pairs' ? prBack(dr.back).name + ' card back' : dr.mode === 'bricks' ? bricksText(dr) + ', ' + (dr.balls > 1 ? +dr.balls + ' balls' : '1 ball') : dr.mode === 'archery' ? tgColour(tidyArchery({ ...dr }).good).name + ', avoid ' + arObject(tidyArchery({ ...dr }).bad0).name.toLowerCase() + (tidyArchery({ ...dr }).objs > 1 ? ' + ' + (tidyArchery({ ...dr }).objs - 1) : '') : dr.mode === 'parking' ? pjCars(tidyParking({ ...dr })) + ' parked' + (dr.par ? ', ' + (+dr.par) + (+dr.par === 1 ? ' move' : ' moves') : '') : dr.mode === 'pipes' ? 'Water after ' + tidyPipes({ ...dr }).wait + ' s' : dr.mode === 'dropcatch' ? dcMat(dr.mat).name + ' blocks, ' + dcBlock(dr.size).name.toLowerCase() + ', ' + dcCatcher(dr.catcher).name.toLowerCase() + ' catcher' : dr.mode === 'notedrop' ? songOf(dr.song).name + ', ' + tidyNoteDrop({ ...dr }).lanes + ' colours' : dr.mode === 'balloon' ? tgColour(tidyBalloon({ ...dr }).good).name + ', ' + tidyBalloon({ ...dr }).colors + ' colours' : dr.mode === 'copycat' ? ccSecs(tidyCopycat({ ...dr }).wait) + ' to tap, ' + ccSecs(tidyCopycat({ ...dr }).flash) + ' flashes' : dr.mode === 'sling' ? blocksText(dr) : dr.mode === 'target' ? tgColour(tidyTarget({ ...dr }).good).name + ', ' + tidyTarget({ ...dr }).bad + ' wrong' : dr.mode === 'stack' ? widthOf(dr.width).name + ', ' + paletteOf(dr.colors).name.toLowerCase() : dr.mode === 'pictured' || dr.mode === 'stickers' ? picOf(dr.pic).name : dr.mode === 'match' ? tidyMatch({ ...dr }).faces + ' faces, ' + FACES.find(f => f.id === tidyMatch({ ...dr }).goal).name.toLowerCase() : n + (n === 1 ? ' object' : ' objects')) + ' \u00b7 ' + ago(dr.updated)));
  b.addEventListener('click', () => show('platformer', dr.mode, false, dr.id));
  return b;
}
function profileCard(played, online, acct) {
  const ranks = GAMES.map(rankOf).filter(r => r != null);
  const prof = mk('div', 'prof'), top = mk('div', 'ptop'), info = mk('div', 'pinfo'), stats = mk('div', 'pstats');
  const name = acct ? acct.username : online ? 'Guest' : 'Player';
  const h1 = mk('h1', null, name); if (acct && acct.premium === true) h1.appendChild(premiumTag());   // the Premium tag (looks.js)
  info.append(h1, mk('p', null, acct ? 'Logged in as ' + acct.email
    : online ? 'Playing as a guest \u00b7 log in or sign up to keep your games on every device, join the leaderboards and add friends'
    : 'Your profile \u00b7 scores are saved on this device'));
  if (online) {                                    // accounts need the server
    const btns = mk('div', 'pbtns');
    if (acct) {
      const plan = mk('button', 'pbtn' + (acct.premium ? '' : ' main'), acct.premium ? 'Your plan' : 'Get Premium'); plan.type = 'button';
      plan.addEventListener('click', () => show('plans')); btns.appendChild(plan);
      const edit = mk('button', 'pbtn', 'Edit'), out = mk('button', 'pbtn', 'Log out'); edit.type = out.type = 'button';
      edit.addEventListener('click', () => show('editprofile'));
      out.addEventListener('click', () => { out.disabled = true; out.textContent = 'Logging out\u2026'; logOut(); });
      btns.append(edit, out);
    } else {
      const li = mk('button', 'pbtn main', 'Log in'), su = mk('button', 'pbtn', 'Sign up'); li.type = su.type = 'button';
      li.addEventListener('click', () => openAccount('login')); su.addEventListener('click', () => openAccount('signup'));
      btns.append(li, su);
    }
    info.appendChild(btns);
  }
  const av = mk('div', 'pav', name[0].toUpperCase());
  if (acct) { av.style.background = acct.color; av.style.color = '#fff'; paintAvatar(av, acct.avatar); }   // the profile picture (Premium)
  top.append(av, info);
  [[played.length, 'Games tried'], [GAMES.reduce((a, d) => a + runsOf(d), 0), 'Total runs'],
   [ranks.filter(r => r <= 5).length, 'Top-5 spots'], [ranks.filter(r => r === 1).length, '1st-place spots']].forEach(([v, t]) => {
    const s = mk('div', 'pst'); s.append(mk('b', null, v), mk('span', null, t)); stats.appendChild(s);
  });
  prof.append(top, stats);
  applyLook(prof, av, myLook());                    // background and badge chosen on the Edit profile page
  return prof;
}

function scoresSection(played) {
  const sc = mk('section', 'hsec'), sl = mk('div', 'slist');
  sc.appendChild(mk('div', 'hrowhead')).appendChild(mk('h2', null, 'Your scores'));
  if (!played.length) sl.appendChild(mk('div', 'sempty', 'Nothing played yet. Hit Start playing to begin.'));
  played.forEach(d => {
    const row = mk('button', 'srow'); row.type = 'button';
    const th = mk('div', 'sth'); th.innerHTML = gameIcon(d); th.style.background = grad(d);
    const nm = mk('div', 'sname'), n = runsOf(d), rk = rankOf(d), right = mk('div', 'sscore');
    nm.append(mk('b', null, d.name), mk('small', null, n + (n === 1 ? ' run' : ' runs')));
    right.append(mk('b', null, bestOf(d) == null ? '\u2014' : fmtScore(d, bestOf(d))),
      mk('small', rk && rk <= 5 ? 'top' : '', rk ? (rk === 1 ? '1st place' : 'Rank #' + rk) : 'No score yet'));
    row.append(th, nm, right);
    row.addEventListener('click', () => show('feed', d));
    sl.appendChild(row);
  });
  sc.appendChild(sl);
  return sc;
}

function sampleFriendsSection() {                  // without a server: placeholder friends
  const fs = mk('section', 'hsec'), fl = mk('div', 'flist'), fh = mk('h2', null, 'Friends');
  fh.appendChild(mk('small', 'hnote', 'Sample friends'));
  fs.appendChild(mk('div', 'hrowhead')).appendChild(fh);
  FRIENDS.forEach(f => {
    const card = mk('div', 'fcard'), nm = mk('div', 'fname');
    const status = f.st === 'playing' ? mk('small', 'live', 'Playing ' + f.g) : mk('small', null, f.st === 'online' ? 'Online' : 'Offline \u00b7 ' + f.ago);
    nm.append(mk('b', null, f.n), status);
    card.append(avatar(f, 'fav ' + f.st), nm); fl.appendChild(card);
  });
  fs.appendChild(fl);
  return fs;
}

function guestFriendsSection() {
  const fs = mk('section', 'hsec');
  fs.appendChild(mk('div', 'hrowhead')).appendChild(mk('h2', null, 'Friends'));
  const box = mk('div', 'sempty fprompt'), b = mk('button', 'pbtn main', 'Log in or sign up'); b.type = 'button';
  b.addEventListener('click', () => openAccount('signup'));
  box.append(mk('p', null, 'Log in or sign up to find other players, add friends and compare scores.'), b);
  fs.appendChild(box);
  return fs;
}

// real friends: search, requests, friend list. onFriends(list) runs each time the list loads.
function friendsSection(onFriends) {
  // one row of cards that scrolls sideways (requests, friends, requests you sent); while searching it shows the results
  const fs = mk('section', 'hsec'), head = mk('div', 'hrowhead'), arrows = mk('div', 'arrows'), row = mk('div', 'flist');
  const box = mk('div', 'fsearch'), input = mk('input');
  input.type = 'search'; input.placeholder = 'Find players by username'; input.autocomplete = 'off'; input.maxLength = 20;
  input.setAttribute('aria-label', 'Find players by username');
  box.appendChild(input);
  const l = mk('button', null, '\u2039'), r = mk('button', null, '\u203a');
  l.type = r.type = 'button'; l.setAttribute('aria-label', 'Scroll left'); r.setAttribute('aria-label', 'Scroll right');
  l.addEventListener('click', () => row.scrollBy({ left: -row.clientWidth * .8, behavior: 'smooth' }));
  r.addEventListener('click', () => row.scrollBy({ left: row.clientWidth * .8, behavior: 'smooth' }));
  arrows.append(l, r);
  head.append(mk('h2', null, 'Friends'), box, arrows);
  fs.append(head, row);
  let mine = [mk('div', 'sempty', 'Loading friends\u2026')], found = null;   // found: search results, or null when not searching
  const draw = () => { row.replaceChildren(...(found || mine)); row.scrollLeft = 0; };
  draw();

  const btn = (label, cls, fn, confirm) => {     // confirm: label for a second tap before acting
    const b = mk('button', 'fbtn' + (cls ? ' ' + cls : ''), label); b.type = 'button';
    if (!fn) { b.disabled = true; return b; }
    let armed = 0;
    b.addEventListener('click', async e => {
      e.stopPropagation();
      if (confirm && !armed) { armed = setTimeout(() => { armed = 0; b.textContent = label; }, 2500); b.textContent = confirm; return; }
      clearTimeout(armed); b.disabled = true;
      try { await fn(); } catch (ex) { toast(ex.status ? ex.message : 'Can\u2019t reach the server'); b.disabled = false; b.textContent = label; armed = 0; }
    });
    return b;
  };
  const status = p => isOnlineNow(p.lastSeen) ? mk('small', 'live', 'Online') : mk('small', null, 'Seen ' + ago(p.lastSeen));
  const card = (p, sub, ...btns) => {
    const c = mk('div', 'fcard'), nm = mk('div', 'fname'), acts = mk('div', 'facts');
    nm.append(mk('b', null, p.username)); if (p.premium === true) nm.appendChild(premiumTag(true));   // the Premium tag (looks.js)
    nm.append(sub); acts.append(...btns);
    const av = avatar({ n: p.username, c: p.color }, 'fav ' + (isOnlineNow(p.lastSeen) ? 'online' : 'offline'));
    const look = lookOf(p.look, p.premium === true);          // their card background and badge, as on their profile
    paintBg(c, look.bg); paintBadge(av, look.badge); paintAvatar(av, p.avatar);
    c.append(av, nm, acts);
    return c;
  };
  // a friend's card opens their profile: a real link (#player-<name>, handled by the hash router) laid over the whole
  // card, so it works however the browser treats clicks on a plain div (a tap there did nothing in Brave); the card's
  // buttons sit above it and still work on their own
  const link = (c, p) => {
    const a = mk('a', 'flink'); a.href = '#player-' + encodeURIComponent(p.username); a.setAttribute('aria-label', 'Open ' + p.username + '\u2019s profile');
    c.classList.add('link'); c.prepend(a);
    return c;
  };
  async function load() {
    let d;
    try { d = await getFriends(); } catch (e) { mine = [mk('div', 'sempty', 'Couldn\u2019t load your friends right now. Trying again\u2026')]; if (!found) draw(); retryLoad(e, row, load); return; }
    mine = [
      ...d.incoming.map(p => card(p, mk('small', 'ask', 'Wants to be friends'),
        btn('Accept', '', async () => { await acceptFriend(p.username); toast('You and ' + p.username + ' are now friends'); refresh(); }),
        btn('Decline', 'ghost', async () => { await removeFriend(p.username); refresh(); }))),
      ...d.friends.map(p => link(card(p, status(p), btn('Remove', 'ghost', async () => { await removeFriend(p.username); refresh(); }, 'Remove?')), p)),
      ...d.outgoing.map(p => card(p, mk('small', null, 'Request sent'),
        btn('Cancel', 'ghost', async () => { await removeFriend(p.username); refresh(); }))),
    ];
    if (!d.friends.length) mine.push(mk('div', 'sempty', 'No friends yet. Search for players above to send a request.'));
    if (!found) draw();
    onFriends(d.friends, d.incoming);
  }

  let timer = 0, seq = 0;
  async function search() {
    const text = input.value.trim(), my = ++seq;
    if (text.length < 2) { if (found) { found = null; draw(); } return; }
    let list;
    try { list = await searchPlayers(text); } catch (e) { if (my === seq) { found = [mk('div', 'sempty', e.status ? e.message : 'Can\u2019t reach the server')]; draw(); } return; }
    if (my !== seq) return;                         // a newer search is on its way
    if (!list.length) { found = [mk('div', 'sempty', 'No players found')]; draw(); return; }
    found = list.map(p => (p.relation === 'friends' ? c => link(c, p) : c => c)(card(p, status(p),
      p.relation === 'friends' ? btn('Friends', 'ghost') : p.relation === 'pending-out' ? btn('Requested', 'ghost')
      : p.relation === 'pending-in' ? btn('Accept', '', async () => { await acceptFriend(p.username); toast('You and ' + p.username + ' are now friends'); refresh(); })
      : btn('Add friend', '', async () => { await addFriend(p.username); toast('Friend request sent to ' + p.username); refresh(); }))));
    draw();
  }
  const refresh = () => { load(); search(); };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(search, 300); });
  input.addEventListener('keydown', e => e.stopPropagation());   // typing a space must not start a game
  load();
  return fs;
}

const homeTabs = {};
// scroll arrows in a section's header for its sideways row (Your scores and Your videos are rows of cards under their tabs)
function withArrows(sec, rowSel) {
  const head = sec.querySelector('.hrowhead'), row = sec.querySelector(rowSel);
  if (!head || !row) return sec;
  const arrows = mk('div', 'arrows'), l = mk('button', null, '\u2039'), r = mk('button', null, '\u203a');
  l.type = r.type = 'button'; l.setAttribute('aria-label', 'Scroll left'); r.setAttribute('aria-label', 'Scroll right');
  l.addEventListener('click', () => row.scrollBy({ left: -row.clientWidth * .8, behavior: 'smooth' }));
  r.addEventListener('click', () => row.scrollBy({ left: row.clientWidth * .8, behavior: 'smooth' }));
  arrows.append(l, r); head.appendChild(arrows);
  return sec;
}                               // the tab last open in each of the home page's tabbed sections

// a section under a tab: its title goes (the tab names it), its note (such as "1 of 3") and scroll arrows stay
function bare(sec) {
  const head = sec.querySelector('.hrowhead'), h2 = head.querySelector('h2');
  [...h2.childNodes].forEach(n => { if (n.nodeType === 3) n.remove(); });   // h2 stays: some sections write their note into it later
  head.classList.add('slim');
  return sec;
}

// one section with tabs in place of several: tabs is [{id, label, el}]; key names it (its open tab is remembered),
// label is for screen readers. Returns it with count(id, n, what) for a number on a tab.
function tabbedSection(key, label, tabs) {
  const sec = mk('section', 'hsec htabs tabs-' + key), bar = mk('div', 'tabbar'), panels = mk('div', 'tabpanels');
  bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', label);
  const counts = {};
  const btns = tabs.map((t, i) => {
    const b = mk('button', 'tab'), c = mk('span', 'tcount'); b.type = 'button'; b.id = 'htab-' + t.id;
    c.hidden = true; counts[t.id] = c;
    b.append(mk('span', null, t.label), c);
    b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'hpanel-' + t.id);
    t.el.id = 'hpanel-' + t.id; t.el.classList.add('tabpanel');
    t.el.setAttribute('role', 'tabpanel'); t.el.setAttribute('aria-labelledby', b.id);
    b.addEventListener('click', () => pick(t.id));
    b.addEventListener('keydown', e => {          // arrow keys move between the tabs
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      const n = (i + d + tabs.length) % tabs.length;
      pick(tabs[n].id); btns[n].focus();
    });
    bar.appendChild(b); panels.appendChild(t.el);
    return b;
  });
  function pick(id) {
    if (!tabs.some(t => t.id === id)) id = tabs[0].id;
    homeTabs[key] = id;
    tabs.forEach((t, i) => {
      const on = t.id === id;
      btns[i].classList.toggle('on', on); btns[i].setAttribute('aria-selected', String(on)); btns[i].tabIndex = on ? 0 : -1;
      t.el.hidden = !on;
    });
  }
  pick(homeTabs[key]);
  sec.append(bar, panels);
  sec.count = (id, n, what) => { const c = counts[id]; c.textContent = n; c.hidden = !n; c.setAttribute('aria-label', n + ' ' + what); };
  return sec;
}

export function renderHome() {
  home.textContent = '';
  const wrap = mk('div', 'hwrap');
  const online = storeMode() === 'server', acct = getAccount();
  const played = GAMES.filter(hasPlayed).sort((a, b) => (store.get('last:' + b.name) || 0) - (store.get('last:' + a.name) || 0));

  const prof = profileCard(played, online, acct);
  wrap.appendChild(prof);

  // Your games, your recorded runs and your scores share one section with tabs
  const pubs = getPubs(), drafts = getDrafts();
  const clean = new Map(pubs.map(pb => [pb.id, drafts.find(dr => dr.id === pb.id && sameGame(dr, pb))]));   // published and not changed since: not in progress
  const mine = [...pubs.map(pb => ({ t: pb.updated, el: pubTile(pb, clean.get(pb.id)) })), ...drafts.filter(dr => !clean.get(dr.id)).map(dr => ({ t: dr.updated, el: draftTile(dr) }))].sort((x, y) => y.t - x.t);
  const games = mine.length ? bare(section('Your games', mine.map(m => m.el)))
    : mk('div', 'sempty', 'Nothing here yet. Hit Start creating and your levels are saved here as you build.');
  const sc = mk('div');                            // redrawn once the server's ranks arrive
  sc.appendChild(withArrows(bare(scoresSection(played)), '.slist'));
  const ownTabs = [{ id: 'games', label: 'Your games', el: games }];
  if (online) {                                    // recorded runs need the server; friends see them on your profile
    let runs;
    if (acct) runs = withArrows(bare(recordingsSection()), '.rlist');
    else {
      runs = mk('div', 'sempty fprompt');
      const b = mk('button', 'pbtn main', 'Log in or sign up'); b.type = 'button';
      b.addEventListener('click', () => openAccount('signup'));
      runs.append(mk('p', null, 'Log in or sign up to film your runs with Recorded play and keep them on your profile.'), b);
    }
    ownTabs.push({ id: 'runs', label: 'Your videos', el: runs });
  }
  ownTabs.push({ id: 'scores', label: 'Your scores', el: sc });
  wrap.appendChild(tabbedSection('own', 'Your games, runs and scores', ownTabs));

  // Friends, Recently played and Games friends have played share one section with tabs
  const recent = played.length ? bare(section('Recently played', played.slice(0, 6).map(tile)))
    : mk('div', 'sempty', 'Nothing played yet. Hit Start playing to begin.');
  const friendGames = mk('div');                   // "Games friends have played", filled once friends load
  let friendsEl, tabs;
  if (!online) {
    friendsEl = sampleFriendsSection();
    const theirs = [];                             // each sample friend's two best-ranked games
    FRIENDS.forEach(f => GAMES.map(d => { const i = d.board.findIndex(e => e.n === f.n); return i < 0 ? null : { d, s: d.board[i].s, i }; })
      .filter(Boolean).sort((a, b) => a.i - b.i).slice(0, 2).forEach(x => theirs.push(friendTile(x.d, f, x.s))));
    friendGames.appendChild(bare(section('Games friends have played', theirs, 'Sample scores')));
  } else if (!acct) {
    friendsEl = guestFriendsSection();
    friendGames.appendChild(mk('div', 'sempty', 'Log in or sign up to see the games your friends play.'));
  } else {
    friendGames.appendChild(mk('div', 'sempty', 'Loading\u2026'));
    friendsEl = friendsSection((friends, incoming) => {
      const theirs = [];
      friends.forEach(f => GAMES.filter(d => typeof f.scores[d.key || d.name] === 'number').slice(0, 2)
        .forEach(d => theirs.push(friendTile(d, { n: f.username, c: f.color }, f.scores[d.key || d.name]))));
      friendGames.textContent = '';
      friendGames.appendChild(theirs.length ? bare(section('Games friends have played', theirs))
        : mk('div', 'sempty', friends.length ? 'None of your friends have played yet.' : 'Add friends to see the games they play.'));
      tabs.count('friends', incoming.length, incoming.length === 1 ? 'friend request' : 'friend requests');      // requests wait in the Friends tab: show how many
    });
  }
  // Challenges (challenge.js): friends' scores to beat and the ones you sent. Accounts in server mode
  let chEl = null;
  if (online && acct) chEl = bare(challengesSection(n => tabs.count('challenges', n, n === 1 ? 'challenge to play' : 'challenges to play')));
  else if (online) {
    chEl = mk('div', 'sempty fprompt');
    const b = mk('button', 'pbtn main', 'Log in or sign up'); b.type = 'button';
    b.addEventListener('click', () => openAccount('signup'));
    chEl.append(mk('p', null, 'Log in or sign up to challenge your friends to beat your scores.'), b);
  }
  if (shared.homeTab) { homeTabs.social = shared.homeTab; shared.homeTab = null; }   // a tab asked for (challenge.js openTab)
  tabs = tabbedSection('social', 'Friends and games', [
    { id: 'friends', label: 'Friends', el: bare(friendsEl) },
    ...(chEl ? [{ id: 'challenges', label: 'Challenges', el: chEl }] : []),
    { id: 'recent', label: 'Recently played', el: recent },
    { id: 'theirs', label: 'Friends played', el: friendGames },
  ]);
  wrap.appendChild(tabs);
  if (!online) wrap.appendChild(section('Games friends created', GAMES.filter(d => d.seeded && FRIENDS.some(f => f.n === d.by)).map(madeTile), 'Sample friends'));
  home.appendChild(wrap);

  const bar = mk('div', 'startbar'), start = mk('button', 'startbtn', ''); start.innerHTML = gico('play') + '<span>Start playing</span>'; start.type = 'button';
  start.addEventListener('click', () => show('feed', null));
  const make = mk('button', 'createbtn', 'Start creating'); make.type = 'button';
  make.addEventListener('click', () => show('create'));
  if (online) {                                    // Watch runs: friends' and public recorded runs, between the two
    const watch = mk('button', 'createbtn watchbtn'); watch.type = 'button';
    watch.innerHTML = '<svg viewBox="0 0 24 24"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg><span>Watch runs</span>';   // static trusted markup
    watch.addEventListener('click', () => show('runs'));
    bar.append(start, watch, make);
  } else bar.append(start, make);
  home.classList.toggle('sb3', online);
  home.appendChild(bar);

  // real ranks come from the server: redraw the profile and scores once they arrive
  if (online) fetchBoards(GAMES.map(d => d.key || d.name)).then(changed => {
    if (!changed || !wrap.isConnected) return;
    prof.replaceWith(profileCard(played, online, acct));
    sc.replaceChildren(withArrows(bare(scoresSection(played)), '.slist'));
  });
}
