/**
 * A stand-in for Stripe that remembers customers, prices, checkouts, invoices and plans:
 *   vi.mock('stripe', async () => ({ default: (await import('./stripe')).StandInStripe }));
 */
type Row = Record<string, any>;
export const stripe = { customers: {} as Row, products: {} as Row, prices: {} as Row, sessions: {} as Row, invoices: {} as Row, subscriptions: {} as Row, payments: {} as Row, declined: false, last: {} as Row };
let made = 0;
const id = (prefix: string) => `${prefix}_${++made}`;
const missing = () => Object.assign(new Error('No such thing'), { code: 'resource_missing' });
const get = (list: Row) => async (key: string) => { if (!list[key]) throw missing(); return list[key]; };
const MONTH = 30 * 86400;

/** A paid month of a plan, as Stripe bills it at the start, on a change and on each renewal */
export function payMonth(subscription: Row): Row {
    const price = subscription.items.data[0].price;
    const invoice = { id: id('in'), status: 'paid', customer: subscription.customer, payment_intent: id('pi'), lines: { data: [{ amount: price.unit_amount, pricing: { price_details: { product: price.product } }, parent: { subscription_item_details: { proration: false } } }] } };
    subscription.items.data[0].current_period_end = Math.floor(Date.now() / 1000) + MONTH;
    return stripe.invoices[invoice.id] = invoice;
}
/** Someone fills in their card on the checkout page */
export function payCheckout(sessionId: string): Row {
    const session = stripe.sessions[sessionId];
    Object.assign(session, { status: 'complete', payment_status: 'paid' });
    if (session.mode === 'subscription') {
        const subscription: Row = { id: id('sub'), customer: session.customer, status: 'active', cancel_at: null, cancel_at_period_end: false, items: { data: [{ id: id('si'), price: stripe.prices[session.line_items[0].price] }] } };
        stripe.subscriptions[subscription.id] = subscription;
        session.invoice = payMonth(subscription).id;
    } else session.payment_intent = id('pi');
    return session;
}

export class StandInStripe {
    customers = { retrieve: get(stripe.customers), create: async (c: Row) => { const customer = { id: id('cus'), ...c }; return stripe.customers[customer.id] = customer; } };
    products = { retrieve: get(stripe.products), create: async (p: Row) => stripe.products[p.id] = p };
    prices = {
        list: async ({ lookup_keys }: Row) => ({ data: Object.values(stripe.prices).filter(p => lookup_keys.includes(p.lookup_key)) }),
        create: async (p: Row) => { const price = { id: id('price'), ...p }; return stripe.prices[price.id] = price; },
    };
    checkout = { sessions: {
        create: async (s: Row) => { const session = { id: id('cs'), status: 'open', payment_status: 'unpaid', ...s, url: 'https://checkout.stripe.test/pay' }; stripe.last = session; return stripe.sessions[session.id] = session; },
        retrieve: get(stripe.sessions),
        list: async (by: Row) => ({ data: Object.values(stripe.sessions).filter(s => Object.entries(by).every(([k, v]) => s[k] === v)) }),
        expire: async (key: string) => { stripe.sessions[key].status = 'expired'; },
    } };
    invoices = { retrieve: get(stripe.invoices) };
    invoicePayments = { list: async ({ payment }: Row) => ({ data: Object.values(stripe.invoices).filter(i => i.payment_intent === payment.payment_intent).map(i => ({ invoice: i.id })) }) };
    subscriptions = {
        list: async ({ customer }: Row) => ({ data: Object.values(stripe.subscriptions).filter(s => s.customer === customer) }),
        update: async (key: string, change: Row) => {
            if (stripe.declined) throw Object.assign(new Error('Your card was declined'), { type: 'StripeCardError' });
            const subscription = stripe.subscriptions[key];
            subscription.items.data[0].price = stripe.prices[change.items[0].price];
            return { ...subscription, latest_invoice: payMonth(subscription).id };
        },
        cancel: async (key: string) => { stripe.subscriptions[key].status = 'canceled'; },
    };
    billingPortal = {
        configurations: { list: async () => ({ data: [] }), create: async () => ({ id: 'bpc_1' }) },
        sessions: { create: async (s: Row) => { stripe.last = s; return { url: 'https://billing.stripe.test/' }; } },
    };
    /** The real one checks a signature. Here a message is signed when it says so. */
    webhooks = { constructEvent: (body: Buffer, signature: string) => { if (signature !== 'signed') throw new Error('bad signature'); return JSON.parse(body.toString()); } };
}
