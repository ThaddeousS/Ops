// The license of a music track that must be shown with it (assets/music/<id>.license.txt, licenseOf in sfx.js): a small
// pop-up over the track's button in the creators' Music sections. Hovering shows it; so does a tap on a touch screen, or
// reaching the button with the keyboard. It stays while the pointer is on it, so its link can be opened.
// One pop-up on the page and one set of listeners: the level creator draws its cards anew on every pick.
import { mk } from '../feed.js';
import { licenseOf } from './sfx.js';

const HIDE_MS = 250;                                                // time to move from the button to the pop-up
let tip = null, timer = 0;
const hide = () => { clearTimeout(timer); timer = 0; if (tip) tip.hidden = true; };
const hideSoon = () => { if (!timer && tip && !tip.hidden) timer = setTimeout(hide, HIDE_MS); };
const keep = () => { clearTimeout(timer); timer = 0; };
const hit = e => (e.target instanceof Element ? e.target : null);

function show(btn) {
  keep();
  tip.textContent = '';
  licenseOf(btn.dataset.license).split('\n').forEach(line => {
    const row = mk('span');
    if (/^https?:\/\/\S+$/.test(line)) { const a = mk('a', null, line); a.href = line; a.target = '_blank'; a.rel = 'noopener noreferrer'; row.appendChild(a); }
    else row.textContent = line;
    tip.appendChild(row);
  });
  tip.hidden = false;
  const r = btn.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, gap = 8;
  tip.style.left = Math.max(gap, Math.min(innerWidth - w - gap, r.left + r.width / 2 - w / 2)) + 'px';
  tip.style.top = (r.top - h - gap >= gap ? r.top - h - gap : Math.min(innerHeight - h - gap, r.bottom + gap)) + 'px';
}
function setUp() {
  tip = mk('div', 'lictip'); tip.setAttribute('role', 'tooltip'); tip.hidden = true; document.body.appendChild(tip);
  const over = e => {
    const el = hit(e), btn = el && el.closest('[data-license]');
    if (btn) show(btn); else if (el && tip.contains(el)) keep(); else hideSoon();
  };
  document.addEventListener('pointerover', over);
  document.documentElement.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hideSoon(); });   // out of the window (a lifted finger also "leaves")
  document.addEventListener('focusin', e => { const el = hit(e); if (el && el.matches(':focus-visible')) over(e); });
  document.addEventListener('scroll', hide, { capture: true, passive: true });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  addEventListener('hashchange', hide);
}

// gives a track's button its license pop-up, when the track has a license to show
export function licensed(btn, id) {
  const text = licenseOf(id);
  if (!text) return;
  if (!tip) setUp();
  btn.dataset.license = id;
  btn.setAttribute('aria-description', text);
}
