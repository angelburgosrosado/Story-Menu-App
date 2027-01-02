/**
 * Draws the portraits of the library of public people (publicPeople.ts) with the app's own picture service.
 *
 *   SITE=<address of a preview> EMAIL=<account> PASSWORD=<password> node scripts/draw-people.cjs [id ...]
 *
 * CHROMIUM may name the browser to use. Without ids it draws everyone who has no portrait yet. Each one costs the account a picture's worth of tokens.
 * People in CARTOONS are drawn by Google as a square satire cartoon, saved in CARTOONS_DIR (/tmp/draw-people/cartoons). Cut a 3:4 portrait
 * out of it by hand: the head and chest, without the label at the foot, 768 by 1024. That is how the other cartoon portraits were made.
 * Look at every portrait before it goes live. REFUSED means the service will not
 * draw that person: leave them out or ask Angel, and don't reword the request to get around it.
 */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const sharp = require('sharp');
require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../studio/story.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: '/tmp/draw-people/story.cjs' });
require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../publicPeople.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: '/tmp/draw-people/people.cjs' });
const { ART_STYLES } = require('/tmp/draw-people/story.cjs');
const { PEOPLE, PORTRAIT_STYLE, SATIRE_LOOK, hasCartoonPortrait } = require('/tmp/draw-people/people.cjs');

/** One gentle joke each, about something they are known for. Never their looks, religion or people, and nobody hurt. */
const CARTOONS = {
    'mansa-musa': 'He weighs one enormous gold nugget on a tiny, badly bending kitchen scale while a small camel beside him looks on, unimpressed.',
    'saladin': 'He ponders a chessboard with great patience and courtesy, politely offering his unseen opponent a cup of tea across it.',
    'indira-gandhi': 'She calmly signs the top sheet of a stack of papers so tall that it bends over above her like a palm tree.',
    'ataturk': 'He stands at a wooden blackboard as a schoolteacher in evening dress, chalk in hand, while a cat on a school bench pays close attention. The board shows only simple chalk shapes.',
    'haile-selassie': 'He stands with great ceremony beside a tiny dog that sits on a velvet cushion far too grand for it.',
    'mao-zedong': 'He practices brush painting with a brush as tall as himself, leaving one huge plain black ink stroke on a long paper scroll.',
    'charles-de-gaulle': 'He inspects a long table with hundreds of different cheeses, hands behind his back, with the face of a general reviewing troops.',
    'kwame-nkrumah': 'He proudly presents a table-top model of a great dam, which has sprung one small leak that he stops with a fingertip.',
    'anwar-sadat': 'He puffs thoughtfully on a pipe, and the smoke curls up into the shape of a dove.',
    'che-guevara': 'He tries to repair a hopelessly battered old motorcycle, a wrench in his hand, with springs and bolts all around him.',
    'vladimir-putin': 'He sits at one end of an absurdly long white table that stretches far away into the distance, with a very small teacup in front of him.',
    'xi-jinping': 'He trims a row of perfectly identical potted trees with small scissors and a ruler, frowning at one leaf that sticks out.',
    'kim-jong-un': 'He points at an ordinary potato with great seriousness, while a crowd of floating notebooks and pencils writes everything down.',
    'recep-tayyip-erdogan': 'He carefully adds one more small tulip-shaped glass of tea to a swaying tower of hundreds of tea glasses.',
    'mohammed-bin-salman': 'He unrolls the plan of a city that is one single straight line, on a strip of paper so long that it runs out of the picture.',
    'mark-carney': 'He stands in full ice hockey goalkeeper pads over his suit, calmly stopping a flying shower of coins with a big glove.',
    'andy-burnham': 'He proudly polishes a small yellow double-decker bus that he keeps on a leash like a pet.',
    'friedrich-merz': 'He folds a paper airplane with a ruler, a compass and extreme precision, surrounded by many rejected paper airplanes.',
    'pedro-sanchez': 'He balances calmly on top of a wobbling tower of mismatched chairs, adjusting his tie.',
    'sanae-takaichi': 'She plays a huge drum kit with wild energy in an office, while papers and teacups bounce off the desk.',
    'abelardo-de-la-espriella': 'He straightens the tiny silk bow tie of a small, bored striped kitten that casts the shadow of a tiger.',
    'jose-antonio-kast': 'He arranges a desk so that every pencil lies exactly parallel, checking the last one with a spirit level.',
    'miguel-diaz-canel': 'He plays dominoes with great concentration by the light of one small candle, with a line of dominoes running all around the room.',
    'benjamin-netanyahu': 'He explains a simple drawing of a round teapot on an easel with a giant red marker, as if it were top secret.',
};
const cartoons = process.env.CARTOONS_DIR || '/tmp/draw-people/cartoons';
const cartoonOf = id => path.join(cartoons, `${id}.jpg`);

const { SITE, EMAIL, PASSWORD, HTTPS_PROXY, CHROMIUM } = process.env;
const out = path.join(__dirname, '../public/studio/people');
fs.mkdirSync(out, { recursive: true });
const asked = process.argv.slice(2);
const todo = PEOPLE.filter(p => asked.length ? asked.includes(p.id) : !fs.existsSync(CARTOONS[p.id] ? cartoonOf(p.id) : path.join(out, `${p.id}.webp`)));
fs.mkdirSync(cartoons, { recursive: true });

const bodyFor = p => CARTOONS[p.id] ? cartoonBody(p) : portraitBody(p);
const cartoonBody = p => ({
    type: 'illustration', provider: 'google', artStyle: SATIRE_LOOK, aspectRatio: '1:1', containsMinors: false, references: [], figures: [p.id],
    cast: [{ id: 'p', name: p.name, description: p.look }], places: [],
    panel: { characters: [{ id: 'p', side: 'center' }], action: `A humorous editorial cartoon of ${p.name}. ${CARTOONS[p.id]}` },
    prompt: `Plain cream background. The whole figure fits in the picture, the face is turned mostly to the viewer and nothing covers it, and the lowest tenth of the picture is empty. Good-natured humor only: dignified, fully dressed, unhurt. No party symbols, no flags, no campaign material, nobody else in the picture, and no written words.`,
});
const portraitBody = p => ({
    type: 'illustration', shortStory: true, artStyle: ART_STYLES[PORTRAIT_STYLE], aspectRatio: '3:4', containsMinors: false, references: [], figures: [p.id],
    cast: [{ id: 'p', name: p.name, description: p.look }], places: [],
    panel: { characters: [{ id: 'p', side: 'center' }], action: `A formal portrait of ${p.name} alone, from the waist up, facing the viewer, both shoulders visible, hands relaxed. Natural adult proportions, never a caricature: the head is a normal size for the body. Face drawn with care so ${p.name} is recognized at once. Plain, flat, warm cream background with nothing on it.` },
    prompt: 'Colors: the person in their own natural colors, on a warm cream background.',
});

(async () => {
    const browser = await chromium.launch({ ...(CHROMIUM && { executablePath: CHROMIUM }), ...(HTTPS_PROXY && { proxy: { server: HTTPS_PROXY } }) });
    try {
        const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
        await page.goto(SITE);
        const signedIn = await page.evaluate(async ([email, password]) => (await fetch('/api/auth/sign-in/email', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) })).status, [EMAIL, PASSWORD]);
        if (signedIn !== 200) throw new Error(`Signing in answered ${signedIn}`);
        const one = async p => {
            const { status, url, error } = await page.evaluate(async body => {
                const r = await fetch('/api/ai/image', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
                const j = await r.json().catch(() => ({}));
                return { status: r.status, url: j.imageUrl, error: j.error };
            }, bodyFor(p));
            // Too many at once: this one waits its turn
            if (status === 429) { todo.push(p); await new Promise(r => setTimeout(r, 15000)); return; }
            if (url && CARTOONS[p.id]) await sharp(Buffer.from(url.split(',')[1], 'base64')).jpeg({ quality: 95 }).toFile(cartoonOf(p.id));
            else if (url) await sharp(Buffer.from(url.split(',')[1], 'base64')).resize({ width: 768, withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(out, `${p.id}.webp`));
            console.log(url ? 'drawn  ' : status === 422 ? 'REFUSED' : 'FAILED ', p.id, url ? '' : `${status} ${error}`);
        };
        await Promise.all([0, 1].map(async () => { while (todo.length) await one(todo.shift()); }));
    } finally { await browser.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
