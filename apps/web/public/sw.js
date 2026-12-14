/* MUXARO Offline App-Shell Service Worker */
const SHELL_CACHE = 'muxaro-app-shell-v3';
const MAX_CACHE_ENTRIES = 160;
const PRIVATE_PATH_PREFIXES = ['/account', '/admin', '/dashboard', '/credits', '/jobs', '/download', '/login', '/register'];

const PRECACHE_URLS = [
  '/',
  '/tools',
  '/tools/pdf',
  '/tools/image',
  '/tools/utilities',
  '/ai',
  '/settings',
  '/privacy',
  '/manifest.webmanifest',
  '/brand/favicon.svg',
  '/visuals/hero-clouds-canvas.webp',
  '/visuals/hero-clouds-canvas.jpg',
  '/visuals/paper-grain.png',
  '/visuals/showcase-pdf-studio.webp',
  '/visuals/showcase-cutout-studio.webp',
  '/visuals/showcase-cutout-isolated.webp',
  '/visuals/showcase-video-frame.webp',
  '/visuals/showcase-hardware-privacy.webp',
];

async function boundedCachePut(cacheName, req, res) {
  const cc = (res.headers.get('cache-control') || '').toLowerCase();
  if (cc.includes('no-store') || cc.includes('private')) return;
  const cache = await caches.open(cacheName);
  await cache.put(req, res);
  const keys = await cache.keys();
  if (keys.length > MAX_CACHE_ENTRIES) {
    await Promise.all(keys.slice(0, keys.length - MAX_CACHE_ENTRIES).map((k) => cache.delete(k)));
  }
}

self.addEventListener('install', (event) => {
  if (self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1') {
    self.skipWaiting();
    return;
  }
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE_URLS)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        if (self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1') {
          return Promise.all(keys.filter((k) => k.startsWith('muxaro-app-shell-')).map((k) => caches.delete(k)));
        }
        return Promise.all(
          keys.filter((k) => k.startsWith('muxaro-app-shell-') && k !== SHELL_CACHE).map((k) => caches.delete(k))
        );
      })
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1') {
    return;
  }

  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/sw-stream-download/') ||
    url.pathname === '/sw-stream.js' ||
    url.pathname === '/sw.js'
  ) {
    return;
  }

  if (PRIVATE_PATH_PREFIXES.some((p) => url.pathname.startsWith(p))) {
    return;
  }

  // Immutable hashed Next assets, local workers, FFmpeg/WASM runtimes & visuals: cache-first
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/workers/') ||
    url.pathname.startsWith('/ffmpeg/') ||
    url.pathname.startsWith('/vendor/') ||
    url.pathname.startsWith('/brand/') ||
    url.pathname.startsWith('/visuals/')
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok) {
            boundedCachePut(SHELL_CACHE, req, res.clone()).catch(() => undefined);
          }
          return res;
        }).catch(() => cached || Response.error());
      })
    );
    return;
  }

  // HTML navigations & pages: network-first with COEP-preserving fallback for /tools
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            boundedCachePut(SHELL_CACHE, req, res.clone()).catch(() => undefined);
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => {
            if (cached) return cached;
            if (url.pathname.startsWith('/tools')) {
              return caches.match('/tools').then((t) => t || caches.match('/'));
            }
            return caches.match('/');
          })
        )
    );
  }
});
