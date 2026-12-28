// The Note Drop creator (view 'notedrop', #build-notedrop / #edit-<id>; a published one, #game-<id>, just plays). On
// puzzshell.js like the other reflex creators: a preview, the song (SONGS; a tap picks it and plays its start on the
// piano), how fast the notes fall, how many lanes (with a row of their colours), and (Premium) a picture per lane
// (games/faces.js). No Music section: the notes are the music (o.noMusic). Publishing needs one finished run,
// however it goes (anyRun): the song always ends. Saved as a draft on every change.
import { shared } from '../../store/state.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { imageFaces } from '../faces.js';
import { LANES, SONGS, SPEEDS, laneCol, laneImg, noteDropSvg, noteIconSvg, playNoteDrop, previewSong, songOf, tidyNoteDrop } from './engine.js';

const ptsTxt = n => n + (n === 1 ? ' point' : ' points');
let stopPreview = null;
const quiet = () => { if (stopPreview) { stopPreview(); stopPreview = null; } };
export const stopNoteDrop = () => { quiet(); stopShell('ndview'); };

export function startNoteDrop() {
  stopNoteDrop();
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidyNoteDrop({ mode: 'notedrop', song: 'twinkle', speed: 'normal', lanes: LANES.def, level: [], player: {}, ...(pub || dr || {}) });
  const sh = puzzleShell({
    rec, cls: 'ndview', startText: '0 points', noMusic: true, anyRun: true,
    play: (stage, r, cbs) => { quiet(); return playNoteDrop(stage, r, {
      keys: true, top: 6, onStart: cbs.onStart,
      onScore: (p, s) => cbs.onScore(ptsTxt(p) + ' \u00b7 ' + s.hit + ' of ' + s.total),
      onOver: s => cbs.onWin(s)
    }); },
    winTitle: s => ptsTxt(s.points) + '!',
    winText: s => 'You played ' + s.hit + ' of ' + s.total + ' notes (' + s.perfect + ' perfect), held ' + s.held + ' of ' + s.long + ' long ones to the end, best streak ' + s.best + '.' + (s.hit === s.total ? ' Every note!' : ''),
    playMsg: () => 'Tap each note on its circle, hold the ones with a tail',
    title: 'Make a Note Drop game', sub: 'Pick a song, how fast its notes fall and how many coloured lanes there are. Players tap each note as it reaches the circle above its key, hold the ones with a tail, and playing it right plays the song.',
    askText: 'To publish, play your game once to the end of the song.',
    notPub: 'Not published. Play it to the end of the song to publish it.', unchanged: 'Not published. Your game is unchanged.',
    namePh: 'e.g. Twinkle Tapper', defName: 'My song'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg'); prev.appendChild(view);
  const drawPrev = () => { view.innerHTML = noteDropSvg(rec, 'cr'); };            // built from the record's ids, looked up in the tables
  wrap.append(prev, mk('small', 'pxnote', 'Preview. Notes fall down the lanes; tap each one as it crosses its circle. Notes with a tail are held until it runs out: the longer the hold, the more points, up to 4 times. The game ends when the song does.'));
  const changed = () => { tidyNoteDrop(rec); songs(); swatches(); faces.refresh(); drawPrev(); save(); };

  // the song: one button each; a tap picks it and plays how it starts
  sec('Song');
  const sw = mk('div', 'pxsizes ndsongs'), snote = mk('small', 'pxnote');
  const NOTE = '<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.8"/><circle cx="17.5" cy="16" r="2.8"/></svg>';
  const songs = () => {
    sw.textContent = '';
    SONGS.forEach(s => {
      const on = s.id === rec.song, b = pbtn('pxsbtn' + (on ? ' sel' : '')), ic = mk('span', 'stkic'); ic.innerHTML = NOTE;   // static trusted markup
      b.append(ic, mk('span', null, s.name)); b.setAttribute('aria-pressed', String(on));
      b.addEventListener('click', () => { quiet(); stopPreview = previewSong(s.id); if (rec.song !== s.id) { rec.song = s.id; changed(); } });
      sw.appendChild(b);
    });
    snote.textContent = songOf(rec.song).notes.length + ' notes. Tap a song to hear how it starts. All are old public domain tunes.';
  };
  wrap.append(sw, snote);

  // how fast the notes fall: a row of choice buttons, as in the other reflex creators
  sec('Note speed');
  const srow = mk('div', 'pxsizes stk4'), sbtns = [];
  SPEEDS.forEach((c, i) => {
    const b = pbtn('pxsbtn'), ic = mk('span', 'stkic');
    ic.innerHTML = '<svg viewBox="0 0 48 24">' + Array.from({ length: i + 1 }, (_, j) => `<path d="M${24 - (i + 1) * 5 + j * 10} 6l6 6 6-6" transform="translate(-6 0)"/>`).join('') + '</svg>';   // downward chevrons
    b.append(ic, mk('span', null, c.name));
    b.addEventListener('click', () => { rec.speed = c.id; smark(); save(); });
    sbtns.push([c.id, b]); srow.appendChild(b);
  });
  const smark = () => sbtns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec.speed); b.setAttribute('aria-pressed', String(id === rec.speed)); });
  smark(); wrap.appendChild(srow);
  wrap.appendChild(mk('small', 'pxnote', 'How fast the notes fall. The song keeps its own tempo, so faster notes are spread further apart. It doesn\u2019t speed up: the game ends when the song does.'));

  // how many lanes (keys and colours), with a row of their colours
  const wh = sec('Note colours '), wv = mk('b', null, String(rec.lanes)); wh.appendChild(wv);
  const r = mk('input', 'pxrange'); r.type = 'range'; r.min = LANES.min; r.max = LANES.max; r.step = 1; r.value = rec.lanes; r.setAttribute('aria-label', 'Number of note colours');
  const rl = mk('div', 'pxrl'); rl.append(mk('span', null, LANES.min + ' \u00b7 easy'), mk('span', null, LANES.max + ' \u00b7 hard'));
  const rot = mk('div', 'stkrot ccrot'), lnote = mk('small', 'pxnote');
  const swatches = () => {
    rot.textContent = '';
    for (let k = 0; k < rec.lanes; k++) { const d = mk('span', 'ndsw'); d.innerHTML = noteIconSvg(laneCol(rec, k), laneImg(rec, k)); rot.appendChild(d); }
    lnote.textContent = rec.lanes + ' keys, one per colour. Low notes go to the left keys, high notes to the right.';
  };
  r.addEventListener('input', () => { rec.lanes = +r.value; wv.textContent = String(rec.lanes); tidyNoteDrop(rec); swatches(); faces.refresh(); drawPrev(); });
  r.addEventListener('change', save);
  wrap.append(r, rl, rot, lnote);

  /* ---- Use Images (Premium): a picture per lane (games/faces.js) */
  const faces = imageFaces({
    rec, wrap, max: LANES.max, count: () => rec.lanes, name: k => laneCol(rec, k).name, colour: k => laneCol(rec, k).c,
    title: k => 'Picture for the ' + laneCol(rec, k).name.toLowerCase() + ' notes', heading: 'Note pictures',
    note: 'Tap a colour to give its notes a picture. It shows inside each note, rimmed in that colour.',
    lockMsg: 'Picture notes are a Premium feature. Get Premium to use them in your games.',
    tidy: tidyNoteDrop, changed: () => { swatches(); drawPrev(); save(); }
  });

  songs(); swatches(); drawPrev();
  sh.finish();
}
