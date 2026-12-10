import { shared } from './state.js';
import { mk } from './feed.js';
import { createView, show } from './view.js';
import { SKINS, skinSvg } from './creator/data.js';
import { matSrc } from './creator/materials.js';

/* -------------------------------------- create page: pick a game type */
const puzzleSvg = () => {
  let t = '';
  for (let i = 0; i < 15; i++) {
    const x = 39 + (i % 4) * 42, y = 9 + (i / 4 | 0) * 42;
    t += `<rect x="${x}" y="${y}" width="36" height="36" rx="8" fill="hsl(${200 + i * 9} 70% 58%)"/>` +
         `<text x="${x + 18}" y="${y + 24}" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">${i + 1}</text>`;
  }
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="pkP" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1a1f4d"/><stop offset="1" stop-color="#7b3fa0"/></linearGradient></defs>
    <rect width="240" height="180" fill="url(#pkP)"/>${t}</svg>`;
};
const tiles = uid => `<pattern id="pkD${uid}" patternUnits="userSpaceOnUse" width="12" height="12"><image href="${matSrc('dirt')}" width="12" height="12"/></pattern>` +
  `<pattern id="pkG${uid}" patternUnits="userSpaceOnUse" width="8" height="8"><image href="${matSrc('grass')}" width="8" height="8"/></pattern>`;
const cartoonSky = uid => `<defs><linearGradient id="pkSky${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6ec3ff"/><stop offset="1" stop-color="#e3f6ff"/></linearGradient>${tiles(uid)}</defs>
      <rect width="240" height="180" fill="url(#pkSky${uid})"/>
      <g fill="#fff" opacity=".85"><ellipse cx="50" cy="32" rx="24" ry="9"/><ellipse cx="68" cy="26" rx="16" ry="8"/><ellipse cx="180" cy="22" rx="26" ry="9"/><ellipse cx="198" cy="17" rx="15" ry="7"/></g>
      <rect y="152" width="240" height="28" fill="url(#pkD${uid})"/><rect y="148" width="240" height="6" fill="url(#pkG${uid})"/>`;
const ledge = (uid, x, y) => `<rect x="${x}" y="${y}" width="62" height="10" fill="url(#pkD${uid})"/><rect x="${x}" y="${y - 3}" width="62" height="4" fill="url(#pkG${uid})"/>`;
// Cartoon platformer preview: the game's own dirt and grass tiles and the Stickman sprite
const platformerSvg = (uid, overlay = '') => `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      ${cartoonSky(uid)}${ledge(uid, 24, 120)}${ledge(uid, 96, 90)}${ledge(uid, 160, 60)}
      ${skinSvg(SKINS[0], 127, 87 - 24 * .78, .78)}${overlay}</svg>`;
const KINDS = [
  { id: 'platformer', name: 'Platformer', desc: 'Run, jump and climb across platforms.', on: true, next: 'style', get svg() { return platformerSvg('K'); } },
  { id: 'puzzle', name: 'Puzzle', desc: 'Slide, match and solve.', on: true, next: 'puzzle', svg: puzzleSvg() },
  { id: 'reflex', name: 'Reflex', desc: 'Tap fast, react faster.',
    svg: `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <rect width="240" height="180" fill="#2ecc71"/>
      <circle cx="120" cy="90" r="58" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="5"/>
      <circle cx="120" cy="90" r="40" fill="#fff"/>
      <text x="120" y="99" text-anchor="middle" font-size="26" font-weight="900" fill="#06220f">TAP!</text>
      <circle cx="34" cy="38" r="12" fill="#ff6b6b"/><circle cx="204" cy="140" r="14" fill="#ffd23f"/><circle cx="200" cy="34" r="10" fill="#5b6bd0"/><circle cx="40" cy="146" r="9" fill="#e0457b"/></svg>` },
  { id: 'memory', name: 'Memory', desc: 'Remember the pattern.',
    svg: `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="pkM" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b1a4d"/><stop offset="1" stop-color="#1d4f6b"/></linearGradient></defs>
      <rect width="240" height="180" fill="url(#pkM)"/>
      <rect x="40" y="10" width="74" height="74" rx="14" fill="#e74c3c" opacity=".4"/>
      <rect x="126" y="10" width="74" height="74" rx="14" fill="#3498db"/>
      <rect x="40" y="96" width="74" height="74" rx="14" fill="#2ecc71" opacity=".4"/>
      <rect x="126" y="96" width="74" height="74" rx="14" fill="#f1c40f" opacity=".4"/>
      <rect x="120" y="4" width="86" height="86" rx="18" fill="none" stroke="#9bd4ff" stroke-opacity=".5" stroke-width="3"/></svg>` }
];
/* ------------------------------------ create page: pick an art style (platformer) */
const realisticSvg = () => `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="reSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b4a75"/><stop offset=".55" stop-color="#d98b5f"/><stop offset="1" stop-color="#f3c98b"/></linearGradient>
    <radialGradient id="reSun" cx=".72" cy=".5" r=".35"><stop offset="0" stop-color="#fff4d6" stop-opacity=".95"/><stop offset=".25" stop-color="#ffd59a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd59a" stop-opacity="0"/></radialGradient>
    <linearGradient id="reFar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6d6a8a"/><stop offset="1" stop-color="#a48a8c"/></linearGradient>
    <linearGradient id="reNear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3d4a3c"/><stop offset="1" stop-color="#26301f"/></linearGradient>
    <linearGradient id="reRock" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8c8478"/><stop offset=".5" stop-color="#5f5a52"/><stop offset="1" stop-color="#3a3631"/></linearGradient>
    <linearGradient id="reGround" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f5d33"/><stop offset=".25" stop-color="#3b3322"/><stop offset="1" stop-color="#221c13"/></linearGradient>
  </defs>
  <rect width="240" height="180" fill="url(#reSky)"/>
  <rect width="240" height="180" fill="url(#reSun)"/>
  <path d="M0 112 L28 84 L52 98 L86 62 L118 92 L146 74 L176 96 L206 70 L240 90 V180 H0Z" fill="url(#reFar)" opacity=".85"/>
  <path d="M0 132 L34 112 L70 124 L104 104 L140 122 L178 106 L212 120 L240 110 V180 H0Z" fill="url(#reNear)"/>
  <g fill="#1f2a1a" opacity=".9"><path d="M20 128 l6 -22 l6 22z"/><path d="M190 120 l7 -26 l7 26z"/><path d="M204 122 l5 -18 l5 18z"/></g>
  <rect y="150" width="240" height="30" fill="url(#reGround)"/>
  <path d="M0 151 q10 -4 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" stroke="#6b7d3e" stroke-width="3" fill="none"/>
  <g><rect x="30" y="118" width="60" height="12" rx="3" fill="url(#reRock)"/><path d="M36 122 h14 M58 126 h18 M44 127 h6" stroke="#2f2b27" stroke-width="1" opacity=".6"/>
     <rect x="120" y="88" width="64" height="12" rx="3" fill="url(#reRock)"/><path d="M126 92 h20 M154 96 h16" stroke="#2f2b27" stroke-width="1" opacity=".6"/>
     <path d="M30 119 q30 -3 60 0" stroke="#6f8a3f" stroke-width="2" fill="none"/><path d="M120 89 q32 -3 64 0" stroke="#6f8a3f" stroke-width="2" fill="none"/></g>
  <g transform="translate(146 50)">
    <ellipse cx="6" cy="40" rx="10" ry="2.2" fill="#000" opacity=".25" transform="translate(0 -2)"/>
    <circle cx="6" cy="4" r="4.2" fill="#c99a78"/><path d="M2 2.5 q4 -5 8.5 0 q-1 -4.5 -4.3 -4.5 q-3.5 0 -4.2 4.5z" fill="#3a2a1d"/>
    <path d="M1.5 9 h9 l1.5 13 h-12z" fill="#3c5a7a"/>
    <path d="M1.5 10 l-6 7 l2 1.5 l5.5 -5.5z M10.5 10 l6 -5 l1.5 2 l-6.5 5z" fill="#c99a78"/>
    <path d="M2 22 l-3 10 l3 1 l3.5 -10z M8 22 l5 8 l2.5 -1.5 l-4 -7.5z" fill="#2c2f38"/>
    <path d="M-2 32 h6 v2 h-7z M12 29 l4 -1 l1 2 l-4.5 1z" fill="#1a1a1a"/>
  </g>
</svg>`;
const RETRO_HERO = ['..rrrr..', '.rrrrrr.', '.ssWsWs.', '.ssssss.', '..bbbb..', '.bbbbbb.', '.s.bb.s.', '..b..b..'];
const retroSvg = () => {
  const px = (x, y, w, h, c) => `<rect x="${x * 6}" y="${y * 6}" width="${w * 6}" height="${h * 6}" fill="${c}"/>`;
  const pal = { r: '#e8433f', s: '#f4b27a', W: '#1b1b2e', b: '#2f5bd8' };
  let t = px(0, 0, 40, 30, '#3a2f7a') + px(0, 14, 40, 16, '#4d3c9b');           // dusk sky in two flat bands
  [[4, 3], [26, 5], [15, 2], [34, 9], [9, 10]].forEach(([x, y]) => { t += px(x, y, 1, 1, '#ffe08a'); });   // stars
  [[3, 18, 9], [20, 16, 12], [33, 19, 7]].forEach(([x, y, w]) => { for (let i = 0; i < w; i++) t += px(x + i, y + Math.abs(i - w / 2 | 0), 1, 30, '#2a6b4f'); });   // stepped hills
  t += px(0, 25, 40, 5, '#7a4a24');                                              // ground: dirt with a grass top and brick joints
  t += px(0, 25, 40, 1, '#5fd35b');
  for (let x = 0; x < 40; x += 4) t += px(x, 27, 1, 1, '#5a3418') + px(x + 2, 29, 1, 1, '#5a3418');
  [[5, 19, 7], [17, 14, 6], [28, 9, 8]].forEach(([x, y, w]) => {                  // floating brick platforms
    t += px(x, y, w, 2, '#c8642c') + px(x, y, w, 1, '#f08a3c');
    for (let i = 1; i < w; i += 2) t += px(x + i, y + 1, 1, 1, '#7a3414');
  });
  t += px(25, 12, 2, 2, '#ffd23f') + px(25, 12, 1, 1, '#fff6b0');                // a coin
  t += px(31, 6, 2, 2, '#ffd23f') + px(31, 6, 1, 1, '#fff6b0');
  RETRO_HERO.forEach((row, y) => [...row].forEach((c, x) => { if (pal[c]) t += px(18 + x / 2, 10 + y / 2, .5, .5, pal[c]); }));   // the hero, 8 x 8 on a half grid
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">${t}</svg>`;
};
const STYLES = [
  { id: 'cartoon', name: 'Cartoon', desc: 'Bright colours and friendly characters.', on: true, svg: () => platformerSvg('St') },
  { id: 'realistic', name: 'Realistic', desc: 'Natural light, rock and grass.', svg: realisticSvg },
  { id: 'retro', name: 'Retro', desc: 'Chunky pixels, like old consoles.', svg: retroSvg },
];
export function renderStyles() {
  createView.textContent = ''; createView.scrollTop = 0;
  const wrap = mk('div', 'pk'), grid = mk('div', 'pkgrid');
  wrap.append(mk('h1', null, 'Which art style do you want?'), mk('p', null, 'Pick the look of the assets in your platformer.'));
  STYLES.forEach(st => {
    const b = mk('button', 'gcard keep' + (st.on ? '' : ' off')); b.type = 'button';   // keep: locked styles still show their colours
    const img = mk('div', 'gimg'); img.innerHTML = st.svg();         // static, trusted markup
    const info = mk('div', 'ginfo'); info.append(mk('b', null, st.name), mk('small', null, st.desc));
    b.append(img, info);
    if (st.on) b.addEventListener('click', () => show('direction'));   // only Cartoon exists: it's the look every level already has
    else { b.disabled = true; b.setAttribute('aria-label', st.name + ' (coming soon)'); b.appendChild(mk('span', 'soon', 'Coming soon')); }
    grid.appendChild(b);
  });
  wrap.appendChild(grid); createView.appendChild(wrap);
}
/* ---------------------------------------- create page: pick a puzzle type */
const pzSvg = (a, b, inner) => `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="pz${a.slice(1)}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="240" height="180" fill="url(#pz${a.slice(1)})"/>${inner}</svg>`;
const PUZZLES = [
  { id: 'tiles', name: 'Tiles', desc: 'Slide, flip or count tiles.',
    svg: () => pzSvg('#1a1f4d', '#7b3fa0', Array.from({ length: 9 }, (_, i) => i === 8 ? '' : `<rect x="${60 + (i % 3) * 42}" y="${27 + (i / 3 | 0) * 42}" width="38" height="38" rx="8" fill="hsl(${210 + i * 14} 70% 58%)"/><text x="${79 + (i % 3) * 42}" y="${53 + (i / 3 | 0) * 42}" text-anchor="middle" font-size="18" font-weight="800" fill="#fff">${i + 1}</text>`).join('')) },
  { id: 'match3', name: 'Match', desc: 'Swap and line up three or more.',
    svg: () => pzSvg('#3a0ca3', '#f72585', Array.from({ length: 16 }, (_, i) => { const c = ['#ffd23f', '#4cc9f0', '#80ed99', '#ff6b6b'][(i * 5 + (i / 4 | 0)) % 4], x = 69 + (i % 4) * 28, y = 34 + (i / 4 | 0) * 28; return `<circle cx="${x}" cy="${y}" r="11" fill="${c}"/>`; }).join('')) },
  { id: 'maze', name: 'Maze', desc: 'Find the way out.',
    svg: () => mazeSvg('pzM', true) }
];
const TILE_TYPES = [
  { id: 'sliding', name: 'Sliding', desc: 'Slide the tiles into order.',
    svg: () => pzSvg('#1a1f4d', '#7b3fa0', Array.from({ length: 9 }, (_, i) => i === 8 ? '' : `<rect x="${60 + (i % 3) * 42}" y="${27 + (i / 3 | 0) * 42}" width="38" height="38" rx="8" fill="hsl(${210 + i * 14} 70% 58%)"/><text x="${79 + (i % 3) * 42}" y="${53 + (i / 3 | 0) * 42}" text-anchor="middle" font-size="18" font-weight="800" fill="#fff">${i + 1}</text>`).join('')) },
  { id: 'count', name: 'Count', desc: 'Count the tiles and tap the total.',
    svg: () => pzSvg('#3d1f00', '#e76f51', [[3, 0], [5, 1], [2, 2], [4, 3]].map(([n, k]) => { const x = 50 + (k % 2) * 68, y = 28 + (k >> 1) * 64; return `<rect x="${x}" y="${y}" width="60" height="56" rx="10" fill="#ffe8cc"/>` + Array.from({ length: n }, (_, d) => `<circle cx="${x + 14 + (d % 3) * 16}" cy="${y + 18 + (d / 3 | 0) * 20}" r="6" fill="#e76f51"/>`).join(''); }).join('') + '<rect x="150" y="62" width="40" height="24" rx="12" fill="#1b1500" opacity=".0"/>') }
];
export function renderTiles() {
  createView.textContent = ''; createView.scrollTop = 0;
  const wrap = mk('div', 'pk'), grid = mk('div', 'pkgrid');
  wrap.append(mk('h1', null, 'What kind of tiles?'), mk('p', null, 'Pick a type of tile game to build.'));
  TILE_TYPES.forEach(t => {
    const b = mk('button', 'gcard off'); b.type = 'button'; b.disabled = true; b.setAttribute('aria-label', t.name + ' (coming soon)');   // builders aren't made yet
    const img = mk('div', 'gimg'); img.innerHTML = t.svg();                        // static, trusted markup
    const info = mk('div', 'ginfo'); info.append(mk('b', null, t.name), mk('small', null, t.desc));
    b.append(img, info, mk('span', 'soon', 'Coming soon')); grid.appendChild(b);
  });
  wrap.appendChild(grid); createView.appendChild(wrap);
}
export function renderPuzzles() {
  createView.textContent = ''; createView.scrollTop = 0;
  const wrap = mk('div', 'pk'), grid = mk('div', 'pkgrid');
  wrap.append(mk('h1', null, 'What kind of puzzle?'), mk('p', null, 'Pick a type of puzzle to build.'));
  PUZZLES.slice().sort((a, b) => (b.id === 'maze') - (a.id === 'maze')).forEach(pz => {   // Maze first
    const on = pz.id === 'maze' || pz.id === 'tiles', b = mk('button', 'gcard' + (on ? '' : ' off')); b.type = 'button'; if (!on) { b.disabled = true; b.setAttribute('aria-label', pz.name + ' (coming soon)'); }   // builders aren't made yet
    const img = mk('div', 'gimg'); img.innerHTML = pz.svg();                       // static, trusted markup
    const info = mk('div', 'ginfo'); info.append(mk('b', null, pz.name), mk('small', null, pz.desc));
    b.append(img, info); if (on) b.addEventListener('click', () => pz.id === 'maze' ? show('template', 'maze') : show('tiles')); else b.appendChild(mk('span', 'soon', 'Coming soon')); grid.appendChild(b);
  });
  wrap.appendChild(grid); createView.appendChild(wrap);
}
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
      ${cartoonSky(uid)}${skinSvg(SKINS[0], 120, 149 - 24 * .78, .78)}</svg>`;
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
const followFrame = '<path d="M96 100V84H112M128 84H144V100M144 130V146H128M112 146H96V130" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" opacity=".95"/>';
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

