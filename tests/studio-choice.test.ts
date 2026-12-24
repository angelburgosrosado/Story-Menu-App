/** Every new story has one ending. Comics made while readers could choose keep working. */
import { describe, expect, it } from 'vitest';
import { storyboardRequest, tidyStoryboard } from '../ai/story';
import { layOut } from '../studio/exportPdf';
import * as S from '../studio/story';
import type { Panel, Story } from '../studio/types';

const panel = (id: string, path?: 'a' | 'b', over: Partial<Panel> = {}) => S.newPanel({ id, path, placeId: 'cave', action: id, picture: `pic-${id}`, characters: [{ id: 'mia', side: 'left' }], ...over });
const story = (over: Partial<Story> = {}): Story => ({
    ...S.newStory(), title: 'The cave', cast: [S.newMember({ id: 'mia', name: 'Mia' })], places: [S.newPlace({ id: 'cave', name: 'Cave' })],
    choice: { question: 'What should Mia do?', options: { a: 'Go in', b: 'Run home' } },
    panels: [panel('p1'), panel('p2'), panel('a1', 'a'), panel('a2', 'a'), panel('b1', 'b'), panel('b2', 'b')], ...over,
});
const ids = (panels: { id: string }[]) => panels.map(p => p.id).join();

describe('planning a new story', () => {
    const body = { premise: 'x', panelCount: 2, readerChooses: true, cast: [{ id: 'mia' }], places: [{ id: 'cave' }] };
    const drawing = { placeId: 'cave', action: 'Mia looks' };
    it('always asks for one definite ending', () => {
        const { schema, prompt } = storyboardRequest(body).request;
        expect(Object.keys(schema.properties)).toEqual(['title', 'ending', 'panels', 'frontCover', 'backCover']);
        expect(prompt).toContain('exactly 2 panels that tells one complete story');
        expect(prompt).toContain('Never end on a question, a cliffhanger, a choice for the reader');
    });
    it('replaces a story with two endings by one with a single ending', () => {
        const next = S.applyStoryboard(story(), tidyStoryboard({ title: 'T', panels: [drawing, drawing] }, storyboardRequest(body)));
        expect(next.choice).toBeUndefined();
        expect(next.panels.map(p => p.path)).toEqual([undefined, undefined]);
    });
});

describe('two endings', () => {
    it('both follow the last panel before the question, never each other', () => {
        const s = story();
        const from = (id: string) => S.referencesFor(s, s.panels.find(p => p.id === id)!).find(r => r.role === 'previous-panel')?.file;
        expect([from('a1'), from('b1'), from('b2')]).toEqual(['pic-p2', 'pic-p2', 'pic-b1']);
        const swapped = story({ panels: story().panels.map(p => p.id === 'b1' ? { ...p, characters: [{ id: 'mia', side: 'right' }] } : p) });
        expect(S.warningsFor(swapped, 4)[0].text).toContain('on the left in panel 2 and on the right in panel 5');
    });
    it('keep their own rows, and panels stay in their part', () => {
        const { panels } = story({ panels: [panel('p1'), panel('a1', 'a'), panel('a2', 'a'), panel('b1', 'b')] });
        expect(['p1', 'a1', 'b1'].map(id => S.ratioOf(panels, id))).toEqual(['16:9', '4:3', '16:9']);
        expect(S.movePanel(panels, 'a1', -1)).toBe(panels);
        expect(ids(S.movePanel(panels, 'a1', 1))).toBe('p1,a2,a1,b1');
        expect(S.addPanelAfter(panels, 'a2').panels.map(p => p.path)).toEqual([undefined, 'a', 'a', 'a', 'b']);
        expect(panels.map(p => S.canDelete(story({ panels }), p))).toEqual([false, true, true, false]);
    });
});

describe('what readers get', () => {
    it('is the question with both endings', () => {
        const out = S.publicStory(story());
        expect(out.choice).toEqual(story().choice);
        expect(out.panels.map(p => p.path)).toEqual([undefined, undefined, 'a', 'a', 'b', 'b']);
    });
    it('stops before the question until both endings have a drawing', () => {
        const s = story({ panels: story().panels.map(p => p.path === 'b' ? { ...p, picture: null } : p) });
        expect([ids(S.publicStory(s).panels), S.publicStory(s).choice]).toEqual(['p1,p2', null]);
        expect(S.publicStory(story({ choice: undefined, panels: [panel('p1')] })).choice).toBeNull();
    });
    it('is translated with the rest, and notices a changed answer', () => {
        const s = story();
        const es = S.applyTranslation(s, 'es-MX', S.linesToTranslate(s).map(l => l && `¡${l}!`));
        expect(S.publicStory(es).choice).toEqual({ question: '¡What should Mia do?!', options: { a: '¡Go in!', b: '¡Run home!' } });
        expect(S.isTranslated(es, 'es-MX')).toBe(true);
        const edited = { ...es, choice: { ...es.choice!, question: 'Now what?' } };
        expect(S.isTranslated(edited, 'es-MX')).toBe(false);
        expect(S.publicStory(edited).choice!.question).toBe('Now what?');
    });
    it('fits on numbered pages', () => {
        const wide = Array.from({ length: 5 }, () => ({ shot: 'wide' }));
        expect(layOut(wide, 3, 36).rows.map(r => r.page)).toEqual([3, 3, 4, 4, 5]);
        expect(layOut([], 2, 36)).toEqual({ rows: [], page: 2, y: 36 });
    });
});
