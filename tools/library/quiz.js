// 选择题页（library/quiz-<id>.html）：题库 window.QUIZ 由 tools/build-quiz.mjs 排好公式、标好单词，tools/build-library.py 嵌入。
// 点选项后立刻判对错，显示题目与各选项的中文翻译、考点和逐步解析；答完的题里每个俄语单词都能点开看释义和构词（wordcard.js）。
// 题目可带插图 fig（题库里自带的内联 SVG，原样插入）；选项的中文与俄语相同时（公式、数字）只有一段。
// 错题本：错过的题一直留着，后来做对、重做、清空作答都不去掉，并标出错过几次。每次答错记下时间（quiz-v1-miss：{题库: {题干: [时间, …]}}），
// 次数 = 时间的个数；各设备的记录取并集，所以不会漏记也不会重复计。
// 错题重做：把错题收起答案重做一轮（选项重新排序，带图的不动，错得多的在前），也可以只做还没做对的或错过两次以上的；一轮做完可以接着做剩下的。
// 跨设备同步：作答记录推到用户自己的私有 GitHub 仓库（默认 <用户名>/sanlian-data）的 quiz.json。
// 令牌优先用本页连接时存的 lib-sync，没有就沿用三练（同一网址）存的 sanlian-sync，所以连过三练的设备不用再设置。
// 每道题记下最后一次改动的时间（quiz-v1-t），合并时同一道题以较新的为准；“重做”“清空”记为删除，也会同步。
(function () {
  const Q = window.QUIZ, KEY = 'quiz-v1', TKEY = 'quiz-v1-t', MKEY = 'quiz-v1-miss', SYNC = 'lib-sync', FILE = 'quiz.json';
  const app = document.getElementById('app');
  const LET = ['а', 'б', 'в', 'г', 'д'];
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  let store = read(KEY, {}), times = read(TKEY, {}), misses = read(MKEY, {});
  const mine = store[Q.id] = store[Q.id] || {};
  const mineT = times[Q.id] = times[Q.id] || {};
  const mineM = misses[Q.id] = misses[Q.id] || {};
  let mode = 'all';  // all | wrong（错过的题）| todo | redo
  let redo = null;   // 错题重做这一轮：{items: [题], ans: {题干: 选项序号}, order: {题干: 选项显示顺序}}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); localStorage.setItem(TKEY, JSON.stringify(times)); localStorage.setItem(MKEY, JSON.stringify(misses)); } catch (e) {} };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const all = [];
  Q.sections.forEach((s, si) => s.items.forEach(it => all.push({...it, key: it.q, si, n: all.length + 1})));

  function setAns(k, i) { if (i === undefined) delete mine[k]; else mine[k] = i; mineT[k] = Date.now(); noteMiss(k, i, mineT[k]); save(); queueSync(); }
  const isWrong = it => it.key in mine && mine[it.key] !== it.a;

  const right = Object.fromEntries(all.map(it => [it.key, it.a]));
  function addMiss(id, k, t) {
    const m = misses[id] = misses[id] || {}, l = m[k] = m[k] || [];
    if (!l.includes(t)) { l.push(t); l.sort((a, b) => a - b); }
  }
  function noteMiss(k, i, t) { if (Number.isInteger(i) && k in right && i !== right[k]) addMiss(Q.id, k, t); }
  // 有了错题本之前答错的、旧版页面同步过来的：现在还错着的都补记一次
  const noteDoc = o => { for (const k in o || {}) noteMiss(k, o[k][0], o[k][1] || 0); };
  const missN = it => (mineM[it.key] || []).length;
  const missed = () => all.filter(missN).sort((a, b) => missN(b) - missN(a) || a.n - b.n);

  function stats() {
    let done = 0, ok = 0;
    for (const it of all) if (it.key in mine) { done++; if (mine[it.key] === it.a) ok++; }
    return {done, ok, total: all.length};
  }
  function scoreHTML(st) {
    const bad = st.done - st.ok, pc = x => (x / st.total * 100).toFixed(2) + '%';
    return `<div class="score"><div class="nums"><span><span class="big">${st.done}</span><span class="of">/ ${st.total} 题</span></span><span class="rt">${st.done ? `对 <i class="g">${st.ok}</i>，错 <i class="b">${bad}</i>，正确率 ${Math.round(st.ok / st.done * 100)}%` : '还没开始'}</span></div><div class="bar">${st.ok ? `<i class="g" style="width:${pc(st.ok)}"></i>` : ''}${bad ? `<i class="b" style="width:${pc(bad)}"></i>` : ''}</div></div>`;
  }
  // 可以重做的几组错题
  const PICK = {all: missed, now: () => missed().filter(isWrong), many: () => missed().filter(it => missN(it) > 1)};
  function redoBtnHTML() {
    const n = missed().length, sub = (k, t) => { const c = PICK[k]().length; return c && c < n ? `<button data-start="${k}">${t} ${c} 道</button>` : ''; };
    return n ? `<button class="go-redo" data-start="all">错题重做（${n} 道）</button><div class="redo-sub">${sub('now', '只做还没做对的')}${sub('many', '只做错过两次以上的')}</div>` : '';
  }

  /* ---------- 题目 ---------- */
  // 这道题现在显示的作答：重做时只看这一轮的
  const pickOf = it => mode === 'redo' ? redo.ans[it.key] : mine[it.key];
  const orderOf = it => mode === 'redo' && redo.order[it.key] || it.o.map((_, i) => i);

  function whyHTML(it, order) {
    const w = it.why, letter = i => `<span class="let">${LET[order.indexOf(i)]})</span>`;
    let h = '<div class="why">';
    if (w.k) h += `<div class="kp"><span class="lab">考点</span>${w.k}${w.t ? `<a href="oral.html#${esc(w.t[0])}">讲义 ${esc(w.t[1])} · ${esc(w.t[2])} ›</a>` : ''}</div>`;
    h += `<div class="res"><span class="lab">${w.k ? '结论' : '解析'}</span>${w.s}</div>`;
    h += w.d.map(([k, x]) => k === 'f' ? `<div class="f">${x}</div>` : `<p>${x}</p>`).join('');
    if (w.x.length) h += `<div class="wx"><span class="lab">其他选项错在哪</span><ul>${w.x.map(([ix, x, short]) =>
      `<li><span class="wo">${[...ix].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map(i => letter(i) + (short ? ' ' + it.o[i][0] : '')).join(short ? '；' : ' ')}</span><span>${x}</span></li>`).join('')}</ul></div>`;
    if (w.m.length) h += `<div class="mem"><span class="lab">记住</span>${w.m.map(x => `<p>${x}</p>`).join('')}</div>`;
    return h + '</div>';
  }

  function itemHTML(it) {
    const pick = pickOf(it), answered = pick !== undefined, order = orderOf(it);
    const opts = order.map((i, pos) => {
      const [ru, zh] = it.o[i], txt = `<span class="let">${LET[pos]}</span><span class="txt"><span class="ru" lang="ru">${ru}</span>${answered && zh ? `<span class="zh">${zh}</span>` : ''}</span>`;
      // 答完换成普通 div：禁用的按钮收不到点击，里面的单词就点不开
      return answered ? `<div class="qopt ${i === it.a ? 'ok' : i === pick ? 'bad' : 'dim'}">${txt}</div>` : `<button class="qopt" data-k="${esc(it.key)}" data-i="${i}">${txt}</button>`;
    }).join('');
    const verdict = answered ? (pick === it.a ? '<span class="v good">✓ 答对</span>' : `<span class="v wrong">✗ 答错，应选 ${LET[order.indexOf(it.a)]})</span>`) : '';
    const say = it.h.includes('class="m"') ? '' : ` data-say="${esc(it.q)}"`;  // 带公式的题干读不出来，只读单词
    return `<article class="q${answered ? (pick === it.a ? ' done is-ok' : ' done is-bad') : ''}" id="q${it.n}">
<div class="qh"><span class="num">${it.n}</span>${it.new ? '<span class="tag">新题</span>' : ''}${missN(it) ? `<span class="miss">错过 ${missN(it)} 次</span>` : ''}${verdict}</div>
<p class="ru-q" lang="ru"${say}>${it.h}</p>${it.fig ? `<div class="fig">${it.fig}</div>` : ''}${answered ? `<p class="zh-q">${it.zh}</p>` : ''}
<div class="opts">${opts}</div>
${answered ? whyHTML(it, order) + (mode === 'redo' ? '' : `<button class="redo" data-redo="${esc(it.key)}">重做这题</button>`) : ''}
</article>`;
  }

  function visible(it) {
    if (mode === 'todo') return !(it.key in mine);
    return true;
  }

  /* ---------- 错题重做 ---------- */
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function startRedo(which) {
    const items = which === 'left' ? redo.items.filter(it => redo.ans[it.key] !== it.a) : PICK[which]();
    if (!items.length) return;
    redo = {items, ans: {}, order: {}};
    for (const it of items) if (!it.fig) redo.order[it.key] = shuffle(it.o.map((_, i) => i));
    mode = 'redo'; render(); window.scrollTo(0, 0);
  }
  function redoStat() {
    const done = redo.items.filter(it => it.key in redo.ans), ok = done.filter(it => redo.ans[it.key] === it.a).length;
    return {total: redo.items.length, done: done.length, ok};
  }
  const redoBarHTML = () => { const r = redoStat(); return `<b>错题重做</b><span>${r.done} / ${r.total}${r.done ? ` · 答对 ${r.ok}` : ''}</span><button data-m="all">退出</button>`; };
  function redoEndHTML() {
    const r = redoStat(), left = r.total - r.ok;
    if (r.done < r.total) return '';
    return `<div class="redo-end"><p>这一轮 ${r.total} 道，答对 ${r.ok} 道${left ? `，还有 ${left} 道没做对。` : '，全部做对了。'}</p>${left ? `<button class="go-redo" data-start="left">再做剩下的 ${left} 道</button>` : ''}<button data-m="all">回到全部题目</button></div>`;
  }

  function modesHTML() {
    if (mode === 'redo') return `<div class="modes redo-bar" id="redoBar">${redoBarHTML()}</div>`;
    const b = (m, t) => `<button data-m="${m}" class="${mode === m ? 'on' : ''}">${t}</button>`;
    return `<div class="modes">${b('all', '全部')}${b('todo', '未做')}${b('wrong', `错题<span id="nMiss">${missed().length || ''}</span>`)}<button class="open-sheet" data-sheet aria-expanded="false"><svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="3" cy="3" r="2"/><circle cx="8" cy="3" r="2"/><circle cx="13" cy="3" r="2"/><circle cx="3" cy="8" r="2"/><circle cx="8" cy="8" r="2"/><circle cx="13" cy="8" r="2"/><circle cx="3" cy="13" r="2"/><circle cx="8" cy="13" r="2"/><circle cx="13" cy="13" r="2"/></svg>答题卡</button><div class="sheet-card" id="sheet" hidden></div></div>`;
  }
  // 答题卡：每题一个圆圈，绿底答对、红圈答错，角上的数字是错过的次数，点了跳到那一题
  function sheetHTML() {
    const cls = it => [it.key in mine ? (isWrong(it) ? 'b' : 'g') : '', missN(it) ? 'm' : ''].join(' ').trim();
    const say = it => `第 ${it.n} 题${it.key in mine ? (isWrong(it) ? '，答错' : '，答对') : ''}${missN(it) ? `，错过 ${missN(it)} 次` : ''}`;
    return Q.sections.map((s, si) => `<h3>${esc(s.name)}</h3><div class="cells">${all.filter(it => it.si === si).map(it =>
      `<button data-go="${it.n}" class="${cls(it)}" aria-label="${say(it)}">${it.n}${missN(it) ? `<i>${missN(it)}</i>` : ''}</button>`).join('')}</div>`).join('') + (missed().length ? '<p class="key">右上角的数字是错过的次数</p>' : '') + '<button data-reset class="reset">清空全部作答，从头再做</button>';
  }
  function toggleSheet(on) {
    const el = document.getElementById('sheet'), btn = app.querySelector('.open-sheet');
    if (!el || !btn) return;
    if (on === undefined) on = el.hidden;
    if (on) el.innerHTML = sheetHTML();
    el.hidden = !on; btn.setAttribute('aria-expanded', on);
  }
  function goTo(n) {
    toggleSheet(false);
    if (!document.getElementById('q' + n)) { mode = 'all'; render(); }
    document.getElementById('q' + n).scrollIntoView();
  }
  function render() {
    words.close();
    let body = '';
    if (mode === 'wrong' || mode === 'redo') body = (mode === 'redo' ? redo.items : missed()).map(itemHTML).join('');
    else Q.sections.forEach((s, si) => {
      const items = all.filter(it => it.si === si && visible(it));
      if (items.length) body += `<h2 class="sec">${esc(s.name)}</h2>` + items.map(itemHTML).join('');
    });
    if (!body) body = `<p class="empty">${mode === 'wrong' ? '还没有错过的题。' : '这一类题都做完了。'}</p>`;
    app.innerHTML = `<header class="qz-head"><h1>${esc(Q.title)}</h1>${mode === 'redo' ? '<p class="note">答案已经收起，选项换了顺序，错得多的排在前面。再答错会多记一次。</p>' : `<p class="sub">${esc(Q.sub)}</p><details><summary>这套题怎么用</summary><p class="note">${esc(Q.note)}</p><p class="note">答完一题就能看到中文翻译、考点和逐步解析；这时点题目里任意一个俄语单词，会弹出释义和构词。</p><p class="note">答错过的题都留在“错题”里，按错的次数排，后来做对了也不去掉。</p></details>
${scoreHTML(stats())}<div id="goRedo">${redoBtnHTML()}</div><div class="sync" id="sync">${syncHTML()}</div>`}</header>
${modesHTML()}
${body}<div id="redoEnd">${mode === 'redo' ? redoEndHTML() : ''}</div>`;
  }

  /* ---------- 点词：只在答完的题里 ---------- */
  const synth = window.speechSynthesis;
  let utter;  // 留住引用，免得朗读中途被回收
  const stopSay = () => { if (synth && (synth.speaking || synth.pending)) synth.cancel(); };
  function say(el) {
    if (!synth) return;
    stopSay();
    const v = (synth.getVoices() || []).find(x => /^ru/i.test(x.lang));
    if (!v && synth.getVoices().length) return;  // 没有俄语语音就不读，免得用别的语言乱读
    utter = new SpeechSynthesisUtterance(el.getAttribute('data-say').replace(/…/g, ''));
    utter.lang = 'ru-RU'; if (v) utter.voice = v; utter.rate = 0.85;
    synth.speak(utter);
  }
  if (synth) synth.getVoices();
  const words = window.WordCard(Q.dict, say, stopSay);

  app.addEventListener('click', e => {
    const w = e.target.closest('.q.done .w');
    if (w) { if (!String(window.getSelection())) words.open(w); return; }
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.m) { mode = b.dataset.m; redo = null; render(); window.scrollTo(0, 0); return; }
    if ('sheet' in b.dataset) { toggleSheet(); return; }
    if (b.dataset.go) { goTo(b.dataset.go); return; }
    if ('start' in b.dataset) { startRedo(b.dataset.start); return; }
    if (b.dataset.sync) { syncAction(b.dataset.sync); return; }
    if ('reset' in b.dataset) {
      if (confirm('清空本页全部作答，从头再做？错过的题和次数会保留。（连接同步的话，其他设备上也会清空作答）')) {
        const now = Date.now();
        for (const k in mine) { delete mine[k]; mineT[k] = now; }
        save(); queueSync(); render();
      }
      return;
    }
    if (b.dataset.redo !== undefined) { setAns(b.dataset.redo); rerender(b.closest('.q')); return; }
    if (b.dataset.k !== undefined) {
      if (mode === 'redo') redo.ans[b.dataset.k] = +b.dataset.i;
      setAns(b.dataset.k, +b.dataset.i); rerender(b.closest('.q'));
    }
  });
  document.addEventListener('click', e => { if (!e.target.closest('.modes')) toggleSheet(false); });
  app.addEventListener('submit', e => { if (e.target.id === 'syncForm') { e.preventDefault(); connect(e.target); } });

  // 只替换这一题和顶部分数，不打乱滚动位置
  function rerender(card) {
    const it = all.find(x => 'q' + x.n === card.id), tmp = document.createElement('div'), set = (id, h) => { const el = document.getElementById(id); if (el) el.innerHTML = h; };
    words.close();
    tmp.innerHTML = itemHTML(it);
    tmp.firstElementChild.classList.add('just');
    card.replaceWith(tmp.firstElementChild);
    const sc = app.querySelector('.score');
    if (sc) sc.outerHTML = scoreHTML(stats());
    set('goRedo', redoBtnHTML()); set('nMiss', missed().length || '');
    if (mode === 'redo') { set('redoBar', redoBarHTML()); set('redoEnd', redoEndHTML()); }
  }

  /* ---------- 跨设备同步 ---------- */
  const defaultRepo = () => /\.github\.io$/.test(location.hostname) ? location.hostname.split('.')[0] + '/sanlian-data' : '';
  function conf() {
    const own = read(SYNC, null);
    if (own && own.repo && own.token) return {repo: own.repo, token: own.token, from: 'own'};
    const tr = read('sanlian-sync', null);  // 三练的同步设置（只读，不改它）
    if (tr && tr.repo && tr.token) return {repo: tr.repo, token: tr.token, from: 'sanlian'};
    return null;
  }
  let state = {busy: false, at: read('lib-sync-at', 0), err: '', form: false, formErr: ''};
  const hhmm = t => { const d = new Date(t); return (d.toDateString() === new Date().toDateString() ? '' : (d.getMonth() + 1) + '月' + d.getDate() + '日 ') + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

  function syncHTML() {
    const c = conf();
    if (state.form) return `<form id="syncForm" class="sync-form">
<p>把做题记录存进你自己的<b>私有</b> GitHub 仓库，换手机、换电脑都能接着做。令牌和三练同步用的是同一个（只选仓库 sanlian-data，Contents 读写），只保存在这台设备上。</p>
<label>仓库<input name="repo" value="${esc(defaultRepo())}" autocomplete="off" spellcheck="false"></label>
<label>令牌<input name="token" type="password" placeholder="github_pat_…" autocomplete="off"></label>
${state.formErr ? `<p class="err">${esc(state.formErr)}</p>` : ''}
<div class="row"><button type="submit" class="on">${state.busy ? '连接中…' : '连接'}</button><button type="button" data-sync="cancel">取消</button></div></form>`;
    if (!c) return `<span>做题记录只保存在这台设备上。</span><button data-sync="open">连接同步</button>`;
    const via = c.from === 'sanlian' ? '（用三练的连接）' : '';
    if (state.busy) return `<span>同步中…${via}</span>`;
    if (state.err) return `<span class="err">同步失败：${esc(state.err)}</span><button data-sync="now">重试</button>`;
    return `<span>已同步${state.at ? ' · ' + hhmm(state.at) : ''}${via}</span><button data-sync="now">立即同步</button>${c.from === 'own' ? '<button data-sync="off">断开</button>' : ''}`;
  }
  const showSync = () => { const el = document.getElementById('sync'); if (el) el.innerHTML = syncHTML(); };

  function syncAction(a) {
    if (a === 'open') { state.form = true; state.formErr = ''; showSync(); const t = app.querySelector('#syncForm [name=token]'); if (t) t.focus(); }
    else if (a === 'cancel') { state.form = false; showSync(); }
    else if (a === 'now') syncNow();
    else if (a === 'off' && confirm('断开同步？这台设备上的记录会保留，只是不再上传。')) { localStorage.removeItem(SYNC); state.err = ''; showSync(); }
  }

  async function gh(c, path, opt = {}) {
    let r;
    try {
      r = await fetch('https://api.github.com/repos/' + c.repo + path, {method: opt.method || 'GET', cache: 'no-store',
        body: opt.body ? JSON.stringify(opt.body) : undefined,
        headers: {Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'}});
    } catch (e) { throw Object.assign(new Error('连不上 GitHub，联网后会自动重试'), {net: true}); }
    if (r.status === 404 && !opt.method) return null;
    if (!r.ok) {
      const msg = {401: '令牌无效或已过期，请重新连接', 403: '令牌没有写入权限，或请求太频繁', 404: '找不到仓库，或令牌没有选中它', 409: '仓库正在更新，稍后重试', 422: '仓库正在更新，稍后重试'}[r.status] || 'GitHub 返回错误 ' + r.status;
      throw Object.assign(new Error(msg), {status: r.status});
    }
    return r.json();
  }
  const toB64 = s => { const u = new TextEncoder().encode(s); let b = ''; for (let i = 0; i < u.length; i += 0x8000) b += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(b); };
  const fromB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), ch => ch.charCodeAt(0)));

  // 本地全部题库的记录 → {id: {题干: [选项序号或 null(已删除), 时间]}}
  function localDoc() {
    const out = {};
    for (const id of new Set([...Object.keys(store), ...Object.keys(times)])) {
      const a = store[id] || {}, t = times[id] || {}, o = {};
      for (const k in a) o[k] = [a[k], t[k] || 0];
      for (const k in t) if (!(k in a)) o[k] = [null, t[k]];
      if (Object.keys(o).length) out[id] = o;
    }
    return out;
  }
  // 远端较新的条目并入本地；返回本页是否有变化
  function merge(remote) {
    let here = false;
    for (const id in remote) {
      const a = store[id] = store[id] || {}, t = times[id] = times[id] || {};
      for (const k in remote[id]) {
        const [v, rt] = remote[id][k] || [];
        if (typeof rt !== 'number') continue;
        const lt = k in t ? t[k] : k in a ? 0 : -1;
        const cur = k in a ? a[k] : null, val = v === undefined ? null : v;
        if (rt < lt || (rt === lt && val === cur)) continue;  // 时间相同而答案不同（升级前的旧记录）：以仓库为准，免得两台设备来回覆盖
        if (v === null || v === undefined) delete a[k]; else if (Number.isInteger(v)) a[k] = v; else continue;
        t[k] = rt;
        if (id === Q.id) here = true;
      }
    }
    return here;
  }
  // 错题本取并集；返回本页是否有变化
  function mergeMiss(rm) {
    const n = JSON.stringify(mineM).length;
    for (const id in rm || {}) for (const k in rm[id]) if (Array.isArray(rm[id][k])) for (const t of rm[id][k]) if (Number.isInteger(t)) addMiss(id, k, t);
    return JSON.stringify(mineM).length !== n;
  }
  // 本地是否有远端没有或比远端新的条目
  function ahead(remote, rm) {
    for (const id in misses) for (const k in misses[id]) {
      const r = rm[id] && rm[id][k] || [];
      if (misses[id][k].some(t => !r.includes(t))) return true;
    }
    const loc = localDoc();
    for (const id in loc) for (const k in loc[id]) {
      const r = remote[id] && remote[id][k];
      if (!r || r[1] < loc[id][k][1]) return true;
    }
    return false;
  }
  function reloadOthers() {  // 其他题库页面可能在别的标签页改过记录
    const s = read(KEY, {}), t = read(TKEY, {});
    for (const id in s) if (id !== Q.id) store[id] = s[id];
    for (const id in t) if (id !== Q.id) times[id] = t[id];
    mergeMiss(read(MKEY, {}));
  }

  async function syncOnce(c) {
    reloadOthers();
    let m = await gh(c, '/contents/' + FILE), remote = {}, rm = {};
    if (m && m.content) { try { const d = JSON.parse(fromB64(m.content)); if (d && d.quizzes) { remote = d.quizzes; rm = d.misses || {}; } } catch (e) {} }
    const newMiss = mergeMiss(rm);
    noteDoc(remote[Q.id]);
    const changed = merge(remote);
    save();
    if (changed || newMiss) { const y = window.scrollY; render(); window.scrollTo(0, y); }
    if (!ahead(remote, rm)) return;
    const txt = JSON.stringify({v: 1, app: 'library-quiz', updated: new Date().toISOString(), quizzes: localDoc(), misses});
    await gh(c, '/contents/' + FILE, {method: 'PUT', body: {message: '同步选择题记录', content: toB64(txt), ...(m ? {sha: m.sha} : {})}});
  }

  let running = null, again = false, timer = 0;
  function queueSync(ms = 3000) { if (!conf()) return; clearTimeout(timer); timer = setTimeout(syncNow, ms); }
  function syncNow() {
    const c = conf();
    if (!c) return Promise.resolve();
    clearTimeout(timer); timer = 0;
    if (running) { again = true; return running; }
    state.busy = true; state.err = ''; showSync();
    running = (async () => {
      try {
        try { await syncOnce(c); }
        catch (e) { if (e.status !== 409 && e.status !== 422) throw e; await syncOnce(c); }  // 别的设备刚好也在写：重新拉一次再写
        state.at = Date.now(); localStorage.setItem('lib-sync-at', JSON.stringify(state.at));
      } catch (e) { state.err = e.message || '同步失败'; if (e.net) queueSync(30000); }
      state.busy = false; running = null; showSync();
      if (again) { again = false; queueSync(1000); }
    })();
    return running;
  }

  async function connect(form) {
    let repo = form.repo.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, ''), token = form.token.value.trim();
    const fail = msg => { state.busy = false; state.formErr = msg; showSync(); };
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return fail('仓库要写成 用户名/仓库名');
    if (!token) return fail('请粘贴令牌');
    state.busy = true; state.formErr = ''; showSync();
    try {
      const info = await gh({repo, token}, '');
      if (!info) return fail('找不到仓库，或令牌没有选中它');
      if (info.private !== true) return fail('这个仓库是公开的，做题记录会被所有人看到。请改成私有仓库（Private）');
      if (info.permissions && info.permissions.push === false) return fail('令牌只能读，Contents 权限要选 Read and write');
    } catch (e) { return fail(e.message); }
    localStorage.setItem(SYNC, JSON.stringify({repo, token}));
    state.busy = false; state.form = false; showSync();
    syncNow();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { if (timer) syncNow(); }  // 切走前把没推的立刻推上去
    else syncNow();  // 回来时拉一下别的设备的新记录
  });
  window.addEventListener('online', () => syncNow());

  noteDoc(localDoc()[Q.id]); save();
  render();
  syncNow();
})();
