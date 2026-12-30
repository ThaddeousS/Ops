// The two menus the tracks are in, in both creators' Music sections: Free (with No music) and Premium (the tracks only a
// paid plan may use). musicMenus(changed) is the switch between them: el, id (the open one), tracks() (what's in it),
// and showFor(track id), which opens the menu that track is in. changed() runs when the player switches.
// grid(row) lays out the row the tracks' cards are in (tiles.js), its arrows next to the menus.
import { mk } from '../feed.js';
import { MUSIC_TRACKS } from './sfx.js';
import { tileGrid } from './tiles.js';

const MENUS = [['free', 'Free'], ['premium', 'Premium']];
export function musicMenus(changed) {
  const el = mk('div', 'mumenus'); el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Music menus');
  const m = {
    el, id: 'free',
    tracks: () => m.id === 'premium' ? MUSIC_TRACKS.filter(t => t.premium) : [{ id: 'none', label: 'No music', desc: 'Silence, just the sounds' }, ...MUSIC_TRACKS.filter(t => !t.premium)],
    showFor: track => set(MUSIC_TRACKS.some(t => t.id === track && t.premium) ? 'premium' : 'free')
  };
  const btns = MENUS.map(([id, label]) => {
    const b = mk('button', 'mumenu', label); b.type = 'button';
    b.addEventListener('click', () => { if (id !== m.id) { set(id); changed(); } });
    el.appendChild(b); return [id, b];
  });
  m.grid = row => el.appendChild(tileGrid(row).arrows);
  const set = id => { m.id = id; btns.forEach(([k, b]) => { b.classList.toggle('on', k === id); b.setAttribute('aria-pressed', String(k === id)); }); };
  set('free');
  return m;
}
