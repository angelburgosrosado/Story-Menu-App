/**
 * Story Cast Tests
 * The character, language and style chosen in setup must reach every page unchanged.
 */

import { describe, it, expect } from 'vitest';
import {
    buildCast, castSlotForRole, cleanStoryText, describeCastMember, focusCharacter, getPersonaLook,
    languageNameFor, normalizeFocus, normalizePersona, styleKeywordsFor, toCastBrief
} from '../storyCast';
import { Persona, STYLE_KEYWORDS } from '../types';

const photo = '/9j/' + 'A'.repeat(400);
const cody = {
    id: 'cody', displayName: 'Curious Cody', shortDescription: 'Asks endless questions.', longDescription: '',
    visualSummary: 'Curly red hair, blue t-shirt', generationSafeDescription: 'A child with red hair',
    usageMode: 'likeness', consentStatus: 'Granted'
} as Persona;

describe('casting', () => {
    it('puts the character in the slot for their role', () => {
        expect(castSlotForRole('Main character')).toBe('hero');
        expect(castSlotForRole('Science explainer')).toBe('hero');
        expect(castSlotForRole('Co-Star')).toBe('friend');
        expect(castSlotForRole('Arc-Rival')).toBe('villain');
        expect(castSlotForRole('Villain')).toBe('villain');
        const cast = buildCast(cody, 'Main character');
        expect(cast.hero).toMatchObject({ name: 'Curious Cody', look: 'Curly red hair, blue t-shirt' });
        expect(cast.friend).toBeNull();
        expect(cast.villain).toBeNull();
    });

    it('recovers a photo saved in the description and uses it only with consent', () => {
        const old = { ...cody, visualSummary: photo };
        expect(getPersonaLook(old)).toBe('A child with red hair');
        expect(buildCast(old).hero?.base64).toBe(photo);
        expect(buildCast({ ...old, consentStatus: 'Not Granted' }).hero?.base64).toBe('');
        expect(buildCast({ ...old, usageMode: 'none' }).hero?.base64).toBe('');
    });

    it('restores database column names without keeping both spellings', () => {
        const persona: any = normalizePersona({ id: '1', displayname: 'Ada', roledefaults: '["Main character"]', status: 'Active' });
        expect(persona).toEqual({ id: '1', displayName: 'Ada', roleDefaults: ['Main character'], status: 'Active' });
    });

    it('describes the character to the story writer without the photo', () => {
        const line = describeCastMember(toCastBrief(buildCast({ ...cody, visualSummary: photo }).hero));
        expect(line).toContain('Curious Cody');
        expect(line).toContain('Asks endless questions.');
        expect(line).not.toContain(photo);
    });
});

describe('page text', () => {
    it('strips speaker labels but never real dialogue', () => {
        expect(cleanStoryText('HERO: Run!')).toBe('Run!');
        expect(cleanStoryText('Curious Cody: "Why is it blue?"', ['Curious Cody'])).toBe('Why is it blue?');
        expect(cleanStoryText('I warned you Marcus: never open that door')).toBe('I warned you Marcus: never open that door');
        expect(cleanStoryText("Don't stop, it's here")).toBe("Don't stop, it's here");
    });
});

describe('focus', () => {
    const cast = { hero: 'H', friend: 'F', villain: 'V' };
    it('keeps villain pages about the villain', () => {
        expect(normalizeFocus('villain')).toBe('villain');
        expect(normalizeFocus('nonsense')).toBe('hero');
        expect(focusCharacter('story', 'villain', cast)).toBe('V');
        expect(focusCharacter('story', 'villain', { ...cast, villain: null })).toBeNull();
        expect(focusCharacter('story', 'other', cast)).toBeNull();
        expect(focusCharacter('cover', 'other', cast)).toBe('H');
    });
});

describe('language and style', () => {
    it('names the language, using the source language for bilingual stories', () => {
        expect(languageNameFor('es-MX')).toBe('Spanish');
        expect(languageNameFor('zh-TW')).toBe('Chinese (Traditional)');
        expect(languageNameFor('es-MX-en-US')).toBe('Spanish');
        expect(languageNameFor('xx-YY')).toBe('English');
    });
    it('uses the chosen illustration style before the genre style', () => {
        expect(styleKeywordsFor('Watercolor Illustration', 'Dark Sci-Fi')).toContain('watercolor');
        expect(styleKeywordsFor('unknown', 'Dark Sci-Fi')).toBe(STYLE_KEYWORDS['Dark Sci-Fi']);
    });
});
