/** Short stories: what the writer is asked, how its answer becomes a page, and how that page is edited, printed and shown to readers. */
import { describe, expect, it } from 'vitest';
import { rewriteRequest, storyRequest, tidyRewrite, tidyStory } from '../ai/prose';
import { captionOf, cardsOf, openingOf } from '../studio/cards';
import { epubTexts } from '../studio/epub';
import { zip } from '../studio/zip';
import { layOutBook } from '../studio/bookPdf';
import { pagesOf } from '../studio/bookPages';
import { layOutProse, LOOKS } from '../studio/prosePdf';
import { addAfter, addPage, applyWriting, joinBefore, moveBlock, movePage, pageCount, pageNumber, removeBlock, removePage, typeWords, undrawn } from '../studio/prose';
import { flows } from '../studio/ProsePage';
import { formatOf, lengthOf, countWords, inFormat, isEmpty, isShortStory, needsDrawing, newMember, newPlace, newStory, picturesNeeded, progressOf, publicStory, referencesFor, titleStyleOf, wordsIn } from '../studio/story';
import type { PublicBlock, PublicStory, Story } from '../studio/types';

const cast = [{ id: 'nell', name: 'Nell', description: 'Pencil in her hair' }], places = [{ id: 'station', name: 'Station', description: 'A stove', landmarks: [] }];
const ask = { premise: 'A late train', length: 'quick', cast, places };
const plan = storyRequest(ask);
const long = 'word '.repeat(150).trim();
const picture = (action: string, over = {}) => ({ action, placeId: 'station', characters: [{ id: 'nell', side: 'left' }, { id: 'ghost', side: 'right' }], shot: 'wide', time: 'night', beside: false, ...over });
const answer = {
    title: 'Late', line: 'One train left.', realPeople: true, cover: { action: 'The station', placeId: 'moon', characters: [] },
    parts: [{ kind: 'paragraph', text: long }, { kind: 'picture', text: '' }, { kind: 'paragraph', text: long }, { kind: 'pause', text: '' }, { kind: 'big-line', text: 'It clicked.' }, { kind: 'picture', text: '' }, { kind: 'paragraph', text: `${long}\n\n${long}` }, { kind: 'pause', text: '' }],
    pictures: [picture('one'), picture('two', { beside: true }), picture('three', { shot: 'sideways' })],
};
const written = tidyStory(answer, plan);
const start = (): Story => ({ ...newStory('story'), premise: 'secret idea', cast: [newMember({ id: 'nell', name: 'Nell', description: 'x' })], places: [newPlace({ id: 'station', name: 'Station' })], length: 'quick' });
const made = () => applyWriting(start(), written);
const kinds = (s: Story) => s.prose!.map(b => b.kind).join(' ');

describe('asking for a story', () => {
    it('gives the writer the idea, the length, who tells it and one ending', () => {
        const { prompt } = plan.request;
        for (const part of ['A late train', 'about 700 words', 'Exactly', 'nell: Nell', 'a narrator', 'English']) expect(prompt.toLowerCase()).toContain(part.toLowerCase());
        expect(prompt).toContain('Never end on a question');
        expect(storyRequest({ ...ask, toldByCharacter: true, language: 'Spanish' }).request.prompt).toMatch(/first person[^]*in Spanish/);
    });
    it('refuses a request it cannot use', () => {
        for (const change of [{ premise: ' ' }, { cast: [] }, { places: [] }, { length: 'novel' }, { length: 'toString' }, { cast: [cast[0], cast[0]] }]) expect(() => storyRequest({ ...ask, ...change })).toThrow();
        expect(() => rewriteRequest({ text: 'Hi', change: 'constructor' })).toThrow();
        expect(() => rewriteRequest({ text: '', change: 'shorter' })).toThrow();
    });
});

describe('reading the answer', () => {
    it('puts each picture where the writer placed it, and finds a place for the ones left over', () => {
        expect(written.blocks.filter(b => b.kind === 'picture').map(b => b.picture)).toEqual([0, 1, 2]);
        expect(written.pictures.map(p => p.action).sort()).toEqual(['one', 'three', 'two']);
        expect(written.blocks[0].kind).toBe('text');
        expect(written.blocks[written.blocks.length - 1].kind).toBe('text');
        expect(written.blocks.filter(b => b.kind === 'text')).toHaveLength(4);
    });
    it('keeps to the people, places and views that exist', () => {
        expect(written.pictures[0].characters).toEqual([{ id: 'nell', side: 'left' }]);
        expect(written.pictures.find(p => p.action === 'three')?.shot).toBe('medium');
        expect(written.cover.placeId).toBe('station');
    });
    it('does not pass on a story that was cut short', () => {
        expect(() => tidyStory({ ...answer, parts: answer.parts.slice(0, 2) }, plan)).toThrow('incomplete');
        expect(() => tidyStory({ ...answer, pictures: [] }, plan)).toThrow('incomplete');
        expect(() => tidyStory(null, plan)).toThrow('incomplete');
        expect(() => tidyRewrite({ text: ' ' })).toThrow();
        expect(tidyRewrite({ text: 'One.\n\nTwo.' })).toBe('One. Two.');
    });
});

describe('the page being written', () => {
    it('starts with every picture as a plan, and counts what is left', () => {
        const s = made();
        expect(isShortStory(s)).toBe(true);
        expect(wordsIn(s)).toBe(602);
        expect(undrawn(s)).toEqual(['front', ...s.panels.map(p => p.id)]);
        expect(progressOf(s)).toEqual({ step: 'write', text: '602 words' });
        expect(s.panels.every((p, i) => p.id === s.prose!.filter(b => b.panel)[i].panel)).toBe(true);
    });
    it('needs a cover, the pictures and the people, but no drawing of a place', () => {
        expect(picturesNeeded(newStory('story'))).toBe(8);
        expect(picturesNeeded({ ...newStory('story'), length: 'quick' })).toBe(6);
        expect(picturesNeeded({ ...newStory('story'), length: 'long' })).toBe(11);
        expect(needsDrawing(start(), start().places[0])).toBe(false);
        expect(needsDrawing(newStory(), start().places[0])).toBe(true);
    });
    it('splits a paragraph at every new line and joins it again', () => {
        const s = made(), id = s.prose![0].id;
        const { story, focus } = typeWords(s, id, 'One.\nTwo.\r\n\r\nThree.');
        expect(story.prose!.slice(0, 3).map(b => b.text)).toEqual(['One.', 'Two.', 'Three.']);
        expect(focus).toBe(story.prose![2].id);
        const joined = joinBefore(story, story.prose![1].id)!;
        expect(joined).toMatchObject({ focus: id, caret: 4 });
        expect(joined.story.prose![0].text).toBe('One.Two.');
        expect(joinBefore(s, id)).toBeNull();
    });
    it('keeps the pictures in reading order, and takes the plan out with the picture', () => {
        const s = made();
        const { story, added } = addAfter(s, s.prose![0].id, 'picture');
        expect(story.panels).toHaveLength(4);
        expect(story.panels[0].id).toBe(story.prose!.find(b => b.id === added)!.panel);
        const moved = moveBlock(story, added, 1);
        expect(moved.panels[1].id).toBe(story.panels[0].id);
        expect(removeBlock(story, added).panels.map(p => p.id)).toEqual(s.panels.map(p => p.id));
        expect(kinds(removeBlock(story, added))).toBe(kinds(s));
    });
    it('never loses its last paragraph', () => {
        const s = { ...newStory('story'), prose: [{ id: 'a', kind: 'text' as const, text: 'Only one' }] };
        expect(removeBlock(s, 'a').prose).toEqual([{ id: 'a', kind: 'text', text: '' }]);
        expect(isEmpty(s)).toBe(false);
        expect(removeBlock(s, 'gone')).toBe(s);
    });
    it('counts words in languages without spaces, and picks letters that suit the story', () => {
        expect(countWords('“Don’t,” she said.')).toBe(3);
        expect(countWords('彼女は笑った')).toBe(3);
        expect(titleStyleOf({ genre: 'Fantasy' })).toBe('old');
        expect(titleStyleOf({ genre: 'Fantasy', titleStyle: 'round' })).toBe('round');
        expect(titleStyleOf({})).toBe('elegant');
        expect(titleStyleOf({ genre: 'Fantasy', artStyle: 'Modern editorial' })).toBe('modern');
        expect(titleStyleOf({ genre: 'Fantasy', artStyle: 'Painted graphic novel' })).toBe('old');
        expect(titleStyleOf({ artStyle: 'Clay and knit', titleStyle: 'round' })).toBe('round');
    });
});

describe('what readers get', () => {
    it('shows words and drawn pictures only, and nothing private', () => {
        const s = made();
        const story = { ...s, panels: s.panels.map((p, i) => i ? p : { ...p, picture: 'pic-1' }) };
        const shown = publicStory(story);
        expect(shown.prose!.blocks.filter(b => b.kind === 'picture').map(b => b.picture)).toEqual(['pic-1']);
        expect(shown.prose!.realPeople).toBe(true);
        expect(JSON.stringify(shown)).not.toMatch(/secret idea|Pencil in her hair/);
        expect(publicStory({ ...story, format: undefined }).prose).toBeUndefined();
    });
    it('survives damaged stories', () => {
        expect(publicStory({ ...made(), prose: 'x' as any }).prose!.blocks).toEqual([]);
        expect(publicStory({ ...made(), prose: [null, { kind: 'picture' }, { kind: 'text' }] as any }).prose!.blocks).toEqual([]);
    });
    const b = (kind: PublicBlock['kind'], text = '', over = {}): PublicBlock => ({ id: `${kind}${text.slice(0, 5)}${Math.random()}`, kind, text, ...over });
    it('runs words beside a small picture until its foot, and never past a pause', () => {
        const small = b('picture', '', { picture: 'x', beside: true });
        expect(flows([b('text', 'a'), small, b('text', 'b'), b('gap'), b('text', 'c')]).map(g => g.length)).toEqual([1, 2, 1, 1]);
        expect(flows([small, ...Array.from({ length: 6 }, () => b('text', 'x'.repeat(400)))])[0]).toHaveLength(4);
    });
    it('prints every word and picture inside the margins', () => {
        const text = 'A plain sentence about a station. '.repeat(14).trim();
        const blocks = Array.from({ length: 20 }, (_, i) => i % 5 === 3 ? b('picture', '', { picture: `p${i}`, beside: i % 2 === 0 }) : i % 7 === 6 ? b('line', 'It clicked.') : i % 9 === 8 ? b('gap') : b('text', text));
        const pages = layOutProse(blocks, (s, style) => s.length * LOOKS[style].size * 0.5, 'Made up.');
        const all = pages.flat(), words = (items: (string | undefined)[]) => items.join(' ').replace(/\s+/g, ' ').trim();
        expect(words(all.map(i => i.kind === 'words' ? i.text : ''))).toBe(words([...blocks.map(x => x.text), 'Made up.']));
        expect(all.flatMap(i => i.kind === 'picture' ? [i.file] : [])).toEqual(blocks.flatMap(x => x.picture ? [x.picture] : []));
        for (const page of pages) {
            expect(page.length).toBeGreaterThan(0);
            let y = 0;
            for (const item of page) {
                expect(item.y).toBeGreaterThanOrEqual(y);
                y = item.y + (item.kind === 'words' ? LOOKS[item.style].lead : item.h);
            }
            expect(y).toBeLessThanOrEqual(648 - 62 + 0.01);
        }
    });
});

describe('the picture style a story starts with', () => {
    it('follows the format until somebody chooses one', () => {
        expect(newStory('story').artStyle).toBe('Modern editorial');
        expect(inFormat(newStory('story'), 'comic')).toMatchObject({ format: 'comic', artStyle: 'Bold ink and flat color' });
        expect(inFormat(newStory('comic'), 'story').artStyle).toBe('Modern editorial');
        expect(inFormat({ ...newStory('story'), artStyle: 'Pixel art' }, 'comic').artStyle).toBe('Pixel art');
    });
});

describe('cards, caption and e-book', () => {
    const block = (kind: PublicBlock['kind'], text = '', picture?: string): PublicBlock => ({ id: `${kind}${text}${picture}`, kind, text, ...(picture && { picture }) });
    const told: PublicStory = {
        title: 'Salt & <Light>', language: 'en-US', panels: [], choice: null, back: null, front: { picture: 'front', description: 'A lamp', line: 'One lamp left.' },
        prose: { titleStyle: 'elegant', realPeople: true, blocks: [block('text', 'She lit it. Nobody came.'), block('picture', 'A "lamp"', 'a'), block('text', long), block('line', 'It burned.'), block('picture', 'The sea', 'b'), block('gap'), block('text', long), block('picture', 'The end', 'c')] },
    };
    it('makes four cards, and keeps the last picture for the story', () => {
        const cards = cardsOf(told);
        expect(cards.map(c => c.kind)).toEqual(['cover', 'opening', 'line', 'end']);
        expect(cards[1]).toMatchObject({ text: 'She lit it. Nobody came.', picture: 'a' });
        expect(cards[3]).toMatchObject({ picture: 'b', about: 'A short story, 1 minute' });
        expect(cardsOf({ ...told, prose: { ...told.prose!, blocks: [block('text', 'Hi.'), block('picture', 'x', 'only')] } })[3]).toMatchObject({ picture: 'front' });
    });
    it('says that real people are in made-up scenes, on every card with words from it and in the caption', () => {
        const noted = (s: PublicStory) => cardsOf(s).filter(c => 'note' in c && c.note).length;
        expect(noted(told)).toBe(2);
        expect(captionOf(told)).toBe('One lamp left.\n\nSalt & <Light>. A short story, 1 minute.\n\nThis is fiction. Some of the people in it are real, but what happens here is made up.');
        const plain = { ...told, prose: { ...told.prose!, realPeople: false } };
        expect(noted(plain)).toBe(0);
        expect(captionOf(plain)).not.toContain('fiction');
        expect(captionOf({ ...plain, language: 'es-ES' })).toContain('Un cuento, 1 minuto');
    });
    it('opens with whole sentences where it can', () => {
        expect(openingOf('The door shut behind her. Then the long quiet began again.', 40)).toBe('The door shut behind her.');
        expect(openingOf('“Is it bigger?” he asked, and nobody in the station said a word', 30)).toBe('“Is it bigger?”');
        expect(openingOf('a very long sentence that never seems to stop anywhere', 30)).toBe('a very long sentence that…');
        expect(openingOf('扉が閉まった。静けさが戻った。彼女は待った。', 15)).toBe('扉が閉まった。静けさが戻った。');
    });
    it('writes a book with every picture listed, and escapes the words', () => {
        const files = Object.fromEntries(epubTexts({ id: 'x1', story: told, made: new Date('2026-12-31T20:00:00Z') }).map(f => [f.name, f.data]));
        expect(files['book/story.xhtml']).toContain('Salt &amp; &lt;Light&gt;');
        expect(files['book/story.xhtml']).toContain('alt="A &quot;lamp&quot;"');
        expect(files['book/story.xhtml']).toContain('This is fiction');
        for (const n of [1, 2, 3]) { expect(files['book/story.xhtml']).toContain(`src="p${n}.jpg"`); expect(files['book/book.opf']).toContain(`href="p${n}.jpg"`); }
        expect(files['book/book.opf']).toContain('2026-12-31T20:00:00Z');
        expect(epubTexts({ id: 'x', story: { ...told, language: 'ar' }, made: new Date() }).find(f => f.name === 'book/book.opf')!.data).toContain('page-progression-direction="rtl"');
    });
    it('puts files in a zip other programs can check', async () => {
        const bytes = new Uint8Array(await (await zip([{ name: 'mimetype', data: 'application/epub+zip' }, { name: 'é.txt', data: '123456789' }])).arrayBuffer()), view = new DataView(bytes.buffer);
        // An e-book is recognized by its first file, which stands at a fixed place
        expect(new TextDecoder().decode(bytes.slice(30, 58))).toBe('mimetypeapplication/epub+zip');
        expect(view.getUint32(58 + 14, true)).toBe(0xCBF43926);
        expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054B50);
        expect(view.getUint16(bytes.length - 12, true)).toBe(2);
    });
});

describe('picture books', () => {
    const bookPlan = storyRequest({ ...ask, pictureBook: true });
    const page = (n: number) => ({ ...picture(`picture ${n}`), text: `Page ${n} says ten words so that the story is long enough.` });
    const eight = Array.from({ length: 8 }, (_, i) => page(i + 1));
    const book = () => applyWriting({ ...start(), pictureBook: true }, tidyStory({ ...answer, pages: eight }, bookPlan));
    const texts = (s: Story) => s.prose!.filter(b => b.kind === 'text').map(b => b.text.split(' ')[1]).join('');

    it('asks for pages, and still for one ending', () => {
        expect(bookPlan).toMatchObject({ pictures: 8, pictureBook: true });
        expect(bookPlan.request.prompt).toContain('exactly 8 pages');
        expect(bookPlan.request.prompt).toContain('Never end on a question');
        expect(plan.request.prompt).not.toContain('picture book');
        for (const length of ['quick', 'short', 'long'] as const) {
            const asked = storyRequest({ ...ask, length, pictureBook: true });
            expect(lengthOf({ length, pictureBook: true })).toMatchObject({ words: asked.words, pictures: asked.pictures });
        }
    });
    it('makes every page a picture with words, and refuses half a book', () => {
        expect(kinds(book())).toBe(Array(8).fill('picture text').join(' '));
        expect(book().panels.map(p => p.action)).toEqual(eight.map(p => p.action));
        expect(() => tidyStory({ ...answer, pages: eight.slice(0, 4) }, bookPlan)).toThrow('incomplete');
    });
    it('adds, moves and removes whole pages', () => {
        const s = book(), second = s.prose![2].id;
        expect(pageNumber(s, second)).toBe(2);
        expect(texts(movePage(s, second, -1))).toBe('21345678');
        expect(texts(movePage(s, second, 1))).toBe('13245678');
        expect(movePage(s, s.prose![0].id, -1)).toBe(s);
        expect(movePage(s, s.prose![15].id, 1)).toBe(s);
        const less = removePage(s, second);
        expect([texts(less), less.panels.length]).toEqual(['1345678', 7]);
        const more = addPage(s, second);
        expect([pageCount(more.story), pageNumber(more.story, more.added), more.story.panels.length]).toEqual([9, 3, 9]);
        expect(kinds(more.story)).toBe(Array(9).fill('picture text').join(' '));
        const one = { ...s, prose: s.prose!.slice(0, 2) };
        expect(removePage(one, one.prose[0].id)).toBe(one);
    });
    it('is a short story everywhere else, and can be turned into one or into a comic', () => {
        const b = inFormat(newStory('story'), 'picture-book');
        expect([isShortStory(b), formatOf(b), b.artStyle, picturesNeeded(b)]).toEqual([true, 'picture-book', 'Soft watercolor', 11]);
        expect(inFormat(b, 'story')).toMatchObject({ format: 'story', artStyle: 'Modern editorial' });
        expect(formatOf(inFormat(b, 'story'))).toBe('story');
        expect(formatOf(inFormat(b, 'comic'))).toBe('comic');
        expect(publicStory(book()).prose!.pictureBook).toBe(true);
        expect(publicStory(made()).prose!.pictureBook).toBeUndefined();
    });
    it('draws each page without the page before, so they do not all look the same', () => {
        const b = book(), at = b.panels.findIndex((p, i) => i > 0);
        const drawn = { ...b, panels: b.panels.map(p => ({ ...p, placeId: b.panels[0].placeId, picture: 'f' })) };
        const roles = (s: typeof drawn) => referencesFor(s, s.panels[at]).map(r => r.role);
        expect(roles(drawn)).not.toContain('previous-panel');
        expect(roles({ ...drawn, pictureBook: undefined })).toContain('previous-panel');
    });
    it('gives long words room from the picture first, then another page, and loses none', () => {
        const measure = (text: string, size: number) => text.length * size * 0.5;
        const lay = (words: number) => layOutBook(pagesOf<PublicBlock>([{ id: 'p', kind: 'picture', text: '', picture: 'f' }, { id: 't', kind: 'text', text: 'word '.repeat(words).trim() }]), measure);
        expect(lay(20)).toMatchObject([{ picture: { h: 576 } }]);
        const page = (words: number): PublicBlock[] => [{ id: `p${words}`, kind: 'picture', text: '', picture: 'f' }, { id: `t${words}`, kind: 'text', text: 'word '.repeat(words).trim() }];
        const both = layOutBook(pagesOf<PublicBlock>([...page(3), ...page(32)]), measure);
        expect(both[0].size).toBe(both[1].size);
        expect(both[0].size).toBeLessThan(20);
        expect(lay(90)[0].picture!.h).toBeLessThan(576);
        for (const n of [1, 45, 90, 400, 1500]) {
            const sheets = lay(n);
            expect(sheets.flatMap(s => s.lines).join(' ').split(' ').length).toBe(n);
            for (const s of sheets) { expect(s.top + s.lines.length * s.size * 1.36).toBeLessThanOrEqual(720 - 44); expect(s.top).toBeGreaterThanOrEqual(s.picture?.h || 0); }
        }
    });
});
