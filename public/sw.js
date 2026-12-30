// Keeps the app itself available without a connection. Songs are stored separately (IndexedDB) by "Save for offline".
const FILES = ['/']; // the build adds every app file here
const CACHE = 'sv-app-v1';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('sv-app-') && key !== CACHE) await caches.delete(key);
    // drop files left over from earlier builds
    const c = await caches.open(CACHE);
    for (const req of await c.keys()) if (!FILES.includes(new URL(req.url).pathname)) await c.delete(req);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (request.mode === 'navigate') {
    // newest page when online; every address is the same app when offline
    e.respondWith(fetch(request).catch(() => caches.match('/')));
  } else if (FILES.includes(url.pathname)) {
    e.respondWith(url.pathname.startsWith('/assets/')
      ? caches.match(url.pathname).then((hit) => hit ?? fetch(request))
      : fetch(request).catch(() => caches.match(url.pathname)));
  }
});
