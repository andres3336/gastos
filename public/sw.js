/**
 * Gastos service worker.
 *
 * Strategy:
 * - App shell: precached on install, then cache-first.
 * - /api/data:  stale-while-revalidate (the pinned app keeps working with the
 *               last cached data when the server or internet is unreachable).
 * - /api/refresh: network-first; on success the response is also stored under
 *               /api/data so the offline fallback stays fresh.
 *
 * Bump VERSION when the shell changes to force a cache refresh.
 */
const VERSION = 'gastos-v142';
const CACHE = `gastos-${VERSION}`;

const SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/css/app.css',
  '/css/mes2.css',
  '/js/app.js',
  '/js/api.js',
  '/js/format.js',
  '/js/charts.js',
  '/js/icons.js',
  '/js/settings-store.js',
  '/js/ui.js',
  '/js/fake-data.js',
  '/js/views/today2.js',
  '/js/views/calendar.js',
  '/js/views/superview.js',
  '/js/views/comida.js',
  '/js/views/viajes.js',
  '/js/views/extras.js',
  '/js/views/sobres.js',
  '/js/views/settings.js',
  '/js/vendor/chart.umd.js',
  '/lib/config.js',
  '/lib/calc.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;

  if (url.pathname === '/api/data') {
    event.respondWith(staleWhileRevalidate(event.request));
    return;
  }
  if (url.pathname === '/api/refresh') {
    event.respondWith(networkFirstStoringAsData(event.request));
    return;
  }
  event.respondWith(cacheFirst(event.request));
});

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then(async (response) => {
      if (response.ok) await cache.put(request, response.clone());
      return response.ok ? response : (cached || response);
    })
    .catch(() => cached);
  return cached || network;
}

async function networkFirstStoringAsData(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE);
      await cache.put('/api/data', response.clone());
    }
    return response;
  } catch {
    const cache = await caches.open(CACHE);
    return cache.match('/api/data');
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}
