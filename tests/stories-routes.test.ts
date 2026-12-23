/** Saved comics, run against a real Postgres engine (PGlite) through the real server app. */
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import type { Server } from 'http';
import { PGlite } from '@electric-sql/pglite';

const { pool } = vi.hoisted(() => {
    process.env.VERCEL = '1'; // stops the server module from binding a port on import
    process.env.DATABASE_URL = 'postgres://stand-in';
    return { pool: { query: null as any } };
});
vi.mock('../db', () => ({
    getDbPool: () => pool, getComicsPool: () => pool, isDatabaseConnected: () => true, initializeDatabaseSchema: vi.fn().mockResolvedValue(true),
    markDatabaseOffline: vi.fn(), isConnectionError: () => false, resetConnectionState: vi.fn(),
}));
vi.mock('firebase-admin/auth', () => ({ getAuth: () => ({ verifyIdToken: async (token: string) => ({ email: `${token}@example.com` }) }) }));

let server: Server, base = '', pg: PGlite;
const call = async (method: string, path: string, who?: string, body?: any) => {
    const res = await fetch(`${base}/api/stories${path}`, {
        method, headers: { 'Content-Type': 'application/json', ...(who && { Authorization: `Bearer ${who}` }) }, body: body && JSON.stringify(body),
    });
    return { status: res.status, headers: res.headers, body: res.headers.get('content-type')?.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
};
const ID = '11111111-1111-4111-8111-111111111111';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]).toString('base64');
const panel = { id: 'p1', shot: 'wide', picture: 'pic-1', caption: 'Low tide.', action: 'They arrive', characters: [], dialogue: [] };
const comic = { title: 'The map', premise: 'secret premise', language: 'en-US', readIn: 'en-US', panels: [panel, { ...panel, id: 'p2', picture: null }] };

beforeAll(async () => {
    pg = new PGlite();
    pool.query = async (sql: string, params?: any[]) => {
        if (!params) { await pg.exec(sql); return { rows: [], rowCount: 0 }; }
        const out = await pg.query(sql, params);
        return { rows: out.rows, rowCount: out.affectedRows || out.rows.length };
    };
    const { getApp } = await import('../server');
    const app = await getApp();
    await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as any).port}`;
}, 60000);
afterAll(async () => { await new Promise<void>(r => server ? server.close(() => r()) : r()); await pg?.close(); });

describe('saved comics', () => {
    it('needs sign-in', async () => {
        expect((await call('GET', '/')).status).toBe(401);
        expect((await call('PUT', `/${ID}`, undefined, { story: comic, revision: 0 })).status).toBe(401);
    });

    it('saves, lists and refuses to overwrite a newer copy', async () => {
        expect((await call('PUT', `/${ID}`, 'ana', { story: comic, revision: 0 })).body).toEqual({ revision: 1 });
        expect((await call('PUT', `/${ID}`, 'ana', { story: { ...comic, title: 'Two' }, revision: 1 })).body).toEqual({ revision: 2 });
        const stale = await call('PUT', `/${ID}`, 'ana', { story: comic, revision: 1 });
        expect([stale.status, stale.body.code, stale.body.revision]).toEqual([409, 'changed_elsewhere', 2]);
        expect((await call('GET', '/', 'ana')).body).toMatchObject([{ id: ID, title: 'Two', revision: 2, shared: false }]);
    });

    it('keeps other people out of everything', async () => {
        expect((await call('GET', '/', 'ben')).body).toEqual([]);
        for (const [method, path, body] of [
            ['GET', `/${ID}`], ['DELETE', `/${ID}`], ['PUT', `/${ID}`, { story: comic, revision: 2 }], ['PUT', `/${ID}`, { story: comic, revision: 0 }],
            ['PUT', `/${ID}/share`, { on: true }], ['PUT', `/${ID}/files/pic-1`, { mimeType: 'image/jpeg', base64: JPEG }], ['GET', `/${ID}/files/pic-1`],
        ] as const) expect((await call(method, path, 'ben', body)).status, `${method} ${path}`).toBe(404);
        expect((await call('GET', `/${ID}`, 'ana')).body.story.title).toBe('Two');
    });

    it('stores drawings and refuses anything that is not one', async () => {
        const put = (body: any, id = 'pic-1') => call('PUT', `/${ID}/files/${id}`, 'ana', body);
        expect((await put({ mimeType: 'image/jpeg', base64: JPEG })).status).toBe(200);
        expect((await put({ mimeType: 'image/jpeg', base64: JPEG }, 'sheet-1')).status).toBe(200);
        expect((await put({ mimeType: 'text/html', base64: JPEG })).status).toBe(400);
        expect((await put({ mimeType: 'image/png', base64: Buffer.from('<script>').toString('base64') })).status).toBe(400);
        const got = await call('GET', `/${ID}/files/pic-1`, 'ana');
        expect([got.headers.get('content-type'), got.body.toString('base64')]).toEqual(['image/jpeg', JPEG]);
    });

    it('shares only finished panels, and only while the link is on', async () => {
        const token = (await call('PUT', `/${ID}/share`, 'ana', { on: true })).body.shareToken;
        expect((await call('PUT', `/${ID}/share`, 'ana', { on: true })).body.shareToken).toBe(token);
        const read = await call('GET', `/shared/${token}`);
        expect(read.body.panels).toHaveLength(1);
        expect(JSON.stringify(read.body)).not.toContain('secret premise');
        expect((await call('GET', `/shared/${token}/files/pic-1`)).status).toBe(200);
        expect((await call('GET', `/shared/${token}/files/sheet-1`)).status).toBe(404);
        expect((await call('PUT', `/${ID}/share`, 'ana', { on: false })).body.shareToken).toBeNull();
        expect((await call('GET', `/shared/${token}`)).status).toBe(404);
        expect((await call('GET', `/shared/${token}/files/pic-1`)).status).toBe(404);
    });

    it('clears unused drawings, and deletes everything with the comic', async () => {
        const tidy = async (who: string, revision: number) => (await call('POST', `/${ID}/tidy`, who, { revision, keep: ['pic-1'] })).body.removed;
        expect(await tidy('ana', 2)).toBe(0); // too recent
        await pg.exec("UPDATE comic_files SET created_at = NOW() - INTERVAL '2 days'");
        expect(await tidy('ben', 2)).toBe(0);
        expect(await tidy('ana', 1)).toBe(0); // an old copy of the story
        expect(await tidy('ana', 2)).toBe(1);
        expect((await call('DELETE', `/${ID}`, 'ana')).status).toBe(200);
        expect((await pg.query('SELECT * FROM comic_files')).rows).toEqual([]);
    });
});
