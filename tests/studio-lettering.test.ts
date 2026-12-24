/** Words stay off heads */
import { describe, expect, it } from 'vitest';
import { headsRequest, tidyHeads } from '../ai/story';
import { Box, headsIn, holdWords, moveWords, placeWords, Words, wrap } from '../studio/lettering';
import * as S from '../studio/story';

const measure = (text: string, size: number) => text.length * size * 0.52;
const place = (words: Words, w = 440, h = 330) => placeWords(words, w, h, { size: 15, smallest: 11 }, measure);
const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const long = 'We will look for your home together first thing tomorrow, I promise you that.';

describe('placing words', () => {
    // Where a head can be: any size, anywhere it can be drawn
    const spots = [0.2, 0.35, 0.5].flatMap(size => [0, 0.25, 0.5, 0.75, 1].flatMap(x => [0, 0.3, 0.6, 1].map(y => ({ x: x * (1 - size * 0.8), y: y * (1 - size), w: size * 0.8, h: size }))));
    it('keeps a caption and a long line off a head of any size, wherever it is', () => {
        for (const head of spots) for (const [w, h] of [[440, 330], [330, 248], [700, 394]]) {
            const words: Words = { caption: 'No home had appeared yet, but the dragon had found a safe place for tonight.', dialogue: [{ side: 'left', text: long, head: 0 }], heads: { ratio: 4 / 3, boxes: [head] } };
            const { items } = place(words, w, h), [face] = headsIn(words.heads, w, h);
            const at = JSON.stringify({ head, w, h });
            for (const item of items) {
                expect(hits(item, face), at).toBe(false);
                expect(item.x >= 0 && item.y >= 0 && item.x + item.w <= w + 0.01 && item.y + item.h <= h + 0.01, at).toBe(true);
            }
            expect(hits(items[0], items[1]), at).toBe(false);
        }
    });
    it('keeps two speakers in reading order, each with a tail toward the right one', () => {
        const heads = { ratio: 4 / 3, boxes: [{ x: 0.1, y: 0.4, w: 0.2, h: 0.3 }, { x: 0.7, y: 0.4, w: 0.2, h: 0.3 }] };
        const { items } = place({ caption: '', dialogue: [{ side: 'left', text: 'Where do you live?', head: 0 }, { side: 'right', text: 'Up on the mountain!', head: 1 }], heads });
        expect(items[0].x).toBeLessThan(items[1].x);
        expect(items[0].tail![1][0]).toBeLessThan(220);
        expect(items[1].tail![1][0]).toBeGreaterThan(220);
        for (const item of items) for (const face of headsIn(heads, 440, 330)) expect(hits(item, face)).toBe(false);
    });
    it('puts a line above its reply when the one on the right speaks first', () => {
        for (const [y, h] of [[0.2, 0.12], [0.4, 0.3], [0.25, 0.35]]) for (const caption of ['', 'The last mail round of the day was nearly done.']) for (const [w, tall] of [[1000, 562], [330, 186], [330, 248]]) {
            const heads = { ratio: w / tall, boxes: [{ x: 0.2, y, w: h * 0.7, h }, { x: 0.72, y: y + 0.15, w: h * 0.7, h }] };
            const { items } = place({ caption, dialogue: [{ side: 'right', text: 'I will keep watch. Quietly.', head: 1 }, { side: 'left', text: 'Good. This is home for tonight.', head: 0 }], heads }, w, tall);
            const [first, reply] = items.slice(-2);
            expect(reply.y, JSON.stringify({ y, h, caption, w, tall })).toBeGreaterThan(first.y);
            for (const item of items) for (const face of headsIn(heads, w, tall)) expect(hits(item, face)).toBe(false);
        }
    });
    it('puts a caption in the top left corner when nothing is in the way', () => {
        expect(place({ caption: 'At dawn.', dialogue: [] }).items[0]).toMatchObject({ x: 0, y: 0, lines: ['At dawn.'] });
    });
    it('follows the part of the picture that is cut off', () => {
        const [head] = headsIn({ ratio: 1, boxes: [{ x: 0.4, y: 0.4, w: 0.2, h: 0.2 }] }, 400, 200);
        expect([head.x, head.y, head.w, head.h].map(Math.round)).toEqual([160, 60, 80, 80]);
    });
    it('ends a line after a dash and keeps words whole in a small panel', () => {
        expect(wrap(s => s.length, 'Pendulum moving\u2014keep a well-known pace', 9)).toEqual(['Pendulum', 'moving\u2014', 'keep a', 'well-', 'known', 'pace']);
        const { items } = place({ caption: '', dialogue: [{ side: 'left', text: 'Pendulum moving\u2014keep that extraordinarily steady pressure!' }] }, 300, 225);
        expect(items[0].lines.join(' ')).toContain('extraordinarily');
        expect(items[0].lines.join(' ')).toContain('moving\u2014');
    });
    it('breaks a word that is wider than the line', () => {
        expect(wrap(s => s.length, 'a Donaudampfschiff', 8)).toEqual(['a Donaud', 'ampfschi', 'ff']);
    });
});

describe('heads in a drawing', () => {
    const cast = [{ id: 'mia', name: 'Mia', description: 'green hat', personality: '' }];
    const image = `data:image/jpeg;base64,/9j/${'A'.repeat(20)}`;
    it('are asked for with who is who, and only with an answer about children', () => {
        expect(headsRequest({ image, cast, containsMinors: false }).request.prompt).toContain('- mia: Mia. green hat');
        expect(() => headsRequest({ image, cast })).toThrow('containsMinors');
    });
    it('come back as shares of the picture', () => {
        const heads = tidyHeads({ heads: [{ who: 'mia', left: 300, top: 100, right: 100, bottom: 2000 }, { who: 'nobody', left: 5, top: 5, right: 5, bottom: 5 }, null] }, cast);
        expect(heads).toEqual([{ who: 'mia', x: 0.1, y: 0.1, w: expect.closeTo(0.2), h: 0.9 }]);
        expect(tidyHeads(null, cast)).toEqual([]);
    });
    const panel = S.newPanel({ id: 'p', picture: 'new', characters: [{ id: 'mia', side: 'right' }], dialogue: [{ characterId: 'mia', text: 'Hi' }], heads: { picture: 'new', ratio: 1.5, found: [{ x: 0, y: 0, w: 0.1, h: 0.1 }, { who: 'mia', x: 0.5, y: 0.2, w: 0.2, h: 0.2 }] } });
    it('belong to one drawing, and a redraw goes back to a guess from the plan', () => {
        expect(S.letteringOf(panel)).toMatchObject({ dialogue: [{ side: 'right', text: 'Hi', head: 1 }], heads: { ratio: 1.5 } });
        const redrawn = S.letteringOf({ ...panel, picture: 'newer' });
        expect(redrawn.heads.ratio).toBeUndefined();
        expect(redrawn.heads.boxes).toHaveLength(1);
        expect(redrawn.heads.boxes[0].x).toBeGreaterThan(0.5);
    });
    it('reach the reading link as plain numbers, without who is who', () => {
        const [out] = S.publicStory({ ...S.newStory(), panels: [{ ...panel, heads: { ...panel.heads!, found: [{ who: 'mia', x: 'x', y: 9, w: 0.2, h: 0.2 } as any] } }] }).panels;
        expect(out.heads).toEqual({ ratio: 1.5, boxes: [{ x: 0, y: 1, w: 0.2, h: 0.2 }] });
        expect(JSON.stringify(out)).not.toContain('mia');
    });
});

describe('words put in place by hand', () => {
    const heads = { ratio: 4 / 3, boxes: [{ x: 0.1, y: 0.4, w: 0.2, h: 0.3 }, { x: 0.7, y: 0.4, w: 0.2, h: 0.3 }] };
    const words: Words = { caption: 'At dawn, on the quiet side of the hill.', dialogue: [{ side: 'left', text: 'Where do you live?', head: 0 }, { side: 'right', text: '' }, { side: 'right', text: long, head: 1 }], heads };
    const shrunk = (a: Box, b: Box) => hits({ x: a.x + 2, y: a.y + 2, w: a.w - 4, h: a.h - 4 }, b);
    const where = ({ x, y, w, h, lines }: any) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), lines });
    const move = (words: Words, line: number | undefined, dx: number, dy: number, w = 440, h = 330) => {
        const layout = place(words, w, h);
        return moveWords(holdWords(words, layout, w, h), layout.items.find(i => i.line === line)!, dx, dy, w, h);
    };
    it('move only the box that was dragged, by the distance it was dragged', () => {
        const before = place(words).items.map(where), after = place(move(words, 0, 30, 60)).items.map(where);
        expect(after[1]).toEqual({ ...before[1], x: before[1].x + 30, y: before[1].y + 60 });
        expect([after[0], after[2]]).toEqual([before[0], before[2]]);
    });
    it('stay inside the panel, and in the corner they were pushed into, at every size', () => {
        const moved = move(move(words, 2, 9999, 9999), undefined, 9999, -9999);
        for (const [w, h] of [[440, 330], [400, 300], [700, 525]]) {
            const { items } = place(moved, w, h);
            expect(items[0].x + items[0].w).toBeCloseTo(w);
            expect(items[0].y).toBe(0);
            expect(items[2].x + items[2].w).toBeCloseTo(w);
            expect(items[2].y + items[2].h).toBeCloseTo(h);
        }
    });
    it('may sit on a head, and then have no tail when it is the one who speaks', () => {
        const alone = { ...words, caption: '', dialogue: [words.dialogue[0]] }, at = place(alone).items[0], [face] = headsIn(heads, 440, 330);
        const [item] = place(move(alone, 0, face.x - at.x, face.y + face.h / 2 - at.y - at.h / 2 + 10)).items;
        expect(hits(item, face)).toBe(true);
        expect(item.tail).toBeUndefined();
    });
    it('step aside on a smaller panel instead of covering a face or each other, unless they were put there', () => {
        const near = holdWords(words, place(words, 580, 326), 580, 326);
        const faces = headsIn(heads, 332, 187), { items } = placeWords(near, 332, 187, { size: 12, smallest: 11 }, measure);
        items.forEach((a, i) => {
            for (const face of faces) expect(hits(a, face)).toBe(false);
            for (const b of items.slice(i + 1)) expect(shrunk(a, b)).toBe(false);
        });
        const layout = place(words, 580, 326), [first, , last] = layout.items;
        const onTop = moveWords(holdWords(words, layout, 580, 326), last, first.x - last.x, first.y - last.y, 580, 326);
        const small = placeWords(onTop, 332, 187, { size: 12, smallest: 11 }, measure).items;
        expect(shrunk(small[0], small[2])).toBe(true);
    });
    it('leave room for a line that is added later', () => {
        const moved = move({ ...words, dialogue: [words.dialogue[0]] }, 0, 40, 0);
        const { items } = place({ ...moved, dialogue: [...moved.dialogue, { side: 'right', text: 'Up there!', head: 1 }] });
        expect(where(items[1])).toEqual(where(place(moved).items[1]));
        expect(hits(items[2], items[0]) || hits(items[2], items[1])).toBe(false);
    });
    it('are kept with the panel through new words, a translation, undo and the reading link, until the app places them again', () => {
        const panel = S.newPanel({ id: 'p', picture: 'art', characters: [{ id: 'mia', side: 'left' }], caption: 'Dawn.', dialogue: [{ characterId: 'mia', text: 'Hi' }] });
        const moved = S.placeByHand(panel, move(S.letteringOf(panel), 0, 25, 25));
        expect(moved.dialogue[0]).toMatchObject({ characterId: 'mia', text: 'Hi' });
        const story = S.applyTranslation({ ...S.newStory(), panels: [moved] }, 'es-ES', ['T', 'Alba.', 'Hola', ...Array(9).fill('')]);
        const spots = { captionAt: moved.captionAt, dialogue: [{ at: moved.dialogue[0].at }] };
        expect(S.letteringOf(moved, S.wordsOf(story, moved))).toMatchObject({ ...spots, caption: 'Alba.' });
        expect(S.publicStory(story).panels[0]).toMatchObject({ ...spots, caption: 'Alba.' });
        expect(S.isTranslated(story, 'es-ES')).toBe(true);
        expect(S.planOf(story, moved)).toBe(S.planOf(story, panel));
        expect(S.isPlacedByHand(moved)).toBe(true);
        expect(S.placeByApp(moved)).toEqual(panel);
    });
    it('reach the reading link as safe numbers', () => {
        const at = { x: '<b>', y: 7, wide: -1, more: 'secret' } as any;
        const [out] = S.publicStory({ ...S.newStory(), panels: [S.newPanel({ picture: 'art', caption: 'A', captionAt: at, held: { width: 'x', size: 1e9, letters: 99 } as any, dialogue: [{ characterId: 'x', text: 'Hi', at }] })] }).panels;
        expect(out).toMatchObject({ captionAt: { x: 0, y: 1, wide: 0.2 }, held: { width: 100, size: 100, letters: 1 } });
        expect(out.dialogue[0].at).toEqual({ x: 0, y: 1, wide: 0.2 });
        expect(JSON.stringify(out)).not.toContain('secret');
    });
});
