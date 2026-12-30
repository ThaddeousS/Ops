// The level creator's bottom panel (Create mode, drafts only), in the style of the Pictured and Match creators: tabs
// for Objects, Music and Background (platformers only), and card menus that lead to an object to add:
//   Objects > Geometry > Walls / Floors / Slopes > size > material         (tap the material: it's added)
//           > Liquids > Water / Slime > size
//           > Objectives > Collectable > type | Finish line
//           > Enemies > enemy > skin
//           > Interactables > Springs > direction | Balls > type             (platformers only)
//           > Character > skin                                              (changes the player, adds nothing)
// A new object lands in the middle of the level view above, selected, with the select tool on (addIt from toolbar.js),
// and the panel stays where it is, so more of the same can be added. Tapping the open tab collapses the panel to its
// tabs (.cpshut on the view), which leaves the level more room; tapping any tab opens it again. Premium options show the Premium badge,
// and are locked for players without Premium (any paid plan has it).
import { shared } from '../store/state.js';
import { mk } from '../feed.js';
import { toast } from '../home/helpers.js';
import { hasPremium } from '../home/looks.js';
import { musicMenus } from './musicmenu.js';
import { MUSIC_TRACKS } from './sfx.js';
import { tileGrid } from './tiles.js';
import { addLicense } from './license.js';
import { BACKDROPS, PLAIN, SKY, bgSrc } from './platformer/backgrounds.js';
import { scenesFor } from './scenery.js';
import { ADDABLE, BALLS, COLLECTS, ENEMIES, ENEMY_SKINS, LIQUIDS, MATS, MAZE_ENEMIES, OBJECTIVES, SKINS, SKIN_MENU, SPRING_DIRS, liquidH, mazeNow, preview, sizesOf, triH } from './data.js';

const LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';   // static trusted markup
const NOTE = '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>', MUTE = '<path d="M11 5L6 9H2v6h4l5 4z"/><path d="M23 9l-6 6M17 9l6 6"/>';
// a backdrop's thumbnail (CSS background): the picture, or a sky gradient with two clouds for Clouds
const bgThumb = id => id === PLAIN ? `linear-gradient(${SKY})` : bgSrc(id) ? `url(${bgSrc(id)})` : 'radial-gradient(ellipse 22% 14% at 30% 38%,#fff 90%,transparent),radial-gradient(ellipse 26% 16% at 70% 26%,#fff 90%,transparent),linear-gradient(#6ec3ff,#e3f6ff)';
const svgIcon = path => `<svg class="cpsym" viewBox="0 0 24 24">${path}</svg>`;
const KIND_NAME = { wall: 'wall', floor: 'floor', triangle: 'slope' };

// addIt(kind, variant): add an object (toolbar.js). Returns the panel element; panel.reset() goes back to the top.
export function buildPanel(addIt) {
  const maze = mazeNow(), scenes = maze ? scenesFor('maze') : [{ id: PLAIN, label: 'Original', desc: 'A plain blue sky' }, ...BACKDROPS];
  const el = mk('div', 'cpanel'), tabs = mk('div', 'cptabs'), body = mk('div', 'cpbody');
  el.setAttribute('aria-label', 'Add to your level'); tabs.setAttribute('role', 'tablist');
  const crumbs = mk('div', 'cpcrumbs'), head = mk('h2', 'pxh cphead'), grid = mk('div', 'cpgrid'), foot = mk('small', 'pxnote');   // foot: the picked track and its license, or the picked background
  const music = musicMenus(() => { render(); body.scrollTop = 0; });               // the Music tab's Free and Premium menus
  const tiles = tileGrid(grid), top = mk('div', 'cptop'); top.appendChild(head);   // every menu's cards in the creators' grid of squares (tiles.js)
  body.append(crumbs, top, music.el, grid, foot); el.append(tabs, body);
  const api = () => shared.pscene && shared.pscene.api;

  // a card: picture (trusted SVG / markup from the data tables), label, optional note; more: it opens a further menu
  const card = ({ pic, label, note, more, premium, cur, onPick, bg }) => {
    const locked = !!premium && !hasPremium();
    const b = mk('button', 'cpcard' + (locked ? ' lock' : '') + (cur ? ' sel' : '')); b.type = 'button';
    const p = mk('span', 'cppic'); if (bg) p.style.backgroundImage = bg; else p.innerHTML = pic;   // static trusted markup
    b.append(p, mk('span', 'cplbl', label)); if (note) b.appendChild(mk('small', 'cpnote', note));
    if (more) { const m = mk('i', 'cpmore'); m.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>'; b.appendChild(m); }   // static trusted markup
    if (premium) { const t = mk('em', 'pxprem'); t.innerHTML = (locked ? LOCK : '') + 'Premium'; b.appendChild(t); }   // static trusted markup
    b.setAttribute('aria-label', label + (note ? ', ' + note : '') + (premium ? locked ? ' (Premium, locked)' : ' (Premium)' : ''));
    if (cur) b.setAttribute('aria-pressed', 'true');
    b.addEventListener('click', () => {
      if (locked) { toast(label + ' needs Premium. Every paid plan unlocks it.'); return; }
      onPick(b);
    });
    return b;
  };
  const added = b => { b.classList.remove('added'); void b.offsetWidth; b.classList.add('added'); };   // a quick pulse on the card that added something
  const spawn = (kind, v) => b => { addIt(kind, v); added(b); };

  /* ---- the Objects tab: a stack of menus */
  let stack = [];
  const root = () => ({
    title: 'Objects', head: 'What do you want to add?', cards: () => [
      ...ADDABLE.filter(([k]) => k !== 'player' && !(maze && k === 'interactable')).map(([k, label, path]) => ({ pic: svgIcon(path), label, more: true, onPick: () => go(menus[k]()) })),
      { pic: preview('player', SKINS[shared.pscene ? shared.pscene.skin : 0] || SKINS[0]), label: 'Character', note: 'Change the skin', more: true, onPick: () => go(characterMenu()) }
    ]
  });
  const sizesMenu = (kind, title, flip) => ({
    title, head: 'Pick a size', cards: () => sizesOf(kind).map(sz => ({ pic: preview(kind, { w: sz[1], tex: MATS[kind][0].tex, grass: MATS[kind][0].grass, flip }), label: sz[0], more: true,
      onPick: () => go(matsMenu(kind, sz, flip)) }))
  });
  const matsMenu = (kind, sz, flip) => ({
    title: sz[0], head: 'Pick a material \u00b7 tap to add', cards: () => MATS[kind].map(m => ({ pic: preview(kind, { w: sz[1], tex: m.tex, grass: m.grass, flip }), label: m.label, premium: m.premium,
      onPick: spawn(kind, { w: sz[1], h: maze ? sz[1] : kind === 'triangle' ? triH(sz[1]) : 18, rot: kind === 'wall' && !maze ? 1 : 0, tex: m.tex, plain: !m.grass, flip: kind === 'triangle' && !!flip }) }))
  });
  const menus = {
    geometry: () => ({
      title: 'Geometry', head: 'Walls, floors and slopes', cards: () => [
        ['wall', 'Walls', '<rect x="8" y="3" width="8" height="18" rx="1"/>'], ['floor', 'Floors', '<rect x="3" y="13" width="18" height="6" rx="1"/><path d="M3 13h18"/>'],
        ['triangle', 'Slope \u25e2', '<path d="M4 19h16V6z"/>', false], ['triangle', 'Slope \u25e3', '<path d="M20 19H4V6z"/>', true]
      ].filter(r => !(maze && r[0] !== 'wall')).map(([k, label, path, fl]) => ({ pic: preview(k, { w: k === 'wall' ? 60 : 120, tex: MATS[k][0].tex, grass: MATS[k][0].grass, flip: !!fl }) || svgIcon(path), label, more: true,
        onPick: () => go(sizesMenu(k, label, !!fl)) }))
    }),
    liquid: () => ({
      title: 'Liquids', head: maze ? 'Water sinks you, slime and oil slow you down' : 'Water slows you down, slime is sticky, oil is thicker still', cards: () => LIQUIDS.map(v => ({ pic: preview('liquid', { tex: v.tex }), label: v.label, premium: v.premium, more: true,
        onPick: () => go({ title: v.label, head: 'Pick a size \u00b7 tap to add', cards: () => sizesOf('liquid').map(sz => ({ pic: preview('liquid', { tex: v.tex }), label: sz[0],
          onPick: spawn('liquid', { w: sz[1], h: maze ? sz[1] : liquidH(sz[1]), tex: v.tex }) })) }) }))
    }),
    objective: () => ({
      title: 'Objectives', head: 'Things to collect and the finish', cards: () => OBJECTIVES.map(v => v.kind === 'collectable'
        ? { pic: preview('collectable', {}), label: v.label, more: true, onPick: () => go({ title: v.label, head: 'Pick a type \u00b7 tap to add', cards: () => COLLECTS.map(ct => ({ pic: preview('collectable', { ctype: ct.key }), label: ct.label, premium: ct.premium, onPick: spawn('collectable', { ctype: ct.key }) })) }) }
        : { pic: preview(v.kind, {}), label: v.label, note: 'Tap to add', onPick: spawn(v.kind, {}) })
    }),
    enemy: () => ({
      title: 'Enemies', head: 'Pick an enemy', cards: () => (maze ? MAZE_ENEMIES : ENEMIES).map(v => ({ pic: preview('enemy', { type: v.type }), label: v.label, more: true,
        onPick: () => go({ title: v.label, head: 'Pick a skin \u00b7 tap to add', cards: () => ENEMY_SKINS[v.type].map((sk, i) => ({ pic: preview('enemy', { type: v.type, sk }), label: sk.label, premium: sk.premium,
          onPick: spawn('enemy', { type: v.type, skin: i, axis: v.axis }) })) }) }))
    }),
    interactable: () => ({
      title: 'Interactables', head: 'Things the character can bounce on or push', cards: () => [
        { pic: preview('spring', { rot: 0 }), label: 'Springs', more: true, onPick: () => go({ title: 'Springs', head: 'Pick a direction \u00b7 tap to add', cards: () => SPRING_DIRS.map(d => ({ pic: preview('spring', d), label: d.label, onPick: spawn('spring', d) })) }) },
        { pic: preview('ball', { btype: 'soccer' }), label: 'Balls', more: true, onPick: () => go({ title: 'Balls', head: 'Pick a ball \u00b7 tap to add', cards: () => BALLS.map(bl => ({ pic: preview('ball', { btype: bl.key }), label: bl.label, premium: bl.premium, onPick: spawn('ball', { btype: bl.key, w: bl.d, h: bl.d }) })) }) }
      ]
    })
  };
  const characterMenu = () => ({
    title: 'Character', head: 'Pick a skin for your character', cards: () => SKIN_MENU.filter(i => SKINS[i]).map(i => ({ pic: preview('player', SKINS[i]), label: SKINS[i].label, premium: SKINS[i].premium,
      cur: !!shared.pscene && shared.pscene.skin === i,
      onPick: () => { const sc = shared.pscene; if (sc) { sc.api.restyle(sc.player, { skin: i }); render(); } } }))
  });

  /* ---- Music and Background tabs */
  const musicMenu = () => ({
    title: 'Music', head: 'Background music \u00b7 it plays while this tab is open', cards: () => music.tracks().map(t => ({
      pic: svgIcon(t.id === 'none' ? MUTE : NOTE), label: t.label, premium: t.premium, cur: !!api() && api().music() === t.id,
      onPick: () => { const a = api(); if (a) { a.setMusic(t.id); a.previewMusic(t.id !== 'none'); render(); if (foot.querySelector('.lictext')) body.scrollTop = body.scrollHeight; } } }))
  });
  const bgMenu = () => ({
    title: 'Background', head: maze ? 'The picture on your maze\u2019s floor' : 'The picture behind your level', cards: () => scenes.map(t => ({ bg: maze ? `url("${t.src}")` : bgThumb(t.id), label: t.label, cur: !!api() && api().bg() === t.id,
      onPick: () => { const a = api(); if (a) { a.setBg(t.id); render(); } } }))
  });

  /* ---- drawing */
  let was = null;                                                                // the menu drawn last
  let tab = 'objects', shut = false;                                             // shut: collapsed to the tabs
  function render() {
    const m = tab === 'objects' ? stack[stack.length - 1] : tab === 'music' ? musicMenu() : bgMenu();
    crumbs.textContent = ''; crumbs.hidden = tab !== 'objects' || stack.length < 2;
    if (!crumbs.hidden) {
      const back = mk('button', 'cpback'); back.type = 'button'; back.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg><span>Back</span>';   // static trusted markup
      back.addEventListener('click', () => { stack.pop(); render(); });
      crumbs.appendChild(back);
      stack.forEach((s, i) => {
        if (i) crumbs.appendChild(mk('span', 'cpsep', '\u203a'));
        const c = mk('button', 'cpcrumb' + (i === stack.length - 1 ? ' cur' : ''), s.title); c.type = 'button';
        c.addEventListener('click', () => { stack = stack.slice(0, i + 1); render(); });
        crumbs.appendChild(c);
      });
    }
    head.textContent = m.head; music.el.hidden = tab !== 'music'; (tab === 'music' ? music.el : top).appendChild(tiles.arrows);
    const menu = tab === 'objects' ? m : tab + music.id, at = menu === was ? grid.scrollLeft : 0;
    grid.replaceChildren(...m.cards().map(card)); grid.scrollLeft = at; tiles.update(menu !== was); was = menu;   // another menu: from its start, or its picked card
    foot.textContent = '';
    if (tab === 'music' && api()) {
      const id = api().music(), t = MUSIC_TRACKS.find(x => x.id === id);
      foot.textContent = t ? t.label + ': ' + t.desc + '.' : 'No music, just the sounds.'; addLicense(foot, id);
    } else if (tab === 'bg' && api()) { const t = scenes.find(x => x.id === api().bg()); if (t) foot.textContent = t.label + ': ' + t.desc + '.'; }
    foot.hidden = !foot.firstChild;
    tabBtns.forEach(([id, b]) => { const on = id === tab && !shut; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(id === tab)); b.setAttribute('aria-expanded', String(on)); });
  }
  function go(m) { stack.push(m); render(); body.scrollTop = 0; }
  const setTab = id => {
    const a = api(), was = shut;
    shut = id === tab && !shut;                                                  // the open tab: collapse
    if (a) a.previewMusic(!shut && id === 'music' && a.music() !== 'none' && shown());   // the music tab previews the level's track
    if (id === 'music' && tab !== 'music' && a) music.showFor(a.music());        // opens on the level's track
    tab = id; render(); body.scrollTop = 0;
    if (shut !== was) { el.parentElement.classList.toggle('cpshut', shut); if (shared.fitEdit) shared.fitEdit(); }   // the level takes the room, or gives it back
  };
  const shown = () => shared.editState && shared.editState.on;
  const tabBtns = [['objects', 'Objects'], ['music', 'Music'], ['bg', 'Background']].map(([id, label]) => {
    const b = mk('button', 'cptab', label); b.type = 'button'; b.setAttribute('role', 'tab');
    b.addEventListener('click', () => setTab(id)); tabs.appendChild(b);
    return [id, b];
  });
  stack = [root()]; render();
  // called by toolbar.js when Create mode turns on or off: the music preview follows the tab; the cards follow the level
  el.sync = () => { const a = api(); if (a) a.previewMusic(!shut && tab === 'music' && shown() && a.music() !== 'none'); if (shown()) render(); };
  return el;
}
