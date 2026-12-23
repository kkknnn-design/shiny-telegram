// 三练 PWA service worker — bump CACHE after changing any file below
const CACHE = 'sanlian-v10';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
// GitHub Pages sends max-age=600, so every fetch here bypasses the HTTP cache —
// otherwise a fresh install could precache (or a navigation could return) a page up to 10 minutes old
// 1.4 MB that rarely changes: kept in its own cache, so an app update doesn't download it again. Rename the cache after rebuilding the fonts
const FONTS = 'slfont-v1', FONT_CORE = ['source-serif', 'noto-serif-sc-text-a', 'noto-serif-sc-bold-a'].map(f => `fonts/${f}.woff2`);
const font = async req => { const c = await caches.open(FONTS), m = await c.match(req); if (m) return m; const r = await fetch(req); if (r.ok) await c.put(req, r.clone()); return r; };
self.addEventListener('install', ev => {
  ev.waitUntil(Promise.all(FONT_CORE.map(u => font(new Request(u)).catch(() => {})))); // without them the system font shows; never blocks the app
  ev.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (k.startsWith('sanlian-') && k !== CACHE) || (k.startsWith('slfont-') && k !== FONTS)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', ev => {
  const req = ev.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(new URL('./', location.href).pathname)) return;
  if (req.mode === 'navigate') {
    // network first (revalidated, never the HTTP cache) so updates arrive; fall back to the offline copy
    // or when the network is too slow (gym basements) or answers with an error
    const saved = () => caches.match('./', {cacheName: CACHE}).then(m => m || caches.match('index.html'));
    const net = fetch(req.url, {cache: 'no-cache', credentials: 'same-origin'}).then(async r => { if (!r.ok) return await saved() || r; const c = await caches.open(CACHE); await c.put('./', r.clone()); return r; });
    const slow = new Promise(ok => setTimeout(ok, 3000)).then(saved).then(m => m || net);
    ev.respondWith(Promise.race([net, slow]).catch(() => saved()));
    ev.waitUntil(net.catch(() => {}));
  } else if (url.pathname.endsWith('.woff2')) ev.respondWith(font(req));
  else {
    ev.respondWith(caches.match(req).then(m => m || fetch(req)));
  }
});
// rest-end reminder, web-pushed by the user's own Worker (tools/rest-relay; see "notify:start" in index.html).
// Every push must show something: iOS withdraws the permission after a few silent ones.
self.addEventListener('push', ev => {
  let d = {}; try { d = ev.data.json() || {}; } catch (_) {}
  const body = typeof d.text === 'string' && d.text || '休息结束，开始下一组';
  const shown = self.registration.showNotification('三练', {body, tag: 'rest', renotify: true, icon: 'icon-192.png', badge: 'icon-192.png', vibrate: [300, 120, 300, 120, 300]});
  // receipt for ntVerify() in index.html; the cache name must not start with "sanlian-", activate deletes those
  const receipt = d.id ? caches.open('slnt').then(c => c.put('slnt-receipt', new Response(JSON.stringify({id: d.id, t: Date.now()})))).catch(() => {}) : null;
  ev.waitUntil(Promise.all([shown, receipt]));
});
self.addEventListener('notificationclick', ev => {
  ev.notification.close();
  ev.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(cs => { const c = cs.find(x => x.url.startsWith(self.registration.scope)); return c ? c.focus() : self.clients.openWindow('./'); }));
});
