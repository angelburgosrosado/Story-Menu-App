/** Paying for plans and token packs. Prices come from checkoutPrices.ts, never from the browser. */
import { Router } from 'express';
import Stripe from 'stripe';
import { getDbPool } from '../db';
import { priceOrder } from '../checkoutPrices';
import { checkoutLimiter } from '../middleware/rateLimit';

/**
 * Gives an account what a finished payment bought. The browser and Stripe's own message both
 * report the same payment, and whichever arrives first counts. True when it was counted now.
 */
export async function grantPurchase(payment: { id: string; metadata?: Record<string, string> | null }): Promise<boolean> {
    const { email, tier, tokens } = payment.metadata || {};
    if (!email) return false;
    const pool = getDbPool();
    if (!pool) throw new Error('No database to record the payment in');
    const { rowCount } = await pool.query(
        `WITH counted AS (
            INSERT INTO redeemed_payments (payment_id, email)
            SELECT $1, email FROM users WHERE LOWER(email) = LOWER($2)
            ON CONFLICT DO NOTHING RETURNING email
         )
         UPDATE users u SET tokens = u.tokens + $4, tier = COALESCE(NULLIF($3, ''), u.tier), subscription_status = 'active',
            subscription_id = CASE WHEN $3 = '' THEN u.subscription_id ELSE $1 END, payment_method = 'Stripe', last_payment_at = NOW()
         FROM counted WHERE u.email = counted.email`,
        [payment.id, email, tier || '', parseInt(tokens || '0', 10) || 0]
    );
    return rowCount > 0;
}

export function createBillingRouter({ requireAccount, getSetting }: { requireAccount: any; getSetting: (key: string) => Promise<string> }): Router {
    const router = Router();
    const stripeClient = async () => {
        const key = await getSetting('stripe_secret_key');
        return key ? new Stripe(key, { apiVersion: '2025-02-24.acacia' as any }) : null;
    };

    router.get('/config', async (_req, res) => { res.json({ publishableKey: await getSetting('stripe_publishable_key') }); });

    router.post('/intent', checkoutLimiter, requireAccount, async (req: any, res): Promise<any> => {
        const order = priceOrder(req.body);
        if (!order) return res.status(400).json({ error: 'That plan or pack is not on sale' });
        const stripe = await stripeClient();
        if (!stripe) return res.status(503).json({ error: 'Card payments are not set up yet' });
        try {
            const intent = await stripe.paymentIntents.create({
                amount: order.cents, currency: 'usd', automatic_payment_methods: { enabled: true },
                description: order.label, receipt_email: req.user.email,
                metadata: { email: req.user.email, tier: order.tier, tokens: String(order.tokens), label: order.label },
            });
            return res.json({ clientSecret: intent.client_secret });
        } catch (error: any) {
            console.error('[billing] Could not start a payment:', error.message);
            return res.status(502).json({ error: 'The payment could not be started. Nothing was charged.' });
        }
    });

    router.post('/', checkoutLimiter, requireAccount, async (req: any, res): Promise<any> => {
        const { paymentIntentId } = req.body || {};
        if (typeof paymentIntentId !== 'string' || !paymentIntentId.startsWith('pi_')) return res.status(400).json({ error: 'No card payment was given' });
        const stripe = await stripeClient();
        if (!stripe) return res.status(503).json({ error: 'Card payments are not set up yet' });
        try {
            const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
            if (intent.metadata?.email?.toLowerCase() !== req.user.email.toLowerCase()) return res.status(403).json({ error: 'That payment belongs to another account' });
            if (intent.status !== 'succeeded') return res.status(400).json({ error: `The payment has not gone through yet (${intent.status})` });
            await grantPurchase(intent);
            const { tier, tokens, label } = intent.metadata;
            return res.json({ success: true, type: tier ? 'subscription' : 'topup', tier: tier || null, label, tokensAwarded: Number(tokens), subscriptionId: intent.id, paymentMethod: 'Stripe', timestamp: new Date().toISOString() });
        } catch (error: any) {
            console.error('[billing] Could not finish a payment:', error.message);
            return res.status(502).json({ error: 'Your payment went through, but your account is not updated yet. It will be shortly.' });
        }
    });
    return router;
}
