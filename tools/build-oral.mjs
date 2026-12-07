// 俄语口述课题：tools/library/oral/*.txt → tools/library/oral/oral-data.json（公式用 KaTeX 预渲染）。
// 用法：node tools/build-oral.mjs，然后 python tools/build-library.py 放进教材书架（library/oral.html）。
// 每行一条，字段用 “ || ” 分隔：
//   @ 编号 || 出处 || 讲义页码或教材链接 || 俄语题目 || 中文题目
//   ! 一句话答案 || 中文        # 分节代码（о 概念 з 公式 т 定理 в 推导 п 理解 г 适用条件 э 例子）
//   - 要点 || 中文              = LaTeX || 俄语读法 || 备注（Шп-N = 老师讲义里要背的公式）
//   ? 追问 || 中文              > 回答 || 中文        * 词语（标重音）= 中文; …
// 要点里的俄语只写单词、不写符号，这样可以直接朗读。
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'tools/library/oral');
const katex = createRequire(path.join(ROOT, 'textbooks/work/math/package.json'))('katex');
const errors = [];
const CODES = 'озтвпгэ';

// 一行里有几个并列公式时拆成几块，手机上放不下就自动换行（只在最外层的 \quad、\qquad、\Rightarrow 处拆）
const split = s => {
  const out = []; let depth = 0, cur = '';
  for (let i = 0; i < s.length;) {
    const rest = s.slice(i), m = /^\\(q?quad|Rightarrow|left|right|begin|end)(?![a-zA-Z])/.exec(rest);
    if (m && /^(left|begin)$/.test(m[1])) depth++;
    if (m && /^(right|end)$/.test(m[1])) depth--;
    if (m && !depth && m[1].endsWith('quad')) { out.push(cur); cur = ''; i += m[0].length; continue; }
    if (m && !depth && m[1] === 'Rightarrow' && cur.trim()) { out.push(cur); cur = ''; }
    const step = m ? m[0] : /^\\./.test(rest) ? rest.slice(0, 2) : rest[0];
    if (step === '{') depth++;
    if (step === '}') depth--;
    cur += step; i += step.length;
  }
  return [...out, cur].map(x => x.replace(/^(\\[ ,;]|\s)+|(\\ |\s)+$/g, '')).filter(Boolean);
};
const tex = (t, where) => split(t).map(p0 => {
  const s = p0.split(/(\\(?:text|operatorname)\{[^}]*\})/).map((p, i) => i % 2 ? p : p.replace(/[а-яёА-ЯЁ]+/g, '\\text{$&}')).join('');
  try { return '<span>' + katex.renderToString('\\displaystyle ' + s, {throwOnError: true, strict: 'ignore', output: 'html'}) + '</span>'; }
  catch (e) { errors.push(`${where} 公式错误：${e.message}`); return ''; }
}).join('');
// 俄语文本检查：不允许拉丁字母混进俄语单词；重音统一为组合符 U+0301
const ru = (s, where) => {
  const t = s.normalize('NFD').replace(/й/g, 'й').replace(/Й/g, 'Й').replace(/ё/g, 'ё').replace(/Ё/g, 'Ё')
    .replace(/á/g, 'а́').replace(/é/g, 'е́').replace(/ó/g, 'о́').replace(/ý/g, 'у́');
  if (/[a-zA-Z]/.test(t)) errors.push(`${where} 俄语里混入拉丁字母：${t}`);
  if (/[一-鿿]/.test(t)) errors.push(`${where} 俄语里混入汉字：${t}`);
  return t;
};

function parse(file) {
  const topics = [];
  let cur, sec;
  fs.readFileSync(path.join(DIR, file), 'utf8').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const where = `${file}:${i + 1}`, k = line[0], f = line.slice(1).split(' || ').map(x => x.trim());
    const need = n => { if (f.length !== n || f.some(x => !x)) errors.push(`${where} 应有 ${n} 个字段：${line.slice(0, 60)}`); };
    if (k === '@') {
      need(5);
      cur = {id: f[0], src: f[1], ref: f[2], ru: f[3], zh: f[4], gist: null, secs: [], qa: [], terms: []};
      topics.push(cur); sec = null;
    } else if (k === '!') { need(2); cur.gist = [ru(f[0], where), f[1]]; }
    else if (k === '#') { if (!CODES.includes(f[0]) || f[0].length !== 1) errors.push(`${where} 未知分节 ${f[0]}`); sec = {k: f[0], items: []}; cur.secs.push(sec); }
    else if (k === '-') { need(2); sec.items.push({r: ru(f[0], where), z: f[1]}); }
    else if (k === '=') {
      if (f.length < 2 || f.length > 3) errors.push(`${where} 公式行字段数不对`);
      sec.items.push({f: tex(f[0], where), r: ru(f[1], where), ...(f[2] ? {n: f[2]} : {})});
    } else if (k === '?') { need(2); cur.qa.push({q: [ru(f[0], where), f[1]]}); }
    else if (k === '>') { need(2); cur.qa.at(-1).a = [ru(f[0], where), f[1]]; }
    else if (k === '*') cur.terms = f[0].split(';').map(x => x.trim()).filter(Boolean).map(x => {
      const [w, z] = x.split(' = ');
      if (!z) errors.push(`${where} 词语缺中文：${x}`);
      const t = ru(w, where);
      for (const word of t.split(/[\s(),—-]+/)) {
        const marks = (word.match(/́/g) || []).length, vowels = (word.match(/[аеёиоуыэюя]/gi) || []).length;
        if (marks > 1 || (vowels > 1 && !marks && !word.includes('ё') && !/^(ме́жду|и|к|по|за|на)$/.test(word))) errors.push(`${where} 重音有误：${word}`);
      }
      return [t, z];
    });
    else errors.push(`${where} 无法识别：${line.slice(0, 40)}`);
  });
  for (const t of topics) {
    if (!t.gist || !t.terms.length || t.qa.length < 2 || t.qa.some(x => !x.a) || t.secs.length < 2) errors.push(`${t.id} 内容不完整`);
  }
  return topics;
}

// 按教材顺序推题：物理按讲义页码（先力学后热学），数学按书号再按章（02 线代 → 03 解析几何 → 04 微积分）
const bookOrder = list => [...list].sort((a, b) => key(a) - key(b)).map(t => t.id);
const key = t => /^\d+$/.test(t.ref) ? +t.ref : (([f, s]) => +f * 100 + +s)(t.ref.split('.html#section-'));
const [m, th, an, al] = ['phys-1-mech.txt', 'phys-2-thermo.txt', 'math-1-analysis.txt', 'math-2-algebra-geometry.txt'].map(parse);
const phrases = [];
fs.readFileSync(path.join(DIR, 'phrases.txt'), 'utf8').split(/\r?\n/).forEach(l => {
  if (l.startsWith('# ')) phrases.push({t: l.slice(2), items: []});
  else if (l.trim()) phrases.at(-1).items.push(l.split(' || '));
});
const all = [...m, ...th, ...an, ...al], ids = new Set(all.map(t => t.id));
if (ids.size !== all.length) errors.push('课题编号重复');
const data = {
  subjects: [
    {id: 'phys', name: '物理', groups: [['Механика · 力学', bookOrder(m)], ['Термодинамика и молекулярная физика · 热学与分子物理', bookOrder(th)]], order: bookOrder([...m, ...th])},
    {id: 'math', name: '数学', groups: [['Линейная алгебра и аналитическая геометрия · 线性代数与解析几何', bookOrder(al)], ['Математический анализ · 微积分与微分方程', bookOrder(an)]], order: bookOrder([...an, ...al])},
  ],
  topics: Object.fromEntries(all.map(t => [t.id, t])), phrases,
};
errors.forEach(e => console.error(e));
if (errors.length) { console.error(`共 ${errors.length} 处问题，未写出`); process.exit(1); }
fs.writeFileSync(path.join(DIR, 'oral-data.json'), JSON.stringify(data));
const items = all.flatMap(t => t.secs.flatMap(s => s.items));
console.log(`物理 ${m.length + th.length} 题，数学 ${an.length + al.length} 题；要点 ${items.filter(x => !x.f).length} 条，公式 ${items.filter(x => x.f).length} 个；每题最少 ${Math.min(...all.map(t => t.secs.reduce((a, s) => a + s.items.length, 0)))} 条`);
