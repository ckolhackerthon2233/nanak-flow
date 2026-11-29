/*
 * Nanak Flow service worker.
 *
 * It exists so the app can be installed and shows a friendly page when offline.
 * It must never store patient data. So:
 * - API, auth and realtime requests (/api/*, /socket.io/*) are never touched.
 * - Pages are always fetched from the network. Only the static /offline page is
 *   cached, and it is served when a page can't be reached.
 * - Only build assets with hashed names (/_next/static/*) and app icons are cached.
 */
const CACHE = 'nanak-flow-static-v1';
const OFFLINE_URL = '/offline';
const PRECACHE = [OFFLINE_URL, '/icons/icon-192.png', '/icons/icon-512.png'];

/**
 * How to handle a request: 'ignore' (browser default), 'network' (page with offline
 * fallback) or 'cache-first' (immutable static asset).
 */
function strategyFor(request, origin) {
  if (request.method !== 'GET') return 'ignore';
  const url = new URL(request.url);
  if (url.origin !== origin) return 'ignore';
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io')) return 'ignore';
  if (request.mode === 'navigate') return 'network';
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) return 'cache-first';
  return 'ignore';
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const strategy = strategyFor(event.request, self.location.origin);

  if (strategy === 'network') {
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.match(OFFLINE_URL).then((cached) => cached || Response.error()),
      ),
    );
    return;
  }

  if (strategy === 'cache-first') {
    event.respondWith(
      caches.match(event.request).then(
        (cached) =>
          cached ||
          fetch(event.request).then((response) => {
            if (response.ok && response.type === 'basic') {
              const copy = response.clone();
              void caches.open(CACHE).then((cache) => cache.put(event.request, copy));
            }
            return response;
          }),
      ),
    );
  }
});
