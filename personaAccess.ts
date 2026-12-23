/**
 * Module Name: Persona Access
 * Purpose: Decides who may see and change the characters people create in setup
 * Version: 1.0
 * Date: 2026-12-23
 * Phase: Phase 12 Refinement
 * What changed in this revision: Created so private characters are visible only to the person who made them.
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { isImageData, normalizePersona } from './storyCast';

/** The only fields a creator may change; anything else in a request is ignored. */
const EDITABLE_FIELDS = [
    'displayName', 'shortDescription', 'longDescription', 'personaType', 'roleDefaults', 'ageGroup',
    'audience_tags', 'language_tags', 'stylePreference', 'visualSummary', 'generationSafeDescription', 'usageMode',
    'referenceImageId', 'referenceImageStatus', 'recurringCharacter', 'visibilityScope', 'consentStatus'
];

const ownerOf = (row: any): string => String(row?.ownerEmail ?? row?.owneremail ?? '').toLowerCase();

export const ownsPersona = (row: any, email?: string): boolean =>
    !!email && !!ownerOf(row) && ownerOf(row) === email.toLowerCase();

/**
 * Characters this caller may see: their own, plus shared ones. The owner's address is never returned,
 * and image data that older versions kept in the description is returned only to the owner.
 */
export const visiblePersonas = (rows: any[], email?: string): any[] =>
    rows
        .filter(row => ownsPersona(row, email) || normalizePersona(row).visibilityScope === 'Public')
        .map(row => {
            const { ownerEmail, owneremail, ...persona } = normalizePersona(row) as any;
            if (!ownsPersona(row, email) && isImageData(persona.visualSummary)) persona.visualSummary = '';
            return { ...persona, canEdit: ownsPersona(row, email) };
        });

export const editablePersonaFields = (body: any): Record<string, any> =>
    Object.fromEntries(EDITABLE_FIELDS.filter(key => body?.[key] !== undefined).map(key => [key, body[key]]));
