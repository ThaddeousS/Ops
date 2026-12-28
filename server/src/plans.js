// The plans and what each allows: the one place to change limits and prices. The app gets all of it from
// GET /api/plans, so nothing here is repeated in the page. After changing a price, run `npm run billing:setup` again:
// the server refuses to sell an offer whose Stripe price differs from the one here.
//
// recordings: recorded runs kept at once; seconds: the longest recording; games: games published at once
// (at most LIST_CAP in db.js, 30). "Premium" anywhere in the app means any plan but free.
const PLANS = [
  { id: 'free', name: 'Free', recordings: 1, seconds: 30, games: 1 },
  { id: 'plus', name: 'Plus', recordings: 3, seconds: 60, games: 5 },
  { id: 'pro', name: 'Pro', recordings: 6, seconds: 120, games: 15 },
  { id: 'max', name: 'Max', recordings: 10, seconds: 180, games: 30 },
];
// what can be bought. interval null: one payment, kept for good
const OFFERS = [
  { id: 'plus', plan: 'plus', name: 'Plus', cents: 599, interval: 'month' },
  { id: 'pro', plan: 'pro', name: 'Pro', cents: 799, interval: 'month' },
  { id: 'max', plan: 'max', name: 'Max', cents: 999, interval: 'month' },
  { id: 'lifetime', plan: 'max', name: 'Max for life', cents: 10000, interval: null },
];
const CURRENCY = 'usd';
const planOf = (id) => PLANS.find((p) => p.id === id) || PLANS[0];
const offerOf = (id) => OFFERS.find((o) => o.id === id) || null;
const rankOf = (id) => PLANS.indexOf(planOf(id));
const MAX_SECONDS = Math.max(...PLANS.map((p) => p.seconds));

module.exports = { PLANS, OFFERS, CURRENCY, planOf, offerOf, rankOf, MAX_SECONDS };
