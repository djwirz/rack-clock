// The rack-clock service worker (ADR 0009). The build fills in the two names below: a cache
// named after the content of the build, and the list of files to keep for offline use.
const CACHE = '__CACHE__';
const FILES = __FILES__;

const scope = self.registration.scope;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((f) => new URL(f, scope).href)))
      // One bundle and no lazy chunks, so taking over at once cannot break a page that is open.
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('rack-clock-') && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Only our own files; anything else goes straight to the network.
  if (url.origin !== self.location.origin || !url.href.startsWith(scope)) return;
  // The guide is plain pages that are never kept (ADR 0012); the clock's page must not stand in for them.
  if (url.href.startsWith(scope + 'guide/')) return;
  const isPage =
    request.mode === 'navigate' || url.href === scope || url.pathname.endsWith('/index.html');
  event.respondWith(isPage ? page(event) : asset(request));
});

/** Built files have names that change with their content, so a kept copy is always right. */
async function asset(request) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

/** The page opens from the kept copy, and fetches a fresh one for the next time. */
async function page(event) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(scope);
  const fresh = fetch(event.request)
    .then(async (response) => {
      if (response.ok) await cache.put(scope, response.clone());
      return response;
    })
    .catch(() => null);
  event.waitUntil(fresh);
  return kept ?? (await fresh) ?? Response.error();
}
