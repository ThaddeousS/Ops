// Player data store. One JSON file per player in DATA_DIR:
//   { id, created, updated, kv: { [key]: value }, drafts: [rec...], published: [rec...] }
// Lists are newest first and capped at LIST_CAP, the same rules the client used with localStorage.
// Everything goes through this module, so it can be swapped for a real database later
// without touching the HTTP layer.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const LIST_CAP = 30;
const LISTS = ['drafts', 'published'];

function createDb(dataDir) {
  const dir = path.join(dataDir, 'players');
  fs.mkdirSync(dir, { recursive: true });
  const cache = new Map();   // id -> player object (loaded players stay in memory)
  const writes = new Map();  // id -> promise chain, so writes to one file never overlap

  const fileOf = (id) => path.join(dir, id + '.json');
  const blank = (id) => ({ id, created: Date.now(), updated: Date.now(), kv: {}, drafts: [], published: [] });

  async function load(id) {
    if (cache.has(id)) return cache.get(id);
    let p;
    try { p = JSON.parse(await fsp.readFile(fileOf(id), 'utf8')); }
    catch (e) { if (e.code !== 'ENOENT') throw e; p = blank(id); p.isNew = true; }
    if (cache.has(id)) return cache.get(id); // another request loaded it meanwhile
    cache.set(id, p);
    return p;
  }

  function persist(p) {
    p.updated = Date.now(); delete p.isNew;
    const file = fileOf(p.id), tmp = file + '.tmp';
    const next = (writes.get(p.id) || Promise.resolve()).then(async () => {
      await fsp.writeFile(tmp, JSON.stringify(p));
      await fsp.rename(tmp, file);                    // atomic replace: a crash never leaves half a file
    });
    writes.set(p.id, next.catch(() => {}));
    return next;
  }

  const isEmpty = (p) => !Object.keys(p.kv).length && !p.drafts.length && !p.published.length;

  return {
    LIST_CAP,
    async get(id) { const p = await load(id); return { kv: p.kv, drafts: p.drafts, published: p.published, empty: isEmpty(p) }; },
    async setKv(id, key, value) {
      const p = await load(id);
      if (value === null || value === undefined) delete p.kv[key]; else p.kv[key] = value;
      await persist(p);
    },
    async putRecord(id, list, rec) {
      const p = await load(id);
      p[list] = [rec, ...p[list].filter((r) => r.id !== rec.id)].slice(0, LIST_CAP);
      await persist(p);
    },
    async deleteRecord(id, list, recId) {
      const p = await load(id);
      const before = p[list].length;
      p[list] = p[list].filter((r) => r.id !== recId);
      if (p[list].length !== before) await persist(p);
      return p[list].length !== before;
    },
    // one-time upload of data the browser had in localStorage; only into an empty player
    async importAll(id, data) {
      const p = await load(id);
      if (!isEmpty(p)) return false;
      p.kv = { ...data.kv };
      for (const l of LISTS) p[l] = data[l].slice(0, LIST_CAP);
      await persist(p);
      return true;
    },
    async flush() { await Promise.all([...writes.values()]); },
  };
}

module.exports = { createDb, LISTS };
