// Player data: scores, run counts, likes, comments (key/value) and level records (drafts, published),
// plus the player's account (log in / sign up / log out) and a small API helper for the social features.
//
// Server mode: everything is loaded from the API once at startup (initStore) and kept in memory, so
// reads stay synchronous. Writes update memory at once and are sent to the server in order through a
// queue that retries while the server is unreachable.
// Local mode: if no server answers at startup, data lives in this browser's localStorage under
// "mgs:<key>", exactly like the builds before the server existed (and like the Claude artifact).
//
// Who the server sees: a logged-in account ("mgs:token", sent as a Bearer token), otherwise a guest
// ("mgs:player", an anonymous id). Signing up turns the guest into the account, keeping its data.
//
// API address: build with MGS_API=https://host/api to fix it. Otherwise a page served over http(s)
// uses /api on its own host, and a page opened from a file uses http://localhost:3000/api.
import { toast } from '../home/helpers.js';

const CONFIGURED = typeof __MGS_API__ === 'string' ? __MGS_API__ : '';
const FROM_FILE = location.protocol === 'file:';
const API = (CONFIGURED || (FROM_FILE ? 'http://localhost:3000/api' : '/api')).replace(/\/$/, '');
const LS = 'mgs:';
const LIST_CAP = 30;
const PLAYER_KEY = LS + 'player', TOKEN_KEY = LS + 'token';

let online = false;
const NO_LIMITS = { id: 'free', name: 'Free', recordings: 0, seconds: 30, games: Infinity };   // local mode: no plans, nothing leaves the browser
let limits = NO_LIMITS;                        // what the player's plan allows (server/src/plans.js)
let account = null;                            // { username, email, color } when logged in
let kv = {};                                   // server mode: all key/values; local mode: lazy cache
const lists = { drafts: [], published: [] };

const ls = {
  get(k) { try { const raw = localStorage.getItem(LS + k); return raw == null ? null : JSON.parse(raw); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) {} },
};
const raw = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} },
};

function newGuestId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  const id = 'p_' + Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  raw.set(PLAYER_KEY, id);
  return id;
}
let PID = raw.get(PLAYER_KEY);                 // anonymous id for this browser while nobody is logged in
if (!PID || !/^[A-Za-z0-9_-]{8,64}$/.test(PID)) PID = newGuestId();
let TOKEN = raw.get(TOKEN_KEY);

async function req(method, path, body, timeout = 10000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
  const json = body === undefined ? undefined : JSON.stringify(body);
  try {
    const r = await fetch(API + path, {
      method, signal: ctl.signal, keepalive: !!json && json.length < 60000,   // small writes survive closing the tab
      headers: { ...(TOKEN ? { Authorization: 'Bearer ' + TOKEN } : { 'X-Player-Id': PID }), ...(json ? { 'Content-Type': 'application/json' } : {}) }, body: json,
    });
    if (!r.ok) throw await failure(r, method, path);
    return r.status === 204 ? null : r.json();
  } finally { clearTimeout(t); }
}
async function failure(r, method, path) {      // an Error with the server's reply: .status, .code, .field, and all of it in .info
  let info = {}; try { info = await r.json(); } catch (x) {}
  const e = new Error(info.error || method + ' ' + path + ': ' + r.status);
  e.status = r.status; e.code = info.code; e.field = info.field; e.info = info;
  return e;
}
// binary bodies (recorded runs): send a Blob as the body and get the JSON reply, or fetch one as a Blob
async function blobReq(method, path, blob, timeout) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(API + path, { method, signal: ctl.signal, body: blob, headers: { ...(TOKEN ? { Authorization: 'Bearer ' + TOKEN } : { 'X-Player-Id': PID }), ...(blob ? { 'Content-Type': blob.type.split(';')[0] } : {}) } });
    if (!r.ok) throw await failure(r, method, path);
    return blob ? r.json() : r.blob();
  } finally { clearTimeout(t); }
}
export const apiUpload = (path, blob) => blobReq('POST', path, blob, 300000);
export const apiBlob = (path) => blobReq('GET', path, null, 60000);

/* ---- write queue: in order, retried while the server is down */
const queue = [];
let pumping = false, warned = false;
function send(method, path, body, key = path) {
  const op = { method, path, body, key };
  const i = queue.findIndex((o, n) => o.key === key && !(pumping && n === 0));   // a newer write to the same thing replaces an unsent one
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
      if (e.status === 401 && e.code === 'bad_token') { sessionEnded(); return; }
      if (e.status && e.status < 500 && e.status !== 408 && e.status !== 429) {   // rejected for good (or already deleted): drop it
        if (e.code === 'plan_limit' || e.code === 'premium_required') { toast(e.message); lists.published = lists.published.filter(r => r !== op.body); }   // the plan changed, or was used up in another tab, since the creator checked
        if (e.status !== 404) console.warn('Save rejected by server', e.message);
        queue.shift(); continue;
      }
      if (!warned) { warned = true; toast('Can\u2019t reach the server \u2014 will keep trying'); }
      await new Promise(r => setTimeout(r, 4000));
    }
  }
  pumping = false;
}
const settle = async (ms = 4000) => { const end = Date.now() + ms; while (queue.length && Date.now() < end) await new Promise(r => setTimeout(r, 100)); };
addEventListener('beforeunload', e => { if (queue.length) { e.preventDefault(); e.returnValue = ''; } });   // unsaved changes

/* ---- startup */
function localSnapshot() {                    // what the pre-server builds kept in localStorage
  const out = { kv: {}, drafts: [], published: [] };
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k.startsWith(LS) || k === PLAYER_KEY || k === TOKEN_KEY) continue;
      const key = k.slice(LS.length), v = ls.get(key);
      if (key in lists) { if (Array.isArray(v)) out[key] = v; } else if (v !== null) out.kv[key] = v;
    }
  } catch (e) {}
  return out;
}

async function loadMe() {
  try { return await req('GET', '/me'); }
  catch (e) {
    if (e.status === 401 && e.code === 'bad_token') { TOKEN = null; raw.set(TOKEN_KEY, null); toast('Your session ended \u2014 please log in again'); return req('GET', '/me'); }
    if (e.status === 401 && e.code === 'not_guest') { PID = newGuestId(); return req('GET', '/me'); }   // that id became an account
    throw e;
  }
}

export async function initStore() {
  try {
    await req('GET', '/health', undefined, 1500);
    let me = await loadMe();
    if (me.empty && !me.account) {            // first visit with a server: bring this browser's old data along
      const old = localSnapshot();
      if (Object.keys(old.kv).length || old.drafts.length || old.published.length) {
        await req('POST', '/import', old);
        me = await req('GET', '/me');
        toast('Moved your saved games to the server');
      }
    }
    kv = me.kv || {}; lists.drafts = me.drafts || []; lists.published = me.published || [];
    account = me.account || null; limits = me.limits || NO_LIMITS;
    online = true;
  } catch (e) {
    online = false; account = null; limits = NO_LIMITS; kv = {};
    lists.drafts = Array.isArray(ls.get('drafts')) ? ls.get('drafts') : [];
    lists.published = Array.isArray(ls.get('published')) ? ls.get('published') : [];
    if (CONFIGURED || FROM_FILE) toast('Server not reachable \u2014 saving on this device only');
  }
}

export const storeMode = () => (online ? 'server' : 'local');
export const getAccount = () => account;
export const getLimits = () => limits;
export async function refreshAccount() {       // after buying or changing a plan
  const me = await req('GET', '/me');
  account = me.account || null; limits = me.limits || NO_LIMITS;
}

/* ---- account. Each of these reloads the page so everything starts again as the new player. */
function sessionEnded() { TOKEN = null; raw.set(TOKEN_KEY, null); queue.length = 0; location.reload(); }
export async function signUp(fields) {        // the current guest becomes this account, keeping its data
  await settle();
  const r = await req('POST', '/auth/register', fields);
  TOKEN = r.token; raw.set(TOKEN_KEY, r.token);
  newGuestId();                                // the old guest id is the account now; logging out starts a fresh guest
  location.reload();
}
export async function logIn(fields) {         // switch to an account; this browser's guest is kept for after logging out
  await settle();
  const r = await req('POST', '/auth/login', fields);
  TOKEN = r.token; raw.set(TOKEN_KEY, r.token);
  location.reload();
}
export async function logOut() {
  await settle();
  try { await req('POST', '/auth/logout'); } catch (e) {}
  TOKEN = null; raw.set(TOKEN_KEY, null);
  location.reload();
}

/* ---- for the social features (leaderboards, players, friends): returns the parsed reply, throws on errors */
export const api = (method, path, body) => req(method, path, body);
export const apiSlow = (method, path, body, timeout) => req(method, path, body, timeout);   // for slow calls (the picture search)
export const apiUrl = path => API + path;                                       // for <img> sources (public routes)
// a better score for a leaderboard; queued like other writes (one pending update per board)
export function submitScore(board, value, lower) {
  if (online) send('POST', '/scores', { scores: [{ board, value, lower: !!lower }] }, 'score:' + board);
}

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
