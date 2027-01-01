/** Accounts and everything saved under them: the real app on a real Postgres engine. */
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import type { Server } from 'http';

vi.hoisted(() => {
    Object.assign(process.env, { VERCEL: '1', DATABASE_URL: 'postgres://stand-in@db.example/app', ADMIN_EMAIL: 'boss@example.com', STRIPE_SECRET_KEY: 'sk_test', STRIPE_WEBHOOK_SECRET: 'whsec' });
});
vi.mock('pg', async () => (await import('./neon')).pgDriver);
vi.mock('stripe', async () => ({ default: (await import('./stripe')).StandInStripe }));
vi.mock('../middleware/rateLimit', async (original) => {
    const pass = (_req: any, _res: any, next: any) => next();
    return { ...(await original<any>()), generalLimiter: pass, checkoutLimiter: pass };
});

import { signIn, sql, startApp, stop } from './neon';
import { payCheckout, payMonth, stripe } from './stripe';
import { refundTokens } from '../db/store';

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
    it('shows a changed name everywhere, also to a class', async () => {
        const eli = await signIn('eli');
        await call('GET', '/api/me', eli);
        await sql(`UPDATE neon_auth."user" SET name = 'Eli Marsh' WHERE email = 'eli@example.com'`);
        expect((await call('GET', '/api/me', eli)).body.displayName).toBe('Eli Marsh');
        expect((await sql('SELECT display_name FROM users WHERE email = $1', ['eli@example.com'])).rows[0].display_name).toBe('Eli Marsh');
    });
    it('knows who has a password and who only uses Google', async () => {
        const fay = await signIn('fay');
        const add = (provider: string, password: string | null) => sql(`INSERT INTO neon_auth.account ("userId", "providerId", password) SELECT id, $1, $2 FROM neon_auth."user" WHERE email = 'fay@example.com'`, [provider, password]);
        await add('google', null);
        expect((await call('GET', '/api/me', fay)).body.hasPassword).toBe(false);
        await add('credential', 'scrambled');
        expect((await call('GET', '/api/me', fay)).body.hasPassword).toBe(true);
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
    it('takes the kids mode format out of lists that already have it', async () => {
        const { SCHEMA } = await import('../db/schema');
        await sql(`INSERT INTO starting_formats (id, slug, title) VALUES ('format-kid-story', 'kid-story', 'Kid Story')`);
        await sql(`UPDATE story_goals SET related_formats = '["comic", "kid-story"]' WHERE id = 'goal-fluency'`);
        await sql(SCHEMA.slice(SCHEMA.indexOf('-- Kids mode is gone')));
        expect((await sql(`SELECT 1 FROM starting_formats WHERE slug = 'kid-story'`)).rowCount).toBe(0);
        expect((await sql(`SELECT related_formats FROM story_goals WHERE id = 'goal-fluency'`)).rows).toEqual([{ related_formats: ['comic'] }]);
        await sql(`UPDATE story_goals SET related_formats = '["bilingual-story"]' WHERE id = 'goal-fluency'`);
    });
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
    /** Every other company answers with this */
    const outside = (body: any, status = 200) => {
        const real = globalThis.fetch;
        vi.stubEnv('LEONARDO_API_KEY', 'leo'); vi.stubEnv('BFL_API_KEY', 'bfl');
        vi.stubGlobal('fetch', (url: any, init: any) => String(url).startsWith('http://127.0.0.1') ? real(url, init) : Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })));
    };
    afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

    it('keeps nothing sent to the old photo addresses, whoever sends it', async () => {
        const photo = { fileName: 'me.jpg', mimeType: 'image/jpeg', previewUrl: 'data:image/jpeg;base64,AAAA' };
        for (const who of [{}, ana]) {
            for (const path of ['/api/reference-images', '/api/assets/upload-url']) {
                expect((await call('POST', path, who, photo)).status, path).toBe(404);
            }
        }
        expect((await sql('SELECT 1 FROM reference_images')).rowCount).toBe(0);
    });
    it('for a Leonardo portrait needs an account, and costs its tokens once there is a portrait', async () => {
        const request = { desc: 'A sailor' };
        expect((await call('POST', '/api/leonardo/persona', {}, request)).status).toBe(401);
        const eve = await signIn('eve');
        const before = await balance(eve);
        expect((await call('POST', '/api/leonardo/persona', eve, request)).status).toBe(200);
        expect(await balance(eve)).toBe(before); // no key, so only a stand-in picture
        outside({ uploadInitImage: { url: 'https://up.example/', id: 'i' }, sdGenerationJob: { generationId: 'g' }, generations_by_pk: { status: 'COMPLETE', generated_images: [{ url: 'https://cdn.example/1.png' }] } });
        expect((await call('POST', '/api/leonardo/persona', eve, request)).status).toBe(200);
        expect(await balance(eve)).toBeLessThan(before);
    }, 10000);
    it('is refused at the addresses of the earlier Studio, which never asked about age', async () => {
        const photo = { base64: 'AAAA' };
        for (const [path, body] of [['/api/leonardo/persona', { referenceImage: 'AAAA' }], ...['ai', 'gemini'].flatMap(at => [[`/api/${at}/analyze-image`, { imageBase64: 'AAAA' }], [`/api/${at}/image`, { type: 'main', heroRef: photo }], [`/api/${at}/image`, { type: 'main', villainRef: photo }]])] as [string, any][]) {
            expect((await call('POST', path, {}, body)).status, path).toBe(401);
            const before = await balance(ana);
            expect((await call('POST', path, ana, body)).status, path).toBe(410);
            expect(await balance(ana)).toBe(before);
        }
    });
    it('gives the tokens back when a picture fails', async () => {
        const fay = await signIn('fay');
        const before = await balance(fay);
        outside({ error: 'down' }, 500);
        expect((await call('POST', '/api/leonardo/persona', fay, { desc: 'A sailor' })).status).toBe(500);
        const failed = await call('POST', '/api/ai/image', fay, { prompt: 'A fox', provider: 'bfl', containsMinors: false, aspectRatio: '1:1', references: [] });
        expect(failed.status).toBeGreaterThanOrEqual(500);
        expect(failed.body.refunded).toBe(true);
        expect((await call('POST', '/api/ai/image', fay, { type: 'cover', provider: 'leonardo' })).status).toBeGreaterThanOrEqual(500);
        expect(await balance(fay)).toBe(before);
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
    const from = (type: string, object: any) => call('POST', '/api/webhooks/stripe', { 'stripe-signature': 'signed' }, { id: 'evt', type, data: { object } });
    const tier = async (who: Record<string, string>) => (await call('GET', '/api/me', who)).body.tier;
    const plan = async (who: Record<string, string>) => (await call('GET', '/api/checkout/plan', who)).body;
    const checkout = async (who: Record<string, string>, item: string) => { const res = await call('POST', '/api/checkout', who, { item, price: 1 }); expect(res.status, JSON.stringify(res.body)).toBe(200); return stripe.last; };
    const planAtStripe = () => Object.values(stripe.subscriptions).at(-1)!;

    it('sells only what is on the list, at its price, to someone signed in', async () => {
        expect((await call('GET', '/api/checkout')).body).toEqual({ open: true });
        for (const item of ['constructor', 'Pro', undefined]) expect((await call('POST', '/api/checkout', ana, { item })).status).toBe(400);
        expect((await call('POST', '/api/checkout', {}, { item: 'starter' })).status).toBe(401);
        const session = await checkout(ana, 'pack_small');
        expect(session).toMatchObject({ mode: 'payment', success_url: expect.stringMatching(/^http:\/\/127\.0\.0\.1:\d+\/\?paid=\{CHECKOUT_SESSION_ID\}$/) });
        expect(stripe.prices[session.line_items[0].price]).toMatchObject({ unit_amount: 500, currency: 'usd', product: 'story_menu_pack_small' });
        expect(session.managed_payments).toEqual({ enabled: false });
        expect(stripe.prices[session.line_items[0].price].recurring).toBeUndefined();
        await checkout(ana, 'pack_small');
        expect(Object.values(stripe.prices)).toHaveLength(1);
        expect(Object.values(stripe.customers)).toHaveLength(1);
    });
    it('gives a pack once, to the payer only, and only when it is paid', async () => {
        const { id } = await checkout(ana, 'pack_small');
        expect((await call('POST', '/api/checkout/done', ana, { session: id })).body.paid).toBe(false);
        await from('checkout.session.completed', { id });
        expect(await balance(ana)).toBe(100);
        payCheckout(id);
        expect((await call('POST', '/api/checkout/done', ben, { session: id })).status).toBe(403);
        await Promise.all([from('checkout.session.async_payment_succeeded', { id }), call('POST', '/api/checkout/done', ana, { session: id })]);
        expect((await call('POST', '/api/checkout/done', ana, { session: id })).body).toEqual({ paid: true, name: 'Small pack', tokens: 350 });
        expect(await balance(ana)).toBe(450);
        expect(await tier(ana)).toBe('Free');
    });
    it('takes the tokens back after a refund, once, and never below zero', async () => {
        const session = Object.values(stripe.sessions).find(s => s.payment_status === 'paid')!;
        await from('charge.refunded', { refunded: false, payment_intent: session.payment_intent });
        expect(await balance(ana)).toBe(450);
        for (const type of ['charge.refunded', 'charge.dispute.created']) await from(type, { refunded: true, payment_intent: session.payment_intent });
        await from('checkout.session.completed', { id: session.id });
        expect(await balance(ana)).toBe(100);
    });
    it('a plan adds its tokens every paid month', async () => {
        const session = await checkout(ana, 'starter');
        expect(stripe.prices[session.line_items[0].price]).toMatchObject({ unit_amount: 900, recurring: { interval: 'month' } });
        const second = await checkout(ana, 'starter');
        expect(stripe.sessions[session.id].status).toBe('expired');
        payCheckout(second.id);
        await from('checkout.session.completed', { id: second.id });
        await from('invoice.paid', { id: second.invoice });
        expect([await balance(ana), await tier(ana)]).toEqual([900, 'Starter']);
        expect((await call('POST', '/api/checkout', ana, { item: 'creator' })).body.code).toBe('has_plan');
        const next = payMonth(planAtStripe());
        await from('invoice.paid', { id: next.id });
        await from('invoice.paid', { id: next.id });
        expect(await balance(ana)).toBe(1700);
        expect(await plan(ana)).toMatchObject({ plan: 'starter', status: 'active', endsAt: null, renewsAt: expect.any(Number) });
    });
    it('changing the plan charges it and starts a new month, unless the card is declined', async () => {
        stripe.declined = true;
        expect((await call('POST', '/api/checkout/change', ana, { item: 'creator' })).body.code).toBe('card');
        expect([await balance(ana), await tier(ana)]).toEqual([1700, 'Starter']);
        stripe.declined = false;
        expect((await call('POST', '/api/checkout/change', ana, { item: 'creator' })).body).toEqual({ paid: true, name: 'Creator', tokens: 2000 });
        await from('invoice.paid', { id: Object.keys(stripe.invoices).at(-1) });
        expect([await balance(ana), await tier(ana)]).toEqual([3700, 'Creator']);
        expect((await call('POST', '/api/checkout/change', ana, { item: 'creator' })).status).toBe(409);
        expect((await call('POST', '/api/checkout/change', ben, { item: 'creator' })).status).toBe(409);
    });
    it('cancelling keeps the plan until the month is over, and the tokens after it', async () => {
        expect((await call('POST', '/api/checkout/portal', ana)).body.url).toMatch(/^https/);
        expect(stripe.last.customer).toBe(planAtStripe().customer);
        const until = planAtStripe().items.data[0].current_period_end;
        planAtStripe().cancel_at = until;
        await from('customer.subscription.updated', { customer: planAtStripe().customer });
        expect(await plan(ana)).toMatchObject({ plan: 'creator', endsAt: until * 1000, renewsAt: null });
        expect(await tier(ana)).toBe('Creator');
        planAtStripe().status = 'canceled';
        await from('customer.subscription.deleted', { customer: planAtStripe().customer });
        expect(await plan(ana)).toEqual({ plan: null, hasReceipts: true });
        expect([await balance(ana), await tier(ana)]).toEqual([3700, 'Free']);
    });
    it('a card that keeps failing ends the plan, and deleting an account stops its plan', async () => {
        const dan = await signIn('dan');
        const session = await checkout(dan, 'studio');
        payCheckout(session.id);
        await from('checkout.session.completed', { id: session.id });
        const mine = planAtStripe();
        for (const [status, name] of [['past_due', 'Studio'], ['unpaid', 'Free'], ['active', 'Studio']]) {
            mine.status = status;
            await from('customer.subscription.updated', { customer: mine.customer });
            expect(await tier(dan)).toBe(name);
        }
        expect((await call('DELETE', '/api/admin/customers/dan@example.com', boss)).status).toBe(200);
        expect(mine.status).toBe('canceled');
    });
    it('people can delete their own account, which ends the plan and leaves nothing to sign in to', async () => {
        const gus = await signIn('gus'), hal = await signIn('hal');
        await call('GET', '/api/me', hal);
        payCheckout((await checkout(gus, 'creator')).id);
        await from('checkout.session.completed', { id: stripe.last.id });
        const mine = planAtStripe(), open = await checkout(gus, 'pack_small');
        await call('POST', '/api/characters', gus, { name: 'Pip', roleType: 'Hero' });
        const comic = (name: string) => sql(`INSERT INTO comics (id, owner_email, title, story) VALUES (gen_random_uuid(), $1, 'Reef', '{}')`, [`${name}@example.com`]);
        await comic('gus'); await comic('hal');
        await sql(`INSERT INTO ai_usage_logs (user_email, operation) VALUES ('gus@example.com', 'image')`);

        expect((await call('POST', '/api/user/delete', {}, { email: 'gus@example.com' })).status).toBe(401);
        expect((await call('POST', '/api/user/delete', { ...gus, Origin: 'https://elsewhere.example' }, { email: 'gus@example.com' })).status).toBe(401);
        for (const email of [undefined, '', 'hal@example.com']) expect((await call('POST', '/api/user/delete', gus, { email })).status).toBe(400);
        expect(mine.status).toBe('active');

        const done = await call('POST', '/api/user/delete', gus, { email: ' Gus@Example.com ' });
        expect(done.status).toBe(200);
        expect(done.headers.get('set-cookie')).toMatch(/session_token=;.*Max-Age=0/);
        expect([mine.status, open.status]).toEqual(['canceled', 'expired']);
        expect((await call('GET', '/api/me', gus)).status).toBe(401);
        const left = async (name: string) => (await sql(`SELECT (SELECT count(*) FROM users WHERE email = $1) + (SELECT count(*) FROM comics WHERE owner_email = $1) + (SELECT count(*) FROM neon_auth."user" WHERE email = $1) AS n`, [`${name}@example.com`])).rows[0].n;
        expect([Number(await left('gus')), Number(await left('hal'))]).toEqual([0, 3]);
        expect((await sql(`SELECT 1 FROM redeemed_payments WHERE email = 'gus@example.com'`)).rowCount).toBe(1);
        // The free tokens were already used once
        expect(await balance(await signIn('gus'))).toBe(0);
        expect((await call('GET', '/api/me', await signIn('gus'))).body.tokenBalance).toBe(0);
    });
    it('keeps the account when its plan cannot be ended', async () => {
        const ida = await signIn('ida');
        payCheckout((await checkout(ida, 'starter')).id);
        await from('checkout.session.completed', { id: stripe.last.id });
        vi.stubEnv('STRIPE_SECRET_KEY', '');
        const answer = await call('POST', '/api/user/delete', ida, { email: 'ida@example.com' });
        vi.unstubAllEnvs();
        expect(answer.status).toBe(502);
        expect(answer.body.error).toContain('was not deleted');
        expect((await call('GET', '/api/me', ida)).body.tier).toBe('Starter');
    });
    it('refuses a message that Stripe did not sign', async () => {
        expect((await call('POST', '/api/webhooks/stripe', { 'stripe-signature': 'no' }, { type: 'invoice.paid' })).status).toBe(400);
    });
    it('stays closed until Stripe can also report payments', async () => {
        vi.stubEnv('STRIPE_WEBHOOK_SECRET', '');
        expect((await call('GET', '/api/checkout')).body).toEqual({ open: false });
        expect((await call('POST', '/api/checkout', ana, { item: 'starter' })).status).toBe(503);
        vi.unstubAllEnvs();
    });
    it('gives tokens back', async () => {
        expect(await refundTokens('ANA@example.com', 5)).toBe(true);
        expect(await balance(ana)).toBe(3705);
        expect(await refundTokens('nobody@example.com', 5)).toBe(false);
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
    it('are the only place that lists the picture jobs of every account', async () => {
        await call('POST', '/api/image/generate-panel', ana, { projectId: 'p-ana', panelTitle: 'Secret reef' });
        const jobs = '/api/image/jobs?projectId=p-ana';
        for (const [who, status] of [[{}, 401], [ben, 403], [ana, 403]] as [any, number][]) expect((await call('GET', jobs, who)).status).toBe(status);
        expect((await call('GET', jobs, boss)).status).toBe(200);
        for (const list of ['panel-requests', 'cover-requests', 'assets']) for (const who of [{}, ana, boss]) {
            // The address is gone, so it answers like any unknown one: with the site's page, never a list
            expect(Array.isArray((await call('GET', `/api/image/${list}`, who)).body), list).toBe(false);
        }
    });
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
        if (path === 'plans') return expect((await call('DELETE', `/api/admin/plans/${id}`, boss)).status).toBe(200); // plans are not edited, only added and removed
        const changed = await call('PUT', `/api/admin/${path}/${id}`, boss, list.find((item: any) => String(item.id) === String(id)));
        expect(changed.status, JSON.stringify(changed.body)).toBe(200);
    });
    it('change balances and remove an account with everything in it', async () => {
        const path = '/api/admin/customers/ben@example.com';
        expect((await call('PUT', `${path}/tokens`, boss, { amount: 25 })).body.tokens).toBe(25);
        expect((await call('POST', `${path}/tokens`, boss, { amount: 10, action: 'set' })).body.tokens).toBe(10);
        expect((await call('PUT', path, boss, { tier: 'Gold' })).status).toBe(200);
        expect((await call('GET', '/api/me', ben)).body).toMatchObject({ tier: 'Gold', tokenBalance: 10 });
        expect((await call('DELETE', path, boss)).status).toBe(200);
        expect((await call('GET', '/api/me', ben)).status).toBe(401);
        expect((await call('DELETE', path, boss)).status).toBe(404);
    });
});
