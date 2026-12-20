// Offline-Cache für Kniffelkampf.
// Strategie: online immer die neueste Version laden (und im Cache ablegen),
// offline aus dem Cache bedienen.
const VERSION = 'kniffelkampf-v7';
const ASSETS = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'logo.js',
  'dice3d.js',
  'icons/icon-petrol-180.png',
  'icons/icon-sonne-180.png',
  'icons/icon-himmel-180.png',
  'icons/icon-koralle-180.png',
  'icons/icon-petrol-192.png',
  'icons/icon-petrol-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then(c => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then(hit => hit || caches.match('index.html')))
  );
});
