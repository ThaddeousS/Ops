// The pop-out menu of symbols (pairs/logic.js SYMS), shared by the Pairs creator (what's on a pair) and the Sticker Spot
// creator (which sticker). symbolMenu({ title(k), name(k), level() (the list whose item k is being changed), icon(id)
// (SVG markup from the tables), pick(k, id) }) adds the menu to the page; returns { open(k) }.
import { mk } from '../feed.js';
import { createView } from '../view.js';
import { pbtn } from './puzzshell.js';
import { tileGrid } from './tiles.js';
import { SYMS } from './pairs/logic.js';

export function symbolMenu(o) {
  const menu = mk('div', 'cwin cdlg mtmenu prmenu'); menu.hidden = true;
  const mcard = mk('div', 'cwcard'), mh = mk('h2'), mgrid = mk('div', 'mtmgrid'), mb = mk('div', 'cwbtns'), mclose = pbtn('cwb', 'Cancel');
  mb.appendChild(mclose); mcard.append(mh, tileGrid(mgrid).arrows, mgrid, mb); menu.appendChild(mcard);
  const close = () => { menu.hidden = true; };
  const open = k => {
    mh.textContent = o.title(k); mgrid.textContent = '';
    SYMS.forEach(s => {
      const at = o.level().findIndex(q => q.s === s.id), on = at === k, b = pbtn('pxsbtn prslot' + (on ? ' sel' : '')), ic = mk('span', 'prsic'); ic.innerHTML = o.icon(s.id);
      b.append(ic, mk('span', null, s.name)); if (at >= 0 && !on) b.appendChild(mk('small', 'prat', o.name(at)));
      b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', () => { close(); o.pick(k, s.id); }); mgrid.appendChild(b);
    });
    menu.hidden = false; setTimeout(() => (mgrid.querySelector('.sel') || mgrid.firstChild).focus(), 30);
  };
  mclose.addEventListener('click', close);
  menu.addEventListener('click', e => { if (e.target === menu) close(); });
  menu.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  createView.appendChild(menu);
  return { open };
}
