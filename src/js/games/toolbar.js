import { shared } from '../store/state.js';
import { GAMES } from './index.js';
import { mk } from '../feed.js';
import { toast } from '../home/helpers.js';
import { nameProblem } from './pubname.js';
import { getPubs, savePub } from '../store/storage.js';
import { hasPremium } from '../home/looks.js';
import { mayPublish } from './premium.js';
import { createView, show } from '../view.js';
import { buildPanel } from './panel.js';
import { BALLS, COLLECTS, ENEMY_SKINS, LIQUIDS, MATS, SKINS, SKIN_MENU, SPRING_DIRS, preview, pvIcon } from './data.js';

let dlgEl = null, cobjDup = null, cobjSty = null, objStyle = null; shared.verifyDone = null; shared.winEl = null; shared.cobjEl = null; shared.cobjDel = null; shared.scoreEl = null; shared.cmenuEl = null; shared.csubEl = null; shared.cmatEl = null; shared.cobjProp = null; shared.cpropEl = null;
function closeAddMenu() { if (shared.cobjEl) shared.cobjEl.classList.remove('open'); if (shared.cmenuEl) shared.cmenuEl.classList.remove('open'); if (shared.csubEl) shared.csubEl.classList.remove('open'); if (shared.cmatEl) shared.cmatEl.classList.remove('open'); if (shared.cpropEl) shared.cpropEl.classList.remove('open'); }
export function openObjMenu(x, y, canDelete, o) {                                       // right-click / long-press on an object
  if (!shared.cobjEl) return;
  closeAddMenu();
  const st = o && objStyle ? objStyle(o) : null;                               // skins / materials / directions this object can switch between
  cobjSty.hidden = !st; if (st) { cobjSty.querySelector('span').textContent = st.title; cobjSty._o = o; }
  shared.cobjProp.hidden = !o; shared.cobjProp._o = o;
  shared.cobjDel.hidden = !canDelete; if (cobjDup) cobjDup.hidden = !canDelete;                                                 // the character can't be deleted
  shared.cobjEl.style.left = Math.max(8, Math.min(x, innerWidth - 168)) + 'px';
  shared.cobjEl.style.top = Math.max(8, Math.min(y, innerHeight - 90)) + 'px';
  void shared.cobjEl.offsetWidth; shared.cobjEl.classList.add('open');
}


/* ---- "Create" button + toolbar (select / rotate / scale) for the platformer page; adding objects, music and the
   background live in the bottom panel (panel.js), shown in Create mode ---- */
const TOUCH = matchMedia('(hover:none)').matches;
const TOOLS = [
  ['select', 'Select', TOUCH ? 'Tap to select \u00b7 drag to move' : 'Click to select \u00b7 drag or use arrow keys to move', '<path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/><path d="M13 13l6 6"/>'],
  ['rotate', 'Rotate', TOUCH ? 'Tap an object, then drag a corner dot to turn it' : 'Click an object, then drag a corner dot to turn it \u00b7 Shift = 15\u00b0 steps', '<path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>'],
  ['scale', 'Scale', TOUCH ? 'Tap an object, then drag a square handle to resize it \u00b7 drag the object to move it' : 'Click an object, then drag a square handle to resize it \u00b7 Shift = keep proportions', '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>']
];
export function buildToolbar(hint, playHint) {
  shared.editState = { on: false, tool: 'select' };
  const seg = mk('div', 'cseg'), bar = mk('div', 'cbar'), tbtn = {}, mbtn = {};
  seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Mode'); bar.setAttribute('aria-label', 'Tools');
  const apply = () => {
    Object.entries(mbtn).forEach(([id, b]) => { const on = (id === 'create') === shared.editState.on; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    bar.classList.toggle('open', shared.editState.on);                                  // tools only exist in Create mode
    createView.classList.toggle('cedit', shared.editState.on && !shared.curPub);         // the bottom panel (panel.js), drafts only
    panel.sync(); fitEdit();
    Object.entries(tbtn).forEach(([id, b]) => { b.classList.toggle('on', id === shared.editState.tool); b.tabIndex = shared.editState.on ? 0 : -1; });
    const t = TOOLS.find(x => x[0] === shared.editState.tool);
    hint.textContent = shared.editState.on ? t[1] + ' \u00b7 ' + t[2] : playHint;
    closeAddMenu();
    if (shared.pscene) { shared.pscene.api.setEditing(shared.editState.on); shared.pscene.api.setTool(shared.editState.tool); }
  };
  [['play', 'Play', '<path d="M7 4l13 8-13 8z"/>'],
   ['create', 'Create', '<path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/>']].forEach(([id, label, path]) => {
    const b = mk('button'); b.type = 'button';
    b.innerHTML = `<svg viewBox="0 0 24 24">${path}</svg><span>${label}</span>`;         // static trusted markup
    b.addEventListener('click', () => { shared.editState.on = id === 'create'; apply(); });
    mbtn[id] = b; seg.appendChild(b);
  });
  TOOLS.forEach(([id, label, , path]) => {
    const b = mk('button', 'ctool'); b.type = 'button'; b.setAttribute('aria-label', label);
    b.title = label; b.innerHTML = `<svg viewBox="0 0 24 24">${path}</svg>`;
    b.addEventListener('click', () => { shared.editState.tool = id; apply(); });
    tbtn[id] = b; bar.appendChild(b);
  });
  shared.cmenuEl = mk('div', 'cmenu');                                         // (kept empty: the add menu moved to the panel)
  shared.csubEl = mk('div', 'cmenu csub'); const csh = mk('div', 'cmh', 'Size'); shared.csubEl.appendChild(csh);
  const csl = mk('div', 'cmlist'); shared.csubEl.appendChild(csl);
  shared.cmatEl = mk('div', 'cmenu csub cmat'); const cmh2 = mk('div', 'cmh', 'Material'); shared.cmatEl.appendChild(cmh2);
  const cml2 = mk('div', 'cmlist'); shared.cmatEl.appendChild(cml2);
  const place2 = (el, mr, anchorTop, h) => {                                     // pop out right of `mr` if it fits, else drop below it
    el.classList.remove('open'); void el.offsetWidth;
    if (mr.right + 196 <= innerWidth) { el.style.left = (mr.right + 6) + 'px'; el.style.top = Math.max(8, Math.min(anchorTop - 8, innerHeight - h)) + 'px'; }
    else { el.style.left = Math.max(8, Math.min(mr.left, innerWidth - 196)) + 'px'; el.style.top = Math.max(8, Math.min(mr.bottom + 6, innerHeight - h)) + 'px'; }
    el.classList.add('open');
  };
  const lk = o => !!o.premium && !hasPremium();                                  // a premium option this player can't use yet
  const lockOpt = b => { b.classList.add('locked'); b.setAttribute('aria-disabled', 'true'); b.addEventListener('click', () => toast('That one needs Premium. Every paid plan unlocks it.')); };
  const addIt = (kind, v) => {                                                   // from the panel: the new object lands in the middle of the view...
    const sc = shared.pscene; if (sc) sc.api.addObject(kind, sc.VW / 2, sc.VH / 2, v);   // (view px; addObject adds the camera's scroll)
    shared.editState.tool = 'select'; apply();                                          // ...selected, and the pointer tool takes over so it can be dragged right away
  };
  // the panel, and the level shown above it: in Create mode a draft's canvas keeps its size (the level is laid out in
  // screen units, so resizing it would move things) but is shown smaller (hidpi.js game.hiFit), centred over the panel;
  // a maze (Phaser FIT) is refitted to the space left (hidpi.js game.hiPadSet)
  const panel = buildPanel(addIt);
  const fitEdit = () => {
    const sc = shared.pscene; if (!sc || !sc.game) return;
    if (sc.game.hiFit) {
      const on = createView.classList.contains('cedit'), ch = createView.clientHeight, ph = on ? panel.offsetHeight : 0;
      sc.game.hiFit(on && ch > 0 ? Math.max(.25, Math.min(1, (ch - ph) / ch)) : 1);
    } else if (sc.game.hiPadSet) sc.game.hiPadSet(createView.classList.contains('cedit') ? panel.offsetHeight : 0);   // a maze (FIT): fitted into the space above the panel
  };
  shared.fitEdit = fitEdit;
  addEventListener('resize', () => { if (shared.fitEdit === fitEdit) requestAnimationFrame(fitEdit); });
  createView.append(shared.cmenuEl, shared.csubEl, shared.cmatEl, panel);
  createView.addEventListener('pointerdown', e => { if (shared.cmenuEl && !shared.cmenuEl.contains(e.target) && !shared.csubEl.contains(e.target) && !shared.cmatEl.contains(e.target) && !shared.cobjEl.contains(e.target) && !shared.cpropEl.contains(e.target)) closeAddMenu(); }, true);
  shared.cobjEl = mk('div', 'cmenu cobj'); const col = mk('div', 'cmlist');
  shared.cobjDel = mk('button', 'cmo'); shared.cobjDel.type = 'button';
  shared.cobjDel.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg><span>Delete</span>';     // static trusted markup
  shared.cobjDel.addEventListener('click', () => { if (shared.pscene) shared.pscene.api.removeSelected(); closeAddMenu(); });
  cobjDup = mk('button', 'cmo'); cobjDup.type = 'button';
  cobjDup.innerHTML = '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg><span>Duplicate</span>';     // static trusted markup
  cobjDup.addEventListener('click', () => { if (shared.pscene) shared.pscene.api.duplicateSelected(); closeAddMenu(); });
  cobjSty = mk('button', 'cmo'); cobjSty.type = 'button';
  cobjSty.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18c1.7 0 2-1.2 1.3-2.3-.8-1.4.1-2.7 1.7-2.7H17a4 4 0 0 0 4-4c0-4.9-4-9-9-9z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/></svg><span>Style</span><i class="cmarr">\u203a</i>';   // static trusted markup
  objStyle = o => {                                                              // what a right-clicked object can be switched to (null = nothing)
    const sc = shared.pscene; if (!sc) return null;
    if (o === sc.player || o.kind === 'player') return { title: 'Skin', items: SKIN_MENU.filter(i => SKINS[i]).map(i => { const k = SKINS[i]; return { label: k.label, icon: pvIcon('player', { ...k, premium: lk(k) }), premium: lk(k), v: { skin: i }, cur: sc.skin === i }; }) };
    if (o.kind === 'floor' || o.kind === 'wall' || o.kind === 'triangle') return { title: 'Material', items: MATS[o.kind].map(m => ({ label: m.label, icon: pvIcon(o.kind, { w: Math.min(o.w, 160), tex: m.tex, grass: m.grass, premium: lk(m) }), premium: lk(m), v: { tex: m.tex, plain: !m.grass }, cur: o.tex === m.tex && !!o.plain === !m.grass })) };
    if (o.kind === 'collectable') return { title: 'Type', items: COLLECTS.map(c => ({ label: c.label, icon: pvIcon('collectable', { ctype: c.key, premium: lk(c) }), premium: lk(c), v: { ctype: c.key }, cur: o.ctype === c.key })) };
    if (o.kind === 'ball') return { title: 'Ball', items: BALLS.map(b => ({ label: b.label, icon: pvIcon('ball', { btype: b.key, premium: lk(b) }), premium: lk(b), v: { btype: b.key }, cur: o.btype === b.key })) };
    if (o.kind === 'liquid') return { title: 'Liquid', items: LIQUIDS.map(l => ({ label: l.label, icon: pvIcon('liquid', { tex: l.tex, premium: lk(l) }), premium: lk(l), v: { tex: l.tex }, cur: o.tex === l.tex })) };
    if (o.kind === 'enemy') return { title: 'Skin', items: ENEMY_SKINS[o.type].map((k, i) => ({ label: k.label, icon: pvIcon('enemy', { type: o.type, sk: k, premium: lk(k) }), premium: lk(k), v: { skin: i }, cur: o.skin === i })) };
    if (o.kind === 'spring') return { title: 'Direction', items: SPRING_DIRS.map(d => ({ label: d.label, icon: preview('spring', d), v: { rot: d.rot }, cur: Math.round(o.ang) === d.rot * 90 })) };
    return null;
  };
  const openStyle = () => {                                                      // pop-out beside the right-click menu
    const o = cobjSty._o, st = o && objStyle(o); if (!st) return;
    cml2.replaceChildren(); cmh2.textContent = st.title;
    st.items.forEach(it => {
      const mb = mk('button', 'cmo'); mb.type = 'button'; mb.innerHTML = `${it.icon}<span>${it.label}</span>`;
      if (it.cur) mb.classList.add('hot');
      if (it.premium) lockOpt(mb);
      else mb.addEventListener('click', () => { if (shared.pscene) shared.pscene.api.restyle(o, it.v); closeAddMenu(); });
      cml2.appendChild(mb);
    });
    shared.csubEl.classList.remove('open');
    place2(shared.cmatEl, shared.cobjEl.getBoundingClientRect(), cobjSty.getBoundingClientRect().top, 370);
  };
  cobjSty.addEventListener('mouseenter', () => { if (!TOUCH) openStyle(); });
  cobjSty.addEventListener('focus', openStyle); cobjSty.addEventListener('click', openStyle);
  shared.cobjDel.addEventListener('mouseenter', () => { if (shared.cmatEl) shared.cmatEl.classList.remove('open'); });
  cobjDup.addEventListener('mouseenter', () => { if (shared.cmatEl) shared.cmatEl.classList.remove('open'); });
  shared.cobjProp = mk('button', 'cmo'); shared.cobjProp.type = 'button';
  shared.cobjProp.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg><span>Properties</span>';   // static trusted markup
  shared.cpropEl = mk('div', 'cmenu cprop'); createView.appendChild(shared.cpropEl);
  shared.cpropEl.addEventListener('keydown', e => e.stopPropagation());                 // typing in a field never reaches the game's key handlers
  const openProps = () => {                                                      // toolbox above the object
    const o = shared.cobjProp._o; if (!o || !shared.pscene) return;
    const api = shared.pscene.api, fields = api.props(o);
    closeAddMenu(); shared.cpropEl.replaceChildren(); shared.cpropEl.appendChild(mk('div', 'cmh', 'Properties'));
    fields.forEach(f => {
      const row = mk('label', 'cpr'), nm = mk('span', '', f.label);
      if (f.unit) { const u = mk('small', '', ' ' + f.unit); nm.appendChild(u); }
      const inp = document.createElement('input'); inp.type = f.bool ? 'checkbox' : 'number';
      if (f.bool) inp.checked = !!f.value; else { inp.value = f.dec ? +(+f.value).toFixed(2) : Math.round(f.value); inp.step = f.dec ? .05 : 1; if (f.min != null) inp.min = f.min; if (f.max != null) inp.max = f.max; inp.disabled = !!f.disabled; }
      inp.setAttribute('aria-label', f.label);
      inp.addEventListener(f.bool ? 'change' : 'input', () => { const v = f.bool ? inp.checked : parseFloat(inp.value); if (f.bool || Number.isFinite(v)) api.setProp(o, f.k, v); });
      if (!f.bool) inp.addEventListener('change', () => { const nf = api.props(o).find(x => x.k === f.k); if (nf) inp.value = nf.dec ? +(+nf.value).toFixed(2) : Math.round(nf.value); });   // show the clamped value
      row.append(nm, inp); shared.cpropEl.appendChild(row);
      if (f.note) shared.cpropEl.appendChild(mk('div', 'cmh', f.note));
    });
    const r = api.screenRect(o), pr = shared.cpropEl.getBoundingClientRect();           // measured while closed: fine, only width/height are used
    const w = shared.cpropEl.offsetWidth || 210, h = shared.cpropEl.offsetHeight || 140;
    let top = r.top - h - 12; if (top < 8) top = Math.min(r.bottom + 12, innerHeight - h - 8);
    shared.cpropEl.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)) + 'px';
    shared.cpropEl.style.top = Math.max(8, top) + 'px';
    void shared.cpropEl.offsetWidth; shared.cpropEl.classList.add('open');
  };
  shared.cobjProp.addEventListener('click', openProps);
  shared.cobjProp.addEventListener('mouseenter', () => { if (shared.cmatEl) shared.cmatEl.classList.remove('open'); });
  col.append(cobjSty, shared.cobjProp, cobjDup, shared.cobjDel); shared.cobjEl.appendChild(col); createView.appendChild(shared.cobjEl);
  const pubBtn = mk('button', 'pubbtn'); pubBtn.type = 'button';
  pubBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg><span>Publish</span>';   // static trusted markup
  seg.appendChild(pubBtn);
  dlgEl = mk('div', 'cwin cdlg'); dlgEl.hidden = true;
  const dcard = mk('div', 'cwcard'), dt = mk('h2'), dp = mk('p'), db = mk('div', 'cwbtns'); dcard.append(dt, dp, db); dlgEl.appendChild(dcard); createView.appendChild(dlgEl);
  const dialog = (title, text, buttons) => {
    dt.textContent = title; dp.textContent = text; db.replaceChildren();
    buttons.forEach(([label, main, fn]) => { const b = mk('button', 'cwb' + (main ? ' main' : ''), label); b.type = 'button'; b.addEventListener('click', () => { dlgEl.hidden = true; fn && fn(); }); db.appendChild(b); });
    dlgEl.hidden = false;
  };
  let pending = null;
  const endVerify = () => { createView.classList.remove('verifying'); document.body.classList.remove('verifying'); if (shared.pscene) shared.pscene.api.setVerify(false); };
  const cancelBtn = mk('button', 'cvcancel', 'Cancel publishing'); cancelBtn.type = 'button';
  cancelBtn.addEventListener('click', () => { endVerify(); shared.editState.on = true; apply(); });
  createView.appendChild(cancelBtn);
  addEventListener('keydown', e => { if (e.key === 'Escape' && createView.classList.contains('verifying')) cancelBtn.click(); });
  const nameDlg = mk('div', 'cwin cdlg'); nameDlg.hidden = true;
  const ncard = mk('div', 'cwcard'), nt = mk('h2', null, 'Name your minigame'), np = mk('p', null, 'This is the name players will see when it comes up in the swipe feed.');
  const ninput = mk('input', 'cname'); ninput.type = 'text'; ninput.maxLength = 30; ninput.placeholder = 'e.g. Coin Canyon'; ninput.setAttribute('aria-label', 'Minigame name'); ninput.autocomplete = 'off';
  ninput.addEventListener('keydown', e => e.stopPropagation());                                // so the game and feed shortcuts never swallow typing (key-ups still reach the game)
  const nerr = mk('div', 'cerr'), nbtns = mk('div', 'cwbtns');
  const nrow = mk('div', 'cnrow'), nstat = mk('span', 'cnstat'); nstat.setAttribute('role', 'img');   // green tick / red cross once the name is checked
  nrow.append(ninput, nstat);
  const nok = mk('button', 'cwb main', 'Publish'), ncancel = mk('button', 'cwb', 'Don\u2019t publish'); nok.type = ncancel.type = 'button';
  nbtns.append(nok, ncancel); ncard.append(nt, np, nrow, nerr, nbtns); nameDlg.appendChild(ncard); createView.appendChild(nameDlg);
  const resume = () => { nameDlg.hidden = true; if (shared.pscene) shared.pscene.api.restart(); };
  // The name is checked (empty, taken, bad words) whenever it changes; Publish stays off until the check passes.
  // In server mode the server has the last word (POST /api/check-name); if it can't be reached in time the page's own check stands.
  let checkSeq = 0, checkT = 0, okName = null;
  const setStat = (st, msg) => {
    nstat.className = 'cnstat' + (st ? ' ' + st : '');
    nstat.innerHTML = st === 'ok' ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : st === 'bad' ? '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>' : '';   // static trusted markup
    nstat.setAttribute('aria-label', st === 'ok' ? 'Name is OK' : st === 'bad' ? 'Name not allowed' : st === 'busy' ? 'Checking name' : '');
    nerr.textContent = msg || '';
  };
  const checkName = async () => {
    const seq = ++checkSeq, v = ninput.value.trim();
    okName = null; nok.disabled = true; setStat('busy');
    const msg = await nameProblem(v, pending && pending.id);                              // pubname.js
    if (seq !== checkSeq) return;                                                         // the name changed while checking
    if (msg) setStat('bad', msg);
    else { okName = v; setStat('ok'); nok.disabled = false; }
  };
  ninput.addEventListener('input', () => { clearTimeout(checkT); ++checkSeq; okName = null; nok.disabled = true; setStat('busy'); checkT = setTimeout(checkName, 300); });
  const submitName = () => {
    const v = ninput.value.trim();
    if (nok.disabled || okName !== v) return;                                             // still checking, or the check failed
    savePub({ ...pending, name: v }); pending = null; resume();
    toast('Published as \u201c' + v + '\u201d! It\u2019s in the swipe feed and on your home screen.');
  };
  nok.addEventListener('click', submitName);
  ninput.addEventListener('keydown', e => { if (e.key === 'Enter') submitName(); });
  ncancel.addEventListener('click', () => { pending = null; resume(); toast('Not published. Your level is unchanged.'); });
  shared.verifyDone = () => {                                                           // the level was completed: ask for a name, then it goes live
    endVerify(); shared.editState.on = false; apply();
    if (shared.pscene) shared.pscene.api.freeze();
    const old = pending && getPubs().find(x => x.id === pending.id);
    let n = getPubs().length + 1, def = old ? old.name : 'My level ' + n;
    while (!old && GAMES.some(g => g.name.toLowerCase() === def.toLowerCase())) def = 'My level ' + (++n);
    ninput.value = def; nameDlg.hidden = false; checkName(); setTimeout(() => { ninput.focus(); ninput.select(); }, 50);
  };
  pubBtn.addEventListener('click', () => {
    if (!shared.pscene) return;
    if (!mayPublish(shared.curDraft.id, () => shared.pscene.api.snapshot())) return;   // premium.js: the plan's games, premium things
    const c = shared.pscene.api.check();
    if (!c.ok) { dialog('Can\u2019t publish yet', c.msg, [['OK', true]]); return; }
    dialog('One more step', 'You have to complete your minigame before it can be published. Play it through to the finish line to publish.', [
      ['Play', true, () => {
        pending = shared.pscene.api.snapshot();
        shared.editState.on = false; apply();
        createView.classList.add('verifying'); document.body.classList.add('verifying');
        shared.pscene.api.setVerify(true); shared.pscene.api.restart();
      }],
      ['Cancel', false]
    ]);
  });
  shared.winEl = mk('div', 'cwin'); shared.winEl.hidden = true;
  const wcard = mk('div', 'cwcard'), wt = mk('h2', null, 'Level complete!'), wp = mk('p'), wb = mk('div', 'cwbtns');
  const again = mk('button', 'cwb main', 'Play again'), edit = mk('button', 'cwb', shared.curPub ? (shared.curPub.by ? 'Back to ' + shared.curPub.by : 'Home') : 'Back to editing'); again.type = edit.type = 'button';
  again.addEventListener('click', () => { if (shared.pscene) shared.pscene.api.restart(); });
  edit.addEventListener('click', () => { if (shared.curPub) show(shared.curPub.by ? 'player' : 'home', shared.curPub.by); else { shared.editState.on = true; apply(); } });
  wb.append(again, edit); wcard.append(wt, wp, wb); shared.winEl.appendChild(wcard); shared.winEl._p = wp; shared.winEl._t = wt; createView.appendChild(shared.winEl);
  shared.scoreEl = mk('div', 'cscore'); shared.scoreEl.hidden = true;
  createView.append(seg, bar, shared.scoreEl); apply();
}

