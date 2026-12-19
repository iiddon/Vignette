// Vignette service worker: network-first, cadangan dari cache saat offline.
const CACHE = 'vignette-v2';
const CORE = ['./', 'index.html', 'pwa.js', 'version.js', 'manifest.json', 'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon-32.png',
  'lib/flashraw/browser.js', 'lib/flashraw/core.js', 'lib/flashraw/errors.js', 'lib/flashraw/flashraw_bindgen.js', 'lib/flashraw/threads.js',
  'lib/flashraw/worker-entry.browser.js', 'lib/flashraw/worker-protocol.js', 'lib/flashraw/worker.browser.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === location.origin;
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!same && !font) return;
  const isPage = req.mode === 'navigate' || (same && /\/(index\.html)?$/.test(url.pathname));
  e.respondWith((async () => {
    try {
      const res = await fetch(isPage ? new Request(req, { cache: 'no-store' }) : req);
      if (res && (res.ok || res.type === 'opaque')) { const c = await caches.open(CACHE); c.put(isPage ? 'index.html' : req, res.clone()); }
      return res;
    } catch (err) {
      const c = await caches.open(CACHE);
      const hit = await c.match(isPage ? 'index.html' : req, { ignoreSearch: isPage });
      if (hit) return hit;
      throw err;
    }
  })());
});
