// Cache-first service worker with relative paths
const CACHE = 'habit-cache-v1.0.1';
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
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k.startsWith('habit-cache-v') && k !== CACHE).map(k => caches.delete(k))
    ))
  );
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const path = url.pathname.endsWith('/') ? './' : '.' + url.pathname.split('/').slice(-1)[0];
  if (ASSETS.includes(path)) {
    e.respondWith(caches.match(e.request).then(res => res || fetch(e.request)));
  }
});
