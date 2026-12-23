/**
 * Story Cast Server Tests
 * Runs the real Express app with fake AI and image services to check what each page is actually asked for.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import type { Server } from 'http';

const { generateContent } = vi.hoisted(() => {
    process.env.VERCEL = '1'; // stops the server module from binding a port on import
    process.env.LEONARDO_API_KEY = 'test-key';
    process.env.REPLICATE_API_TOKEN = 'test-token';
    return { generateContent: vi.fn() };
});

vi.mock('../db', () => ({
    getDbPool: () => null,
    isDatabaseConnected: () => false,
    initializeDatabaseSchema: vi.fn().mockResolvedValue(true),
    markDatabaseOffline: vi.fn(),
    isConnectionError: () => false,
    testCustomConnectionString: vi.fn(),
    resetConnectionState: vi.fn(),
}));

vi.mock('firebase-admin/auth', () => ({ getAuth: () => ({ verifyIdToken: async () => ({ email: 'maker@example.com' }) }) }));

vi.mock('firebase-admin/firestore', () => {
    const user = { exists: true, ref: {}, data: () => ({ role: 'admin', tokens: 1000000 }) };
    return {
        FieldValue: {},
        getFirestore: () => ({
            collection: () => ({ where: () => ({ get: async () => ({ empty: false, docs: [user] }) }), doc: () => ({ get: async () => ({ exists: false }) }), add: async () => ({}), get: async () => ({ empty: true, docs: [] }) }),
            runTransaction: async (run: any) => run({ get: async () => user, update: () => undefined }),
        }),
    };
});

vi.mock('@google/genai', async (original) => ({
    ...(await original<any>()),
    GoogleGenAI: class { models = { generateContent }; },
}));

let server: Server;
let base = '';
const realFetch = globalThis.fetch;
const post = (path: string, body: any) => realFetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer t', 'x-gemini-key': 'k' },
    body: JSON.stringify({ userEmail: 'maker@example.com', ...body }),
});

beforeAll(async () => {
    const { getApp } = await import('../server');
    const app = await getApp();
    await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as any).port}`;
}, 60000);

afterAll(() => new Promise<void>(resolve => { server ? server.close(() => resolve()) : resolve(); }));

beforeEach(() => {
    generateContent.mockReset();
    generateContent.mockResolvedValue({ text: '{"caption":"c","scene":"s","focus_char":"villain"}' });
});

describe('story prompt', () => {
    it('includes the cast, premise and language, and no invented outfits', async () => {
        const res = await post('/api/gemini/beat', {
            pageNum: 1, selectedGenre: 'High Fantasy', storyTone: 'gentle', customPremise: 'A comet is lost', langName: 'Spanish',
            cast: { hero: { name: 'Curious Cody', personality: 'Asks endless questions.', look: 'Curly red hair' } },
        });
        expect(res.status).toBe(200);
        expect((await res.json()).focus_char).toBe('villain');
        const prompt = generateContent.mock.calls[0][0].contents as string;
        for (const text of ['Curious Cody', 'Asks endless questions.', 'Curly red hair', 'A comet is lost', 'TARGET LANGUAGE FOR TEXT: Spanish']) expect(prompt).toContain(text);
        expect(prompt).not.toMatch(/undefined|Standard costume|Regal adversary suit/);
    });

    it('falls back to English when no language is sent', async () => {
        await post('/api/gemini/beat', { pageNum: 1, selectedGenre: 'High Fantasy', storyTone: 'gentle' });
        const prompt = generateContent.mock.calls[0][0].contents as string;
        expect(prompt).toContain('TARGET LANGUAGE FOR TEXT: English');
        expect(prompt).not.toContain('undefined');
    });
});

describe('page image', () => {
    const cast = { heroRef: { base64: 'SEVSTw==' }, villainRef: { base64: 'VklMTEFJTg==' } };
    let swapped: string[];
    let prompt: string;

    beforeEach(() => {
        swapped = [];
        prompt = '';
        vi.stubGlobal('fetch', vi.fn(async (input: any, init?: any) => {
            const url = String(input);
            const reply = (body: any) => new Response(JSON.stringify(body), { status: 200 });
            if (url.endsWith('/init-image')) return reply({ uploadInitImage: { id: 'up', url: 'https://upload.invalid', fields: '{}' } });
            if (url.endsWith('/generations')) { prompt = JSON.parse(init.body).prompt; return reply({ sdGenerationJob: { generationId: 'g' } }); }
            if (url.includes('/generations/')) return reply({ generations_by_pk: { status: 'COMPLETE', generated_images: [{ url: 'https://image.invalid/1.jpg' }] } });
            if (url.endsWith('/predictions')) { swapped.push(JSON.parse(init.body).input.swap_image); return reply({ id: 'p' }); }
            if (url.includes('/predictions/')) return reply({ status: 'succeeded', output: 'https://image.invalid/2.jpg' });
            return reply({});
        }));
    });
    afterAll(() => { vi.unstubAllGlobals(); });

    const draw = (focus: string) => post('/api/gemini/image', {
        type: 'story', provider: 'leonardo', selectedGenre: 'High Fantasy', artStyle: 'Watercolor Illustration',
        styleKeywords: 'soft color washes', beat: { scene: 'A quiet street', focus_char: focus }, ...cast,
    });

    it('swaps in the face of the character in focus, and nobody for outsiders', async () => {
        const [villain, other] = [await draw('villain'), await draw('other')];
        expect(villain.status).toBe(200);
        expect(other.status).toBe(200);
        expect(swapped).toEqual(['data:image/jpeg;base64,VklMTEFJTg==']);
        expect(prompt).toContain('WATERCOLOR ILLUSTRATION STYLE');
        expect(prompt).toContain('soft color washes');
    }, 30000);
});
