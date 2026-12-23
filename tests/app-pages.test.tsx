// @vitest-environment jsdom
/**
 * App Page Building Tests
 * Runs the real App with its two large screens replaced by stand-ins that record what App passes them.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup, waitFor, act } from '@testing-library/react';

const seen = vi.hoisted(() => ({ setup: null as any, workspace: null as any }));

vi.mock('../Setup', () => ({ Setup: (props: any) => { seen.setup = props; return null; } }));
vi.mock('../StoryWorkspace', () => ({ StoryWorkspace: (props: any) => { seen.workspace = props; return null; } }));
vi.mock('../KidStoryDashboard', () => ({ KidStoryDashboard: () => null }));
vi.mock('../Account', () => ({ AuthScreen: () => null, AccountPanel: () => null }));
vi.mock('../CheckoutModal', () => ({ CheckoutModal: () => null }));
vi.mock('../imageUtils', () => ({ fileToBase64: vi.fn() }));
vi.mock('../audio', () => ({ playPageTurnSFX: vi.fn(), playSparkleSFX: vi.fn(), startProceduralSoundtrack: vi.fn(), stopProceduralSoundtrack: vi.fn() }));
vi.mock('../firebase', () => ({ auth: {}, db: {}, signOutUser: vi.fn() }));
vi.mock('firebase/auth', () => ({ onAuthStateChanged: () => () => undefined }));
vi.mock('firebase/firestore', () => ({ doc: vi.fn(), getDoc: vi.fn() }));
vi.mock('../storageFirestore', () => ({ saveCharacterToFirestore: vi.fn(), saveProjectToFirestore: vi.fn() }));

import App from '../App';

const persona = { id: 'cody', displayName: 'Curious Cody', shortDescription: 'Asks questions.', visualSummary: 'Red hair', usageMode: 'none', consentStatus: 'Granted' };
const story = (pageIndex: number, extra: any = {}) => ({
    id: `page-${pageIndex}`, type: 'story', pageIndex, choices: [], isLoading: false, imageUrl: `old-${pageIndex}`,
    narrative: { scene: `scene ${pageIndex}`, caption: `caption ${pageIndex}`, choices: [], focus_char: 'hero' }, ...extra,
});

let beats: any[];
let images: any[];
let imageFails: boolean;

const pageAt = (i: number) => seen.workspace.comicFaces.find((f: any) => f.pageIndex === i);
const run = (fn: () => any) => act(async () => { await fn(); });
const openProject = async (faces: any[]) => {
    render(<App />);
    await waitFor(() => expect(seen.setup).toBeTruthy());
    await run(() => seen.setup.onSelectHero({ name: 'Curious Cody', base64: '', desc: 'hero' }));
    await run(() => seen.setup.onLoadProject({ id: 'p1', genre: 'High Fantasy', language: 'en-US', comicFaces: JSON.stringify(faces) }));
    await waitFor(() => expect(seen.workspace).toBeTruthy());
};

beforeEach(() => {
    Object.assign(seen, { setup: null, workspace: null });
    beats = []; images = []; imageFails = false;
    localStorage.clear();
    localStorage.setItem('story_menu_skin', 'comic');
    vi.stubGlobal('alert', vi.fn());
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn(async (input: any, init?: any) => {
        const reply = (body: any, status = 200) => new Response(JSON.stringify(body), { status });
        const url = String(input);
        if (url === '/api/gemini/beat') { beats.push(JSON.parse(init.body)); return reply({ scene: 'fresh scene', caption: 'fresh', choices: [], focus_char: 'hero' }); }
        if (url === '/api/gemini/image') { images.push(JSON.parse(init.body)); return imageFails ? reply({ error: 'The picture took too long to draw.' }, 504) : reply({ imageUrl: `new-${images.length}` }); }
        if (url === '/api/projects' && init?.method === 'POST') return reply({ id: 'project-9' });
        return reply([]);
    }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('building pages', () => {
    it('builds only the missing pages and leaves finished ones alone', async () => {
        await openProject([story(1), story(2, { isApproved: true }), story(4)]);
        await run(() => seen.workspace.onGenerateBatch(1, 2));
        expect(beats.map(b => b.pageNum)).toEqual([3, 5]);
        expect([1, 2, 4].map(i => pageAt(i).imageUrl)).toEqual(['old-1', 'old-2', 'old-4']);
        expect(pageAt(3).imageUrl).toBe('new-1');
    });

    it('draws an edited scene again without rewriting it', async () => {
        await openProject([story(1)]);
        await run(() => seen.workspace.onUpdateText(1, 'scene', 'my own scene'));
        await run(() => seen.workspace.onGenerateSinglePage('story', 1, 'story'));
        expect(beats).toHaveLength(0);
        expect(images[0].beat).toMatchObject({ scene: 'my own scene', caption: 'caption 1' });
        await run(() => seen.workspace.onGenerateSinglePage('story', 1, 'story', true));
        expect(beats).toHaveLength(1);
        expect(pageAt(1).narrative.scene).toBe('fresh scene');
    });

    it('never changes an approved page', async () => {
        await openProject([story(1, { isApproved: true })]);
        await run(() => seen.workspace.onGenerateSinglePage('story', 1, 'story', true));
        await run(() => seen.workspace.onUpdateText(1, 'scene', 'changed'));
        expect(images).toHaveLength(0);
        expect(pageAt(1).narrative.scene).toBe('scene 1');
    });

    it('keeps the old picture and words when a redraw fails', async () => {
        await openProject([story(1)]);
        imageFails = true;
        await run(() => seen.workspace.onGenerateSinglePage('story', 1, 'story'));
        expect(pageAt(1)).toMatchObject({ imageUrl: 'old-1', isLoading: false, error: 'The picture took too long to draw.', narrative: { scene: 'scene 1' } });
    });

    it('puts a copy on the first free page', async () => {
        await openProject([story(1), story(2)]);
        await run(() => seen.workspace.onDuplicatePanel(1));
        expect(pageAt(3)).toMatchObject({ imageUrl: 'old-1' });
        expect(seen.workspace.comicFaces.filter((f: any) => f.pageIndex === 2)).toHaveLength(1);
    });

    it('sends the reader choice to later pages', async () => {
        await openProject([story(3, { choices: ['Tell the truth', 'Stay safe'] })]);
        await run(() => seen.workspace.onChoosePath(3, 'Tell the truth'));
        await run(() => seen.workspace.onGenerateSinglePage('story', 10, 'story'));
        expect(beats[0].history[0].resolvedChoice).toBe('Tell the truth');
    });
});

describe('the story plan', () => {
    const plan = [{ chapterNum: 1, title: 'Arrival', goal: 'They arrive' }, { chapterNum: 2, title: 'Trouble', goal: 'It rains' }];

    it('survives launch, reaches the pages and is saved with the project', async () => {
        render(<App />);
        await waitFor(() => expect(seen.setup).toBeTruthy());
        await run(() => seen.setup.onStoryBlueprintChange(plan));
        await run(() => seen.setup.onLaunch({ title: 'T', persona, personaRole: 'Main character' }));
        await waitFor(() => expect(beats.length).toBeGreaterThan(0), { timeout: 5000 });
        expect(beats[0].storyBlueprint).toEqual(plan);
        expect(seen.workspace.storyBlueprint).toEqual(plan);
        expect(JSON.parse(localStorage.getItem('blueprint_project-9')!)).toEqual(plan);
    });

    it('of a loaded draft replaces the plan of the open project', async () => {
        await openProject([story(1)]);
        await run(() => seen.workspace.onReset());
        await run(() => seen.setup.onLoadDraft({ title: 'D', storyBlueprint: plan }));
        expect(seen.setup.storyBlueprint).toEqual(plan);
    });
});
