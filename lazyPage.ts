import React, { createElement as h } from 'react';
import { reportCrash } from './visits';

const RELOADED = 'story_menu_reloaded';
/** What Chrome, Firefox, Safari and Vite say when a page's file could not be downloaded */
const NOT_DOWNLOADED = /dynamically imported module|Importing a module script failed|Unable to preload CSS|not a valid JavaScript MIME type/i;

const NotDownloaded = () => h('main', { role: 'alert', style: { minHeight: '60vh', padding: '64px 20px', textAlign: 'center', fontSize: 18, lineHeight: 1.5 } },
    h('p', null, 'This page did not load. Check your connection, then try again.'),
    h('button', { type: 'button', onClick: () => window.location.reload(), style: { marginTop: 20, minHeight: 48, padding: '8px 24px', border: '3px solid currentColor', fontWeight: 700 } }, 'Try again'));

/**
 * A page that is downloaded when it is first opened. A tab left open during an update asks for a file that no longer
 * exists, so the site is loaded again once to get the new version. If that does not help, a short message is shown.
 */
export const lazyPage = <P extends object>(load: () => Promise<React.ComponentType<P>>) => React.lazy(async (): Promise<{ default: React.ComponentType<P> }> => {
    try {
        const page = await load();
        try { sessionStorage.removeItem(RELOADED); } catch { /* storage is off */ }
        return { default: page };
    } catch (error) {
        if (!(error instanceof Error && NOT_DOWNLOADED.test(error.message))) throw error;
        let again = false;
        try { again = navigator.onLine && !sessionStorage.getItem(RELOADED); if (again) sessionStorage.setItem(RELOADED, '1'); } catch { /* storage is off, so it could reload forever */ }
        if (again) {
            window.location.reload();
            return new Promise<never>(() => undefined); // nothing to show while the page reloads
        }
        // One phone with a bad connection is not a crash, so this is emailed only when it keeps happening
        if (navigator.onLine) reportCrash('A page file could not be downloaded');
        return { default: NotDownloaded };
    }
});
