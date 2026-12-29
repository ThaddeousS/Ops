// The Plans page (#plans): what each plan allows, and buying one. Plans, limits and prices all come from the server
// (GET /api/plans, server/src/plans.js). Buying, changing and cancelling happen on the payment company's own pages:
// the server makes the address and this page goes there. #plans-thanks is where players come back to.
import { mk } from '../feed.js';
import { openAccount } from '../account.js';
import { api, apiSlow, getAccount, getLimits, refreshAccount, storeMode } from '../store/store.js';
import { show } from '../view.js';
import { celebrate } from '../challenge.js';
import { ask } from './editprofile.js';
import { home, toast } from './helpers.js';

const money = cents => '$' + (cents % 100 ? (cents / 100).toFixed(2) : cents / 100);
const many = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
const length = s => s < 60 || s % 60 ? s + ' seconds' : many(s / 60, 'minute');
const day = ms => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

// the creators' Publish buttons, when the plan's published games are used up (canPublish in store/storage.js)
export async function publishLimit() {
  const max = getLimits().games;
  if (await ask('You\u2019ve used your ' + many(max, 'published game'), 'Your creation is saved as a draft. To publish it, get a bigger plan, or unpublish a game on your profile.', 'See plans', 'Not now')) show('plans');
}
// a creation with premium things in it (games/premium.js), on the free plan (made while a paid plan ran): the server refuses it too
export async function publishPremium(items) {
  if (await ask('This game uses Premium items', items.join(', ') + '. To publish it, get a paid plan, or take them out. It\u2019s saved as a draft.', 'See plans', 'Not now')) show('plans');
}

// what the player went off to buy (an offer id), kept over the trip to the payment page, to congratulate them after it
const BUYING = 'mgs:buying';
const buying = v => { try { if (v === undefined) return sessionStorage.getItem(BUYING); if (v) sessionStorage.setItem(BUYING, v); else sessionStorage.removeItem(BUYING); } catch (e) {} return null; };
const gives = p => [many(p.recordings, 'recorded run'), 'Recordings up to ' + length(p.seconds), many(p.games, 'published game'),
  ...(p.id === 'free' ? [] : ['Premium materials, objects and enemies for your levels', 'Premium profile looks, profile picture and puzzle pictures', 'Premium music tracks'])];
// the same on a plan's card, short: everything from the plan before it (prev), then only what's different
const adds = (p, prev, once) => prev ? ['Everything from ' + prev.name, ...(once ? ['Pay once, no monthly payments'] : gives(p).filter(t => !gives(prev).includes(t)))] : gives(p);
const listOf = lines => { const l = mk('ul'); lines.forEach(t => l.appendChild(mk('li', null, t))); return l; };

function congrats(offer, plan, test) {
  const back = mk('div', 'lkdlg'), card = mk('div', 'cwcard pcongrats'), btns = mk('div', 'cwbtns'), ic = mk('div', 'pcic');
  back.setAttribute('role', 'dialog'); back.setAttribute('aria-modal', 'true'); back.setAttribute('aria-label', 'Congratulations');
  ic.innerHTML = '<svg viewBox="0 0 48 48"><path d="M6 36L4 14l11 8 9-14 9 14 11-8-2 22z" fill="#ffd23f" stroke="#b8860b" stroke-width="2" stroke-linejoin="round"/><circle cx="24" cy="28" r="3.4" fill="#e0457b"/><circle cx="13" cy="30" r="2.4" fill="#4cc9f0"/><circle cx="35" cy="30" r="2.4" fill="#4cc9f0"/></svg>';   // static trusted markup
  const make = mk('button', 'cwb main', 'Start creating'), done = mk('button', 'cwb', 'Done'); make.type = done.type = 'button';
  const close = () => { removeEventListener('keydown', key, true); removeEventListener('hashchange', close); back.remove(); };
  const key = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  make.addEventListener('click', () => { close(); show('create'); }); done.addEventListener('click', close);
  back.addEventListener('click', e => { if (e.target === back) close(); });
  addEventListener('keydown', key, true); addEventListener('hashchange', close);
  btns.append(make, done);
  card.append(ic, mk('h2', null, 'Congratulations!'), mk('p', null, offer.interval ? 'You\u2019re on ' + plan.name + ' now. Here\u2019s what you get:' : 'You have ' + offer.name + '. Here\u2019s what you get:'), listOf(gives(plan)));
  if (test) card.appendChild(mk('p', 'ptest', 'Test mode: no money was taken.'));
  card.appendChild(btns); back.appendChild(card); document.body.appendChild(back); make.focus(); celebrate(back);
}

let visit = 0;
export async function renderPlans(back) {                // back 'thanks': coming back from paying or changing the plan
  const my = ++visit, here = () => my === visit && document.body.contains(wrap);
  home.textContent = '';
  const bar = mk('div', 'lkbar'), exit = mk('button', 'pback'), wrap = mk('div', 'hwrap'), body = mk('div', 'plans');
  exit.type = 'button'; exit.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg><span>Profile</span>';   // static trusted markup
  exit.addEventListener('click', () => show('home')); bar.appendChild(exit);
  const sub = mk('p', 'lkp', 'Loading\u2026');
  wrap.append(mk('h1', 'lkh', 'Plans'), sub, body); home.append(bar, wrap);
  if (storeMode() !== 'server') { sub.textContent = 'Plans need a connection to the server.'; return; }
  let info, bill = null, bought = null;
  const want = back === 'thanks' ? buying() : null; buying(null);
  try {
    info = await api('GET', '/plans');
    if (getAccount() && info.open) {
      const before = getLimits().id, offer = info.offers.find(o => o.id === want);
      const got = () => !!offer && (offer.interval ? !!bill.subscription && bill.subscription.plan === offer.plan : bill.lifetime);
      if (back === 'thanks') {
        sub.textContent = 'Checking your payment\u2026'; try { history.replaceState(null, '', '#plans'); } catch (e) {}
        for (let i = 0; i < 4; i++) {                       // the payment can take a moment to show up
          if (i) await new Promise(r => setTimeout(r, 2000));
          if (!here()) return;
          bill = await apiSlow('GET', '/billing?refresh=1', undefined, 30000);
          if (offer ? got() || (before !== 'free' && i) : bill.plan.id !== before || before !== 'free') break;   // (a subscriber may have come back without changing it)
        }
        await refreshAccount();
        if (got()) bought = offer;
        else if (bill.plan.id !== before) toast(bill.plan.id === 'free' ? 'You\u2019re on the free plan now' : 'You\u2019re on ' + bill.plan.name + ' now. Enjoy!');
      } else bill = await api('GET', '/billing');
    }
  } catch (e) { if (here()) sub.textContent = e.status ? e.message : 'Can\u2019t reach the server. Try again in a moment.'; return; }
  if (!here()) return;
  draw(info, bill, sub, body);
  if (bought) congrats(bought, info.plans.find(p => p.id === bought.plan), info.test);
}

function draw({ plans, offers, open, test }, bill, sub, body) {
  const acct = getAccount(), mine = getLimits().id, s = bill && bill.subscription;
  sub.textContent = !open ? 'Plans aren\u2019t on sale yet. This is what they will offer.'
    : bill && bill.lifetime ? 'You have Max for life. Thank you!'
    : s ? (s.status === 'past_due' ? 'Your last payment didn\u2019t go through. Update your card to keep your plan.' : s.ends ? (s.cancelAtEnd ? 'Your plan ends on ' : 'Your plan renews on ') + day(s.ends) + '.' : '')
    : 'Get more recorded runs, longer recordings and more published games. Cancel a monthly plan any time.';
  if (test) sub.append(' ', mk('b', 'ptest', 'Test mode: no money is taken.'));
  const go = async (b, path, args) => {
    const old = b.textContent; b.disabled = true; b.textContent = 'Opening\u2026';
    try {
      const url = (await apiSlow('POST', path, args || {}, 30000)).url;
      buying(args && args.offer);
      if (test) renderPlans('thanks'); else location.href = url;          // test mode: no payment page, straight to what comes after it
    }
    catch (e) { if (b.textContent === 'Opening\u2026') { b.disabled = false; b.textContent = old; } toast(e.status ? e.message : 'Can\u2019t reach the server \u2014 try again'); }
  };
  // the cards are one choice (radio buttons: tap a card, or the arrow keys), and the button under them acts on the picked one
  body.setAttribute('role', 'radiogroup'); body.setAttribute('aria-label', 'Plans');
  const opts = [], buy = mk('button', 'pbtn main pbuy'), foot = mk('div', 'pfoot'); buy.type = 'button'; foot.appendChild(buy);
  let sel = null, act = null;
  const card = (plan, title, price, per, offer) => {
    const c = mk('div', 'plan'), current = offer ? mine === plan.id && !!bill && (offer.interval ? !!s && !bill.lifetime : bill.lifetime) : mine === 'free';
    c.setAttribute('role', 'radio');
    const cost = mk('div', 'pcost'); cost.append(mk('b', null, price), mk('span', null, per));
    c.append(mk('i', 'pdot'), mk('h2', null, title), cost, listOf(offer && !offer.interval ? adds(plan, plan, true) : adds(plan, plans[plans.indexOf(plan) - 1])));   // for life: the same plan, paid once
    if (current) c.appendChild(mk('div', 'pnow', 'Your plan'));
    const o = { c, offer, current, price: price + ' ' + per }; opts.push(o); body.appendChild(c);
    c.addEventListener('click', () => pick(o));
  };
  const pick = (o, focus) => {
    sel = o;
    opts.forEach(x => { const on = x === o; x.c.classList.toggle('on', on); x.c.setAttribute('aria-checked', String(on)); x.c.tabIndex = on ? 0 : -1; });
    if (focus) o.c.focus();
    const f = o.offer; act = null; let t;
    if (o.current) t = 'This is your plan';
    else if (bill && bill.lifetime) t = 'You have Max for life';
    else if (!f) { if (s) { t = test ? 'End your test plan' : 'Manage or cancel your plan'; act = () => go(buy, '/billing/portal'); } else t = 'Free for everyone'; }
    else if (!open) t = 'Not on sale yet';
    else if (!acct) { t = 'Sign up to get ' + f.name; act = () => openAccount('signup'); }
    else { t = (s && f.interval ? 'Switch to ' : 'Get ') + f.name + ' \u00b7 ' + o.price; act = () => go(buy, '/billing/checkout', { offer: f.id }); }
    buy.textContent = t; buy.disabled = !act;
  };
  body.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); e.stopPropagation(); pick(opts[(opts.indexOf(sel) + d + opts.length) % opts.length], true); }
  });
  buy.addEventListener('click', () => { if (act) act(); });
  addEventListener('pageshow', e => { if (e.persisted) pick(sel); }, { once: true });   // back from Stripe's page with the browser's Back button: not "Opening..." any more
  card(plans[0], plans[0].name, '$0', 'forever', null);
  offers.forEach(o => card(plans.find(p => p.id === o.plan), o.name, money(o.cents), o.interval ? 'a ' + o.interval : 'one payment', o));
  pick(opts.find(o => o.current) || opts[1]); body.after(foot);
  if (bill && bill.hasCustomer && (!test || s || bill.lifetime)) {
    const m = mk('button', 'pbtn pmanage', test ? 'End your test plan' : s ? 'Manage or cancel your plan' : 'Receipts and payment details'); m.type = 'button';
    m.addEventListener('click', () => go(m, '/billing/portal')); foot.after(m);
  }
}
