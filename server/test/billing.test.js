// Paid plans: limits per plan, buying, changing, cancelling and refunds, with a stand-in payment provider;
// and stripe.js on its own against a stand-in Stripe client (its signature check is the real one).
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Stripe = require('stripe');
const { createDb } = require('../src/db');
const { createApp } = require('../src/app');
const { createBilling } = require('../src/billing');
const { createStripe } = require('../src/stripe');
const { createQueue } = require('../src/moderation');
const { PLANS, OFFERS } = require('../src/plans');

let server, base, dataDir, db, n = 0;
const held = new Map(), log = [];                          // what the stand-in provider says each customer holds
let down = false;
const provider = {
  createCustomer: async ({ playerId }) => { const id = 'cus_' + playerId; held.set(id, []); return id; },
  state: async (id) => { if (down) throw new Error('no answer'); return held.has(id) ? held.get(id).map((h) => ({ ...h })) : null; },
  checkoutUrl: async ({ offer, successUrl }) => { log.push('checkout ' + offer.id); return 'https://pay.test/' + offer.id + '?' + successUrl; },
  changeUrl: async ({ offer, subscriptionId }) => { log.push('change ' + subscriptionId + ' ' + offer.id); return 'https://pay.test/change'; },
  portalUrl: async () => 'https://pay.test/portal',
  cancelNow: async (id) => { log.push('cancel ' + id); for (const l of held.values()) for (const h of l) if (h.id === id) { h.granted = false; h.status = 'canceled'; } },
  customerOfEvent: async (raw, sig) => { if (sig !== 'good') throw Object.assign(new Error('bad'), { badSignature: true }); return JSON.parse(raw).customer; },
};
const call = async (method, url, { token, id = 'guest_bill_anon', body } = {}) => {
  const r = await fetch(base + url, { method, headers: { ...(token ? { Authorization: 'Bearer ' + token } : { 'X-Player-Id': id }), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); return { status: r.status, body: t && t[0] === '{' ? JSON.parse(t) : t };
};
const event = (customer, sig = 'good') => fetch(base + '/api/billing/webhook', { method: 'POST', headers: { 'Stripe-Signature': sig, 'Content-Type': 'application/json' }, body: JSON.stringify({ customer }) }).then((r) => r.status);
const signUp = async (username) => (await call('POST', '/api/auth/register', { id: 'guest_bill_' + String(++n).padStart(4, '0'), body: { email: username + '@example.com', username, password: 'password123' } })).body.token;
const cus = (username) => 'cus_' + db.userByUsername(username).id;
const sub = (id, plan, more = {}) => ({ id, kind: 'subscription', plan, status: 'active', granted: true, ends: 2e12, cancelAtEnd: false, ...more });
const publish = (token, id) => call('PUT', '/api/published/' + id, { token, body: { id, name: 'Bill ' + id, level: [], player: {} } });
const record = async (token, duration, bytes = 60) => (await fetch(base + `/api/recordings?game=Stack&score=1&duration=${duration}`, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'video/webm' }, body: Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(bytes, 1)]) })).status;

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-bill-'));
  db = createDb(dataDir);
  const app = createApp({ db, billing: createBilling({ db, provider, publicUrl: 'https://mgs.test/' }), authLimit: { max: 1000, windowMs: 60e3 }, billingLimit: { max: 1000, windowMs: 60e3 } });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); db.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });

test('the plans: free is 1 run, 30 s, 1 game; every tier gives more; life is the top tier', async () => {
  const r = (await call('GET', '/api/plans')).body;
  assert.deepStrictEqual([r.open, r.plans[0]], [true, { id: 'free', name: 'Free', recordings: 1, seconds: 30, games: 1 }]);
  for (let i = 1; i < PLANS.length; i++) for (const k of ['recordings', 'seconds', 'games']) assert.ok(PLANS[i][k] > PLANS[i - 1][k], PLANS[i].id + ' ' + k);
  assert.deepStrictEqual(OFFERS.map((o) => [o.cents, o.interval]), [[599, 'month'], [799, 'month'], [999, 'month'], [10000, null]]);
  assert.strictEqual(OFFERS[3].plan, PLANS[PLANS.length - 1].id);
});

test('free: a second game is refused, guests too; the first can be published again', async () => {
  const a = await signUp('BillAnn');
  assert.strictEqual((await publish(a, 'a1')).status, 204);
  const no = await publish(a, 'a2');
  assert.deepStrictEqual([no.status, no.body.code, no.body.limit], [403, 'plan_limit', 1]);
  assert.strictEqual((await publish(a, 'a1')).status, 204);
  await call('PUT', '/api/published/g1', { body: { id: 'g1', name: 'Bill g1', level: [] } });
  assert.strictEqual((await call('PUT', '/api/published/g2', { body: { id: 'g2', name: 'Bill g2', level: [] } })).status, 403);
  assert.strictEqual(await record(a, 45), 400);
  // a browser's old games over the limit are imported as drafts
  await call('POST', '/api/import', { id: 'guest_bill_import', body: { kv: {}, drafts: [{ id: 'i2', level: [] }], published: [1, 2, 3].map((k) => ({ id: 'i' + k, name: 'Imp ' + k, level: [] })) } });
  const me = (await call('GET', '/api/me', { id: 'guest_bill_import' })).body;
  assert.deepStrictEqual([me.published.map((r) => r.id), me.drafts.map((r) => r.id).sort()], [['i1'], ['i2', 'i3']]);
});

test('premium things in a level need a paid plan to publish', async () => {
  const t = await signUp('BillPrem'), uid = db.userByUsername('BillPrem').id;
  const put = (id, level, list = 'published') => call('PUT', `/api/${list}/${id}`, { token: t, body: { id, name: 'Prem ' + id, level, player: {} } });
  const all = [{ kind: 'wall', tex: 'neon' }, { kind: 'floor', tex: 'gold' }, { kind: 'triangle', tex: 'marble' }, { kind: 'liquid', tex: 'oil' }, { kind: 'collectable', ctype: 'ruby' }, { kind: 'ball', btype: 'tennis' },
    { kind: 'enemy', skin: 4 }, { kind: 'enemy', type: 'static', skin: '3' }];
  for (const o of all) { const r = await put('p1', [o]); assert.deepStrictEqual([r.status, r.body.code, (r.body.items || []).length], [403, 'premium_required', 1], JSON.stringify(o)); }
  assert.strictEqual((await put('p1', all, 'drafts')).status, 204, 'drafts are never refused');
  const free = [null, { kind: 'wall', tex: 'stone' }, { kind: 'liquid', tex: 'slime' }, { kind: 'collectable', ctype: 'gem' }, { kind: 'enemy', type: 'jump', skin: 2 }, { kind: 'block', c: 1, r: 1, m: 'ice' }, { kind: 'wall', tex: 'constructor' }];
  assert.strictEqual((await put('p1', free)).status, 204);
  db.setPremium(uid, true);
  assert.strictEqual((await put('p1', all)).status, 204);
  db.setPremium(uid, false);                                 // the plan ended: the game keeps what it has, but gets nothing new
  assert.strictEqual((await put('p1', all.slice(0, 3))).status, 204);
  assert.deepStrictEqual((await put('p1', [all[0], { kind: 'ball', btype: 'bowling' }])).body.items, ['Bowling ball']);
  await call('POST', '/api/import', { id: 'guest_bill_premium', body: { kv: {}, drafts: [], published: [{ id: 'x1', name: 'Imp prem', level: [all[0]] }, { id: 'x2', name: 'Imp free', level: [] }] } });
  const me = (await call('GET', '/api/me', { id: 'guest_bill_premium' })).body;
  assert.deepStrictEqual([me.published.map((r) => r.id), me.drafts.map((r) => r.id)], [['x2'], ['x1']]);
});

test('premium pictures need a paid plan to publish', async () => {
  const t = await signUp('BillPics'), uid = db.userByUsername('BillPics').id, web = 'w0123456789abcdef', web2 = 'wfedcba9876543210';
  const put = async (rec, list = 'published') => { const r = await call('PUT', `/api/${list}/q1`, { token: t, body: { id: 'q1', name: 'Pics q1', level: [], player: {}, ...rec } }); return [r.status, r.body.items]; };
  const pic = (id) => ({ mode: 'pictured', pic: id }), imgs = { mode: 'stack', useImgs: true, img3: 'farm' };
  for (const [rec, label] of [[pic('volcano'), 'Volcano Island picture'], [pic(web), 'Web picture'], [imgs, 'Use Images'], [{ mode: 'copycat', useImgs: true, img7: web }, 'Use Images'], [{ mode: 'pairs', useImgs: true, img23: 'farm' }, 'Use Images'], [{ mode: 'pairs', back: 'koi' }, 'Koi Pond card back'], [{ mode: 'stickers', pic: 'deepsea' }, 'Deep Sea picture'], [{ mode: 'stack', music: 'stick_arr' }, 'I Got a Stick music'], [{ mode: 'maze', music: 'mesmerizing_galaxy' }, 'Mesmerizing Galaxy music'], [{ mode: 'stack', music: 'metalmania' }, 'Metalmania music'], [{ mode: 'stickers', pic: 'beach', useImgs: true, img11: 'farm' }, 'Use Images']]) {
    assert.deepStrictEqual(await put(rec), [403, [label]]); assert.strictEqual((await put(rec, 'drafts'))[0], 204);
  }
  for (const rec of [pic('farm'), { mode: 'stickers', pic: 'beach' }, { mode: 'pairs', back: 'waves' }, { mode: 'stack', music: 'neon_rush' }, { mode: 'match', back: 'koi' }, { mode: 'match', useImgs: true }, { mode: 'match', useImgs: false, img0: 'farm' }]) assert.strictEqual((await put(rec))[0], 204);
  db.setPremium(uid, true); assert.strictEqual((await put(imgs))[0], 204);
  db.setPremium(uid, false);                                 // the plan ended: this game keeps its images, and may swap them
  assert.strictEqual((await put({ ...imgs, img0: 'castle' }))[0], 204);
  db.setPremium(uid, true); assert.strictEqual((await put(pic(web)))[0], 204); db.setPremium(uid, false);
  assert.strictEqual((await put(pic(web)))[0], 204);
  assert.deepStrictEqual(await put(pic(web2)), [403, ['Web picture']], 'another web picture is a new one');
});

test('the server\u2019s premium list is the creator\u2019s', () => {
  const P = require('../src/premium'), src = fs.readFileSync(path.join(__dirname, '../../src/js/games/data.js'), 'utf8').split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n');
  const part = (from) => { const i = src.indexOf(from); assert.ok(i >= 0, from); return src.slice(i, src.indexOf('\n]', i) < 0 ? undefined : src.indexOf('\n]', i)); };
  const pairs = (s, key) => Object.fromEntries([...s.matchAll(new RegExp(`label: '([^']+)', ${key}: '(\\w+)'[^{}]*premium: true`, 'g'))].map((m) => [m[2], m[1]]));
  const keyed = (s) => Object.fromEntries([...s.matchAll(/key: '(\w+)', label: '([^']+)'(?:(?!layers).)*premium: true/g)].map((m) => [m[1], m[2]]));
  const line = (from) => part(from).split(';')[0];
  assert.deepStrictEqual(pairs(line('export const LIQUIDS'), 'tex'), P.LIQUID);
  assert.deepStrictEqual(pairs(src.slice(src.indexOf('export const MATS'), src.indexOf('export const SPRING_DIRS')), 'tex'), P.TEX);
  assert.deepStrictEqual(keyed(line('export const COLLECTS')), P.COLLECT);
  assert.deepStrictEqual(keyed(line('export const BALLS')), P.BALL);
  const pics = fs.readFileSync(path.join(__dirname, '../../src/js/games/pictured/pictures-data.js'), 'utf8');
  assert.deepStrictEqual(Object.fromEntries([...pics.matchAll(/"id": "(\w+)",\s+"name": "([^"]+)",\s+"premium": true/g)].map((m) => [m[1], m[2]])), P.PICTURE);
  const backs = fs.readFileSync(path.join(__dirname, '../../src/js/games/pairs/logic.js'), 'utf8');
  assert.deepStrictEqual(Object.fromEntries([...backs.matchAll(/id: '(\w+)', name: '([^']+)', premium: true/g)].map((m) => [m[1], m[2]])), P.CARD_BACK);
  const music = fs.readFileSync(path.join(__dirname, '../../src/js/games/sfx.js'), 'utf8');
  assert.deepStrictEqual(Object.fromEntries([...music.matchAll(/id: '(\w+)', label: '([^']+)'.*premium: true/g)].map((m) => [m[1], m[2]])), P.MUSIC);
  const sk = src.slice(src.indexOf('export const ENEMY_SKINS'), src.indexOf('export const enemySkin'));
  for (const type of ['jump', 'walk', 'static']) {
    const l = [...sk.slice(sk.indexOf(type + ': [')).split(']')[0].matchAll(/label: '([^']+)'[^}]*/g)];
    assert.deepStrictEqual(Object.fromEntries(l.map((m, i) => [i, m]).filter(([, m]) => m[0].includes('premium: true')).map(([i, m]) => [i, m[1]])), P.ENEMY[type], type);
  }
});

test('subscribe, change tier, cancel: only the provider decides the plan', async () => {
  const b = await signUp('BillBen');
  assert.strictEqual((await call('POST', '/api/billing/checkout', { body: { offer: 'pro' } })).status, 403, 'guests need an account');
  assert.strictEqual((await call('POST', '/api/billing/checkout', { token: b, body: { offer: 'free' } })).status, 400);
  assert.strictEqual((await call('POST', '/api/billing/portal', { token: b })).status, 404);
  const co = await call('POST', '/api/billing/checkout', { token: b, body: { offer: 'pro' } });
  assert.strictEqual(co.body.url, 'https://pay.test/pro?https://mgs.test/#plans-thanks');
  assert.strictEqual((await call('GET', '/api/billing?refresh=1', { token: b })).body.plan.id, 'free', 'opening a checkout gives nothing');

  held.set(cus('BillBen'), [sub('s1', 'pro')]);
  assert.strictEqual(await event(cus('BillBen'), 'forged'), 400);
  assert.strictEqual((await call('GET', '/api/me', { token: b })).body.limits.id, 'free', 'a forged event does nothing');
  assert.strictEqual(await event(cus('BillBen')), 200);
  const me = (await call('GET', '/api/me', { token: b })).body;
  assert.deepStrictEqual([me.account.plan, me.account.premium, me.limits.games], ['pro', true, 15]);
  assert.strictEqual(await record(b, 118, 25e6), 201, 'longer and larger than free allows');
  assert.strictEqual(await record(b, 125), 400);
  assert.strictEqual((await publish(b, 'b1')).status, 204);
  assert.strictEqual((await publish(b, 'b2')).status, 204);

  assert.strictEqual((await call('POST', '/api/billing/checkout', { token: b, body: { offer: 'pro' } })).status, 409);
  await call('POST', '/api/billing/checkout', { token: b, body: { offer: 'max' } });
  assert.strictEqual(log.at(-1), 'change s1 max', 'a subscriber changes tier instead of paying for a second subscription');

  held.set(cus('BillBen'), [sub('s1', 'pro', { cancelAtEnd: true })]); await event(cus('BillBen'));
  let bill = (await call('GET', '/api/billing', { token: b })).body;
  assert.deepStrictEqual([bill.plan.id, bill.subscription.cancelAtEnd], ['pro', true], 'kept until the paid month ends');
  held.set(cus('BillBen'), [sub('s1', 'pro', { granted: false, status: 'canceled' })]); await event(cus('BillBen'));
  bill = (await call('GET', '/api/billing', { token: b })).body;
  assert.deepStrictEqual([bill.plan.id, bill.subscription], ['free', null]);
  assert.strictEqual((await call('GET', '/api/me', { token: b })).body.published.length, 2, 'nothing is deleted');
  assert.deepStrictEqual([(await publish(b, 'b2')).status, (await publish(b, 'b3')).status], [204, 403]);
});

test('bought for life: the top plan, the monthly payments stop, a refund takes it back', async () => {
  const c = await signUp('BillCat');
  await call('POST', '/api/billing/checkout', { token: c, body: { offer: 'plus' } });
  const life = { id: 'p1', kind: 'purchase', plan: 'max', status: 'paid', granted: true, ends: null, cancelAtEnd: false };
  held.set(cus('BillCat'), [sub('s2', 'plus'), life]); await event(cus('BillCat'));
  assert.strictEqual(log.at(-1), 'cancel s2');
  const bill = (await call('GET', '/api/billing', { token: c })).body;
  assert.deepStrictEqual([bill.plan.id, bill.lifetime, bill.subscription], ['max', true, null]);
  assert.strictEqual((await call('POST', '/api/billing/checkout', { token: c, body: { offer: 'plus' } })).status, 409);
  held.set(cus('BillCat'), [{ ...life, granted: false, status: 'refunded' }]); await event(cus('BillCat'));
  assert.strictEqual((await call('GET', '/api/billing', { token: c })).body.plan.id, 'free');
});

test('the provider not answering: 502 and a retry, and nobody loses their plan', async () => {
  const d = await signUp('BillDan');
  await call('POST', '/api/billing/checkout', { token: d, body: { offer: 'max' } });
  held.set(cus('BillDan'), [sub('s3', 'max')]); await event(cus('BillDan'));
  down = true;
  assert.strictEqual(await event(cus('BillDan')), 500);
  assert.strictEqual((await call('GET', '/api/billing?refresh=1', { token: d })).status, 502);
  down = false;
  assert.strictEqual((await call('GET', '/api/billing', { token: d })).body.plan.id, 'max');
  assert.strictEqual(await event('cus_someone_else'), 200);
});

test('a given plan stays; Premium from before plans becomes Plus; without billing nothing is sold', async () => {
  const e = await signUp('BillEve'); db.setPremium(db.userByUsername('BillEve').id, true);
  await call('GET', '/api/billing?refresh=1', { token: e });
  assert.strictEqual((await call('GET', '/api/me', { token: e })).body.account.plan, 'plus');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mgs-old-'));
  let old = createDb(dir); old.ensureGuest('old_premium_1'); old.close();
  const { DatabaseSync } = require('node:sqlite'); const raw = new DatabaseSync(path.join(dir, 'mgs.db'));
  raw.exec('ALTER TABLE players DROP COLUMN plan; UPDATE players SET premium = 1'); raw.close();
  old = createDb(dir);
  assert.strictEqual(old.player('old_premium_1').plan, 'plus');
  const app = createApp({ db: old }), s = await new Promise((r) => { const x = app.listen(0, '127.0.0.1', () => r(x)); });
  const r = await fetch(`http://127.0.0.1:${s.address().port}/api/plans`, { headers: { 'X-Player-Id': 'old_premium_1' } });
  assert.strictEqual((await r.json()).open, false);
  s.close(); old.close(); fs.rmSync(dir, { recursive: true, force: true });
});

test('pretend payments: buy, switch, for life, end it, and taken back without BILLING_FAKE', async () => {
  const { createFakePay } = require('../src/fakepay'), f = await signUp('BillFay'), p = db.userByUsername('BillFay');
  const b = createBilling({ db, provider: createFakePay({ db }), publicUrl: '', test: true }), now = () => { const x = b.summary(p.id); return [x.plan.id, x.subscription && x.subscription.plan, x.lifetime]; };
  assert.strictEqual(await b.checkout(p, 'plus'), '/#plans-thanks'); assert.deepStrictEqual(now(), ['plus', 'plus', false]);
  await b.sync(p.id); assert.deepStrictEqual(now(), ['plus', 'plus', false], 'checking again changes nothing');
  await b.checkout(p, 'pro'); assert.deepStrictEqual(now(), ['pro', 'pro', false]);
  await assert.rejects(b.checkout(p, 'pro'), (e) => e.code === 'already');
  await b.checkout(p, 'lifetime'); await b.sync(p.id); assert.deepStrictEqual(now(), ['max', null, true]);
  await b.portal(p); assert.deepStrictEqual(now(), ['free', null, false]);
  await assert.rejects(b.event('{}', ''), (e) => e.badSignature === true);
  await b.checkout(p, 'max'); const ben = db.player(db.userByUsername('BillDan').id).plan;
  assert.strictEqual(db.clearTestPlans(), 1);
  assert.deepStrictEqual([now(), b.summary(p.id).hasCustomer, db.player(db.userByUsername('BillDan').id).plan], [['free', null, false], false, ben]);
  assert.strictEqual((await call('GET', '/api/me', { token: f })).body.account.premium, false);
  assert.strictEqual((await call('GET', '/api/plans')).body.test, false);
});

test('a video longer than it claims is refused after the check', async () => {
  const rows = { x: { id: 'x', status: 'pending', duration: 10 } }, got = [];
  const q = createQueue({ db: { recording: (id) => rows[id], videoPath: () => '', moderate: (id, v) => { got.push(v); return {}; } }, moderator: { check: async () => ({ status: 'approved', score: 0, frames: 60 }) }, log: { warn() {}, error() {} } });
  q.add('x'); await q.idle();
  assert.deepStrictEqual([got[0].status, got[0].reason, got[0].strike], ['rejected', 'too_long', false]);
});

test('stripe.js: signatures, and reading a customer\'s subscriptions and purchases', async () => {
  const real = new Stripe('sk_test_x'), secret = 'whsec_test';
  const list = (data) => ({ data, async *[Symbol.asyncIterator]() { yield* data; } });
  const price = { metadata: { mgs_plan: 'pro' } }, pay = (id, charge, more = {}) => ({ id, mode: 'payment', payment_status: 'paid', metadata: { mgs_plan: 'max' }, payment_intent: { latest_charge: charge }, ...more });
  const client = {
    webhooks: real.webhooks,
    subscriptions: { list: () => list([{ id: 's', status: 'past_due', items: { data: [{ price, current_period_end: 100 }] } }, { id: 'old', status: 'canceled', items: { data: [{ price }] } }]) },
    checkout: { sessions: { list: () => list([pay('ok', { refunded: false, disputed: false }), pay('back', { refunded: true }), pay('wait', null, { payment_status: 'unpaid' }), { id: 'x', mode: 'subscription', metadata: { mgs_plan: 'pro' } }]) } },
    charges: { retrieve: async () => ({ customer: 'cus_d' }) },
    prices: { list: async () => ({ data: [{ id: 'pr', unit_amount: 100, currency: 'usd', recurring: { interval: 'month' } }] }) },
  };
  const s = createStripe({ client, webhookSecret: secret });
  assert.deepStrictEqual((await s.state('c')).map((h) => [h.id, h.granted, h.ends]), [['s', true, 100000], ['old', false, null], ['ok', true, null], ['back', false, null], ['wait', false, null]]);
  const send = (object, sec = secret) => { const payload = JSON.stringify({ id: 'evt', object: 'event', type: 't', data: { object } }); return s.customerOfEvent(Buffer.from(payload), real.webhooks.generateTestHeaderString({ payload, secret: sec })); };
  assert.strictEqual(await send({ object: 'subscription', customer: 'cus_s' }), 'cus_s');
  assert.strictEqual(await send({ object: 'dispute', charge: 'ch_1' }), 'cus_d');
  await assert.rejects(send({ object: 'subscription', customer: 'cus_s' }, 'whsec_wrong'), (e) => e.badSignature === true);
  await assert.rejects(s.checkoutUrl({ customerId: 'c', offer: OFFERS[0] }), /differs from plans\.js/);
});
