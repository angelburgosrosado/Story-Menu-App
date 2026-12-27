/** The copy of the site kept for opening without a connection must be the site's own page, not one comic's. */
import { expect, it } from 'vitest';
import fs from 'fs';
import vm from 'vm';

it('keeps ordinary pages for offline use, but not a reading link’s page', async () => {
    const handlers: Record<string, (event: any) => void> = {}, kept: string[] = [];
    const caches = { open: async () => ({ put: async (key: string, page: any) => { kept.push(`${key} from ${page.path}`); } }), match: async () => undefined };
    const fetch = async ({ url }: any) => { const page = { ok: true, type: 'basic', path: new URL(url).pathname, clone: () => page }; return page; };
    vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), { URL, Response, caches, fetch, self: { location: { origin: 'https://www.story.menu' }, addEventListener: (name: string, run: any) => { handlers[name] = run; } } });
    const open = async (path: string) => {
        let answer: any;
        handlers.fetch({ request: { method: 'GET', mode: 'navigate', url: `https://www.story.menu${path}` }, respondWith: (a: any) => { answer = a; } });
        const page = await answer;
        await new Promise(resolve => setTimeout(resolve));
        return page.path;
    };
    expect(await open('/read/abc')).toBe('/read/abc');
    expect(kept).toEqual([]);
    await open('/pricing');
    expect(kept).toEqual(['/index.html from /pricing']);
});
