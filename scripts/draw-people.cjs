/**
 * Draws the portraits of the library of public people (publicPeople.ts) with the app's own picture service.
 *
 *   SITE=<address of a preview> EMAIL=<account> PASSWORD=<password> node scripts/draw-people.cjs cartoon|editorial [id ...]
 *
 * CHROMIUM may name the browser to use. Without ids it draws everyone who has no portrait of that kind yet. Each one costs the account a picture's worth of tokens.
 * - cartoon: what the library shows. Google draws a square satire cartoon, saved in CARTOONS_DIR (/tmp/draw-people/cartoons). Cut a 3:4 portrait out of it
 *   by hand, the head and chest without the label at the foot, 768 by 1024, and save it as public/studio/people/<id>.webp.
 * - editorial: what stories start from, for everyone who is not in CARTOON_ONLY. The usual service draws it, straight into public/studio/people/editorial.
 * Look at every portrait before it goes live. REFUSED means the service will not
 * draw that person: leave them out or ask Angel, and don't reword the request to get around it.
 */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const sharp = require('sharp');
require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../studio/story.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: '/tmp/draw-people/story.cjs' });
require('esbuild').buildSync({ entryPoints: [path.join(__dirname, '../publicPeople.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: '/tmp/draw-people/people.cjs' });
const { ART_STYLES } = require('/tmp/draw-people/story.cjs');
const { PEOPLE, PORTRAIT_STYLE, SATIRE_LOOK, isCartoonOnly } = require('/tmp/draw-people/people.cjs');

/** One gentle joke each, about something they are known for. Never their looks, religion or people, and nobody hurt. */
const CARTOONS = {
    'george-washington': 'He stands in a heroic pose at the front of a very small rowing boat on a garden pond, while a line of ducks paddles along in perfect formation.',
    'benjamin-franklin': 'He flies a kite indoors, and a single light bulb tied to its string glows while he beams with delight.',
    'thomas-jefferson': 'He crosses out a line on a very long scroll with a feather pen, standing knee-deep in crumpled first drafts.',
    'abraham-lincoln': 'He searches for a letter in his stovepipe hat, which is so tall and so full that papers burst out of it like a fountain.',
    'frederick-douglass': 'He sits for a portrait with perfect composure while an enormous old wooden camera on a tripod bends down to him in admiration.',
    'sojourner-truth': 'She speaks from a small wooden box with one finger raised, and the strength of her words blows the hats off a row of hat stands.',
    'harriet-tubman': 'She reads the night sky with a lantern in her hand, and the stars have politely lined up into an arrow for her.',
    'susan-b-anthony': 'She marches ahead with a rolled-up paper under her arm, and a grandfather clock on little legs hurries to keep up with her.',
    'theodore-roosevelt': 'He laughs heartily and shakes the paw of a large brown bear that is wearing the same pince-nez glasses.',
    'simon-bolivar': 'He poses heroically on a small, sleepy donkey that has sat down to rest, pointing at a far mountain.',
    'jose-de-san-martin': 'He crosses a snowy mountain that is no taller than he is with one big, careful step.',
    'benito-juarez': 'He weighs two identical feathers on a huge brass balance scale with great patience, until they are exactly level.',
    'jose-marti': 'He writes at a small desk in a garden while white roses grow out of his inkwell.',
    'toussaint-louverture': 'He plans at a table with a toy ship and a teapot, and his hat feather is so long that it tickles the ceiling.',
    'cleopatra': 'She sits on a small golden throne while a cat in an identical gold collar sits on a larger one beside her.',
    'julius-caesar': 'He looks suspiciously at a large salad that someone has served him on a marble pedestal.',
    'genghis-khan': 'He sits very upright on a tiny, shaggy pony that looks extremely proud of the job.',
    'joan-of-arc': 'A grown woman with an adult face and adult proportions, never a child. She oils the squeaking elbow of her armor with a little oil can while a small bird sits on her shoulder plate.',
    'elizabeth-i': 'Her white lace ruff is as wide as a dining table, and two small dogs walk around on top of it.',
    'catherine-the-great': 'She hangs one more painting on a palace wall that is completely covered in paintings, from the floor to the ceiling.',
    'napoleon': 'He stands very straight on a stack of thick books to look over a tall map table, one hand inside his waistcoat.',
    'queen-victoria': 'She looks entirely unamused while a small dog in a tiny crown juggles teacups for her.',
    'mahatma-gandhi': 'He spins thread at a small wooden wheel with a smile, and the single thread is holding up a whole mountain.',
    'franklin-d-roosevelt': 'He sits by a cozy fireplace and chats warmly into a huge old radio microphone, and the armchairs around him lean in to listen.',
    'eleanor-roosevelt': 'She answers letters cheerfully as a waterfall of envelopes pours in through the window.',
    'winston-churchill': 'He paints a small landscape at an easel while a bulldog with exactly the same frown models for him.',
    'harry-s-truman': 'He plays an upright piano with brisk energy, and a desk sign shaped like a male deer stands on top of it.',
    'john-f-kennedy': 'He steers a small sailboat straight toward a smiling moon that sits low on the water.',
    'eva-peron': 'She greets from a flower-covered balcony so small that only she and one microphone fit on it.',
    'golda-meir': 'She serves cake at a small kitchen table that is covered in maps and telephones.',
    'martin-luther-king-jr': 'He writes at a desk, thoughtful and smiling, and the finished pages rise up as a flock of white birds.',
    'ronald-reagan': 'He offers a jar of jelly beans so huge that he has to stand beside it on a step stool.',
    'margaret-thatcher': 'She sets a heavy black handbag down on a conference table, which cracks neatly in two.',
    'nelson-mandela': 'He dances happily in his patterned shirt, and the office chairs around him have begun to dance too.',
    'fidel-castro': 'He gives a speech so long that the microphone has fallen asleep and the calendar behind him has lost all its pages.',
    'mikhail-gorbachev': 'He carefully opens a set of nesting dolls, and out of the smallest one flutters a tiny white dove.',
    'ruth-bader-ginsburg': 'She lifts a small dumbbell with one hand and reads a thick law book in the other, without looking up.',
    'elizabeth-ii': 'She walks seven corgis at once, all pulling in different directions, and stays perfectly composed.',
    'jimmy-carter': 'He builds a wooden house with a hammer and a wide smile, and a peanut in a hard hat helps him.',
    'charles-iii': 'He chats politely with a potted plant, which leans in and listens closely.',
    'leo-xiv': 'He keeps a cheerful, kindly calm while a tennis ball bounces off a tall stack of old books beside him, a racket in his hand.',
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
const out = path.join(__dirname, '../public/studio/people/editorial');
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(cartoons, { recursive: true });
const [kind, ...asked] = process.argv.slice(2);
if (!['cartoon', 'editorial'].includes(kind)) { console.error('Say cartoon or editorial first.'); process.exit(1); }
const isCartoon = kind === 'cartoon';
const fileOf = id => isCartoon ? cartoonOf(id) : path.join(out, `${id}.webp`);
const todo = PEOPLE.filter(p => isCartoon ? CARTOONS[p.id] : !isCartoonOnly(p.id)).filter(p => asked.length ? asked.includes(p.id) : !fs.existsSync(fileOf(p.id)));

const bodyFor = p => isCartoon ? cartoonBody(p) : portraitBody(p);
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
            if (url && isCartoon) await sharp(Buffer.from(url.split(',')[1], 'base64')).jpeg({ quality: 95 }).toFile(cartoonOf(p.id));
            else if (url) await sharp(Buffer.from(url.split(',')[1], 'base64')).resize({ width: 768, withoutEnlargement: true }).webp({ quality: 82 }).toFile(fileOf(p.id));
            console.log(url ? 'drawn  ' : status === 422 ? 'REFUSED' : 'FAILED ', p.id, url ? '' : `${status} ${error}`);
        };
        await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) await one(todo.shift()); }));
    } finally { await browser.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
