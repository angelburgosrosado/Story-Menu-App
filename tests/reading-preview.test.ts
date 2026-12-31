/** What chat apps and social sites see when someone posts a reading link. Runs against a real Postgres engine (PGlite). */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Server } from 'http';
import express from 'express';
import fs from 'fs';
import { JSDOM } from 'jsdom';
import sharp from 'sharp';

vi.hoisted(() => { Object.assign(process.env, { VERCEL: '1', DATABASE_URL: 'postgres://stand-in@db.example/app' }); });
vi.mock('pg', async () => (await import('./neon')).pgDriver);
import { signIn, sql, startApp, stop } from './neon';
import { createReadingPage } from '../routes/readingPage';

const INDEX = fs.readFileSync('index.html', 'utf8');
const ID = '22222222-2222-4222-8222-222222222222';
const panel = { id: 'p1', shot: 'wide', picture: 'pic-1', caption: 'Low tide.', action: 'They arrive', characters: [], dialogue: [] };
const comic = { title: 'The map', premise: 'secret premise', language: 'en-US', readIn: 'en-US', panels: [panel] };
const front = { id: 'front', picture: 'cover-1', caption: 'By Ana', action: 'Mia waves' };

let server: Server, pages: Server, ana: Record<string, string>, token: string, revision = 0;
let request: Awaited<ReturnType<typeof startApp>>['call'];
const call = (method: string, path: string, body?: any, who = ana) => request(method, `/api/stories${path}`, who, body);
const save = async (story: any) => { revision = (await call('PUT', `/${ID}`, { story, revision })).body.revision; };
const upload = async (id: string, width: number, height: number, color: string) =>
    call('PUT', `/${ID}/files/${id}`, { mimeType: 'image/jpeg', base64: (await sharp({ create: { width, height, channels: 3, background: color } }).jpeg().toBuffer()).toString('base64') });
const listen = (options: Parameters<typeof createReadingPage>[0]) => new Promise<Server>(resolve => {
    const s = express().get('/read/:token', createReadingPage(options)).use((_req, res) => { res.send('next'); }).listen(0, '127.0.0.1', () => resolve(s));
});
const open = async (path: string, from = pages) => {
    const res = await fetch(`http://127.0.0.1:${(from.address() as any).port}${path}`, { headers: { 'X-Forwarded-Host': 'www.story.menu', 'X-Forwarded-Proto': 'https' } });
    const html = await res.text(), page = new JSDOM(html).window.document;
    const all = (name: string) => [...page.querySelectorAll(`meta[property="${name}"], meta[name="${name}"]`)].map(m => m.getAttribute('content'));
    return { res, html, page, all };
};

beforeAll(async () => {
    ({ server, call: request } = await startApp());
    ana = await signIn('ana');
    await save(comic);
    token = (await call('PUT', `/${ID}/share`, { on: true })).body.shareToken;
    pages = await listen({ getPool: () => ({ query: sql }), readPage: () => INDEX });
}, 60000);
afterAll(async () => { await stop(server); await stop(pages); });

describe('the page behind a reading link', () => {
    it('names the comic once in each tag, instead of the homepage', async () => {
        const { res, page, all, html } = await open(`/read/${token}`);
        expect(res.status).toBe(200);
        expect(page.title).toBe('The map | Story.Menu');
        for (const name of ['og:title', 'twitter:title']) expect(all(name), name).toEqual(['The map']);
        for (const name of ['description', 'og:description', 'twitter:description']) expect(all(name), name).toEqual(['Low tide.']);
        expect(all('og:url')).toEqual([`https://www.story.menu/read/${token}`]);
        const picture = `https://www.story.menu/api/stories/shared/${token}/preview.jpg?v=pic-1`;
        for (const name of ['og:image', 'twitter:image']) expect(all(name), name).toEqual([picture]);
        expect(all('twitter:card')).toEqual(['summary_large_image']);
        expect(html).not.toContain('secret premise');
        expect(html).toContain('<div id="root"></div>');
    });

    it('describes a short story with its first words', async () => {
        await save({ ...comic, format: 'story', panels: [{ ...panel, caption: '' }], prose: [{ id: 'a', kind: 'text', text: 'The last train had gone.' }, { id: 'b', kind: 'picture', text: '', panel: 'p1' }] });
        const { all } = await open(`/read/${token}`);
        expect(all('og:description')).toEqual(['The last train had gone.']);
        expect(all('og:image')[0]).toMatch(/v=pic-1$/);
        await save(comic);
    });

    it('stays out of search results and is never kept by a cache', async () => {
        const { res, all, page } = await open(`/read/${token}`);
        expect(all('robots')).toEqual(['noindex']);
        expect(page.querySelector('link[rel=canonical]')).toBeNull();
        expect(res.headers.get('cache-control')).toBe('private, no-store');
    });

    it('prefers the cover, and its line, once there is one', async () => {
        await save({ ...comic, covers: { front, back: { id: 'back', picture: null } } });
        const { all } = await open(`/read/${token}`);
        expect(all('og:image')[0]).toMatch(/preview\.jpg\?v=cover-1$/);
        expect(all('og:description')).toEqual(['By Ana']);
    });

    it('shows a title as text, whatever is typed in it', async () => {
        const title = `"><script>alert(1)</script> $& $' Tom & Jerry`;
        await save({ ...comic, title });
        const { all, page, html } = await open(`/read/${token}`);
        expect(all('og:title')).toEqual([title]);
        expect(page.title).toBe(`${title} | Story.Menu`);
        expect(html).not.toContain('<script>alert(1)');
        await save(comic);
    });

    it('gives a comic without a title a plain one', async () => {
        await save({ ...comic, title: ' ', panels: [{ ...panel, caption: '' }] });
        const { all } = await open(`/read/${token}`);
        expect(all('og:title')).toEqual(['A comic']);
        expect(all('og:description')).toEqual(['Read this comic on Story.Menu.']);
        await save(comic);
    });

    it('says nothing about a comic whose link is off or wrong', async () => {
        await call('PUT', `/${ID}/share`, { on: false });
        for (const path of [`/read/${token}`, '/read/nonsense', `/read/${ID}`]) {
            const { res, html, all } = await open(path);
            expect(res.status).toBe(200);
            expect(html).not.toContain('The map');
            expect(all('og:title')[0]).toContain('Story.Menu |');
            expect(all('robots')).toEqual(['noindex']);
        }
        token = (await call('PUT', `/${ID}/share`, { on: true })).body.shareToken;
    });

    it('still opens when the database fails, hangs or is missing', async () => {
        const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
        for (const getPool of [() => null, () => ({ query: async () => { throw new Error('down'); } }), () => ({ query: () => new Promise<never>(() => {}) })]) {
            const other = await listen({ getPool, readPage: () => INDEX, patience: 30 });
            const { res, html } = await open(`/read/${token}`, other);
            expect([res.status, html.includes('<div id="root"></div>')]).toEqual([200, true]);
            await stop(other);
        }
        quiet.mockRestore();
    });

    it('steps aside when there is no built page, as during development', async () => {
        const other = await listen({ getPool: () => ({ query: sql }), readPage: () => null });
        expect((await open(`/read/${token}`, other)).html).toBe('next');
        await stop(other);
    });
});

describe('the picture in the preview', () => {
    const picture = async () => {
        const got = await call('GET', `/shared/${token}/preview.jpg`, undefined, {});
        return { ...got, meta: got.status === 200 ? await sharp(got.body).metadata() : null };
    };
    const at = async (jpeg: Buffer, left: number, top: number) => [...await sharp(jpeg).extract({ left, top, width: 1, height: 1 }).raw().toBuffer()];

    it('is a wide JPEG small enough for chat apps', async () => {
        await upload('pic-1', 1600, 900, '#c02020');
        const { status, headers, body, meta } = await picture();
        expect([status, headers.get('content-type'), meta!.width, meta!.height]).toEqual([200, 'image/jpeg', 1200, 630]);
        expect(body.length).toBeLessThan(600_000);
    });

    it('shows the whole of a tall cover, in the middle', async () => {
        await save({ ...comic, covers: { front, back: { id: 'back', picture: null } } });
        // Blue at the very top and bottom, which a crop would lose
        const band = await sharp({ create: { width: 1200, height: 100, channels: 3, background: '#0000ff' } }).png().toBuffer();
        const cover = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: '#ffffff' } })
            .composite([{ input: band, top: 0, left: 0 }, { input: band, top: 1500, left: 0 }]).jpeg().toBuffer();
        await call('PUT', `/${ID}/files/cover-1`, { mimeType: 'image/jpeg', base64: cover.toString('base64') });
        const { body } = await picture();
        for (const top of [10, 620]) {
            const [r, , b] = await at(body, 600, top);
            expect(b - r).toBeGreaterThan(150);
        }
    });

    it('is gone when the link is off, or when the file is missing', async () => {
        await sql("DELETE FROM comic_files WHERE id = 'cover-1'");
        expect((await picture()).status).toBe(404);
        await call('PUT', `/${ID}/share`, { on: false });
        expect((await picture()).status).toBe(404);
    });
});
