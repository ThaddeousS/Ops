// The Brick Buster creator (view 'bricks', #build-bricks / #edit-<id>; a published one, #game-<id>, just plays), on the
// puzzle page (puzzshell.js) and laid out like the Sling Shot creator: the preview is the wall editor (tap a spot, or
// drag over several, to add bricks of the picked colour or take them away), ready-made walls, the bricks' colour and
// size, how many balls, the paddle's size, the ball's starting speed, Use Images (games/faces.js: a slot per colour on
// the wall). Publishing needs a run that hits at least one brick: the check run goes on until it
// ends, then the name dialog opens (as in Balloon Pop). Saved as a draft on every change.
import { shared } from '../../store/state.js';
import { RAMP_TEXT } from '../ramp.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { colourOf } from '../target/engine.js';
import { BALLS, BRICKS, COL_IDS, LAYOUTS, PADDLES, SPEEDS, layoutLevel, regrid } from './logic.js';
import { CLEAR_PTS, brickIcon, bricksSvg, colImg, playBricks, tidyBricks, usesCol } from './engine.js';
import { ballsLeft, overText } from './game.js';

export const stopBricks = () => stopShell('bkview');

export function startBricks() {
  stopShell('bkview');
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyBricks({ mode: 'bricks', brick: 'medium', paddle: 'medium', speed: 'normal', balls: BALLS.def, col: 'red', level: layoutLevel('rainbow', 'medium', 'red'), player: {}, ...(pub || dr || {}) });
  let over = '';
  const sh = puzzleShell({
    rec, cls: 'bkview', startText: '0 pts',
    play: (stage, r, cbs) => {
      let hit = false;                                                         // a brick was hit
      return playBricks(stage, r, {
        onStart: cbs.onStart,
        onScore: n => { cbs.onScore(n + ' pts'); if (n > 0 && !hit) { hit = true; if (cbs.verifying) cbs.onFail('Check passed! Keep going, it publishes when the run ends'); } },
        onBall: n => cbs.onFail(ballsLeft(n) + (cbs.verifying ? hit ? ' \u00b7 check passed!' : ' \u00b7 hit a brick to publish' : '')),
        onClear: () => cbs.onFail('Wall cleared!'), onFail: cbs.onFail,
        onOver: (n, broken, walls) => { over = overText(n, broken, walls); if (cbs.verifying && !hit) cbs.onLose(); else cbs.onWin(n); }
      });
    },
    loseTitle: () => 'Not yet', loseText: () => 'You didn\u2019t hit a brick. Hit at least 1 brick to publish.',
    verifyMsg: 'Publish check: hit at least 1 brick',
    winTitle: n => n + ' points!', winText: () => over + ' How many can you get?',
    playMsg: () => rec.balls > 1 ? 'Keep the balls up' : 'Keep the ball up',
    title: 'Make a Brick Buster game', sub: 'Build a wall of bricks. Players slide a paddle to bounce the ball up at it, and every brick it hits breaks. When the last ball gets past the paddle, the game is over.',
    askText: 'To publish, play your game and hit at least 1 brick. It publishes when the run ends.',
    notPub: 'Not published. Hit at least 1 brick to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Wall Wrecker', defName: 'My brick buster'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg bkgrid'); prev.appendChild(view);
  const drawPrev = () => { view.innerHTML = bricksSvg(rec, 'cr', true); };        // built from the record's numbers and the tables
  // the wall as it was last built (by hand or from a layout): changing the brick size fits this one to the new grid, so
  // going back to a size brings it back exactly
  let made = { size: rec.brick, level: rec.level.map(o => ({ ...o })), layout: null };
  const keep = layout => { made = { size: rec.brick, level: rec.level.map(o => ({ ...o })), layout }; };
  const changed = () => { tidyBricks(rec); count.textContent = String(rec.level.length); faces.refresh(); drawPrev(); save(); };

  /* ---- the editor: the first spot touched decides whether this press paints or takes away, a drag does the same to the rest */
  let paint = null;                                                               // { id, off, last, x, y } while pressed
  const spotAt = (x, y) => { const t = document.elementFromPoint(x, y), s = t && view.contains(t) && t.closest('[data-c]'); return s ? { c: +s.dataset.c, r: +s.dataset.r } : null; };
  const doSpot = s => {
    const i = rec.level.findIndex(o => o.c === s.c && o.r === s.r);
    if (paint.off) { if (i >= 0) rec.level.splice(i, 1); } else if (i < 0) rec.level.push({ kind: 'brick', c: s.c, r: s.r, col: rec.col }); else rec.level[i].col = rec.col;
    paint.last = s.c + ',' + s.r; count.textContent = String(rec.level.length); drawPrev();
  };
  view.addEventListener('pointerdown', e => {
    const s = e.button === 0 && !paint && spotAt(e.clientX, e.clientY); if (!s) return;
    const old = rec.level.find(o => o.c === s.c && o.r === s.r);
    paint = { id: e.pointerId, off: !!old && old.col === rec.col, last: '', x: e.clientX, y: e.clientY }; view.setPointerCapture(e.pointerId); doSpot(s);
  });
  view.addEventListener('pointermove', e => { 
    if (!paint || paint.id !== e.pointerId) return;
    const { x, y } = paint, dx = e.clientX - x, dy = e.clientY - y, n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 8));   // every 8 px of the way: quick moves arrive merged, and would skip spots
    for (let i = 1; i <= n; i++) { const s = spotAt(x + dx * i / n, y + dy * i / n); if (s && s.c + ',' + s.r !== paint.last) doSpot(s); }
    paint.x = e.clientX; paint.y = e.clientY;
  });
  const end = e => { if (paint && paint.id === e.pointerId) { paint = null; keep(null); changed(); } };
  view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);
  wrap.append(prev, mk('small', 'pxnote', 'Tap a spot to add a brick of the colour picked below, or drag over several. Tap a brick to give it that colour, or tap it again to take it away.'));

  // a row of choice buttons, as in the Stack creator
  const choices = (title, list, key, icon, cls = '', then = null) => {
    sec(title);
    const row = mk('div', 'pxsizes' + cls), btns = [];
    list.forEach((c, i) => {
      const b = pbtn('pxsbtn'), ic = mk('span', 'stkic'); ic.innerHTML = icon(c, i);   // static markup from the tables
      b.append(ic, mk('span', null, c.name));
      b.addEventListener('click', () => { const was = rec[key]; rec[key] = c.id; mark(); if (then && was !== c.id) then(); else { drawPrev(); save(); } });
      btns.push([c.id, b]); row.appendChild(b);
    });
    const mark = () => btns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec[key]); b.setAttribute('aria-pressed', String(id === rec[key])); });
    mark(); wrap.appendChild(row);
  };

  const lh = sec('Bricks '), count = mk('b', null, String(rec.level.length)); lh.appendChild(count);
  const lrow = mk('div', 'pxsizes slpre');
  LAYOUTS.forEach(l => {
    const b = pbtn('pxsbtn', l.name);
    b.addEventListener('click', () => { rec.level = layoutLevel(l.id, rec.brick, rec.col); keep(l.id); changed(); });
    lrow.appendChild(b);
  });
  wrap.append(lrow, mk('small', 'pxnote', 'Ready-made walls to start from. One colour and Checks use the colour picked below.'));

  sec('Brick colour');
  const cw = mk('div', 'tggoods');
  const cols = () => {
    cw.textContent = '';
    COL_IDS.forEach((id, k) => {
      const c = colourOf(id), on = id === rec.col, b = pbtn('pxsbtn mtgoal' + (on ? ' sel' : '')), ic = mk('span', 'mtgic bkic');
      ic.innerHTML = brickIcon(c, colImg(rec, k));                                // from the COLOURS table and the gallery
      b.append(ic, mk('span', null, c.name)); b.setAttribute('aria-pressed', String(on));
      b.addEventListener('click', () => { rec.col = id; cols(); save(); }); cw.appendChild(b);
    });
  };
  wrap.appendChild(cw);

  choices('Brick size', BRICKS, 'brick', c => { const w = 112 / c.cols, h = 72 / c.rows * 1.1; return `<svg viewBox="0 0 48 24"><rect x="${24 - w / 2 * 1.4}" y="${12 - h / 2 * 1.4}" width="${w * 1.4}" height="${h * 1.4}" rx="2" fill="none"/></svg>`; }, '', () => {
    rec.level = made.layout ? layoutLevel(made.layout, rec.brick, made.level[0] ? made.level[0].col : rec.col) : made.size === rec.brick ? made.level.map(o => ({ ...o })) : regrid(made.level, made.size, rec.brick);
    changed();
  });
  wrap.appendChild(mk('small', 'pxnote', BRICKS.map(b => b.name + ' fits ' + b.cols + ' across and ' + b.rows + ' down').join(', ') + '. Your wall is kept when you change it.'));
  choices('Balls', [1, 2, 3].map(n => ({ id: n, name: n === 1 ? '1 ball' : n + ' balls' })), 'balls', c => '<svg viewBox="0 0 48 24">' + Array.from({ length: c.id }, (_, i) => `<circle cx="${24 + (i - (c.id - 1) / 2) * 13}" cy="12" r="4.5"/>`).join('') + '</svg>');
  wrap.appendChild(mk('small', 'pxnote', 'They\u2019re all in play at once, sent off one after another. The game ends when the last one is lost.'));
  choices('Paddle size', PADDLES, 'paddle', c => `<svg viewBox="0 0 48 24"><rect x="${24 - c.w / 9}" y="9" width="${c.w / 4.5}" height="6" rx="3"/></svg>`);
  choices('Starting ball speed', SPEEDS, 'speed', (c, i) => '<svg viewBox="0 0 48 24">' + Array.from({ length: i + 1 }, (_, j) => `<path d="M${21 - i * 5 + j * 10} 5l7 7-7 7"/>`).join('') + '</svg>', ' stk4');
  wrap.appendChild(mk('small', 'pxnote', RAMP_TEXT + ' This sets how fast it starts. Clearing the wall is worth ' + CLEAR_PTS + ' points, and it comes back.'));

  /* ---- Use Images (Premium): a picture for each colour on the wall (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, max: COL_IDS.length, count: () => COL_IDS.length, show: k => usesCol(rec, k), name: k => colourOf(COL_IDS[k]).name, colour: k => colourOf(COL_IDS[k]).c,
    title: k => 'Picture for the ' + colourOf(COL_IDS[k]).name.toLowerCase() + ' bricks', heading: 'Brick pictures',
    note: 'Tap a colour to give its bricks a picture. The picture is spread over all the bricks of that colour, so a wall of one colour makes one big picture to smash.',
    lockMsg: 'Picture bricks are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyBricks, changed: () => { cols(); drawPrev(); save(); }
  });

  cols(); drawPrev();
  sh.finish();
}
