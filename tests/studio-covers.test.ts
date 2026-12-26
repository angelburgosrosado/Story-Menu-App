import { describe, expect, it } from 'vitest';
import { drawingRequest, storyboardRequest, suggestionRequest, tidyStoryboard, tidySuggestion } from '../ai/story';
import * as S from '../studio/story';
import type { Story } from '../studio/types';

const mia = S.newMember({ id: 'mia', name: 'Mia', description: 'green hat', sheet: 'mia-sheet', fromPhoto: true, under18: true });
const cave = S.newPlace({ id: 'cave', name: 'Cave', sheet: 'cave-sheet' });
const story = (over: Partial<Story> = {}): Story => ({
    ...S.newStory(), title: 'The cave', premise: 'secret premise', cast: [mia], places: [cave],
    panels: [S.newPanel({ id: 'p1', placeId: 'cave', characters: [{ id: 'mia', side: 'left' }], caption: 'Dark.', picture: 'pic' })], ...over,
});
const source = (id: string, updatedAt: number, cast = [mia], over = {}) => ({ id, title: `Comic ${id}`, artStyle: 'Noir ink', minors: true, updatedAt, cast, ...over });

describe('characters from earlier comics', () => {
    it('lists everyone who was drawn once, as they looked last', () => {
        const again = S.newMember({ id: 'mia-2', name: 'Mia', sheet: 'newer', reused: { id: 'mia', title: '', file: 'newer', artStyle: '', fromPhoto: true } });
        const found = S.collectCharacters([source('a', 1), source('b', 2, [again, S.newMember({ name: 'No drawing' }), S.newMember({ sheet: 'no-name' })])]);
        expect(found.map(c => [c.key, c.comic, c.member.sheet])).toEqual([['mia', 'b', 'newer']]);
    });
    it('brings the look along, only once, and remembers that a child was in the photo', () => {
        const [character] = S.collectCharacters([source('a', 1)]);
        const added = S.addCharacter({ ...S.newStory(), minors: false }, character, 'copy');
        expect(added.cast[0]).toMatchObject({ name: 'Mia', sheet: 'copy', under18: true, fromPhoto: true, photos: [] });
        expect(added.cast[0].id).not.toBe('mia');
        expect(added.minors).toBe(false);
        expect(S.fromChildPhoto(added, added.cast[0])).toBe(true);
        expect(S.addCharacter(added, character, 'again')).toBe(added);
        expect(S.accountFiles(added)).toEqual(['copy']);
    });
    it('asks for a redraw only while the style is different', () => {
        const [character] = S.collectCharacters([source('a', 1)]);
        const other = S.addCharacter(S.newStory(), character, 'copy');
        expect(S.needsDrawing(other, other.cast[0])).toBe(true);
        expect(S.needsDrawing({ ...other, artStyle: 'Noir ink' }, other.cast[0])).toBe(false);
        const redrawn = S.newSheet(other.cast[0], 'new-look', true);
        expect(S.needsDrawing(other, redrawn)).toBe(false);
        expect(S.accountFiles({ ...other, cast: [redrawn] })).toEqual(['new-look', 'copy']);
    });
    it('keeps them when photos are read or the rest is suggested', () => {
        const [character] = S.collectCharacters([source('a', 1)]);
        const base = S.addCharacter(S.newStory(), character, 'copy');
        expect(S.applyReading(base, { people: [{ description: 'x', photos: [] }] }, []).cast.map(c => c.name)).toEqual(['Mia', '']);
        const suggestion = { people: [{ name: 'mia', description: 'x' }, { name: 'Bo', description: 'y' }], places: [] };
        expect(S.applySuggestion(base, suggestion, true).cast.map(c => c.name)).toEqual(['Mia', 'Bo']);
    });
    it('tells the writer who is already in it', () => {
        const { prompt } = suggestionRequest({ premise: 'A trip', cast: [{ name: 'Mia', description: 'green hat' }] });
        expect(prompt).toContain('do not list them again:\n- Mia. green hat');
        const alone = { people: [], places: [{ name: 'Bakery', description: 'Warm', landmarks: [] }] };
        expect(tidySuggestion(alone, true)).toEqual(alone);
        expect(() => tidySuggestion(alone)).toThrow('incomplete');
    });
});

describe('covers', () => {
    const covered = (over = {}) => S.changePanel(story(over), 'front', c => ({ ...S.newPicture(c, 'front-pic', true, null), caption: 'By Ana' }));
    it('have a first plan in stories made before covers existed', () => {
        const { front, back } = S.coversOf(story());
        expect([front.placeId, front.characters, back.characters]).toEqual(['cave', [{ id: 'mia', side: 'left' }], []]);
        expect(S.ratioOf(story().panels, 'front')).toBe('3:4');
    });
    it('are planned with the story, and survive an answer without them', () => {
        const { cast, places, count } = storyboardRequest({ premise: 'x', panelCount: 1, cast: [{ id: 'mia' }], places: [{ id: 'cave' }] });
        const panels = [{ placeId: 'cave', action: 'Mia looks', characters: [], dialogue: [] }];
        const full = tidyStoryboard({ title: 'T', panels, frontCover: { placeId: 'nowhere', characters: [{ id: 'mia', side: 'up' }, { id: 'ghost' }], action: 'Mia waves' }, backCover: { placeId: 'cave', action: 'Cave', words: 'Dare to look?' } }, { cast, places, count });
        expect(full.covers.front).toEqual({ placeId: 'cave', characters: [{ id: 'mia', side: 'center' }], action: 'Mia waves' });
        expect(S.applyStoryboard(story(), full).covers!.back.caption).toBe('Dare to look?');
        expect(tidyStoryboard({ panels }, { cast, places, count }).covers.front.action).toBe('Mia looks');
    });
    it('are drawn from the cast and place, and the back follows the front', () => {
        const s = covered();
        expect(S.referencesFor(s, S.coversOf(s).front).map(r => r.role)).toEqual(['character', 'place']);
        expect(S.referencesFor(s, S.coversOf(s).back).map(r => [r.role, r.file])).toEqual([['place', 'cave-sheet'], ['style', 'front-pic']]);
        const { request } = drawingRequest({ type: 'front-cover', panel: { action: 'Mia waves' } });
        expect(request.aspectRatio).toBe('3:4');
        expect(request.prompt).toContain('front cover of a comic book');
        expect(() => drawingRequest({ type: 'back-cover', panel: {} })).toThrow('Say what to draw.');
    });
    it('lose a person who leaves the story', () => {
        const s = S.removeMember(covered(), 'mia');
        expect(s.cast).toEqual([]);
        expect(s.covers!.front.characters).toEqual([]);
    });
    it('are saved, translated and shown by the reading link once drawn', () => {
        const s = covered();
        expect(S.accountFiles(s)).toContain('front-pic');
        expect(S.coverOf(s)?.file).toBe('front-pic');
        expect(S.isTranslated(s, 'es-MX')).toBe(false);
        const lines = S.linesToTranslate(s);
        const es = S.applyTranslation(s, 'es-MX', lines.map(l => l && `¡${l}!`));
        expect(S.isTranslated(es, 'es-MX')).toBe(true);
        expect(S.publicStory(es)).toMatchObject({ title: '¡The cave!', front: { picture: 'front-pic', line: '¡By Ana!' }, back: null });
        expect(JSON.stringify(S.publicStory(S.changePanel(s, 'front', c => ({ ...c, action: 'Mia waves' }))))).not.toContain('secret premise');
        expect(S.publicStory(story()).front).toBeNull();
    });
    it('keep set-aside drawings on the device', () => {
        const s = S.changePanel(covered(), 'front', c => S.newPicture(c, 'second', false, null));
        const saved = S.forAccount(s);
        expect(saved.covers!.front.previous).toBeNull();
        expect(S.withDeviceParts(saved, s).covers!.front.previous?.file).toBe('front-pic');
        expect(S.deviceFiles(s)).toContain('front-pic');
    });
    it('make long titles smaller', () => {
        expect(S.coverTitleSize('Hi')).toBe(0.16);
        expect(S.coverTitleSize('Incomprehensibilities')).toBeLessThan(0.07);
        expect(S.coverTitleSize('word '.repeat(24))).toBeLessThan(0.08);
    });
});
