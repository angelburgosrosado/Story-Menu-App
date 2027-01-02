/** Adding, managing and blocking accounts, and what the admin pages say about token use: the real app on a real Postgres engine. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Server } from 'http';

vi.hoisted(() => {
    Object.assign(process.env, { VERCEL: '1', DATABASE_URL: 'postgres://stand-in@db.example/app', ADMIN_EMAIL: 'boss@example.com', RESEND_API_KEY: 're_test' });
});
vi.mock('pg', async () => (await import('./neon')).pgDriver);
vi.mock('../middleware/rateLimit', async (original) => {
    const pass = (_req: any, _res: any, next: any) => next();
    return { ...(await original<any>()), generalLimiter: pass };
});

import { signIn, sql, startApp, stop } from './neon';
import { refundTokens, spendTokens } from '../db/store';
import { kindOf } from '../usageKinds';

let server: Server, call: Awaited<ReturnType<typeof startApp>>['call'], boss: Record<string, string>;
const emails: { to: string[]; text: string }[] = [];
let resendWorks = true;
beforeAll(async () => {
    ({ server, call } = await startApp());
    boss = await signIn('boss');
    await call('GET', '/api/me', boss);
    const real = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: any, init: any) => {
        if (String(url) !== 'https://api.resend.com/emails') return real(url, init);
        if (resendWorks) emails.push(JSON.parse(init.body));
        return new Response('{}', { status: resendWorks ? 200 : 500 });
    });
}, 60000);
afterAll(async () => { vi.unstubAllGlobals(); await stop(server); });
beforeEach(() => { emails.length = 0; resendWorks = true; });

const join = async (name: string) => { const who = await signIn(name); await call('GET', '/api/me', who); return who; };
const add = (body: object, who = boss) => call('POST', '/api/admin/customers', who, body);
const admin = (method: string, name: string, what = '', body?: object, who = boss) => call(method, `/api/admin/customers/${name}@example.com${what}`, who, body);

describe('adding someone', () => {
    it('waits for their date of birth and the emailed code, and then gives everything', async () => {
        const made = await add({ email: ' New@Example.com', name: 'Nia', plan: 'starter', months: 3, tokens: 50, notes: 'From the fair', invite: true });
        expect(made.status).toBe(201);
        expect(emails).toHaveLength(1);
        expect(emails[0].to).toEqual(['new@example.com']);
        expect(emails[0].text).toMatch(/850 tokens[\s\S]*aged 18 and over/);
        expect((await admin('GET', 'new')).body).toMatchObject({ displayName: 'Nia', signedUp: false, tokens: 850, givenPlan: 'starter', notes: 'From the fair' });

        // Someone who signs up with the address but cannot show that it is theirs gets nothing from it
        const nia = await signIn('new', { verified: false, adult: false });
        expect((await call('GET', '/api/me', nia)).body).toMatchObject({ ageCheck: 'needed', freeTokensWaiting: true });
        expect((await call('POST', '/api/ai/story', nia, {})).body.code).toBe('age_check');
        expect(await spendTokens('new@example.com', 5)).toBe(false);

        await signIn('new');
        expect((await call('GET', '/api/me', nia)).body).toMatchObject({ tier: 'Starter', tokenBalance: 950, freeTokensWaiting: false });
        expect(await spendTokens('new@example.com', 5)).toBe(true);
        expect((await admin('POST', 'new', '/invite', {})).status).toBe(409);
    });
    it('refuses addresses that are taken or wrong, and anyone who is not an admin', async () => {
        const ana = await join('ana');
        expect((await add({ email: 'ANA@example.com', notes: 'changed' })).status).toBe(409);
        for (const body of [{}, { email: 'nope' }, { email: 'a@b.co, c@d.co' }, { email: 'x@example.com', tokens: -1 }, { email: 'x@example.com', tokens: 1.5 }, { email: 'x@example.com', plan: 'Gold' }, { email: 'x@example.com', plan: 'starter', months: 0 }]) expect((await add(body)).status).toBe(400);
        expect((await add({ email: 'x@example.com' }, ana)).status).toBe(403);
        for (const [method, what, body] of [['GET', ''], ['PUT', '', {}], ['POST', '/block', { blocked: true }], ['POST', '/admin', { admin: true }], ['POST', '/invite', {}]] as const) expect((await admin(method, 'ana', what, body, ana)).status).toBe(403);
        for (const path of ['usage', 'overview']) expect((await call('GET', `/api/admin/${path}`, ana)).status).toBe(403);
        expect((await sql(`SELECT 1 FROM users WHERE email = 'x@example.com'`)).rowCount).toBe(0);
    });
    it('says so when the invitation was not sent, and can send it later', async () => {
        resendWorks = false;
        expect((await add({ email: 'late@example.com', invite: true })).body.message).toMatch(/was added.*could not be sent/);
        expect((await admin('POST', 'late', '/invite', {})).status).toBe(503);
        resendWorks = true;
        expect((await admin('POST', 'late', '/invite', {})).status).toBe(200);
        expect((await admin('GET', 'late', '/history')).body.map((h: any) => h.action)).toEqual(['invited', 'account_added']);
    });
});

describe('managing an account', () => {
    it('keeps notes, which are part of the copy the person can ask for', async () => {
        const bea = await join('bea');
        await admin('PUT', 'bea', '', { phone: '1', company: 'Reef', notes: 'Likes ink' });
        expect((await admin('GET', 'bea')).body).toMatchObject({ phone: '1', company: 'Reef', notes: 'Likes ink', stories: 0, purchases: [] });
        expect((await call('GET', '/api/user/export', bea)).body.collections.user[0].internal_notes).toBe('Likes ink');
        expect((await admin('GET', 'nobody')).status).toBe(404);
    });
    it('blocks at once and everywhere, and can be undone', async () => {
        const cal = await join('cal');
        expect((await admin('POST', 'cal', '/block', { blocked: true })).status).toBe(200);
        expect((await call('GET', '/api/me', cal)).status).toBe(401);
        expect((await call('GET', '/api/me', await signIn('cal'))).status).toBe(401);
        expect((await admin('GET', 'cal')).body.blocked).toBe(true);
        expect((await admin('POST', 'cal', '/admin', { admin: true })).status).toBe(409);
        await admin('POST', 'cal', '/block', { blocked: false });
        expect((await call('GET', '/api/me', await signIn('cal'))).status).toBe(200);
    });
    it('gives and takes admin rights, but never locks the last way in', async () => {
        const dee = await join('dee');
        await admin('POST', 'dee', '/admin', { admin: true });
        expect((await admin('GET', 'dee', '', undefined, dee)).body.admin).toBe(true);
        expect((await admin('POST', 'dee', '/admin', { admin: false }, dee)).status).toBe(409);
        expect((await admin('POST', 'dee', '/block', { blocked: true })).status).toBe(409);
        for (const [what, body] of [['/admin', { admin: false }], ['/block', { blocked: true }]] as const) expect((await admin('POST', 'boss', what, body, dee)).status).toBe(409);
        expect((await admin('DELETE', 'boss')).status).toBe(409);
        await admin('POST', 'dee', '/admin', { admin: false });
        expect((await admin('GET', 'dee', '', undefined, dee)).status).toBe(403);
    });
});

describe('token use', () => {
    it('is written down for each job, without what was given back, and survives a deleted account', async () => {
        const eve = await join('eve');
        const before = (await call('GET', '/api/admin/usage?days=7', boss)).body;
        const sum = (answer: any, key: string) => answer.days.reduce((n: number, d: any) => n + d[key], 0);
        await spendTokens('eve@example.com', 10, false, '/api/ai/story');
        await spendTokens('eve@example.com', 5, false, '/api/ai/image');
        await refundTokens('eve@example.com', 5, '/api/ai/image');
        expect(await spendTokens('eve@example.com', 5000, false, '/api/ai/image')).toBe(false);
        await sql(`INSERT INTO ai_usage_logs (user_email, operation, model, cost_usd) VALUES ('Eve@example.com', '/api/ai/story', 'writer', 0.02), ('eve@example.com', '/api/ai/story', 'writer', 0.5)`);
        await sql(`UPDATE ai_usage_logs SET created_at = NOW() - INTERVAL '20 days' WHERE cost_usd = 0.5`);

        const week = (await call('GET', '/api/admin/usage?days=7', boss)).body;
        expect(week.days).toHaveLength(7);
        expect([sum(week, 'tokens') - sum(before, 'tokens'), sum(week, 'requests') - sum(before, 'requests')]).toEqual([10, 1]);
        expect(week.people.find((p: any) => p.email === 'eve@example.com')).toMatchObject({ tokens: 10, requests: 1, cost: 0.02, balance: 90 });
        expect(week.recent[0]).toMatchObject({ email: 'eve@example.com', tokens: -5, kind: 'Drawings' });
        expect(week.models).toEqual([{ model: 'writer', requests: 1, cost: 0.02 }]);

        const one = (await admin('GET', 'eve')).body;
        expect(one).toMatchObject({ used30: 10, tokens: 90 });
        expect(one.usage.kinds).toEqual([{ kind: 'Writing', tokens: 10, requests: 2, cost: 0.52 }, { kind: 'Drawings', tokens: 0, requests: 0, cost: 0 }]);
        expect((await call('GET', '/api/user/export', eve)).body.collections.token_log).toHaveLength(3);

        await admin('DELETE', 'eve');
        const after = (await call('GET', '/api/admin/usage?days=7', boss)).body;
        expect(sum(after, 'tokens')).toBe(sum(week, 'tokens'));
        expect(JSON.stringify(after)).not.toContain('eve@');
        expect(after.people.find((p: any) => p.email === null).tokens).toBe(10);
    });
    it('is on the overview with the accounts', async () => {
        const { body } = await call('GET', '/api/admin/overview', boss);
        expect(body).toMatchObject({ accounts: (await sql('SELECT 1 FROM users')).rowCount, paying: 0, given: 1 });
        expect(body.days).toHaveLength(30);
        expect(body.newest.length).toBeGreaterThan(2);
        expect(body.changes[0]).toHaveProperty('email');
    });
    it('has a name for every job the app charges for', async () => {
        const { readFileSync } = await import('fs');
        const code = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
        const jobs = [...code.matchAll(/app\.post\((?:aiPaths\('([\w-]+)'\)|'(\/api\/(?:ai|leonardo|image|narration|translation)\/[\w/-]+)')/g)].map(m => m[1] || m[2]);
        expect(jobs.length).toBeGreaterThan(12);
        for (const job of jobs) expect(kindOf(job), job).not.toBe('Other');
    });
});
