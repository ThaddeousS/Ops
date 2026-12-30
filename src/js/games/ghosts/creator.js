// The Ghost Hunt creator (view 'ghosts', #build-ghosts / #edit-<id>; a published one, #game-<id>, just plays), on the puzzle
// page (puzzshell.js). The preview shows every ghost going round its path: drag a ghost, its path or its
// number to move the ghost and its pattern together (or focus the number and use the arrow keys), tap one to pick that ghost. Then how many, each one's patrol pattern, the pattern's size and the ghost's,
// their speed, the flashlight (how large its light is, how long to hold it on a ghost), the background and music. Publishing: catch them all once.
import { shared } from '../../store/state.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { createView } from '../../view.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { BONUS, COUNT, GLOW, HOLD, LIGHT, LOOK_MS, PATTERNS, REACH, RIGHT, SIZE, SPEEDS, STARTER, TIME_MS, ghostsText, newGhost, newGhosts, pathOf, patternOf, speedOf, tidyGhost } from './logic.js';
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
  let sel = 0, paths = [], hold = null, last = 0;                                 // hold: the ghost being dragged
  const torch = mk('div'), lit = () => { const s = torch.closest('.pxsect'); return !!s && !s.hidden && !createView.classList.contains('cpshut'); };   // is the Flashlight tab open? Then the preview shows the light
  const gone = Array.from({ length: COUNT.max }, (_, k) => k * .37);              // how far round its path each ghost is, in laps

  /* ---- the preview: the paths and the ghosts on them (an SVG as wide and tall as the picture), and a handle in each path's middle */
  const view = mk('div', 'ghpaths'), spots = mk('div', 'ghspots'); prev.append(view, spots);
  const line = o => 'M' + pathOf(o).one.map(([x, y]) => (x * 300).toFixed(1) + ' ' + (y * 300).toFixed(1)).join('L');
  const drawPaths = () => {
    paths = rec.level.map(pathOf);
    view.innerHTML = '<svg viewBox="0 0 300 300">' + rec.level.map((o, k) => `<path class="ghline${k === sel ? ' on' : ''}" d="${line(o)}"/>`).join('') + rec.level.map((o, k) => `<g class="ghg">${ghostAt(k, 0, 0, 38 * o.g / 100)}</g>`).join('') + '<g class="ghlight"><circle class="ghglow"/><circle class="ghring" pathLength="100" transform="rotate(-90)"/></g></svg>';   // from clamped numbers and the tables
    step(performance.now());
  };
  const where = k => paths[k].at(still ? 0 : gone[k] * paths[k].len);
  const step = now => {                                                          // the one being dragged stays put on its path, under the finger
    const dt = Math.min(100, now - last); last = now;
    [...view.querySelectorAll('.ghg')].forEach((el, k) => { if (!paths[k]) return; if (!(hold && hold.k === k)) gone[k] = (gone[k] + speedOf(rec.speed).v * dt / 1000 / paths[k].len) % 1; const [x, y] = where(k); el.setAttribute('transform', `translate(${(x * 300).toFixed(1)} ${(y * 300).toFixed(1)})${k === sel && lit() ? ' scale(1.3)' : ''}`); });   // 1.3: its size in the game
    const beam = view.querySelector('.ghlight'), on = lit(); beam.style.display = on ? '' : 'none'; if (!on) return;
    const [x, y] = where(sel), [glow, ring] = beam.children, t = now / 1000 % (rec.hold + .7);   // the light on the picked ghost, as large as in a game on a square screen; the ring fills in the time it takes, stays a moment, and starts over
    beam.setAttribute('transform', `translate(${(x * 300).toFixed(1)} ${(y * 300).toFixed(1)})`); glow.setAttribute('r', 300 * LIGHT * rec.light / 100);
    ring.setAttribute('r', 33.7 * rec.level[sel].g / 100); ring.setAttribute('stroke-dasharray', (still ? 100 : Math.min(100, t / rec.hold * 100)).toFixed(1) + ' 200');
  };
  const tick = now => { if (!view.isConnected) return; if (!still && !createView.classList.contains('pxplaying')) step(now); requestAnimationFrame(tick); };
  const moveTo = (k, x, y) => { const o = rec.level[k] = tidyGhost({ ...rec.level[k], x, y }), b = spots.children[k]; b.style.left = o.x * 100 + '%'; b.style.top = o.y * 100 + '%'; drawPaths(); };
  const drawHandles = () => {
    spots.textContent = '';
    rec.level.forEach((_, k) => {
      const b = pbtn('ghone', String(k + 1)), at = () => { b.style.left = rec.level[k].x * 100 + '%'; b.style.top = rec.level[k].y * 100 + '%'; };
      b.classList.toggle('sel', k === sel); b.setAttribute('aria-label', 'Ghost ' + (k + 1) + ', ' + patternOf(rec.level[k].p).name + '. Drag or use the arrow keys to move its path, press to pick it');
      b.addEventListener('click', e => { if (!e.detail) pick(k); });              // Enter or Space; taps are the preview's (below)
      b.addEventListener('keydown', e => {
        const s = e.shiftKey ? .05 : .01, m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (!m) return;
        e.preventDefault(); e.stopPropagation(); moveTo(k, rec.level[k].x + m[0], rec.level[k].y + m[1]); save();
      });
      at(); spots.appendChild(b);
    });
  };
  const pick = k => { sel = k; [...spots.children].forEach((b, i) => b.classList.toggle('sel', i === k)); drawPaths(); choices(); };
  /* ---- dragging a ghost with its pattern: by its number, by the ghost, or anywhere on its path */
  const hit = (e, touch) => {                                                    // the ghost whose number, picture or path is there; -1: none
    const b = spots.getBoundingClientRect(), X = e.clientX - b.left, Y = e.clientY - b.top, slack = touch ? 18 : 10;
    const best = (reach, far) => rec.level.map((o, k) => [far(o, k) - (k === sel ? 3 : 0), k]).filter(q => q[0] <= reach).sort((p, q) => p[0] - q[0])[0];   // the picked one wins a near tie
    const seg = ([ax, ay], [bx, by]) => { const x = bx - ax, y = by - ay, t = Math.max(0, Math.min(1, ((X - ax) * x + (Y - ay) * y) / (x * x + y * y || 1))); return Math.hypot(ax + x * t - X, ay + y * t - Y); };
    const px = ([x, y]) => [x * b.width, y * b.height], near = p => { const q = px(p); return Math.hypot(q[0] - X, q[1] - Y); };
    const h = best(16 + slack / 3, o => near([o.x, o.y])) || best(slack / 3, (o, k) => near(where(k)) - b.width * .065 * o.g / 100) || best(slack, (o, k) => { const q = paths[k].one.map(px); return Math.min(...q.slice(1).map((p, i) => seg(q[i], p))); });
    return h ? h[1] : -1;
  };
  prev.addEventListener('touchstart', e => { if (hit(e.touches[0], true) >= 0) e.preventDefault(); }, { passive: false });   // drags the ghost, not the page
  prev.addEventListener('pointerdown', e => {
    if (hold || e.button) return; const k = hit(e, e.pointerType !== 'mouse'); if (k < 0) return;
    const o = rec.level[k]; hold = { k, id: e.pointerId, px: e.clientX, py: e.clientY, x: o.x, y: o.y, moved: false }; pick(k);
    try { prev.setPointerCapture(e.pointerId); } catch (err) {}
  });
  prev.addEventListener('pointermove', e => {
    if (!hold) { if (e.pointerType === 'mouse') prev.style.cursor = hit(e, false) >= 0 ? 'grab' : ''; return; }
    if (e.pointerId !== hold.id) return;
    const dx = e.clientX - hold.px, dy = e.clientY - hold.py; if (!hold.moved && Math.hypot(dx, dy) < 5) return;
    if (!hold.moved) { hold.moved = true; prev.style.cursor = 'grabbing'; spots.children[hold.k].classList.add('drag'); }
    moveTo(hold.k, hold.x + dx / spots.clientWidth, hold.y + dy / spots.clientHeight);
  });
  const drop = e => { if (!hold || e.pointerId !== hold.id) return; const h = hold; hold = null; prev.style.cursor = ''; spots.children[h.k].classList.remove('drag'); if (h.moved) save(); };
  prev.addEventListener('pointerup', drop); prev.addEventListener('pointercancel', drop);
  const redraw = () => { if (sel >= rec.level.length) sel = 0; drawPaths(); drawHandles(); choices(); hv.textContent = String(rec.level.length); };
  wrap.append(prev, mk('small', 'pxnote', 'Drag a ghost to move it and its pattern. Tap one to pick it, then choose its pattern below. Up to half of a pattern can be off the screen.'));

  const button = (row, cls, icon, name, on, go) => { const b = pbtn('pxsbtn' + cls), ic = mk('span', cls ? 'mtgic' : 'stkic'); ic.innerHTML = icon; b.append(ic, mk('span', null, name)); b.classList.toggle('sel', on); b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', go); row.appendChild(b); };   // icons from the tables

  /* ---- each ghost's pattern */
  sec('Patterns and sizes');
  const who = mk('div', 'ghwho'), pats = mk('div', 'tggoods'), sizes = mk('div', 'ghsizes'), title = mk('b'), face = mk('span', 'ghface'), all1 = pbtn('pxgo skmix', 'Use for all ghosts');
  const change = o => { rec.level[sel] = tidyGhost({ ...rec.level[sel], ...o }); redraw(); save(); };
  const turn = (d, label, path) => { const b = pbtn('sqarrow'); b.setAttribute('aria-label', label); b.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + path + '"/></svg>'; b.addEventListener('click', () => pick((sel + d + rec.level.length) % rec.level.length)); return b; };   // static trusted markup
  title.setAttribute('role', 'status'); who.append(turn(-1, 'The ghost before', 'M15 5l-7 7 7 7'), face, title, turn(1, 'The next ghost', 'M9 5l7 7-7 7'));
  const sliders = [];                                                            // the picked ghost's sizes
  const slider = (name, key, { min, max, def }) => {
    const box = mk('div'), lab = mk('div', 'dgslide'), v = mk('b'), r = mk('input', 'pxrange'); let was = null; lab.append(mk('span', null, name), v);
    r.type = 'range'; r.min = min; r.max = max; r.step = 1; r.setAttribute('aria-label', name);
    const show = () => { r.value = rec.level[sel][key]; v.textContent = Math.round(rec.level[sel][key] / def * 100) + '%'; r.setAttribute('aria-valuetext', v.textContent); };
    r.addEventListener('input', () => { was = was || { ...rec.level[sel] }; const o = tidyGhost({ ...was, [key]: +r.value }); rec.level[sel] = o; moveTo(sel, o.x, o.y); show(); });   // from where it was before the drag: sliding back puts it back
    r.addEventListener('change', () => { was = null; save(); });
    box.append(lab, r); sizes.appendChild(box); sliders.push(show);
  };
  slider('Ghost size', 'g', SIZE); slider('Pattern size', 'r', REACH);
  const choices = () => {
    const o = rec.level[sel]; pats.textContent = ''; sliders.forEach(f => f());
    face.innerHTML = ghostSvg(sel); title.textContent = 'Ghost ' + (sel + 1) + ' of ' + rec.level.length;
    PATTERNS.forEach(p => button(pats, ' mtgoal', patternSvg(p.id), p.name, p.id === o.p, () => change({ p: p.id })));
  };
  all1.addEventListener('click', () => { const { p, r, g } = rec.level[sel]; rec.level = rec.level.map(o => tidyGhost({ ...o, p, r, g })); redraw(); save(); });
  wrap.append(who, pats, sizes, all1, mk('small', 'pxnote', 'Use for all ghosts gives every ghost this one\u2019s pattern and sizes. Bigger ghosts are easier to find.'));

  /* ---- how many: `all` keeps the ones slid away, so sliding back up brings them back */
  const h = sec('Ghosts '), hv = mk('b'), r = mk('input', 'pxrange'), rl = mk('div', 'pxrl'), all = rec.level.slice(); h.appendChild(hv);
  r.type = 'range'; r.min = COUNT.min; r.max = COUNT.max; r.step = 1; r.value = rec.level.length; r.setAttribute('aria-label', 'Number of ghosts');
  rl.append(mk('span', null, COUNT.min + ' \u00b7 easy'), mk('span', null, COUNT.max + ' \u00b7 hard'));
  r.addEventListener('input', () => { all.splice(0, rec.level.length, ...rec.level); while (all.length < +r.value) all.push(newGhost(all)); rec.level = all.slice(0, +r.value); redraw(); });
  r.addEventListener('change', save);
  const mixUp = pbtn('pxgo skmix', 'Shuffle patterns and places'); mixUp.addEventListener('click', () => { rec.level = newGhosts(rec.level.length).map((o, k) => tidyGhost({ ...o, g: rec.level[k].g }, true)); redraw(); save(); });
  wrap.append(r, rl, mk('small', 'pxnote', 'How many ghosts players have to catch.'), mixUp);

  sec('Ghost speed');
  const speeds = mk('div', 'pxsizes'), chev = i => '<svg viewBox="0 0 48 24" fill="none" stroke="#c9b6ff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' + Array.from({ length: i + 1 }, (_, j) => `<path d="M${21 + (j - i / 2) * 10} 5l7 7-7 7"/>`).join('') + '</svg>';
  const drawSpeeds = () => { speeds.textContent = ''; SPEEDS.forEach((s, i) => button(speeds, '', chev(i), s.name, s.id === rec.speed, () => { rec.speed = s.id; drawSpeeds(); save(); })); };
  drawSpeeds(); wrap.append(speeds);

  /* ---- the flashlight */
  sec('Flashlight');
  const knob = (name, min, max, lo, hi, get, set, text) => {
    const lab = mk('div', 'dgslide'), v = mk('b'), r = mk('input', 'pxrange'), ends = mk('div', 'pxrl'); lab.append(mk('span', null, name), v); ends.append(mk('span', null, lo), mk('span', null, hi));
    r.type = 'range'; r.min = min; r.max = max; r.step = 1; r.value = get(); r.setAttribute('aria-label', name);
    const show = () => { v.textContent = text(); r.setAttribute('aria-valuetext', v.textContent); };
    r.addEventListener('input', () => { set(+r.value); show(); step(performance.now()); }); r.addEventListener('change', save); show(); torch.append(lab, r, ends);
  };
  knob('Light size', GLOW.min, GLOW.max, 'small \u00b7 hard', 'large \u00b7 easy', () => rec.light, v => { rec.light = v; }, () => rec.light + '%');
  knob('Time to catch a ghost', HOLD.min * 10, HOLD.max * 10, HOLD.min + ' sec \u00b7 easy', HOLD.max + ' sec \u00b7 hard', () => Math.round(rec.hold * 10), v => { rec.hold = v / 10; }, () => rec.hold.toFixed(1) + ' sec');   // by tenths of a second
  wrap.append(torch, mk('small', 'pxnote', 'How long players have to keep the light on a ghost to catch it. The preview shows both on the ghost you picked.'));

  if (!rec.level.length) rec.level = newGhosts(COUNT.min);
  redraw(); requestAnimationFrame(tick);
  sh.finish(() => {});                                                           // the Background tab shows its picture behind the preview by itself
}
