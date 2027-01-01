/** Calls to the server. The sign-in token is added to every /api/ request in index.tsx. */
import type { CastSource } from './story';
import type { Head, PublicStory, Story } from './types';
import { toBase64 } from './pictures';

export class ApiError extends Error {
    constructor(message: string, readonly status: number, readonly code: string, readonly body: any = {}) { super(message); }
}

const FALLBACK: Record<number, string> = {
    401: 'Sign in to use the AI services.',
    402: 'You’re out of tokens. Get more to keep going.',
    413: 'That was too large to send. Try fewer or smaller photos.',
    429: 'That was a lot of requests at once. Wait a minute and try again.',
};

const request = async (path: string, init: RequestInit = {}): Promise<Response> => {
    let res: Response;
    try {
        res = await fetch(path, init);
    } catch {
        throw new ApiError('No connection. Check your internet and try again.', 0, 'offline');
    }
    if (res.ok) return res;
    const body = await res.json().catch(() => ({}));
    const message = body.code === 'confirm_email' ? body.error : FALLBACK[res.status] && res.status !== 429 ? FALLBACK[res.status] : body.error || FALLBACK[res.status];
    throw new ApiError((message || 'Something went wrong on our side. Please try again.') + (body.refunded ? ' Your tokens were given back.' : ''), res.status, body.code || String(res.status), body);
};
export const send = async (method: string, path: string, body?: unknown): Promise<any> =>
    (await request(path, method === 'GET' ? {} : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) })).json();

// ── AI services ─────────────────────────────────────────────────────────────

export type Job = 'text' | 'image' | 'speech';
export interface Provider { id: string; name: string; configured: boolean; default?: boolean; minorsPhotos?: { allowed: boolean; note?: string } }
export type Providers = Record<Job, Provider[]>;

export const getProviders = async (): Promise<Providers> => (await request('/api/ai/providers')).json();

const CHOICES = 'story_menu_ai_services';
export const getChoices = (): Partial<Record<Job, string>> => {
    try { return JSON.parse(localStorage.getItem(CHOICES) || '{}') || {}; } catch { return {}; }
};
export const setChoice = (job: Job, provider: string | undefined) => localStorage.setItem(CHOICES, JSON.stringify({ ...getChoices(), [job]: provider }));

const ai = (job: Job, path: string, body: object) => send('POST', `/api/ai/${path}`, { provider: getChoices()[job], ...body });
/** People who are only drawn as satire cartoons need Google, which is not set up everywhere */
export const drawsCartoons = (providers: Providers | null): boolean => !!providers?.image?.some(p => p.id === 'google' && p.configured);
export const readPhotos = (body: object) => ai('text', 'read-photos', body);
export const suggestCast = (body: object) => ai('text', 'suggest-cast', body);
export const planStoryboard = (body: object) => ai('text', 'storyboard', body);
export const writeStory = (body: object) => ai('text', 'story', body);
export const rewrite = async (body: object): Promise<string> => (await ai('text', 'rewrite', body)).text;
export const findHeads = (body: object): Promise<{ heads: Head[] }> => ai('text', 'find-heads', body);

const LOOK_EVERY = 3000, UNKNOWN_TRIES = 3, OFFLINE_TRIES = 20;
const drawingAt = (id: string) => `/api/ai/drawings/${id}`;
/** Waits for a drawing the server is making or keeping. Null when it does not know it, so nothing was made or paid for. The error `waiting` means it can still be collected later. */
export const collectDrawing = async (id: string, enough = () => false): Promise<string | null> => {
    for (let unknown = 0, offline = 0; !enough();) {
        const found = await send('GET', drawingAt(id)).catch(e => e as Error);
        if (!(found instanceof Error)) {
            if (found.status === 'done') return found.imageUrl;
            if (found.status === 'failed') throw new ApiError(found.error + (found.refunded ? ' Your tokens were given back.' : ''), 0, 'failed');
            unknown = offline = 0;
        } else if (found instanceof ApiError && found.status === 404) {
            // The request may still be on its way
            if (++unknown >= UNKNOWN_TRIES) return null;
        } else if (++offline >= OFFLINE_TRIES || (found instanceof ApiError && found.status === 401)) {
            throw new ApiError('The connection was lost. If this drawing was started, it will show up here once you’re back online and signed in.', 0, 'waiting');
        }
        await new Promise(resolve => setTimeout(resolve, LOOK_EVERY));
    }
    return null;
};
/** The server can forget a drawing once it is kept here */
export const drawingKept = (id: string) => { void send('DELETE', drawingAt(id)).catch(() => {}); };

/** Asks for a drawing. When the phone locks or the connection drops, the answer is lost but the drawing is not, so it is collected instead. */
export const drawPicture = async (body: object, id: string): Promise<string> => {
    if (globalThis.navigator?.onLine === false) throw new ApiError('No connection. Check your internet and try again.', 0, 'offline');
    let settled = false, looking = false;
    let stopWatching = () => {};
    try {
        return await new Promise<string>((resolve, reject) => {
            const lost = (e: unknown) => collectDrawing(id, () => settled).then(url => url ? resolve(url) : reject(e), reject);
            ai('image', 'image', { ...body, keepAs: id }).then(answer => resolve(answer.imageUrl), e => {
                // Anything else is a real answer from the server
                const real = e instanceof ApiError && e.code !== 'offline' && e.code !== 'already_started';
                if (real) reject(e); else void lost(e instanceof ApiError ? e : new ApiError('The connection was lost. Please try again.', 0, 'offline'));
            });
            // Some phones never say that a request died while they were asleep
            const back = () => {
                if (document.visibilityState !== 'visible' || looking) return;
                looking = true;
                collectDrawing(id, () => settled).then(url => { looking = false; if (url) resolve(url); }, e => { looking = false; if (e.code === 'failed') reject(e); });
            };
            if (typeof document === 'undefined') return;
            document.addEventListener('visibilitychange', back);
            stopWatching = () => document.removeEventListener('visibilitychange', back);
        });
    } finally { settled = true; stopWatching(); }
};
export const speak = async (text: string): Promise<string> => (await ai('speech', 'speech', { text })).base64Audio;
// The server fills userEmail in from the sign-in, so the right account pays
export const translate = async (text: string, sourceLang: string, targetLang: string): Promise<string> =>
    (await send('POST', '/api/translation/execute', { text, sourceLang, targetLang, userEmail: '' })).translatedText;

// ── Saved comics ────────────────────────────────────────────────────────────

export interface SavedStory { id: string; title: string; revision: number; updatedAt: string; shared: boolean }
const at = (id: string, rest = '') => `/api/stories/${id}${rest}`;

export const cloud = {
    list: async (): Promise<SavedStory[]> => (await request('/api/stories')).json(),
    cast: async (): Promise<CastSource[]> => ((await (await request('/api/stories/cast')).json()) as any[]).map(s => ({ ...s, updatedAt: Date.parse(s.updatedAt) })),
    get: async (id: string): Promise<{ story: Story; revision: number; shareToken: string | null; files: string[] }> => (await request(at(id))).json(),
    save: (id: string, story: Story, revision: number): Promise<{ revision: number }> => send('PUT', at(id), { story, revision }),
    remove: (id: string) => send('DELETE', at(id)),
    share: async (id: string, on: boolean): Promise<string | null> => (await send('PUT', at(id, '/share'), { on })).shareToken,
    getFile: async (id: string, file: string): Promise<Blob> => (await request(at(id, `/files/${file}`))).blob(),
    putFile: async (id: string, file: string, blob: Blob) => send('PUT', at(id, `/files/${file}`), { mimeType: blob.type, base64: await toBase64(blob) }),
    tidy: (id: string, revision: number, keep: string[]) => send('POST', at(id, '/tidy'), { revision, keep }),
};

export const shared = {
    get: async (token: string): Promise<PublicStory> => (await request(`/api/stories/shared/${encodeURIComponent(token)}`)).json(),
    file: async (token: string, file: string): Promise<Blob> => (await request(`/api/stories/shared/${encodeURIComponent(token)}/files/${file}`)).blob(),
};
