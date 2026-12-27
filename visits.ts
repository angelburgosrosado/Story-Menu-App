/**
 * Tells the server that a page was opened, and when a page breaks. Uses no cookie and stores nothing in the
 * browser: whether this is a new visit is read from where the browser came from.
 */
const send = (path: string, body: object) => {
    if (navigator.webdriver) return;
    try { fetch(path, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })?.catch(() => undefined); } catch { /* counting must never get in the way */ }
};

/** False for a reload, the back button, and the way back from paying or from signing in with Google */
const isNewVisit = () => {
    const how = (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
    if (how && how !== 'navigate') return false;
    try { return !document.referrer || !(new URL(document.referrer).host === window.location.host || /(^|\.)stripe\.com$|^accounts\.google\.com$/.test(new URL(document.referrer).host)); } catch { return true; }
};

let first = true;
export function countPage(page: string, returning = false) {
    const arrived = first && !returning && isNewVisit();
    first = false;
    send('/api/visit', { page, arrived });
}

let reports = 0;
export function reportCrash(error: unknown, crashed = false) {
    const what = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? '');
    if (!what || reports >= 3) return;
    reports++;
    send('/api/problem', { what: what.slice(0, 300), page: window.location.pathname, crashed });
}

/** Lost connections, stopped requests and browser extensions are not problems with the site */
const NOT_OURS = /Failed to fetch|Load failed|NetworkError|AbortError|aborted|ResizeObserver|Script error|NotAllowedError/i;
export function watchForErrors() {
    window.addEventListener('error', event => {
        if (event.error && event.filename?.startsWith(window.location.origin) && !NOT_OURS.test(event.message)) reportCrash(event.error);
    });
    window.addEventListener('unhandledrejection', event => {
        const { reason } = event;
        if (reason instanceof Error && reason.stack?.includes(window.location.origin) && !NOT_OURS.test(`${reason.name} ${reason.message}`)) reportCrash(reason);
    });
}
