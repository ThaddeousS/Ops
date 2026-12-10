// On-screen controls for platformers on touch screens: a left / right pad in the bottom right and a jump button in
// the bottom left (the only way to jump). Sideways auto-scrolling levels, where the screen sets the pace, get only
// the jump button. They replace tapping the level to jump or steer. Shown only while playing.
// addTouchPad(s) puts them over the game's canvas and returns a function the update loop calls every frame;
// the held directions are in s.pad ({ l, r }), a jump press sets s.jumpAt like the keyboard does.

const ARROW = '<svg viewBox="0 0 24 24"><path d="M12 6l7 9H5z"/></svg>';   // a solid triangle pointing up (turned per side)

export const touchScreen = () => matchMedia('(hover:none)').matches;

export function addTouchPad(s) {
  s.pad = { l: false, r: false };
  const host = s.game.canvas.parentElement; if (!host) return null;
  host.querySelectorAll('.tpad, .tjump').forEach(e => e.remove());              // a restarted scene: don't stack a second set
  const mk = (cls, html) => { const e = document.createElement('div'); e.className = cls; if (html) e.innerHTML = html; return e; };   // static trusted markup
  const pad = s.auto && s.hz ? null : mk('tpad'), arms = {};                    // sideways auto levels: the character only jumps
  if (pad) ['left', 'right'].forEach(d => { const a = mk('tarm ' + d, ARROW); pad.appendChild(a); arms[d] = a; });
  const jump = mk('tjump', '<svg viewBox="0 0 24 24"><path d="M12 5l7 9h-4v5H9v-5H5z"/></svg><span>Jump</span>');
  const els = [pad, jump].filter(Boolean);
  els.forEach(e => { e.hidden = true; e.setAttribute('aria-hidden', 'true'); host.appendChild(e); });
  const card = host.closest('.card');                                           // in the feed: the like / comment rail sits where the d-pad goes

  const press = () => { if (!s.editing && !s.finished) s.jumpAt = s.time.now; };
  // the pad follows one finger: the half it is on picks the direction, so sliding across switches it
  let padId = null;
  const show = (l, r) => {
    s.pad.l = l; s.pad.r = r;
    if (pad) { arms.left.classList.toggle('on', l); arms.right.classList.toggle('on', r); }
  };
  const aim = e => { const b = pad.getBoundingClientRect(), dx = (e.clientX - b.left) / b.width - .5; show(dx < -.06, dx > .06); };
  const release = e => { if (e.pointerId !== padId) return; padId = null; show(false, false); };
  if (pad) {
  pad.addEventListener('pointerdown', e => { if (padId != null) return; e.preventDefault(); padId = e.pointerId; try { pad.setPointerCapture(padId); } catch (_) {} aim(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === padId) aim(e); });
  pad.addEventListener('pointerup', release); pad.addEventListener('pointercancel', release); pad.addEventListener('lostpointercapture', release);
  }
  jump.addEventListener('pointerdown', e => { e.preventDefault(); jump.classList.add('on'); press(); });
  const lift = () => jump.classList.remove('on');
  jump.addEventListener('pointerup', lift); jump.addEventListener('pointercancel', lift); jump.addEventListener('pointerleave', lift);
  els.forEach(e => e.addEventListener('contextmenu', ev => ev.preventDefault()));   // a long press mustn't open the phone's menu

  let shown = null;
  const sync = () => {
    const on = !s.editing && !s.finished;
    if (on === shown) return; shown = on;
    els.forEach(e => { e.hidden = !on; });
    if (!on) { padId = null; show(false, false); lift(); }
    if (card) card.classList.toggle('padplay', on);
  };
  s.game.events.once('destroy', () => { els.forEach(e => e.remove()); if (card) card.classList.remove('padplay'); });
  sync();
  return sync;
}
