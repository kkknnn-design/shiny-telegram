// 点俄语单词弹出的卡片：原形、释义、构词、朗读。俄语口述页（oral.js）和选择题页（quiz.js）共用。
// dict = {w: {词形: 序号}, e: [[原形, 中文, [[类型, 词素, 含义]]]]}，由 tools/ru-text.mjs 的 buildDict 生成；
// say(el) 朗读 el 的 data-say，stop() 停止朗读。页面里的单词是 <span class="w">，所在的 [data-say] 是它的整句。
window.WordCard = function (dict, say, stop) {
  'use strict';
  var KIND = { p: '前缀', r: '词根', s: '后缀', e: '词尾' }, card = document.createElement('div'), picked, line;
  card.id = 'wd'; card.className = 'wd'; card.setAttribute('role', 'dialog'); document.body.appendChild(card);
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function nrm(w) { return w.normalize('NFD').replace(/\u0301/g, '').normalize('NFC').toLowerCase().replace(/ё/g, 'е'); }
  function close() { card.classList.remove('on'); if (picked) picked.classList.remove('sel'); picked = line = null; }
  function open(span) {
    close(); stop();
    var w = span.textContent, i = dict.w[nrm(w)], e = i == null ? null : dict.e[i];
    picked = span; line = span.closest('[data-say]'); span.classList.add('sel');
    var h = '<div class="wd-in"><div class="wd-top"><b lang="ru" data-say="' + esc(w.replace(/\u0301/g, '')) + '">' + esc(w) + '</b><button class="wd-btn" data-a="w" aria-label="读这个词">读词</button><button class="wd-x" data-a="x" aria-label="关闭">×</button></div>';
    if (!e) h += '<div class="wd-zh">词典里还没有这个词</div>';
    else {
      if (nrm(e[0]) !== nrm(w) || e[0] !== w) h += '<div class="wd-lem">原形 <span lang="ru">' + esc(e[0]) + '</span></div>';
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
    if (line) h += '<button class="wd-btn" data-a="s">朗读整句</button>';
    card.innerHTML = h + '</div>';
    card.classList.add('on');
    say(card.querySelector('[data-say]'));
  }
  card.addEventListener('click', function (e) {
    var a = e.target.closest('[data-a]'); if (!a) return;
    var k = a.getAttribute('data-a');
    if (k === 'x') { stop(); close(); }
    else if (k === 'w') say(card.querySelector('[data-say]'));
    else if (k === 's' && line) say(line);
  });
  document.addEventListener('click', function (e) { if (picked && !e.target.closest('#wd,.w')) close(); });
  return { open: open, close: close };
};
