// @vitest-environment jsdom
/** What the pages send about visits and crashes */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const sent: { path: string; body: any }[] = [];
let how = 'navigate', from = '';
beforeEach(() => {
    vi.resetModules(); sent.length = 0; how = 'navigate'; from = '';
    vi.stubGlobal('fetch', async (path: string, init: any) => { sent.push({ path, body: JSON.parse(init.body) }); return new Response(null, { status: 204 }); });
    vi.spyOn(document, 'referrer', 'get').mockImplementation(() => from);
    (performance as any).getEntriesByType = () => [{ type: how }];
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const arrives = async (returning = false) => { const { countPage } = await import('../visits'); countPage('home', returning); countPage('pricing'); return sent.map(s => s.body.arrived); };

describe('a visit', () => {
    it('is counted once, for the first page', async () => { expect(await arrives()).toEqual([true, false]); });
    it('counts from another site', async () => { from = 'https://www.google.com/'; expect(await arrives()).toEqual([true, false]); });
    it.each([['our own page', () => { from = `${window.location.origin}/pricing`; }], ['the checkout', () => { from = 'https://checkout.stripe.com/c/pay'; }], ['Google sign-in', () => { from = 'https://accounts.google.com/'; }], ['a reload', () => { how = 'reload'; }]])('is not new after %s', async (_name, set) => {
        set(); expect(await arrives()).toEqual([false, false]);
    });
    it('is not new when the app says they came back', async () => { expect(await arrives(true)).toEqual([false, false]); });
    it('leaves nothing in the browser', async () => { await arrives(); expect([document.cookie, localStorage.length, sessionStorage.length]).toEqual(['', 0, 0]); });
});

describe('a crash', () => {
    it('is reported without the rest of the address, and at most three times', async () => {
        const { reportCrash } = await import('../visits');
        for (let i = 0; i < 5; i++) reportCrash(new TypeError('x is undefined'), true);
        expect(sent).toHaveLength(3);
        expect(sent[0]).toEqual({ path: '/api/problem', body: { what: 'TypeError: x is undefined', page: '/', crashed: true } });
    });
    it('is not a lost connection or someone else’s script', async () => {
        (await import('../visits')).watchForErrors();
        const fail = (message: string, filename: string) => window.dispatchEvent(new ErrorEvent('error', { message, filename, error: new Error(message) }));
        fail('Failed to fetch', `${window.location.origin}/assets/a.js`);
        fail('boom', 'chrome-extension://abc/x.js');
        expect(sent).toHaveLength(0);
        fail('boom', `${window.location.origin}/assets/a.js`);
        expect(sent).toHaveLength(1);
    });
});
