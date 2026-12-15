// Log in / sign up dialog. On success the store reloads the page as the new player.
import { mk } from './feed.js';
import { logIn, signUp } from '../store/store.js';

export function openAccount(mode = 'login') {
  const back = mk('div', 'acct-back'), box = mk('div', 'acct');
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Your account');
  const close = () => { back.remove(); removeEventListener('keydown', onKey, true); };
  const onKey = e => { if (e.key === 'Escape') close(); e.stopPropagation(); };      // keep game keys (space, arrows) out while typing
  addEventListener('keydown', onKey, true);
  back.addEventListener('pointerdown', e => { if (e.target === back) close(); });

  const x = mk('button', 'acct-x', '\u00d7'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.addEventListener('click', close);
  const tabs = mk('div', 'acct-tabs'), tLogin = mk('button', null, 'Log in'), tSign = mk('button', null, 'Sign up');
  [tLogin, tSign].forEach(b => { b.type = 'button'; tabs.appendChild(b); });
  const form = mk('form'), lead = mk('p', 'acct-lead'), err = mk('p', 'err');
  err.setAttribute('role', 'alert');

  const field = (label, type, name, auto, extra = {}) => {
    const l = mk('label', null, label), i = mk('input'); i.type = type; i.name = name; i.id = 'acct-' + name; i.autocomplete = auto; i.required = true;
    const { hint: hintText, ...props } = extra;
    Object.assign(i, props); l.htmlFor = i.id;
    const hint = hintText ? mk('small', 'acct-hint', hintText) : null;
    return { wrap: [l, i, hint].filter(Boolean), input: i };
  };
  const email = field('Email', 'email', 'email', 'email', { maxLength: 254 });
  const user = field('Username', 'text', 'username', 'username', { maxLength: 20, pattern: '[A-Za-z0-9_]{3,20}', hint: 'Shown to other players. 3 to 20 letters, numbers or _' });
  const pass = field('Password', 'password', 'password', 'current-password', { minLength: 8, maxLength: 200 });
  const go = mk('button', 'go'); go.type = 'submit';
  const userWrap = mk('div'); userWrap.append(...user.wrap);

  // show / hide the password: an open eye while it is hidden, a crossed-out eye while it is shown
  const EYE = '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
  const EYE_OFF = '<path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6A17.3 17.3 0 0 0 2 12s3.6 7 10 7a9.8 9.8 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/>';
  const pwBox = mk('div', 'pwbox'), eye = mk('button', 'pweye');
  eye.type = 'button'; eye.setAttribute('aria-controls', pass.input.id);
  const setShown = (shown) => {
    pass.input.type = shown ? 'text' : 'password';
    eye.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + (shown ? EYE_OFF : EYE) + '</svg>';
    eye.setAttribute('aria-label', shown ? 'Hide password' : 'Show password');
    eye.setAttribute('aria-pressed', shown);
  };
  eye.addEventListener('pointerdown', e => e.preventDefault());                    // keep the cursor in the field
  eye.addEventListener('click', () => setShown(pass.input.type === 'password'));
  setShown(false);
  pass.wrap.splice(pass.wrap.indexOf(pass.input), 1, pwBox);
  pwBox.append(pass.input, eye);

  form.append(lead, ...email.wrap, userWrap, ...pass.wrap, err, go);

  function setMode(m) {
    mode = m; err.textContent = '';
    tLogin.classList.toggle('on', m === 'login'); tSign.classList.toggle('on', m === 'signup');
    userWrap.hidden = m !== 'signup'; user.input.required = m === 'signup';
    pass.input.autocomplete = m === 'signup' ? 'new-password' : 'current-password';
    lead.textContent = m === 'signup' ? 'Keep your games and scores on every device, join the leaderboards and add friends. Everything you made as a guest comes with you.'
      : 'Welcome back. Log in to get your games, scores and friends.';
    go.textContent = m === 'signup' ? 'Create account' : 'Log in';
  }
  tLogin.addEventListener('click', () => setMode('login'));
  tSign.addEventListener('click', () => setMode('signup'));

  form.addEventListener('submit', async e => {
    e.preventDefault();
    err.textContent = ''; go.disabled = true; go.textContent = mode === 'signup' ? 'Creating account\u2026' : 'Logging in\u2026';
    const fields = { email: email.input.value.trim(), password: pass.input.value };
    if (mode === 'signup') fields.username = user.input.value.trim();
    try { await (mode === 'signup' ? signUp(fields) : logIn(fields)); }   // reloads the page on success
    catch (ex) {
      const msg = ex.status ? ex.message : 'Can\u2019t reach the server. Check your connection and try again.';
      const bad = { email, username: user, password: pass }[ex.field]; if (bad) bad.input.focus();
      go.disabled = false; setMode(mode); err.textContent = msg;
    }
  });

  box.append(x, tabs, form); back.appendChild(box); document.body.appendChild(back);
  setMode(mode);
  email.input.focus();
}
