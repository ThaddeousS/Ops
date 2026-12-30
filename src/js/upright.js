// Keeps the app upright on a phone (since 2026-12-30): turned on its side, the phone still shows the app the tall way, as
// if rotation were locked. Browsers only let a page lock rotation in full screen (and never on an iPhone), so the page
// is turned back instead: <html class="sideways"> gives body the upright size and rotates it (base.css), and this file
// makes everything that depends on direction agree, so the rest of the app never has to know:
//   - positions: clientX / clientY (and pageX, x...) of mouse, pointer and touch events, getBoundingClientRect,
//     elementFromPoint, innerWidth / innerHeight are all given as seen in the upright app
//   - size media queries: width and height are swapped in the stylesheets' rules while sideways
//   - swipes in the feeds (.feed): done here, because browsers snap a turned page to the wrong slide
//   - CSS sizes: styles use var(--vw) / var(--vh) and var(--sat) / --sar / --sab / --sal (safe areas), never vw, vh,
//     dvh or env(safe-area-inset-*) themselves
// No imports; main.js loads it first. A getScreenCTM() isn't corrected (browsers disagree on it): use svgMap(svg).
const SMALL = 600;                                                  // a phone: a touch screen whose short side is at most this
const isPhone = () => matchMedia('(hover:none) and (pointer:coarse)').matches && Math.min(screen.width, screen.height) <= SMALL;
const getter = (o, k) => { for (; o; o = Object.getPrototypeOf(o)) { const d = Object.getOwnPropertyDescriptor(o, k); if (d) return d.get; } };
const realW = getter(window, 'innerWidth').bind(window), realH = getter(window, 'innerHeight').bind(window);
let turn = 0;                                                       // how far the phone is turned: 0, 90 (its top to the left) or 270 (to the right)

const angle = () => {
  const a = screen.orientation && typeof screen.orientation.angle === 'number' ? screen.orientation.angle : window.orientation || 0;
  return (a + 360) % 360;
};
// a point on the screen as a point in the upright app, and back
const inX = (x, y) => turn === 90 ? realH() - y : turn ? y : x, inY = (x, y) => turn === 90 ? x : turn ? realW() - x : y;
const outX = (x, y) => turn === 90 ? y : turn ? realW() - y : x, outY = (x, y) => turn === 90 ? realH() - x : turn ? x : y;

/* ---- positions */
function patchPoints(proto) {
  [['clientX', 'clientY'], ['pageX', 'pageY'], ['x', 'y']].forEach(([kx, ky]) => {
    const dx = Object.getOwnPropertyDescriptor(proto, kx), dy = Object.getOwnPropertyDescriptor(proto, ky);
    if (!dx || !dy || !dx.get) return;
    Object.defineProperty(proto, kx, { ...dx, get() { const v = dx.get.call(this); return turn ? inX(v, dy.get.call(this)) : v; } });
    Object.defineProperty(proto, ky, { ...dy, get() { const v = dy.get.call(this); return turn ? inY(dx.get.call(this), v) : v; } });
  });
}
function patch() {
  patchPoints(MouseEvent.prototype); if (window.Touch) patchPoints(Touch.prototype);
  const rect = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function () {
    const r = rect.call(this); if (!turn || !(r.width || r.height || r.left || r.top)) return r;   // all 0: not shown
    const x1 = inX(r.left, r.top), y1 = inY(r.left, r.top), x2 = inX(r.right, r.bottom), y2 = inY(r.right, r.bottom);
    return new DOMRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
  };
  const at = document.elementFromPoint;
  document.elementFromPoint = (x, y) => at.call(document, outX(x, y), outY(x, y));
  Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => turn ? realH() : realW() });
  Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => turn ? realW() : realH() });
}
// where an svg's own units are on the page: x = e + a * unit, y = f + d * unit (its viewBox fitted whole, centred)
export function svgMap(svg) {
  const r = svg.getBoundingClientRect(), v = svg.viewBox.baseVal;
  if (!r.width || !r.height || !v.width || !v.height) return null;
  const k = Math.min(r.width / v.width, r.height / v.height);
  return { a: k, d: k, e: r.left + (r.width - v.width * k) / 2 - v.x * k, f: r.top + (r.height - v.height * k) / 2 - v.y * k };
}

/* ---- media queries */
const other = { width: 'height', height: 'width' };
const swapped = q => q.replace(/(min|max)-(width|height|aspect-ratio)\s*:\s*([^)]+)/g, (all, m, k, v) => {
  if (k !== 'aspect-ratio') return m + '-' + other[k] + ':' + v;
  const [a, b = '1'] = v.split('/').map(s => s.trim());
  return (m === 'min' ? 'max' : 'min') + '-aspect-ratio:' + b + '/' + a;
});
let rules = null;                                                   // [rule, its own query, the swapped one]
function findRules() {
  rules = [];
  const walk = list => [...list].forEach(r => {
    if (r.media && r.cssRules) { const q = r.media.mediaText, s = swapped(q); if (s !== q) rules.push([r, q, s]); }
    if (r.cssRules) walk(r.cssRules);
  });
  [...document.styleSheets].forEach(s => { let l; try { l = s.cssRules; } catch (e) { return; } walk(l); });
}

/* ---- swiping a feed (the games, Watch runs) while sideways: it follows the finger, then goes on to the next slide or back */
const FLICK = .3, FAR = .25;                                        // a swipe counts when it's this fast (px / ms) or this far (of the slide's height)
let swipe = null;
const scrolls = (el, dy) => el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY) && (dy < 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0);
// the feed a finger moving by dy moves: none over something that takes the drag itself (a game, a list that can scroll)
function feedOf(target, dy) {
  for (let el = target; el && el.nodeType === 1; el = el.parentElement) {
    if (el.classList.contains('feed')) return getComputedStyle(el).overflowY === 'hidden' ? null : el;
    if (getComputedStyle(el).touchAction === 'none' || el.matches('input,textarea') || scrolls(el, dy)) return null;
  }
  return null;
}
function swipes() {
  const on = (t, f) => document.addEventListener(t, f, { passive: false });
  on('touchstart', e => {
    if (swipe && swipe.feed) end();                                  // a second finger ends it
    swipe = turn && e.touches.length === 1 ? { target: e.target, y0: e.touches[0].clientY, feed: null, last: [] } : null;
  });
  on('touchmove', e => {
    if (!swipe || !turn) return;
    const y = e.touches[0].clientY, dy = y - swipe.y0;
    if (!swipe.feed) {
      const f = dy ? feedOf(swipe.target, dy) : null;
      if (!f) { if (dy) swipe = null; return; }
      swipe.feed = f; swipe.top = f.scrollTop; swipe.at = Math.round(f.scrollTop / f.clientHeight);
      f.style.scrollSnapType = 'none';
    }
    if (e.cancelable) e.preventDefault();
    swipe.feed.scrollTop = swipe.top - dy; swipe.dy = dy;
    swipe.last.push([e.timeStamp, y]); while (swipe.last.length > 2 && e.timeStamp - swipe.last[0][0] > 100) swipe.last.shift();
  });
  const end = () => {
    const s = swipe; swipe = null; if (!s || !s.feed) return;
    const f = s.feed, a = s.last[0], b = s.last[s.last.length - 1], v = b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
    const go = Math.abs(v) > FLICK ? -Math.sign(v) : Math.abs(s.dy) > f.clientHeight * FAR ? -Math.sign(s.dy) : 0;
    const last = Math.round(f.scrollHeight / f.clientHeight) - 1, top = Math.max(0, Math.min(last, s.at + (go === -Math.sign(s.dy) ? go : 0))) * f.clientHeight;
    f.scrollTo({ top, behavior: 'smooth' });
    clearTimeout(f.snapT); f.snapT = setTimeout(() => { if (!swipe || swipe.feed !== f) f.style.scrollSnapType = ''; }, 700);   // the browser's own snapping again, once it's there
  };
  on('touchend', end); on('touchcancel', end);
}

function update() {
  const a = angle(), t = (a === 90 || a === 270) && realW() > realH() && isPhone() ? a : 0;
  if (t === turn) return;
  const was = turn; turn = t;
  const c = document.documentElement.classList;
  c.toggle('sideways', !!t); c.toggle('left', t === 90); c.toggle('right', t === 270);
  if (!was !== !t) { if (!rules) findRules(); rules.forEach(([r, q, s]) => { r.media.mediaText = t ? s : q; }); }
  dispatchEvent(new Event('resize'));                               // whoever measured before the turn measures again
}
patch(); swipes(); update();
addEventListener('resize', update);
addEventListener('orientationchange', update);
if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', update);
