// Passwords: scrypt (built into Node) with a random salt per password.
// Stored as "scrypt$<salt hex>$<hash hex>".
const crypto = require('crypto');
const { promisify } = require('util');
const scrypt = promisify(crypto.scrypt);

const KEYLEN = 64;

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, KEYLEN);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [alg, saltHex, hashHex] = String(stored || '').split('$');
  if (alg !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

// a fixed hash to check against when the email is unknown, so both cases take the same time
let dummy = null;
async function dummyVerify(password) {
  if (!dummy) dummy = await hashPassword('not-a-real-password');
  await verifyPassword(password, dummy);
  return false;
}

// small in-memory limiter for login / sign-up attempts (per key, e.g. IP address)
function createLimiter({ max, windowMs }) {
  const hits = new Map();
  return (key) => {
    const now = Date.now(), h = hits.get(key);
    if (!h || h.reset <= now) { hits.set(key, { n: 1, reset: now + windowMs }); return true; }
    h.n++;
    if (hits.size > 10000) for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
    return h.n <= max;
  };
}

module.exports = { hashPassword, verifyPassword, dummyVerify, createLimiter };
