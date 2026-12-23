/**
 * Module Name: Story Pages
 * Purpose: Rules for which pages to build, what a rebuild may change, and how the outline maps to pages
 * Version: 1.0
 * Date: 2026-12-23
 * Phase: Phase 12 Refinement
 * What changed in this revision: Created so building and editing never overwrite finished, approved or edited pages.
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Beat, ChapterGoal, ComicFace, MAX_STORY_PAGES, TOTAL_PAGES } from './types';

const EDITABLE_TEXT = ['scene', 'dialogue', 'caption'] as const;
type EditableText = typeof EDITABLE_TEXT[number];

const isFinished = (face: ComicFace): boolean => !!face.imageUrl || !!face.isApproved;

/** The next pages that still need artwork, in reading order. Finished, approved and in-progress pages are left alone. */
export const pagesToBuild = (faces: ComicFace[], startPage: number, count: number, inProgress: ReadonlySet<number> = new Set()): number[] => {
    const finished = new Set(faces.filter(isFinished).map(f => f.pageIndex));
    const pages: number[] = [];
    for (let page = Math.max(1, startPage); page <= TOTAL_PAGES && pages.length < count; page++) {
        if (!finished.has(page) && !inProgress.has(page)) pages.push(page);
    }
    return pages;
};

/** A page that already has a written scene keeps its words when it is drawn again. */
export const hasWrittenScene = (face?: ComicFace): boolean => {
    const scene = face?.narrative?.scene?.trim();
    // Older saves stored these two messages as if they were the scene
    return !!scene && !/^(Generation failed due to|Generic scene for page \d+)/.test(scene);
};

export const applyTextEdit = (face: ComicFace, field: string, text: string): ComicFace => {
    if (!EDITABLE_TEXT.includes(field as EditableText)) return face;
    const narrative: Beat = face.narrative || { scene: '', choices: [], focus_char: 'other' };
    return { ...face, narrative: { ...narrative, [field]: text } };
};

/** First story page with nothing on it, or null when the book is full. */
export const firstFreePage = (faces: ComicFace[]): number | null => {
    const used = new Set(faces.map(f => f.pageIndex));
    for (let page = 1; page <= MAX_STORY_PAGES; page++) if (!used.has(page)) return page;
    return null;
};

/** Pages saved while they were still being drawn would otherwise show as loading forever. */
export const restoreSavedFaces = (faces: ComicFace[]): ComicFace[] => faces.map(f => (f.isLoading ? { ...f, isLoading: false } : f));

/** Scene numbers are page numbers, so they always follow the order shown in the outline. */
export const renumberScenes = (scenes: ChapterGoal[]): ChapterGoal[] =>
    scenes.map((scene, i) => {
        const chapterNum = i + 1;
        const title = scene.title === `Scene ${scene.chapterNum}` ? `Scene ${chapterNum}` : scene.title;
        return { ...scene, chapterNum, title };
    });

/** The starting outline has one goal for each story page and ends on the last page. */
export const buildDefaultPlan = (genre: string, storyGoal: string): ChapterGoal[] =>
    renumberScenes([
        ['Inciting Incident', `Introduce characters inside the ${genre} setting.`],
        ['Initial Pursuit', `Establish the primary objective: ${storyGoal}`],
        ['The Crossroads', 'Introduce a central obstacle or choice related to the premise.'],
        ['First Steps', 'Show the characters acting on that choice and what it leads to.'],
        ['Rising Trouble', 'Make the obstacle harder in a way that follows from what they did.'],
        ['The Turning Point', 'Reveal something that changes how the characters see the problem.'],
        ['The Setback', 'Let a plan fail, so the characters must rethink their approach.'],
        ['A New Plan', 'Use what they have learned so far to prepare a better way forward.'],
        ['Confrontation & Growth', 'Face the main obstacle directly, using what they have learned.'],
        ['Resolution', `Resolve the story objective: ${storyGoal}. Deliver the core learning message.`]
    ].map(([title, goal], i) => ({ chapterNum: i + 1, title, goal })));
