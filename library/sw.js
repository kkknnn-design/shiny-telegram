// 由 tools/build-library.py 生成。书架与公共资源预缓存；阅读过的册在打开时缓存，便于离线阅读。
const CACHE = 'textbook-library-4d190268';
const CORE = ["./", "index.html", "manifest.webmanifest", "icon.svg", "library.css?v=4d190268", "reader.js?v=4d190268", "shelf.js?v=4d190268", "oral.html", "oral.css?v=4d190268", "oral.js?v=4d190268", "oral-data.js?v=4d190268", "oral-audio.js?v=4d190268", "wordcard.css?v=4d190268", "wordcard.js?v=4d190268", "quiz.css?v=4d190268", "quiz.js?v=4d190268", "quiz-mech-td.html", "quiz-mech-td.js?v=4d190268", "quiz-rki-info.html", "quiz-rki-info.js?v=4d190268", "fonts/KaTeX_AMS-400-normal.woff2", "fonts/KaTeX_Caligraphic-400-normal.woff2", "fonts/KaTeX_Caligraphic-700-normal.woff2", "fonts/KaTeX_Fraktur-400-normal.woff2", "fonts/KaTeX_Fraktur-700-normal.woff2", "fonts/KaTeX_Main-400-italic.woff2", "fonts/KaTeX_Main-400-normal.woff2", "fonts/KaTeX_Main-700-italic.woff2", "fonts/KaTeX_Main-700-normal.woff2", "fonts/KaTeX_Math-400-italic.woff2", "fonts/KaTeX_Math-700-italic.woff2", "fonts/KaTeX_SansSerif-400-italic.woff2", "fonts/KaTeX_SansSerif-400-normal.woff2", "fonts/KaTeX_SansSerif-700-normal.woff2", "fonts/KaTeX_Script-400-normal.woff2", "fonts/KaTeX_Size1-400-normal.woff2", "fonts/KaTeX_Size2-400-normal.woff2", "fonts/KaTeX_Size3-400-normal.woff2", "fonts/KaTeX_Size4-400-normal.woff2", "fonts/KaTeX_Typewriter-400-normal.woff2"];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('textbook-library-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function slice(res, range) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(range || '');
  if (!m) return res;
  const blob = await res.blob(), n = blob.size;
  const from = m[1] ? +m[1] : Math.max(0, n - +m[2]), to = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1;
  if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${n}` } });
  return new Response(blob.slice(from, to + 1), { status: 206, headers: { 'Content-Type': 'audio/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': to - from + 1, 'Content-Range': `bytes ${from}-${to}/${n}` } });
}
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const scope = new URL('./', self.registration.scope).pathname;
  if (!url.pathname.startsWith(scope)) return;
  if (url.pathname.endsWith('/version.json')) return;  // 版本自检每次都要问服务器，不进缓存
  if (url.pathname.startsWith(scope + 'audio/')) {  // 有声课：存到本机的从缓存按段取（播放器要的是 206），没存的直接走网络，不自动占空间
    e.respondWith(caches.open('library-audio').then(c => c.match(url.href)).then(r => r ? slice(r, req.headers.get('range')) : fetch(req)));
    return;
  }
  const put = res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; };
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname === scope) {
    // 页面一律向服务器确认是否有新版（no-cache：没变就回 304，很快），不用浏览器 HTTP 缓存里最多 10 分钟的旧页
    e.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(put).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
  } else {
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(put)));
  }
});
