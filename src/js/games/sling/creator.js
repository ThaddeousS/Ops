// The Sling Shot creator (view 'sling', #build-sling / #edit-<id>; a published one, #game-<id>, just plays), on the
// puzzle page (puzzshell.js): a preview that is also the block editor (tap a cell on the platform to add or take away a
// block), ready-made layouts, the material for new blocks (each block keeps its own, so they can be mixed), the platform's height, the distance and how many shots the player gets. It's a
// puzzle with its own publish check: 5 s with no block falling, then at least one block knocked off. Saved as a draft on every change.
import { shared } from '../../../store/state.js';
import { mk } from '../../feed.js';
import { getDrafts } from '../../../store/storage.js';
import { puzzleShell, stopShell, pbtn } from '../puzzshell.js';
import { DISTS, HEIGHTS, MATS, PRESETS, SHOTS, blockCount, playSling, ptsText, slingSvg, tidySling } from './engine.js';

const ptsTxt = n => n + (n === 1 ? ' point' : ' points');
export const stopSling = () => stopShell('slview');
const layoutOf = (id, m) => PRESETS.find(p => p.id === id).cells().map(([c, r]) => ({ kind: 'block', c, r, m }));

export function startSling() {
  stopShell('slview');
  const pub = shared.curPub, dr = shared.curDraft.id ? getDrafts().find(x => x.id === shared.curDraft.id) : null;
  const rec = tidySling({ mode: 'sling', shots: SHOTS.def, height: 'medium', mat: 'wood', dist: 'close', level: layoutOf('tower', 'wood'), player: {}, ...(pub || dr || {}) });
  const sh = puzzleShell({
    rec, cls: 'slview', startText: '0 points',
    // a publish check (cbs.verifying) has two steps: the level stands 5 s with no slingshot and no block may fall
    // (onFell), then the game as normal: knocking at least one block off is enough to publish
    play: (stage, r, cbs) => playSling(stage, r, {
      verify: cbs.verifying, onStart: cbs.onStart, onScore: n => cbs.onScore(ptsTxt(n)),
      onShot: n => cbs.onFail(n ? n + (n === 1 ? ' shot' : ' shots') + ' left' : 'Last shot!'),
      onWin: n => cbs.onWin(n),
      onOver: (n, knocked) => cbs.verifying && knocked ? cbs.onWin(n) : cbs.onLose({ n, zero: cbs.verifying }),
      onFell: () => cbs.onLose({ fell: true })
    }),
    winTitle: n => 'Cleared! ' + ptsTxt(n), winText: () => 'Every block is down.',
    loseTitle: v => v.fell ? 'Not steady' : 'Out of shots',
    loseText: v => v.fell ? 'A block fell off the platform before the slingshot appeared. Prop up loose blocks, then publish again.'
      : v.zero ? 'Knock at least one block off the platform to publish.' : ptsTxt(v.n) + '. Knock every block off the platform to clear it.',
    playMsg: () => 'Knock every block off the platform',
    title: 'Make a Sling Shot puzzle', sub: 'Stack blocks on the platform. Players pull back the slingshot to fire at them; every block that hits the floor scores points (' + ptsText() + '). Clear them all to win.',
    askText: 'Publishing takes two steps. First your level stands for 5 seconds with no slingshot, and no block may fall off. Then the slingshot appears: knock at least one block off to publish.',
    verifyMsg: 'Publish check', notPub: 'Not published. Pass the check to publish it.',
    namePh: 'e.g. Tower Topple', defName: 'My sling shot'
  });
  if (!sh) return;
  const { wrap, prev, save, sec } = sh, view = mk('div', 'mtprevsvg slgrid'); prev.appendChild(view);
  const drawPrev = () => { view.innerHTML = slingSvg(rec, 'cr', true); };          // built from the record's numbers and the tables
  view.addEventListener('click', e => {                                           // tap a cell: add or take away a block
    const t = e.target.closest('[data-c]'); if (!t) return;
    const c = +t.dataset.c, r = +t.dataset.r, i = rec.level.findIndex(o => o.c === c && o.r === r);
    if (i < 0) rec.level.push({ kind: 'block', c, r, m: rec.mat });              // an empty square: a block of the picked material
    else if (rec.level[i].m !== rec.mat) rec.level[i].m = rec.mat;               // another material: repaint it
    else rec.level.splice(i, 1);                                                  // the same material: take it away
    changed();
  });
  wrap.append(prev, mk('small', 'pxnote', 'Tap a square to add a block of the material picked below; tap a block to give it that material, or tap it again to take it away. Blocks with nothing under them drop when play starts.'));
  const changed = () => { tidySling(rec); count.textContent = String(blockCount(rec)); drawPrev(); save(); };

  // a row of choice buttons, as in the Stack creator
  const choices = (title, list, key, icon) => {
    sec(title);
    const row = mk('div', 'pxsizes'), btns = [];
    list.forEach(c => {
      const b = pbtn('pxsbtn'), ic = mk('span', 'stkic'); ic.innerHTML = icon(c);   // static markup from the tables
      b.append(ic, mk('span', null, c.name));
      b.addEventListener('click', () => { rec[key] = c.id; mark(); drawPrev(); save(); });
      btns.push([c.id, b]); row.appendChild(b);
    });
    const mark = () => btns.forEach(([id, b]) => { b.classList.toggle('sel', id === rec[key]); b.setAttribute('aria-pressed', String(id === rec[key])); });
    mark(); wrap.appendChild(row);
  };
  // ready-made layouts (in the material picked for new blocks), then that material
  const lh = sec('Blocks '), count = mk('b', null, String(blockCount(rec))); lh.appendChild(count);
  const lrow = mk('div', 'pxsizes slpre');
  PRESETS.forEach(p => {
    const b = pbtn('pxsbtn', p.name);
    b.addEventListener('click', () => { rec.level = layoutOf(p.id, rec.mat); changed(); });
    lrow.appendChild(b);
  });
  wrap.appendChild(lrow);
  choices('Block material', MATS, 'mat', c => `<svg viewBox="0 0 48 24"><rect x="15" y="3" width="18" height="18" rx="2" fill="${c.c}" stroke="${c.d}" stroke-width="2.5"/></svg>`);
  wrap.appendChild(mk('small', 'pxnote', 'New blocks and layouts use this material. Blocks already placed keep theirs, so you can mix them.'));

  choices('Platform height', HEIGHTS, 'height', c => `<svg viewBox="0 0 48 24"><rect x="14" y="${22 - c.h / 14}" width="20" height="${c.h / 14}" fill="#8d939c" stroke="none"/><path d="M2 22h44" stroke-width="2.5"/></svg>`);
  choices('Slingshot distance', DISTS, 'dist', d => `<svg viewBox="0 0 48 24"><path d="M${d.id === 'close' ? 26 : d.id === 'medium' ? 15 : 4} 22v-7l-3-5m3 5 3-5" stroke-width="2.5" fill="none"/><rect x="36" y="12" width="10" height="10" fill="#8d939c" stroke="none"/></svg>`);

  // how many shots
  const shh = sec('Shots '), shv = mk('b', null, String(rec.shots)); shh.appendChild(shv);
  const r = mk('input', 'pxrange'); r.type = 'range'; r.min = SHOTS.min; r.max = SHOTS.max; r.step = 1; r.value = rec.shots; r.setAttribute('aria-label', 'Number of shots');
  const rl = mk('div', 'pxrl'); rl.append(mk('span', null, SHOTS.min + ' \u00b7 hard'), mk('span', null, SHOTS.max + ' \u00b7 easy'));
  r.addEventListener('input', () => { rec.shots = +r.value; shv.textContent = String(rec.shots); });
  r.addEventListener('change', save);
  wrap.append(r, rl, mk('small', 'pxnote', 'Each shot left over when the last block falls is worth a bonus.'));

  drawPrev();
  sh.finish();
}
