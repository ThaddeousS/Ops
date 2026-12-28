// On-screen controls for touch screens, shown only while playing (they replace tapping the level to jump or steer).
// Platformers: a left / right pad in the bottom right and a jump button in the bottom left (the only way to jump);
// sideways auto-scrolling levels, where the screen sets the pace, get only the jump button.
// Mazes: a four-way d-pad in the bottom right and no jump button; the maze still moves one grid cell per step.
// addTouchPad(s) puts them over the game's canvas and returns a function the update loop calls every frame;
// the held directions are in s.pad ({ l, r, u, d }), a jump press sets s.jumpAt like the keyboard does.

const ARROW = '<svg viewBox="0 0 24 24"><path d="M12 6l7 9H5z"/></svg>';   // a solid triangle pointing up (turned per side)

export const touchScreen = () => matchMedia('(hover:none)').matches;

// The controls' sizes for a game area of w x h px: u is the jump button's width and the pad's height (the pad is 1.9 u
// wide, a maze's d-pad 1.65 u), m the margin. Side by side they take 2.9 u, so u is held to where at least .8 u of the
// width stays free between them, and to a fifth of the height; big screens get slightly bigger ones.
export function padSize(w, h, maze) {
  const m = Math.round(Math.max(8, Math.min(18, w * .045, h * .035))), most = Math.max(92, Math.min(116, Math.min(w, h) * .14));
  return { m, u: Math.round(Math.max(40, Math.min(most, h * .2, (w - 2 * m) / (maze ? 2.6 : 3.7)))) };
}

export function addTouchPad(s) {
  s.pad = { l: false, r: false, u: false, d: false };
  const host = s.game.canvas.parentElement; if (!host) return null;
  host.querySelectorAll('.tpad, .tjump').forEach(e => e.remove());              // a restarted scene: don't stack a second set
  const mk = (cls, html) => { const e = document.createElement('div'); e.className = cls; if (html) e.innerHTML = html; return e; };   // static trusted markup
  const maze = !!s.topdown, dirs = maze ? ['up', 'left', 'right', 'down'] : ['left', 'right'];
  const pad = !maze && s.auto && s.hz ? null : mk(maze ? 'tpad cross' : 'tpad'), arms = {};   // sideways auto levels: the character only jumps
  if (pad) { dirs.forEach(d => { const a = mk('tarm ' + d, ARROW); pad.appendChild(a); arms[d] = a; }); if (maze) pad.appendChild(mk('tmid')); }
  const jump = maze ? null : mk('tjump', '<svg viewBox="0 0 24 24"><path d="M12 5l7 9h-4v5H9v-5H5z"/></svg><span>Jump</span>');
  const els = [pad, jump].filter(Boolean);
  els.forEach(e => { e.hidden = true; e.setAttribute('aria-hidden', 'true'); host.appendChild(e); });
  const fit = () => {                                                           // to the game area, not the window: a feed card is narrower than a phone held sideways
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    const { u, m } = padSize(w, h, maze);
    els.forEach(e => { e.style.setProperty('--tp', u + 'px'); e.style.setProperty('--tj', u + 'px'); e.style.setProperty('--tm', m + 'px'); });
  };
  const ro = new ResizeObserver(fit); ro.observe(host); fit();
  const card = host.closest('.card');                                           // in the feed: the like / comment rail sits where the pad goes

  // the pad follows one finger, so sliding across it switches direction. Platformer: the half under the finger.
  // Maze: the arm nearest the finger, one direction at a time (the maze moves along one axis only); the middle is neutral.
  let padId = null;
  const show = (l, r, u, d) => {
    Object.assign(s.pad, { l, r, u, d });
    if (pad) Object.entries({ left: l, right: r, up: u, down: d }).forEach(([k, on]) => arms[k] && arms[k].classList.toggle('on', on));
  };
  const aim = e => {
    const b = pad.getBoundingClientRect(), dx = (e.clientX - b.left) / b.width - .5, dy = (e.clientY - b.top) / b.height - .5;
    if (!maze) { show(dx < -.06, dx > .06, false, false); return; }
    if (Math.hypot(dx, dy) < .1) { show(false, false, false, false); return; }
    const h = Math.abs(dx) >= Math.abs(dy);
    show(h && dx < 0, h && dx > 0, !h && dy < 0, !h && dy > 0);
  };
  const release = e => { if (e.pointerId !== padId) return; padId = null; show(false, false, false, false); };
  if (pad) {
    pad.addEventListener('pointerdown', e => { if (padId != null) return; e.preventDefault(); padId = e.pointerId; try { pad.setPointerCapture(padId); } catch (_) {} aim(e); });
    pad.addEventListener('pointermove', e => { if (e.pointerId === padId) aim(e); });
    pad.addEventListener('pointerup', release); pad.addEventListener('pointercancel', release); pad.addEventListener('lostpointercapture', release);
  }
  const lift = () => { if (jump) jump.classList.remove('on'); };
  if (jump) {
    jump.addEventListener('pointerdown', e => { e.preventDefault(); jump.classList.add('on'); if (!s.editing && !s.finished) s.jumpAt = s.time.now; });
    jump.addEventListener('pointerup', lift); jump.addEventListener('pointercancel', lift); jump.addEventListener('pointerleave', lift);
  }
  els.forEach(e => e.addEventListener('contextmenu', ev => ev.preventDefault()));   // a long press mustn't open the phone's menu

  let shown = null;
  const sync = () => {
    const on = !s.editing && !s.finished && s.sys.settings.status === Phaser.Scenes.RUNNING;   // not while it's created or paused (the loading warm-up)
    if (on === shown) return; shown = on;
    els.forEach(e => { e.hidden = !on; });
    if (!on) { padId = null; show(false, false, false, false); lift(); }
    if (card) { card.classList.toggle('padplay', on); }
  };
  s.game.events.once('destroy', () => { ro.disconnect(); els.forEach(e => e.remove()); if (card) card.classList.remove('padplay'); });
  sync();
  return sync;
}
