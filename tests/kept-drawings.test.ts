/** Drawings wait on the server until the browser that asked has them. Runs the real server app on a real Postgres engine, with a stand-in for the drawing company. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Server } from 'http';

vi.hoisted(() => { Object.assign(process.env, { VERCEL: '1', DATABASE_URL: 'postgres://stand-in@db.example/app' }); });
vi.mock('pg', async () => (await import('./neon')).pgDriver);
vi.mock('../middleware/rateLimit', async (original) => {
    const pass = (_req: any, _res: any, next: any) => next();
    return { ...(await original<any>()), generalLimiter: pass, aiGenerationLimiter: pass };
});
import { signIn, sql, startApp, stop } from './neon';

let server: Server, base = '', call: Awaited<ReturnType<typeof startApp>>['call'];
let ana: Record<string, string>, ben: Record<string, string>;
const realFetch = globalThis.fetch;
/** Holds the drawing company's answer back until it is called */
let finishDrawing: () => void, drawn: number;
const PICTURE = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);

beforeAll(async () => {
    ({ server, call } = await startApp());
    base = `http://127.0.0.1:${(server.address() as any).port}`;
    [ana, ben] = [await signIn('ana'), await signIn('ben')];
    for (const who of [ana, ben]) await call('GET', '/api/user/profile?email=x', who);
}, 60000);
afterAll(() => stop(server));

const json = (body: any, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
let outcome: () => Response;
beforeEach(() => {
    drawn = 0;
    outcome = () => json({ data: [{ b64_json: PICTURE.toString('base64') }], usage: {} });
    const waiting = new Promise<void>(resolve => { finishDrawing = resolve; });
    vi.stubEnv('OPENAI_API_KEY', 'key');
    vi.stubGlobal('fetch', async (url: any, init: any) => {
        if (String(url).startsWith(base)) return realFetch(url, init);
        drawn++;
        await waiting;
        return outcome();
    });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const body = (keepAs?: string) => ({ type: 'panel', provider: 'openai', artStyle: 'Ink', aspectRatio: '4:3', prompt: '', containsMinors: false, references: [], panel: { shot: 'wide', time: 'day', characters: [], action: 'A boat at sea', placeId: '' }, cast: [], places: [], keepAs });
const ask = (id: string | undefined, who: Record<string, string>, signal?: AbortSignal) => realFetch(`${base}/api/ai/image`, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', ...who }, body: JSON.stringify(body(id)) });
const look = async (id: string, who = ana) => (await call('GET', `/api/ai/drawings/${id}`, who));
const tokens = async (name = 'ana') => (await sql('SELECT tokens FROM users WHERE email = $1', [`${name}@example.com`])).rows[0].tokens;

describe('a drawing whose answer never arrives', () => {
    it('is finished, kept for its owner alone, and gone once the browser has it', async () => {
        const id = crypto.randomUUID(), before = await tokens();
        const phone = new AbortController();
        const asked = ask(id, ana, phone.signal).catch(e => e);
        await vi.waitFor(() => expect(drawn).toBe(1));
        phone.abort();
        await asked;
        expect((await look(id)).body).toEqual({ status: 'drawing' });
        finishDrawing();
        await vi.waitFor(async () => expect((await look(id)).body.status).toBe('done'));
        expect((await look(id)).body.imageUrl).toContain(PICTURE.toString('base64'));
        expect(await tokens()).toBeLessThan(before);

        expect((await look(id, ben)).status).toBe(404);
        expect((await look(id, {})).status).toBe(401);
        await call('DELETE', `/api/ai/drawings/${id}`, ben);
        expect((await look(id)).body.status).toBe('done');
        await call('DELETE', `/api/ai/drawings/${id}`, ana);
        expect((await look(id)).status).toBe(404);
    });

    it('is never made or paid for twice', async () => {
        const id = crypto.randomUUID();
        finishDrawing();
        expect((await ask(id, ana)).status).toBe(200);
        const after = await tokens();
        const again = await ask(id, ana);
        expect([again.status, (await again.json()).code]).toEqual([409, 'already_started']);
        expect([drawn, await tokens()]).toEqual([1, after]);
    });

    it('tells why it failed, with the tokens given back once', async () => {
        const id = crypto.randomUUID(), before = await tokens();
        outcome = () => json({ error: { message: 'down' } }, 500);
        finishDrawing();
        const answer = await ask(id, ana);
        expect((await answer.json()).refunded).toBe(true);
        expect((await look(id)).body).toMatchObject({ status: 'failed', refunded: true, error: expect.stringMatching(/\w/) });
        expect(await tokens()).toBe(before);
    });

    it('gives the tokens back once when the server was cut off, and forgets drawings after 7 days', async () => {
        const [cut, old] = [crypto.randomUUID(), crypto.randomUUID()], before = await tokens();
        await sql(`INSERT INTO kept_drawings (id, owner_email, tokens, created_at) VALUES ($1, 'ana@example.com', 7, NOW() - INTERVAL '11 minutes')`, [cut]);
        await sql(`INSERT INTO kept_drawings (id, owner_email, status, created_at) VALUES ($1, 'ana@example.com', 'done', NOW() - INTERVAL '8 days')`, [old]);
        expect((await look(old)).status).toBe(404);
        expect((await look(cut)).body).toMatchObject({ status: 'failed', refunded: true });
        await look(cut);
        expect(await tokens()).toBe(before + 7);
        expect((await sql('SELECT 1 FROM kept_drawings WHERE id = $1', [old])).rowCount).toBe(0);
    });

    it('still draws for a browser that gives no name, and keeps nothing', async () => {
        await sql('DELETE FROM kept_drawings');
        finishDrawing();
        expect((await ask(undefined, ana)).status).toBe(200);
        expect((await sql('SELECT 1 FROM kept_drawings')).rowCount).toBe(0);
    });

    it('goes with the account', async () => {
        await sql(`INSERT INTO kept_drawings (id, owner_email, status) VALUES ($1, 'ben@example.com', 'done')`, [crypto.randomUUID()]);
        const { deleteAccount } = await import('../routes/deleteAccount');
        const { getDbPool } = await import('../db');
        await deleteAccount(getDbPool()!, 'Ben@example.com', async () => '');
        expect((await sql(`SELECT 1 FROM kept_drawings WHERE owner_email = 'ben@example.com'`)).rowCount).toBe(0);
    });
});
