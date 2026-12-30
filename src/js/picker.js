import { shared } from './store/state.js';
import { mk } from './feed.js';
import { createView, show } from './view.js';
import { SKINS, skinSvg } from './games/data.js';
import { matSrc } from './games/materials.js';
import { picturedSvg } from './games/pictured/engine.js';
import { pairsSvg } from './games/pairs/engine.js';
import { stickersSvg } from './games/stickers/engine.js';
import { shellSvg } from './games/shell/engine.js';
import { cupsSvg } from './games/cupcount/engine.js';
import { digSvg } from './games/digdown/engine.js';
import { recallSvg } from './games/recall/engine.js';
import { template as brickTemplate } from './games/recall/logic.js';
import { ghostsSvg } from './games/ghosts/engine.js';
import { matchSvg } from './games/match/engine.js';
import { stackSvg as stackThumb } from './games/stack/engine.js';
import { targetSvg as targetThumb } from './games/target/engine.js';
import { balloonSvg } from './games/balloon/engine.js';
import { noteDropSvg } from './games/notedrop/engine.js';
import { dropCatchSvg } from './games/dropcatch/engine.js';
import { PRESETS, slingSvg } from './games/sling/engine.js';
import { parkingSvg } from './games/parking/engine.js';
import { layoutRec } from './games/parking/logic.js';
import { pipesSvg } from './games/pipes/engine.js';
import { archerySvg } from './games/archery/engine.js';
import { bricksSvg } from './games/bricks/engine.js';
import { fruitSvg } from './games/fruitdrop/engine.js';
import { wingSvg } from './games/wingit/engine.js';
import { layoutLevel } from './games/bricks/logic.js';
import { copycatSvg } from './games/copycat/engine.js';

/* -------------------------------------- create page: pick a game type */
const tiles = uid => `<pattern id="pkD${uid}" patternUnits="userSpaceOnUse" width="12" height="12"><image href="${matSrc('dirt')}" width="12" height="12"/></pattern>` +
  `<pattern id="pkG${uid}" patternUnits="userSpaceOnUse" width="8" height="8"><image href="${matSrc('grass')}" width="8" height="8"/></pattern>`;
const cartoonSky = uid => `<defs><linearGradient id="pkSky${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6ec3ff"/><stop offset="1" stop-color="#e3f6ff"/></linearGradient>${tiles(uid)}</defs>
      <rect width="240" height="180" fill="url(#pkSky${uid})"/>
      <g fill="#fff" opacity=".85"><ellipse cx="50" cy="32" rx="24" ry="9"/><ellipse cx="68" cy="26" rx="16" ry="8"/><ellipse cx="180" cy="22" rx="26" ry="9"/><ellipse cx="198" cy="17" rx="15" ry="7"/></g>
      <rect y="152" width="240" height="28" fill="url(#pkD${uid})"/><rect y="148" width="240" height="6" fill="url(#pkG${uid})"/>`;
const ledge = (uid, x, y) => `<rect x="${x}" y="${y}" width="62" height="10" fill="url(#pkD${uid})"/><rect x="${x}" y="${y - 3}" width="62" height="4" fill="url(#pkG${uid})"/>`;
// Cartoon platformer preview: the game's own dirt and grass tiles and the default (Kid) sprite
const platformerSvg = (uid, overlay = '') => `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      ${cartoonSky(uid)}${ledge(uid, 24, 120)}${ledge(uid, 96, 90)}${ledge(uid, 160, 60)}
      ${skinSvg(SKINS[0], 124, 87 - 24 * 1.2, 1.2)}${overlay}</svg>`;
const KINDS = [
  { id: 'platformer', name: 'Platformer', desc: 'Run, jump and climb across platforms.', on: true, next: 'direction', get svg() { return platformerSvg('K'); } },
  { id: 'puzzle', name: 'Puzzle', desc: 'Mazes, matching and more.', on: true, next: 'puzzle', get svg() { return parkingSvg(layoutRec('starter'), 'pkK'); } },
  { id: 'memory', name: 'Memory', desc: 'Remember what goes where.', on: true, next: 'memory', get svg() { return pairsSvg(pairsOf('frog', 'star', 'rocket'), 'pkK'); } },
  { id: 'reflex', name: 'Reflex', desc: 'Tap fast, react faster.', on: true, next: 'reflex',
    svg: `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <rect width="240" height="180" fill="#2ecc71"/>
      <circle cx="120" cy="90" r="58" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="5"/>
      <circle cx="120" cy="90" r="40" fill="#fff"/>
      <text x="120" y="99" text-anchor="middle" font-size="26" font-weight="900" fill="#06220f">TAP!</text>
      <circle cx="34" cy="38" r="12" fill="#ff6b6b"/><circle cx="204" cy="140" r="14" fill="#ffd23f"/><circle cx="200" cy="34" r="10" fill="#5b6bd0"/><circle cx="40" cy="146" r="9" fill="#e0457b"/></svg>` }
];
/* ---------------------------------------- create page: pick a puzzle type */
const pzSvg = (a, b, inner) => `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="pz${a.slice(1)}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="240" height="180" fill="url(#pz${a.slice(1)})"/>${inner}</svg>`;
const PUZZLES = [
  { id: 'maze', name: 'Maze', desc: 'Find the way out.',
    svg: () => mazeSvg('pzM', true) },
  { id: 'match', name: 'Match', desc: 'Tap the squares until every one shows the same colour.',
    svg: () => matchSvg({ cols: 4, rows: 4, faces: 3 }, 'pk') },
  { id: 'sling', name: 'Sling Shot', desc: 'Pull back the slingshot and knock every block off the platform.',
    svg: () => slingSvg({ level: PRESETS[1].cells().map(([c, r]) => ({ kind: 'block', c, r })) }, 'pk') },
  { id: 'parking', name: 'Parked In', desc: 'Slide the parked cars out of the way so yours can drive out.',
    svg: () => parkingSvg(layoutRec('starter'), 'pk') },
  { id: 'pipes', name: 'Leaky Pipes', desc: 'Join the scattered pipes from the entrance to the exit before the water leaks out.',
    svg: () => pipesSvg({ cols: 5, rows: 4, ens: 'left', eni: 1, exs: 'right', exi: 2, level: [[2, 1], [1, 3]].map(([c, r]) => ({ kind: 'block', c, r })) }, 'pk') }
];
/* ---------------------------------------- create page: pick a memory type */
const pairsOf = (...ids) => ({ back: 'lattice', level: ids.map(s => ({ kind: 'pair', s })) });   // the Pairs card art
const MEMORIES = [
  { id: 'pairs', name: 'Pairs', desc: 'Turn over the cards, remember where they are and find every pair.', svg: () => pairsSvg(pairsOf('fox', 'star', 'frog', 'rocket', 'cupcake', 'gem'), 'pk') },
  { id: 'stickers', name: 'Sticker Spot', desc: 'Look at the stickers for 5 seconds, then put each one back where it was.',
    svg: () => stickersSvg({ pic: 'park', level: [['fox', .3, .74], ['sun', .8, .16], ['rocket', .47, .22], ['cupcake', .72, .72]].map(([s, x, y]) => ({ kind: 'sticker', s, x, y })) }, 'pk') },
  { id: 'shell', name: 'Shell Game', desc: 'Watch the cups shuffle, then pick the one hiding the right object.', svg: () => shellSvg({ good: 'star' }, 'pk') },
  { id: 'cupcount', name: 'Cup Count', desc: 'Watch the objects jump from cup to cup, then say how many are in each.', svg: () => cupsSvg({ tex: 'brick' }, 'pk') },
  { id: 'digdown', name: 'Dig Down', desc: 'See what\u2019s buried, then dig up the treasure from memory and stay clear of the bombs.', svg: () => digSvg({}, 'pk') },
  { id: 'recall', name: 'Brick Recall', desc: 'Remember how the bricks are stacked, then put the scattered pieces back together.', svg: () => recallSvg(brickTemplate('castle'), 'pk') },
  { id: 'ghosts', name: 'Ghost Hunt', desc: 'Watch the ghosts, then catch them in the dark with a flashlight before time runs out.', svg: () => ghostsSvg({ mode: 'ghosts' }, 'pk') },
  { id: 'copycat', name: 'Copy Cat', desc: 'Watch the colours light up, then tap them back in the same order.',
    svg: () => copycatSvg({}, 'pk') },
  { id: 'pictured', name: 'Pictured', desc: 'Break a picture apart and put it back together.',
    svg: () => picturedSvg({ pic: 'farm', pieces: 7 }) }
];
/* ---------------------------------------- create page: pick a reflex type */
const REFLEXES = [
  { id: 'stack', name: 'Stack', desc: 'Drop each block right on top of the last.', svg: () => stackThumb({}, 'pk') },
  { id: 'target', name: 'Target', desc: 'Tap the right targets before they vanish. Wrong ones are a strike.', svg: () => targetThumb({}, 'pk') },
  { id: 'balloon', name: 'Balloon Pop', desc: 'Pop the right balloons before they float away. Wrong ones are a strike.', svg: () => balloonSvg({}, 'pk') },
  { id: 'fruitdrop', name: 'Fruit Drop', desc: 'Run left and right to catch the right fruit in your basket. Wrong ones and dropped ones cost you points.', svg: () => fruitSvg({}, 'pk') },
  { id: 'wingit', name: 'Wing It', desc: 'Tap to flap a bird through the openings. It gets faster with every one you clear.', svg: () => wingSvg({}, 'pk') },
  { id: 'archery', name: 'Arrow Alley', desc: 'Shoot the moving targets with a bow and arrow. Hit the wrong thing and it\u2019s a strike.', svg: () => archerySvg({}, 'pk') },
  { id: 'bricks', name: 'Brick Buster', desc: 'Bounce the ball off your paddle to smash a wall of bricks. Don\u2019t let it fall.', svg: () => bricksSvg({ level: layoutLevel('rainbow', 'medium') }, 'pk') },
  { id: 'dropcatch', name: 'Drop Catch', desc: 'Catch the falling blocks in your box and pile them up without the pile toppling.', svg: () => dropCatchSvg({}, 'pk') },
  { id: 'notedrop', name: 'Note Drop', desc: 'Tap the falling notes on their coloured keys, and hold the long ones, to play a song.', svg: () => noteDropSvg({}, 'pk') }
];
// a page of game types to build: a card each, opening its creator (Maze: its template screen)
function typePage(title, sub, list) {
  createView.textContent = ''; createView.scrollTop = 0;
  const wrap = mk('div', 'pk'), grid = mk('div', 'pkgrid');
  wrap.append(mk('h1', null, title), mk('p', null, sub));
  list.forEach(t => {
    const b = mk('button', 'gcard'), img = mk('div', 'gimg'), info = mk('div', 'ginfo'); b.type = 'button'; img.innerHTML = t.svg();   // static, trusted markup
    info.append(mk('b', null, t.name), mk('small', null, t.desc)); b.append(img, info);
    b.addEventListener('click', () => t.id === 'maze' ? show('template', 'maze') : show(t.id, t.id)); grid.appendChild(b);
  });
  wrap.appendChild(grid); createView.appendChild(wrap);
}
export const renderReflexes = () => typePage('What kind of reflex game?', 'Pick a type of reflex game to build.', REFLEXES);
export const renderMemories = () => typePage('What kind of memory game?', 'Pick a type of memory game to build.', MEMORIES);
export const renderPuzzles = () => typePage('What kind of puzzle?', 'Pick a type of puzzle to build.', PUZZLES);
export function renderPicker() {
  createView.textContent = ''; createView.scrollTop = 0;
  const wrap = mk('div', 'pk'), grid = mk('div', 'pkgrid');
  wrap.append(mk('h1', null, 'What do you want to create?'), mk('p', null, 'Pick a type of game to start building.'));
  KINDS.forEach(k => {
    const b = mk('button', 'gcard' + (k.on ? '' : ' off')); b.type = 'button';
    const img = mk('div', 'gimg'); img.innerHTML = k.svg;           // static, trusted markup
    const info = mk('div', 'ginfo'); info.append(mk('b', null, k.name), mk('small', null, k.desc));
    b.append(img, info);
    if (k.on) b.addEventListener('click', () => show(k.next || 'direction'));
    else { b.disabled = true; b.setAttribute('aria-label', k.name + ' (coming soon)'); b.appendChild(mk('span', 'soon', 'Coming soon')); }
    grid.appendChild(b);
  });
  wrap.appendChild(grid); createView.appendChild(wrap);
}

/* ---------------------------------- create page: how should the level scroll? */
const DIRS = [
  { id: 'left', name: 'Left scrolling', desc: 'Head left through a wide level.', arrow: 'M142 90H98M112 76L98 90L112 104' },
  { id: 'right', name: 'Right scrolling', desc: 'Run right through a wide level.', arrow: 'M98 90H142M128 76L142 90L128 104' },
  { id: 'bottom', name: 'Bottom scrolling', desc: 'Drop down through a tall level.', arrow: 'M120 68V112M106 98L120 112L134 98' },
  { id: 'top', name: 'Top scrolling', desc: 'Climb up through a tall level.', arrow: 'M120 112V68M106 82L120 68L134 82' },
  { id: 'static', name: 'Static level', desc: 'One screen. Nothing scrolls.', arrow: null }
];
const dirOverlay = d => d.arrow
  ? `<g transform="translate(120 90) scale(1.35) translate(-120 -90)" fill="none" stroke-linecap="round" stroke-linejoin="round">
       <path d="${d.arrow}" stroke="rgba(11,13,18,.6)" stroke-width="13"/><path d="${d.arrow}" stroke="#fff" stroke-width="7"/></g>`
  : `<path d="M18 40V18H40M200 18H222V40M222 140V162H200M40 162H18V140" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>`;   // a fixed frame, no arrow
const blankSvg = uid => `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      ${cartoonSky(uid)}${skinSvg(SKINS[0], 120, 149 - 24 * 1.2, 1.2)}</svg>`;
const FLAG_OVERLAY = '<rect x="205" y="34" width="2" height="23" fill="#cfd6e4"/><rect x="207" y="34" width="12" height="9" fill="#fff"/><rect x="207" y="34" width="6" height="4.5" fill="#1b1500"/><rect x="213" y="38.5" width="6" height="4.5" fill="#1b1500"/>';
const STARTS = [
  { id: 'template', name: 'Template', desc: 'Start from the default level, finish line included.', svg: () => platformerSvg('tT', '<rect x="205" y="34" width="2" height="23" fill="#cfd6e4"/><rect x="207" y="34" width="12" height="9" fill="#fff"/><rect x="207" y="34" width="6" height="4.5" fill="#1b1500"/><rect x="213" y="38.5" width="6" height="4.5" fill="#1b1500"/>' + dirOverlay(DIRS.find(d => d.id === 'static'))) },
  { id: 'blank', name: 'Blank', desc: 'An empty level. Build it from scratch.', svg: () => blankSvg('tB').replace('</svg>', dirOverlay(DIRS.find(d => d.id === 'static')) + '</svg>') }
];
const mazeSvg = (uid, full) => {                                                // maze start cards: the arena seen from above, with or without a maze in it
  const w = (x, y, n, m) => `<rect x="${45 + x * 9.375}" y="${15 + y * 9.375}" width="${n * 9.375}" height="${m * 9.375}" fill="#9aa3b5"/>`;
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><rect width="240" height="180" fill="#1b2436"/>
    <rect x="45" y="15" width="150" height="150" fill="#2a3652" stroke="#ffd23f" stroke-width="3"/>
    <g fill="#31405f">${Array.from({ length: 64 }, (_, i) => ((i % 8) + (i >> 3)) % 2 ? '' : `<rect x="${45 + (i % 8) * 18.75}" y="${15 + (i >> 3) * 18.75}" width="18.75" height="18.75"/>`).join('')}</g>
    ${full ? w(0, 2, 13, 1) + w(3, 5, 13, 1) + w(0, 8, 13, 1) + w(3, 11, 13, 1) + w(0, 14, 13, 1) + w(6, 0, 1, 1) + w(10, 1, 1, 1) + w(8, 3, 1, 1) + w(9, 6, 1, 1) + w(7, 9, 1, 1) + w(11, 10, 1, 1) + w(4, 12, 1, 1) : ''}
    ${full ? Array.from({ length: 4 }, (_, i) => `<rect x="${180 + (i % 2) * 7.5}" y="${150 + (i >> 1) * 7.5}" width="7.5" height="7.5" fill="${(i % 2 + (i >> 1)) % 2 ? '#1b1500' : '#fff'}"/>`).join('') : ''}
    ${skinSvg(SKINS[0], 54.4, 24.4, .3, true)}</svg>`;   // the top-down character in the first cell
};
export function renderTemplates(mode) {
  templateMode = mode === 'maze' ? 'maze' : 'static'; const mz = templateMode === 'maze';
  const STARTS_ = mz ? [{ id: 'template', name: 'Template', desc: 'Start from a ready-made maze with walls and a finish tile.', svg: () => mazeSvg('mT', true) }, { id: 'blank', name: 'Blank', desc: 'An empty arena. Build your maze from scratch.', svg: () => mazeSvg('mB', false) }] : STARTS;
  createView.textContent = ''; createView.scrollTop = 0;
  const wrap = mk('div', 'pk'), grid = mk('div', 'pkgrid');
  wrap.append(mk('h1', null, 'How do you want to start?'), mk('p', null, mz ? 'Pick a starting point for your maze.' : 'Pick a starting point for your static level.'));
  STARTS_.forEach(t => {
    const b = mk('button', 'gcard'); b.type = 'button';
    const img = mk('div', 'gimg'); img.innerHTML = t.svg();                       // static, trusted markup
    const info = mk('div', 'ginfo'); info.append(mk('b', null, t.name), mk('small', null, t.desc));
    b.append(img, info);
    b.addEventListener('click', () => show('platformer', mz ? 'maze' : 'static', false, null, null, t.id === 'blank'));
    grid.appendChild(b);
  });
  wrap.appendChild(grid); createView.appendChild(wrap);
}
const trail = d => d.arrow ? [.35, .2].map((o, i) => { const dx = ({ left: 1, right: -1 }[d.id] || 0) * (22 + i * 20), dy = ({ top: 1, bottom: -1 }[d.id] || 0) * (22 + i * 20);
  return `<path transform="translate(${dx} ${dy})" d="${d.arrow}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`; }).join('') : '';
const followFrame =                                                          // corners around the character on the card
  '<path d="M98 32V14H114M134 14H150V32M150 78V96H134M114 96H98V78" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" opacity=".95"/>';
export let setupMode = null, templateMode = 'static';
export function renderSetup(modeId) { setupMode = modeId;                                                   // scrolling levels: row 1 = auto / manual scroll, row 2 = template / blank
  const dm = DIRS.find(d => d.id === modeId) || DIRS[0];
  let scrollPick = 'manual', startPick = 'template';
  createView.textContent = ''; createView.scrollTop = 0;
  const wrap = mk('div', 'pk');
  wrap.append(mk('h1', null, 'Set up your ' + dm.name.toLowerCase()), mk('p', null, 'Choose how the screen scrolls and how you want to start.'));
  const row = (title, items, get, set) => {
    wrap.appendChild(mk('h2', 'pkrow', title));
    const grid = mk('div', 'pkgrid pk2'), cards = [];
    items.forEach(it => {
      const b = mk('button', 'gcard'); b.type = 'button';
      const img = mk('div', 'gimg'); img.innerHTML = it.svg();                    // static, trusted markup
      const info = mk('div', 'ginfo'); info.append(mk('b', null, it.name), mk('small', null, it.desc));
      b.append(img, info); cards.push([it.id, b]);
      b.addEventListener('click', () => { set(it.id); cards.forEach(([id, c]) => { c.classList.toggle('sel', id === get()); c.setAttribute('aria-pressed', String(id === get())); }); });
      grid.appendChild(b);
    });
    cards.forEach(([id, c]) => { c.classList.toggle('sel', id === get()); c.setAttribute('aria-pressed', String(id === get())); });
    wrap.appendChild(grid);
  };
  row('Scrolling', [
    { id: 'auto', name: 'Auto scroll', desc: 'The screen moves on its own.', svg: () => platformerSvg('sA', trail(dm) + dirOverlay(dm)) },
    { id: 'manual', name: 'Manual scroll', desc: 'The screen follows the player.', svg: () => platformerSvg('sM', followFrame) }
  ], () => scrollPick, v => { scrollPick = v; });
  row('Starting point', STARTS.map(t => ({ ...t, svg: () => t.id === 'blank' ? blankSvg('sB') : platformerSvg('sT', FLAG_OVERLAY) })), () => startPick, v => { startPick = v; });
  const go = mk('button', 'pkgo', 'Start creating'); go.type = 'button';
  go.addEventListener('click', () => show('platformer', modeId, false, null, null, startPick === 'blank', scrollPick));
  wrap.appendChild(go); createView.appendChild(wrap);
}
export function renderDirections() {
  createView.textContent = ''; createView.scrollTop = 0;
  const wrap = mk('div', 'pk'), grid = mk('div', 'pkgrid');
  wrap.append(mk('h1', null, 'How should your level scroll?'), mk('p', null, 'Pick a scrolling style for your platformer.'));
  DIRS.forEach(d => {
    const b = mk('button', 'gcard'); b.type = 'button';
    const img = mk('div', 'gimg'); img.innerHTML = platformerSvg(d.id, dirOverlay(d));   // static, trusted markup
    const info = mk('div', 'ginfo'); info.append(mk('b', null, d.name), mk('small', null, d.desc));
    b.append(img, info);
    b.addEventListener('click', () => d.id === 'static' ? show('template') : show('setup', d.id));   // static: pick a start; scrolling: pick scroll type + start
    grid.appendChild(b);
  });
  wrap.appendChild(grid); createView.appendChild(wrap);
}
shared.scrollMode = 'static';
export const MODES = DIRS.map(d => d.id).concat('maze');
const MAZE_DIR = { id: 'maze', name: 'Maze', arrow: null };
export const dirOf = id => id === 'maze' ? MAZE_DIR : DIRS.find(d => d.id === id) || DIRS[0];

