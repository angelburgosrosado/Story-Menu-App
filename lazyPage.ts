import React from 'react';

const RELOADED = 'story_menu_reloaded';

/**
 * A page that is downloaded when it is first opened. A tab left open during an update asks for a file that no longer
 * exists, so the site is loaded again once to get the new version.
 */
export const lazyPage = <P extends object>(load: () => Promise<React.ComponentType<P>>) => React.lazy(async () => {
    try {
        const page = await load();
        try { sessionStorage.removeItem(RELOADED); } catch { /* storage is off */ }
        return { default: page };
    } catch (error) {
        let again = false;
        try { again = navigator.onLine && !sessionStorage.getItem(RELOADED); sessionStorage.setItem(RELOADED, '1'); } catch { /* storage is off, so it could reload forever */ }
        if (!again) throw error;
        window.location.reload();
        return new Promise<never>(() => undefined); // nothing to show while the page reloads
    }
});
