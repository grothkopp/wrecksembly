// Seite: erst Netz, sonst letzter Stand. Dateien mit Hash im Namen: erst Zwischenspeicher.
const C = 'wrecksembly-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const store = (r) => { if (r.ok) { const k = r.clone(); caches.open(C).then((c) => c.put(e.request, k)); } return r; };
  if (u.pathname.includes('/assets/')) e.respondWith(caches.match(e.request).then((h) => h || fetch(e.request).then(store)));
  else e.respondWith(fetch(e.request).then(store).catch(() => caches.match(e.request, { ignoreSearch: true }).then((h) => h || caches.match('./'))));
});
