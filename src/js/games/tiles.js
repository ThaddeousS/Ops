// The grid every creator's list of squares lies in (.sqgrid, tiles.css): 2 rows of 4 squares of one size, scrolling
// sideways when there are more than 8 (one row for 4 or fewer), with arrows that show only then and scroll it a page.
// tileGrid(row) makes row one and returns { arrows, update(reveal) }: put arrows where they belong. It follows the row's
// squares by itself: when they change, when its section opens (then it scrolls to the picked one, .sel) and on resize.
// autoTiles(root) does it for every list in LISTS under root, now and as they're added, with the arrows above the list
// (after it for the small ones, SMALL, which are rows inside a card): the puzzle page (puzzshell.js) uses it, so a new
// creator's lists get it by using one of these classes.
import { mk } from '../feed.js';

const SMALL = '.tgbad .tgsws, .rccols .tgsws';
const LISTS = '.pxsizes, .pxpics, .tggoods, .mtgoals, .mtslots, .prsyms, .prbacks, ' + SMALL;
const COLS = 4;

export function tileGrid(row) {
  row.classList.add('sqgrid'); row.dataset.tiles = '1';
  let wide = 0;
  return sideArrows(row, {
    before: reveal => {
      row.classList.toggle('sqone', row.children.length <= COLS);
      const sel = reveal && row.querySelector('.sel');
      if (sel) { const a = row.getBoundingClientRect(), b = sel.getBoundingClientRect(); if (b.left < a.left || b.right > a.right) row.scrollLeft += b.left - a.left - 3; }
    },
    sized: () => { const shown = !wide && row.clientWidth; wide = row.clientWidth; return !!shown; }
  });
}

// arrows for a row that scrolls sideways, shown only while it does: { arrows, update }. before(x) runs first at every update,
// sized() at every change of the row's size and gives update its x. beside: the arrows take their room from the row itself
export function sideArrows(row, { before = () => {}, sized = () => false, beside = false } = {}) {
  const arrows = mk('div', 'sqarrows'), arrow = (dir, label, path) => {
    const b = mk('button', 'sqarrow'); b.type = 'button'; b.setAttribute('aria-label', label); b.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + path + '"/></svg>';   // static trusted markup
    b.addEventListener('click', () => row.scrollBy({ left: dir * row.clientWidth, behavior: 'smooth' }));
    arrows.appendChild(b); return b;
  };
  const left = arrow(-1, 'Scroll back', 'M15 5l-7 7 7 7'), right = arrow(1, 'Show more', 'M9 5l7 7-7 7');
  arrows.hidden = true;
  const update = x => {
    before(x);
    if (!row.clientWidth) return;
    arrows.hidden = row.scrollWidth <= row.clientWidth + (beside && !arrows.hidden ? arrows.offsetWidth : 0) + 2;
    left.disabled = row.scrollLeft < 8; right.disabled = row.scrollLeft + row.clientWidth > row.scrollWidth - 8;
  };
  row.addEventListener('scroll', () => update(), { passive: true });
  new ResizeObserver(() => update(sized())).observe(row);
  new MutationObserver(() => update()).observe(row, { childList: true });
  update();
  return { arrows, update };
}

export function autoTiles(root) {
  const go = () => root.querySelectorAll(LISTS).forEach(row => {
    if (row.dataset.tiles) return;
    const t = tileGrid(row); if (row.matches(SMALL)) { row.classList.add('sqsmall'); row.after(t.arrows); } else row.before(t.arrows);
  });
  go(); new MutationObserver(go).observe(root, { childList: true, subtree: true });
}
