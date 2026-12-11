// 机考练习页（library/quiz.html）：题库 window.QUIZ 由 tools/build-library.py 从 tools/library/quiz/*.json 嵌入。
// 点选项后立刻判对错，显示题目与各选项的中文翻译和解析；作答记录存在 localStorage。
// 题目可带插图 fig（题库里自带的内联 SVG，原样插入）；选项的中文与俄语相同时（公式、数字）不重复显示。
// 跨设备同步：作答记录推到用户自己的私有 GitHub 仓库（默认 <用户名>/sanlian-data）的 quiz.json。
// 令牌优先用本页连接时存的 lib-sync，没有就沿用三练（同一网址）存的 sanlian-sync，所以连过三练的设备不用再设置。
// 每道题记下最后一次改动的时间（quiz-v1-t），合并时同一道题以较新的为准；“重做”“清空”记为删除，也会同步。
(function () {
  const Q = window.QUIZ, KEY = 'quiz-v1', TKEY = 'quiz-v1-t', SYNC = 'lib-sync', FILE = 'quiz.json';
  const app = document.getElementById('app');
  const LET = ['а', 'б', 'в', 'г', 'д'];
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  let store = read(KEY, {}), times = read(TKEY, {});
  const mine = store[Q.id] = store[Q.id] || {};
  const mineT = times[Q.id] = times[Q.id] || {};
  let mode = 'all';  // all | wrong | todo
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); localStorage.setItem(TKEY, JSON.stringify(times)); } catch (e) {} };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const all = [];
  Q.sections.forEach((s, si) => s.items.forEach((it, ii) => all.push({...it, key: it.q, si, n: all.length + 1})));

  function setAns(k, i) { if (i === undefined) delete mine[k]; else mine[k] = i; mineT[k] = Date.now(); save(); queueSync(); }

  function stats() {
    let done = 0, ok = 0;
    for (const it of all) if (it.key in mine) { done++; if (mine[it.key] === it.a) ok++; }
    return {done, ok, total: all.length};
  }
  const scoreHTML = st => `<div class="score"><div><b>${st.done}</b> / ${st.total}<span>已做</span></div><div><b>${st.ok}</b><span>答对</span></div><div><b>${st.done - st.ok}</b><span>答错</span></div><div><b>${st.done ? Math.round(st.ok / st.done * 100) : 0}%</b><span>正确率</span></div></div>`;

  function itemHTML(it) {
    const pick = mine[it.key], answered = pick !== undefined;
    const opts = it.o.map(([ru, zh], i) => {
      let cls = 'qopt';
      if (answered) cls += i === it.a ? ' ok' : i === pick ? ' bad' : ' dim';
      return `<button class="${cls}" data-k="${esc(it.key)}" data-i="${i}" ${answered ? 'disabled' : ''}>
<span class="let">${LET[i]})</span><span class="txt"><span class="ru">${esc(ru)}</span>${answered && zh !== ru ? `<span class="zh">${esc(zh)}</span>` : ''}</span></button>`;
    }).join('');
    const verdict = answered ? (pick === it.a ? '<span class="v good">✓ 答对了</span>' : `<span class="v wrong">✗ 答错了，正确答案是 ${LET[it.a]})</span>`) : '';
    return `<article class="q${answered ? (pick === it.a ? ' is-ok' : ' is-bad') : ''}" id="q${it.n}">
<div class="qh"><span class="num">${it.n}</span>${it.new ? '<span class="tag">新题</span>' : ''}${verdict}</div>
<p class="ru-q">${esc(it.q)}</p>${it.fig ? `<div class="fig">${it.fig}</div>` : ''}${answered ? `<p class="zh-q">${esc(it.zh)}</p>` : ''}
<div class="opts">${opts}</div>
${answered ? `<div class="why"><b>解析</b>${esc(it.why)}</div><button class="redo" data-redo="${esc(it.key)}">重做这题</button>` : ''}
</article>`;
  }

  function visible(it) {
    if (mode === 'wrong') return it.key in mine && mine[it.key] !== it.a;
    if (mode === 'todo') return !(it.key in mine);
    return true;
  }

  function render() {
    let body = '';
    Q.sections.forEach((s, si) => {
      const items = all.filter(it => it.si === si && visible(it));
      if (items.length) body += `<h2 class="sec">${esc(s.name)}</h2>` + items.map(itemHTML).join('');
    });
    if (!body) body = `<p class="empty">${mode === 'wrong' ? '没有错题。' : '这一类题都做完了。'}</p>`;
    app.innerHTML = `<header class="qz-head"><h1>${esc(Q.title)}</h1><p class="sub">${esc(Q.sub)}</p><p class="note">${esc(Q.note)}</p>
<div class="sync" id="sync">${syncHTML()}</div>
${scoreHTML(stats())}
<div class="modes"><button data-m="all" class="${mode === 'all' ? 'on' : ''}">全部</button><button data-m="todo" class="${mode === 'todo' ? 'on' : ''}">未做</button><button data-m="wrong" class="${mode === 'wrong' ? 'on' : ''}">错题</button><button data-reset class="reset">清空重做</button></div></header>
${body}`;
  }

  app.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.m) { mode = b.dataset.m; render(); window.scrollTo(0, 0); return; }
    if (b.dataset.sync) { syncAction(b.dataset.sync); return; }
    if ('reset' in b.dataset) {
      if (confirm('清空本页全部作答记录，从头再做？（连接同步的话，其他设备上也会清空）')) {
        const now = Date.now();
        for (const k in mine) { delete mine[k]; mineT[k] = now; }
        save(); queueSync(); render();
      }
      return;
    }
    if (b.dataset.redo !== undefined) { setAns(b.dataset.redo); rerender(b.closest('.q')); return; }
    if (b.dataset.k !== undefined) { setAns(b.dataset.k, +b.dataset.i); rerender(b.closest('.q')); }
  });
  app.addEventListener('submit', e => { if (e.target.id === 'syncForm') { e.preventDefault(); connect(e.target); } });

  // 只替换这一题和顶部分数，不打乱滚动位置
  function rerender(card) {
    const it = all.find(x => 'q' + x.n === card.id);
    const tmp = document.createElement('div');
    tmp.innerHTML = itemHTML(it);
    card.replaceWith(tmp.firstElementChild);
    const sc = app.querySelector('.score');
    if (sc) sc.outerHTML = scoreHTML(stats());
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
    if (state.busy) return `<span>☁ 同步中…${via}</span>`;
    if (state.err) return `<span class="err">☁ 同步失败：${esc(state.err)}</span><button data-sync="now">重试</button>`;
    return `<span>☁ 已同步${state.at ? ' · ' + hhmm(state.at) : ''}${via}</span><button data-sync="now">立即同步</button>${c.from === 'own' ? '<button data-sync="off">断开</button>' : ''}`;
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
  // 本地是否有远端没有或比远端新的条目
  function ahead(remote) {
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
  }

  async function syncOnce(c) {
    reloadOthers();
    let m = await gh(c, '/contents/' + FILE), remote = {};
    if (m && m.content) { try { const d = JSON.parse(fromB64(m.content)); if (d && d.quizzes) remote = d.quizzes; } catch (e) {} }
    const changed = merge(remote);
    save();
    if (changed) { const y = window.scrollY; render(); window.scrollTo(0, y); }
    if (!ahead(remote)) return;
    const txt = JSON.stringify({v: 1, app: 'library-quiz', updated: new Date().toISOString(), quizzes: localDoc()});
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

  render();
  syncNow();
})();
