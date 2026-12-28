// Edit profile (#profile-edit): pick a background for your profile card and a badge for your avatar.
// Picks only change the preview (premium ones too, to try them on). Apply saves them; Back discards them,
// asking first if anything changed. Premium items can only be applied with Premium unlocked.
// Profile picture (Premium): take a photo for the round avatar (avatarcam.js); it's checked by the server, then
// published on its own (not through Apply). Remove takes it away.
import { shared } from '../store/state.js';
import { mk } from '../feed.js';
import { api, getAccount, storeMode } from '../store/store.js';
import { takePicture } from './avatarcam.js';
import { home, toast } from './helpers.js';
import { show } from '../view.js';
import { BADGES, BGS, LOCK, applyLook, hasPremium, isPremium, myLook, paintAvatar, paintBadge, paintBg, premiumTag, saveLook } from './looks.js';

// a small "are you sure" dialog: resolves true for the first (main) button
export function ask(title, text, yes, no) {
  return new Promise(done => {
    const back = mk('div', 'lkdlg'), card = mk('div', 'cwcard'), btns = mk('div', 'cwbtns');
    back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true'); back.setAttribute('aria-label', title);
    const y = mk('button', 'cwb main', yes), n = mk('button', 'cwb', no); y.type = n.type = 'button';
    const close = v => { removeEventListener('keydown', key, true); back.remove(); done(v); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); close(false); } };
    y.addEventListener('click', () => close(true)); n.addEventListener('click', () => close(false));
    back.addEventListener('click', e => { if (e.target === back) close(false); });
    addEventListener('keydown', key, true);
    btns.append(y, n); card.append(mk('h2', null, title), mk('p', null, text), btns); back.appendChild(card);
    document.body.appendChild(back); n.focus();
  });
}

// unapplied changes when the tab is reloaded or closed: the browser's own "Leave site?" prompt
addEventListener('beforeunload', e => {
  const g = shared.leaveGuard;
  if (g && shared.view === 'editprofile' && g.dirty()) { e.preventDefault(); e.returnValue = ''; }
});

export function renderEditProfile() {
  home.textContent = '';
  const acct = getAccount(), name = acct ? acct.username : 'Player';
  let saved = myLook();                              // what's applied now
  const look = { ...saved };                         // what's being previewed
  const kinds = { bg: BGS, badge: BADGES }, label = (kind, id) => kinds[kind].find(x => x.id === id).label;
  const changed = () => look.bg !== saved.bg || look.badge !== saved.badge;
  const lockedPicks = () => Object.keys(kinds).filter(k => isPremium(k, look[k]) && !hasPremium()).map(k => label(k, look[k]));

  // top bar: Back (discards) and Apply; it stays in view while scrolling
  const bar = mk('div', 'lkbar'), back = mk('button', 'pback'), apply = mk('button', 'pbtn main lkapply', 'Apply');
  back.type = apply.type = 'button';
  back.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg><span>Profile</span>';   // static trusted markup
  bar.append(back, apply);
  // asked before leaving with unapplied changes, whichever way you leave: this Back button, or (through
  // shared.leaveGuard, checked in main.js) the browser's back button or a changed address
  let asking = null;
  const confirmLeave = () => asking || (asking = ask('Discard changes?', 'You have changes that haven\u2019t been applied. They will be lost if you leave now.', 'Discard', 'Keep editing').finally(() => { asking = null; }));
  shared.leaveGuard = { dirty: changed, confirm: confirmLeave, busy: () => !!asking };
  back.addEventListener('click', async () => {
    if (changed() && !await confirmLeave()) return;
    shared.leaveGuard = null;
    show('home');
  });
  apply.addEventListener('click', () => {
    const locked = lockedPicks();
    if (locked.length) { toast(locked.join(' and ') + (locked.length > 1 ? ' are' : ' is') + ' Premium. Unlock Premium to apply ' + (locked.length > 1 ? 'them.' : 'it.')); return; }
    saveLook(look); saved = { ...look }; update(); toast('Profile updated');
  });

  const wrap = mk('div', 'hwrap');
  wrap.append(mk('h1', 'lkh', 'Edit profile'), mk('p', 'lkp', 'Tap a background or badge to preview it, then Apply to keep it. Your friends see it on your profile.'));

  // live preview of the card
  const prev = mk('div', 'prof'), top = mk('div', 'ptop'), info = mk('div', 'pinfo'), note = mk('p', 'lknote');
  const av = mk('div', 'pav', name[0].toUpperCase());
  if (acct) { av.style.background = acct.color; av.style.color = '#fff'; }
  const minis = [av];                                // every avatar on the page, to show the profile picture in
  const state = mk('p');
  info.append(mk('h1', null, name), state);
  top.append(av, info); prev.appendChild(top);
  wrap.append(prev, note);

  // the profile picture (Premium): take one with the camera, or remove it
  if (acct && storeMode() === 'server') {
    const sec = mk('section', 'hsec avsec'), h = mk('h2', null, 'Profile picture'), row = mk('div', 'avrow');
    h.appendChild(premiumTag(true));
    sec.appendChild(mk('div', 'hrowhead')).appendChild(h);
    const take = mk('button', 'pbtn main'), del = mk('button', 'pbtn'), txt = mk('p', 'avtxt');
    take.type = del.type = 'button';
    row.append(take, del); sec.append(txt, row);
    const draw = () => {
      const has = !!acct.avatar;
      minis.forEach(m => paintAvatar(m, acct.avatar));
      take.textContent = has ? 'Take a new picture' : 'Take a picture'; del.hidden = !has; del.textContent = 'Remove picture';
      take.classList.toggle('lockd', !hasPremium());
      if (!hasPremium()) take.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>');   // a lock (static trusted markup)
      txt.textContent = hasPremium() ? (has ? 'Your picture shows in your avatar on your profile and to your friends.' : 'Use a photo from your camera in your avatar instead of your first letter. Every picture is checked before it can be used.')
        : 'Use a photo from your camera in your avatar. Profile pictures are a Premium feature.';
    };
    take.addEventListener('click', async () => {
      if (!hasPremium()) { toast('Profile pictures are a Premium feature. Get Premium to use one.'); return; }
      const id = await takePicture();
      if (id) { acct.avatar = id; draw(); toast('Profile picture updated'); }
    });
    let armed = 0;
    del.addEventListener('click', async () => {
      if (!armed) { del.textContent = 'Remove it?'; armed = setTimeout(() => { armed = 0; del.textContent = 'Remove picture'; }, 3000); return; }
      clearTimeout(armed); armed = 0; del.disabled = true;
      try { await api('DELETE', '/avatar'); acct.avatar = null; draw(); toast('Profile picture removed'); }
      catch (e) { toast(e.status ? e.message : 'Can\u2019t reach the server'); }
      del.disabled = false;
    });
    wrap.appendChild(sec);
    queueMicrotask(draw);                             // after the badge previews below are made
  }

  const marks = [];
  const group = (title, kind) => {                  // one set of options: kind 'bg' or 'badge'
    const sec = mk('section', 'hsec'), grid = mk('div', 'lkgrid');
    sec.appendChild(mk('div', 'hrowhead')).appendChild(mk('h2', null, title));
    kinds[kind].forEach(it => {
      const b = mk('button', 'lkopt' + (it.premium ? ' locked' : '')); b.type = 'button';
      b.setAttribute('aria-label', it.label + (it.premium ? ' (Premium)' : ''));
      const sw = mk('span', 'lksw');
      if (kind === 'bg') paintBg(sw, it.id);
      else {
        const mini = mk('span', 'pav mini', name[0].toUpperCase());
        if (acct) { mini.style.background = acct.color; mini.style.color = '#fff'; paintAvatar(mini, acct.avatar); }
        paintBadge(mini, it.id); sw.appendChild(mini); minis.push(mini);
      }
      if (it.premium && !hasPremium()) sw.insertAdjacentHTML('beforeend', LOCK);   // static trusted markup
      b.append(sw, mk('span', 'lkl', it.label));
      if (it.premium) b.appendChild(mk('span', 'lkprem', 'Premium'));
      const cur = mk('span', 'lkcur', 'Current'); b.appendChild(cur);
      b.addEventListener('click', () => { look[kind] = it.id; update(); });
      marks.push(() => {
        const on = look[kind] === it.id; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on);
        cur.hidden = saved[kind] !== it.id;        // what's applied now, when previewing something else
      });
      grid.appendChild(b);
    });
    sec.appendChild(grid);
    return sec;
  };
  wrap.append(group('Card background', 'bg'), group('Avatar badge', 'badge'));

  function update() {
    applyLook(prev, av, look);
    marks.forEach(m => m());
    const locked = lockedPicks();
    state.textContent = changed() ? 'Preview \u00b7 not applied yet' : 'Preview \u00b7 applied';
    note.textContent = locked.length ? 'Previewing Premium: ' + locked.join(' and ') + '. Unlock Premium to apply ' + (locked.length > 1 ? 'them.' : 'it.') : '';
    note.hidden = !locked.length;
    apply.disabled = !changed();
    apply.classList.toggle('lockd', !!locked.length);
    apply.textContent = locked.length ? 'Apply (Premium)' : changed() ? 'Apply' : 'Applied';
  }
  update();
  home.append(bar, wrap);
}
