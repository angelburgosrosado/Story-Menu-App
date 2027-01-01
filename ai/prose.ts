/**
 * Short stories: writes one from an idea, with its pictures planned where they belong, and changes one paragraph at a time.
 */
import { AiError, TextRequest } from './core';
import { bad, CastMember, list, object, Place, readCast, readPlaces, SHOTS, SIDES, text, TIMES, uniqueIds, words } from './story';

/** Words and pictures for each length. The Studio shows the same numbers (LENGTHS in studio/story.ts). */
const LENGTHS = { quick: { words: 700, pictures: 3 }, short: { words: 1500, pictures: 5 }, long: { words: 3000, pictures: 8 } };
type Length = keyof typeof LENGTHS;
/** Picture books: every page is one picture (BOOK_LENGTHS in studio/story.ts) */
const PAGES: typeof LENGTHS = { quick: { words: 250, pictures: 8 }, short: { words: 400, pictures: 12 }, long: { words: 550, pictures: 16 } };

const KINDS = ['paragraph', 'big-line', 'pause', 'picture'];

interface StoryPlan { pictureBook?: boolean; words: number; pictures: number; cast: CastMember[]; places: Place[] }
export interface PlannedPicture { placeId: string; shot: string; time: string; characters: { id: string; side: string }[]; action: string }
export interface WrittenBlock { kind: 'text' | 'line' | 'gap' | 'picture'; text: string; /** Which of the pictures this is */ picture?: number; beside?: boolean }
export interface WrittenStory { title: string; line: string; realPeople: boolean; blocks: WrittenBlock[]; pictures: PlannedPicture[]; cover: PlannedPicture }

const describeCast = (cast: CastMember[]) => cast.map(c => `- ${c.id}: ${c.name || 'unnamed'}. ${c.description} ${c.personality}`.trim()).join('\n');
const languageOf = (body: any) => words(body.language, 40) || 'English';
const aboutIt = (body: any) => [['Genre', words(body.genre, 80)], ['Tone', words(body.tone, 80)], ['Readers', words(body.audience, 120)]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n');

export const storyRequest = (body: any): StoryPlan & { request: TextRequest & { schema: any } } => {
    const [cast, places, premise] = [readCast(body.cast), readPlaces(body.places), words(body.premise, 4000)];
    if (!cast.length) throw bad('Add at least one character, each with an id.');
    if (!places.length) throw bad('Add at least one place, each with an id.');
    if (!uniqueIds(cast) || !uniqueIds(places)) throw bad('Every character and every place needs its own id.');
    if (!premise) throw bad('Say what the story is about.');
    const length = body.length === undefined ? 'short' : body.length;
    if (typeof length !== 'string' || !Object.hasOwn(LENGTHS, length)) throw bad(`length must be one of: ${Object.keys(LENGTHS).join(', ')}.`);
    const pictureBook = body.pictureBook === true, plan = (pictureBook ? PAGES : LENGTHS)[length as Length];

    const placeId = { type: 'string', enum: places.map(p => p.id) };
    const characters = list(object({ id: { type: 'string', enum: cast.map(c => c.id) }, side: { type: 'string', enum: SIDES } }), 'Everyone visible, and which side of the picture they are on');
    const start = {
        title: text('The title, one to six words'),
        ending: text('How the story ends, in one sentence: what is settled, and how. Decide this before writing.'),
    }, end = {
        cover: object({ action: text('One striking picture that sums up the story without giving away the ending, in English, for the artist. No lettering.'), placeId, characters }),
        line: text('One line under the title that makes someone want to read it, at most 12 words'),
        realPeople: { type: 'boolean', description: 'True when any character is, or was, a real person' },
    };
    const people = `CHARACTERS
${describeCast(cast)}

PLACES
${places.map(p => `- ${p.id}: ${p.name} ${p.description}`.trim()).join('\n')}`;
    const about = aboutIt(body), idea = `STORY: ${premise}\n${about ? `${about}\n` : ''}`;
    const teller = body.toldByCharacter === true;
    if (pictureBook) return {
        pictureBook, words: plan.words, pictures: plan.pictures, cast, places,
        request: {
            schema: object({
                ...start,
                pages: list(object({
                    text: text('The finished words on this page: one to three short sentences'),
                    action: text('What the picture shows, in English, for the artist: one moment, with what people do and how they feel. No lettering.'),
                    placeId, characters,
                    shot: { type: 'string', enum: SHOTS },
                    time: { type: 'string', enum: TIMES },
                }), `Exactly ${plan.pictures} pages, in reading order`),
                ...end,
            }),
            prompt: `Write a complete picture book. Every page is one large picture with a few words under it, and the two tell the story together.

${idea}LENGTH: exactly ${plan.pictures} pages, about ${plan.words} words in all. One to three short sentences on a page, and never more than 45 words.
TOLD BY: ${teller ? 'one of the characters, in the first person.' : 'a narrator, in the third person.'}

${people}

HOW TO WRITE IT
1. It is meant to be read aloud. Use short, plain words with a beat to them, and let a phrase come back when that helps. Rhyme only if the idea asks for it.
2. The words leave out what the picture shows. The picture shows something the words don't say.
3. Page 1 sets somebody going. Every page changes something, and ends so that the reader wants to turn it.
4. About three quarters of the way there is a page where all seems lost, with very few words.
5. The last page settles what the first one started, with an image or an act and not a moral. Never end on a question, a cliffhanger, a choice for the reader or "to be continued".
6. Write for the readers named above. When none are named, write so that a grown-up enjoys it as much as a child. Do not talk down.
7. The descriptions of the characters are for the artist. Do not recite them.
8. When a character is a real person, keep to what fits their known life and character, and invent nothing shameful or criminal about them.

THE PICTURES
- Vary them: far away, close, from above, quiet and crowded. Two pages in a row never have the same shot, and people never stand the same way twice.
- Each picture is drawn without seeing the others, so its action names every object that matters, and says where it is and what state it is in. It never contradicts the words on its page.
- Show only these characters and places.
- Write the title, the line and the words on the pages in ${languageOf(body)}. Write what pictures show in English.`,
        },
    };
    const schema = object({
        ...start,
        parts: list(object({
            kind: { type: 'string', enum: KINDS },
            text: text('The finished words of one paragraph or big line. Empty for a pause and a picture.'),
        }), 'The whole story in reading order'),
        pictures: list(object({
            action: text('What the picture shows, in English, for the artist: one moment, with what people do and how they feel. No lettering.'),
            placeId, characters,
            shot: { type: 'string', enum: SHOTS },
            time: { type: 'string', enum: TIMES },
            beside: { type: 'boolean', description: 'True for a small, quiet picture that sits beside the words. False for one that fills the width.' },
        }), `Exactly ${plan.pictures}, in the order of the picture parts`),
        ...end,
    });
    const prompt = `Write a complete short story in prose, the kind a good magazine would print. It is read on a page, not acted out and not drawn as a comic.

${idea}LENGTH: about ${plan.words} words of story. Stay between ${Math.round(plan.words * 0.85)} and ${Math.round(plan.words * 1.15)}.
TOLD BY: ${teller ? 'one of the characters, in the first person. Choose whoever has the most to lose, and keep to what they can see and know.' : 'a narrator, in the third person and the past tense, close to one character.'}

${people}

HOW TO WRITE IT
1. Open in the middle of something, with a first sentence that raises a question. No weather, no waking up, no summary of who everyone is.
2. Give someone a want and something in the way. Every scene changes the situation.
3. Use exact, surprising details instead of general ones. Let people show what they feel by what they do and say. Do not explain the meaning.
4. Let people talk the way people talk: short, sideways, each in their own voice. Start a new paragraph for each speaker. Use quotation marks the way the language does.
5. Vary the length of sentences and paragraphs. Leave out worn phrases, piles of adjectives and three-part lists.
6. The descriptions of the characters are for the artist. Do not recite them. Mention what someone looks like only when it matters.
7. Finish the story. What the characters wanted is won, lost or settled, and the last paragraph is an image or an act, not a moral. Never end on a question, a cliffhanger, a choice for the reader or "to be continued".
8. When a character is a real person, keep to what fits their known life and character, and invent nothing shameful or criminal about them.

HOW TO LAY IT OUT
- Each part of kind "paragraph" holds one paragraph.
- Use "pause" between scenes, never first or last.
- Use "big-line" once: a single short sentence of the story, at most 12 words, that deserves to be set large. It takes its place in the text, so do not repeat it in a paragraph.
- Put exactly ${plan.pictures} parts of kind "picture" where their moment happens, just after the paragraph they show. Spread them through the story. Never put one first, and never put two together.
- Show only these characters and places in the pictures.
- Write the title, the line and the story in ${languageOf(body)}. Write what pictures show in English.`;
    return { request: { prompt, schema }, words: plan.words, pictures: plan.pictures, cast, places };
};

const items = (value: any): any[] => Array.isArray(value) ? value : [];

const incomplete = () => new AiError('failed', 'The story came back incomplete. Please try again.');
export const tidyStory = (answer: any, plan: StoryPlan): WrittenStory => {
    const planned = (part: any, fallback: Partial<PlannedPicture> = {}): PlannedPicture => ({
        placeId: plan.places.some(p => p.id === part?.placeId) ? part.placeId : plan.places[0].id,
        shot: SHOTS.includes(part?.shot) ? part.shot : fallback.shot || 'medium',
        time: TIMES.includes(part?.time) ? part.time : fallback.time || 'day',
        characters: items(part?.characters).filter((c, at, all) => plan.cast.some(m => m.id === c?.id) && all.findIndex(o => o?.id === c.id) === at).map(c => ({ id: c.id, side: SIDES.includes(c.side) ? c.side : 'center' })),
        action: words(part?.action, 1000),
    });
    /** Languages without spaces are counted by letters */
    const told = (parts: string[]) => { const all = parts.join(' '); return Math.max(all.split(/\s+/).length, all.length / 8); };
    const finish = (blocks: WrittenBlock[], pictures: PlannedPicture[], first: any): WrittenStory => ({
        title: words(answer.title, 120), line: words(answer.line, 160), realPeople: answer.realPeople === true, blocks, pictures,
        cover: { ...planned(answer.cover, { shot: 'full' }), action: words(answer.cover?.action, 1000) || words(first.action, 1000) },
    });
    if (plan.pictureBook) {
        const pages = items(answer?.pages).filter(p => words(p?.action) && words(p?.text)).slice(0, plan.pictures);
        if (pages.length < plan.pictures * 0.75 || told(pages.map(p => p.text)) < plan.words * 0.3) throw incomplete();
        return finish(pages.flatMap((p, i): WrittenBlock[] => [{ kind: 'picture', text: '', picture: i, beside: false }, { kind: 'text', text: words(p.text, 6000) }]), pages.map(p => planned(p)), pages[0]);
    }
    const found = items(answer?.pictures).filter(p => words(p?.action)).slice(0, plan.pictures);
    const blocks: WrittenBlock[] = [];
    let next = 0;
    const show = (): WrittenBlock => ({ kind: 'picture', text: '', picture: next, beside: found[next++].beside === true });
    for (const part of items(answer?.parts).slice(0, 600)) {
        if (part?.kind === 'picture') { if (next < found.length && blocks.length) blocks.push(show()); }
        else if (part?.kind === 'pause') { if (blocks.length && blocks[blocks.length - 1].kind !== 'gap') blocks.push({ kind: 'gap', text: '' }); }
        else for (const paragraph of String(part?.text || '').split(/\n+/)) if (paragraph.trim()) blocks.push({ kind: part.kind === 'big-line' && paragraph.length <= 160 ? 'line' : 'text', text: words(paragraph, 6000) });
    }
    while (blocks[blocks.length - 1]?.kind === 'gap') blocks.pop();
    if (!found.length || told(blocks.filter(b => b.kind === 'text' || b.kind === 'line').map(b => b.text)) < plan.words * 0.4) throw incomplete();
    // Pictures that were planned but never placed go after the longest stretches of words
    while (next < found.length) {
        let best = blocks.length, longest = -1, run = 0;
        blocks.forEach((b, i) => {
            if (b.kind === 'picture') run = 0;
            else if (b.kind === 'text' && ++run > longest) { longest = run; best = i + 1; }
        });
        // In the middle of that stretch
        blocks.splice(Math.max(1, best - Math.floor(longest / 2)), 0, show());
    }
    // A picture put in later may stand before an earlier one, so they are numbered again in reading order
    const order = blocks.filter(b => b.kind === 'picture').map(b => b.picture!);
    let at = 0;
    return finish(blocks.map(b => b.kind === 'picture' ? { ...b, picture: at++ } : b), order.map(i => planned(found[i])), found[0]);
};

// ── One paragraph at a time ─────────────────────────────────────────────────

const CHANGES: Record<string, string> = {
    shorter: 'Make it shorter: about half the words, keeping what matters for the story.',
    funnier: 'Make it funnier, with humor that comes from the people and the situation. No puns, no jokes that break the mood of the story, and about the same length.',
    detail: 'Give it more detail: one or two exact things to see, hear or touch, and up to twice the words.',
};

export const rewriteRequest = (body: any): TextRequest & { schema: any } => {
    const paragraph = words(body.text, 6000);
    if (!paragraph) throw bad('There are no words to change yet.');
    const change = typeof body.change === 'string' && Object.hasOwn(CHANGES, body.change) && CHANGES[body.change];
    if (!change) throw bad(`change must be one of: ${Object.keys(CHANGES).join(', ')}.`);
    const cast = readCast((Array.isArray(body.cast) ? body.cast : []).map((c: any, i: number) => ({ ...c, id: `person-${i}` })));
    const [before, after] = [String(body.before || '').slice(-2000).trim(), words(body.after, 1000)];
    const about = aboutIt(body);
    return {
        schema: object({ text: text('The new paragraph, and nothing else') }),
        prompt: `Rewrite one paragraph of a short story. ${change}

WHAT THE STORY IS ABOUT: ${words(body.premise, 1000) || 'not said'}
${about ? `${about}\n` : ''}${cast.length ? `WHO IS IN IT: ${cast.map(c => c.name || 'unnamed').join(', ')}\n` : ''}${before ? `\nJUST BEFORE IT:\n${before}\n` : ''}
THE PARAGRAPH:
${paragraph}
${after ? `\nJUST AFTER IT:\n${after}\n` : ''}
Keep the same events, the same speaker, the same person and tense, and the voice of the rest. It has to fit between what stands before and after, so do not repeat either. Answer with one paragraph, in the language it is written in now.`,
    };
};

export const tidyRewrite = (answer: any): string => {
    const text = words(typeof answer?.text === 'string' ? answer.text.replace(/\s*\n+\s*/g, ' ') : '', 6000);
    if (!text) throw new AiError('failed', 'The new paragraph came back empty. Please try again.');
    return text;
};
