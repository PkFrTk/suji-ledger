// Service Worker：离线可用的网络优先策略（避免开发时缓存陈旧）
const CACHE = 'suji-v1';
const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './styles/base.css',
  './styles/components.css',
  './styles/pages.css',
  './js/app.js',
  './js/store.js',
  './js/model.js',
  './js/selectors.js',
  './js/utils.js',
  './js/ui.js',
  './js/icons.js',
  './js/charts.js',
  './js/transfer.js',
  './js/pages/home.js',
  './js/pages/entry.js',
  './js/pages/stats.js',
  './js/pages/assets.js',
  './js/pages/budget.js',
  './js/pages/settings.js',
  './js/pages/manage.js',
  './js/pages/search.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.allSettled(PRECACHE.map((url) => cache.add(url))))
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
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(request);
        if (response && response.ok) cache.put(request, response.clone());
        return response;
      } catch (err) {
        const cached = await cache.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const fallback = await cache.match('./index.html');
          if (fallback) return fallback;
        }
        return new Response('离线状态，且没有缓存该资源', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
    })(),
  );
});
