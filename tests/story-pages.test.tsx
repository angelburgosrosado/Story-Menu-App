// @vitest-environment jsdom
/**
 * Story Pages Tests
 * Building and editing must never overwrite finished, approved or edited pages.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { WorkspacePages } from '../WorkspacePages';
import { applyTextEdit, buildDefaultPlan, firstFreePage, hasWrittenScene, pagesToBuild, renumberScenes, restoreSavedFaces } from '../storyPages';
import { ComicFace, MAX_STORY_PAGES, TOTAL_PAGES } from '../types';

const page = (pageIndex: number, extra: Partial<ComicFace> = {}): ComicFace =>
    ({ id: `page-${pageIndex}`, type: 'story', choices: [], isLoading: false, pageIndex, ...extra });

describe('page rules', () => {
    it('builds only the next missing pages', () => {
        const faces = [page(1, { imageUrl: 'a' }), page(2), page(3, { isApproved: true }), page(4, { imageUrl: 'b' })];
        expect(pagesToBuild(faces, 1, 2)).toEqual([2, 5]);
        expect(pagesToBuild(faces, 1, 2, new Set([2]))).toEqual([5, 6]);
        const full = Array.from({ length: TOTAL_PAGES }, (_, i) => page(i + 1, { imageUrl: 'x' }));
        expect(pagesToBuild(full, 1, TOTAL_PAGES)).toEqual([]);
    });

    it('keeps an edit in the words used to draw the page', () => {
        const edited = applyTextEdit(page(1, { narrative: { scene: 'old', caption: 'c', choices: [], focus_char: 'hero' } }), 'scene', 'new');
        expect(edited.narrative).toMatchObject({ scene: 'new', caption: 'c', focus_char: 'hero' });
        expect(applyTextEdit(page(1), 'imageUrl', 'x')).toEqual(page(1));
        expect(hasWrittenScene(edited)).toBe(true);
        expect(hasWrittenScene(page(1))).toBe(false);
        expect(hasWrittenScene(applyTextEdit(page(1), 'scene', 'Generation failed due to limits'))).toBe(false);
    });

    it('finds a free page for a copy and clears stuck loading', () => {
        expect(firstFreePage([page(1), page(3)])).toBe(2);
        expect(firstFreePage(Array.from({ length: MAX_STORY_PAGES }, (_, i) => page(i + 1)))).toBeNull();
        expect(restoreSavedFaces([page(1, { isLoading: true })])[0].isLoading).toBe(false);
    });

    it('numbers scenes by position and plans every story page', () => {
        const moved = renumberScenes([{ chapterNum: 2, title: 'Scene 2', goal: 'b' }, { chapterNum: 1, title: 'Arrival', goal: 'a' }]);
        expect(moved.map(s => [s.chapterNum, s.title])).toEqual([[1, 'Scene 1'], [2, 'Arrival']]);
        const plan = buildDefaultPlan('Fantasy', 'Be kind');
        expect(plan).toHaveLength(MAX_STORY_PAGES);
        expect(plan.at(-1)!.goal).toContain('Be kind');
    });
});

describe('Build Scenes screen', () => {
    beforeEach(() => { vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }))); });
    afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

    const show = (faces: ComicFace[], selected: number) => {
        const calls = { onGenerateBatch: vi.fn(), onGenerateSinglePage: vi.fn(), onChoosePath: vi.fn() };
        render(<WorkspacePages comicFaces={faces as any} selectedPageIndex={selected} selectedPanelIndex={0} onSelectPage={vi.fn()} onSelectPanel={vi.fn()}
            onApprovePage={vi.fn()} onDuplicatePanel={vi.fn()} onUpdateText={vi.fn()} projectTitle="T" totalPages={TOTAL_PAGES} {...calls} />);
        return calls;
    };
    const button = (name: RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;

    it('locks an approved page', () => {
        show([page(1, { imageUrl: 'a', isApproved: true, narrative: { scene: 's', choices: [], focus_char: 'hero' } })], 1);
        expect(button(/^Redraw$/).disabled).toBe(true);
        expect(button(/^Rewrite & Redraw$/).disabled).toBe(true);
    });

    it('redraws without rewriting unless asked', async () => {
        const calls = show([page(1, { imageUrl: 'a', narrative: { scene: 's', choices: [], focus_char: 'hero' } })], 1);
        fireEvent.click(button(/^Redraw$/));
        await waitFor(() => expect(calls.onGenerateSinglePage).toHaveBeenCalledTimes(1));
        expect(calls.onGenerateSinglePage.mock.calls[0][3]).toBeFalsy();
    });

    it('tells a guest to sign in instead of doing nothing', async () => {
        const told = vi.fn();
        vi.stubGlobal('alert', told);
        vi.stubGlobal('fetch', vi.fn(async (_url: string, options?: RequestInit) => new Response('[]', { status: options?.method === 'POST' ? 401 : 200 })));
        const calls = show([page(1, { imageUrl: 'a', narrative: { scene: 's', choices: [], focus_char: 'hero' } })], 1);
        fireEvent.click(button(/^Redraw$/));
        await waitFor(() => expect(told).toHaveBeenCalledWith('Sign in to build your pages.'));
        expect(calls.onGenerateSinglePage).not.toHaveBeenCalled();
    });

    it('counts the pages left to build, shows the failure and passes on the choice', () => {
        const calls = show([page(3, { error: 'The picture took too long', choices: ['Tell the truth', 'Stay safe'], isDecisionPage: true, narrative: { scene: 's', choices: ['Tell the truth', 'Stay safe'], focus_char: 'hero' } })], 3);
        expect(screen.getAllByText(/The picture took too long/).length).toBeGreaterThan(0);
        fireEvent.click(button(new RegExp(`Build Remaining Pages.*${TOTAL_PAGES}`)));
        expect(calls.onGenerateBatch).toHaveBeenCalledWith(1, TOTAL_PAGES);
        fireEvent.click(button(/Tell the truth/));
        expect(calls.onChoosePath).toHaveBeenCalledWith(3, 'Tell the truth');
    });
});
