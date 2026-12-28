// Loading the games' art. In the single-file build every picture is inside the page; in the server build
// (webpack.config.js, scripts/asset-loader.js) the same names hold addresses of files, fetched when first needed. The
// code is the same for both: a link can fail or be slow, so everything here keeps trying.
import { loadingScreen } from './loading.js';

const wait = n => new Promise(r => setTimeout(r, Math.min(5000, 400 * 2 ** n)));

// one picture, loaded and decoded, kept for the session. It's our own file, so it's asked for until it comes.
const pics = {};
export const loadPic = src => pics[src] || (pics[src] = (async () => {
  for (let n = 0; ; n++) {
    const im = new Image();
    if (await new Promise(ok => { im.onload = () => ok(true); im.onerror = () => ok(false); im.src = src; })) {
      if (im.decode) await im.decode().catch(() => {});           // otherwise the browser may decode it on first use: in the middle of the first frames
      return im;
    }
    await wait(n);
  }
})());
// several at once: [[key, address], ...]; each goes into `into` under its key when it's ready
export const loadPics = (list, into) => Promise.all(list.map(([k, src]) => loadPic(src).then(im => { into[k] = im; })));

// a file's contents (sounds): read(response). Rejects after a few tries; asking again starts over.
export async function loadFile(url, read) {
  for (let n = 0; ; n++) {
    try { const r = await fetch(url); if (!r.ok) throw new Error(url + ': ' + r.status); return await read(r); }
    catch (e) { if (n >= 3) throw e; await wait(n); }
  }
}

// a loading screen over a game while its art comes, if it takes long enough to notice. Resolves like `ready`.
export function showWhile(parent, ready) {
  let screen = null; const t = setTimeout(() => { screen = loadingScreen(parent, true); screen.set(.3); }, 250);
  const over = () => { clearTimeout(t); if (screen) screen.done(); };
  ready.then(over, over);
  return ready;
}

// Phaser (1.4 MB): inside the page in the single file, a file of its own in the server build (fetched ahead in the background)
export let PhaserLib = null;
let lib = null;
export const phaserLib = () => lib || (lib = (async () => {
  for (let n = 0; ; n++) {
    try { PhaserLib = (await import(/* webpackChunkName: "phaser", webpackPrefetch: true */ 'phaser-prebuilt')).default; return PhaserLib; }
    catch (e) { if (n >= 4) { lib = null; throw e; } await wait(n); }
  }
})());

// pictures shown straight on the page (<img>, and <image> in thumbnails): one that failed is asked for again
const tries = new WeakMap();
document.addEventListener('error', e => {
  const el = e.target, a = el && el.tagName === 'IMG' ? 'src' : el && el.tagName === 'image' ? 'href' : null, src = a && el.getAttribute(a), n = tries.get(el) || 0;
  if (!src || !src.startsWith('assets/') || n >= 6) return;
  tries.set(el, n + 1); wait(n).then(() => { if (el.isConnected && el.getAttribute(a) === src) el.setAttribute(a, src); });
}, true);
