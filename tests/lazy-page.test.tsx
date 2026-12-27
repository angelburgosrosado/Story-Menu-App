// @vitest-environment jsdom
/** What someone sees, and what is reported, when a page's file cannot be downloaded */
import React, { Suspense } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';

const reportCrash = vi.hoisted(() => vi.fn());
vi.mock('../visits', () => ({ reportCrash }));
import { lazyPage } from '../lazyPage';

const reload = vi.fn();
const gone = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module: https://x/assets/a.js'));
const open = (load: () => Promise<React.ComponentType>) => { const Page = lazyPage(load); render(<Suspense fallback={null}><Page /></Suspense>); };
let online = true;
beforeEach(() => {
    online = true; sessionStorage.clear(); reload.mockClear(); reportCrash.mockClear();
    vi.stubGlobal('location', { ...window.location, reload });
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('a page file that is not there', () => {
    it('loads the site again once, then shows a message and reports it as a small problem', async () => {
        open(gone);
        await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
        expect(reportCrash).not.toHaveBeenCalled();
        open(gone);
        expect((await screen.findByRole('alert')).textContent).toContain('did not load');
        expect(reload).toHaveBeenCalledTimes(1);
        expect(reportCrash.mock.calls).toEqual([['A page file could not be downloaded']]);
    });
    it('shows the message without reloading or reporting when the phone is offline', async () => {
        online = false; open(gone);
        await screen.findByRole('alert');
        expect(reload).not.toHaveBeenCalled(); expect(reportCrash).not.toHaveBeenCalled();
    });
    it('may load the site again after a page has opened', async () => {
        sessionStorage.setItem('story_menu_reloaded', '1');
        open(async () => () => <p>Here</p>);
        await screen.findByText('Here');
        expect(sessionStorage.length).toBe(0);
    });
});
