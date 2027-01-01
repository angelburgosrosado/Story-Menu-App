import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { drawingRequest, storyboardRequest, suggestionRequest, tidySuggestion } from '../ai/story';
import { applyIdea, IDEAS, SAMPLE } from '../studio/ideas';
import { styleArt } from '../studio/Options';
import * as S from '../studio/story';

const words = 'A dog finds a map.';

describe('picture options', () => {
    it('fits every style and color inside what the artist is sent', () => {
        for (const artStyle of Object.keys(S.ART_STYLES)) for (const colors of ['', ...Object.keys(S.COLORS)]) {
            const direction = S.artDirection({ artStyle, colors });
            expect(drawingRequest({ type: 'panel', prompt: words, artStyle: direction }).request.prompt).toContain(`ART STYLE: ${direction}.`);
        }
    });
    it('has a different sample picture for every style', () => {
        const art = Object.keys(S.ART_STYLES).map(styleArt);
        expect(new Set(art).size).toBe(art.length);
        for (const file of art) expect(existsSync(`public${file}`), file).toBe(true);
    });
    it('leaves colors out for styles that have their own', () => {
        expect(S.artDirection({ artStyle: 'Noir ink', colors: 'Bright' })).not.toContain('Colors');
        expect(S.artDirection({ artStyle: 'Pixel art', colors: 'Cool' })).toContain('Colors: cool blue');
        expect(S.artDirection({ artStyle: 'Modern editorial', colors: '' })).toContain('Colors: mostly ultramarine');
        expect(S.artDirection({ artStyle: 'Modern editorial', colors: 'Warm' })).not.toContain('ultramarine');
    });
    it('draws a story saved before the options existed', () => {
        expect(S.artDirection({ artStyle: 'A style that is gone' })).toBe(S.ART_STYLES[S.DEFAULT_STYLE]);
    });
    it('sends who it is for in full, with the rule about children first', () => {
        const cast = [S.newMember({ under18: true })];
        for (const readers of Object.keys({ ...S.READERS, ...S.OLD_READERS })) {
            const audience = S.audienceFor({ cast, readers });
            expect(audience).toMatch(/^Some characters are children, so keep every scene safe and wholesome\./);
            expect(storyboardRequest({ premise: words, cast: [{ id: 'a' }], places: [{ id: 'b' }], audience }).request.prompt).toContain(`Readers: ${audience}`);
        }
    });
});

describe('ideas', () => {
    it('are ready to plan, use known options and have their pictures', () => {
        for (const idea of [...IDEAS, SAMPLE]) {
            const story = applyIdea(S.newStory(), idea);
            expect(S.missingForPlan(story)).toBeNull();
            expect(S.ART_STYLES).toHaveProperty([story.artStyle]);
            expect(S.GENRES).toContain(story.genre);
            expect(S.MOODS).toContain(story.mood);
            expect(existsSync(`public${idea.art}`), idea.art).toBe(true);
        }
    });
});

describe('a cast from the idea', () => {
    const answer = { people: [{ name: 'Otto', description: 'Tall baker', under18: false }], places: [{ name: 'Bakery', description: 'Warm', landmarks: ['oven'] }] };
    it('needs a story and passes on kind and mood', () => {
        expect(() => suggestionRequest({ premise: ' ' })).toThrow('Say what the story is about.');
        const { prompt } = suggestionRequest({ premise: words, genre: 'Mystery', tone: 'Funny', language: 'Spanish' });
        expect(prompt).toContain('Genre: Mystery\nTone: Funny');
        expect(prompt).toContain('Write in Spanish');
    });
    it('refuses an incomplete answer', () => {
        expect(tidySuggestion(answer)).toEqual(answer);
        expect(() => tidySuggestion({ people: answer.people })).toThrow('incomplete');
        expect(() => tidySuggestion(null)).toThrow('incomplete');
    });
    it('never replaces people added while it was working', () => {
        const mine = S.newMember({ name: 'Mine' });
        const story = S.applySuggestion({ ...S.newStory(), cast: [mine] }, answer);
        expect(story.cast).toEqual([mine]);
        expect(story.places[0].name).toBe('Bakery');
    });
});

describe('comics on the dashboard', () => {
    it('says how far a comic got and picks its cover', () => {
        const base = S.newStory();
        expect(S.progressOf(base).step).toBe('photos');
        expect(S.coverOf(base)).toBeNull();
        const cast = [S.newMember({ sheet: 'sheet' })];
        expect(S.coverOf({ ...base, cast })).toEqual({ file: 'sheet', kind: 'drawing' });
        const panels = [S.newPanel({ picture: 'one' }), S.newPanel()];
        expect(S.progressOf({ ...base, cast, panels })).toEqual({ step: 'draw', text: '1 of 2 panels drawn' });
        expect(S.progressOf({ ...base, cast, panels: panels.slice(0, 1) }).step).toBe('share');
        expect(S.coverOf({ ...base, cast, panels })?.file).toBe('one');
    });
});
