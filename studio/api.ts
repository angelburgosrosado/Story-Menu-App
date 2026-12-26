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

const ai = (job: Job, path: string, body: object) => send('POST', `/api/ai/${path}`, { ...body, provider: getChoices()[job] });
export const readPhotos = (body: object) => ai('text', 'read-photos', body);
export const suggestCast = (body: object) => ai('text', 'suggest-cast', body);
export const planStoryboard = (body: object) => ai('text', 'storyboard', body);
export const findHeads = (body: object): Promise<{ heads: Head[] }> => ai('text', 'find-heads', body);
export const drawPicture = async (body: object): Promise<string> => (await ai('image', 'image', body)).imageUrl;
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
