/** 18 and over: the rule, and what the server lets an account do before and after the age check. */
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import express from 'express';
import type { Server } from 'http';

vi.hoisted(() => { Object.assign(process.env, { VERCEL: '1', DATABASE_URL: 'postgresql://me:pw@ep-quiet-sea.us-east-2.aws.neon.tech/neondb', ADMIN_EMAIL: 'boss@example.com' }); });
vi.mock('pg', async () => (await import('./neon')).pgDriver);
vi.mock('../middleware/rateLimit', async (original) => {
    const pass = (_req: any, _res: any, next: any) => next();
    return { ...(await original<any>()), generalLimiter: pass, authLimiter: pass, aiGenerationLimiter: pass, pictureCheckLimiter: pass };
});
import { isAdult } from '../ageRule';
import { createAuthProxy } from '../auth/proxy';
import { signIn, sql, startApp, stop } from './neon';

let server: Server, call: Awaited<ReturnType<typeof startApp>>['call'];
beforeAll(async () => { ({ server, call } = await startApp()); }, 60000);
afterAll(() => stop(server));

const ADULT = '1990-04-23', CHILD = `${new Date().getUTCFullYear() - 12}-01-01`;

describe('the rule', () => {
    const today = new Date('2027-01-01T18:00:00Z');
    it.each([['2009-01-01', true], ['2009-01-02', false], ['1990-04-23', true], ['2026-12-31', false], ['2008-02-29', true]])('%s: %s', (date, adult) => expect(isAdult(date, today)).toBe(adult));
    it.each(['2001-02-30', '2027-01-02', '1890-01-01', '1990-13-01', '90-04-23', '', undefined, 7, { $gt: '' }])('%j is not a birthday', date => expect(isAdult(date, today)).toBeNull());
});

describe('signing up', () => {
    it('sends nothing on for someone under 18 or without a date, and never passes the date on', async () => {
        const neon = vi.fn<typeof fetch>(async () => new Response('{"user":{}}', { headers: { 'Content-Type': 'application/json' } }));
        const proxy = await new Promise<Server>(resolve => { const s = express().use(express.json()).use('/api/auth', createAuthProxy(neon)).listen(0, '127.0.0.1', () => resolve(s)); });
        const signUp = async (birthDate?: string) => {
            const res = await fetch(`http://127.0.0.1:${(proxy.address() as any).port}/api/auth/sign-up/email`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'A', email: 'a@b.c', password: 'p', birthDate }) });
            return [res.status, (await res.json()).code];
        };
        expect(await signUp(CHILD)).toEqual([403, 'UNDER_18']);
        expect(await signUp()).toEqual([400, 'BIRTH_DATE']);
        expect(neon).not.toHaveBeenCalled();
        expect((await signUp(ADULT))[0]).toBe(200);
        expect(JSON.parse((neon.mock.calls[0] as any)[1].body)).toEqual({ name: 'A', email: 'a@b.c', password: 'p' });
        await stop(proxy);
    });
});

/** Every address that hands something to an AI service */
const AI = ['ai/read-photos', 'ai/suggest-cast', 'ai/storyboard', 'ai/story', 'ai/rewrite', 'ai/find-heads', ...['speech', 'persona', 'suggest', 'beat', 'analyze-image', 'image'].flatMap(name => [`ai/${name}`, `gemini/${name}`]),
    'leonardo/persona', 'image/generate-panel', 'image/generate-cover', 'image/generate-panel/async', 'narration/generate-audio', 'narration/generate-audio/async', 'translation/execute'];

describe('the server', () => {
    const age = async (who: Record<string, string>) => (await call('GET', '/api/me', who)).body.ageCheck;

    it('lets nobody use AI without an account', async () => {
        for (const path of AI) expect((await call('POST', `/api/${path}`, {}, { text: 'x' })).status, path).toBe(401);
    });
    it('asks an account from before, and opens everything once it is an adult', async () => {
        await sql(`INSERT INTO users (email, tokens) VALUES ('old@example.com', 50)`);
        const old = await signIn('old', { adult: false });
        expect(await age(old)).toBe('needed');
        for (const path of AI) expect((await call('POST', `/api/${path}`, old, { text: 'x' })).body.code, path).toBe('age_check');
        for (const path of ['/api/stories', '/api/projects', '/api/user/tokens']) expect((await call('GET', path, old)).status, path).toBe(403);
        expect((await call('POST', '/api/checkout', old, { item: 'starter' })).body.code).toBe('age_check');
        expect((await call('POST', '/api/user/age', old, { birthDate: '1990-02-31' })).status).toBe(400);
        expect(await age(old)).toBe('needed');

        expect((await call('POST', '/api/user/age', old, { birthDate: ADULT })).status).toBe(200);
        expect(await age(old)).toBe('ok');
        expect((await call('GET', '/api/stories', old)).status).toBe(200);
        expect((await call('GET', '/api/user/tokens', old)).body.tokens).toBe(50);
    });
    it('locks an account under 18 for good, but lets it take its things and go', async () => {
        const kit = await signIn('kit', { adult: false });
        expect((await call('POST', '/api/user/age', kit, { birthDate: CHILD })).body.code).toBe('under_18');
        expect((await call('POST', '/api/user/age', kit, { birthDate: ADULT })).status).toBe(403);
        expect(await age(kit)).toBe('under18');
        expect((await call('POST', '/api/ai/story', kit, {})).body.code).toBe('under_18');
        const kept = (await sql(`SELECT * FROM users WHERE email = 'kit@example.com'`)).rows[0];
        expect(JSON.stringify(kept)).not.toContain(CHILD);
        expect((await call('GET', '/api/user/export', kit)).status).toBe(200);
        expect((await call('POST', '/api/user/delete', kit, { email: 'kit@example.com' })).status).toBe(200);
    });
    it('asks again after an admin says the date was a mistake', async () => {
        const [lee, boss] = [await signIn('lee', { adult: false }), await signIn('boss')];
        await call('POST', '/api/user/age', lee, { birthDate: CHILD });
        expect((await call('GET', '/api/admin/customers', boss)).body.find((c: any) => c.email === 'lee@example.com').under18).toBe(true);
        expect((await call('POST', '/api/admin/customers/lee@example.com/ask-age', lee)).status).toBe(403);
        expect((await call('POST', '/api/admin/customers/lee@example.com/ask-age', boss)).status).toBe(200);
        expect(await age(lee)).toBe('needed');
    });
    it('takes a date from our own pages only', async () => {
        const mo = await signIn('mo', { adult: false });
        expect((await call('POST', '/api/user/age', { ...mo, Origin: 'https://elsewhere.example' }, { birthDate: ADULT })).status).toBe(401);
    });
});
