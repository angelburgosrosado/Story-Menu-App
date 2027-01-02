/**
 * Plans and token packs. Paying, changing a card and cancelling happen on Stripe's own pages, and
 * Stripe's messages (the webhook) are what an account is changed by. Prices come from checkoutPrices.ts.
 *
 * Every payment is looked up at Stripe again before it counts, so messages may arrive twice, late or
 * out of order. A plan gives its tokens once for each paid monthly invoice, a pack once for its checkout.
 */
import { Router } from 'express';
import Stripe from 'stripe';
import { getDbPool } from '../db';
import type { DbPool } from '../db';
import { findPack, findPlan, PLANS } from '../checkoutPrices';
import type { Pack, Plan } from '../checkoutPrices';
import { reportProblem } from '../alerts';
import { checkoutLimiter } from '../middleware/rateLimit';

type GetSetting = (key: string) => Promise<string>;
const idOf = (thing: string | { id: string } | null | undefined) => (typeof thing === 'string' ? thing : thing?.id) || '';

/** Payments are open once Stripe can charge and can tell us about it. Without the second, renewals would be lost. */
async function stripeClient(getSetting: GetSetting): Promise<Stripe | null> {
    const key = await getSetting('stripe_secret_key');
    return key && process.env.STRIPE_WEBHOOK_SECRET ? new Stripe(key) : null;
}
const database = (): DbPool => {
    const pool = getDbPool();
    if (!pool) throw new Error('No database to record the payment in');
    return pool;
};

// ── What Stripe sells ───────────────────────────────────────────────────────

const PRODUCT = 'story_menu_';
const isMissing = (error: any) => error?.code === 'resource_missing';

/** The price at Stripe, made the first time it is needed. A new amount gets a new price; people already on a plan keep theirs. */
async function priceAtStripe(stripe: Stripe, item: Plan | Pack): Promise<string> {
    const cents = item.price * 100, monthly = PLANS.some(p => p.id === item.id);
    const lookup = `${PRODUCT}${item.id}_${cents}`;
    const find = async () => (await stripe.prices.list({ lookup_keys: [lookup], active: true, limit: 1 })).data[0]?.id;
    const known = await find();
    if (known) return known;
    const product = PRODUCT + item.id;
    try { await stripe.products.retrieve(product); } catch (error) {
        if (!isMissing(error)) throw error;
        await stripe.products.create({ id: product, name: `Story.Menu ${item.name}`, description: `${item.tokens.toLocaleString('en-US')} tokens${monthly ? ' a month' : ''}` })
            .catch((e: any) => { if (e?.code !== 'resource_already_exists') throw e; });
    }
    try {
        return (await stripe.prices.create({ product, currency: 'usd', unit_amount: cents, lookup_key: lookup, ...(monthly && { recurring: { interval: 'month' as const } }) })).id;
    } catch (error) {
        // Someone else's checkout made it a moment earlier
        const made = await find();
        if (made) return made;
        throw error;
    }
}
const planOfProduct = (product: string | { id: string } | null | undefined): Plan | null => {
    const id = idOf(product);
    return id.startsWith(PRODUCT) ? findPlan(id.slice(PRODUCT.length)) : null;
};

// ── Who pays ────────────────────────────────────────────────────────────────

const customerOf = async (userId: string): Promise<string> => (await database().query('SELECT stripe_customer_id FROM users WHERE id = $1', [userId])).rows[0]?.stripe_customer_id || '';

/** The person's customer at Stripe, made on their first payment. One from another Stripe account does not count. */
async function customerFor(stripe: Stripe, user: { id: string; email: string }): Promise<string> {
    const known = await customerOf(user.id);
    if (known) {
        try { if (!(await stripe.customers.retrieve(known)).deleted) return known; } catch (error) { if (!isMissing(error)) throw error; }
    }
    const made = await stripe.customers.create({ email: user.email, metadata: { user_id: user.id } });
    // Two checkouts at once: the first to be written down is the one both use
    await database().query(`UPDATE users SET stripe_customer_id = $2 WHERE id = $1 AND COALESCE(stripe_customer_id, '') = $3`, [user.id, made.id, known]);
    return customerOf(user.id);
}

/** The plan an admin gave this person, if any, and when it ends */
async function givenPlanOf(userId: string): Promise<{ plan: string; endsAt: number | null } | undefined> {
    const { rows } = await database().query(`SELECT given_plan, given_from + given_months * INTERVAL '1 month' AS ends FROM users WHERE id = $1 AND given_plan IS NOT NULL`, [userId]);
    return rows[0] && { plan: rows[0].given_plan, endsAt: rows[0].ends && new Date(rows[0].ends).getTime() };
}

const ENDED = ['canceled', 'incomplete', 'incomplete_expired'];
/** The plan this customer has now, or null. Asked at Stripe, which is always up to date. */
async function subscriptionOf(stripe: Stripe, customer: string): Promise<Stripe.Subscription | null> {
    if (!customer) return null;
    try {
        const { data } = await stripe.subscriptions.list({ customer, status: 'all', limit: 20 });
        return data.find(s => !ENDED.includes(s.status)) || null;
    } catch (error) { if (isMissing(error)) return null; throw error; }
}
const planOf = (subscription: Stripe.Subscription | null) => planOfProduct(subscription?.items.data[0]?.price.product);

// ── What a payment does to an account ───────────────────────────────────────

/** Adds the tokens a payment bought. The payment's id is written down with them, so it can only count once. */
async function addTokens(paymentId: string, customer: string, tokens: number): Promise<void> {
    const pool = database();
    const { rowCount } = await pool.query(
        `WITH counted AS (
            INSERT INTO redeemed_payments (payment_id, email, tokens)
            SELECT $1, email, $3 FROM users WHERE stripe_customer_id = $2
            ON CONFLICT DO NOTHING RETURNING email
         )
         UPDATE users u SET tokens = u.tokens + $3, payment_method = 'Stripe', last_payment_at = NOW() FROM counted WHERE u.email = counted.email`,
        [paymentId, customer, tokens]
    );
    if (rowCount) return;
    const { rows } = await pool.query('SELECT 1 FROM redeemed_payments WHERE payment_id = $1', [paymentId]);
    if (rows.length) return;
    console.error(`[billing] ${paymentId} was paid by ${customer}, who has no account here. Refund it in Stripe.`);
    await reportProblem({ what: 'A payment came in from someone without an account. Find it in Stripe and refund it.', where: 'Payments' });
}

/** After a refund or a dispute, the tokens go too, as far as they are still there. */
async function takeBackTokens(paymentId: string): Promise<void> {
    await database().query(
        `WITH reversed AS (
            UPDATE redeemed_payments SET reversed_at = NOW() WHERE payment_id = $1 AND reversed_at IS NULL RETURNING email, tokens
         )
         UPDATE users u SET tokens = LEAST(u.tokens, GREATEST(0, u.tokens - reversed.tokens)) FROM reversed WHERE u.email = reversed.email`,
        [paymentId]
    );
}

async function countInvoice(stripe: Stripe, id: string): Promise<void> {
    const invoice = await stripe.invoices.retrieve(id);
    if (invoice.status !== 'paid') return;
    // Only a whole month counts, not the part of one left over from a change made by hand in Stripe
    const plan = invoice.lines.data.filter(line => line.amount > 0 && !line.parent?.subscription_item_details?.proration)
        .map(line => planOfProduct(line.pricing?.price_details?.product)).find(Boolean);
    if (plan) await addTokens(invoice.id!, idOf(invoice.customer), plan.tokens);
}

/** Writes the plan down as Stripe has it now */
async function syncPlan(stripe: Stripe, customer: string): Promise<void> {
    if (!customer) return;
    const subscription = await subscriptionOf(stripe, customer);
    // Stripe tries a failed card again for some days, and the plan stays until it gives up
    const plan = subscription && ['active', 'trialing', 'past_due'].includes(subscription.status) ? planOf(subscription) : null;
    if (subscription && !planOf(subscription)) return;
    // A plan they pay for takes the place of one an admin gave. Without one, the given plan goes on.
    await database().query(`UPDATE users SET tier = CASE WHEN $3::text IS NULL AND given_plan IS NOT NULL THEN tier ELSE $2 END,
        given_plan = CASE WHEN $3::text IS NULL THEN given_plan END, subscription_id = $3, subscription_status = $4 WHERE stripe_customer_id = $1`,
        [customer, plan?.name || 'Free', plan ? subscription!.id : null, subscription?.status || 'none']);
}

async function countCheckout(stripe: Stripe, session: Stripe.Checkout.Session): Promise<void> {
    if (session.payment_status === 'unpaid') return;
    const customer = idOf(session.customer);
    if (session.mode === 'subscription') {
        if (session.invoice) await countInvoice(stripe, idOf(session.invoice));
        return syncPlan(stripe, customer);
    }
    const pack = findPack(session.metadata?.item);
    if (pack && session.payment_status === 'paid') await addTokens(session.id, customer, pack.tokens);
}

async function reversePayment(stripe: Stripe, paymentIntent: string): Promise<void> {
    if (!paymentIntent) return;
    const sessions = await stripe.checkout.sessions.list({ payment_intent: paymentIntent });
    const invoices = await stripe.invoicePayments.list({ payment: { type: 'payment_intent', payment_intent: paymentIntent } });
    for (const id of [...sessions.data.map(s => s.id), ...invoices.data.map(p => idOf(p.invoice))]) await takeBackTokens(id);
}

/** Stripe's messages. Anything but a 2xx answer makes Stripe send the message again later. */
export const createStripeWebhook = (getSetting: GetSetting) => async (req: any, res: any): Promise<any> => {
    const stripe = await stripeClient(getSetting);
    if (!stripe) return res.status(503).json({ error: 'Card payments are not set up yet' });
    let event: Stripe.Event;
    try {
        event = stripe.webhooks.constructEvent(req.rawBody || req.body, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET!);
    } catch (error: any) {
        console.error('[billing] A message was not signed by Stripe:', error.message);
        if (req.headers['stripe-signature']) await reportProblem({ what: 'A payment message did not carry Stripe’s signature. If payments stop arriving, check STRIPE_WEBHOOK_SECRET.', where: 'Payments', emailAfter: 3 });
        return res.status(400).json({ error: 'The signature does not match' });
    }
    try {
        const about: any = event.data.object;
        switch (event.type) {
            case 'checkout.session.completed':
            case 'checkout.session.async_payment_succeeded':
                await countCheckout(stripe, await stripe.checkout.sessions.retrieve(about.id));
                break;
            case 'invoice.paid':
                await countInvoice(stripe, about.id);
                break;
            case 'customer.subscription.created':
            case 'customer.subscription.updated':
            case 'customer.subscription.deleted':
                await syncPlan(stripe, idOf(about.customer));
                break;
            case 'charge.refunded':
                // A part refund is a decision someone made by hand, so the tokens stay
                if (about.refunded) await reversePayment(stripe, idOf(about.payment_intent));
                break;
            case 'charge.dispute.created':
                await reversePayment(stripe, idOf(about.payment_intent));
                break;
        }
    } catch (error: any) {
        console.error(`[billing] ${event.type} (${event.id}) failed:`, error.message);
        return res.status(500).json({ error: 'Not handled yet' });
    }
    return res.json({ received: true });
};

/** Ends the plan of an account that is being deleted, so nobody pays for one they no longer have. */
export async function endPlan(customer: string, getSetting: GetSetting): Promise<void> {
    if (!customer) return;
    const key = await getSetting('stripe_secret_key');
    if (!key) throw new Error('Stripe is not set up, so the plan cannot be ended');
    const stripe = new Stripe(key);
    try {
        // A checkout left open in another tab could still start a plan
        for (const open of (await stripe.checkout.sessions.list({ customer, status: 'open' })).data) await stripe.checkout.sessions.expire(open.id);
        for (const plan of (await stripe.subscriptions.list({ customer, status: 'all', limit: 100 })).data) {
            if (!['canceled', 'incomplete_expired'].includes(plan.status)) await stripe.subscriptions.cancel(plan.id);
        }
    } catch (error) { if (!isMissing(error)) throw error; }
}

// ── The pages ───────────────────────────────────────────────────────────────

/** Where people change their card, see receipts and cancel. Changing the plan is done here, because it starts a new month. */
async function portalSettings(stripe: Stripe): Promise<string> {
    const { data } = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
    const known = data.find(c => c.metadata?.app === 'story_menu');
    if (known) return known.id;
    return (await stripe.billingPortal.configurations.create({
        metadata: { app: 'story_menu' },
        features: {
            payment_method_update: { enabled: true }, invoice_history: { enabled: true },
            subscription_cancel: { enabled: true, mode: 'at_period_end' }, subscription_update: { enabled: false },
        },
    })).id;
}

/** Back to the page they left, with something on the address for the Studio to read (see studio/billing.ts) */
const returnTo = (req: any, query: string) => `${String(req.headers['x-forwarded-proto'] || req.protocol).split(',')[0]}://${req.headers.host}/?${query}`;

export function createBillingRouter({ requireAccount, getSetting }: { requireAccount: any; getSetting: GetSetting }): Router {
    const router = Router();
    const withStripe = (what: string, work: (stripe: Stripe, req: any, res: any) => Promise<any>) => async (req: any, res: any): Promise<any> => {
        try {
            const stripe = await stripeClient(getSetting);
            if (!stripe) return res.status(503).json({ error: 'Payments are not open yet.' });
            return await work(stripe, req, res);
        } catch (error: any) {
            console.error(`[billing] ${what} failed:`, error.message);
            if (error?.type === 'StripeCardError') return res.status(400).json({ code: 'card', error: 'Your card was declined, so nothing changed. Try another card under "Card, receipts and cancelling".' });
            return res.status(502).json({ error: `${what} did not work. Please try again in a minute.` });
        }
    };

    /** Whether anything can be bought here */
    router.get('/', async (_req, res) => { res.json({ open: !!(await stripeClient(getSetting)) }); });

    router.get('/plan', requireAccount, withStripe('Loading your plan', async (stripe, req, res) => {
        const customer = await customerOf(req.user.id);
        const subscription = await subscriptionOf(stripe, customer), plan = planOf(subscription);
        if (!subscription || !plan) return res.json({ plan: null, hasReceipts: !!customer, given: await givenPlanOf(req.user.id) });
        const until = subscription.items.data[0].current_period_end;
        const ends = subscription.cancel_at || (subscription.cancel_at_period_end ? until : null);
        return res.json({ plan: plan.id, hasReceipts: true, status: subscription.status, renewsAt: ends ? null : until * 1000, endsAt: ends && ends * 1000 });
    }));

    /** Opens Stripe's checkout for a plan or a pack */
    router.post('/', checkoutLimiter, requireAccount, withStripe('Opening the checkout', async (stripe, req, res) => {
        const plan = findPlan(req.body?.item), item = plan || findPack(req.body?.item);
        if (!item) return res.status(400).json({ error: 'That plan or pack is not on sale.' });
        const customer = await customerFor(stripe, req.user);
        if (plan) {
            if (await subscriptionOf(stripe, customer)) return res.status(409).json({ code: 'has_plan', error: 'You already have a plan. Change it instead.' });
            // A checkout left open in another tab could start a second plan
            for (const open of (await stripe.checkout.sessions.list({ customer, status: 'open' })).data) if (open.mode === 'subscription') await stripe.checkout.sessions.expire(open.id).catch(() => undefined);
        }
        const session = await stripe.checkout.sessions.create({
            mode: plan ? 'subscription' : 'payment', customer,
            line_items: [{ price: await priceAtStripe(stripe, item), quantity: 1 }],
            metadata: { item: item.id }, integration_identifier: 'story_menu_qhzvtkwm',
            // Stripe turns this on for some accounts by itself. It costs 3.5% more and refuses products without a tax code.
            managed_payments: { enabled: false },
            success_url: returnTo(req, 'paid={CHECKOUT_SESSION_ID}'), cancel_url: returnTo(req, 'paid=no'),
        });
        return res.json({ url: session.url });
    }));

    /** Counts a checkout as soon as they are back, without waiting for Stripe's message */
    router.post('/done', requireAccount, withStripe('Checking your payment', async (stripe, req, res) => {
        const id = req.body?.session;
        if (typeof id !== 'string' || !/^cs_\w+$/.test(id)) return res.status(400).json({ error: 'No payment was given.' });
        const session = await stripe.checkout.sessions.retrieve(id);
        if (!session.customer || idOf(session.customer) !== await customerOf(req.user.id)) return res.status(403).json({ error: 'That payment belongs to another account.' });
        await countCheckout(stripe, session);
        const item = findPlan(session.metadata?.item) || findPack(session.metadata?.item);
        return res.json({ paid: session.payment_status !== 'unpaid', name: item?.name, tokens: item?.tokens });
    }));

    /** Moves to another plan: the new price is charged now, a new month starts now, and its tokens are added. */
    router.post('/change', checkoutLimiter, requireAccount, withStripe('Changing your plan', async (stripe, req, res) => {
        const plan = findPlan(req.body?.item);
        if (!plan) return res.status(400).json({ error: 'That plan is not on sale.' });
        const customer = await customerOf(req.user.id), subscription = await subscriptionOf(stripe, customer);
        if (!subscription) return res.status(409).json({ error: 'You have no plan to change. Pick one first.' });
        if (planOf(subscription)?.id === plan.id) return res.status(409).json({ error: 'You already have that plan.' });
        if (subscription.status !== 'active' || subscription.cancel_at || subscription.cancel_at_period_end) return res.status(409).json({ error: 'Your plan is ending or has an unpaid bill. Sort that out first under "Card, receipts and cancelling".' });
        const changed = await stripe.subscriptions.update(subscription.id, {
            items: [{ id: subscription.items.data[0].id, price: await priceAtStripe(stripe, plan) }],
            billing_cycle_anchor: { type: 'now' }, proration_behavior: 'none', payment_behavior: 'error_if_incomplete',
        });
        if (changed.latest_invoice) await countInvoice(stripe, idOf(changed.latest_invoice));
        await syncPlan(stripe, customer);
        return res.json({ paid: true, name: plan.name, tokens: plan.tokens });
    }));

    router.post('/portal', requireAccount, withStripe('Opening your billing page', async (stripe, req, res) => {
        const customer = await customerOf(req.user.id);
        if (!customer) return res.status(409).json({ error: 'You have not bought anything yet.' });
        const { url } = await stripe.billingPortal.sessions.create({ customer, configuration: await portalSettings(stripe), return_url: returnTo(req, 'paid=billing') });
        return res.json({ url });
    }));
    return router;
}
