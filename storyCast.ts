/**
 * Module Name: Story Cast
 * Purpose: Turns the character chosen in setup into the cast, language and style details that every page uses
 * Version: 1.0
 * Date: 2026-12-23
 * Phase: Phase 12 Refinement
 * What changed in this revision: Created so setup, the story studio and the server share one set of cast rules.
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Beat, GeneratedCharacterModel, LANGUAGES, Persona, STYLE_KEYWORDS } from './types';

export type CastSlot = 'hero' | 'friend' | 'villain';
export type StoryCast = Record<CastSlot, GeneratedCharacterModel | null>;

/** Written details about one character, sent to the story writer (never the photo). */
export interface CastMemberBrief {
    name?: string;
    personality?: string;
    look?: string;
}

const PERSONA_KEYS: (keyof Persona)[] = [
    'displayName', 'shortDescription', 'longDescription', 'personaType', 'roleDefaults', 'ageGroup',
    'stylePreference', 'visualSummary', 'generationSafeDescription', 'usageMode', 'referenceImageId',
    'referenceImageStatus', 'recurringCharacter', 'visibilityScope', 'consentStatus', 'moderationStatus',
    'approvedForGeneration'
];

/** Postgres returns lower-case column names and JSON lists as text; restore the shape the app expects. */
export const normalizePersona = (row: any): Persona => {
    const persona = { ...row };
    PERSONA_KEYS.forEach(key => {
        const column = key.toLowerCase();
        if (column === key || !(column in persona)) return;
        if (persona[key] === undefined) persona[key] = persona[column];
        delete persona[column]; // keeping both spellings would set the same column twice on save
    });
    if (typeof persona.roleDefaults === 'string') {
        try { persona.roleDefaults = JSON.parse(persona.roleDefaults); } catch { persona.roleDefaults = [persona.roleDefaults]; }
    }
    return persona;
};

/** Older saves stored the photo's image data in the written description. */
export const isImageData = (text?: string): boolean =>
    !!text && (text.startsWith('data:image/') || (text.length > 200 && /^[A-Za-z0-9+/=\s]+$/.test(text) && !/ /.test(text.trim())));

const stripDataPrefix = (image: string): string => image.replace(/^data:[^,]*,/, '');

const photoKey = (referenceImageId: string) => `character_photo_${referenceImageId}`;

/** Photos stay in this browser: the shared character list is readable by everyone. */
export const savePersonaPhoto = (referenceImageId: string, image: string): boolean => {
    try {
        localStorage.setItem(photoKey(referenceImageId), stripDataPrefix(image));
        return true;
    } catch (e) {
        console.warn('Could not keep the character photo in this browser', e);
        return false;
    }
};

export const getPersonaPhoto = (persona: Persona): string => {
    if (isImageData(persona.visualSummary)) return stripDataPrefix(persona.visualSummary);
    if (!persona.referenceImageId) return '';
    try { return localStorage.getItem(photoKey(persona.referenceImageId)) || ''; } catch { return ''; }
};

export const getPersonaLook = (persona: Persona): string => {
    if (persona.visualSummary && !isImageData(persona.visualSummary)) return persona.visualSummary.trim();
    return (persona.generationSafeDescription || '').trim();
};

/** The setup wizard casts one character, so any role that isn't a co-star or villain leads the story. */
export const castSlotForRole = (role?: string): CastSlot => {
    const text = (role || '').toLowerCase();
    if (/villain|nemesis|antagonist|arc[h]?-?rival/.test(text)) return 'villain';
    if (/co-?star|sidekick|friend|companion|supporting/.test(text)) return 'friend';
    return 'hero';
};

export const personaToCharacter = (persona: Persona): GeneratedCharacterModel => {
    const mayUsePhoto = persona.consentStatus === 'Granted' && persona.usageMode !== 'none';
    const personality = [persona.shortDescription, persona.longDescription].filter(Boolean).join(' ').trim();
    return {
        personaId: persona.id,
        name: persona.displayName,
        personality,
        look: getPersonaLook(persona),
        desc: personality || persona.displayName,
        base64: mayUsePhoto ? getPersonaPhoto(persona) : ''
    };
};

export const buildCast = (persona: Persona, role?: string): StoryCast => {
    const cast: StoryCast = { hero: null, friend: null, villain: null };
    cast[castSlotForRole(role)] = personaToCharacter(persona);
    return cast;
};

export const toCastBrief = (character: GeneratedCharacterModel | null, look?: string): CastMemberBrief | undefined =>
    character
        ? { name: character.name, personality: character.personality || character.desc, look: look || character.look }
        : undefined;

/** One line of the story prompt describing who a character is. */
export const describeCastMember = (member?: CastMemberBrief): string => {
    if (!member) return '';
    const parts: string[] = [];
    if (member.name) parts.push(`Name: ${member.name} (always use this exact name)`);
    if (member.personality) parts.push(`Personality, keep manner and way of speaking consistent with it: ${member.personality}`);
    if (member.look) parts.push(`Look, never change it: ${member.look}`);
    return parts.join('. ');
};

/** Bilingual stories use a "source-target" code such as "en-US-es-MX"; pages are written in the source language. */
export const languageNameFor = (code: string): string => {
    const find = (c: string) => LANGUAGES.find(l => l.code.toLowerCase() === c.toLowerCase());
    const [lang = '', region = ''] = code.split('-');
    const match = find(code) || find(`${lang}-${region}`) || LANGUAGES.find(l => l.code.split('-')[0] === lang.toLowerCase());
    return match ? match.name.replace(/^\S+\s+/, '') : 'English';
};

const ILLUSTRATION_STYLES: Record<string, string> = {
    'crayon': 'childlike drawing, vibrant colors, thick outlines, slightly smudged texture, simple shapes',
    'storybook': 'charming illustration, warm palette, clear details, friendly atmosphere, gentle aesthetic',
    'popup': 'vibrant, layered 3D elements, bold colors, playful depth, theatrical presentation',
    'claymation': 'stop-motion clay figures, textured surfaces, slightly quirky imperfections, soft lighting',
    'Pixar 3D': 'bouncy 3D animated characters, soft dynamic lighting, rounded shapes, expressive faces',
    'Watercolor Illustration': 'hand-painted watercolor texture, soft color washes, gentle edges',
    'Classic Comic Inking': 'heavy shadows, sharp black inks, comic book dot matrices, bold outlines',
    'Bedtime Crayon Sketch': 'simple hand-drawn crayon scribbles, friendly childlike shapes, soft colors'
};

export const styleKeywordsFor = (style: string, genre: string): string =>
    ILLUSTRATION_STYLES[style] || STYLE_KEYWORDS[genre] || STYLE_KEYWORDS['Custom'];

export const normalizeFocus = (focus: unknown): Beat['focus_char'] =>
    ['hero', 'friend', 'villain', 'other'].includes(focus as string) ? focus as Beat['focus_char'] : 'hero';

/** Remove a leading speaker label only when it is a known role or cast name, and quotes only when they wrap the line. */
export const cleanStoryText = (text: string, castNames: (string | undefined)[] = []): string => {
    const labels = ['hero', 'co-star', 'friend', 'sidekick', 'villain', 'arc-rival', 'nemesis', 'narrator', 'caption', 'dialogue', ...castNames]
        .filter((l): l is string => !!l)
        .map(l => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const unquoted = (value: string) => value.trim().replace(/^(["'“])([\s\S]*)(["'”])$/, '$2').trim();
    return unquoted(unquoted(text).replace(new RegExp(`^(?:${labels.join('|')})\\s*:\\s*`, 'i'), ''));
};

/**
 * Whose face belongs on this image. Covers follow the lead character; a story page follows its focus and
 * returns nothing when the focus is someone outside the cast.
 */
export const focusCharacter = <T>(type: string, focus: string | undefined, cast: Record<CastSlot, T | null | undefined>): T | null => {
    if (type !== 'story') return cast.hero || cast.friend || cast.villain || null;
    const slot = (focus || '').toLowerCase() === 'co-star' ? 'friend' : (focus || '').toLowerCase();
    return slot === 'hero' || slot === 'friend' || slot === 'villain' ? cast[slot] || null : null;
};

const GUEST_PERSONAS_KEY = 'guest_characters';

/** Characters made without an account are kept in this browser instead of on the server. */
export const loadGuestPersonas = (): Persona[] => {
    try {
        const saved = JSON.parse(localStorage.getItem(GUEST_PERSONAS_KEY) || '[]');
        return Array.isArray(saved) ? saved : [];
    } catch { return []; }
};

export const isGuestPersona = (id?: string): boolean => !!id && id.startsWith('guest-');

export const saveGuestPersona = (persona: Persona): Persona => {
    const saved = { ...persona, id: isGuestPersona(persona.id) ? persona.id : `guest-${crypto.randomUUID()}` };
    localStorage.setItem(GUEST_PERSONAS_KEY, JSON.stringify([...loadGuestPersonas().filter(p => p.id !== saved.id), saved]));
    return saved;
};

export const removeGuestPersona = (id: string): void =>
    localStorage.setItem(GUEST_PERSONAS_KEY, JSON.stringify(loadGuestPersonas().filter(p => p.id !== id)));
