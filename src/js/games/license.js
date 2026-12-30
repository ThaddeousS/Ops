// The license of a music track that must be shown with it (assets/music/<id>.license.txt, licenseOf in sfx.js): on the
// feed's start screen, and in the text under the tracks in both creators' Music sections while that track is picked.
import { mk } from '../feed.js';
import { licenseOf } from './sfx.js';

// puts a license's lines into el, its address as a link
export function licenseLines(el, text) {
  text.split('\n').forEach(line => {
    const row = mk('span');
    if (/^https?:\/\/\S+$/.test(line)) { const a = mk('a', null, line); a.href = line; a.target = '_blank'; a.rel = 'noopener noreferrer'; row.appendChild(a); }
    else row.textContent = line;
    el.appendChild(row);
  });
}
// adds a track's license to the end of a creator's text about it, when it has one to show
export function addLicense(note, id) {
  const text = licenseOf(id);
  if (text) { const box = mk('span', 'lictext'); licenseLines(box, text); note.appendChild(box); }
}
