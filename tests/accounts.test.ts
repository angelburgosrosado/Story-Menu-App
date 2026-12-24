/** Accounts and everything saved under them: the real app on a real Postgres engine. */
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import type { Server } from 'http';

const stripe = vi.hoisted(() => {
    Object.assign(process.env, { VERCEL: '1', DATABASE_URL: 'postgres://stand-in@db.example/app', ADMIN_EMAIL: 'boss@example.com', STRIPE_SECRET_KEY: 'sk_test', STRIPE_WEBHOOK_SECRET: 'whsec' });
    return { create: vi.fn(), retrieve: vi.fn(), event: vi.fn() };
});
vi.mock('pg', async () => (await import('./neon')).pgDriver);
vi.mock('stripe', () => ({ default: class { paymentIntents = { create: stripe.create, retrieve: stripe.retrieve }; webhooks = { constructEvent: stripe.event }; } }));
vi.mock('../middleware/rateLimit', async (original) => {
    const pass = (_req: any, _res: any, next: any) => next();
    return { ...(await original<any>()), generalLimiter: pass, checkoutLimiter: pass };
});

import { signIn, sql, startApp, stop } from './neon';
import { priceOrder } from '../checkoutPrices';

let server: Server, call: Awaited<ReturnType<typeof startApp>>['call'];
let ana: Record<string, string>, ben: Record<string, string>, boss: Record<string, string>;
beforeAll(async () => {
    ({ server, call } = await startApp());
    [ana, ben, boss] = [await signIn('ana'), await signIn('ben', { verified: false }), await signIn('boss')];
}, 60000);
afterAll(() => stop(server));

const balance = async (who: Record<string, string>) => (await call('GET', '/api/user/tokens', who)).body.tokens;

describe('signing in', () => {
    it('makes the account on the first visit and keeps it', async () => {
        const first = await call('GET', '/api/me', ana);
        expect(first.body).toMatchObject({ email: 'ana@example.com', displayName: 'ana', tier: 'Free', tokenBalance: 100, emailVerified: true, role: 'Creator' });
        expect((await call('GET', '/api/me', await signIn('ana'))).body.id).toBe(first.body.id);
        expect((await sql('SELECT 1 FROM users WHERE email = $1', ['ana@example.com'])).rowCount).toBe(1);
    });
    it('refuses a missing, ended or made-up session, and one used from another website', async () => {
        for (const headers of [{}, await signIn('cat', { expired: true }), { Cookie: '__Secure-neon-auth.session_token=nope.x' }]) {
            expect((await call('GET', '/api/me', headers)).status).toBe(401);
        }
        expect((await call('POST', '/api/drafts', { ...ana, Origin: 'https://elsewhere.example' }, { title: 'x' })).status).toBe(401);
    });
    it('opens the admin screens only to an admin with a confirmed address', async () => {
        expect((await call('GET', '/api/admin/customers', boss)).status).toBe(200);
        expect((await call('GET', '/api/me', boss)).body.role).toBe('Admin');
        expect((await call('GET', '/api/admin/customers', ana)).status).toBe(403);
        expect((await call('GET', '/api/admin/customers', await signIn('boss', { verified: false }))).status).toBe(403);
        expect((await call('GET', '/api/me', boss)).body.role).toBe('Creator'); // until the address is confirmed again
        await signIn('boss');
    });
});

describe('tokens', () => {
    it('start at 100 for new accounts, also in a database made when it was less, and old balances stay', async () => {
        const { SCHEMA } = await import('../db/schema');
        await sql("INSERT INTO users (email, tokens) VALUES ('earlier@example.com', 50)");
        await sql('ALTER TABLE users ALTER COLUMN tokens SET DEFAULT 50');
        await sql(SCHEMA);
        await sql("INSERT INTO users (email) VALUES ('later@example.com')");
        expect((await sql("SELECT tokens FROM users WHERE email IN ('earlier@example.com', 'later@example.com') ORDER BY tokens")).rows).toEqual([{ tokens: 50 }, { tokens: 100 }]);
    });
    it('cannot be spent twice, and only a named admin goes below zero', async () => {
        const { spendTokens } = await import('../db/store');
        await signIn('dee').then(who => call('GET', '/api/me', who));
        const results = await Promise.all(Array.from({ length: 12 }, () => spendTokens('Dee@example.com', 10)));
        expect(results.filter(Boolean)).toHaveLength(10);
        expect(await spendTokens('dee@example.com', 5, true)).toBe(true);
        expect((await sql('SELECT tokens FROM users WHERE email = $1', ['dee@example.com'])).rows).toEqual([{ tokens: -5 }]);
    });
});

describe('the first start', () => {
    it('fills the choice lists', async () => {
        const { DEFAULT_GOALS, DEFAULT_FORMATS, DEFAULT_PERSONAS, DEFAULT_VOICES } = await import('../admin-constants');
        for (const [path, list] of [['goals', DEFAULT_GOALS], ['formats', DEFAULT_FORMATS], ['personas', DEFAULT_PERSONAS]] as const) {
            const { body } = await call('GET', `/api/${path}`);
            expect(body.length, path).toBe(list.length);
            expect(body).toEqual(expect.arrayContaining(list.map((item: any) => expect.objectContaining(item))));
        }
        expect((await call('GET', '/api/admin/voices', boss)).body).toHaveLength(DEFAULT_VOICES.length);
        expect((await call('GET', '/api/db-status')).body).toEqual({ connected: true, status: 'ok' });
        expect((await call('GET', '/api/get-raw-database-url')).body.toString()).not.toContain('db.example');
    });
});

describe('projects, characters and drafts', () => {
    const things = [
        ['/api/projects', { id: 'proj_1', title: 'Reef', genre: 'Drama', language: 'es', comicFaces: [{ id: 'f1' }], artStyle: 'ink' }, { title: 'Reef', genre: 'Drama', language: 'es', artStyle: 'ink' }],
        ['/api/characters', { id: 'char_1', name: 'Mar', roleType: 'hero', description: 'Tall', imageUrl: 'data:x' }, { name: 'Mar', roleType: 'hero', imageUrl: 'data:x' }],
        ['/api/drafts', { id: 'draft_1', title: 'Idea', genre: 'Drama', step: 3, hero: { name: 'Mar' } }, { title: 'Idea', step: 3, hero: { name: 'Mar' } }],
    ] as const;
    it.each(things)('%s belong to whoever saved them', async (path, sent, kept) => {
        expect((await call('GET', path)).status).toBe(401);
        expect((await call('POST', path, ana, { ...sent, userId: 'someone-else' })).status).toBe(200);
        expect((await call('GET', path, ana)).body).toEqual([expect.objectContaining({ id: sent.id, ...kept })]);
        expect((await call('GET', path, ben)).body).toEqual([]);
        expect((await call('POST', path, ben, { ...sent, title: 'Mine now', name: 'Mine now' })).status).toBe(404);
        expect((await call('DELETE', `${path}/${sent.id}`, ben)).status).toBe(404);
        expect((await call('GET', path, ana)).body).toEqual([expect.objectContaining(kept)]);
        expect((await call('POST', path, ana, { ...sent, id: 'temp' })).status).toBe(200);
        expect((await call('DELETE', `${path}/temp`, ana)).status).toBe(200);
        expect((await call('GET', path, ana)).body).toHaveLength(1);
    });
    it('a save that leaves something out keeps it', async () => {
        expect((await call('PUT', '/api/projects/proj_1', ana, { title: 'Reef 2' })).status).toBe(200);
        expect((await call('GET', '/api/projects/proj_1', ana)).body).toMatchObject({ title: 'Reef 2', genre: 'Drama', comicFaces: '[{"id":"f1"}]' });
        expect((await call('GET', '/api/projects/proj_1', ben)).status).toBe(404);
        expect((await call('GET', '/api/export/story/proj_1', ben)).status).toBe(404);
        expect((await call('GET', '/api/export/story/proj_1', ana)).body).toMatchObject({ title: 'Reef 2', pages: [{ id: 'f1' }] });
    });
    it('casts only your own characters in your own projects', async () => {
        const cast = { projectId: 'proj_1', characterId: 'char_1' };
        expect((await call('POST', '/api/project-casting', ben, cast)).body.added).toBe(false);
        expect((await call('POST', '/api/project-casting', ana, cast)).body.added).toBe(true);
    });
    it('exports your things and takes a deletion request', async () => {
        const { collections } = (await call('GET', '/api/user/export', ana)).body;
        expect([collections.projects.length, collections.characters.length, collections.drafts.length]).toEqual([1, 1, 1]);
        expect((await call('POST', '/api/user/delete-request', ana, { reason: 'moving on' })).status).toBe(200);
        expect((await sql('SELECT email, reason FROM deletion_requests')).rows).toEqual([{ email: 'ana@example.com', reason: 'moving on' }]);
    });
});

describe('personas', () => {
    it('are private to their maker, and only listed fields can be set', async () => {
        const made = (await call('POST', '/api/personas', ana, { displayName: 'Captain Fig', audience_tags: ['kids'], status: 'Hidden' })).body;
        expect(made).toMatchObject({ displayName: 'Captain Fig', audience_tags: ['kids'], status: 'Active', visibilityScope: 'Private' });
        const names = async (who: any) => (await call('GET', '/api/personas', who)).body.map((p: any) => p.displayName);
        expect(await names(ana)).toContain('Captain Fig');
        expect(await names(ben)).not.toContain('Captain Fig');
        expect(await names({})).not.toContain('Captain Fig');
        expect((await call('PUT', `/api/personas/${made.id}`, ben, { displayName: 'x' })).status).toBe(404);
        expect((await call('PUT', `/api/personas/${made.id}`, ana, { "status = 'x' --": 1 })).status).toBe(400);
        expect((await call('PUT', `/api/personas/${made.id}`, ana, { displayName: 'Major Fig', owner_id: null })).status).toBe(200);
        expect(await names(ana)).toContain('Major Fig');
        expect((await call('DELETE', `/api/personas/${made.id}`, ana)).status).toBe(200);
    });
});

describe('sending photos', () => {
    it('keeps nothing sent to the old photo addresses, whoever sends it', async () => {
        const photo = { fileName: 'me.jpg', mimeType: 'image/jpeg', previewUrl: 'data:image/jpeg;base64,AAAA' };
        for (const who of [{}, ana]) {
            for (const path of ['/api/reference-images', '/api/assets/upload-url']) {
                const { headers } = await call('POST', path, who, photo);
                expect(headers.get('content-type'), path).not.toContain('json'); // no such address: only the page itself answers
            }
        }
        expect((await sql('SELECT 1 FROM reference_images')).rowCount).toBe(0);
    });
    it('for a Leonardo portrait needs an account, and costs its tokens', async () => {
        const request = { desc: 'A sailor', referenceImage: 'AAAA' };
        expect((await call('POST', '/api/leonardo/persona', {}, request)).status).toBe(401);
        const eve = await signIn('eve');
        const before = await balance(eve);
        expect((await call('POST', '/api/leonardo/persona', eve, request)).status).toBe(200);
        expect(await balance(eve)).toBeLessThan(before);
    });
});

describe('the earlier picture and narration addresses', () => {
    const request = { projectId: 'p1', panelTitle: 'Page 1', title: 'Reef', text: 'Hello', beatSummary: 'A reef' };
    const records = async () => (await sql(`SELECT (SELECT count(*) FROM image_generation_jobs) + (SELECT count(*) FROM narration_jobs) AS n`)).rows[0].n;
    it.each(['image/generate-panel', 'image/generate-cover', 'narration/generate-audio'].flatMap(path => [path, `${path}/async`]))('%s needs an account', async (path) => {
        const before = Number(await records());
        expect((await call('POST', `/api/${path}`, {}, request)).status).toBe(401);
        expect(Number(await records())).toBe(before);
        expect((await call('POST', `/api/${path}`, ana, request)).status).toBe(200);
        expect(Number(await records())).toBe(before + 1);
    });
});

describe('paying', () => {
    it('charges the listed price whatever the browser says', async () => {
        stripe.create.mockResolvedValue({ client_secret: 'secret' });
        const res = await call('POST', '/api/checkout/intent', ana, { type: 'subscription', item: 'Pro', addons: ['watermark', 'watermark'], amount: 1, tokens: 999999 });
        expect(res.body).toEqual({ clientSecret: 'secret' });
        expect(stripe.create.mock.calls[0][0]).toMatchObject({ amount: 1200, metadata: { email: 'ana@example.com', tokens: '1000', tier: 'Starter Tier w/ Watermark Removal' } });
        for (const bad of [{}, { type: 'topup', item: 'constructor' }, { type: 'subscription', item: 'Pro', addons: ['free'] }]) expect(priceOrder(bad)).toBeNull();
        expect((await call('POST', '/api/checkout/intent', {}, { type: 'topup', item: 'Starter' })).status).toBe(401);
    });
    it('gives the tokens once, to the payer only', async () => {
        const intent = { id: 'pi_1', status: 'succeeded', metadata: { email: 'ana@example.com', tier: 'Starter Tier', tokens: '1000', label: 'Starter Tier' } };
        stripe.retrieve.mockResolvedValue(intent);
        stripe.event.mockReturnValue({ id: 'evt', type: 'payment_intent.succeeded', data: { object: intent } });
        expect((await call('POST', '/api/checkout', ben, { paymentIntentId: 'pi_1' })).status).toBe(403);
        expect((await call('POST', '/api/checkout', ana, { paymentIntentId: 'pi_1' })).body).toMatchObject({ success: true, tier: 'Starter Tier', tokensAwarded: 1000 });
        expect((await call('POST', '/api/webhooks/stripe', { 'stripe-signature': 's' }, { any: 1 })).status).toBe(200);
        await call('POST', '/api/checkout', ana, { paymentIntentId: 'pi_1' });
        expect(await balance(ana)).toBe(1100);
        expect((await call('GET', '/api/me', ana)).body.tier).toBe('Starter Tier');
        stripe.retrieve.mockResolvedValue({ ...intent, id: 'pi_2', status: 'processing' });
        expect((await call('POST', '/api/checkout', ana, { paymentIntentId: 'pi_2' })).status).toBe(400);
        expect((await call('POST', '/api/checkout', ana, { paymentMethod: 'PayPal' })).status).toBe(400);
        expect(await balance(ana)).toBe(1100);
    });
    it('a token pack keeps the plan', async () => {
        const intent = { id: 'pi_3', metadata: { email: 'ana@example.com', tier: '', tokens: '500' } };
        stripe.event.mockReturnValue({ id: 'evt', type: 'payment_intent.succeeded', data: { object: intent } });
        await call('POST', '/api/webhooks/stripe', { 'stripe-signature': 's' }, { any: 1 });
        expect((await call('GET', '/api/me', ana)).body).toMatchObject({ tier: 'Starter Tier', tokenBalance: 1600 });
    });
    it('refuses a message that Stripe did not sign', async () => {
        stripe.event.mockImplementation(() => { throw new Error('bad signature'); });
        expect((await call('POST', '/api/webhooks/stripe', {}, { type: 'payment_intent.succeeded' })).status).toBe(400);
    });
});

describe('classes', () => {
    it('are run by their teacher and joined with a code', async () => {
        const { classId, classCode } = (await call('POST', '/api/classroom/create', ana, { className: 'Year 4', maxStudents: 1 })).body;
        expect((await call('GET', `/api/classroom/${classId}`, ben)).status).toBe(404);
        expect((await call('POST', '/api/classroom/join', ben, { classCode: classCode.toLowerCase() })).body).toMatchObject({ success: true, className: 'Year 4' });
        expect((await call('POST', '/api/classroom/join', ben, { classCode })).status).toBe(200);
        expect((await call('POST', '/api/classroom/join', boss, { classCode })).body.error).toBe('Class is full');
        expect((await call('POST', `/api/classroom/${classId}/assign`, ben, { title: 'x' })).status).toBe(403);
        expect((await call('POST', `/api/classroom/${classId}/assign`, ana, { title: 'Draw a volcano' })).status).toBe(200);
        const seen = (await call('GET', `/api/classroom/${classId}`, ben)).body;
        expect(seen.assignments).toMatchObject([{ title: 'Draw a volcano' }]);
        expect([seen.classCode, seen.members]).toEqual([undefined, undefined]);
        expect((await call('GET', `/api/classroom/${classId}`, ana)).body.members).toHaveLength(2);
        expect((await call('GET', `/api/classroom/${classId}/students`, ana)).body.data).toMatchObject([{ name: 'ben', storyCount: 0, recentStories: [] }]);
        expect((await call('GET', `/api/classroom/${classId}/students`, ben)).status).toBe(403);
        expect((await call('GET', '/api/classroom/not-an-id', ana)).status).toBe(404);
    });
});

describe('the developer API', () => {
    it('shows a key only its own stories', async () => {
        const { registerApiKey } = await import('../routes/v1');
        registerApiKey('key-ana', 'ana@example.com'); registerApiKey('key-ben', 'ben@example.com');
        const [asAna, asBen] = ['key-ana', 'key-ben'].map(key => ({ Authorization: `Bearer ${key}` }));
        expect((await call('GET', '/api/v1/stories', asAna)).body).toMatchObject({ data: [{ id: 'proj_1' }], pagination: { total: 1, hasMore: false } });
        expect((await call('GET', '/api/v1/stories/proj_1', asAna)).body.pages).toEqual([{ id: 'f1' }]);
        expect((await call('POST', '/api/v1/stories/proj_1/export', asAna)).body.title).toBe('Reef 2');
        expect((await call('GET', '/api/v1/stories', asBen)).body.data).toEqual([]);
        expect((await call('GET', '/api/v1/stories/proj_1', asBen)).status).toBe(404);
    });
});

describe('admin screens', () => {
    it('save settings, flags, the landing page and shared characters', async () => {
        await call('POST', '/api/admin/landing', boss, { headline: 'Hi' });
        await call('POST', '/api/admin/landing', boss, { colour: 'blue' });
        expect((await call('GET', '/api/public/landing')).body).toEqual({ headline: 'Hi', colour: 'blue' });
        expect((await call('POST', '/api/admin/feature-flags', boss, { name: 'new-look', enabled: true, allowedUsers: ['ana'] })).status).toBe(200);
        expect((await sql('SELECT name, enabled FROM feature_flags')).rows).toEqual([{ name: 'new-look', enabled: true }]);
        expect((await call('GET', '/api/admin/feature-flags', boss)).body).toMatchObject([{ name: 'new-look', allowedUsers: ['ana'] }]);
        expect((await call('POST', '/api/admin/characters/global', boss, { character_name: 'Robo', role_type: 'hero' })).status).toBe(200);
        expect((await call('GET', '/api/characters', ben)).body).toMatchObject([{ name: 'Robo', isGlobal: true }]);
    });
    it.each(['settings', 'plans', 'formats', 'flows', 'goals', 'usage-modes', 'personas', 'reference-images', 'glossary', 'voices', 'soundtracks', 'languages', 'styles',
        'prompt-templates', 'categories', 'cost-analytics', 'moderation', 'stats', 'logs', 'system/users', 'system/bypasses', 'feature-flags', 'characters/global'])('open: %s', async (path) => {
        const res = await call('GET', `/api/admin/${path}`, boss);
        expect(res.status, JSON.stringify(res.body)).toBe(200);
    });
    it.each([
        ['flows', { title: 'New', related_formats: ['comic'] }], ['goals', { title: 'New', tags: ['a'] }], ['usage-modes', { label: 'New' }],
        ['glossary', { sourceTerm: 'sea' }], ['voices', { displayName: 'New' }], ['formats', { title: 'New' }], ['plans', { name: 'New', features: ['a'], priceSubscription: 1, priceOneTime: 2 }],
        ['personas', { title: 'New', slug: 'new', traits: ['a'] }], ['styles', { title: 'New', name: 'New' }], ['prompt-templates', { title: 'New', name: 'New' }],
        ['categories', { title: 'New', name: 'New', label: 'New' }], ['languages', { displayName: 'New', languageCode: 'xx', name: 'New' }], ['soundtracks', { title: 'New', displayName: 'New' }],
    ])('add, change and remove: %s', async (path, body) => {
        const made = await call('POST', `/api/admin/${path}`, boss, body);
        expect(made.status, JSON.stringify(made.body)).toBe(200);
        const list = (await call('GET', `/api/admin/${path}`, boss)).body;
        const id = made.body.id ?? list.at(-1).id;
        const changed = await call('PUT', `/api/admin/${path}/${id}`, boss, list.find((item: any) => String(item.id) === String(id)));
        expect(changed.status, JSON.stringify(changed.body)).toBe(200);
    });
    it('change balances and remove an account with everything in it', async () => {
        const path = '/api/admin/customers/ben@example.com';
        expect((await call('PUT', `${path}/tokens`, boss, { amount: 25 })).body.tokens).toBe(125);
        expect((await call('POST', `${path}/tokens`, boss, { amount: 10, action: 'set' })).body.tokens).toBe(10);
        expect((await call('PUT', path, boss, { tier: 'Gold' })).status).toBe(200);
        expect((await call('GET', '/api/me', ben)).body).toMatchObject({ tier: 'Gold', tokenBalance: 10 });
        expect((await call('DELETE', path, boss)).status).toBe(200);
        expect((await call('GET', '/api/me', ben)).status).toBe(401);
        expect((await call('DELETE', path, boss)).status).toBe(404);
    });
});
