// Offline-Speicher für Kniffelkampf.
// Strategie: Seite, App-Code und Design online immer frisch (nach 3 s oder offline aus dem Speicher),
// Bilder sofort aus dem Speicher und im Hintergrund aktualisiert.
// Hat sich der App-Code geändert, bekommt die App Bescheid und aktualisiert sich
// unsichtbar, sobald sie in den Hintergrund geht.
const VERSION = 'kniffelkampf-v23';
const ICON_V = 2; // muss zu ICON_V in app.js passen

const CORE = ['./', 'index.html', 'style.css', 'app.js', 'logo.js', 'dice3d.js', 'manifest.webmanifest'];
const ASSETS = [
  ...CORE,
  'icons/icon.svg',
  ...['petrol', 'himmel', 'sonne', 'koralle'].map(p => `icons/icon-${p}-180.png?v=${ICON_V}`),
  `icons/icon-petrol-192.png?v=${ICON_V}`,
  `icons/icon-petrol-512.png?v=${ICON_V}`,
];

const scopePath = new URL(self.registration.scope).pathname;
const isCore = url => {
  const p = new URL(url).pathname;
  return p === scopePath || CORE.some(f => f !== './' && p === scopePath + f);
};

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(VERSION)
      .then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function notifyUpdate() {
  const clients = await self.clients.matchAll();
  clients.forEach(c => c.postMessage({ type: 'kb-updated' }));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;

  // Die Seite selbst (index.html) immer zuerst frisch aus dem Netz holen: sonst liest das iPhone beim
  // "Zum Home-Bildschirm" eine alte gespeicherte Version. Ohne Netz oder nach 3 s aus dem Speicher.
  // App-Code und Design (CORE) genauso: online immer die neueste Version, sonst aus dem Speicher
  if (req.mode !== 'navigate' && isCore(req.url)) {
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const net = fetch(req, { cache: 'no-cache' }).then(res => {
        if (res.ok) cache.put(req, res.clone());
        return res;
      });
      e.waitUntil(net.catch(() => {}));
      const slow = new Promise(r => setTimeout(r, 3000)).then(() => cache.match(req));
      try {
        return (await Promise.race([net, slow.then(r => r || net)])) || await net;
      } catch (err) {
        return (await cache.match(req, { ignoreSearch: true })) || Response.error();
      }
    })());
    return;
  }

  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const net = fetch(req, { cache: 'no-cache' }).then(res => {
        if (res.ok) cache.put('index.html', res.clone());
        return res;
      });
      e.waitUntil(net.catch(() => {}));
      const slow = new Promise(r => setTimeout(r, 3000)).then(() => cache.match('index.html'));
      try {
        return (await Promise.race([net, slow.then(r => r || net)])) || await net;
      } catch (err) {
        return (await cache.match('index.html')) || Response.error();
      }
    })());
    return;
  }

  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req);
    const hitCopy = hit && hit.clone();

    // im Hintergrund frische Version holen und speichern
    const fresh = fetch(req, { cache: 'no-cache' }).then(async res => {
      if (!res.ok) return res;
      let changed = false;
      if (hitCopy && isCore(req.url)) {
        const [oldText, newText] = await Promise.all([hitCopy.text(), res.clone().text()]);
        changed = oldText !== newText;
      }
      await cache.put(req, res.clone());
      if (changed) notifyUpdate();
      return res;
    });

    if (hit) {
      e.waitUntil(fresh.catch(() => {}));
      return hit;
    }
    try {
      return await fresh;
    } catch (err) {
      return (await cache.match(req, { ignoreSearch: true })) || (await cache.match('index.html'));
    }
  })());
});
