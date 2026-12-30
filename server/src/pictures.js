// Picture search for Pictured puzzles (a Premium feature): a player types some words, and this finds up to 3 web
// pictures that are safe to show, keeps a copy of each and returns them.
//
// 1. The words are checked for cursing and slurs (badwords.js).
// 2. Openverse (api.openverse.org, an index of openly licensed images from Flickr, Wikimedia Commons and others; no
//    API key) is searched with mature=false, its safe search: results its sources mark as mature are left out.
//    Only public domain pictures (PUBLIC_DOMAIN: CC0 and the Public Domain Mark) are asked for, and any other license
//    in the answer is dropped, so puzzles never use a copyrighted picture: even Creative Commons licenses like CC BY
//    keep the copyright (and NC / ND ones forbid commercial use or changes). The licenses are as Openverse's sources
//    report them. Results flagged as sensitive, or under 400 x 300 px, are skipped.
// 3. Each candidate is downloaded (http(s) only, public addresses only, at most MAX_BYTES, TIMEOUT_MS), and ffmpeg
//    turns it into a 960 x 720 JPEG (scaled to cover, centre cropped), the picture space of a Pictured puzzle.
// 4. The same NSFW model as recorded runs scores it (moderation.js image(): stricter than for videos). Only pictures
//    that pass are kept, as DATA_DIR/pictures/<id>.jpg with <id>.json (who searched, title, credit, license, source).
// Up to MAX_CANDIDATES are tried, FETCH_AT_ONCE at a time, until 3 pass. "Load more" searches the same words again from
// where the last one stopped (find()'s from / next, a place in the whole list of results), so no picture comes twice.
// A kept picture nobody uses (no saved record mentions its id) is deleted after KEEP_UNUSED_MS (cleanup()).
const { spawn } = require('child_process');
const crypto = require('crypto');
const dns = require('dns').promises;
const fs = require('fs');
const net = require('net');
const path = require('path');
const { hasBadWords } = require('./badwords');

const W = 960, H = 720;
const WANT = 3, MAX_CANDIDATES = 12, FETCH_AT_ONCE = 4;
const PAGE = 20, MAX_PAGE = 12, MAX_SEARCHES = 3;                                // Openverse without an API key: 20 results a page, 240 in all; at most 3 pages a search here
const MAX_BYTES = 12 * 1024 * 1024, TIMEOUT_MS = 10e3, MAX_REDIRECTS = 3;
const SEARCH_TIMEOUT_MS = 20e3;                                                  // Openverse can take about 9 s for a search it hasn't seen lately
const KEEP_UNUSED_MS = 24 * 3600e3;
const PUBLIC_DOMAIN = ['cc0', 'pdm'];                                            // Openverse license ids: CC0, Public Domain Mark
const ID_RE = /^w[0-9a-f]{16}$/;
const LICENSES = { cc0: 'CC0', pdm: 'Public domain', by: 'CC BY', 'by-sa': 'CC BY-SA', 'by-nd': 'CC BY-ND', 'by-nc': 'CC BY-NC', 'by-nc-sa': 'CC BY-NC-SA', 'by-nc-nd': 'CC BY-NC-ND', sampling: 'Sampling+', 'nc-sampling': 'NC Sampling+' };

const clean = (v, max) => String(v == null ? '' : v).replace(/[<>&"'`\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

// is this address on the public internet? (no loopback, private, link-local, carrier-grade NAT, multicast...)
function publicIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)));
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return publicIp(v.slice(7));
  return !(v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb') || v.startsWith('ff'));
}
async function checkUrl(u) {
  let url; try { url = new URL(u); } catch (e) { return null; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password) return null;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true }).catch(() => []);
  return addrs.length && addrs.every((a) => publicIp(a.address)) ? url : null;
}

// the image's bytes, following at most MAX_REDIRECTS redirects, each to a public address
async function download(u, fetchImpl, check = checkUrl) {
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const url = await check(u); if (!url) return null;
    const r = await fetchImpl(url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': 'MinigameShorts-PictureSearch/1.0', Accept: 'image/*' } });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = new URL(r.headers.get('location'), url).href; continue; }
    if (!r.ok || !/^image\//i.test(r.headers.get('content-type') || '')) return null;
    if (Number(r.headers.get('content-length')) > MAX_BYTES) return null;
    const parts = []; let n = 0;
    for await (const c of r.body) { n += c.length; if (n > MAX_BYTES) return null; parts.push(c); }
    return Buffer.concat(parts);
  }
  return null;
}

// any image ffmpeg can read -> a 960 x 720 JPEG file (cover, centre crop). False when it isn't a readable picture.
function toJpeg(buf, out) {
  return new Promise((resolve) => {
    const ffmpeg = require('ffmpeg-static');
    const p = spawn(ffmpeg, ['-v', 'error', '-y', '-i', 'pipe:0', '-frames:v', '1', '-vf', `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}`, '-q:v', '3', '-f', 'image2', '-c:v', 'mjpeg', out]);
    p.stdin.on('error', () => {}); p.stderr.resume();
    p.on('error', () => resolve(false));
    p.on('close', (code) => resolve(code === 0 && fs.existsSync(out) && fs.statSync(out).size > 0));
    p.stdin.end(buf);
  });
}

// Openverse search, one page: { list: candidates { at, url, title, credit, license, source }, more: is there another page }.
// at: the result's place in the whole list, counted before any are left out
async function openverse(q, fetchImpl, page = 1) {
  const u = 'https://api.openverse.org/v1/images/?' + new URLSearchParams({ q, page: String(page), page_size: String(PAGE), mature: 'false', license: PUBLIC_DOMAIN.join(',') });
  const r = await fetchImpl(u, { signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS), headers: { 'User-Agent': 'MinigameShorts-PictureSearch/1.0', Accept: 'application/json' } });
  if (!r.ok) throw Object.assign(new Error('Picture search is busy. Try again in a minute.'), { status: r.status === 429 ? 429 : 502 });
  const j = await r.json();
  const list = (Array.isArray(j.results) ? j.results : []).map((x, i) => ({ x, at: (page - 1) * PAGE + i }))
    .filter(({ x }) => x && typeof x.url === 'string' && PUBLIC_DOMAIN.includes(x.license) && !x.mature && !(Array.isArray(x.unstable__sensitivity) && x.unstable__sensitivity.length)
      && !(x.width && x.width < 400) && !(x.height && x.height < 300))
    .map(({ x, at }) => ({
      at, url: x.url, title: clean(x.title, 80) || 'Untitled', credit: clean(x.creator, 60),
      license: LICENSES[x.license] || clean(String(x.license || '').toUpperCase(), 20), source: typeof x.foreign_landing_url === 'string' && /^https?:\/\//.test(x.foreign_landing_url) ? x.foreign_landing_url.slice(0, 300) : '',
    }));
  return { list, more: page < Number(j.page_count) };
}

// moderator: moderation.js createModerator() (its image()). search: (q, fetch, page) -> { list, more } as openverse(), checkHost: url -> URL or
// null (only public addresses); tests pass their own.
function createPictures({ dataDir, moderator, fetchImpl = fetch, search = openverse, checkHost = checkUrl, log = console }) {
  const dir = path.join(dataDir, 'pictures');
  fs.mkdirSync(dir, { recursive: true });
  const file = (id) => (ID_RE.test(id) ? path.join(dir, id + '.jpg') : null);

  const metaOf = (id) => { try { return JSON.parse(fs.readFileSync(path.join(dir, id + '.json'), 'utf8')); } catch (e) { return null; } };

  // up to WANT new pictures for q -> { pictures, next }. next: where a further search of the same words goes on (pass it
  // back as from), null when there are no more results. shown: ids the player already has on screen; the same picture
  // isn't given again, also when the search lists it twice
  async function find(q, owner, { from = 0, shown = [] } = {}) {
    q = clean(q, 80);
    if (!q) throw Object.assign(new Error('Type what to search for'), { status: 400 });
    if (hasBadWords(q)) throw Object.assign(new Error('That search has words that aren\u2019t allowed'), { status: 400, code: 'bad_words' });
    const had = shown.filter((id) => ID_RE.test(id)).map(metaOf).filter(Boolean);
    const urls = new Set(had.map((m) => m.url)), hashes = new Set(had.map((m) => m.hash));
    const drop = (id) => fs.rmSync(path.join(dir, id + '.jpg'), { force: true });
    let kept = [], pos = from, tried = 0, end = false;
    const attempt = async (c) => {
      const id = 'w' + crypto.randomBytes(8).toString('hex'), out = path.join(dir, id + '.jpg');
      try {
        const buf = await download(c.url, fetchImpl, checkHost); if (!buf) return;
        const hash = crypto.createHash('sha1').update(buf).digest('hex');
        if (hashes.has(hash)) return;                          // the same picture from another address
        hashes.add(hash);
        if (!(await toJpeg(buf, out))) return;
        const v = await moderator.image(out);
        if (!v.ok) { log.warn(`Picture search "${q}": refused ${c.url} (${v.reason}, ${v.score} / ${v.sexy})`); drop(id); return; }
        kept.push({ id, hash, c });
      } catch (e) { drop(id); }                                // unreachable, too slow, too big: try the next one
    };
    for (let asked = 0; asked < MAX_SEARCHES && kept.length < WANT && tried < MAX_CANDIDATES && !end; asked++) {
      const page = Math.floor(pos / PAGE) + 1;
      if (page > MAX_PAGE) { end = true; break; }
      let r;
      try { r = await search(q, fetchImpl, page); } catch (e) { if (!asked) throw e; break; }   // a later page failed: give what there is
      const list = r.list.filter((c) => c.at >= pos && !urls.has(c.url) && urls.add(c.url));
      let next = 0;
      const worker = async () => { while (kept.length < WANT && tried < MAX_CANDIDATES && next < list.length) { tried++; await attempt(list[next++]); } };
      await Promise.all(Array.from({ length: FETCH_AT_ONCE }, worker));
      kept.sort((a, b) => a.c.at - b.c.at);                    // the search's own order
      kept.splice(WANT).forEach((k) => drop(k.id));            // too many passed at once: the later ones come next time
      if (kept.length === WANT) pos = kept[WANT - 1].c.at + 1;
      else pos = next < list.length ? list[next - 1].at + 1 : page * PAGE;
      end = !(r.more && page < MAX_PAGE) && !list.some((c) => c.at >= pos);
    }
    const pictures = kept.map(({ id, hash, c }) => {
      const p = { id, title: c.title, credit: c.credit, license: c.license, source: c.source };
      fs.writeFileSync(path.join(dir, id + '.json'), JSON.stringify({ ...p, owner, created: Date.now(), query: q, url: c.url, hash }));
      return p;
    });
    return { pictures, next: end ? null : pos };
  }

  // delete kept pictures older than KEEP_UNUSED_MS that no saved record uses. used(id) -> boolean
  function cleanup(used, now = Date.now()) {
    let n = 0;
    for (const f of fs.readdirSync(dir)) {
      const id = f.replace(/\.(jpg|json)$/, ''); if (!ID_RE.test(id) || !f.endsWith('.jpg')) continue;
      const at = fs.statSync(path.join(dir, f)).mtimeMs;
      if (now - at < KEEP_UNUSED_MS || used(id)) continue;
      fs.rmSync(path.join(dir, f), { force: true }); fs.rmSync(path.join(dir, id + '.json'), { force: true }); n++;
    }
    return n;
  }
  // who searched a kept picture (its .json), or null if it isn't kept
  function owner(id) {
    const m = ID_RE.test(id) && metaOf(id); return (m && m.owner) || null;
  }
  // delete a kept picture now (the player who searched it asked). -> false if it wasn't there
  function remove(id) {
    if (!ID_RE.test(id) || !fs.existsSync(path.join(dir, id + '.jpg'))) return false;
    fs.rmSync(path.join(dir, id + '.jpg'), { force: true }); fs.rmSync(path.join(dir, id + '.json'), { force: true });
    return true;
  }
  return { find, file, cleanup, owner, remove };
}

module.exports = { createPictures, openverse, publicIp, PICTURE_ID_RE: ID_RE };
