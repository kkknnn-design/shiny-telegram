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
  if (typeof module !== 'undefined' && module.exports) { module.exports = Plan; return; }

  var D = root.ORAL, app = document.getElementById('app'), doc = document.documentElement;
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
    var b = document.getElementById('play'); if (b) b.textContent = '朗读全文';
  }
  function speak(els, whole) {
    if (!synth) { toast('这个浏览器不支持朗读'); return; }
    stop();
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
        if (x.f) h += '<div class="ln fx hide"' + sayAttr(x.r) + '>' + (x.n ? '<span class="tag">' + esc(x.n) + '</span>' : '') + '<div class="eq">' + x.f + '</div><div class="ru rd" lang="ru">' + ruw(x.r) + '</div>' + (x.z ? '<div class="zh rd">' + esc(x.z) + '</div>' : '') + '<div class="cov">写出并读出这个公式' + (x.n ? '（' + esc(x.n) + '）' : '') + '，再点这里看</div></div>';
        else h += '<div class="ln hide"' + sayAttr(x.r) + '><span class="no">' + (++n) + '</span>' + two([x.r, x.z]) + COV + '</div>';
      });
    });
    h += '<h2 lang="ru">Вопросы преподавателя<span lang="zh">老师可能追问</span></h2>';
    t.qa.forEach(function (x) { h += '<div class="qa"><div class="q"' + sayAttr(x.q[0]) + '>' + two(x.q) + '</div><div class="a hide"' + sayAttr(x.a[0]) + '>' + two(x.a) + COV + '</div></div>'; });
    h += '<h2 lang="ru">Термины<span lang="zh">术语（带重音）</span></h2><div class="terms">';
    t.terms.forEach(function (w) { h += '<div class="term"' + sayAttr(w[0]) + '><span class="ru" lang="ru">' + ruw(w[0]) + '</span><span class="zh">' + esc(w[1]) + '</span></div>'; });
    return h + '</div>';
  }
  /* ---------- 单词卡：原形、释义、构词 ---------- */
  var KIND = { p: '前缀', r: '词根', s: '后缀', e: '词尾' }, card = document.createElement('div'), picked, line;
  card.id = 'wd'; card.className = 'wd'; card.setAttribute('role', 'dialog'); document.body.appendChild(card);
  function nrm(w) { return w.normalize('NFD').replace(/\u0301/g, '').normalize('NFC').toLowerCase().replace(/ё/g, 'е'); }
  function closeCard() { card.classList.remove('on'); if (picked) picked.classList.remove('sel'); picked = line = null; }
  function openCard(span) {
    closeCard(); stop();
    var w = span.textContent, i = D.dict.w[nrm(w)], e = i == null ? null : D.dict.e[i];
    picked = span; line = span.closest('[data-say]'); span.classList.add('sel');
    var h = '<div class="wd-in"><div class="wd-top"><b lang="ru" data-say="' + esc(w.replace(/\u0301/g, '')) + '">' + esc(w) + '</b><button class="o-btn" data-a="w" aria-label="读这个词">读词</button><button class="wd-x" data-a="x" aria-label="关闭">×</button></div>';
    if (!e) h += '<div class="wd-zh">词典里还没有这个词</div>';
    else {
      if (nrm(e[0]) !== nrm(w)) h += '<div class="wd-lem">原形 <span lang="ru">' + esc(e[0]) + '</span></div>';
      h += '<div class="wd-zh">' + esc(e[1]) + '</div>';
      if (e[2].length) {
        h += '<div class="wd-seg" lang="ru">' + e[2].map(function (p) { return '<i class="k-' + p[0] + '">' + esc(p[1].replace(/^-|-$/g, '')) + '</i>'; }).join('') + '</div><ul class="wd-parts">';
        e[2].forEach(function (p) {
          if (p[0] === 'e') h += '<li><span class="k k-e">词尾</span><b lang="ru">-' + esc(p[1]) + '</b><span>随性、数、格或人称变化</span></li>';
          else h += '<li><span class="k k-' + p[0] + '">' + KIND[p[0]] + '</span><b lang="ru">' + esc(p[1]) + '</b><span>' + esc(p[2]) + '</span></li>';
        });
        h += '</ul>';
      }
    }
    if (line) h += '<button class="o-btn" data-a="s">朗读整句</button>';
    card.innerHTML = h + '</div>';
    card.classList.add('on');
    speak([card.querySelector('[data-say]')]);
  }
  card.addEventListener('click', function (e) {
    var a = e.target.closest('[data-a]'); if (!a) return;
    var k = a.getAttribute('data-a');
    if (k === 'x') { stop(); closeCard(); }
    else if (k === 'w') speak([card.querySelector('[data-say]')]);
    else if (k === 's' && line) speak([line]);
  });
  document.addEventListener('click', function (e) { if (picked && !e.target.closest('#wd,.w')) closeCard(); });

  function modeBar() {
    var m = S.mode || 'both';
    return '<div class="o-mode"><div class="seg" id="mode">' + [['both', '俄中'], ['ru', '只看俄语'], ['test', '自测']].map(function (x) { return '<button data-m="' + x[0] + '"' + (x[0] === m ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div><button class="o-btn" id="play">朗读全文</button></div>';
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
      return '<a href="#' + s.id + '"' + (s.id === cur ? ' class="on" aria-current="page"' : '') + '>' + s.name + '<small>' + (s.id === 'phys' ? '期末口试' : '巩固专业俄语') + ' · ' + s.order.length + ' 题</small></a>';
    }).join('') + '</nav>';
  }
  function examLine(s, x) {
    var left = s.order.filter(function (id) { return x.marks[id] !== 'ok'; }).length, h = '<div class="o-exam"><label>考试日期 <input type="date" id="exam" value="' + esc(S.exam || '') + '"></label>';
    if (S.exam) {
      var d = Math.round((new Date(S.exam + 'T00:00') - new Date(ymd(new Date()) + 'T00:00')) / 864e5);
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
    if (s.id === 'phys') h += examLine(s, x);
    if (late) h += '<p class="hint">上次的两题还没学完，先把它们学完。</p>';
    h += '<div class="o-two">' + x.pair.map(function (id, i) {
      var t = D.topics[id];
      return '<a class="o-pick" href="#' + id + '"><div class="n">' + (i + 1) + '</div><div class="t"><div class="ru" lang="ru">' + esc(t.ru) + '</div><div class="zh">' + esc(t.zh) + '</div></div><div class="go">' + (stateText(x.cur[id]) || '开始') + '</div></a>';
    }).join('') + '</div>';
    if (Plan.done(x)) h += '<p class="hint center">今天的两题学完了，明天会换新的两题。</p><p class="center"><button class="o-btn pri" id="more">再来两题</button></p>';
    h += '<div class="o-links"><a class="o-btn" href="#' + s.id + '/draw">模拟抽题</a><a class="o-btn" href="#' + s.id + '/list">全部 ' + s.order.length + ' 题</a></div>';
    h += phrases();
    app.className = 'oral'; app.innerHTML = h;
    var m = document.getElementById('more'); if (m) m.onclick = function () { Plan.advance(x, s.order, ymd(new Date())); save(); home(s); scrollTo(0, 0); };
    var e = document.getElementById('exam'); if (e) e.onchange = function () { S.exam = e.value; save(); home(s); };
  }
  function list(s) {
    var x = st(s); title(s.name, '全部课题'); back('#' + s.id, s.name);
    app.className = 'oral o-list';
    app.innerHTML = s.groups.map(function (g) {
      return '<h2>' + esc(g[0]) + '</h2>' + g[1].map(function (id, i) {
        var t = D.topics[id], m = x.marks[id];
        return '<a href="#' + id + '"><span class="c">' + (s.id === 'phys' ? esc(t.src) : i + 1) + '</span><span class="t"><span class="ru" lang="ru">' + esc(t.ru) + '</span><span class="zh">' + esc(t.zh) + '</span></span><span class="st ' + (m || '') + '">' + stateText(m) + '</span></a>';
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
    document.getElementById('mk').onclick = function (e) { var k = e.target.getAttribute('data-k'); if (k) { Plan.mark(x, id, k); save(); mk(); } };
  }
  function draw(s) {
    title(s.name, '模拟抽题'); back('#' + s.id, s.name);
    var t0 = 0, ids = drawn[s.id] || (drawn[s.id] = s.groups.map(function (g) { return g[1][Math.floor(Math.random() * g[1].length)]; }));
    app.className = 'oral';
    app.innerHTML = '<p class="hint">抽到两题，各讲一遍：先给定义，再讲规律和公式，然后说含义、适用条件和例子。讲完再打开要点核对。</p><div class="o-two">' + ids.map(function (id, i) {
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
    if (e.target.closest('#play')) { if (document.getElementById('play').textContent === '停止') stop(); else speak([].slice.call(document.querySelectorAll('.gist,.ln:not(.phrase)')), true); return; }
    if (e.target.closest('a,button,input,summary')) return;
    var el = e.target.closest('[data-say]'), w = e.target.closest('.w');
    if (el && app.classList.contains('m-test') && el.classList.contains('hide')) { el.classList.remove('hide'); return; }
    if (String(root.getSelection())) return;
    if (w) { openCard(w); return; }
    if (!el) return;
    if (el.classList.contains('fx') && el.classList.toggle('open') === false) { stop(); return; }
    if (el.classList.contains('say')) stop(); else speak([el]);
  });
  addEventListener('hashchange', route);
  addEventListener('pagehide', stop);
  // 隔夜还开着页面：回到前台时换成当天的两题
  document.addEventListener('visibilitychange', function () { if (!document.hidden && document.querySelector('.o-tabs')) route(); });
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(function () {});
  route();
})(typeof window !== 'undefined' ? window : this);
