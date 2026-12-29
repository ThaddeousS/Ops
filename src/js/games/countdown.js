// The countdown before a run: once a game is loaded, 3, 2, 1 over it with what to do and how, so players can read that
// before anything moves. The game stays visible behind it, but doesn't start (and takes no taps) until it's over.
//   const count = countdown(parent, what, how, gone, go);
// what: the aim ("Tap only red targets"), how: the controls, gone(): true once the run was stopped (the countdown goes
// too), go(): called once when it ends. count.over turns true then; count.left is the ms still to go.
// Call it only when everything the game draws has loaded. It counts frames shown, so it waits while the tab is hidden.
export const COUNT_MS = 3000;
export const onTouch = (touch, other) => matchMedia('(hover:none)').matches ? touch : other;

export function countdown(parent, what, how, gone, go) {
  const add = (to, cls, text) => { const e = document.createElement('div'); e.className = cls; if (text) e.textContent = text; to.appendChild(e); return e; };
  const el = add(parent, 'gcount'), box = add(el, 'gcbox');
  box.setAttribute('role', 'status'); add(box, 'gcwhat', what); if (how) add(box, 'gchow', how);
  const num = add(box, 'gcnum'); num.setAttribute('aria-hidden', 'true');
  const c = { over: false, left: COUNT_MS };
  let last = 0, shown = 0;
  const tick = now => {
    if (gone() || !el.isConnected) { el.remove(); return; }
    c.left -= last ? Math.min(100, now - last) : 0; last = now;
    if (c.left <= 0) { c.left = 0; c.over = true; el.classList.add('out'); setTimeout(() => el.remove(), 200); if (go) go(); return; }
    const n = Math.ceil(c.left / 1000);
    if (n !== shown) { shown = n; num.textContent = n; num.style.animation = 'none'; void num.offsetWidth; num.style.animation = ''; }   // each number pops in
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return c;
}
