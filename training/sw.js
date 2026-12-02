// 三练 PWA service worker — bump CACHE after changing any file below
const CACHE = 'sanlian-v6';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
// GitHub Pages sends max-age=600, so every fetch here bypasses the HTTP cache —
// otherwise a fresh install could precache (or a navigation could return) a page up to 10 minutes old
self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('sanlian-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', ev => {
  const req = ev.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(new URL('./', location.href).pathname)) return;
  if (req.mode === 'navigate') {
    // network first (revalidated, never the HTTP cache) so updates arrive; fall back to the offline copy
    ev.respondWith(fetch(req.url, {cache: 'no-cache', credentials: 'same-origin'}).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; })
      .catch(() => caches.match(req).then(m => m || caches.match('index.html'))));
  } else {
    ev.respondWith(caches.match(req).then(m => m || fetch(req)));
  }
});
