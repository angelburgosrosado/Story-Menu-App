/** Words stay off heads */
import { describe, expect, it } from 'vitest';
import { headsRequest, tidyHeads } from '../ai/story';
import { Box, headsIn, placeWords, Words, wrap } from '../studio/lettering';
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
