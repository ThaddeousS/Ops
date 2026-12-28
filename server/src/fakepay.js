// A pretend payment company for billing.js, for trying the plans out before Stripe is set up (BILLING_FAKE=on, index.js).
// "Paying" works at once, with no payment page and no money. What was "bought" lives only in this database, with ids
// starting with test_, and is taken back when the server starts without BILLING_FAKE (db.clearTestPlans).
const crypto = require('crypto');

const MONTH = 30 * 864e5;

function createFakePay({ db }) {
  const newId = () => 'test_' + crypto.randomUUID();
  const holder = (customerId) => db.playerOfCustomer(customerId);
  const held = (customerId) => db.entitlements(holder(customerId));
  return {
    createCustomer: async ({ playerId }) => 'test_' + playerId,
    state: async (customerId) => (holder(customerId) ? held(customerId) : null),
    async checkoutUrl({ customerId, offer, successUrl }) {
      const paid = { id: newId(), kind: offer.interval ? 'subscription' : 'purchase', plan: offer.plan, status: offer.interval ? 'active' : 'paid', granted: true, ends: offer.interval ? Date.now() + MONTH : null, cancelAtEnd: false };
      db.setEntitlements(holder(customerId), [...held(customerId), paid]);
      return successUrl;
    },
    async changeUrl({ customerId, subscriptionId, offer, returnUrl }) {
      db.setEntitlements(holder(customerId), held(customerId).map((h) => (h.id === subscriptionId ? { ...h, plan: offer.plan } : h)));
      return returnUrl;
    },
    // instead of a page to manage the plan: ends it, so buying can be tried again
    async portalUrl({ customerId, returnUrl }) { db.setEntitlements(holder(customerId), []); return returnUrl; },
    cancelNow: async () => {},                               // billing.js marks it cancelled itself
    customerOfEvent: async () => { throw Object.assign(new Error('no events in test mode'), { badSignature: true }); },
  };
}

module.exports = { createFakePay };
