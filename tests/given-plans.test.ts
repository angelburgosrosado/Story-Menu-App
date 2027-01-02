/** Plans and tokens an admin gives by hand: the real app on a real Postgres engine. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Server } from 'http';

vi.hoisted(() => {
    Object.assign(process.env, { VERCEL: '1', DATABASE_URL: 'postgres://stand-in@db.example/app', ADMIN_EMAIL: 'boss@example.com', STRIPE_SECRET_KEY: 'sk_test', STRIPE_WEBHOOK_SECRET: 'whsec', FREE_DAILY_LIMIT_USD: '0' });
});
vi.mock('pg', async () => (await import('./neon')).pgDriver);
vi.mock('stripe', async () => ({ default: (await import('./stripe')).StandInStripe }));
vi.mock('../middleware/rateLimit', async (original) => {
    const pass = (_req: any, _res: any, next: any) => next();
    return { ...(await original<any>()), generalLimiter: pass, checkoutLimiter: pass };
});

import { signIn, sql, startApp, stop } from './neon';
import { payCheckout, stripe } from './stripe';
import { DailyLimitReached, spendTokens } from '../db/store';

let server: Server, call: Awaited<ReturnType<typeof startApp>>['call'], boss: Record<string, string>;
beforeAll(async () => { ({ server, call } = await startApp()); boss = await signIn('boss'); }, 60000);
afterAll(() => stop(server));

const join = async (name: string) => { const who = await signIn(name); await call('GET', '/api/me', who); return who; };
const has = async (who: Record<string, string>) => { const { tier, tokenBalance } = (await call('GET', '/api/me', who)).body; return [tier, tokenBalance]; };
const admin = (name: string, what: string, body?: object, who = boss) => call(body ? 'POST' : 'GET', `/api/admin/customers/${name}@example.com/${what}`, who, body);
const ago = (name: string, time: string) => sql(`UPDATE users SET given_from = NOW() - $2::interval WHERE email = $1`, [`${name}@example.com`, time]);
const listed = async (name: string) => (await call('GET', '/api/admin/customers', boss)).body.find((c: any) => c.email === `${name}@example.com`);

describe('a plan given by an admin', () => {
    it('is for admins only, and only for plans and lengths that exist', async () => {
        const ana = await join('ana');
        for (const what of ['plan', 'tokens']) expect((await admin('ana', what, { plan: 'studio', amount: 5 }, ana)).status).toBe(403);
        expect((await admin('ana', 'history', undefined, ana)).status).toBe(403);
        for (const body of [{}, { plan: 'Gold' }, { plan: 'studio', months: 0 }, { plan: 'studio', months: 1.5 }, { plan: 'studio', months: '3' }]) expect((await admin('ana', 'plan', body)).status).toBe(400);
        expect((await admin('nobody', 'plan', { plan: 'studio' })).status).toBe(404);
        expect(await has(ana)).toEqual(['Free', 100]);
    });
    it('adds its tokens now and every month, catches up after a break, and ends on time', async () => {
        const bea = await join('bea');
        expect((await admin('bea', 'plan', { plan: 'creator', months: 3, note: 'Prize' })).body.tokens).toBe(2100);
        expect(await has(bea)).toEqual(['Creator', 2100]);
        await ago('bea', '1 month 1 day');
        // Several requests at once add the month only once
        await Promise.all(Array.from({ length: 5 }, () => has(bea)));
        expect(await has(bea)).toEqual(['Creator', 4100]);
        await ago('bea', '5 months');
        expect(await has(bea)).toEqual(['Free', 6100]);
        expect(await has(bea)).toEqual(['Free', 6100]);
        const history = (await admin('bea', 'history')).body;
        expect(history.map((h: any) => [h.action, h.by, h.metadata.tokens])).toEqual([['plan_ended', 'Story.Menu', 2000], ['plan_month', 'Story.Menu', 2000], ['plan_given', 'boss@example.com', 2000]]);
        expect(history[2].metadata).toMatchObject({ plan: 'creator', months: 3, note: 'Prize', balance: 2100 });
    });
    it('gives exactly as many months as promised, also from the end of a long month', async () => {
        const mia = await join('mia');
        await admin('mia', 'plan', { plan: 'starter', months: 3 });
        await sql(`UPDATE users SET given_from = '2025-01-31T12:00:00Z' WHERE email = 'mia@example.com'`);
        expect(await has(mia)).toEqual(['Free', 100 + 3 * 800]);
    });
    it('can go on without an end, be seen by both sides, and be ended by hand', async () => {
        const cal = await join('cal');
        await admin('cal', 'plan', { plan: 'starter', months: null });
        await ago('cal', '2 months 1 day');
        expect(await listed('cal')).toMatchObject({ tier: 'Starter', tokens: 2500, givenPlan: 'starter', givenUntil: null, subscriptionId: null });
        expect((await call('GET', '/api/checkout/plan', cal)).body).toEqual({ plan: null, hasReceipts: false, given: { plan: 'starter', endsAt: null } });
        await admin('cal', 'plan', { plan: 'free' });
        await sql(`UPDATE users SET given_from = NOW() - INTERVAL '9 months' WHERE email = 'cal@example.com'`);
        expect(await has(cal)).toEqual(['Free', 2500]);
    });
    it('makes way for a plan they pay for, which an admin cannot change', async () => {
        const dan = await join('dan');
        await admin('dan', 'plan', { plan: 'starter', months: 12 });
        expect((await call('POST', '/api/checkout', dan, { item: 'creator' })).status).toBe(200);
        const webhook = (type: string, object: any) => call('POST', '/api/webhooks/stripe', { 'stripe-signature': 'signed' }, { id: 'evt', type, data: { object } });
        // News from Stripe about someone without a paid plan leaves the given one alone
        await webhook('customer.subscription.updated', { customer: stripe.last.customer });
        expect(await has(dan)).toEqual(['Starter', 900]);
        payCheckout(stripe.last.id);
        await webhook('checkout.session.completed', { id: stripe.last.id });
        expect(await has(dan)).toEqual(['Creator', 2900]);
        expect((await listed('dan')).givenPlan).toBeNull();
        for (const plan of ['studio', 'free']) expect((await admin('dan', 'plan', { plan })).status).toBe(409);
        expect((await admin('dan', 'tokens', { amount: 100 })).body.tokens).toBe(3000);
    });
});

describe('tokens given by an admin', () => {
    it('are added or taken away, never below zero, and written down', async () => {
        await join('eve');
        for (const amount of ['x', 1.5, 100_001]) expect((await admin('eve', 'tokens', { amount })).status).toBe(400);
        expect((await admin('eve', 'tokens', { amount: 50, note: 'Sorry' })).body.tokens).toBe(150);
        expect((await admin('eve', 'tokens', { amount: -500 })).body.tokens).toBe(0);
        expect((await admin('eve', 'history')).body.map((h: any) => [h.metadata.tokens, h.metadata.balance, h.metadata.note])).toEqual([[-500, 0, ''], [50, 150, 'Sorry']]);
    });
    it('can be spent when the free tokens of the day are used up', async () => {
        await join('fay');
        await expect(spendTokens('fay@example.com', 5)).rejects.toThrow(DailyLimitReached);
        await admin('fay', 'tokens', { amount: 10 });
        expect(await spendTokens('fay@example.com', 5)).toBe(true);
    });
    it('leave no history behind when the account is deleted', async () => {
        await join('gil');
        await admin('gil', 'tokens', { amount: 10, note: 'For Gil' });
        expect((await call('DELETE', '/api/admin/customers/gil@example.com', boss)).status).toBe(200);
        expect((await sql(`SELECT 1 FROM audit_log WHERE metadata->>'note' = 'For Gil'`)).rows).toEqual([]);
    });
});
