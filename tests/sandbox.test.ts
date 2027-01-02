/**
 * The admin Prompt sandbox: it asks what the Studio asks, only for admins, and the rules that protect people hold for changed words too.
 * Runs the real Express app with fake AI companies.
 */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import type { Server } from 'http';
import { newMember, newPlace, newStory, findPanel } from '../studio/story';
import { pictureBody, storyboardBody, storyBody } from '../studio/requests';
import { kindOf } from '../usageKinds';

const { generateContent } = vi.hoisted(() => {
    process.env.VERCEL = '1'; // stops the server module from binding a port on import
    return { generateContent: vi.fn() };
});
vi.mock('../db', () => ({
    databaseUrl: () => '', getDbPool: () => null, isDatabaseConnected: () => false, initializeDatabaseSchema: vi.fn().mockResolvedValue(true), isConnectionError: () => false, resetConnectionState: vi.fn(),
}));
vi.mock('../middleware/rateLimit', async (original) => ({ ...(await original<any>()), generalLimiter: (_q: any, _s: any, next: any) => next(), aiGenerationLimiter: (_q: any, _s: any, next: any) => next() }));
vi.mock('../auth/session', async (original) => ({
    ...(await original<any>()),
    getSessionUser: async (req: any) => (req.headers.cookie ? { id: 'x', email: `${req.headers.cookie}@example.com`, name: '', image: '', emailVerified: true, age: 'ok' } : null),
}));
vi.mock('../db/store', async (original) => ({ ...(await original<any>()), getRole: async (email: string) => (email.startsWith('boss') ? 'admin' : 'viewer'), spendTokens: async () => true, refundTokens: async () => true }));
vi.mock('@google/genai', async (original) => ({ ...(await original<any>()), GoogleGenAI: class { models = { generateContent }; } }));

const KEYS = ['OPENAI_API_KEY', 'BFL_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'API_KEY', 'AI_MINORS_PHOTOS_OK', 'AI_TEXT_PROVIDER', 'AI_IMAGE_PROVIDER'];
const before = Object.fromEntries(KEYS.map(k => [k, process.env[k]]));
const JPEG = '/9j/SEVSTw==';
const json = (body: any, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const realFetch = globalThis.fetch;
let server: Server, base = '', calls: { url: string; body: any }[], written: any;

const call = async (path: string, body?: any, who = 'boss') => {
    const res = await realFetch(`${base}/api/ai/${path}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(who && { Cookie: who }) }, ...(body && { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json() as any };
};

beforeAll(async () => {
    const app = await (await import('../server')).getApp();
    await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as any).port}`;
}, 60000);
afterAll(async () => {
    for (const k of KEYS) before[k] === undefined ? delete process.env[k] : process.env[k] = before[k];
    await new Promise<void>(resolve => { server ? server.close(() => resolve()) : resolve(); });
});
beforeEach(() => {
    KEYS.forEach(k => delete process.env[k]);
    Object.assign(process.env, { OPENAI_API_KEY: 'sk-test', BFL_API_KEY: 'b', GEMINI_API_KEY: 'g' });
    calls = []; written = {};
    generateContent.mockReset();
    vi.stubGlobal('fetch', vi.fn(async (input: any, init: any = {}) => {
        const url = String(input.url || input);
        calls.push({ url, body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined });
        return url.includes('/images/') ? json({ data: [{ b64_json: JPEG }] })
            : json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(written) }] }], usage: { input_tokens: 1000, output_tokens: 1000 } });
    }));
});
afterEach(() => { vi.unstubAllGlobals(); });

const nora = newMember({ name: 'Nora', description: 'A woman in a yellow coat' }), pier = newPlace({ name: 'Pier', description: 'An old pier', landmarks: ['a lamp'] });
const comic = { ...newStory(), premise: 'Nora finds a boat.', cast: [nora], places: [pier], panelCount: 4 };
const story = { ...comic, format: 'story' as const };
const cover = pictureBody(story, findPanel(story, 'front')!);
const promptOf = (c: { body: any }) => c.body.prompt ?? c.body.input[0].content[0].text;

describe('the prompt sandbox', () => {
    it('is only for admins', async () => {
        for (const [path, body] of [['sandbox-services'], ['sandbox-words', {}], ['sandbox-write', {}], ['sandbox-draw', {}]] as [string, any?][]) {
            expect((await call(path, body, '')).status, path).toBe(401);
            expect((await call(path, body, 'ana')).status, path).toBe(403);
        }
        expect(calls).toHaveLength(0);
    });
    it('lists the services that are set up, with their cost', async () => {
        const { body } = await call('sandbox-services');
        expect(body.image.map((s: any) => s.id)).toEqual(['bfl', 'openai', 'google']);
        expect(body.image.every((s: any) => s.model && s.cost > 0 && s.childPhotos === false)).toBe(true);
        expect(body.text.map((s: any) => s.id)).toEqual(['openai', 'google']);
    });
    it.each([
        ['storyboard', 'comic', storyboardBody(comic)], ['story', 'story', storyBody(story)], ['story', 'picture-book', storyBody({ ...story, pictureBook: true })],
    ])('shows and sends the words the Studio sends: %s, %s', async (studio, format, body) => {
        const { body: shown } = await call('sandbox-words', { job: 'write', format, ...body });
        expect(calls).toHaveLength(0);
        await call(studio, { ...body, provider: 'openai' });
        await call('sandbox-write', { format, ...body, provider: 'openai' });
        expect(calls.map(promptOf)).toEqual([shown.instructions, shown.instructions]);
        expect(calls[1].body.text).toEqual(calls[0].body.text);
    });
    it('draws with the Studio’s words or with changed ones, and says what it cost', async () => {
        const { body: shown } = await call('sandbox-words', { job: 'draw', ...cover });
        await call('image', { ...cover, provider: 'openai' });
        const { body: made } = await call('sandbox-draw', { ...cover, provider: 'openai' });
        expect(calls.map(promptOf)).toEqual([shown.instructions, shown.instructions]);
        expect(made).toMatchObject({ provider: 'openai', cost: 0.06, tokens: 12 });
        await call('sandbox-draw', { ...cover, provider: 'openai', instructions: 'Just a red boat' });
        expect(promptOf(calls[2])).toBe('Just a red boat');
    });
    it('returns the finished plan and its cost', async () => {
        written = { title: 'Boat', ending: 'x', panels: Array.from({ length: 4 }, () => ({ placeId: pier.id, shot: 'wide', time: 'day', characters: [], action: 'A boat', caption: '', dialogue: [] })) };
        const { status, body } = await call('sandbox-write', { format: 'comic', ...storyboardBody(comic), provider: 'openai', instructions: 'Plan something odd' });
        expect(status).toBe(200);
        expect(body.result.panels).toHaveLength(4);
        expect(body.cost).toBeCloseTo(0.0006);
        expect(promptOf(calls[0])).toBe('Plan something odd');
    });
    it('needs to know if anyone in a photo is under 18, and keeps such a photo from every service that is not approved', async () => {
        const references = [{ role: 'face', id: nora.id, name: 'Nora', image: JPEG }];
        expect((await call('sandbox-draw', { ...cover, references, containsMinors: undefined, provider: 'openai' })).status).toBe(400);
        for (const provider of ['bfl', 'openai', 'google']) expect((await call('sandbox-draw', { ...cover, references, containsMinors: true, provider })).body.code).toBe('not_allowed_for_minors');
        expect(calls).toHaveLength(0);
        expect(generateContent).not.toHaveBeenCalled();
        expect((await call('sandbox-draw', { ...cover, references, containsMinors: false, provider: 'openai' })).status).toBe(200);
    });
    it('keeps the rules for children and real people when the words are changed', async () => {
        const young = { ...story, cast: [{ ...nora, under18: true }] };
        await call('sandbox-draw', { ...pictureBody(young, findPanel(young, 'front')!), provider: 'openai', instructions: 'A red boat' });
        expect(promptOf(calls[0])).toMatch(/^A red boat\nNora is a child/);
        calls = [];
        written = { notAllowed: 'degrading' };
        const refused = await call('sandbox-draw', { ...cover, provider: 'openai', instructions: 'Abraham Lincoln steals a boat' });
        expect(refused).toMatchObject({ status: 422, body: { code: 'blocked', refunded: true } });
        expect(calls).toHaveLength(1); // the check, and no drawing
        expect(promptOf(calls[0])).toContain('steals a boat');
        const cartoon = await call('sandbox-draw', { ...cover, provider: 'google', instructions: 'Emmanuel Macron in a boat' });
        expect(cartoon.body.error).toContain('only be drawn in the Studio');
    });
    it('refuses empty or endless instructions, and a test without a service', async () => {
        for (const over of [{ instructions: ' ' }, { instructions: 'x'.repeat(8001) }, { provider: undefined }, { provider: 'leonardo-2' }]) expect((await call('sandbox-draw', { ...cover, provider: 'openai', ...over })).status).toBe(400);
        expect(calls).toHaveLength(0);
    });
    it('has its own name in the token use page', () => {
        for (const path of ['/sandbox-write', '/sandbox-draw']) expect(kindOf(path)).toBe('Admin sandbox');
    });
});
