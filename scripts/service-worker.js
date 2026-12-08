/*
 * Moxie's service worker: lets the website open, and every tab load, without a connection.
 *
 * This is a template: scripts/write-service-worker.mjs fills in VERSION (build time + content
 * hash) and FILES (every file of the web export) and writes it to dist/sw.js after
 * `expo export`. A new deploy therefore changes sw.js, which makes browsers install it.
 *
 * A new version takes over at once. The previous version's files stay cached, so a tab still
 * running the old page can load its tabs; older versions are deleted.
 *
 * - Pages: network first, so a reload online always gets the newest site; offline (or after
 *   4 s without an answer) the cached copy.
 * - Built files (/_expo, /assets…): from the cache. Their names contain a content hash, so a
 *   cached copy is never stale. All are downloaded on install, so tabs not yet opened work too.
 * - /api and other sites: never touched; the app handles being offline itself.
 */
const VERSION = '__VERSION__';
const FILES = []; /* __FILES__ */
const CACHE = `moxie-web-${VERSION}`;
const PAGE_TIMEOUT_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        // Keep this version and the newest other one (what open tabs may still be running).
        const others = keys.filter((k) => k.startsWith('moxie-web-') && k !== CACHE).sort();
        return Promise.all(others.slice(0, -1).map((k) => caches.delete(k)));
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(request.mode === 'navigate' ? page(request) : file(request));
});

async function page(request) {
  // Pages only from this version's cache (caches.match would search the older one first).
  const cached = async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(request, { ignoreSearch: true })) ?? (await cache.match('/index.html'));
  };
  const network = fetch(request);
  const timeout = new Promise((resolve) => setTimeout(resolve, PAGE_TIMEOUT_MS));
  try {
    const response = await Promise.race([network, timeout.then(() => null)]);
    if (response) return response;
    return (await cached()) ?? (await network);
  } catch {
    const fallback = await cached();
    if (fallback) return fallback;
    throw new Error('Offline and not cached');
  }
}

async function file(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  // The host answers unknown paths with index.html; never store that under a file's name.
  const type = response.headers.get('content-type') ?? '';
  if (response.ok && !type.includes('text/html')) {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy));
  }
  return response;
}
