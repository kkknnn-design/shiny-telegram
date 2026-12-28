// 每日两题 · 俄语口述。数据 window.ORAL 由 tools/build-oral.mjs 生成；进度存在本机 localStorage「oral-v1」。
(function (root) {
  'use strict';

  /* ---------- 排课：每天两题，没学完就不换；第一轮按顺序全过一遍，之后先复习标了“还不熟”的 ---------- */
  var Plan = {
    blank: function () { return { date: '', pair: [], cur: {}, seen: [], round: 1, pool: null, marks: {} }; },
    pool: function (st, order) { return st.pool || order; },
    take: function (st, order) {
      var rest = Plan.pool(st, order).filter(function (id) { return st.seen.indexOf(id) < 0; });
      if (!rest.length) {
        var hard = order.filter(function (id) { return st.marks[id] === 'hard'; });
        st.round++; st.seen = []; st.pool = hard.length ? hard : null;
        rest = Plan.pool(st, order);
      }
      st.pair = rest.slice(0, 2); st.cur = {};
    },
    done: function (st) { return st.pair.length > 0 && st.pair.every(function (id) { return st.cur[id]; }); },
    advance: function (st, order, date) { st.seen = st.seen.concat(st.pair); Plan.take(st, order); st.date = date; },
    today: function (st, order, date) {
      st.pair = st.pair.filter(function (id) { return order.indexOf(id) >= 0; });
      if (!st.pair.length) { Plan.take(st, order); st.date = date; }
      else if (st.date !== date && Plan.done(st)) Plan.advance(st, order, date);
      return st.pair;
    },
    mark: function (st, id, m) {
      var off = st.marks[id] === m && (st.pair.indexOf(id) < 0 || st.cur[id] === m);
      if (off) delete st.marks[id]; else st.marks[id] = m;
      if (st.pair.indexOf(id) >= 0) { if (off) delete st.cur[id]; else st.cur[id] = m; }
    },
    day: function (st, order) {
      return { n: Math.floor(st.seen.length / 2) + 1, of: Math.ceil(Plan.pool(st, order).length / 2) };
    }
  };
  /* ---------- 有声课：听完一题算一遍；从没听过的题开始接着放 ---------- */
  var Listen = {
    next: function (order, heard, from) {
      var i = order.indexOf(from), ring = order.slice(i + 1).concat(order.slice(0, i + 1)), least = Math.min.apply(null, order.map(function (id) { return heard[id] || 0; }));
      return ring.filter(function (id) { return (heard[id] || 0) === least; })[0];
    },
    at: function (marks, t) { var r = null; marks.forEach(function (m) { if (m[0] <= t + .05) r = m; }); return r && t <= r[1] + .6 ? r[2] : null; },
    perDay: function (left, days) { return days > 0 ? Math.ceil(left / days) : left; }
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Plan; module.exports.Listen = Listen; return; }

  var D = root.ORAL, A = root.ORAL_AUDIO || { t: {} }, app = document.getElementById('app'), doc = document.documentElement;
  var SEC = { 'о': ['Основные понятия', '概念'], 'з': ['Законы и формулы', '规律与公式'], 'т': ['Свойства и теоремы', '性质与定理'], 'в': ['Вывод', '推导'], 'п': ['Смысл и понимание', '理解'], 'г': ['Условия применимости', '适用条件'], 'э': ['Примеры', '例子'] };
  function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  var S = load('oral-v1', {});
  function save() { try { localStorage.setItem('oral-v1', JSON.stringify(S)); } catch (e) {} }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function subj(id) { return D.subjects.filter(function (s) { return s.id === id; })[0]; }
  function subjOf(tid) { return D.subjects.filter(function (s) { return s.order.indexOf(tid) >= 0; })[0]; }
  function st(s) { return S[s.id] || (S[s.id] = Plan.blank()); }
  var toastT;
  function toast(t) { var el = document.getElementById('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 3600); }

  /* ---------- 朗读 ---------- */
  var synth = root.speechSynthesis, run = 0, utter; // utter 留住引用，避免朗读中途被回收而收不到 onend
  function voice() { return (synth.getVoices() || []).filter(function (v) { return /^ru/i.test(v.lang); })[0]; }
  if (synth) synth.getVoices();
  function stop() {
    run++; if (synth && (synth.speaking || synth.pending)) synth.cancel();
    document.querySelectorAll('.say').forEach(function (e) { e.classList.remove('say'); });
    if (clip) clip.pause();
    playLabel();
  }
  function speak(els, whole) {
    if (!synth) { toast('这个浏览器不支持朗读'); return; }
    stop(); if (aud) aud.pause();
    var v = voice();
    if (!v && synth.getVoices().length) { toast('没有俄语语音，请在系统设置里添加'); return; }
    var my = run, i = 0, btn = document.getElementById('play');
    if (whole && btn) btn.textContent = '停止';
    (function next() {
      if (my !== run) return;
      document.querySelectorAll('.say').forEach(function (e) { e.classList.remove('say'); });
      if (i >= els.length) { stop(); return; }
      var el = els[i++], u = new SpeechSynthesisUtterance(el.getAttribute('data-say'));
      u.lang = 'ru-RU'; if (v) u.voice = v; u.rate = 0.85;
      el.classList.add('say');
      if (whole) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      u.onend = next;
      u.onerror = function (e) { if (my === run && e.error !== 'canceled' && e.error !== 'interrupted') { stop(); toast('朗读没有成功，请再点一次'); } };
      utter = u; synth.speak(u);
    })();
  }

  /* ---------- 有声课播放器：整个页面共用一个 audio，切换页面、锁屏都不断 ---------- */
  var aud, clip, clipEnd = 0, bar, nowId = '', nowLn = null, L = S.aud || (S.aud = { mode: 'full', rate: 1, heard: {} });
  var ICO = { play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z', next: 'M6 5l9 7-9 7zM16 5h2v14h-2z', close: 'M6 6l12 12M18 6L6 18' };
  function ico(k) { return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="' + ICO[k] + '"' + (k === 'close' ? ' stroke="currentColor" stroke-width="2" fill="none"' : ' fill="currentColor"') + '/></svg>'; }
  function file(id, mode) { return 'audio/' + id + (mode === 'short' ? 's' : '') + '.m4a?v=' + A.t[id].h; }
  function info(id) { return A.t[id][L.mode]; }
  function clock(t) { return Math.floor(t / 60) + ':' + ('0' + Math.floor(t % 60)).slice(-2); }
  function has(id) { return !!A.t[id]; }
  function playLabel() {
    var b = document.getElementById('play'), id = location.hash.slice(1);
    if (b) b.textContent = has(id) ? (aud && !aud.paused && nowId === id ? '暂停' : '听这一题') : '朗读全文';
  }
  function makeBar() {
    aud = new Audio(); aud.preload = 'metadata';
    bar = document.createElement('div'); bar.className = 'o-play'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', '有声课播放器');
    bar.innerHTML = '<a class="ti"><b></b><small></small></a><input type="range" min="0" step="0.1" value="0" aria-label="播放位置"><div class="ct"><button data-a="rate" aria-label="播放速度"></button><button data-a="back" aria-label="后退 10 秒">−10 秒</button><button data-a="toggle" class="big"></button><button data-a="next" aria-label="下一题">' + ico('next') + '</button><button data-a="close" aria-label="关闭播放器">' + ico('close') + '</button></div>';
    document.body.appendChild(bar);
    var range = bar.querySelector('input'), drag = false;
    range.oninput = function () { drag = true; };
    range.onchange = function () { drag = false; aud.currentTime = +range.value; };
    bar.onclick = function (e) {
      var b = e.target.closest('button'), a = b && b.getAttribute('data-a');
      if (a === 'toggle') { if (aud.paused) resume(); else aud.pause(); }
      else if (a === 'back') aud.currentTime = Math.max(0, aud.currentTime - 10);
      else if (a === 'next') skip(1);
      else if (a === 'rate') { var r = [1, 1.15, 1.3, .85]; L.rate = r[(r.indexOf(L.rate) + 1) % r.length]; aud.playbackRate = L.rate; save(); paint(); }
      else if (a === 'close') { aud.pause(); bar.classList.remove('on'); document.body.classList.remove('playing'); mark(null); }
    };
    var last = 0;
    aud.ontimeupdate = function () {
      if (!drag) range.value = aud.currentTime;
      bar.querySelector('small').textContent = sub();
      follow();
      if (Math.abs(aud.currentTime - last) > 4) { last = aud.currentTime; L.pos = last; save(); }
    };
    aud.onplay = aud.onpause = function () { paint(); playLabel(); };
    aud.onended = function () {
      L.heard[nowId] = (L.heard[nowId] || 0) + 1; L.pos = 0; save();
      var s = subjOf(nowId), n = Listen.next(s.order, L.heard, nowId);
      listen(n); if (document.querySelector('.o-aud')) home(s);
    };
    aud.onerror = function () { if (aud.getAttribute('src')) { toast(navigator.onLine === false ? '没有网络，这一题还没存到本机' : '音频没有加载出来，请再点一次'); paint(); } };
    if ('mediaSession' in navigator) [['play', resume], ['pause', function () { aud.pause(); }], ['nexttrack', function () { skip(1); }], ['previoustrack', function () { if (aud.currentTime > 5) aud.currentTime = 0; else skip(-1); }],
      ['seekbackward', function () { aud.currentTime = Math.max(0, aud.currentTime - 10); }], ['seekforward', function () { aud.currentTime = Math.min(aud.duration || 0, aud.currentTime + 10); }],
      ['seekto', function (d) { aud.currentTime = d.seekTime; }]].forEach(function (x) { try { navigator.mediaSession.setActionHandler(x[0], x[1]); } catch (e) {} });
  }
  function sub() { var s = subjOf(nowId); return '第 ' + (s.order.indexOf(nowId) + 1) + ' / ' + s.order.length + ' 题 · ' + (L.mode === 'short' ? '完整作答' : '精听') + ' · ' + clock(aud.currentTime) + ' / ' + clock(info(nowId).d); }
  function paint() {
    bar.classList.add('on'); document.body.classList.add('playing');
    var t = D.topics[nowId], a = bar.querySelector('.ti'); a.href = '#' + nowId;
    a.querySelector('b').textContent = t.zh; a.querySelector('small').textContent = sub();
    bar.querySelector('input').max = info(nowId).d;
    var b = bar.querySelector('.big'); b.innerHTML = ico(aud.paused ? 'play' : 'pause'); b.setAttribute('aria-label', aud.paused ? '播放' : '暂停');
    bar.querySelector('[data-a=rate]').textContent = L.rate + '×';
  }
  function resume() { stop(); aud.play().catch(function (e) { if (e.name !== 'AbortError') toast('没能开始播放，请再点一次'); }); }
  function skip(k) { var o = subjOf(nowId).order; listen(o[(o.indexOf(nowId) + k + o.length) % o.length]); }
  function listen(id, pos) {
    if (!aud) makeBar();
    mark(null); nowId = id; L.id = id; L.pos = pos || 0; save();
    aud.src = file(id, L.mode); aud.defaultPlaybackRate = aud.playbackRate = L.rate;
    if (pos) aud.addEventListener('loadedmetadata', function () { aud.currentTime = pos; }, { once: true });
    if ('mediaSession' in navigator && root.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: D.topics[id].zh, artist: D.topics[id].ru, album: '物理口试有声课', artwork: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] });
    resume(); paint();
  }
  // 正在看的就是在放的这一题：把说到的那一行标出来，换行时滚到屏幕中间
  function lineEl(k) { return typeof k === 'string' ? document.querySelectorAll('.topic .qa')[+k.slice(1)] : document.querySelectorAll('.topic .gist,.topic .ln')[k]; }
  function mark(k) {
    if (k === nowLn) return;
    document.querySelectorAll('.now').forEach(function (e) { e.classList.remove('now'); });
    nowLn = k;
    var el = k === null ? null : lineEl(k);
    if (!el) return;
    el.classList.add('now'); if (el.classList.contains('fx')) el.classList.add('open');
    if (!document.hidden) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function follow() { mark(location.hash.slice(1) === nowId && !aud.paused ? Listen.at(info(nowId).m, aud.currentTime) : null); }
  // 点一行：只放这一句（完整作答里的那一段）
  function playLine(id, k, el) {
    var m = A.t[id].full.m.filter(function (x) { return x[2] === k; }).pop();
    if (!m) return false;
    if (aud) aud.pause();
    stop();
    if (!clip) { clip = new Audio(); clip.ontimeupdate = function () { if (clip.currentTime >= clipEnd) stop(); }; clip.onended = stop; }
    clip.onerror = function () { speak([el]); };
    clipEnd = m[1] + .15; clip.src = file(id, 'full') + '#t=' + m[0] + ',' + clipEnd;
    el.classList.add('say'); clip.play().catch(function () {});
    return true;
  }
  /* 存到本机：放进单独的缓存，service worker 断网时从这里取 */
  function files(s) { return s.order.filter(has).map(function (id) { return file(id, L.mode); }); }
  function mb(s) { return Math.round(s.order.filter(has).reduce(function (n, id) { return n + info(id).b; }, 0) / 1e6); }
  function saved(s, cb) {
    if (!root.caches || !navigator.serviceWorker) return cb(-1);
    caches.open('library-audio').then(function (c) { return c.keys(); }).then(function (ks) {
      var have = ks.map(function (r) { return r.url; }); cb(files(s).filter(function (f) { return have.indexOf(new URL(f, location.href).href) >= 0; }).length);
    }).catch(function () { cb(-1); });
  }
  var saving = false;
  function keep(s) {
    if (saving) return;
    saving = true; var list = files(s), n = 0;
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    function show(t) { var b = document.getElementById('keep'); if (b) b.textContent = t; }
    caches.open('library-audio').then(function (c) {
      return c.keys().then(function (ks) { // 换过版本的旧音频先清掉
        var all = {}; Object.keys(A.t).forEach(function (id) { ['full', 'short'].forEach(function (m) { all[new URL(file(id, m), location.href).href] = 1; }); });
        return Promise.all(ks.filter(function (r) { return !all[r.url]; }).map(function (r) { return c.delete(r); }));
      }).then(function next() {
        show('正在存 ' + n + ' / ' + list.length);
        if (n >= list.length) return;
        return c.match(list[n]).then(function (hit) { return hit || c.add(list[n]); }).then(function () { n++; return next(); });
      });
    }).then(function () { saving = false; show('已存到本机，没网也能听'); }, function () { saving = false; show('存到第 ' + n + ' 题断了，点这里接着存'); });
  }
  function audCard(s) {
    var ids = s.order.filter(has); if (!ids.length) return '';
    var left = ids.filter(function (id) { return !L.heard[id]; }), day = S[examKey(s)], d = day ? Math.round((new Date(day + 'T00:00') - new Date(ymd(new Date()) + 'T00:00')) / 864e5) : 0;
    var id = has(L.id) && (L.pos || !L.heard[L.id]) ? L.id : Listen.next(ids, L.heard, L.id || ids[ids.length - 1]), avg = ids.reduce(function (n, x) { return n + info(x).d; }, 0) / ids.length / 60, k = Listen.perDay(left.length, d);
    var line = !left.length ? '全部听过一遍了，现在从听得最少的题接着放。' : d > 0 ? '每天听 <strong>' + k + ' 题</strong>（约 ' + Math.round(k * avg) + ' 分钟），考前正好全部听完一遍。' : '戴上耳机就行，放完一题自动接下一题。';
    return '<section class="o-aud"><div class="hd"><b>有声课</b><span>听过 ' + (ids.length - left.length) + ' / ' + ids.length + ' 题</span></div><p>' + line + '</p>' +
      '<button class="go" data-listen="' + id + '"><span class="pl">' + ico('play') + '</span><span class="t"><small>' + (L.pos && id === L.id ? '接着听 · ' + clock(L.pos) : '第 ' + (s.order.indexOf(id) + 1) + ' 题 · ' + clock(info(id).d)) + '</small>' + esc(D.topics[id].zh) + '</span></button>' +
      '<div class="ft"><div class="seg" id="amode"><button data-am="full"' + (L.mode === 'full' ? ' class="on"' : '') + '>精听</button><button data-am="short"' + (L.mode === 'short' ? ' class="on"' : '') + '>只听作答</button></div><button class="o-btn" id="keep" hidden></button></div>' +
      '<p class="sm">' + (L.mode === 'full' ? '正文每句先慢后快，中间有中文，留了跟读空档；推导、例题和图各讲一遍；最后是完整作答和老师追问。' : '只有俄语正文：老师念题，然后一口气答完。适合考前连着过。') + '</p></section>';
  }

  /* ---------- 课题 ---------- */
  function sayAttr(r) { return ' data-say="' + esc(r.replace(/́/g, '')) + '"'; }
  // 俄语里的每个词包成 <span class="w">，点了弹出释义和构词
  var WRE = /[А-Яа-яЁё\u0301]+(?:-[А-Яа-яЁё\u0301]+)*/g;
  function ruw(s) { return esc(s).replace(WRE, '<span class="w">$&</span>'); }
  function two(p) { return '<div class="ru" lang="ru">' + ruw(p[0]) + '</div><div class="zh">' + esc(p[1]) + '</div>'; }
  var COV = '<div class="cov">先自己用俄语说，再点这里看答案</div>';
  function topicHTML(t) {
    var n = 0, h = '', link = /^\d+$/.test(t.ref)
      ? '<a href="' + esc(root.ORAL_PDF) + '#page=' + t.ref + '">' + esc(t.src) + ' · 中文译本第 ' + t.ref + ' 页</a>'
      : '<a href="' + esc(t.ref) + '">' + esc(t.src) + '</a>';
    h += '<p class="src">' + link + '</p><h1 lang="ru">' + ruw(t.ru) + '</h1><div class="zh">' + esc(t.zh) + '</div><p class="hint">点单词看释义和构词，点一行的空白处或中文听整句朗读，点公式显示俄语读法和中文。' + (subjOf(t.id).id === 'phys' ? '标 Шп 的是老师讲义里指定要背的公式。' : '') + '</p>';
    h += '<div class="gist hide"' + sayAttr(t.gist[0]) + '><div class="k">一句话答案</div>' + two(t.gist) + COV + '</div>';
    t.secs.forEach(function (s) {
      h += '<h2 lang="ru">' + SEC[s.k][0] + '<span lang="zh">' + SEC[s.k][1] + '</span></h2>';
      s.items.forEach(function (x) {
        if (x.f) h += '<div class="ln fx hide' + (s.k === 'э' || s.k === 'в' ? ' ex' : '') + '"' + sayAttr(x.r) + '>' + (x.n ? '<span class="tag">' + esc(x.n) + '</span>' : '') + '<div class="eq">' + x.f + '</div><div class="ru rd" lang="ru">' + ruw(x.r) + '</div>' + (x.z ? '<div class="zh rd">' + esc(x.z) + '</div>' : '') + '<div class="cov">写出并读出这个公式' + (x.n ? '（' + esc(x.n) + '）' : '') + '，再点这里看</div></div>';
        else h += '<div class="ln hide"' + sayAttr(x.r) + '><span class="no">' + (++n) + '</span>' + two([x.r, x.z]) + COV + '</div>';
      });
    });
    if ((t.figs || []).length) {
      h += '<h2 lang="ru">Рисунки<span lang="zh">图（边画边讲）</span></h2>';
      t.figs.forEach(function (g) { h += '<div class="ln fg hide"' + sayAttr(g.r) + '><div class="fig">' + g.s + '</div>' + two([g.r, g.z]) + '<div class="cov">先自己把图画出来，边画边用俄语讲，再点这里看</div></div>'; });
    }
    h += '<h2 lang="ru">Вопросы преподавателя<span lang="zh">老师可能追问</span></h2>';
    t.qa.forEach(function (x) { h += '<div class="qa"><div class="q"' + sayAttr(x.q[0]) + '>' + two(x.q) + '</div><div class="a hide"' + sayAttr(x.a[0]) + '>' + two(x.a) + COV + '</div></div>'; });
    h += '<h2 lang="ru">Термины<span lang="zh">术语（带重音）</span></h2><div class="terms">';
    t.terms.forEach(function (w) { h += '<div class="term"' + sayAttr(w[0]) + '><span class="ru" lang="ru">' + ruw(w[0]) + '</span><span class="zh">' + esc(w[1]) + '</span></div>'; });
    return h + '</div>';
  }
  // 单词卡（原形、释义、构词）在 wordcard.js，和选择题页共用
  var words = root.WordCard(D.dict, function (el) { speak([el]); }, stop), openCard = words.open, closeCard = words.close;

  function modeBar() {
    var m = S.mode || 'both';
    return '<div class="o-mode"><div class="seg" id="mode">' + [['both', '俄中'], ['ru', '只看俄语'], ['test', '自测']].map(function (x) { return '<button data-m="' + x[0] + '"' + (x[0] === m ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div><button class="o-btn" id="play"></button></div>';
  }
  function setMode(m) {
    S.mode = m; save(); stop(); closeCard();
    app.classList.remove('m-both', 'm-ru', 'm-test'); app.classList.add('m-' + m);
    document.querySelectorAll('#mode button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-m') === m); });
    document.querySelectorAll('.gist,.ln:not(.phrase),.qa .a').forEach(function (e) { e.classList.add('hide'); });
  }

  /* ---------- 各页面 ---------- */
  function title(a, b) { document.getElementById('bk').textContent = a; document.getElementById('ch').textContent = b; }
  function back(href, label) { var b = document.getElementById('back'); b.href = href; b.querySelector('span').textContent = label; b.setAttribute('aria-label', '返回' + label); }
  function tabs(cur) {
    return '<nav class="o-tabs">' + D.subjects.map(function (s) {
      return '<a href="#' + s.id + '"' + (s.id === cur ? ' class="on" aria-current="page"' : '') + '>' + s.name + '<small>' + (s.id === 'math' ? '按教材' : '期末口试') + ' · ' + s.order.length + ' 题</small></a>';
    }).join('') + '</nav>';
  }
  function examKey(s) { return s.id === 'phys' ? 'exam' : 'examMath'; }
  function examLine(s, x) {
    var day = S[examKey(s)], left = s.order.filter(function (id) { return x.marks[id] !== 'ok'; }).length, h = '<div class="o-exam"><label>考试日期 <input type="date" id="exam" value="' + esc(day || '') + '"></label>';
    if (day) {
      var d = Math.round((new Date(day + 'T00:00') - new Date(ymd(new Date()) + 'T00:00')) / 864e5);
      if (d < 0) h += ' 已经过了';
      else if (d === 0) h += ' <strong>就是今天</strong>';
      else { h += ' 还有 <strong>' + d + ' 天</strong>，还没会的 ' + left + ' 题。'; if (left > d * 2) h += '每天两题来不及，<strong>每天要学 ' + Math.ceil(left / d) + ' 题</strong>：学完当天两题后点“再来两题”。'; }
    }
    return h + '</div>';
  }
  function phrases() {
    return '<details class="phr"><summary>口试常用句</summary>' + D.phrases.map(function (g) {
      return '<h3>' + esc(g.t) + '</h3>' + g.items.map(function (p) { return '<div class="ln phrase"' + sayAttr(p[0].replace(/…/g, ' ')) + '>' + two(p) + '</div>'; }).join('');
    }).join('') + '</details>';
  }
  function stateText(m) { return m === 'ok' ? '会讲了' : m === 'hard' ? '还不熟' : ''; }
  function home(s) {
    S.last = s.id;
    var x = st(s), late = x.pair.length && x.date !== ymd(new Date()) && !Plan.done(x);
    Plan.today(x, s.order, ymd(new Date())); save();
    var d = Plan.day(x, s.order), ok = s.order.filter(function (id) { return x.marks[id] === 'ok'; }).length;
    title('俄语口述', '每日两题'); back('./', '书架');
    var h = tabs(s.id) + '<div class="o-day"><b>' + (x.round > 1 ? '第 ' + x.round + ' 轮 · ' : '') + '第 ' + d.n + ' 组</b><span>共 ' + d.of + ' 组，每天一组 · 会讲 ' + ok + ' / ' + s.order.length + ' 题</span></div><div class="o-bar"><i style="width:' + (ok / s.order.length * 100).toFixed(1) + '%"></i></div>';
    if (s.id !== 'math') h += examLine(s, x);
    if (late) h += '<p class="hint">上次的两题还没学完，先把它们学完。</p>';
    h += audCard(s);
    h += '<div class="o-two">' + x.pair.map(function (id, i) {
      var t = D.topics[id];
      return '<a class="o-pick" href="#' + id + '"><div class="n">' + (i + 1) + '</div><div class="t"><div class="ru" lang="ru">' + esc(t.ru) + '</div><div class="zh">' + esc(t.zh) + '</div></div><div class="go">' + (stateText(x.cur[id]) || '开始') + '</div></a>';
    }).join('') + '</div>';
    if (Plan.done(x)) h += '<p class="hint center">今天的两题学完了，明天会换新的两题。</p><p class="center"><button class="o-btn pri" id="more">再来两题</button></p>';
    h += '<div class="o-links"><a class="o-btn" href="#' + s.id + '/draw">模拟抽题</a><a class="o-btn" href="#' + s.id + '/list">全部 ' + s.order.length + ' 题</a></div>';
    h += phrases();
    app.className = 'oral'; app.innerHTML = h;
    var m = document.getElementById('more'); if (m) m.onclick = function () { Plan.advance(x, s.order, ymd(new Date())); save(); home(s); scrollTo(0, 0); };
    var e = document.getElementById('exam'); if (e) e.onchange = function () { S[examKey(s)] = e.value; save(); home(s); };
    var kb = document.getElementById('keep');
    if (kb) { if (saving) { kb.hidden = false; kb.textContent = '正在存…'; } else saved(s, function (n) { if (n < 0) return; kb.hidden = false; kb.textContent = n >= files(s).length ? '已存到本机，没网也能听' : '存到本机（' + mb(s) + ' MB）'; }); kb.onclick = function () { keep(s); }; }
  }
  function list(s) {
    var x = st(s); title(s.name, '全部课题'); back('#' + s.id, s.name);
    app.className = 'oral o-list';
    app.innerHTML = s.groups.map(function (g) {
      return '<h2>' + esc(g[0]) + '</h2>' + g[1].map(function (id, i) {
        var t = D.topics[id], m = x.marks[id];
        return '<a href="#' + id + '"><span class="c">' + (s.id === 'phys' ? esc(t.src) : s.id === 'mathex' ? id.slice(1) : i + 1) + '</span><span class="t"><span class="ru" lang="ru">' + esc(t.ru) + '</span><span class="zh">' + esc(t.zh) + '</span></span><span class="st ' + (m || '') + '">' + stateText(m) + '</span></a>';
      }).join('');
    }).join('');
  }
  var timer, from = '', drawn = {};
  function topic(id) {
    var t = D.topics[id], s = subjOf(id), x = st(s);
    title(s.name, t.zh); back('#' + (from.split('/')[0] === s.id ? from : s.id), /list/.test(from) ? '目录' : /draw/.test(from) ? '抽题' : '两题');
    app.innerHTML = modeBar() + '<article class="topic">' + topicHTML(t) + '</article><div class="o-mark" id="mk"></div>';
    app.className = 'oral'; setMode(S.mode || 'both');
    function mk() {
      var other = x.pair.filter(function (p) { return p !== id && !x.cur[p]; })[0], inPair = x.pair.indexOf(id) >= 0, cur = inPair ? x.cur[id] : x.marks[id];
      var h = '<p>合上答案，能用俄语把要点讲全吗？</p><button class="o-btn' + (cur === 'ok' ? ' on' : '') + '" data-k="ok">会讲了</button><button class="o-btn' + (cur === 'hard' ? ' on' : '') + '" data-k="hard">还不熟</button>';
      if (inPair && cur) h += '<p style="margin:14px 0 0">' + (other ? '<a class="o-btn pri" href="#' + other + '">去第 ' + (x.pair.indexOf(other) + 1) + ' 题</a>' : '<a class="o-btn pri" href="#' + s.id + '">今天两题完成</a>') + '</p>';
      document.getElementById('mk').innerHTML = h;
    }
    mk();
    playLabel(); nowLn = null;
    document.getElementById('mk').onclick = function (e) { var k = e.target.getAttribute('data-k'); if (k) { Plan.mark(x, id, k); save(); mk(); } };
  }
  function draw(s) {
    title(s.name, '模拟抽题'); back('#' + s.id, s.name);
    var t0 = 0, ids = drawn[s.id] || (drawn[s.id] = s.groups.map(function (g) { return g[1][Math.floor(Math.random() * g[1].length)]; }));
    app.className = 'oral';
    app.innerHTML = '<p class="hint">抽到' + ['', '一', '两', '三'][ids.length] + '题，各讲一遍：先给定义，再讲规律和公式，然后说含义、适用条件和例子。讲完再打开要点核对。</p><div class="o-two">' + ids.map(function (id, i) {
      var t = D.topics[id];
      return '<div class="o-pick"><div class="n">' + (i + 1) + '</div><div class="t"><div class="ru" lang="ru">' + esc(t.ru) + '</div><div class="zh">' + esc(t.zh) + '</div></div><a class="go" href="#' + id + '">看要点</a></div>';
    }).join('') + '</div><div class="clock" id="clock">0:00</div><p class="center"><button class="o-btn pri" id="go">开始计时</button> <button class="o-btn" id="re">重新抽</button></p>';
    document.getElementById('re').onclick = function () { drawn[s.id] = null; draw(s); };
    clearInterval(timer);
    document.getElementById('go').onclick = function () {
      if (t0) { clearInterval(timer); t0 = 0; this.textContent = '重新计时'; return; }
      t0 = Date.now(); this.textContent = '停止';
      timer = setInterval(function () { var c = document.getElementById('clock'); if (!c) { clearInterval(timer); return; } var q = Math.floor((Date.now() - t0) / 1000); c.textContent = Math.floor(q / 60) + ':' + ('0' + q % 60).slice(-2); }, 250);
    };
  }

  function route() {
    stop(); closeCard(); clearInterval(timer);
    var h = decodeURIComponent(location.hash.slice(1)), p = h.split('/'), s = subj(p[0]);
    if (!D.topics[h]) from = h;
    if (D.topics[h]) topic(h);
    else if (s && p[1] === 'list') list(s);
    else if (s && p[1] === 'draw') draw(s);
    else home(s || subj(S.last) || D.subjects[0]);
    scrollTo(0, 0);
  }

  app.addEventListener('click', function (e) {
    var b = e.target.closest('#mode button'); if (b) { setMode(b.getAttribute('data-m')); return; }
    var go = e.target.closest('[data-listen]'); if (go) { var g = go.getAttribute('data-listen'); listen(g, g === L.id ? L.pos : 0); return; }
    var am = e.target.closest('[data-am]'); if (am) { if (aud) aud.pause(); L.mode = am.getAttribute('data-am'); L.pos = 0; save(); home(subj('phys')); return; }
    var here = location.hash.slice(1);
    if (e.target.closest('#play') && has(here)) { if (aud && nowId === here && !aud.paused) aud.pause(); else if (aud && nowId === here) resume(); else listen(here, here === L.id ? L.pos : 0); return; }
    if (e.target.closest('#play')) { if (document.getElementById('play').textContent === '停止') stop(); else speak([].slice.call(document.querySelectorAll('.gist,.ln:not(.phrase)')), true); return; }
    if (e.target.closest('a,button,input,summary')) return;
    var el = e.target.closest('[data-say]'), w = e.target.closest('.w');
    if (el && app.classList.contains('m-test') && el.classList.contains('hide')) { el.classList.remove('hide'); return; }
    if (String(root.getSelection())) return;
    if (w) { openCard(w); return; }
    if (!el) return;
    if (el.classList.contains('fx') && el.classList.toggle('open') === false) { stop(); return; }
    if (el.classList.contains('say')) { stop(); return; }
    // 有录音的课题：正文行放录音，词语和追问仍用系统朗读
    var k = has(here) ? [].indexOf.call(document.querySelectorAll('.topic .gist,.topic .ln'), el) : -1;
    if (k < 0 || !playLine(here, k, el)) speak([el]);
  });
  addEventListener('hashchange', route);
  addEventListener('pagehide', stop);
  // 隔夜还开着页面：回到前台时换成当天的两题
  document.addEventListener('visibilitychange', function () { if (!document.hidden && document.querySelector('.o-tabs')) route(); });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});
  if (S.exam === undefined) { S.exam = root.ORAL_EXAM || ''; save(); }
  route();
})(typeof window !== 'undefined' ? window : this);
