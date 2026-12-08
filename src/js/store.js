// Player data: scores, run counts, likes, comments (key/value) and level records (drafts, published).
//
// Server mode: everything is loaded from the API once at startup (initStore) and kept in memory, so
// reads stay synchronous. Writes update memory at once and are sent to the server in order through a
// queue that retries while the server is unreachable.
// Local mode: if no server answers at startup, data lives in this browser's localStorage under
// "mgs:<key>", exactly like the builds before the server existed (and like the Claude artifact).
//
// API address: build with MGS_API=https://host/api to fix it. Otherwise a page served over http(s)
// uses /api on its own host, and a page opened from a file uses http://localhost:3000/api.
import { toast } from './home/helpers.js';

const CONFIGURED = typeof __MGS_API__ === 'string' ? __MGS_API__ : '';
const FROM_FILE = location.protocol === 'file:';
const API = (CONFIGURED || (FROM_FILE ? 'http://localhost:3000/api' : '/api')).replace(/\/$/, '');
const LS = 'mgs:';
const LIST_CAP = 30;
const PLAYER_KEY = LS + 'player';

let online = false;
let kv = {};                                   // server mode: all key/values; local mode: lazy cache
const lists = { drafts: [], published: [] };

const ls = {
  get(k) { try { const raw = localStorage.getItem(LS + k); return raw == null ? null : JSON.parse(raw); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) {} },
};

function playerId() {                          // anonymous id for this browser (no accounts yet)
  let id = null;
  try { id = localStorage.getItem(PLAYER_KEY); } catch (e) {}
  if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
    const b = crypto.getRandomValues(new Uint8Array(16));
    id = 'p_' + Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(PLAYER_KEY, id); } catch (e) {}
  }
  return id;
}
const PID = playerId();

async function req(method, path, body, timeout = 10000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
  const json = body === undefined ? undefined : JSON.stringify(body);
  try {
    const r = await fetch(API + path, {
      method, signal: ctl.signal, keepalive: !!json && json.length < 60000,   // small writes survive closing the tab
      headers: { 'X-Player-Id': PID, ...(json ? { 'Content-Type': 'application/json' } : {}) }, body: json,
    });
    if (!r.ok) { const e = new Error(method + ' ' + path + ': ' + r.status); e.status = r.status; throw e; }
    return r.status === 204 ? null : r.json();
  } finally { clearTimeout(t); }
}

/* ---- write queue: in order, retried while the server is down */
const queue = [];
let pumping = false, warned = false;
function send(method, path, body) {
  const op = { method, path, body };
  const i = queue.findIndex((o, n) => o.path === path && !(pumping && n === 0));   // a newer write to the same thing replaces an unsent one
  if (i >= 0) queue[i] = op; else queue.push(op);
  pump();
}
async function pump() {
  if (pumping) return;
  pumping = true;
  while (queue.length) {
    const op = queue[0];
    try {
      await req(op.method, op.path, op.body);
      queue.shift();
      if (warned) { warned = false; toast('Connected again \u2014 everything is saved'); }
    } catch (e) {
      if (e.status && e.status < 500 && e.status !== 408 && e.status !== 429) {   // rejected for good (or already deleted): drop it
        if (e.status !== 404) console.warn('Save rejected by server', e.message);
        queue.shift(); continue;
      }
      if (!warned) { warned = true; toast('Can\u2019t reach the server \u2014 will keep trying'); }
      await new Promise(r => setTimeout(r, 4000));
    }
  }
  pumping = false;
}
addEventListener('beforeunload', e => { if (queue.length) { e.preventDefault(); e.returnValue = ''; } });   // unsaved changes

/* ---- startup */
function localSnapshot() {                    // what the pre-server builds kept in localStorage
  const out = { kv: {}, drafts: [], published: [] };
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k.startsWith(LS) || k === PLAYER_KEY) continue;
      const key = k.slice(LS.length), v = ls.get(key);
      if (key in lists) { if (Array.isArray(v)) out[key] = v; } else if (v !== null) out.kv[key] = v;
    }
  } catch (e) {}
  return out;
}

export async function initStore() {
  try {
    await req('GET', '/health', undefined, 1500);
    let me = await req('GET', '/me');
    if (me.empty) {                           // first visit with a server: bring this browser's old data along
      const old = localSnapshot();
      if (Object.keys(old.kv).length || old.drafts.length || old.published.length) {
        await req('POST', '/import', old);
        me = await req('GET', '/me');
        toast('Moved your saved games to the server');
      }
    }
    kv = me.kv || {}; lists.drafts = me.drafts || []; lists.published = me.published || [];
    online = true;
  } catch (e) {
    online = false; kv = {};
    lists.drafts = Array.isArray(ls.get('drafts')) ? ls.get('drafts') : [];
    lists.published = Array.isArray(ls.get('published')) ? ls.get('published') : [];
    if (CONFIGURED || FROM_FILE) toast('Server not reachable \u2014 saving on this device only');
  }
}

export const storeMode = () => (online ? 'server' : 'local');

/* ---- key/value: scores ("best"), "runs:<game>", "last:<game>", "react:<game>", "comments:<game>" */
export const store = {
  get(k) {
    if (k in kv) return kv[k];
    return online ? null : (kv[k] = ls.get(k));
  },
  set(k, v) {
    kv[k] = v;
    if (online) send('PUT', '/kv/' + encodeURIComponent(k), { value: v === undefined ? null : v });
    else ls.set(k, v);
  },
};

/* ---- level records: records('drafts') / records('published'), newest first, at most 30 */
export const records = (list) => ({
  all: () => lists[list],
  put(rec) {
    lists[list] = [rec, ...lists[list].filter(x => x.id !== rec.id)].slice(0, LIST_CAP);
    if (online) send('PUT', `/${list}/${encodeURIComponent(rec.id)}`, rec); else ls.set(list, lists[list]);
  },
  remove(id) {
    lists[list] = lists[list].filter(x => x.id !== id);
    if (online) send('DELETE', `/${list}/${encodeURIComponent(id)}`); else ls.set(list, lists[list]);
  },
});
