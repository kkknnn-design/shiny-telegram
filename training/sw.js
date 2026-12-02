// 三练 PWA service worker — bump CACHE after changing any file below
const CACHE = 'sanlian-v7';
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
// rest-end reminder, web-pushed by ntfy.sh (see "rest-end notification" in index.html).
// Every push must show something: iOS withdraws the permission after a few silent ones.
self.addEventListener('push', ev => {
  let d = {}; try { d = ev.data.json(); } catch (_) {}
  const m = d.message || {};
  const body = d.event === 'subscription_expiring' ? '提醒快过期了，打开一次 App 并开始计时就会自动续上' : m.message || '休息结束，开始下一组';
  ev.waitUntil(self.registration.showNotification('三练', {body, tag: 'rest', renotify: true, icon: 'icon-192.png', badge: 'icon-192.png', vibrate: [300, 120, 300, 120, 300]}));
});
self.addEventListener('notificationclick', ev => {
  ev.notification.close();
  ev.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(cs => { const c = cs.find(x => x.url.startsWith(self.registration.scope)); return c ? c.focus() : self.clients.openWindow('./'); }));
});
