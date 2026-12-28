// Creates (or updates) the products, prices and customer portal in Stripe to match src/plans.js. Safe to run again.
//   npm run billing:setup            sandbox keys only
//   npm run billing:setup -- --live  needed when STRIPE_SECRET_KEY is a live key
const Stripe = require('stripe');
const { OFFERS, CURRENCY, planOf } = require('../src/plans');
const { priceKey } = require('../src/stripe');

const key = process.env.STRIPE_SECRET_KEY || '';
if (!key) { console.error('Set STRIPE_SECRET_KEY in server/.env first (see server/.env.example).'); process.exit(1); }
if (/_live_/.test(key) && !process.argv.includes('--live')) { console.error('That is a LIVE Stripe key. Use a sandbox key, or add --live if you mean it.'); process.exit(1); }

(async () => {
  const stripe = new Stripe(key), monthly = [];
  for (const o of OFFERS) {
    const id = priceKey(o), p = planOf(o.plan), about = { name: 'Minigame Shorts ' + o.name, description: `${p.recordings} recorded runs of up to ${p.seconds} seconds, ${p.games} published games` };
    try { await stripe.products.update(id, about); } catch (e) { if (e.code !== 'resource_missing') throw e; await stripe.products.create({ id, ...about }); }
    let price = (await stripe.prices.list({ lookup_keys: [id], active: true, limit: 1 })).data[0];
    if (!price || price.unit_amount !== o.cents || price.currency !== CURRENCY || (price.recurring ? price.recurring.interval : null) !== o.interval) {
      price = await stripe.prices.create({ product: id, currency: CURRENCY, unit_amount: o.cents, ...(o.interval ? { recurring: { interval: o.interval } } : {}), lookup_key: id, transfer_lookup_key: true, metadata: { mgs_plan: o.plan } });
    }
    if (o.interval) monthly.push({ product: id, prices: [price.id] });
    console.log(`  ${id}: $${(o.cents / 100).toFixed(2)}${o.interval ? ' a ' + o.interval : ' once'}`);
  }
  const features = {
    customer_update: { enabled: true, allowed_updates: ['email'] }, invoice_history: { enabled: true }, payment_method_update: { enabled: true },
    subscription_cancel: { enabled: true, mode: 'at_period_end' },
    subscription_update: { enabled: true, default_allowed_updates: ['price'], proration_behavior: 'always_invoice', products: monthly },
  };
  const old = (await stripe.billingPortal.configurations.list({ active: true, limit: 100 })).data.find((c) => (c.metadata || {}).mgs === '1');
  if (old) await stripe.billingPortal.configurations.update(old.id, { features }); else await stripe.billingPortal.configurations.create({ features, metadata: { mgs: '1' } });
  console.log('  customer portal: ready');
})().catch((e) => { console.error('Stripe setup failed:', e.message); process.exit(1); });
