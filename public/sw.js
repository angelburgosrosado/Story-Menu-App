/**
 * Service worker: lets the app open without a connection.
 * Pages come from the network first, so a new version shows up at once. Built files have a new name in
 * every version, so those come from the cache. Nothing from /api/ is ever stored, because it is private.
 */
const CACHE = 'story-menu-v2';
const SHELL = '/index.html';

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(CACHE).then((cache) => cache.add(SHELL)).catch(() => {}));
    self.skipWaiting();
});

// Also clears what earlier versions stored, which could include private answers
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

const store = (key, response) => {
    if (response.ok && response.type === 'basic') {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(key, copy)).catch(() => {});
    }
    return response;
};

self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

    if (request.mode === 'navigate') {
        // Every address opens the same app, so one copy is enough. /admin stays online only.
        if (url.pathname.startsWith('/admin')) return;
        // A reading link's page carries that comic's title, so it is not kept as the copy for every address.
        const keep = !url.pathname.startsWith('/read/');
        event.respondWith(fetch(request).then((r) => (keep ? store(SHELL, r) : r)).catch(async () => (await caches.match(SHELL)) || Response.error()));
        return;
    }
    if (url.pathname.startsWith('/assets/')) {
        event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((r) => {
            // A missing file answers with the page itself, which must not be kept as a script
            return (r.headers.get('content-type') || '').includes('text/html') ? r : store(request, r);
        })));
        return;
    }
    event.respondWith(fetch(request).then((r) => store(request, r)).catch(async () => (await caches.match(request)) || Response.error()));
});

self.addEventListener('message', (event) => {
    if (event.data === 'skipWaiting') self.skipWaiting();
});
