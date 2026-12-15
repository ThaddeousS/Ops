// Leaderboards, player search and friends, from the server. Only used in server mode
// (storeMode() === 'server'); without a server the app keeps its sample leaderboards and friends.
import { api, storeMode, store } from '../store/store.js';

/* ---- leaderboards: cached per board key, fetched again after STALE ms */
const STALE = 30000;
const boards = new Map();                      // key -> { data, at, p }

export const cachedBoard = (key) => (boards.get(key) || {}).data || null;

export function fetchBoard(key, force = false) {
  if (storeMode() !== 'server') return Promise.resolve(null);
  const b = boards.get(key) || {};
  if (b.p) return b.p;
  if (!force && b.data && Date.now() - b.at < STALE) return Promise.resolve(b.data);
  b.p = api('GET', '/leaderboard/' + encodeURIComponent(key) + '?limit=5')
    .then(data => { b.data = data; b.at = Date.now(); return data; })
    .catch(() => b.data || null)
    .finally(() => { b.p = null; });
  boards.set(key, b);
  return b.p;
}

// fetch every stale board in the list; resolves true if anything was fetched
export async function fetchBoards(keys) {
  if (storeMode() !== 'server') return false;
  const stale = keys.filter(k => { const b = boards.get(k); return !b || !b.data || Date.now() - b.at >= STALE; });
  if (!stale.length) return false;
  await Promise.all(stale.map(k => fetchBoard(k)));
  return true;
}

// once per page load: send the best scores this player already has, so they are on the boards
let backfilled = false;
export function backfillScores(games) {
  if (backfilled || storeMode() !== 'server') return;
  backfilled = true;
  const scores = [];
  games.forEach(def => (def.metrics || [{ lower: def.lower, key: def.key }]).forEach(m => {
    const board = m.key || def.name, v = store.get(board);
    if (typeof v === 'number' && Number.isFinite(v)) scores.push({ board, value: v, lower: !!m.lower });
  }));
  if (scores.length) api('POST', '/scores', { scores: scores.slice(0, 100) }).catch(() => {});
}

/* ---- players and friends (need an account) */
export const searchPlayers = (text) => api('GET', '/players?q=' + encodeURIComponent(text));
export const getFriends = () => api('GET', '/friends');
export const getProfile = (username) => api('GET', '/players/' + encodeURIComponent(username));   // friends (and yourself) only
export const addFriend = (username) => api('POST', '/friends/' + encodeURIComponent(username));
export const acceptFriend = (username) => api('POST', '/friends/' + encodeURIComponent(username) + '/accept');
export const removeFriend = (username) => api('DELETE', '/friends/' + encodeURIComponent(username));
export const isOnlineNow = (lastSeen) => Date.now() - lastSeen < 3 * 60e3;

/* ---- challenges (accounts only): beat a friend's score on one game */
export const getChallenges = () => api('GET', '/challenges');
export const sendChallenge = (to, c) => api('POST', '/challenges', { to, game: c.game, board: c.board, lower: !!c.lower, score: c.score, ...(c.reply ? { reply: c.reply } : {}) });
export const challengeTry = (id, score) => api('POST', '/challenges/' + encodeURIComponent(id) + '/try', { score });
export const dropChallenge = (id) => api('DELETE', '/challenges/' + encodeURIComponent(id));
// a board with only friends' scores (and yours), fetched fresh each time
export const fetchFriendsBoard = (key) => api('GET', '/leaderboard/' + encodeURIComponent(key) + '?scope=friends&limit=10');
