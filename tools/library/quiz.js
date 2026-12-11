// 机考练习页（library/quiz.html）：题库 window.QUIZ 由 tools/build-library.py 从 tools/library/quiz/*.json 嵌入。
// 点选项后立刻判对错，显示题目与各选项的中文翻译和解析；作答记录存在 localStorage。
// 题目可带插图 fig（题库里自带的内联 SVG，原样插入）；选项的中文与俄语相同时（公式、数字）不重复显示。
(function () {
  const Q = window.QUIZ, KEY = 'quiz-v1';
  const app = document.getElementById('app');
  const LET = ['а', 'б', 'в', 'г', 'д'];
  let store = {};
  try { store = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { store = {}; }
  const mine = store[Q.id] = store[Q.id] || {};
  let mode = 'all';  // all | wrong | todo
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const all = [];
  Q.sections.forEach((s, si) => s.items.forEach((it, ii) => all.push({...it, key: it.q, si, n: all.length + 1})));

  function stats() {
    let done = 0, ok = 0;
    for (const it of all) if (it.key in mine) { done++; if (mine[it.key] === it.a) ok++; }
    return {done, ok, total: all.length};
  }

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
    const st = stats();
    const pct = st.done ? Math.round(st.ok / st.done * 100) : 0;
    let body = '';
    Q.sections.forEach((s, si) => {
      const items = all.filter(it => it.si === si && visible(it));
      if (items.length) body += `<h2 class="sec">${esc(s.name)}</h2>` + items.map(itemHTML).join('');
    });
    if (!body) body = `<p class="empty">${mode === 'wrong' ? '没有错题。' : '这一类题都做完了。'}</p>`;
    app.innerHTML = `<header class="qz-head"><h1>${esc(Q.title)}</h1><p class="sub">${esc(Q.sub)}</p><p class="note">${esc(Q.note)}</p>
<div class="score"><div><b>${st.done}</b> / ${st.total}<span>已做</span></div><div><b>${st.ok}</b><span>答对</span></div><div><b>${st.done - st.ok}</b><span>答错</span></div><div><b>${pct}%</b><span>正确率</span></div></div>
<div class="modes"><button data-m="all" class="${mode === 'all' ? 'on' : ''}">全部</button><button data-m="todo" class="${mode === 'todo' ? 'on' : ''}">未做</button><button data-m="wrong" class="${mode === 'wrong' ? 'on' : ''}">错题</button><button data-reset class="reset">清空重做</button></div></header>
${body}`;
  }

  app.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.m) { mode = b.dataset.m; render(); window.scrollTo(0, 0); return; }
    if ('reset' in b.dataset) {
      if (confirm('清空全部作答记录，从头再做？')) { for (const k in mine) delete mine[k]; save(); render(); }
      return;
    }
    if (b.dataset.redo !== undefined) { delete mine[b.dataset.redo]; save(); rerender(b.closest('.q')); return; }
    if (b.dataset.k !== undefined) {
      mine[b.dataset.k] = +b.dataset.i; save(); rerender(b.closest('.q'));
    }
  });

  // 只替换这一题和顶部分数，不打乱滚动位置
  function rerender(card) {
    const it = all.find(x => 'q' + x.n === card.id);
    const tmp = document.createElement('div');
    tmp.innerHTML = itemHTML(it);
    card.replaceWith(tmp.firstElementChild);
    const st = stats(), sc = app.querySelector('.score');
    if (sc) sc.outerHTML = `<div class="score"><div><b>${st.done}</b> / ${st.total}<span>已做</span></div><div><b>${st.ok}</b><span>答对</span></div><div><b>${st.done - st.ok}</b><span>答错</span></div><div><b>${st.done ? Math.round(st.ok / st.done * 100) : 0}%</b><span>正确率</span></div></div>`;
  }

  render();
})();
