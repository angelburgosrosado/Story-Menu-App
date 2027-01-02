/**
 * AI Connection Tests
 * Runs the real Express app with fake AI companies to check who is asked, what they are sent, and who never sees a child's photo.
 */

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import type { Server } from 'http';
import sharp from 'sharp';

const { generateContent } = vi.hoisted(() => {
    process.env.VERCEL = '1'; // stops the server module from binding a port on import
    return { generateContent: vi.fn() };
});

vi.mock('../db', () => ({
    databaseUrl: () => '',
    getDbPool: () => null,
    isDatabaseConnected: () => false,
    initializeDatabaseSchema: vi.fn().mockResolvedValue(true),
    isConnectionError: () => false,
    resetConnectionState: vi.fn(),
}));

vi.mock('../middleware/rateLimit', async (original) => {
    const pass = (_req: any, _res: any, next: any) => next();
    return { ...(await original<any>()), generalLimiter: pass, aiGenerationLimiter: pass };
});

vi.mock('../auth/session', async (original) => ({
    ...(await original<any>()),
    getSessionUser: async (req: any) => (req.headers.cookie ? { id: 'maker', email: `${req.headers.cookie === 'admin' ? 'boss' : 'maker'}@example.com`, name: '', image: '', emailVerified: true, age: 'ok' } : null),
}));
vi.mock('../db/store', async (original) => ({ ...(await original<any>()), getRole: async (email: string) => (email.startsWith('boss') ? 'admin' : 'viewer'), spendTokens: async () => true }));

vi.mock('@google/genai', async (original) => ({
    ...(await original<any>()),
    GoogleGenAI: class { models = { generateContent }; },
}));

const SETTINGS = [
    'OPENAI_API_KEY', 'BFL_API_KEY', 'ANTHROPIC_API_KEY', 'ELEVENLABS_API_KEY', 'ELEVENLABS_VOICE_ID', 'GEMINI_API_KEY', 'API_KEY', 'LEONARDO_API_KEY',
    'AI_TEXT_PROVIDER', 'AI_IMAGE_PROVIDER', 'AI_SPEECH_PROVIDER', 'AI_MINORS_PHOTOS_OK', 'OPENAI_TEXT_MODEL', 'OPENAI_IMAGE_MODEL', 'ANTHROPIC_TEXT_MODEL',
    'OPENAI_SPEECH_MODEL', 'OPENAI_VOICE', 'VERCEL_ENV', 'AI_GOOGLE_LIVE',
];
const before = Object.fromEntries(SETTINGS.map(name => [name, process.env[name]]));
const setup = (settings: Record<string, string>) => {
    SETTINGS.forEach(name => delete process.env[name]);
    Object.assign(process.env, settings);
};

const JPEG = '/9j/SEVSTw==';
const PNG = 'iVBORw0KGgoAAAA=';

let server: Server;
let base = '';
const realFetch = globalThis.fetch;
const send = (path: string, body: any, headers: Record<string, string> = { Cookie: 'signed-in' }) => realFetch(`${base}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
});

/** Every call made to an outside company */
let calls: { url: string; headers: Record<string, string>; body: any }[];
let answer: (url: string, body: any) => any;
const json = (body: any, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const openaiText = (text: string) => json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text }] }], usage: { input_tokens: 1, output_tokens: 1 } });

beforeAll(async () => {
    const { getApp } = await import('../server');
    const app = await getApp();
    await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as any).port}`;
}, 60000);

afterAll(async () => {
    for (const name of SETTINGS) before[name] === undefined ? delete process.env[name] : process.env[name] = before[name];
    await new Promise<void>(resolve => { server ? server.close(() => resolve()) : resolve(); });
});

beforeEach(() => {
    calls = [];
    answer = () => json({ error: { message: 'unexpected call' } }, 500);
    generateContent.mockReset();
    vi.stubGlobal('fetch', vi.fn(async (input: any, init: any = {}) => {
        const [url, body] = [String(input.url || input), typeof init.body === 'string' ? JSON.parse(init.body) : undefined];
        calls.push({ url, headers: Object.fromEntries(new Headers(init.headers)), body });
        return answer(url, body);
    }));
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('who does the work', () => {
    it('writes with OpenAI and never calls Google when only OpenAI has a key', async () => {
        setup({ OPENAI_API_KEY: 'sk-test' });
        answer = () => openaiText('{"caption":"c","dialogue":"","scene":"s","focus_char":"hero","choices":[]}');
        const res = await send('/api/ai/beat', { pageNum: 1, selectedGenre: 'High Fantasy', storyTone: 'gentle' });
        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({ caption: 'c', scene: 's', focus_char: 'hero' });
        expect(calls[0].url).toBe('https://api.openai.com/v1/responses');
        expect(calls[0].headers.authorization).toBe('Bearer sk-test');
        expect(calls[0].body).toMatchObject({ model: 'gpt-6-luna', store: false, text: { format: { type: 'json_schema', strict: true } } });
        expect(generateContent).not.toHaveBeenCalled();
    });

    it('writes with Claude when it is the chosen default', async () => {
        setup({ OPENAI_API_KEY: 'sk-test', ANTHROPIC_API_KEY: 'ant-test', AI_TEXT_PROVIDER: 'anthropic' });
        answer = () => json({ id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: 'A better tale' }], usage: { input_tokens: 1, output_tokens: 1 } });
        const res = await send('/api/ai/suggest', { fieldName: 'Plot', currentValue: 'a dog flew' });
        expect(await res.json()).toEqual({ suggestion: 'A better tale' });
        expect(calls).toHaveLength(1);
        expect(calls[0].url).toMatch(/^https:\/\/api\.anthropic\.com\/v1\/messages/);
        expect(calls[0].headers.authorization).toBe('Bearer ant-test');
        expect(calls[0].body.model).toBe('claude-haiku-5-5');
        for (const removed of ['temperature', 'top_p', 'top_k']) expect(calls[0].body).not.toHaveProperty(removed);
    });

    it('says what is missing when nothing is set up, or when the service asked for has no key', async () => {
        setup({});
        const none = await send('/api/ai/image', { prompt: 'a cat', type: 'panel' });
        expect(none.status).toBe(503);
        expect(await none.json()).toMatchObject({ code: 'not_configured' });
        setup({ OPENAI_API_KEY: 'sk-test' });
        expect((await send('/api/ai/image', { prompt: 'a cat', type: 'panel', provider: 'bfl' })).status).toBe(503);
        expect((await send('/api/ai/image', { prompt: 'a cat', type: 'panel', provider: 'nobody' })).status).toBe(400);
        expect(calls).toHaveLength(0);
    });

    it('draws old pages with the default service when the old choice has no key', async () => {
        setup({ OPENAI_API_KEY: 'sk-test' });
        answer = url => url.includes('/images/') ? json({ data: [{ b64_json: JPEG }] }) : openaiText('brown hair');
        for (const provider of ['leonardo', 'gemini']) {
            const res = await send('/api/gemini/image', { type: 'story', provider, selectedGenre: 'High Fantasy', beat: { scene: 'A quiet street' }, heroRef: { base64: PNG }, containsMinors: false });
            expect(await res.json()).toEqual({ imageUrl: `data:image/jpeg;base64,${JPEG}` });
        }
        const drawing = calls.find(c => c.url.endsWith('/images/edits'))!;
        expect(drawing.body.images).toEqual([{ image_url: `data:image/png;base64,${PNG}` }]);
        expect(generateContent).not.toHaveBeenCalled();
    });

    it('passes on a refusal and a rate limit as clear errors without the key', async () => {
        setup({ OPENAI_API_KEY: 'sk-secret' });
        for (const [reply, status, code] of [
            [() => json({ error: { code: 'moderation_blocked', message: 'no' } }, 400), 422, 'blocked'],
            [() => json({ error: { message: 'slow down' } }, 429), 429, 'rate_limited'],
            [() => json({ error: { message: 'bad key sk-secret' } }, 401), 500, 'failed'],
        ] as const) {
            answer = reply;
            const res = await send('/api/ai/image', { type: 'panel', prompt: 'a cat' });
            expect(res.status).toBe(status);
            const body = await res.json();
            expect(body.code).toBe(code);
            expect(body.imageUrl).toBeUndefined();
            expect(JSON.stringify(body)).not.toContain('sk-secret');
        }
    });

    it('lists the services and never their keys', async () => {
        setup({ BFL_API_KEY: 'bfl-secret', OPENAI_API_KEY: 'sk-secret', GEMINI_API_KEY: 'g-secret', AI_MINORS_PHOTOS_OK: 'openai, google' });
        const text = await (await realFetch(`${base}/api/ai/providers`)).text();
        expect(text).not.toContain('secret');
        const list = JSON.parse(text);
        const image = Object.fromEntries(list.image.map((p: any) => [p.id, p]));
        expect(image.bfl).toMatchObject({ configured: true, default: true, minorsPhotos: { allowed: false } });
        expect(image.openai.minorsPhotos.allowed).toBe(true);
        expect(image.google.minorsPhotos.allowed).toBe(false); // even though someone listed it
        expect(list.text.map((p: any) => p.id)).toEqual(['openai', 'anthropic', 'google']);
    });

    it('leaves Google alone on the live site until the owner says it is 18+, even when someone brings their own key', async () => {
        const google = async () => JSON.parse(await (await realFetch(`${base}/api/ai/providers`, { headers: { 'x-gemini-key': 'own' } })).text()).text.find((p: any) => p.id === 'google').configured;
        setup({ GEMINI_API_KEY: 'g', OPENAI_API_KEY: 'sk-test', VERCEL_ENV: 'production' });
        expect(await google()).toBe(false);
        expect((await send('/api/ai/image', { type: 'panel', prompt: 'A cat', provider: 'google' })).status).toBe(503);
        expect(generateContent).not.toHaveBeenCalled();
        process.env.VERCEL_ENV = 'preview';
        expect(await google()).toBe(true);
        setup({ GEMINI_API_KEY: 'g', VERCEL_ENV: 'production', AI_GOOGLE_LIVE: 'yes' });
        expect(await google()).toBe(true);
    });

    it('reads aloud with ElevenLabs in the sound format the player expects', async () => {
        setup({ ELEVENLABS_API_KEY: 'el-test', ELEVENLABS_VOICE_ID: 'voice1' });
        answer = () => new Response(Buffer.from('sound'));
        const res = await send('/api/ai/speech', { text: 'Hello' });
        expect(await res.json()).toEqual({ base64Audio: Buffer.from('sound').toString('base64') });
        expect(calls[0].url).toBe('https://api.elevenlabs.io/v1/text-to-speech/voice1?output_format=pcm_24000');
    });
});

describe('reading aloud', () => {
    const SOUND = Buffer.from([1, 2, 3, 4, 5, 6]);
    /** A WAV file with an extra block before the sound, as some services add */
    const wav = (rate = 24000, claimedSize = SOUND.length) => {
        const head = Buffer.alloc(36);
        head.write('RIFF', 0); head.write('WAVE', 8); head.write('fmt ', 12);
        head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
        head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
        const extra = Buffer.from([...Buffer.from('LIST'), 3, 0, 0, 0, 9, 9, 9, 0]);
        const data = Buffer.alloc(8);
        data.write('data', 0); data.writeUInt32LE(claimedSize, 4);
        return Buffer.concat([head, extra, data, SOUND]).toString('base64');
    };
    const spoken = (transcript: string, data = wav()) => json({ choices: [{ finish_reason: 'stop', message: { audio: { data, transcript } } }], usage: { prompt_tokens: 5, completion_tokens: 9 } });
    const read = (text: string) => send('/api/ai/speech', { text, voiceName: 'Zephyr' });

    it('works with only an OpenAI key, and hands the player bare sound', async () => {
        setup({ OPENAI_API_KEY: 'oa-test' });
        answer = () => spoken('where are you going mia');
        const res = await read('Where are you going, Mia?');
        expect(await res.json()).toEqual({ base64Audio: SOUND.toString('base64') });
        expect(calls).toHaveLength(1);
        expect(calls[0].url).toBe('https://api.openai.com/v1/chat/completions');
        expect(calls[0].body).toMatchObject({ model: 'gpt-audio-1.5', store: false, modalities: ['text', 'audio'], audio: { voice: 'alloy', format: 'wav' } });
        expect(calls[0].body.messages[1].content).toBe('<script>Where are you going, Mia?</script>');
    });

    it('tries again when OpenAI answers the words instead of reading them', async () => {
        setup({ OPENAI_API_KEY: 'oa-test' });
        const replies = ['I am going to the market to buy some bread!', 'Where are you going, Mia?'];
        answer = () => spoken(replies.shift()!);
        expect((await read('Where are you going, Mia?')).status).toBe(200);
        expect(calls).toHaveLength(2);
    });

    it('gives an error, not the wrong words, when OpenAI never reads the script', async () => {
        setup({ OPENAI_API_KEY: 'oa-test' });
        answer = () => spoken('Sorry, I cannot help with that.');
        const res = await read('Where are you going, Mia?');
        expect(res.status).toBe(500);
        expect((await res.json()).error).toBe('OpenAI did not read the words as written. Please try again.');
        expect(calls).toHaveLength(2);
    });

    it('checks scripts in other alphabets', async () => {
        setup({ OPENAI_API_KEY: 'oa-test' });
        answer = () => spoken('ミア、どこへ行くの');
        expect((await read('ミア、どこへ行くの？')).status).toBe(200);
        answer = () => spoken('市場へ行きます');
        expect((await read('ミア、どこへ行くの？')).status).toBe(500);
    });

    it('refuses sound that would play at the wrong speed', async () => {
        setup({ OPENAI_API_KEY: 'oa-test' });
        answer = () => spoken('Hello there', wav(44100));
        expect((await read('Hello there')).status).toBe(500);
    });

    it('prefers ElevenLabs, unless the owner chose OpenAI', async () => {
        answer = url => url.includes('elevenlabs') ? new Response(SOUND) : spoken('Hello');
        setup({ OPENAI_API_KEY: 'oa-test', ELEVENLABS_API_KEY: 'el-test' });
        await read('Hello');
        setup({ OPENAI_API_KEY: 'oa-test', ELEVENLABS_API_KEY: 'el-test', AI_SPEECH_PROVIDER: 'openai' });
        await read('Hello');
        expect(calls.map(call => new URL(call.url).host)).toEqual(['api.elevenlabs.io', 'api.openai.com']);
    });

    it('uses Google voices that are staying, and unwraps their sound file', async () => {
        setup({ GEMINI_API_KEY: 'g-test' });
        generateContent.mockResolvedValue({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/wav', data: wav(24000, 0xFFFFFFFF) } }] } }] });
        const res = await read('Hello');
        expect(await res.json()).toEqual({ base64Audio: SOUND.toString('base64') });
        expect(generateContent.mock.calls[0][0].model).toBe('gemini-3.8-flash-lite-tts');

        const { PROVIDERS } = await import('../ai/providers');
        const google = PROVIDERS.find(p => p.id === 'google')!;
        expect(google.model('speech', { googleModel: 'gemini-3.1-flash-tts-preview' })).toBe('gemini-3.8-flash-lite-tts');
        expect(google.model('speech', { googleModel: 'gemini-3.8-flash-tts' })).toBe('gemini-3.8-flash-tts');
    });
});

describe('drawing with FLUX', () => {
    const cast = [{ id: 'person-1', name: 'Mia', description: 'Curly red hair, green coat' }];
    const places = [{ id: 'place-1', name: 'Kitchen', description: 'Small and sunny.', landmarks: ['stove', 'window', 'blue door'] }];
    const panel = { number: 2, placeId: 'place-1', shot: 'medium', time: 'evening', characters: [{ id: 'person-1', side: 'left' }], action: 'Mia opens the oven', caption: 'SECRET CAPTION', dialogue: [{ characterId: 'person-1', text: 'SECRET LINE' }] };
    const request = {
        panel, cast, places, artStyle: 'Watercolor', containsMinors: false,
        references: [{ role: 'character', id: 'person-1', image: `data:image/jpeg;base64,${PNG}` }, { role: 'place', id: 'place-1', image: JPEG }, { role: 'previous-panel', image: JPEG }],
    };
    const flux = (statuses: any[], polling = 'https://api.eu1.bfl.ai/v1/get_result?id=1') => (url: string) => {
        if (url.endsWith('/v1/flux-3.1-image')) return json({ id: '1', polling_url: polling });
        if (url.includes('get_result')) return json(statuses.length > 1 ? statuses.shift() : statuses[0]);
        return new Response(Buffer.from(JPEG, 'base64'));
    };
    beforeEach(() => setup({ BFL_API_KEY: 'bfl-test' }));

    it('sends the references in order and keeps the finished picture itself', async () => {
        answer = flux([{ status: 'Pending' }, { status: 'Ready', result: { sample: 'https://delivery.example/1.jpg' } }]);
        const res = await send('/api/ai/image', request);
        expect(await res.json()).toEqual({ imageUrl: `data:image/jpeg;base64,${JPEG}`, provider: 'bfl', model: 'flux-3.1-image' });
        const { body } = calls[0];
        expect(body.images).toEqual([`data:image/png;base64,${PNG}`, `data:image/jpeg;base64,${JPEG}`, `data:image/jpeg;base64,${JPEG}`]);
        expect(body.aspect_ratio).toBe('3:4');
        expect(body.prompt).toMatch(/Image 1: character sheet of Mia.*Image 2: Kitchen.*Image 3: the panel just before/);
        for (const part of ['stove, window, blue door', 'left side: Mia', 'TIME OF DAY: evening', 'Mia opens the oven', 'Watercolor', 'Do not draw any lettering', 'No frame, border']) expect(body.prompt).toContain(part);
        expect(body.prompt).not.toContain('SECRET');
        // The key goes to the company only, not to wherever the picture is stored
        expect(calls.at(-1)!.headers['x-key']).toBeUndefined();
    }, 15000);

    it('lets the real face win over the sheet, and says so only when there is one', async () => {
        answer = flux([{ status: 'Ready', result: { sample: 'https://delivery.example/1.jpg' } }]);
        await send('/api/ai/image', { ...request, references: [...request.references, { role: 'face', id: 'person-1', image: JPEG }] });
        expect(calls[0].body.prompt).toMatch(/Image 1: character sheet of Mia, the only guide to their build.*Image 4: close-up photo of Mia/);
        expect(calls[0].body.prompt).toContain('Keep each real face');
        calls.length = 0;
        await send('/api/ai/image', request);
        expect(calls[0].body.prompt).toContain('the only guide to their face');
        expect(calls[0].body.prompt).not.toContain('Keep each real face');
    });

    it('reports a refused picture, and never sends the key to another address', async () => {
        answer = flux([{ status: 'Content Moderated', result: null }]);
        const refused = await send('/api/ai/image', request);
        expect(refused.status).toBe(422);
        expect(await refused.json()).toMatchObject({ code: 'blocked' });
        calls = [];
        answer = flux([], 'https://bfl.ai.evil.example/get_result');
        expect((await send('/api/ai/image', request)).status).toBe(500);
        expect(calls).toHaveLength(1);
    }, 15000);

    it('explains what is wrong with a request', async () => {
        const { containsMinors, ...unanswered } = request;
        for (const body of [unanswered, { ...request, references: [{ role: 'boss', image: JPEG }] }, { ...request, references: [{ role: 'place', image: 'https://example.com/a.jpg' }] }, { ...request, aspectRatio: '7:1' }, { type: 'panel' }, { ...request, references: Array(10).fill(request.references[1]) }]) {
            const res = await send('/api/ai/image', body);
            expect(res.status).toBe(400);
            expect((await res.json()).error).toBeTruthy();
        }
        expect(calls).toHaveLength(0);
    });
});

describe("photos of children", () => {
    const photos = { photos: [JPEG], containsMinors: true };

    it('go nowhere until a service is approved', async () => {
        setup({ OPENAI_API_KEY: 'sk-test', BFL_API_KEY: 'bfl-test', GEMINI_API_KEY: 'g', AI_MINORS_PHOTOS_OK: 'google' });
        for (const [path, body] of [
            ['/api/ai/read-photos', photos],
            ['/api/ai/read-photos', { ...photos, provider: 'openai' }],
            ['/api/ai/image', { type: 'character-sheet', containsMinors: true, references: [{ role: 'photo', image: JPEG }] }],
            ['/api/ai/image', { type: 'character-sheet', containsMinors: true, provider: 'google', references: [{ role: 'photo', image: JPEG }] }],
            ['/api/ai/analyze-image', { imageBase64: JPEG, containsMinors: true }],
        ] as const) {
            const res = await send(path, body);
            expect(res.status).toBe(422);
            expect(await res.json()).toMatchObject({ code: 'not_allowed_for_minors' });
        }
        expect(calls).toHaveLength(0);
        expect(generateContent).not.toHaveBeenCalled();
    });

    it('go only to the approved service, even when another is the default', async () => {
        setup({ OPENAI_API_KEY: 'sk-test', BFL_API_KEY: 'bfl-test', AI_IMAGE_PROVIDER: 'bfl', AI_MINORS_PHOTOS_OK: 'openai' });
        answer = () => json({ data: [{ b64_json: JPEG }] });
        const res = await send('/api/ai/image', { type: 'character-sheet', containsMinors: true, references: [{ role: 'photo', image: JPEG }] });
        expect((await res.json()).provider).toBe('openai');
        expect(calls.map(c => new URL(c.url).host)).toEqual(['api.openai.com']);
        expect(calls[0].body.prompt).toContain('keep them fully clothed');
    });

    const kidPhoto = JPEG.slice(0, 4) + 'A'.repeat(400);
    const kidPage = { type: 'story', selectedGenre: 'High Fantasy', beat: { scene: 'HERO waves' }, heroVisuals: `A young child whose appearance is defined by this photo: ${kidPhoto}` };

    // The earlier kids mode did this, and a copy of it can still be open in a browser
    it.each(['', 'openai'])('pasted into a description are always left out, and the page is still drawn (approved: "%s")', async approved => {
        setup({ GEMINI_API_KEY: 'g', OPENAI_API_KEY: 'sk-test', AI_TEXT_PROVIDER: 'google', AI_IMAGE_PROVIDER: 'google', AI_MINORS_PHOTOS_OK: approved });
        generateContent.mockResolvedValue({ text: '{"caption":"c","scene":"s","focus_char":"hero"}', candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: PNG } }] } }] });
        const drawn = await send('/api/gemini/image', kidPage);
        expect(drawn.status).toBe(200);
        expect((await send('/api/gemini/beat', { pageNum: 1, selectedGenre: 'High Fantasy', heroVisuals: kidPage.heroVisuals, cast: { hero: { look: kidPage.heroVisuals } } })).status).toBe(200);
        const sent = JSON.stringify([generateContent.mock.calls, calls]);
        expect(sent).toContain('A young child');
        expect(sent).not.toContain('A'.repeat(50));
    });
});

describe('photos to storyboard', () => {
    beforeEach(() => setup({ OPENAI_API_KEY: 'sk-test' }));

    it('needs sign-in and an answer about under-18s', async () => {
        expect((await send('/api/ai/read-photos', { photos: [JPEG], containsMinors: false }, {})).status).toBe(401);
        expect((await send('/api/ai/storyboard', {}, {})).status).toBe(401);
        expect((await send('/api/ai/read-photos', { photos: [JPEG] })).status).toBe(400);
        expect((await send('/api/ai/read-photos', { photos: [], containsMinors: false })).status).toBe(400);
        expect(calls).toHaveLength(0);
    });

    it('finds the people and places, with ids the app can rely on', async () => {
        const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
        answer = () => openaiText(JSON.stringify({
            people: [{ description: 'Tall, gray beard', looksUnder18: false, photos: [1, 2, 9], seen: [{ photo: 2, head: box(500, 100, 600, 300), body: box(400, 100, 700, 900) }, { photo: 9, head: box(0, 0, 500, 500), body: box(0, 0, 500, 500) }, { photo: 1, head: box(0, 0, 0, 0), body: box(0, 0, 0, 0) }] }],
            places: [{ name: 'Old pier', description: 'A pier', landmarks: ['boat', 'lamp'], photos: [2] }],
            photos: [{ photo: 2, summary: 'He waves' }],
        }));
        const res = await send('/api/ai/read-photos', { photos: [JPEG, PNG], containsMinors: false });
        expect(await res.json()).toEqual({
            people: [{ id: 'person-1', description: 'Tall, gray beard', looksUnder18: false, photos: [1, 2], seen: [{ photo: 2, head: { x: 0.5, y: 0.1, w: expect.closeTo(0.1), h: expect.closeTo(0.2) }, body: { x: 0.4, y: 0.1, w: expect.closeTo(0.3), h: expect.closeTo(0.8) } }] }],
            places: [{ id: 'place-1', name: 'Old pier', description: 'A pier', landmarks: ['boat', 'lamp'], photos: [2] }],
            photos: [{ photo: 1, summary: '' }, { photo: 2, summary: 'He waves' }],
            provider: 'openai', model: 'gpt-6-luna',
        });
        expect(calls[0].body.input[0].content.filter((p: any) => p.type === 'input_image')).toHaveLength(2);
    });

    const plan = { premise: 'A lost boat', panelCount: 2, language: 'Spanish', cast: [{ id: 'person-1', name: 'Leo', description: 'Gray beard' }], places: [{ id: 'place-1', description: 'A pier', landmarks: ['boat', 'lamp'] }] };
    const panel = { placeId: 'place-1', shot: 'wide', time: 'night', characters: [{ id: 'person-1', side: 'left' }, { id: 'ghost', side: 'right' }], action: 'Leo looks out', caption: '', dialogue: [{ characterId: 'person-1', text: 'Hola' }] };

    it('plans the panels in order, using only the given cast and places', async () => {
        answer = () => openaiText(JSON.stringify({ title: 'El barco', panels: [panel, { ...panel, placeId: 'moon', time: 'noonish' }, panel] }));
        const board = await (await send('/api/ai/storyboard', plan)).json();
        expect(board.title).toBe('El barco');
        expect(board.panels.map((p: any) => p.number)).toEqual([1, 2]);
        expect(board.panels[1].placeId).toBe('place-1');
        expect(board.panels.map((p: any) => p.time)).toEqual(['night', 'day']);
        expect(board.panels[0].characters).toEqual([{ id: 'person-1', side: 'left' }]);
        const prompt = calls[0].body.input[0].content[0].text;
        for (const part of ['A lost boat', 'exactly 2 panels', 'boat, lamp', 'Spanish']) expect(prompt).toContain(part);
    });

    it('fails clearly on a bad request, a short answer or an unreadable one', async () => {
        for (const change of [{ premise: '' }, { cast: [] }, { places: [] }, { panelCount: 99 }, { cast: [plan.cast[0], plan.cast[0]] }]) {
            expect((await send('/api/ai/storyboard', { ...plan, ...change })).status).toBe(400);
        }
        expect(calls).toHaveLength(0);
        for (const reply of [JSON.stringify({ title: 't', panels: [panel] }), 'not json']) {
            answer = () => openaiText(reply);
            expect((await send('/api/ai/storyboard', plan)).status).toBe(500);
        }
    });
});

describe('short stories', () => {
    beforeEach(() => setup({ OPENAI_API_KEY: 'sk-test', BFL_API_KEY: 'bfl-test' }));
    const ask = { premise: 'A late train', length: 'quick', cast: [{ id: 'nell', name: 'Nell', description: 'Pencil in her hair' }], places: [{ id: 'station', name: 'Station', description: 'A stove', landmarks: [] }] };

    it('writes a story and changes a paragraph, for people who are signed in', async () => {
        expect((await send('/api/ai/story', ask, {})).status).toBe(401);
        expect((await send('/api/ai/rewrite', {}, {})).status).toBe(401);
        expect((await send('/api/ai/story', { ...ask, premise: '' })).status).toBe(400);
        expect(calls).toHaveLength(0);
        const shot = { action: 'Nell waits', placeId: 'station', characters: [{ id: 'nell', side: 'left' }] };
        answer = () => openaiText(JSON.stringify({ title: 'Late', line: '', realPeople: false, ending: 'She leaves.', cover: shot, pictures: [{ ...shot, shot: 'wide', time: 'night', beside: true }], parts: [{ kind: 'paragraph', text: 'word '.repeat(400) }, { kind: 'picture', text: '' }] }));
        const res = await send('/api/ai/story', ask);
        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({ title: 'Late', provider: 'openai', blocks: [{ kind: 'text' }, { kind: 'picture', picture: 0, beside: true }], pictures: [{ placeId: 'station' }] });
        answer = () => openaiText(JSON.stringify({ text: 'Short.' }));
        expect(await (await send('/api/ai/rewrite', { text: 'A long one.', change: 'shorter', before: 'It was late.' })).json()).toMatchObject({ text: 'Short.' });
        expect(calls[1].body.input[0].content[0].text).toContain('It was late.');
    });
});

describe('public people', () => {
    beforeEach(() => setup({ OPENAI_API_KEY: 'sk-test', BFL_API_KEY: 'bfl-test' }));
    const ask = { premise: 'A late train', panelCount: 1, cast: [{ id: 'p', name: 'The passenger', description: 'A man with an umbrella' }], places: [{ id: 's', name: 'Station', description: '', landmarks: [] }] };
    const asked = () => calls[0].body.input[0].content[0].text as string;

    it('has the writer judge a story with a real person in it, and stops when it says no', async () => {
        answer = () => openaiText(JSON.stringify({ notAllowed: 'campaign' }));
        for (const [path, body] of [['story', ask], ['storyboard', ask], ['suggest-cast', ask], ['rewrite', { text: 'He waved.', change: 'shorter' }]] as const) {
            calls.length = 0;
            const res = await send(`/api/ai/${path}`, { ...body, figures: ['barack-obama'] });
            expect([path, res.status, (await res.json()).code]).toEqual([path, 422, 'blocked']);
            expect(asked()).toContain('Barack Obama (44th US president)');
            expect(calls[0].body.text.format.schema.required[0]).toBe('notAllowed');
        }
    });
    it('notices names nobody declared, and leaves other stories alone', async () => {
        answer = () => openaiText(JSON.stringify({ notAllowed: 'harm' }));
        expect((await send('/api/ai/story', { ...ask, premise: 'EMMANUEL MACRON takes the train' })).status).toBe(422);
        calls.length = 0;
        await send('/api/ai/story', ask);
        expect(asked()).not.toContain('REAL PEOPLE');
    });
    it('draws nobody from the library until the scene was checked', async () => {
        const drawing = { type: 'illustration', panel: { action: 'He waits', characters: [{ id: 'p', side: 'left' }] }, cast: [{ id: 'p', name: 'Abraham Lincoln', description: 'Tall' }] };
        for (const [said, status] of [['degrading', 422], ['', 500]] as const) {
            calls.length = 0;
            answer = () => openaiText(JSON.stringify({ notAllowed: said }));
            expect((await send('/api/ai/image', drawing)).status).toBe(status);
            expect(calls.every(c => c.url.includes('openai'))).toBe(true);
        }
    });

    describe('who are only drawn as satire cartoons', () => {
        const pixels = async (r: number) => (await sharp({ create: { width: 800, height: 800, channels: 3, background: { r, g: 200, b: 200 } } }).jpeg().toBuffer()).toString('base64');
        const biden = { type: 'illustration', provider: 'bfl', artStyle: 'a real photograph', figures: ['joe-biden'], panel: { action: 'He eats ice cream', characters: [{ id: 'p', side: 'left' }] }, cast: [{ id: 'p', name: 'Joe Biden', description: 'Slim' }] };
        const google = () => generateContent.mock.calls;
        let reply: any;
        beforeEach(async () => {
            setup({ OPENAI_API_KEY: 'sk-test', BFL_API_KEY: 'bfl-test', GEMINI_API_KEY: 'g-test' });
            const data = await pixels(200);
            reply = { candidates: [{ content: { parts: [{ text: 'Here' }, { inlineData: { mimeType: 'image/jpeg', data } }] } }] };
            answer = url => url.includes('openai') ? openaiText(JSON.stringify({ notAllowed: 'no' })) : json({});
            generateContent.mockReset().mockImplementation(async () => reply);
        });

        it('go to Google as a cartoon whatever was asked for, and come back labeled', async () => {
            const res = await send('/api/ai/image', biden), body = await res.json();
            expect([res.status, body.provider, body.model]).toEqual([200, 'google', 'gemini-nano-banana-3']);
            const asked = JSON.stringify(google()[0][0]);
            expect(asked).toContain('hand-drawn newspaper cartoon');
            expect(asked).not.toContain('a real photograph');
            const at = async (left: number, top: number) => (await sharp(Buffer.from(body.imageUrl.split(',')[1], 'base64')).extract({ left, top, width: 1, height: 1 }).raw().toBuffer())[0];
            expect(await at(250, 740)).toBeLessThan(100); // the dark label
            expect(await at(600, 100)).toBeGreaterThan(190);
        });
        it('are left alone on a character sheet, which readers never see', async () => {
            const { imageUrl } = await (await send('/api/ai/image', { ...biden, type: 'character-sheet', panel: undefined, prompt: 'CHARACTER: Joe Biden' })).json();
            expect(imageUrl).toBe(`data:image/jpeg;base64,${await pixels(200)}`);
        });
        it('say so when Google refuses, or when the label can’t be added', async () => {
            reply = { candidates: [{ finishReason: 'IMAGE_SAFETY' }] };
            expect((await send('/api/ai/image', biden)).status).toBe(422);
            reply = { promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } };
            expect((await send('/api/ai/image', biden)).status).toBe(422);
            reply = { candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/jpeg', data: 'UElD' } }] } }] };
            const res = await send('/api/ai/image', biden);
            expect([res.status, (await res.json()).imageUrl]).toEqual([500, undefined]);
        });
        it('never come from Google with a photo of a child, or through the older address', async () => {
            expect((await send('/api/ai/image', { ...biden, containsMinors: true })).status).toBe(422);
            expect((await send('/api/ai/image', { beat: { scene: 'Joe Biden waves' }, selectedGenre: 'Comedy' })).status).toBe(422);
            expect(google()).toEqual([]);
        });
    });
});
