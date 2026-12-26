/** Free tokens: given once an address is confirmed, once per mailbox, and limited per day over everyone who never paid. */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import express from 'express';
import type { Server } from 'http';

vi.hoisted(() => { Object.assign(process.env, { VERCEL: '1', DATABASE_URL: 'postgresql://me:pw@ep-quiet-sea.us-east-2.aws.neon.tech/neondb' }); });
vi.mock('pg', async () => (await import('./neon')).pgDriver);
vi.mock('../middleware/rateLimit', async (original) => {
    const pass = (_req: any, _res: any, next: any) => next();
    return { ...(await original<any>()), generalLimiter: pass, authLimiter: pass, aiGenerationLimiter: pass, pictureCheckLimiter: pass };
});
import { signIn, sql, startApp, stop } from './neon';
import { createAuthProxy } from '../auth/proxy';
import { mailboxKey } from '../auth/session';
import { DailyLimitReached, mayLookForFree, refundTokens, spendTokens } from '../db/store';

let server: Server, call: Awaited<ReturnType<typeof startApp>>['call'];
beforeAll(async () => { ({ server, call } = await startApp()); }, 60000);
afterAll(() => stop(server));
beforeEach(async () => { await sql('DELETE FROM daily_counts'); });
afterEach(() => { vi.unstubAllEnvs(); });

const me = async (who: Record<string, string>) => (await call('GET', '/api/me', who)).body;
const confirm = (name: string) => sql(`UPDATE neon_auth."user" SET "emailVerified" = true WHERE email = $1`, [`${name}@example.com`]);
const spentToday = async () => (await sql(`SELECT total FROM daily_counts WHERE what = 'free-tokens'`)).rows[0]?.total;
const pays = (name: string) => sql('INSERT INTO redeemed_payments (payment_id, email, tokens) VALUES ($1, $2, 350)', [`pay_${name}`, `${name}@example.com`]);

describe('free tokens', () => {
    it('wait until the address is confirmed, and come once', async () => {
        const amy = await signIn('amy', { verified: false });
        expect(await me(amy)).toMatchObject({ tokenBalance: 0, freeTokensWaiting: true });
        await confirm('amy');
        const answers = await Promise.all(Array.from({ length: 5 }, () => me(amy)));
        expect(answers.at(-1)).toMatchObject({ freeTokensWaiting: false });
        expect((await me(amy)).tokenBalance).toBe(100);
    });
    it('come once per mailbox, however it is spelled, also after the account is deleted', async () => {
        expect(mailboxKey('J.Doe+comics@Googlemail.com')).toBe(mailboxKey('jdoe@gmail.com'));
        expect(mailboxKey('j.doe@example.com')).not.toBe(mailboxKey('jdoe@example.com'));
        expect((await me(await signIn('kim'))).tokenBalance).toBe(100);
        expect(await me(await signIn('kim+two'))).toMatchObject({ tokenBalance: 0, freeTokensWaiting: false });
        const kim = await signIn('kim');
        expect((await call('POST', '/api/user/delete', kim, { email: 'kim@example.com' })).status).toBe(200);
        expect((await me(await signIn('kim'))).tokenBalance).toBe(0);
    });
    it('are still due to someone who bought and used tokens before confirming, but not to someone who came back', async () => {
        const used = (name: string, when: string) => sql(`INSERT INTO ai_usage_logs (user_email, created_at) VALUES ($1, NOW() + $2::interval)`, [`${name}@example.com`, when]);
        const lou = await signIn('lou', { verified: false });
        await me(lou);
        await used('lou', '1 minute');
        await confirm('lou');
        expect((await me(lou)).tokenBalance).toBe(100);
        await used('max', '-1 day');
        expect((await me(await signIn('max'))).tokenBalance).toBe(0);
    });
    it('leave accounts from before as they were, confirmed or not', async () => {
        const old = await signIn('old', { verified: false });
        await sql(`INSERT INTO users (email, tokens) VALUES ('old@example.com', 354)`);
        expect(await me(old)).toMatchObject({ tokenBalance: 354, freeTokensWaiting: false });
        await confirm('old');
        expect((await me(old)).tokenBalance).toBe(354);
    });
    it('are asked for when a new account tries to draw', async () => {
        const ned = await signIn('ned', { verified: false });
        vi.stubEnv('OPENAI_API_KEY', 'k');
        const answer = await call('POST', '/api/ai/suggest-cast', ned, { premise: 'A fox finds a map' });
        expect(answer.status).toBe(402);
        expect(answer.body.code).toBe('confirm_email');
    });
});

describe('the daily limit', () => {
    const spender = async (name: string) => { await me(await signIn(name)); return `${name}@example.com`; };

    it('holds for all free accounts together, also at the same moment, and takes nothing past it', async () => {
        vi.stubEnv('FREE_DAILY_LIMIT_USD', '0.25'); // 50 tokens
        const [pia, quin] = [await spender('pia'), await spender('quin')];
        const tries = await Promise.allSettled(Array.from({ length: 14 }, (_, i) => spendTokens(i % 2 ? pia : quin, 5)));
        expect(tries.filter(t => t.status === 'fulfilled' && t.value)).toHaveLength(10);
        expect(tries.filter(t => t.status === 'rejected' && t.reason instanceof DailyLimitReached)).toHaveLength(4);
        expect((await sql('SELECT SUM(tokens)::int AS left FROM users WHERE email IN ($1, $2)', [pia, quin])).rows[0].left).toBe(150);
    });
    it('gives room back for a job that failed, and starts again the next day', async () => {
        vi.stubEnv('FREE_DAILY_LIMIT_USD', '0.05'); // 10 tokens
        const ray = await spender('ray');
        expect(await spendTokens(ray, 10)).toBe(true);
        await expect(spendTokens(ray, 1)).rejects.toThrow(DailyLimitReached);
        await refundTokens(ray, 10);
        expect(await spentToday()).toBe(0);
        expect(await spendTokens(ray, 10)).toBe(true);
        await sql('UPDATE daily_counts SET day = day - 1');
        expect(await spendTokens(ray, 10)).toBe(true);
    });
    it('never holds up someone who paid, until that payment is taken back', async () => {
        vi.stubEnv('FREE_DAILY_LIMIT_USD', '0');
        const sam = await spender('sam');
        await expect(spendTokens(sam, 5)).rejects.toThrow(DailyLimitReached);
        await pays('sam');
        expect(await spendTokens(sam, 5)).toBe(true);
        expect(await spentToday()).toBeUndefined();
        await sql(`UPDATE redeemed_payments SET reversed_at = NOW() WHERE payment_id = 'pay_sam'`);
        await expect(spendTokens(sam, 5)).rejects.toThrow(DailyLimitReached);
    });
    it('says too few tokens before it says anything about the day', async () => {
        vi.stubEnv('FREE_DAILY_LIMIT_USD', '0');
        expect(await spendTokens(await spender('tia'), 500)).toBe(false);
    });
    it('is explained to the person', async () => {
        vi.stubEnv('FREE_DAILY_LIMIT_USD', '0');
        vi.stubEnv('OPENAI_API_KEY', 'k');
        const answer = await call('POST', '/api/ai/suggest-cast', await signIn('uma'), { premise: 'A fox finds a map' });
        expect(answer.status).toBe(429);
        expect(answer.body).toMatchObject({ code: 'daily_limit', error: expect.stringContaining('Your tokens are safe') });
    });
    it('can be changed in the admin settings, and ignores a value that is not a number', async () => {
        const vic = await spender('vic');
        await sql(`INSERT INTO app_settings (key_name, key_value) VALUES ('free_daily_limit_usd', 'lots')`);
        expect(await spendTokens(vic, 5)).toBe(true);
        await sql(`UPDATE app_settings SET key_value = '0' WHERE key_name = 'free_daily_limit_usd'`);
        await expect(spendTokens(vic, 5)).rejects.toThrow(DailyLimitReached);
        await sql(`DELETE FROM app_settings WHERE key_name = 'free_daily_limit_usd'`);
    });
    it('also covers the looks at a drawing that cost no tokens', async () => {
        await me(await signIn('wes', { verified: false }));
        expect(await mayLookForFree('wes@example.com')).toBe(false);
        const xia = await spender('xia');
        const looks = [];
        for (let i = 0; i < 61; i++) looks.push(await mayLookForFree(xia));
        expect(looks.filter(Boolean)).toHaveLength(60);
        await pays('xia');
        expect(await mayLookForFree(xia)).toBe(true);
    });
});

describe('the emailed code', () => {
    const neon = vi.fn<typeof fetch>();
    let proxy: Server, base = '';
    beforeAll(async () => {
        const app = express().use(express.json()).use('/api/auth', createAuthProxy(neon));
        await new Promise<void>(resolve => { proxy = app.listen(0, '127.0.0.1', () => resolve()); });
        base = `http://127.0.0.1:${(proxy.address() as any).port}/api/auth/email-otp`;
    });
    afterAll(() => stop(proxy));
    beforeEach(() => { neon.mockReset(); neon.mockImplementation(async () => new Response('{"success":true}', { headers: { 'Content-Type': 'application/json' } })); });
    const post = async (who: Record<string, string>, path: string, body: object = {}) => {
        const res = await fetch(`${base}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...who }, body: JSON.stringify(body) });
        return { status: res.status, code: (await res.json()).code };
    };
    const passedOn = () => JSON.parse((neon.mock.calls[0] as any)[1].body);

    it('goes only to the address of whoever is signed in', async () => {
        expect((await post({}, 'send-verification-otp', { email: 'victim@example.com' })).status).toBe(401);
        expect(neon).not.toHaveBeenCalled();
        const yan = await signIn('yan', { verified: false });
        expect((await post(yan, 'send-verification-otp', { email: 'victim@example.com', type: 'sign-in' })).status).toBe(200);
        expect(passedOn()).toEqual({ email: 'yan@example.com', type: 'email-verification' });
    });
    it('is checked for that address, without spaces', async () => {
        expect((await post(await signIn('yan', { verified: false }), 'verify-email', { email: 'victim@example.com', otp: ' 123 456 ' })).status).toBe(200);
        expect(passedOn()).toEqual({ email: 'yan@example.com', otp: '123456' });
    });
    it('is not sent to a confirmed address', async () => {
        expect(await post(await signIn('zoe'), 'send-verification-otp')).toEqual({ status: 409, code: 'ALREADY_CONFIRMED' });
    });
    it('is sent five times a day at most, and stops for everyone before the email service does', async () => {
        const abe = await signIn('abe', { verified: false });
        const codes = [];
        for (let i = 0; i < 6; i++) codes.push((await post(abe, 'send-verification-otp')).status);
        expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
        vi.stubEnv('CODE_EMAILS_PER_DAY', '5');
        expect(await post(await signIn('bea', { verified: false }), 'send-verification-otp')).toEqual({ status: 429, code: 'NO_CODES_LEFT' });
        expect(neon).toHaveBeenCalledTimes(5);
    });
});
