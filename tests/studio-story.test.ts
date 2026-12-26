import { describe, it, expect } from 'vitest';
import * as S from '../studio/story';
import type { Story } from '../studio/types';

const story = (over: Partial<Story> = {}): Story => {
    const nora = S.newMember({ id: 'nora', name: 'Nora', description: 'red raincoat', sheet: 'nora-sheet', fromPhoto: true, photos: ['photo-1'], previous: { file: 'old-nora', fromPhoto: false, drawnFrom: null } });
    const dog = S.newMember({ id: 'dog', name: 'Biscuit', description: 'golden coat', sheet: 'dog-sheet' });
    const beach = S.newPlace({ id: 'beach', name: 'Beach', landmarks: ['pier', 'lighthouse'], sheet: 'beach-sheet' });
    const both = [{ id: 'nora', side: 'left' as const }, { id: 'dog', side: 'right' as const }];
    return {
        ...S.newStory(), id: 'story', title: 'The map', premise: 'secret premise', cast: [nora, dog], places: [beach],
        photos: [{ id: 'photo-1', label: 'Nora', on: true }],
        panels: [
            S.newPanel({ id: 'p1', placeId: 'beach', shot: 'wide', characters: both, action: 'They arrive', caption: 'Low tide.', picture: 'pic-1' }),
            S.newPanel({ id: 'p2', placeId: 'beach', characters: both, action: 'Nora points', dialogue: [{ characterId: 'nora', text: 'Race you!' }] }),
            S.newPanel({ id: 'p3', placeId: 'beach', characters: both, action: 'They run' }),
        ],
        ...over,
    };
};

describe('photo reading', () => {
    it('links people to the photos that were sent and never lowers the under-18 answer', () => {
        const sent = [{ id: 'a', label: '', on: true }, { id: 'c', label: '', on: true }];
        const base = { ...S.newStory(), minors: true, photos: [sent[0], { id: 'b', label: 'left out', on: false }, sent[1]] };
        const out = S.applyReading(base, { people: [{ id: 'person-1', description: 'x', looksUnder18: false, photos: [2] }], places: [], photos: [{ photo: 1, summary: 'one' }, { photo: 2, summary: 'two' }] }, sent);
        expect(out.cast[0].photos).toEqual(['c']);
        expect(out.minors).toBe(true);
        expect(out.photos.map(p => p.label)).toEqual(['one', 'left out', 'two']);
    });
    it('raises the under-18 answer when a child is noticed', () => {
        const out = S.applyReading({ ...S.newStory(), minors: false }, { people: [{ description: 'x', looksUnder18: true, photos: [] }] }, []);
        expect(out.minors).toBe(true);
        expect(out.cast[0].under18).toBe(true);
    });
});

describe('continuity', () => {
    const change = (i: number, over: any) => { const s = story(); s.panels[i] = { ...s.panels[i], ...over }; return s; };
    it('is quiet when nothing jumps', () => expect(S.warningsFor(story(), 1)).toEqual([]));
    it('notices someone swapping sides, and fixes it', () => {
        const s = change(1, { characters: [{ id: 'nora', side: 'right' }] });
        const [w] = S.warningsFor(s, 1);
        expect(w.text).toContain('Nora is on the left in panel 1 and on the right in panel 2');
        expect(S.warningsFor(w.fix!.apply(s), 1)).toEqual([]);
    });
    it('notices a time jump without a caption, and fixes it', () => {
        const s = change(1, { time: 'night' });
        const [w] = S.warningsFor(s, 1);
        expect(w.fix!.label).toBe('Add “That night”');
        expect(S.warningsFor(w.fix!.apply(s), 1)).toEqual([]);
        expect(S.warningsFor({ ...s, language: 'es-MX' }, 1)[0].fix).toBeUndefined();
    });
    it('asks for a wide view in a new place', () => {
        const s = change(1, { placeId: 'cave' });
        expect(S.warningsFor(S.warningsFor(s, 1)[0].fix!.apply(s), 1)).toEqual([]);
    });
});

describe('editing the storyboard', () => {
    it('takes speech away with the person', () => {
        const p = S.placeCharacter(story().panels[1], 'nora', null);
        expect(p.characters.map(c => c.id)).toEqual(['dog']);
        expect(p.dialogue).toEqual([]);
    });
    it('moves panels within bounds', () => {
        expect(S.movePanel(story().panels, 'p1', 1).map(p => p.id)).toEqual(['p2', 'p1', 'p3']);
        expect(S.movePanel(story().panels, 'p1', -1).map(p => p.id)).toEqual(['p1', 'p2', 'p3']);
    });
    it('leaves no panel pointing at a removed person or place', () => {
        expect(S.removeMember(story(), 'nora').panels.every(p => p.characters.every(c => c.id !== 'nora'))).toBe(true);
        expect(S.removePlace(story(), 'beach').panels.every(p => p.placeId === '')).toBe(true);
    });
});

describe('drawing', () => {
    it('sends the people, the place and the last drawn panel there', () => {
        const s = story();
        expect(S.referencesFor(s, s.panels[2]).map(r => r.file)).toEqual(['nora-sheet', 'dog-sheet', 'beach-sheet', 'pic-1']);
        expect(S.referencesFor(s, s.panels[0]).map(r => r.role)).toEqual(['character', 'character', 'place']);
    });
    const seen = [{ photo: 'photo-1', head: { x: 0.5, y: 0.2, w: 0.1, h: 0.1 }, body: { x: 0.4, y: 0.2, w: 0.3, h: 0.7 } }, { photo: 'photo-2', head: { x: 0, y: 0, w: 0.3, h: 0.4 }, body: { x: 0, y: 0, w: 1, h: 1 } }];
    it('sends the largest real face of people drawn from photos, and nobody else', () => {
        const s = story({ minors: false, photos: ['photo-1', 'photo-2'].map(id => ({ id, label: '', on: true })) });
        s.cast = [{ ...s.cast[0], seen }, { ...s.cast[1], seen }];
        expect(S.facesFor(s, s.panels[1]).map(f => [f.member.id, f.face.photo])).toEqual([['nora', 'photo-2']]);
        expect(S.facesFor(story(), s.panels[1])).toEqual([]);
        const crowd = Array.from({ length: 8 }, (_, i) => S.newMember({ id: `c${i}`, sheet: `s${i}`, fromPhoto: true, seen }));
        const full = story({ cast: crowd });
        full.panels = [{ ...full.panels[1], characters: crowd.map(c => ({ id: c.id, side: 'left' as const })) }];
        expect(S.facesFor(full, full.panels[0])).toEqual([]);
    });
    it('leaves room around a face without leaving the photo', () => {
        expect(S.withRoom({ x: 0, y: 0.4, w: 0.2, h: 0.2 }, 0.5)).toEqual({ x: 0, y: expect.closeTo(0.3), w: expect.closeTo(0.3), h: expect.closeTo(0.4) });
    });
    it('keeps where faces are in the photos off the account, and puts it back here', () => {
        const s = story();
        s.cast[0] = { ...s.cast[0], seen };
        const saved = S.forAccount(s);
        expect(JSON.stringify(saved)).not.toContain('photo-2');
        expect(S.withDeviceParts(saved, s).cast[0].seen).toEqual(seen);
    });
    it('never sends more than nine references', () => {
        const cast = Array.from({ length: 12 }, (_, i) => S.newMember({ id: `c${i}`, sheet: `s${i}` }));
        const s = story({ cast });
        const panel = { ...s.panels[1], characters: cast.map(c => ({ id: c.id, side: 'left' as const })) };
        const refs = S.referencesFor({ ...s, panels: [s.panels[0], panel] }, panel);
        expect(refs).toHaveLength(9);
        expect(refs.at(-1)!.role).toBe('previous-panel');
    });
    it('notices a changed plan but not changed words', () => {
        const s = story();
        const panel = { ...s.panels[0], drawnFrom: S.planOf(s, s.panels[0]) };
        expect(S.planChanged(s, { ...panel, caption: 'New words' })).toBe(false);
        expect(S.planChanged(s, { ...panel, shot: 'medium' })).toBe(true);
    });
    it('gives wide and single panels a full row', () => {
        const rows = S.pageRows(['wide', 'medium', 'close-up', 'medium', 'wide'].map(shot => ({ shot })));
        expect(rows.map(r => [r.ratio, r.panels.map(p => p.index)])).toEqual([['16:9', [0]], ['4:3', [1, 2]], ['16:9', [3]], ['16:9', [4]]]);
    });
});

describe('translation', () => {
    const lines = S.linesToTranslate(story());
    it('numbers the lines and reads them back in place', () => {
        expect(S.numberLines(lines)).toBe('1. The map\n2. Low tide.\n4. Race you!');
        const back = S.readNumberedLines('1. El mapa\n2. Marea baja.\n4. ¡Una carrera!', lines)!;
        const s = S.applyTranslation(story(), 'es-MX', back);
        expect(S.titleOf(s)).toBe('El mapa');
        expect(S.wordsOf(s, s.panels[1]).dialogue[0].text).toBe('¡Una carrera!');
        expect(S.isTranslated(s, 'es-MX')).toBe(true);
        const edited = { ...s, panels: S.replaceIn(s.panels, 'p1', { caption: 'High tide.' }) };
        expect(S.isTranslated(edited, 'es-MX')).toBe(false);
        expect(S.wordsOf(edited, edited.panels[0]).caption).toBe('High tide.');
    });
    it('refuses an answer with a missing line', () => {
        expect(S.readNumberedLines('1. El mapa\n2. Marea baja.', lines)).toBeNull();
        expect(S.readNumberedLines('[Translated to es-MX]: whatever', lines)).toBeNull();
    });
});

describe('what leaves the device', () => {
    it('keeps photos and set-aside drawings out of the account copy, and puts them back', () => {
        const s = story();
        const saved = S.forAccount(s);
        expect(JSON.stringify(saved)).not.toMatch(/photo-1|old-nora/);
        expect(S.withDeviceParts(saved, s)).toEqual(s);
        expect(S.accountFiles(s)).not.toContain('photo-1');
        expect(S.deviceFiles(s)).toEqual(expect.arrayContaining(['photo-1', 'old-nora', 'pic-1']));
    });
    it('shows a reading link only finished pictures and words', () => {
        const s = story();
        s.panels[0].narration = { file: 'voice-1', words: 'Low tide.' };
        expect(S.publicStory(s).panels[0].narration).toBeNull();
        const out = S.publicStory({ ...s, readAloud: true });
        expect(out.panels).toEqual([{ id: 'p1', shot: 'wide', picture: 'pic-1', narration: 'voice-1', description: 'They arrive', caption: 'Low tide.', dialogue: [], heads: { boxes: expect.any(Array) } }]);
        expect(JSON.stringify(out)).not.toMatch(/secret premise|sheet|raincoat|photo/);
    });
});
