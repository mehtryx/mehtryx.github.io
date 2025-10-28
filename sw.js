
// Cache-first service worker with relative paths
const CACHE = 'habit-cache-v2';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const path = url.pathname.endsWith('/') ? './' : '.' + url.pathname.split('/').slice(-1)[0];
  if (ASSETS.includes(path)) {
    e.respondWith(caches.match(e.request).then(res => res || fetch(e.request)));
  }
});
