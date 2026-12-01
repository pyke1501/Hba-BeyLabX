const scope = self.registration.scope;
const prefix = `beylabx-offline:${scope}:`;
const cacheName = prefix + VERSION;
const shell = new URL('index.html', scope).href;
const assets = new Set(FILES.map((file) => new URL(file, scope).href));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...assets].map((url) => new Request(url, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(prefix) && key !== cacheName)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  if (new URL(request.url).pathname.startsWith(new URL('api/', scope).pathname)) return;
  const cacheMatch = (url) => caches.open(cacheName).then((cache) => cache.match(url));
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await cacheMatch(shell)) ?? Response.error()));
  } else if (assets.has(request.url) && request.cache !== 'no-store') {
    event.respondWith(cacheMatch(request.url).then((cached) => cached ?? fetch(request)));
  }
});
