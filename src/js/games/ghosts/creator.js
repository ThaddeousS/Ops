// The Ghost Hunt creator (view 'ghosts', #build-ghosts / #edit-<id>; a published one, #game-<id>, just plays), on the puzzle
// page (puzzshell.js). The preview shows every ghost going round its path: drag a path by its number (or focus it and use the
// arrow keys) to move it, tap the number to pick that ghost. Then how many, each one's patrol pattern and how far it goes,
// their speed, the background and music. Publishing: catch them all once.
import { shared } from '../../store/state.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { createView } from '../../view.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { BONUS, COUNT, LOOK_MS, PATTERNS, RIGHT, SIZES, SPEEDS, STARTER, TIME_MS, ghostsText, newGhost, newGhosts, pathOf, patternOf, sizeOf, speedOf, tidyGhost } from './logic.js';
import { ghostAt, ghostSvg, overText, patternSvg, playGhosts, tidyGhosts } from './engine.js';

export const stopGhosts = () => stopShell('ghview');

export function startGhosts() {
  stopGhosts();
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyGhosts({ mode: 'ghosts', speed: 'normal', level: STARTER, player: {}, ...(pub || dr || {}) });
  let got = 0, took = 0, check = false;
  const sh = puzzleShell({
    rec, cls: 'ghview', startText: '0 pts',
    play: (stage, r, cbs) => { check = cbs.verifying; return playGhosts(stage, r, {
      onStart: cbs.onStart, onScore: n => cbs.onScore(n + ' pts'), onFail: cbs.onFail,
      onOver: (p, n, ms, total) => { got = n; took = ms; if (n === total) cbs.onWin(p); else cbs.onLose(p); }
    }); },
    loseTitle: () => 'Time\u2019s up!', loseText: p => overText(got, rec.level.length, took) + (check ? ' Catch them all to publish.' : ' ' + p + ' points.'),
    verifyMsg: 'Publish check: catch them all',
    winTitle: p => p + ' points!', winText: () => overText(got, rec.level.length, took),
    playMsg: () => 'Find the ghosts',
    title: 'Make a Ghost Hunt', sub: 'Players watch the ghosts for ' + LOOK_MS / 1000 + ' seconds. Then the ghosts vanish and the lights go out, but they keep moving the same way. Players have ' + TIME_MS / 1000 + ' seconds to find them with a flashlight, holding it on each one for a moment to catch it. Each ghost is worth ' + RIGHT + ' points, and catching them all adds ' + BONUS + ' for every second left.',
    askText: 'To publish, play your game and catch every ghost in time.',
    notPub: 'Not published. Catch every ghost to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Midnight Manor', defName: 'My ghost hunt'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let sel = 0, paths = [];

  /* ---- the preview: the paths and the ghosts on them (an SVG as wide and tall as the picture), and a handle in each path's middle */
  const view = mk('div', 'ghpaths'), spots = mk('div', 'ghspots'); prev.append(view, spots);
  const line = o => 'M' + pathOf(o).one.map(([x, y]) => (x * 300).toFixed(1) + ' ' + (y * 300).toFixed(1)).join('L');
  const drawPaths = () => {
    paths = rec.level.map(pathOf);
    view.innerHTML = '<svg viewBox="0 0 300 300">' + rec.level.map((o, k) => `<path class="ghline${k === sel ? ' on' : ''}" d="${line(o)}"/>`).join('') + rec.level.map((o, k) => `<g class="ghg">${ghostAt(k, 0, 0, 38)}</g>`).join('') + '</svg>';   // from clamped numbers and the tables
    step(performance.now());
  };
  const step = now => [...view.querySelectorAll('.ghg')].forEach((el, k) => { const p = paths[k]; if (!p) return; const [x, y] = p.at(still ? 0 : speedOf(rec.speed).v * now / 1000 + p.len * k * .37); el.setAttribute('transform', `translate(${(x * 300).toFixed(1)} ${(y * 300).toFixed(1)})`); });
  const tick = now => { if (!view.isConnected) return; if (!still && !createView.classList.contains('pxplaying')) step(now); requestAnimationFrame(tick); };
  const drawHandles = () => {
    spots.textContent = '';
    rec.level.forEach((_, k) => {
      const b = pbtn('ghone', String(k + 1)), at = () => { b.style.left = rec.level[k].x * 100 + '%'; b.style.top = rec.level[k].y * 100 + '%'; };
      b.classList.toggle('sel', k === sel); b.setAttribute('aria-label', 'Ghost ' + (k + 1) + ', ' + patternOf(rec.level[k].p).name + '. Drag or use the arrow keys to move its path, press to pick it');
      const to = (x, y) => { rec.level[k] = tidyGhost({ ...rec.level[k], x, y }); at(); drawPaths(); };
      let d = null, moved = false;
      b.addEventListener('pointerdown', e => { if (d || e.button) return; const o = rec.level[k]; d = { id: e.pointerId, px: e.clientX, py: e.clientY, x: o.x, y: o.y }; moved = false; try { b.setPointerCapture(e.pointerId); } catch (err) {} });
      b.addEventListener('pointermove', e => {
        if (!d || e.pointerId !== d.id) return;
        const dx = e.clientX - d.px, dy = e.clientY - d.py; if (!moved && Math.hypot(dx, dy) < 5) return;
        if (!moved) { moved = true; b.classList.add('drag'); pick(k); }
        to(d.x + dx / spots.clientWidth, d.y + dy / spots.clientHeight);
      });
      const up = e => { if (!d || e.pointerId !== d.id) return; d = null; b.classList.remove('drag'); if (moved) save(); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
      b.addEventListener('click', e => { if (moved && e.detail) { moved = false; return; } pick(k); });
      b.addEventListener('keydown', e => {
        const s = e.shiftKey ? .05 : .01, m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (!m) return;
        e.preventDefault(); e.stopPropagation(); to(rec.level[k].x + m[0], rec.level[k].y + m[1]); save();
      });
      at(); spots.appendChild(b);
    });
  };
  const pick = k => { sel = k; [...spots.children].forEach((b, i) => b.classList.toggle('sel', i === k)); drawPaths(); choices(); };
  const redraw = () => { if (sel >= rec.level.length) sel = 0; drawPaths(); drawHandles(); choices(); hv.textContent = String(rec.level.length); };
  wrap.append(prev, mk('small', 'pxnote', 'Drag a number to move that ghost\u2019s path. Tap it to pick the ghost, then choose its pattern below. Paths stretch to fit each player\u2019s screen.'));

  const button = (row, cls, icon, name, on, go) => { const b = pbtn('pxsbtn' + cls), ic = mk('span', cls ? 'mtgic' : 'stkic'); ic.innerHTML = icon; b.append(ic, mk('span', null, name)); b.classList.toggle('sel', on); b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', go); row.appendChild(b); };   // icons from the tables

  /* ---- each ghost's pattern */
  sec('Patrol patterns');
  const who = mk('div', 'ghwho'), pats = mk('div', 'tggoods'), sizes = mk('div', 'pxsizes'), title = mk('b'), face = mk('span', 'ghface'), far = mk('div', 'dgslide', 'How far it goes'), all1 = pbtn('pxgo skmix', 'Use this pattern for all');
  const change = o => { rec.level[sel] = tidyGhost({ ...rec.level[sel], ...o }); redraw(); save(); };
  const turn = (d, label, path) => { const b = pbtn('sqarrow'); b.setAttribute('aria-label', label); b.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + path + '"/></svg>'; b.addEventListener('click', () => pick((sel + d + rec.level.length) % rec.level.length)); return b; };   // static trusted markup
  title.setAttribute('role', 'status'); who.append(turn(-1, 'The ghost before', 'M15 5l-7 7 7 7'), face, title, turn(1, 'The next ghost', 'M9 5l7 7-7 7'));
  const choices = () => {
    const o = rec.level[sel]; pats.textContent = sizes.textContent = '';
    face.innerHTML = ghostSvg(sel); title.textContent = 'Ghost ' + (sel + 1) + ' of ' + rec.level.length;
    PATTERNS.forEach(p => button(pats, ' mtgoal', patternSvg(p.id), p.name, p.id === o.p, () => change({ p: p.id })));
    SIZES.forEach(s => button(sizes, '', `<svg viewBox="0 0 60 30"><path d="M${30 - s.r * 80} 15H${30 + s.r * 80}" stroke="#c9b6ff" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="6 5"/></svg>`, s.name, s.id === sizeOf(o.s).id, () => change({ s: s.id })));
  };
  all1.addEventListener('click', () => { const { p, s } = rec.level[sel]; rec.level = rec.level.map(o => tidyGhost({ ...o, p, s })); redraw(); save(); });
  wrap.append(who, pats, far, sizes, all1);

  /* ---- how many: `all` keeps the ones slid away, so sliding back up brings them back */
  const h = sec('Ghosts '), hv = mk('b'), r = mk('input', 'pxrange'), rl = mk('div', 'pxrl'), all = rec.level.slice(); h.appendChild(hv);
  r.type = 'range'; r.min = COUNT.min; r.max = COUNT.max; r.step = 1; r.value = rec.level.length; r.setAttribute('aria-label', 'Number of ghosts');
  rl.append(mk('span', null, COUNT.min + ' \u00b7 easy'), mk('span', null, COUNT.max + ' \u00b7 hard'));
  r.addEventListener('input', () => { all.splice(0, rec.level.length, ...rec.level); while (all.length < +r.value) all.push(newGhost(all)); rec.level = all.slice(0, +r.value); redraw(); });
  r.addEventListener('change', save);
  const mixUp = pbtn('pxgo skmix', 'Shuffle patterns and places'); mixUp.addEventListener('click', () => { rec.level = newGhosts(rec.level.length); redraw(); save(); });
  wrap.append(r, rl, mk('small', 'pxnote', 'How many ghosts players have to catch.'), mixUp);

  sec('Ghost speed');
  const speeds = mk('div', 'pxsizes'), chev = i => '<svg viewBox="0 0 48 24" fill="none" stroke="#c9b6ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' + Array.from({ length: i + 1 }, (_, j) => `<path d="M${21 + (j - i / 2) * 10} 5l7 7-7 7"/>`).join('') + '</svg>';
  const drawSpeeds = () => { speeds.textContent = ''; SPEEDS.forEach((s, i) => button(speeds, '', chev(i), s.name, s.id === rec.speed, () => { rec.speed = s.id; drawSpeeds(); save(); })); };
  drawSpeeds(); wrap.append(speeds);

  if (!rec.level.length) rec.level = newGhosts(COUNT.min);
  redraw(); requestAnimationFrame(tick);
  sh.finish(() => {});                                                           // the Background tab shows its picture behind the preview by itself
}
