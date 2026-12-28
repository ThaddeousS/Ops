// Paid plans, independent of the payment company: `provider` (stripe.js, or a stand-in in tests) talks to it.
// No card details ever reach this server. It stores the provider's customer id and what the customer holds.
//
// What a player holds is never worked out from an event's contents. sync() asks the provider for the customer's
// current subscriptions and purchases and stores that, so events that arrive twice, late or in the wrong order do no harm.
//
// provider: createCustomer({playerId, email}) -> id
//   state(customerId) -> [{id, kind: 'subscription'|'purchase', plan, status, granted, ends, cancelAtEnd}], or null when it doesn't know the customer
//   checkoutUrl({customerId, offer, successUrl, cancelUrl}), changeUrl({customerId, subscriptionId, offer, returnUrl}), portalUrl({customerId, returnUrl})
//   cancelNow(subscriptionId), customerOfEvent(rawBody, signature) -> customer id or null; throws {badSignature: true}
const { offerOf, planOf } = require('./plans');

class BillingError extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }

// test: pretend payments (fakepay.js); the Plans page says so
function createBilling({ db, provider, publicUrl, test = false }) {
  const page = (hash) => publicUrl.replace(/\/+$/, '') + '/' + hash;
  // one thing at a time per player, so an older answer can't overwrite a newer one
  const chains = new Map();
  const locked = (id, fn) => {
    const p = (chains.get(id) || Promise.resolve()).then(fn, fn), tail = p.catch(() => {});
    chains.set(id, tail); tail.then(() => { if (chains.get(id) === tail) chains.delete(id); });
    return p;
  };

  async function pull(playerId) {
    const customerId = db.customerOf(playerId);
    if (!customerId) return db.entitlements(playerId);
    let held = await provider.state(customerId);
    if (!held) { db.setCustomer(playerId, null); held = []; }             // not in this Stripe account (sandbox and live are separate)
    // bought for life while paying monthly: stop the monthly payments
    if (held.some((h) => h.kind === 'purchase' && h.granted)) {
      for (const h of held.filter((x) => x.kind === 'subscription' && x.granted)) { await provider.cancelNow(h.id); h.granted = false; h.status = 'canceled'; }
    }
    db.setEntitlements(playerId, held);
    return held;
  }

  const summary = (playerId) => {
    const held = db.entitlements(playerId).filter((h) => h.granted), sub = held.find((h) => h.kind === 'subscription');
    return {
      plan: planOf((db.player(playerId) || {}).plan), lifetime: held.some((h) => h.kind === 'purchase'), hasCustomer: !!db.customerOf(playerId),
      subscription: sub ? { plan: sub.plan, status: sub.status, ends: sub.ends, cancelAtEnd: !!sub.cancelAtEnd } : null,
    };
  };

  return {
    test,
    summary,
    sync: (playerId) => locked(playerId, () => pull(playerId)),
    // -> the provider's page to send the player to: a checkout, or for a subscriber picking another tier, the page that confirms the change
    checkout: (player, offerId) => locked(player.id, async () => {
      const offer = offerOf(offerId);
      if (!offer) throw new BillingError(400, 'no_such_offer', 'There\'s no such plan');
      const held = (await pull(player.id)).filter((h) => h.granted), sub = held.find((h) => h.kind === 'subscription');
      if (held.some((h) => h.kind === 'purchase')) throw new BillingError(409, 'already', 'You already have Max for life');
      if (sub && offer.interval) {
        if (sub.plan === offer.plan) throw new BillingError(409, 'already', `You're already on ${planOf(offer.plan).name}`);
        return provider.changeUrl({ customerId: db.customerOf(player.id), subscriptionId: sub.id, offer, returnUrl: page('#plans-thanks') });
      }
      let customerId = db.customerOf(player.id);
      if (!customerId) { customerId = await provider.createCustomer({ playerId: player.id, email: player.email }); db.setCustomer(player.id, customerId); }
      return provider.checkoutUrl({ customerId, offer, successUrl: page('#plans-thanks'), cancelUrl: page('#plans') });
    }),
    async portal(player) {
      const customerId = db.customerOf(player.id);
      if (!customerId) throw new BillingError(404, 'no_customer', 'You haven\'t bought a plan');
      return provider.portalUrl({ customerId, returnUrl: page('#plans-thanks') });
    },
    // a webhook. Throws when it can't be handled, so the provider sends it again later
    async event(rawBody, signature) {
      const customerId = await provider.customerOfEvent(rawBody, signature), playerId = customerId && db.playerOfCustomer(customerId);
      if (playerId) await this.sync(playerId);
      return !!playerId;
    },
  };
}

module.exports = { createBilling, BillingError };
