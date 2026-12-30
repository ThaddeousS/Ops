// The shared shell of the puzzle creators (Pictured, Match) and the Stack creator: a full-screen play layer with a timer, a win dialog,
// the editor page (title, preview, settings sections, Test play / Publish), saving the draft, and publishing
// (solve it once, then name it, with the level creator's name checks from pubname.js).
// A published record (shared.curPub) only plays.
import { shared } from '../store/state.js';
import { mk } from '../feed.js';
import { toast } from '../home/helpers.js';
import { newDraftId } from '../home/page.js';
import { getPubs, saveDraft, savePub } from '../store/storage.js';
import { hasPremium } from '../home/looks.js';
import { addLicense } from './license.js';
import { musicMenus } from './musicmenu.js';
import { mayPublish } from './premium.js';
import { LOCK } from './search.js';
import { createView } from '../view.js';
import { nameProblem } from './pubname.js';
import { MUSIC_TRACKS, musicOf, playMusic, stopMusic } from './sfx.js';

let run = null, keyFn = null;
const RUN = { music: 'run' }, PREVIEW = { music: 'preview' };                    // music owners: a run's track, the Music section's preview
export const pbtn = (cls, text) => { const b = mk('button', cls, text); b.type = 'button'; return b; };

export function stopShell(...classes) {
  stopMusic(RUN); stopMusic(PREVIEW);
  if (run) { run.stop(); run = null; }
  if (keyFn) { removeEventListener('keydown', keyFn); keyFn = null; }
  createView.classList.remove('pxview', 'playonly', 'pxplaying', ...classes);
  createView.textContent = '';
}

// o: rec (the record being made or played), cls (an extra class on the view), play(stage, rec, cbs) -> { stop }
// (cbs: onStart, onTick(ms), onWin(ms), onFail(msg)), winTitle, winText(ms), playMsg (shown while playing),
// title, sub (editor heading and intro), askText (why it must be solved first), namePh (name placeholder),
// defName ('My puzzle'). For a scored game (Stack): startText (the bar's text at the start, instead of 0.0s), cbs.onScore(text)
// sets the bar, cbs.verifying (this run is the publish check), o.verifyMsg (the bar's text then), cbs.onLose(result) (a puzzle run that ended unsolved: the end dialog with loseTitle(v) / loseText(v)), winTitle may be a function of the result, and anyRun: a game that can't be beaten (Stack, Target), so
// any finished run, won or lost, lets it be published: the end dialog gets a Publish button, and once it's been played
// the editor's Publish goes straight to naming. Returns null for a published record (it just plays), else
// { wrap, prev, sec(title), save(), finish() }: add the settings to wrap between the sec() headings, then call finish().
export function puzzleShell(o) {
  const rec = o.rec, pub = shared.curPub;
  createView.classList.add('pxview'); if (o.cls) createView.classList.add(o.cls);

  /* ---- the play layer: full screen over the editor */
  const play = mk('div', 'pxplay'); play.hidden = true;
  const bar = mk('div', 'pxbar'), time = mk('span', 'pxtime', '0.0s'), msg = mk('span', 'pxmsg'), close = pbtn('pxclose', 'Stop');
  bar.append(time, msg, close);
  const stage = mk('div', 'pxstage'); play.append(bar, stage);
  const winDlg = mk('div', 'cwin'); winDlg.hidden = true;
  const wcard = mk('div', 'cwcard'), wt = mk('h2'), wp = mk('p'), wb = mk('div', 'cwbtns');
  const again = pbtn('cwb main', 'Play again'), back = pbtn('cwb', 'Back to editing'), endPub = pbtn('cwb', 'Publish');
  endPub.hidden = true; wb.append(again, endPub, back); wcard.append(wt, wp, wb); winDlg.appendChild(wcard); play.appendChild(winDlg);
  let verifying = false, played = false;                                       // played: a run has finished (anyRun games)
  const t0 = o.startText || '0.0s', title = v => typeof o.winTitle === 'function' ? o.winTitle(v) : o.winTitle;
  const endRun = () => { if (run) { run.stop(); run = null; } stopMusic(RUN); };
  const music = () => { const id = musicOf(rec); if (id !== 'none') playMusic(id, RUN); else stopMusic(); };   // the record's track while a run plays
  const startRun = () => {
    endRun(); music(); winDlg.hidden = true; time.textContent = t0; msg.textContent = verifying ? (o.verifyMsg || (o.anyRun ? 'Play once to publish' : 'Solve it to publish')) : '';
    run = o.play(stage, rec, {
      verifying,                                                                 // a publish check (Sling Shot plays it differently)
      onStart: () => { msg.textContent = verifying ? (o.verifyMsg || (o.anyRun ? 'Play once to publish' : 'Solve it to publish')) : o.playMsg(); },
      onTick: ms => { time.textContent = (ms / 1000).toFixed(1) + 's'; },
      onScore: t => { time.textContent = t; },
      onWin: ms => {
        stopMusic(RUN);
        if (o.anyRun) played = true;
        if (verifying) { verifying = false; closePlay(); askName(); return; }
        wt.textContent = title(ms); wp.textContent = o.winText(ms); endPub.hidden = !o.anyRun || !!pub; winDlg.hidden = false;
      },
      onFail: m => { msg.textContent = m; },
      onLose: v => {                                                           // a puzzle run that ended unsolved (Sling Shot: out of shots); verifying goes on
        stopMusic(RUN);
        wt.textContent = o.loseTitle ? o.loseTitle(v) : 'Not this time'; wp.textContent = o.loseText ? o.loseText(v) : 'Try again.'; endPub.hidden = true; winDlg.hidden = false;
      }
    });
  };
  const openPlay = () => { play.hidden = false; createView.classList.add('pxplaying'); startRun(); };
  const closePlay = () => { endRun(); play.hidden = true; winDlg.hidden = true; createView.classList.remove('pxplaying'); };
  again.addEventListener('click', startRun);
  back.addEventListener('click', () => close.click());
  endPub.addEventListener('click', () => { if (!mayPublish(rec.id, () => rec)) return; closePlay(); save(); askName(); });   // anyRun: this run counts
  close.addEventListener('click', () => { if (verifying) { verifying = false; toast(o.notPub || 'Not published. Solve your puzzle to publish it.'); } closePlay(); });
  keyFn = e => { if (e.key === 'Escape' && !play.hidden && !pub) close.click(); };
  addEventListener('keydown', keyFn);

  if (pub) {                                                                     // a published puzzle: just play it
    createView.classList.add('playonly'); close.hidden = true; back.hidden = true;
    createView.appendChild(play); openPlay(); return null;
  }

  /* ---- the editor */
  const wrap = mk('div', 'pxwrap');
  wrap.append(mk('h1', null, o.title), mk('p', 'pxsub', o.sub));
  const prev = mk('div', 'pxprev');
  const save = () => {
    if (!shared.curDraft.id) { shared.curDraft.id = newDraftId(); try { history.replaceState(null, '', '#edit-' + shared.curDraft.id); } catch (e) {} }
    rec.id = shared.curDraft.id; rec.updated = Date.now();
    const { name, ...draft } = rec; saveDraft(draft);                               // the name belongs to the published copy
  };
  const sec = title => { const h = mk('h2', 'pxh', title); wrap.appendChild(h); return h; };
  // every section collapses: each heading becomes a button, and what follows it (up to the next heading) its body.
  // Only the first starts open; what comes before it (the title and the preview) always shows
  const foldSecs = () => [...wrap.querySelectorAll(':scope > .pxh')].forEach((h, i) => {
    const body = mk('div', 'pxfold'), b = pbtn('pxfoldb', '');
    body.id = 'pxfold' + i; b.setAttribute('aria-controls', body.id);
    while (h.nextSibling && !h.nextSibling.classList.contains('pxh')) body.appendChild(h.nextSibling);
    b.append(...h.childNodes); b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>');   // static trusted markup
    h.appendChild(b); h.after(body);
    const open = on => { body.hidden = !on; b.setAttribute('aria-expanded', String(on)); if (!on && body.querySelector('.pxmusic')) stopPreview(); };
    b.addEventListener('click', () => open(body.hidden));
    open(!i);
  });

  /* ---- publishing: solve it once, then name it (same checks as the level creator: pubname.js) */
  const ask = mk('div', 'cwin cdlg'); ask.hidden = true;
  const acard = mk('div', 'cwcard'), ab = mk('div', 'cwbtns'), aPlay = pbtn('cwb main', 'Play'), aCancel = pbtn('cwb', 'Cancel');
  ab.append(aPlay, aCancel); acard.append(mk('h2', null, 'One more step'), mk('p', null, o.askText), ab); ask.appendChild(acard);
  aCancel.addEventListener('click', () => { ask.hidden = true; });
  aPlay.addEventListener('click', () => { ask.hidden = true; save(); verifying = true; openPlay(); });
  const nameDlg = mk('div', 'cwin cdlg'); nameDlg.hidden = true;
  const ncard = mk('div', 'cwcard'), ninput = mk('input', 'cname'), nrow = mk('div', 'cnrow'), nstat = mk('span', 'cnstat'), nerr = mk('div', 'cerr'), nb = mk('div', 'cwbtns');
  ninput.type = 'text'; ninput.maxLength = 30; ninput.placeholder = o.namePh; ninput.setAttribute('aria-label', 'Minigame name'); ninput.autocomplete = 'off';
  nstat.setAttribute('role', 'img'); nrow.append(ninput, nstat);
  const nok = pbtn('cwb main', 'Publish'), ncancel = pbtn('cwb', 'Don\u2019t publish'); nb.append(nok, ncancel);
  ncard.append(mk('h2', null, 'Name your minigame'), mk('p', null, 'This is the name players will see when it comes up in the swipe feed.'), nrow, nerr, nb); nameDlg.appendChild(ncard);
  let seq = 0, timer = 0, okName = null;
  const setStat = (st, m) => {
    nstat.className = 'cnstat' + (st ? ' ' + st : '');
    nstat.innerHTML = st === 'ok' ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : st === 'bad' ? '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>' : '';   // static trusted markup
    nstat.setAttribute('aria-label', st === 'ok' ? 'Name is OK' : st === 'bad' ? 'Name not allowed' : st === 'busy' ? 'Checking name' : '');
    nerr.textContent = m || '';
  };
  const check = async () => {
    const my = ++seq, v = ninput.value.trim(); okName = null; nok.disabled = true; setStat('busy');
    const m = await nameProblem(v, rec.id);
    if (my !== seq) return;
    if (m) setStat('bad', m); else { okName = v; setStat('ok'); nok.disabled = false; }
  };
  ninput.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') submit(); });
  ninput.addEventListener('input', () => { clearTimeout(timer); ++seq; okName = null; nok.disabled = true; setStat('busy'); timer = setTimeout(check, 300); });
  const submit = () => {
    const v = ninput.value.trim(); if (nok.disabled || okName !== v) return;
    save(); const { name, ...draft } = rec; savePub({ ...draft, name: v }); nameDlg.hidden = true;
    toast('Published as \u201c' + v + '\u201d! It\u2019s in the swipe feed and on your home screen.');
  };
  nok.addEventListener('click', submit);
  ncancel.addEventListener('click', () => { nameDlg.hidden = true; toast(o.unchanged || 'Not published. Your puzzle is unchanged.'); });
  const askName = () => {
    const old = getPubs().find(x => x.id === rec.id), base = o.defName || 'My puzzle';
    let n = getPubs().length + 1, def = old ? old.name : base + ' ' + n;
    while (!old && getPubs().some(x => x.name.toLowerCase() === def.toLowerCase())) def = base + ' ' + (++n);
    ninput.value = def; nameDlg.hidden = false; check(); setTimeout(() => { ninput.focus(); ninput.select(); }, 50);
  };

  /* ---- background music: the same tracks as the platformers (games/sfx.js); a tap previews one, a second tap stops it.
     They're in two menus, Free and Premium (musicmenu.js); the picked track's opens first.
     Premium ones are locked on the free plan (a draft that already has one keeps it) */
  let stopPreview = () => {};                                                    // the Music section closing stops its preview
  const musicSec = () => {
    sec('Music');
    if (!rec.music) rec.music = musicOf(rec);
    const row = mk('div', 'pxsizes pxmusic'), note = mk('small', 'pxnote');
    let btns = [];
    const NOTE = '<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.8"/><circle cx="17.5" cy="16" r="2.8"/></svg>';
    const MUTE = '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9l5 6m0-6l-5 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
    let previewing = null;
    const mark = () => {
      btns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec.music); b.classList.toggle('playing', id === previewing); b.setAttribute('aria-pressed', String(id === rec.music)); });
      const t = MUSIC_TRACKS.find(x => x.id === rec.music);
      note.textContent = t ? t.label + ': ' + t.desc + '. ' + (previewing ? 'Playing a preview: tap it again to stop.' : 'Tap it to hear it.') + ' It plays while your game is played.' : 'No music, just the game\u2019s sounds.';
      if (t) addLicense(note, t.id);
    };
    const fill = () => { btns = []; row.textContent = ''; menus.tracks().forEach(addTrack); mark(); };
    const menus = musicMenus(fill);
    const addTrack = t => {
      const b = pbtn('pxsbtn'), ic = mk('span', 'stkic'); ic.innerHTML = t.id === 'none' ? MUTE : NOTE;   // static trusted markup
      const locked = () => !!t.premium && !hasPremium() && rec.music !== t.id;
      b.append(ic, mk('span', null, t.label));
      if (t.premium) {
        const tag = mk('em', 'pxprem'), lk = locked(); tag.innerHTML = (lk ? LOCK : '') + 'Premium'; b.appendChild(tag); b.classList.toggle('lock', lk);   // static trusted markup
        b.setAttribute('aria-label', t.label + (lk ? ' (Premium, locked)' : ' (Premium)'));
      }
      b.addEventListener('click', () => {
        if (locked()) { b.classList.add('lock'); toast(t.label + ' is Premium music. Get Premium to use it in your games.'); return; }
        if (t.id === 'none' || previewing === t.id) { previewing = null; stopMusic(PREVIEW); }
        else { previewing = t.id; playMusic(t.id, PREVIEW); }
        if (rec.music !== t.id) { rec.music = t.id; save(); }
        mark();
      });
      btns.push([t.id, b]); row.appendChild(b);
    };
    menus.showFor(rec.music); wrap.append(menus.el, row, note); fill();
    stopPreview = () => { if (previewing) { previewing = null; stopMusic(PREVIEW); mark(); } };
  };

  const finish = () => {
    if (!o.noMusic) musicSec();                                                  // noMusic: Note Drop, whose notes are the music
    foldSecs();
    const btns = mk('div', 'pxbtns'), test = pbtn('pxgo', 'Test play'), pubBtn = pbtn('pxgo main', 'Publish');
    btns.append(test, pubBtn); wrap.appendChild(btns);
    test.addEventListener('click', () => { verifying = false; openPlay(); });
    pubBtn.addEventListener('click', () => { if (!mayPublish(rec.id, () => rec)) return; if (played) { save(); askName(); } else ask.hidden = false; });
    createView.append(wrap, play, ask, nameDlg);
  };
  return { wrap, prev, sec, save, finish };
}
