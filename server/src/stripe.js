// The Stripe side of billing.js. Players pay and manage their plan on Stripe's own pages (Checkout, customer portal).
// Prices are found by lookup key (mgs_<offer id>) and the portal's settings by metadata, both made by
// scripts/billing-setup.js, so no Stripe ids need configuring.
const Stripe = require('stripe');
const { CURRENCY } = require('./plans');

const GRANTS = ['active', 'trialing', 'past_due'];         // past_due: a renewal failed and Stripe is still retrying the card
const priceKey = (offer) => 'mgs_' + offer.id;
const idOf = (x) => (x && typeof x === 'object' ? x.id : x || null);

function createStripe({ secretKey, webhookSecret, client = null }) {
  const stripe = client || new Stripe(secretKey, { maxNetworkRetries: 2, timeout: 15000 });

  async function priceOf(offer) {
    const p = (await stripe.prices.list({ lookup_keys: [priceKey(offer)], active: true, limit: 1 })).data[0];
    if (!p) throw new Error(`Stripe has no price "${priceKey(offer)}": run npm run billing:setup`);
    if (p.unit_amount !== offer.cents || p.currency !== CURRENCY || (p.recurring ? p.recurring.interval : null) !== offer.interval) throw new Error(`Stripe's price "${priceKey(offer)}" differs from plans.js: run npm run billing:setup`);
    return p.id;
  }
  async function portalConfig() {
    const c = (await stripe.billingPortal.configurations.list({ active: true, limit: 100 })).data.find((x) => (x.metadata || {}).mgs === '1');
    if (!c) throw new Error('The Stripe customer portal isn\'t set up: run npm run billing:setup');
    return c.id;
  }

  return {
    createCustomer: async ({ playerId, email }) => (await stripe.customers.create({ email, metadata: { player_id: playerId } })).id,

    async state(customer) {
      const out = [];
      try {
        for await (const s of stripe.subscriptions.list({ customer, status: 'all', limit: 100 })) {
          const item = s.items.data[0], plan = item && (item.price.metadata || {}).mgs_plan;
          if (!plan) continue;
          const ends = item.current_period_end || s.current_period_end;
          out.push({ id: s.id, kind: 'subscription', plan, status: s.status, granted: GRANTS.includes(s.status), ends: ends ? ends * 1000 : null, cancelAtEnd: !!(s.cancel_at_period_end || s.cancel_at) });
        }
        for await (const c of stripe.checkout.sessions.list({ customer, status: 'complete', limit: 100, expand: ['data.payment_intent.latest_charge'] })) {
          const plan = (c.metadata || {}).mgs_plan;
          if (c.mode !== 'payment' || !plan) continue;
          const ch = c.payment_intent && c.payment_intent.latest_charge, back = !!ch && (ch.refunded || ch.disputed);   // fully refunded, or the bank took it back
          out.push({ id: c.id, kind: 'purchase', plan, status: back ? 'refunded' : c.payment_status, granted: c.payment_status === 'paid' && !back, ends: null, cancelAtEnd: false });
        }
      } catch (e) {
        if (e.code === 'resource_missing') return null;
        throw e;
      }
      return out;
    },

    async checkoutUrl({ customerId, offer, successUrl, cancelUrl }) {
      const price = await priceOf(offer);
      // an older checkout left open in another tab could be paid as well: close it
      for (const s of (await stripe.checkout.sessions.list({ customer: customerId, status: 'open', limit: 100 })).data) await stripe.checkout.sessions.expire(s.id).catch(() => {});
      const s = await stripe.checkout.sessions.create({
        customer: customerId, mode: offer.interval ? 'subscription' : 'payment', line_items: [{ price, quantity: 1 }],
        metadata: { mgs_plan: offer.plan, mgs_offer: offer.id }, success_url: successUrl, cancel_url: cancelUrl,
      });
      return s.url;
    },
    async changeUrl({ customerId, subscriptionId, offer, returnUrl }) {   // Stripe shows what the change costs today and asks to confirm
      const [price, configuration, sub] = await Promise.all([priceOf(offer), portalConfig(), stripe.subscriptions.retrieve(subscriptionId)]);
      const s = await stripe.billingPortal.sessions.create({
        customer: customerId, configuration, return_url: returnUrl,
        flow_data: {
          type: 'subscription_update_confirm', after_completion: { type: 'redirect', redirect: { return_url: returnUrl } },
          subscription_update_confirm: { subscription: subscriptionId, items: [{ id: sub.items.data[0].id, price, quantity: 1 }] },
        },
      });
      return s.url;
    },
    portalUrl: async ({ customerId, returnUrl }) => (await stripe.billingPortal.sessions.create({ customer: customerId, configuration: await portalConfig(), return_url: returnUrl })).url,
    cancelNow: async (id) => { await stripe.subscriptions.cancel(id); },

    async customerOfEvent(rawBody, signature) {
      let ev;
      try { ev = stripe.webhooks.constructEvent(rawBody, signature || '', webhookSecret); }
      catch (e) { throw Object.assign(new Error('bad signature'), { badSignature: true }); }
      const o = ev.data.object;
      if (o.object === 'customer') return o.id;
      if (o.object === 'dispute') return idOf((await stripe.charges.retrieve(idOf(o.charge))).customer);
      return idOf(o.customer);
    },
  };
}

module.exports = { createStripe, priceKey };
