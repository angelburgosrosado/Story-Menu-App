/** Daily totals, what gets written down when something breaks, and when it is emailed. */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import type { Server } from 'http';

vi.hoisted(() => { Object.assign(process.env, { VERCEL: '1', DATABASE_URL: 'postgresql://me:pw@ep-quiet-sea.us-east-2.aws.neon.tech/neondb', ADMIN_EMAIL: 'boss@example.com' }); });
vi.mock('pg', async () => (await import('./neon')).pgDriver);
vi.mock('../middleware/rateLimit', async (original) => {
    const pass = (_req: any, _res: any, next: any) => next();
    return { ...(await original<any>()), generalLimiter: pass, authLimiter: pass };
});
import * as database from '../db';
import { reportProblem, tidyPath, tidyText } from '../alerts';
import { signIn, sql, startApp, stop } from './neon';

let server: Server, call: Awaited<ReturnType<typeof startApp>>['call'], boss: Record<string, string>;
const emails: { subject: string; text: string; to: string[]; key: string }[] = [];
let resendWorks = true;
beforeAll(async () => {
    ({ server, call } = await startApp());
    boss = await signIn('boss');
    const real = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: any, init: any) => {
        if (String(url) !== 'https://api.resend.com/emails') return real(url, init);
        if (resendWorks) emails.push({ ...JSON.parse(init.body), key: init.headers['Idempotency-Key'] });
        return new Response('{}', { status: resendWorks ? 200 : 500 });
    });
}, 60000);
afterAll(async () => { vi.unstubAllGlobals(); await stop(server); });
beforeEach(async () => { await sql('DELETE FROM problems; DELETE FROM daily_counts;'); emails.length = 0; resendWorks = true; vi.stubEnv('RESEND_API_KEY', 're_test'); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const BROWSER = { 'User-Agent': 'Mozilla/5.0 (iPhone) Safari/604.1' };
const visit = (page: string, arrived: unknown, headers: Record<string, string> = BROWSER) => call('POST', '/api/visit', headers, { page, arrived });
const numbers = async (days = 7) => (await call('GET', `/api/admin/numbers?days=${days}`, boss)).body;
const problems = async () => (await sql('SELECT what, place, from_browser, times, emailed_at FROM problems ORDER BY id')).rows;

describe('the counts', () => {
    it('add up visits and opened pages, without robots, the owner, or pages that do not exist', async () => {
        await visit('home', true);
        await visit('pricing', false);
        await visit('home', true, { 'User-Agent': 'Googlebot/2.1' });
        await visit('home', true, { ...BROWSER, ...boss });
        await visit('page:home', true);
        expect((await visit('home', 'yes')).status).toBe(204);
        const { days, pages } = await numbers();
        expect(days).toHaveLength(7);
        expect(days.at(-1).visits).toBe(1);
        expect(pages).toEqual([{ page: 'home', views: 2 }, { page: 'pricing', views: 1 }]);
    });
    it('keep only totals', async () => {
        await visit('read', true);
        expect(Object.keys((await sql('SELECT * FROM daily_counts')).rows[0])).toEqual(['day', 'what', 'total']);
    });
    it('count accounts, drawn comics and payments that still stand, on the owner’s day', async () => {
        await sql(`INSERT INTO users (email) VALUES ('new@example.com')`);
        await sql(`INSERT INTO users (email, created_at) VALUES ('old@example.com', NOW() - INTERVAL '40 days')`);
        for (const id of ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222']) await sql(`INSERT INTO comics (id, owner_email, story) VALUES ($1, 'new@example.com', '{}')`, [id]);
        await sql(`INSERT INTO comic_files (comic_id, id, mime_type, bytes) VALUES ('11111111-1111-4111-8111-111111111111', 'a', 'image/png', 'x'), ('11111111-1111-4111-8111-111111111111', 'b', 'image/png', 'x'), ('22222222-2222-4222-8222-222222222222', 'c', 'audio/wav', 'x')`);
        await sql(`INSERT INTO redeemed_payments (payment_id, email, reversed_at) VALUES ('cs_1', 'new@example.com', NULL), ('cs_2', 'new@example.com', NOW())`);
        const before = (await numbers(90)).days;
        expect(before.at(-1)).toMatchObject({ comics: 1, purchases: 1 });
        expect(before.reduce((n: number, d: any) => n + d.signups, 0) - before.at(-1).signups).toBe(1);
        expect(before.at(-1).day).toBe(new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' }));
    });
    it('are only for an admin', async () => {
        expect((await call('GET', '/api/admin/numbers')).status).toBe(401);
        expect((await call('GET', '/api/admin/numbers', await signIn('nosy'))).status).toBe(403);
    });
});

describe('when something breaks', () => {
    const breakDown = () => vi.spyOn(database, 'getDbPool');
    it('writes a failed answer down once a day and emails it once', async () => {
        vi.stubEnv('STRIPE_WEBHOOK_SECRET', '');
        for (let i = 0; i < 3; i++) expect((await call('POST', '/api/webhooks/stripe', {}, {})).status).toBe(503);
        await vi.waitFor(async () => expect((await problems())[0]?.times).toBe(3));
        expect(await problems()).toMatchObject([{ what: 'Card payments are not set up yet', place: 'POST /api/webhooks/stripe', from_browser: false, times: 3 }]);
        expect(emails).toHaveLength(1);
        expect(emails[0]).toMatchObject({ to: ['admin@story.menu'], subject: 'Story.Menu problem: Card payments are not set up yet' });
        expect((await numbers()).problems[0]).toMatchObject({ emailed: true, times: 3 });
    });
    it('is not what an address that does not exist means', async () => {
        for (const path of ['/api/.env', '/api/config.js']) expect((await call('GET', path)).status).toBe(404);
        expect(await problems()).toEqual([]);
    });
    it('sends at most 5 emails a day, of which 2 for browsers', async () => {
        for (let i = 0; i < 4; i++) await call('POST', '/api/problem', BROWSER, { what: `TypeError: broken ${'abcd'[i]}`, page: '/', crashed: true });
        expect(emails).toHaveLength(2);
        await Promise.all([...'efghijk'].map(c => reportProblem({ what: `Broken ${c}`, where: 'here' })));
        expect(emails).toHaveLength(5);
        expect((await problems()).filter(p => p.emailed_at)).toHaveLength(5);
        expect(await problems()).toHaveLength(11);
    });
    it('cannot be hidden by a flood of made-up browser reports', async () => {
        await sql(`INSERT INTO problems (day, what, place, from_browser) SELECT (NOW() AT TIME ZONE 'UTC')::date, 'Junk ' || n, 'Page /', TRUE FROM generate_series(1, 200) n`);
        await call('POST', '/api/problem', BROWSER, { what: 'One more', page: '/', crashed: true });
        expect(await problems()).toHaveLength(200);
        await reportProblem({ what: 'Payments are down', where: 'here' });
        expect(emails.map(e => e.subject)).toEqual(['Story.Menu problem: Payments are down']);
        expect((await numbers()).problems[0].what).toBe('Payments are down');
    });
    it('emails one problem once, also when it happens many times at the same moment', async () => {
        await Promise.all(Array.from({ length: 8 }, () => reportProblem({ what: 'Broken', where: 'here' })));
        expect(emails).toHaveLength(1);
    });
    it('waits for the third time when it can happen by chance, and tries again when the email failed', async () => {
        const slow = () => reportProblem({ what: 'OpenAI took too long.', where: 'here', emailAfter: 3 });
        await slow(); await slow();
        expect(emails).toHaveLength(0);
        resendWorks = false; await slow();
        expect((await problems())[0].emailed_at).toBeNull();
        resendWorks = true; await slow();
        expect(emails).toHaveLength(1);
    });
    it('only writes it down when no email key is set', async () => {
        vi.stubEnv('RESEND_API_KEY', '');
        await reportProblem({ what: 'Broken', where: 'here' });
        expect(await problems()).toHaveLength(1);
        expect((await numbers()).alerts.on).toBe(false);
    });
    it('still emails when the database is down, under one name for the whole day', async () => {
        breakDown().mockReturnValue({ query: async () => { throw new Error('connect ECONNREFUSED'); } } as any);
        await reportProblem({ what: 'One', where: 'here' });
        await reportProblem({ what: 'Two', where: 'there' });
        expect(emails[0].subject).toContain('The database is not answering');
        expect(new Set(emails.map(e => e.key)).size).toBe(1);
    });
    it('leaves out addresses, ids and links', () => {
        expect(tidyText('No account for amy@example.com (cus_Q1w2E3r4T5y6) at https://x.test/a?b=c\n sk_live_51H8abcdefghijklmnop')).toBe('No account for [email] [id]) at [link] [id]'.replace('[id])', '([id])'));
        expect(tidyPath('/api/stories/shared/Ab3_dEfGhIjKlMnOpQrStUvWxYz012345/files/p1?x=1')).toBe('/api/stories/shared/:id/files/p1');
        expect(tidyPath('/read/abcdefghijklmnopqrstuvwxyzabcdef')).toBe('/read/:id');
    });
});
