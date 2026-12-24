/** Stories that stop and let the reader choose */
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

describe('planning a choice', () => {
    const body = { premise: 'x', panelCount: 4, readerChooses: true, language: 'Spanish', cast: [{ id: 'mia' }], places: [{ id: 'cave' }] };
    const drawing = { placeId: 'cave', action: 'Mia looks' };
    const answer = { title: 'T', opening: [drawing, drawing, drawing], question: 'Now?', optionA: 'Go in', optionB: 'Run', endingA: [drawing], endingB: [drawing] };
    it('shares the panels out, most of them before the question', () => {
        expect(S.PANEL_COUNTS.map(n => Object.values(S.splitPanels(n)))).toEqual([[2, 1], [2, 2], [4, 2], [6, 3], [8, 4], [12, 6]]);
    });
    it('asks the writer for two endings only when the reader chooses', () => {
        const { request } = storyboardRequest(body);
        expect(Object.keys(request.schema.properties)).toEqual(expect.arrayContaining(['opening', 'question', 'endingA', 'endingB']));
        expect(request.prompt).toContain('2 opening panels, then a question with two answers, then two different endings of 1 panel each');
        expect(request.prompt).toContain('the answers in Spanish');
        const plain = storyboardRequest({ ...body, readerChooses: undefined }).request;
        expect(Object.keys(plain.schema.properties)).toEqual(['title', 'panels', 'frontCover', 'backCover']);
        expect(plain.prompt).not.toMatch(/question|undefined/);
        expect(() => storyboardRequest({ ...body, panelCount: 3 })).toThrow('at least 4');
    });
    it('turns the answer into one storyboard, and refuses one with a part missing', () => {
        const board = tidyStoryboard(answer, storyboardRequest(body));
        expect(board.panels.map(p => p.path)).toEqual([undefined, undefined, 'a', 'b']);
        const s = S.applyStoryboard(story(), board);
        expect(s.choice).toEqual({ question: 'Now?', options: { a: 'Go in', b: 'Run' } });
        expect(s.panels.map(p => p.path)).toEqual([undefined, undefined, 'a', 'b']);
        for (const gone of ['endingB', 'question', 'optionA', 'opening']) expect(() => tidyStoryboard({ ...answer, [gone]: undefined }, storyboardRequest(body)), gone).toThrow('incomplete');
        expect(S.applyStoryboard(s, { title: 'T', panels: [drawing] }).choice).toBeUndefined();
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
