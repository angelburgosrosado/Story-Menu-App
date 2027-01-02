/** News shorts on the real server app and a real Postgres engine, with a stand-in for the writer that looks things up. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Server } from 'http';

vi.hoisted(() => { Object.assign(process.env, { VERCEL: '1', DATABASE_URL: 'postgres://stand-in@db.example/app', ADMIN_EMAIL: 'boss@example.com' }); });
vi.mock('pg', async () => (await import('./neon')).pgDriver);
vi.mock('../middleware/rateLimit', async (original) => {
    const pass = (_req: any, _res: any, next: any) => next();
    return { ...(await original<any>()), generalLimiter: pass, aiGenerationLimiter: pass };
});
import { signIn, sql, startApp, stop } from './neon';
import { doubtAbout, enoughTicked, HOSTS, siteOf, sitesOf, startTicked, strayNumbers } from '../newsFacts';
import { costOf } from '../pricingIntelligence';

let server: Server, base = '', call: Awaited<ReturnType<typeof startApp>>['call'];
let ana: Record<string, string>, ben: Record<string, string>, boss: Record<string, string>;
const realFetch = globalThis.fetch;
/** What the writer was asked, and what it answers, one after the other */
let asked: any[], answers: any[];
const SEEN = ['https://www.nasa.gov/perihelion', 'https://apnews.com/sun?utm_source=openai', 'https://apnews.com/article/8c0870b9549ec039', 'https://www.space.com/earth-is-closest-to-the-sun', 'https://www.euronews.com/2027/01/02', 'https://feeds.bbc.co.uk/photo.jpg', 'https://www.bbc.co.uk/news/1', 'https://feeds.bbc.co.uk/x'];

beforeAll(async () => {
    ({ server, call } = await startApp());
    base = `http://127.0.0.1:${(server.address() as any).port}`;
    [ana, ben, boss] = [await signIn('ana'), await signIn('ben'), await signIn('boss')];
    for (const who of [ana, ben, boss]) await call('GET', '/api/user/profile?email=x', who);
}, 60000);
afterAll(() => stop(server));
beforeEach(() => {
    [asked, answers] = [[], []];
    vi.stubEnv('OPENAI_API_KEY', 'key');
    vi.stubGlobal('fetch', async (url: any, init: any) => {
        if (String(url).startsWith(base)) return realFetch(url, init);
        const body = JSON.parse(init.body);
        asked.push(body);
        return new Response(JSON.stringify({
            status: 'completed', usage: { input_tokens: 1000, output_tokens: 1000 },
            output: [
                ...(body.tools ? [{ type: 'web_search_call', action: { type: 'search', sources: SEEN.map(u => ({ type: 'url', url: u })) } }, { type: 'web_search_call', action: { type: 'open_page', url: SEEN[0] } }] : []),
                { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(answers.shift()) }] },
            ],
        }), { headers: { 'Content-Type': 'application/json' } });
    });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const nasa = { url: 'https://nasa.gov/perihelion/', name: 'NASA' }, ap = { url: 'https://apnews.com/sun', name: 'AP' };
const fact = (text: string, over: any = {}) => ({ kind: 'what', text, key: true, sources: [nasa, ap], differs: '', ...over });
const FACTS = {
    refuse: 'no', headline: 'Earth is closest to the sun', serious: false, facts: [
        fact('Earth is 147,099,000 km from the sun on January 2, 2027.'), fact('This point is called perihelion.'),
        fact('Seasons come from the tilt of Earth.', { differs: 'Another paper says 24 degrees' }), fact('A made-up address.', { sources: [{ url: 'https://apnews.com/invented', name: 'AP' }] }),
    ],
};
const CARDS = { hook: 'We are closest to the sun today', big: '147,099,000 km', what: 'Earth reached perihelion.', why: 'The orbit is not a circle.', close: 'Wave at the sun.', scene: 'He flies a kite', caption: 'Closer than ever this year.' };
const newId = () => crypto.randomUUID();
const tokens = async () => (await sql(`SELECT tokens FROM users WHERE email = 'ana@example.com'`)).rows[0].tokens;
const look = async (id = newId(), answer: any = FACTS, topic = 'earth closest to the sun') => { answers.push(answer); return call('POST', '/api/ai/news-facts', ana, { id, topic }); };
const write = (id: string, over: any = {}) => call('POST', '/api/ai/news-short', ana, { id, ticked: ['f1', 'f2'], host: 'benjamin-franklin', language: 'en', confirmed: true, ...over });

describe('the facts', () => {
    it('only keeps pages the search really saw, and marks what is in doubt', async () => {
        const before = await tokens();
        const { status, body } = await look();
        expect(status).toBe(200);
        expect(asked[0]).toMatchObject({ tools: [{ type: 'web_search' }], tool_choice: 'required' });
        expect(body.facts.map((f: any) => f.id)).toEqual(['f1', 'f2', 'f3']);
        expect(body.facts[0].sources.map((s: any) => s.url)).toEqual(['https://www.nasa.gov/perihelion', 'https://apnews.com/sun']);
        expect(startTicked(body.facts)).toEqual(['f1', 'f2']);
        expect(await tokens()).toBe(before - 8);
        const { rows: [log] } = await sql('SELECT cost_usd FROM ai_usage_logs ORDER BY id DESC LIMIT 1');
        expect(Number(log.cost_usd)).toBeCloseTo(0.0106, 4);
    });

    it('refuses stories that are off limits, gives the tokens back and keeps nothing', async () => {
        const before = await tokens(), id = newId();
        const { status, body } = await look(id, { refuse: 'campaign', headline: '', serious: false, facts: [] });
        expect([status, body.code, body.refunded]).toEqual([422, 'blocked', true]);
        expect(await tokens()).toBe(before);
        expect((await call('GET', `/api/news/pieces/${id}`, ana)).status).toBe(400);
    });

    it('does not look up a closed topic', async () => {
        await sql(`INSERT INTO news_blocked (words) VALUES ('Flat Earth')`);
        expect((await look(newId(), FACTS, 'Is the flat earth real?')).status).toBe(422);
        expect(asked).toHaveLength(0);
    });

    it('belongs to the person who asked', async () => {
        const id = newId();
        await look(id);
        expect((await call('GET', `/api/news/pieces/${id}`, ana)).body.headline).toBe('Earth is closest to the sun');
        expect((await call('GET', `/api/news/pieces/${id}`, ben)).status).toBe(400);
        answers.push(FACTS);
        expect((await call('POST', '/api/ai/news-facts', ben, { id, topic: 'something else' })).status).toBe(400);
        expect((await call('POST', '/api/ai/news-facts', {}, { id, topic: 'something' })).status).toBe(401);
    });
});

describe('the cards', () => {
    it('are written from the ticked facts alone, and kept once the check finds nothing', async () => {
        const id = newId();
        await look(id);
        answers.push(CARDS, { problems: [] });
        const { body } = await write(id, { ticked: ['f1', 'f2', 'invented'] });
        expect(body).toMatchObject({ cards: { hook: CARDS.hook }, problems: [] });
        const prompt = asked[1].input[0].content[0].text;
        expect(prompt).toContain('147,099,000');
        expect(prompt).not.toContain('tilt');
        const { approved } = (await sql('SELECT approved FROM news_pieces WHERE id = $1', [id])).rows[0];
        expect(approved).toMatchObject({ cards: { big: '147,099,000 km' } });
        expect(approved.facts).toHaveLength(2);
    });

    it('are written again when a number comes from nowhere', async () => {
        const id = newId();
        await look(id);
        answers.push({ ...CARDS, big: '93 million' }, { problems: [] }, CARDS, { problems: [] });
        expect((await write(id)).body.problems).toEqual([]);
        expect(asked[3].input[0].content[0].text).toContain('93 is not in the facts');
    });

    it('need a confirmed check, enough facts, fresh facts and a host from long ago', async () => {
        const id = newId();
        await look(id);
        for (const over of [{ confirmed: false }, { ticked: ['f1'] }, { host: 'mark-carney' }, { host: 'jimmy-carter' }]) expect((await write(id, over)).status).toBe(400);
        await sql(`UPDATE news_pieces SET checked_at = NOW() - INTERVAL '25 hours' WHERE id = $1`, [id]);
        expect((await write(id)).body.error).toContain('24 hours');
        expect(asked).toHaveLength(1);
    });

    it('are checked again after the creator changes them', async () => {
        const id = newId(), check = (cards: any) => call('POST', '/api/ai/news-check', ana, { id, ticked: ['f1', 'f2'], confirmed: true, cards, caption: '' });
        await look(id);
        answers.push({ problems: [] });
        expect((await check({ ...CARDS, why: 'It is 5 km closer.' })).body.problems).toEqual([{ part: 'why', problem: '5 is not in the facts you ticked.' }]);
        expect((await sql('SELECT approved FROM news_pieces WHERE id = $1', [id])).rows[0].approved).toBeNull();
        answers.push({ problems: [] });
        expect((await check(CARDS)).body.problems).toEqual([]);
        expect((await sql('SELECT approved FROM news_pieces WHERE id = $1', [id])).rows[0].approved.cards.why).toBe(CARDS.why);
        expect((await check({ ...CARDS, hook: '' })).status).toBe(400);
    });
});

describe('the reading link', () => {
    const shared = async () => {
        const id = newId();
        await look(id);
        answers.push(CARDS, { problems: [] });
        await write(id);
        const story = { format: 'news', title: 'Typed in the browser', language: 'en', readIn: 'en', cast: [], places: [], panels: [], photos: [], translations: {}, news: { host: 'benjamin-franklin', ticked: [], caption: '', cards: { ...CARDS, hook: 'The moon is cheese' } } };
        expect((await call('PUT', `/api/stories/${id}`, ana, { story, revision: 0 })).status).toBe(200);
        return { id, token: (await call('PUT', `/api/stories/${id}/share`, ana, { on: true })).body.shareToken };
    };
    const admin = (path: string, body?: any) => call(body ? 'POST' : 'GET', `/api/admin/news${path}`, boss, body);

    it('shows what passed the check on the server, not what the browser saved', async () => {
        const { token } = await shared(), { body } = await call('GET', `/api/stories/shared/${token}`);
        expect(body).toMatchObject({ title: CARDS.hook, news: { cards: { hook: CARDS.hook }, host: 'benjamin-franklin' } });
        expect(body.news.facts).toHaveLength(2);
        expect(JSON.stringify(body)).not.toMatch(/cheese|ana@/);
    });

    it('takes reports, and shows nothing once the piece is taken down', async () => {
        const { id, token } = await shared();
        expect((await call('POST', '/api/news/reports', {}, { token, message: 'The distance is wrong.' })).body).toEqual({ sent: true });
        expect((await call('POST', '/api/news/reports', {}, { token: 'nope', message: 'The distance is wrong.' })).status).toBe(400);
        expect((await call('GET', '/api/admin/news', ana)).status).toBe(403);
        const mine = (list: any) => list.body.pieces.find((p: any) => p.id === id);
        expect(mine(await admin(''))).toMatchObject({ headline: CARDS.hook, removed: false, reports: [{ message: 'The distance is wrong.' }] });
        expect(mine(await admin(`/pieces/${id}/reports-done`, {})).reports).toEqual([]);
        expect(mine(await admin(`/pieces/${id}`, { removed: true })).removed).toBe(true);
        expect((await call('GET', `/api/stories/shared/${token}`)).status).toBe(404);
        expect((await write(id)).status).toBe(422);
        const { closed } = (await admin('/closed', { words: 'Crypto Coin' })).body, { id: topic } = closed.find((c: any) => c.words === 'crypto coin');
        expect((await look(newId(), FACTS, 'A new crypto coin')).status).toBe(422);
        expect((await admin(`/closed/${topic}/open`, {})).body.closed.some((c: any) => c.words === 'crypto coin')).toBe(false);
    });

    it('goes with the story when it is deleted', async () => {
        const { id } = await shared();
        await call('DELETE', `/api/stories/${id}`, ana);
        expect((await sql('SELECT 1 FROM news_pieces WHERE id = $1', [id])).rows).toHaveLength(0);
    });
});

describe('in the news today', () => {
    const today = { stories: ['One', 'Two', 'Three'].map(title => ({ title, about: 'Why', serious: false, sources: [{ url: 'https://apnews.com/article/8c0870b9549ec039', name: 'AP' }, { url: 'https://space.com/earth-is-closest-to-the-sun', name: 'Space.com' }] })) };
    it('leaves out sad stories, and those that only rest on a list of headlines or a picture', async () => {
        const weak = { url: 'https://www.euronews.com/2027/01/02', name: 'Euronews' }, photo = { url: 'https://feeds.bbc.co.uk/photo.jpg', name: 'BBC' };
        const { tidyToday } = await import('../ai/news');
        expect(tidyToday({ stories: [...today.stories, { ...today.stories[0], title: 'Weak', sources: [weak, photo] }, { ...today.stories[0], title: 'War', serious: true }] }, SEEN).map(i => i.title)).toEqual(['One', 'Two', 'Three']);
    });
    it('knows an article by its number, with or without the title in the address', async () => {
        const { tidyToday } = await import('../ai/news');
        const at = (url: string) => tidyToday({ stories: [{ title: 'One', about: '', serious: false, sources: [{ url, name: 'AP' }] }] }, ['https://apnews.com/article/fa20009cd3acf4046fdb10996effae67']).length;
        expect(at('https://apnews.com/article/taiwan-new-year-fa20009cd3acf4046fdb10996effae67')).toBe(1);
        expect(at('https://apnews.com/article/taiwan-new-year-aa20009cd3acf4046fdb10996effae67')).toBe(0);
        expect(at('https://other.com/article/taiwan-new-year-fa20009cd3acf4046fdb10996effae67')).toBe(0);
    });
    const titles = (list: any) => list.items.map((i: any) => i.title);
    const list = async () => (await call('GET', '/api/news/today')).body;
    const admin = (path: string, body: any = {}, who = boss) => call('POST', `/api/admin/news/today/${path}`, who, body);
    const aged = (hours: number) => sql(`UPDATE news_today SET made_at = NOW() - INTERVAL '${hours} hours', asked_at = NOW() - INTERVAL '${hours} hours'`);
    const daily = (secret?: string) => call('GET', '/api/news/daily', secret ? { Authorization: `Bearer ${secret}` } : {});
    const SECRET = 'a-long-enough-secret';

    it('is looked up once for everyone, for free, and lasts until the next morning', async () => {
        const before = await tokens();
        expect(await list()).toMatchObject({ on: true, items: [], old: true });
        answers.push(today);
        expect((await call('POST', '/api/ai/news-today', ana)).body.items).toHaveLength(3);
        await aged(24);
        expect((await call('POST', '/api/ai/news-today', ben)).body.items).toHaveLength(3);
        expect(asked).toHaveLength(1);
        expect(await list()).toMatchObject({ old: false });
        expect(await tokens()).toBe(before);
        await aged(26);
        expect(await list()).toMatchObject({ old: true });
        await aged(31);
        expect((await list()).items).toEqual([]);
    });

    it('is made every morning, and only for the one who knows the secret', async () => {
        expect((await daily()).status).toBe(401);
        vi.stubEnv('CRON_SECRET', SECRET);
        expect([(await daily()).status, (await daily('something-else-entirely')).status]).toEqual([401, 401]);
        expect(asked).toHaveLength(0);
        await aged(23);
        answers.push({ stories: today.stories.map(s => ({ ...s, title: `New ${s.title}` })) });
        expect((await daily(SECRET)).body).toEqual({ result: 'done' });
        expect(titles(await list())).toEqual(['New One', 'New Two', 'New Three']);
        expect((await daily(SECRET)).body).toEqual({ result: 'not-now' });
        await aged(23);
        answers.push({ stories: [] });
        expect((await daily(SECRET)).body).toEqual({ result: 'too-few' });
        expect((await list()).items).toHaveLength(3);
    });

    it('can be refreshed by an admin at any time, but not twice at once', async () => {
        for (const path of ['refresh', 'add', 'remove']) expect((await admin(path, { topic: 'x y z', title: 'New One' }, ana)).status).toBe(403);
        await aged(1);
        answers.push(today);
        expect(titles((await admin('refresh')).body.today)).toEqual(['One', 'Two', 'Three']);
        expect((await admin('refresh')).body.error).toContain('already');
        await aged(1);
        answers.push({ stories: [] });
        expect((await admin('refresh')).body.error).toContain('last list stays');
        expect(asked).toHaveLength(2);
    });

    it('takes a story from an admin, on top for a day, whatever the morning brings', async () => {
        const story = { refuse: 'no', title: 'Breaking', about: 'Just in', serious: false, sources: today.stories[0].sources };
        answers.push(story);
        const { body } = await admin('add', { topic: 'https://apnews.com/article/8c0870b9549ec039' });
        expect(body.today.items[0]).toMatchObject({ title: 'Breaking', added: expect.any(Number) });
        await aged(1);
        answers.push(today);
        await admin('refresh');
        const shown = await list();
        expect(titles(shown)).toEqual(['Breaking', 'One', 'Two', 'Three']);
        expect(shown.items[0]).not.toHaveProperty('added');
        await aged(31);
        expect(titles(await list())).toEqual(['Breaking']);
        await sql(`UPDATE news_added SET created_at = NOW() - INTERVAL '25 hours'`);
        expect(titles(await list())).toEqual([]);
        await aged(1);
    });

    it('turns down a story that is off limits, closed or nowhere to be found', async () => {
        const none = { title: '', about: '', serious: false, sources: [] };
        answers.push({ ...none, refuse: 'harm' }, { ...none, refuse: 'no', title: 'Made up', sources: [{ url: 'https://apnews.com/article/invented-by-the-writer', name: 'AP' }] });
        expect([(await admin('add', { topic: 'the war' })).status, (await admin('add', { topic: 'made up' })).status, (await admin('add', { topic: 'the flat earth' })).status]).toEqual([422, 422, 422]);
        expect(asked).toHaveLength(2);
        expect(titles(await list())).toEqual(['One', 'Two', 'Three']);
    });

    it('loses what an admin takes off', async () => {
        expect(titles((await admin('remove', { title: 'Two' })).body.today)).toEqual(['One', 'Three']);
        for (const title of ['One', 'Three']) await admin('remove', { title });
        expect((await list()).items).toEqual([]);
    });

    it('is off on the live site until the owner turns it on', async () => {
        vi.stubEnv('VERCEL_ENV', 'production');
        expect((await call('GET', '/api/news/today')).body.on).toBe(false);
        expect((await look()).status).toBe(404);
        vi.stubEnv('NEWS_SHORTS_LIVE', 'yes');
        expect((await call('GET', '/api/news/today')).body.on).toBe(true);
    });
});

describe('the shared rules', () => {
    it('counts newsrooms, not pages', () => {
        expect([siteOf('https://feeds.bbc.co.uk/a'), siteOf('https://www.apnews.com/b'), siteOf('nope')]).toEqual(['bbc.co.uk', 'apnews.com', '']);
        const base = { id: 'f1', kind: 'what' as const, text: 'x', key: true };
        expect(doubtAbout({ ...base, sources: [{ url: 'https://www.bbc.co.uk/1', name: '' }, { url: 'https://feeds.bbc.co.uk/2', name: '' }] })).toBe('one-source');
        expect(doubtAbout({ ...base, key: false, sources: [{ url: 'https://www.bbc.co.uk/1', name: '' }] })).toBe('');
        expect(doubtAbout({ ...base, sources: [{ url: 'https://ces.tech/dates', name: 'CES', official: true }] })).toBe('');
        expect(sitesOf([{ url: 'https://apnews.com/a', name: 'AP' }, { url: 'https://local.com/b', name: 'Associated Press, in Local News' }])).toBe(1);
        const facts = [{ ...base, sources: [] }, { ...base, id: 'f2', key: false, sources: [] }, { ...base, id: 'f3', key: false, sources: [] }];
        expect([enoughTicked(facts, ['f1', 'f2']), enoughTicked(facts, ['f2', 'f3']), enoughTicked(facts, ['f1'])]).toEqual([true, false, false]);
    });
    it('reads 1,000 and 1000 as the same number', () => {
        expect(strayNumbers({ hook: '1000 steps', big: '3.5%', what: '', why: '', close: '12' }, ['1,000 steps', '3.5 percent'])).toEqual(['12']);
    });
    it('has hosts from long ago only, and a price for looking things up', () => {
        expect(HOSTS.every(h => h.group === 'Long ago')).toBe(true);
        expect(costOf('gpt-6-luna', { tokensIn: 0, tokensOut: 0, searches: 3 })).toBeCloseTo(0.03);
    });
});
