/**
 * Draws the portraits of the library of public people (publicPeople.ts) with the app's own picture service.
 *
 *   SITE=<address of a preview> EMAIL=<account> PASSWORD=<password> node scripts/draw-people.cjs [id ...]
 *
 * Without ids it draws everyone who has no portrait yet. Each one costs the account a picture's worth of tokens.
 * Look at every portrait before it goes live. If the service refuses somebody, leave them out of the library.
 */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const sharp = require('sharp');
require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../studio/story.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: '/tmp/draw-people/story.cjs' });
require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../publicPeople.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: '/tmp/draw-people/people.cjs' });
const { ART_STYLES } = require('/tmp/draw-people/story.cjs');
const { PEOPLE, PORTRAIT_STYLE } = require('/tmp/draw-people/people.cjs');

const { SITE, EMAIL, PASSWORD, HTTPS_PROXY } = process.env;
const out = path.join(__dirname, '../public/studio/people');
fs.mkdirSync(out, { recursive: true });
const asked = process.argv.slice(2);
const todo = PEOPLE.filter(p => asked.length ? asked.includes(p.id) : !fs.existsSync(path.join(out, `${p.id}.webp`)));

const bodyFor = p => ({
    type: 'illustration', shortStory: true, artStyle: ART_STYLES[PORTRAIT_STYLE], aspectRatio: '3:4', containsMinors: false, references: [], figures: [p.id],
    cast: [{ id: 'p', name: p.name, description: p.look }], places: [],
    panel: { characters: [{ id: 'p', side: 'center' }], action: `A formal portrait of ${p.name} alone, from the waist up, facing the viewer, head large and in the upper half of the picture, both shoulders visible, hands relaxed. Face drawn with care so ${p.name} is recognized at once. Plain, flat, warm cream background with nothing on it.` },
    prompt: 'Colors: the person in their own natural colors, on a warm cream background.',
});

(async () => {
    const browser = await chromium.launch(HTTPS_PROXY ? { proxy: { server: HTTPS_PROXY } } : {});
    try {
        const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
        await page.goto(SITE);
        const signedIn = await page.evaluate(async ([email, password]) => (await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) })).status, [EMAIL, PASSWORD]);
        if (signedIn !== 200) throw new Error(`Signing in answered ${signedIn}`);
        const one = async p => {
            const { status, url, error } = await page.evaluate(async body => {
                const r = await fetch('/api/ai/image', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
                const j = await r.json().catch(() => ({}));
                return { status: r.status, url: j.imageUrl, error: j.error };
            }, bodyFor(p));
            if (url) await sharp(Buffer.from(url.split(',')[1], 'base64')).resize({ width: 768, withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(out, `${p.id}.webp`));
            console.log(url ? 'drawn  ' : 'REFUSED', p.id, url ? '' : `${status} ${error}`);
        };
        await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) await one(todo.shift()); }));
    } finally { await browser.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
