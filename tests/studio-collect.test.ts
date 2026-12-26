/** What the Studio does when the answer to a drawing request is lost */
import 'fake-indexeddb/auto';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../studio/pictures', async (original) => ({
    ...(await original<any>()), shrink: async (blob: Blob) => blob, sizeOf: async () => ({ width: 4, height: 3 }),
}));
import * as local from '../studio/localStore';
import { collectDrawings, drawPanel, drawSheet } from '../studio/make';
import { closeAll, Session, setUser } from '../studio/session';
import { newMember, newPanel } from '../studio/story';

const PICTURE = 'data:image/jpeg;base64,/9j/AQID';
const json = (body: any, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
let asked: string[], kept: Map<string, any>, online: boolean;
/** What the drawing request itself comes back with. The server has started by then. */
let answer: (id: string) => Promise<Response>;
const lost = async (): Promise<Response> => { throw new TypeError('Load failed'); };

beforeEach(() => {
    // The wait between two looks at the server
    const wait = globalThis.setTimeout;
    vi.stubGlobal('setTimeout', (work: () => void, ms?: number) => wait(work, ms === 3000 ? 2 : ms));
    closeAll(); setUser(null);
    [asked, kept, online] = [[], new Map(), true];
    answer = lost;
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
    vi.stubGlobal('fetch', async (path: string, init: any = {}) => {
        if (!online) throw new TypeError('Load failed');
        if (path === '/api/ai/image') {
            const { keepAs } = JSON.parse(init.body);
            asked.push(keepAs);
            return answer(keepAs);
        }
        const id = path.match(/^\/api\/ai\/drawings\/(.+)$/)?.[1];
        if (!id) return json({}, 404);
        if (init.method === 'DELETE') { kept.delete(id); return json({}); }
        return kept.has(id) ? json(kept.get(id)) : json({ error: 'Not found', code: 'not_found' }, 404);
    });
});
afterEach(() => { vi.unstubAllGlobals(); });

const comic = () => {
    const session = Session.create();
    session.update(s => ({ ...s, premise: 'A map', cast: [newMember({ name: 'Nora', description: 'A sailor' })], panels: [newPanel({ action: 'A boat' })] }));
    return { session, panel: session.story.panels[0].id };
};
const start = (status: object) => async (id: string) => { kept.set(id, status); return lost(); };

describe('a drawing whose answer is lost', () => {
    it('is collected as soon as it is finished', async () => {
        const { session, panel } = comic();
        answer = start({ status: 'drawing' });
        const drawing = drawPanel(session, panel, null);
        await vi.waitFor(() => expect(kept.size).toBe(1));
        kept.set(asked[0], { status: 'done', imageUrl: PICTURE });
        expect(await drawing).toBe(true);
        expect(session.story.panels[0].picture).toBe(asked[0]);
        expect(await session.file(asked[0])).toBeTruthy();
        await vi.waitFor(() => expect(kept.size).toBe(0));
        expect(session.awaited).toEqual([]);
    });

    it('is collected when the answer breaks off halfway', async () => {
        const { session, panel } = comic();
        answer = async id => { kept.set(id, { status: 'done', imageUrl: PICTURE }); return new Response('{"imageUrl":"data:ima', { status: 200 }); };
        expect(await drawPanel(session, panel, null)).toBe(true);
        expect(session.story.panels[0].picture).toBe(asked[0]);
    });

    it('is collected after the page was closed and opened again', async () => {
        const { session, panel } = comic();
        const cast = session.story.cast[0].id;
        answer = id => { kept.set(id, { status: 'done', imageUrl: PICTURE }); return new Promise(() => {}); };
        void drawPanel(session, panel, null);
        void drawSheet(session, 'cast', cast, null);
        await vi.waitFor(() => expect(asked).toHaveLength(2));
        closeAll();
        const again = await Session.load(session.id);
        expect(again).not.toBe(session);
        expect(again.awaited).toHaveLength(2);
        await collectDrawings(again);
        expect(asked).toHaveLength(2);
        expect(again.story.panels[0].picture).toBeTruthy();
        expect(again.story.cast[0].sheet).toBeTruthy();
        const saved = await local.getStory(session.id);
        expect([saved?.awaited, saved?.story.panels[0].picture]).toEqual([[], again.story.panels[0].picture]);
    });

    it('still says which photos it came from', async () => {
        const { session, panel } = comic();
        const drawn = { id: crypto.randomUUID(), kind: 'panel' as const, of: panel, fromPhoto: true, plan: null, madeFrom: { ids: ['a-photo'], child: true } };
        kept.set(drawn.id, { status: 'done', imageUrl: PICTURE });
        await session.expect(drawn);
        closeAll();
        const again = await Session.load(session.id);
        await collectDrawings(again);
        expect(again.story.panels[0]).toMatchObject({ picture: drawn.id, fromPhoto: true, madeFrom: drawn.madeFrom });
    });

    it('is collected, not bought again, when Draw is pressed after a long time offline', async () => {
        const { session, panel } = comic();
        answer = async id => { kept.set(id, { status: 'done', imageUrl: PICTURE }); online = false; return lost(); };
        expect(await drawPanel(session, panel, null)).toBe(false);
        expect(session.getView().errors[`panel:${panel}`].code).toBe('waiting');
        expect(session.awaited).toHaveLength(1);
        online = true;
        expect(await drawPanel(session, panel, null)).toBe(true);
        expect(asked).toHaveLength(1);
        expect(session.story.panels[0].picture).toBe(asked[0]);
    });

    it('says so when it failed or was never started, and can be asked for again', async () => {
        const { session, panel } = comic();
        answer = start({ status: 'failed', error: 'FLUX is down.', refunded: true });
        expect(await drawPanel(session, panel, null)).toBe(false);
        expect(session.getView().errors[`panel:${panel}`].message).toBe('FLUX is down. Your tokens were given back.');
        answer = lost;
        expect(await drawPanel(session, panel, null)).toBe(false);
        expect(session.getView().errors[`panel:${panel}`].code).toBe('offline');
        expect(session.awaited).toEqual([]);
        answer = async () => json({ imageUrl: PICTURE });
        expect(await drawPanel(session, panel, null)).toBe(true);
        expect(new Set(asked).size).toBe(3);
    });

    it('shows an ordinary refusal at once', async () => {
        const { session, panel } = comic();
        answer = async () => json({ error: 'x' }, 402);
        expect(await drawPanel(session, panel, null)).toBe(false);
        expect(session.getView().errors[`panel:${panel}`].status).toBe(402);
        expect(session.awaited).toEqual([]);
    });
});
