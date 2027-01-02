// @vitest-environment jsdom
/** Passing a news short on, and making one after reading one */
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { takeIdea } from '../homeIdea';
import { stampOf } from '../studio/news';
import { newStory } from '../studio/story';

vi.mock('../studio/newsCards', () => ({ makeNewsCards: async () => [1, 2, 3, 4].map(n => new Blob([String(n)])) }));
import { NewsShare } from '../studio/NewsScreens';

beforeEach(() => {
    sessionStorage.clear(); localStorage.clear();
    URL.createObjectURL = () => 'blob:x'; URL.revokeObjectURL = () => undefined;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState(null, '', '/'); });

const show = async (phone: boolean, shareToken: string | null, hours = 1) => {
    const calls: string[] = [];
    const writeText = vi.fn(async () => { calls.push('copy'); }), share = vi.fn(async (_: { files: File[] }) => { calls.push('share'); });
    vi.stubGlobal('matchMedia', () => ({ matches: phone }));
    vi.stubGlobal('navigator', { clipboard: { writeText }, share, canShare: () => true });
    const news: any = {
        host: 'x', ticked: ['a'], caption: 'Look at this',
        cards: { hook: 'Whales are back', big: '', what: 'What', why: 'Why', close: 'End' },
        found: { checkedAt: new Date(Date.now() - hours * 3600_000).toISOString(), facts: [] },
    };
    const story: any = { ...newStory('story'), format: 'news', news: { ...news, passed: stampOf(news) }, panels: [{ id: 'p', picture: 'pic', caption: '' }] };
    const session: any = { story, file: async () => new Blob(['p']), run: async (_: string, job: () => Promise<void>) => { await job(); } };
    const view: any = { story, busy: new Set(), errors: {}, shareToken };
    render(<NewsShare {...({ session, view, account: { id: 'a' }, go: vi.fn(), signIn: vi.fn() } as any)} />);
    await act(async () => { await new Promise(done => setTimeout(done, 50)); });
    return { calls, writeText, share };
};

describe('sharing a news short', () => {
    it('opens the phone’s menu with the four cards, with the caption and link already copied', async () => {
        const { calls, writeText, share } = await show(true, 'tok');
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Share' })); });
        expect(calls).toEqual(['copy', 'share']);
        expect(writeText).toHaveBeenCalledWith(`Look at this\n\n${window.location.origin}/read/tok`);
        expect(share.mock.calls[0][0].files).toHaveLength(4);
        expect(screen.getByRole('status').textContent).toContain('The caption is copied');
    });
    it('offers saving on a computer', async () => {
        await show(false, null);
        expect(screen.getByRole('button', { name: 'Save the cards' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
    });
    it('has a button for each network once there is a link, and none when the facts are old', async () => {
        await show(false, 'tok');
        const names = () => ['WhatsApp', 'Facebook', 'X', 'Email'].map(name => screen.queryByRole('link', { name })?.getAttribute('href'));
        expect(names().every(to => to?.includes(encodeURIComponent('/read/tok')))).toBe(true);
        cleanup();
        await show(false, null);
        expect(names().some(Boolean)).toBe(false);
        cleanup();
        await show(false, 'tok', 30);
        expect(names().some(Boolean)).toBe(false);
    });
});

describe('"Make your own" on a news short', () => {
    it('asks for a new news short, and leaves a plain address behind', async () => {
        window.history.replaceState(null, '', '/make-news');
        vi.resetModules();
        await import('../MainLayout');
        expect(window.location.pathname).toBe('/');
        expect(takeIdea()).toEqual({ format: 'news' });
    });
});
