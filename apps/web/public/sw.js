// BINDEX — service worker.
// Caches static, rarely changing files so the landing page works on unreliable
// fair Wi-Fi. It never touches the API, checkout, or order pages: prices,
// stock and orders must always come from the network.
const VERSION = 'bindex-v88';

const PRECACHE = [
  '/vendor/three.min.js',
  '/css/style.css',
  '/css/shop.css',
  '/css/home.css',
  '/css/pages.css',
  '/assets/fonts/inter-latin-300-normal.woff2',
  '/assets/fonts/inter-latin-400-normal.woff2',
  '/assets/fonts/inter-latin-500-normal.woff2',
  '/assets/fonts/inter-latin-600-normal.woff2',
  '/assets/fonts/inter-latin-700-normal.woff2',
  '/assets/fonts/inter-latin-ext-300-normal.woff2',
  '/assets/fonts/inter-latin-ext-400-normal.woff2',
  '/assets/fonts/inter-latin-ext-500-normal.woff2',
  '/assets/fonts/inter-latin-ext-600-normal.woff2',
  '/assets/fonts/inter-latin-ext-700-normal.woff2',
  '/assets/fonts/bodoni-moda-latin-600-normal.woff2',
  '/assets/fonts/bodoni-moda-latin-ext-600-normal.woff2',
  '/assets/img/leather-bar.webp',
  '/assets/img/leather-saffiano-fine.webp',
  '/assets/img/leather-in.webp',
  '/assets/icons/favicon.svg',
  '/assets/icons/apple-touch-icon.png',
];

// Paths the worker must never serve from cache.
const NEVER = /^\/(api|odeme|siparis-takip)(\/|$)/;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const put = (req, res) => {
  if (res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(VERSION).then((c) => c.put(req, copy));
  }
  return res;
};

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || NEVER.test(url.pathname)) return;

  // Fingerprinted build output and static assets: cache first.
  if (/^\/(assets|vendor|_astro)\//.test(url.pathname)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res))));
    return;
  }

  // The landing page and stylesheets: network first, cached copy when offline.
  if (url.pathname === '/' || url.pathname === '/en' || url.pathname.startsWith('/css/')) {
    e.respondWith(fetch(req).then((res) => put(req, res)).catch(() => caches.match(req)));
  }
});
