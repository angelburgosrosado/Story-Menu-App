/** Saved comics, run against a real Postgres engine (PGlite) through the real server app. */
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import type { Server } from 'http';

vi.hoisted(() => { Object.assign(process.env, { VERCEL: '1', DATABASE_URL: 'postgres://stand-in@db.example/app' }); });
vi.mock('pg', async () => (await import('./neon')).pgDriver);
import { signIn, sql, startApp, stop } from './neon';

let server: Server, request: Awaited<ReturnType<typeof startApp>>['call'];
const people: Record<string, Record<string, string>> = {};
const call = (method: string, path: string, who?: string, body?: any) => request(method, `/api/stories${path}`, who ? people[who] : {}, body);
const ID = '11111111-1111-4111-8111-111111111111';
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]).toString('base64');
const panel = { id: 'p1', shot: 'wide', picture: 'pic-1', caption: 'Low tide.', action: 'They arrive', characters: [], dialogue: [] };
const comic = { title: 'The map', premise: 'secret premise', language: 'en-US', readIn: 'en-US', panels: [panel, { ...panel, id: 'p2', picture: null }] };

beforeAll(async () => {
    ({ server, call: request } = await startApp());
    for (const name of ['ana', 'ben']) people[name] = await signIn(name);
}, 60000);
afterAll(() => stop(server));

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

    it('lists the cast of every comic, for its owner only', async () => {
        const id = ID.replace(/1$/, '2'), cast = [{ id: 'mia', name: 'Mia', sheet: 'sheet-1' }];
        await call('PUT', `/${id}`, 'ana', { story: { ...comic, title: 'With Mia', artStyle: 'Noir ink', minors: true, cast }, revision: 0 });
        expect((await call('GET', '/cast')).status).toBe(401);
        expect((await call('GET', '/cast', 'ben')).body).toEqual([]);
        const found = (await call('GET', '/cast', 'ana')).body;
        expect(found[0]).toMatchObject({ id, title: 'With Mia', artStyle: 'Noir ink', minors: true, cast });
        expect(found[1]).toMatchObject({ id: ID, cast: [], minors: false });
        await call('DELETE', `/${id}`, 'ana');
    });

    it('shows a cover through the link only when it is part of the comic', async () => {
        const id = ID.replace(/1$/, '3'), front = { id: 'front', picture: 'cover-1', caption: 'By Ana', action: 'Mia waves' };
        await call('PUT', `/${id}`, 'ana', { story: { ...comic, covers: { front, back: { id: 'back', picture: null } } }, revision: 0 });
        for (const file of ['cover-1', 'old-cover']) await call('PUT', `/${id}/files/${file}`, 'ana', { mimeType: 'image/jpeg', base64: JPEG });
        const token = (await call('PUT', `/${id}/share`, 'ana', { on: true })).body.shareToken;
        expect((await call('GET', `/shared/${token}`)).body).toMatchObject({ front: { picture: 'cover-1', line: 'By Ana' }, back: null });
        expect((await call('GET', `/shared/${token}/files/cover-1`)).status).toBe(200);
        expect((await call('GET', `/shared/${token}/files/old-cover`)).status).toBe(404);
        await call('DELETE', `/${id}`, 'ana');
    });

    it('clears unused drawings, and deletes everything with the comic', async () => {
        const tidy = async (who: string, revision: number) => (await call('POST', `/${ID}/tidy`, who, { revision, keep: ['pic-1'] })).body.removed;
        expect(await tidy('ana', 2)).toBe(0); // too recent
        await sql("UPDATE comic_files SET created_at = NOW() - INTERVAL '2 days'");
        expect(await tidy('ben', 2)).toBe(0);
        expect(await tidy('ana', 1)).toBe(0); // an old copy of the story
        expect(await tidy('ana', 2)).toBe(1);
        expect((await call('DELETE', `/${ID}`, 'ana')).status).toBe(200);
        expect((await sql('SELECT * FROM comic_files')).rows).toEqual([]);
    });
});
