const CACHE = 'clarklu-feed-v11';
const PRECACHE = ['/feed/', '/en/feed/', '/manifest.webmanifest', '/clark-wind.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('clarklu-feed-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  const feedPage =
    path === '/feed/' || path === '/feed' || path === '/en/feed/' || path === '/en/feed';
  const feedAsset =
    path === '/manifest.webmanifest' ||
    path === '/feed-sw.js' ||
    path === '/feed-icon-192.png' ||
    path === '/feed-icon-512.png' ||
    path === '/clark-wind.svg';
  if (!feedPage && !feedAsset) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        const copy = response.clone();
        caches
          .open(CACHE)
          .then((cache) => cache.put(request, copy))
          .catch(() => {});
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match(path.startsWith('/en/') ? '/en/feed/' : '/feed/'))),
  );
});
