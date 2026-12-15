// Profile card looks: a background for the card and a badge on the letter avatar.
// Chosen on the Edit profile page (#profile-edit), saved in the player's store under 'profile' ({bg, badge}),
// and shown on your own profile card and on your friends' view of your profile.
// Premium items can be previewed on the Edit profile page but only applied with Premium unlocked. There is no
// subscription yet: hasPremium() reads a 'premium' flag on the account, which the server doesn't set so far.
// A premium id saved without Premium is ignored, the same as an unknown one.
import { store, getAccount, apiUrl } from '../../store/store.js';

const svgUrl = svg => 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';

// ---- backgrounds: css is the card's CSS background
const STARS = '<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140"><g fill="#fff">'
  + [[12, 18, 1.4, .9], [48, 9, .9, .6], [83, 30, 1.6, 1], [121, 14, 1, .7], [30, 54, 1, .5], [66, 66, 1.8, .95], [104, 58, .8, .6], [16, 96, 1.2, .8], [52, 112, .9, .5], [90, 100, 1.3, .85], [128, 92, .9, .6], [72, 132, 1.1, .7]]
    .map(([x, y, r, o]) => `<circle cx="${x}" cy="${y}" r="${r}" opacity="${o}"/>`).join('')
  + '<path d="M66 60v12M60 66h12" stroke="#fff" stroke-width="1" opacity=".7"/></g></svg>';
const WAVES = '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="48"><g fill="none" stroke-width="3" stroke-linecap="round">'
  + '<path d="M0 14q20-10 40 0t40 0 40 0 40 0" stroke="#7fd3f7" opacity=".55"/><path d="M0 38q20-10 40 0t40 0 40 0 40 0" stroke="#bde9ff" opacity=".35"/></g></svg>';
const CONFETTI = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">'
  + [[14, 16, 20, '#ffd23f'], [58, 10, -30, '#ff6b9a'], [98, 24, 45, '#4fc3f7'], [30, 52, 70, '#3ddc84'], [76, 48, -15, '#ffd23f'], [108, 70, 25, '#b28dff'], [12, 88, -40, '#4fc3f7'], [52, 92, 10, '#ff8a3d'], [90, 104, 60, '#ff6b9a']]
    .map(([x, y, a, c]) => `<rect x="${x}" y="${y}" width="10" height="4" rx="1.5" fill="${c}" transform="rotate(${a} ${x + 5} ${y + 2})"/>`).join('') + '</svg>';
const SUNRISE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 160" preserveAspectRatio="xMidYMax slice">'
  + '<circle cx="290" cy="118" r="46" fill="#ffd27a" opacity=".9"/><circle cx="290" cy="118" r="70" fill="#ffd27a" opacity=".18"/>'
  + '<polygon points="0,160 0,112 70,70 130,112 190,80 260,124 330,92 400,118 400,160" fill="#5a2a5e" opacity=".85"/>'
  + '<polygon points="0,160 0,134 90,104 170,140 250,112 330,138 400,122 400,160" fill="#3a1c48"/></svg>';

export const BGS = [
  { id: 'default', label: 'Default', css: '' },
  { id: 'ocean', label: 'Ocean', css: '#1f4f8f' },
  { id: 'forest', label: 'Forest', css: '#1d6447' },
  { id: 'ember', label: 'Ember', css: '#9c3b2b' },
  { id: 'grape', label: 'Grape', css: '#56358f' },
  { id: 'slate', label: 'Slate', css: '#384057' },
  { id: 'starry', label: 'Starry night', premium: true, css: `${svgUrl(STARS)} 0 0/140px 140px, linear-gradient(160deg,#0b1030,#2a1d5c)` },
  { id: 'waves', label: 'Waves', premium: true, css: `${svgUrl(WAVES)} 0 0/160px 48px, linear-gradient(170deg,#0e4a7a,#1d7a8c)` },
  { id: 'confetti', label: 'Confetti', premium: true, css: `${svgUrl(CONFETTI)} 0 0/120px 120px, linear-gradient(160deg,#2a1d4d,#1a1f33)` },
  { id: 'sunrise', label: 'Sunrise', premium: true, css: `${svgUrl(SUNRISE)} center bottom/cover no-repeat, linear-gradient(180deg,#ff9a5a,#d6457b 70%,#7a2a6e)` },
];

// ---- badges: ring is the CSS background of a ring around the avatar; icon is SVG markup placed on it (static, trusted)
const CROWN = '<svg viewBox="0 0 32 24"><path d="M3 20 1 6l8 6 7-10 7 10 8-6-2 14z" fill="#ffd23f" stroke="#7a5a00" stroke-width="1.6" stroke-linejoin="round"/><circle cx="16" cy="13" r="2.2" fill="#e0457b"/><circle cx="8" cy="15" r="1.5" fill="#4fc3f7"/><circle cx="24" cy="15" r="1.5" fill="#4fc3f7"/></svg>';
const FLAME = '<svg viewBox="0 0 24 28"><path d="M12 1c1 5 7 8 7 15a7 7 0 0 1-14 0c0-4 2-6 4-8 0 3 1 4 3 5-1-4 0-8 0-12z" fill="#ff8a3d" stroke="#7a2a0e" stroke-width="1.4" stroke-linejoin="round"/><path d="M12 13c2 2 4 4 4 7a4 4 0 0 1-8 0c0-2 2-4 4-7z" fill="#ffd23f"/></svg>';
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 1.8l3.1 6.4 7 1-5.1 4.9 1.2 7L12 17.8l-6.2 3.3 1.2-7L1.9 9.2l7-1z" fill="#fff6b0" stroke="#7a5a00" stroke-width="1.4" stroke-linejoin="round"/></svg>';
const GEM = '<svg viewBox="0 0 24 22"><path d="M5 1h14l4 6-11 14L1 7z" fill="#b28dff" stroke="#3b1f73" stroke-width="1.4" stroke-linejoin="round"/><path d="M1 7h22M8 1l-2 6 6 14 6-14-2-6" fill="none" stroke="#3b1f73" stroke-width="1" opacity=".6"/></svg>';

export const BADGES = [
  { id: 'none', label: 'None', ring: '' },
  { id: 'gold', label: 'Gold ring', ring: '#ffd23f' },
  { id: 'mint', label: 'Mint ring', ring: '#3ddc84' },
  { id: 'sky', label: 'Sky ring', ring: '#4fc3f7' },
  { id: 'rose', label: 'Rose ring', ring: '#ff6b9a' },
  { id: 'crown', label: 'Crown', premium: true, ring: 'linear-gradient(135deg,#fff1a8,#ffd23f 45%,#b8860b)', icon: CROWN, at: 'top' },
  { id: 'flame', label: 'Flame', premium: true, ring: 'conic-gradient(#ff3d3d,#ff8a3d,#ffd23f,#ff8a3d,#ff3d3d)', icon: FLAME, at: 'corner' },
  { id: 'rainbow', label: 'Rainbow', premium: true, ring: 'conic-gradient(#ff6b6b,#ffd23f,#3ddc84,#4fc3f7,#b28dff,#ff6b9a,#ff6b6b)', icon: STAR, at: 'corner' },
  { id: 'royal', label: 'Royal gem', premium: true, ring: 'linear-gradient(135deg,#d7c2ff,#7b3fa0 55%,#3b1f73)', icon: GEM, at: 'corner' },
];

export const LOCK = '<i class="ptag" title="Premium"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2.5" fill="#f5c542"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="#f5c542" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="16" r="1.7" fill="#7a5a00"/></svg></i>';

// the Premium tag shown next to the name of a player who has Premium (profile cards, friend cards, search results);
// small: the friend cards' size
export function premiumTag(small) {
  const t = document.createElement('em'); t.className = 'prtag' + (small ? ' sm' : ''); t.title = 'Has Premium unlocked';
  t.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18 2 7l5.5 4L12 4l4.5 7L22 7l-1 11z"/><rect x="3" y="19.5" width="18" height="2.5" rx="1"/></svg>Premium';   // static trusted markup
  return t;
}
export const hasPremium = () => { const a = getAccount(); return !!(a && a.premium === true); };
export const isPremium = (kind, id) => !!((kind === 'bg' ? BGS : BADGES).find(x => x.id === id) || {}).premium;

// any saved or received look -> known ids only; premium ones only if that player has Premium (premiumOk)
export function lookOf(raw, premiumOk = false) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const bg = BGS.find(b => b.id === r.bg && (premiumOk || !b.premium)), badge = BADGES.find(b => b.id === r.badge && (premiumOk || !b.premium));
  return { bg: bg ? bg.id : 'default', badge: badge ? badge.id : 'none' };
}
export const myLook = () => lookOf(store.get('profile'), hasPremium());
export const saveLook = look => store.set('profile', { bg: look.bg, badge: look.badge });

export function paintBg(el, id) {                 // the card (or a swatch) gets the background
  const b = BGS.find(x => x.id === id) || BGS[0];
  el.style.background = b.css;
  el.classList.toggle('lk', !!b.css);              // a coloured card: darker stat boxes so they still read
}
export function paintBadge(av, id) {               // the letter avatar gets a ring and maybe an icon
  av.querySelectorAll('.pring,.picon').forEach(x => x.remove());
  const b = BADGES.find(x => x.id === id);
  if (!b || !b.ring) return;
  const ring = document.createElement('span'); ring.className = 'pring'; ring.style.background = b.ring; av.appendChild(ring);
  if (b.icon) { const ic = document.createElement('span'); ic.className = 'picon ' + b.at; ic.innerHTML = b.icon; av.appendChild(ic); }
}
// a profile picture (Premium, server/src/avatars.js) in the round avatar, over the letter; id null takes it away.
// The server only sends a picture's id for players who have Premium.
export function paintAvatar(av, id) {
  av.querySelectorAll('.avimg').forEach(x => x.remove());
  if (!id || !/^a[0-9a-f]{16}$/.test(id)) return;
  const im = document.createElement('img'); im.className = 'avimg'; im.alt = ''; im.decoding = 'async';
  im.addEventListener('error', () => im.remove());   // gone or unreachable: the letter shows again
  im.src = apiUrl('/avatars/' + id); av.prepend(im);
}
export function applyLook(card, av, look) { paintBg(card, look.bg); paintBadge(av, look.badge); }
