// 俄语口述（build-oral.mjs）和选择题（build-quiz.mjs）共用：KaTeX 排公式、俄语文本检查、点词词典。
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'tools/library/oral');
const katex = createRequire(path.join(ROOT, 'textbooks/work/math/package.json'))('katex');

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
// 公式里的俄语自动放进 \text{}
const cyr = t => t.split(/(\\(?:text|operatorname)\{[^}]*\})/).map((p, i) => i % 2 ? p : p.replace(/[а-яёА-ЯЁ]+/g, '\\text{$&}')).join('');
const one = (t, onError) => {
  try { return katex.renderToString(cyr(t), {throwOnError: true, strict: 'ignore', output: 'html'}); }
  catch (e) { onError(e.message); return ''; }
};
// 独立成行的公式：每块一个 <span>
export const blockTex = (t, onError) => split(t).map(p => '<span>' + one('\\displaystyle ' + p, onError) + '</span>').join('');
// 行内公式
export const inlineTex = one;

// 俄语文本检查：不允许拉丁字母混进俄语单词；重音统一为组合符 U+0301
export const checkRu = errors => (s, where) => {
  const t = s.normalize('NFD').replace(/й/g, 'й').replace(/Й/g, 'Й')  // й Й
    .replace(/ё/g, 'ё').replace(/Ё/g, 'Ё')  // ё Ё
    .replace(/[aeoy]́/g, c => ({a: 'а', e: 'е', o: 'о', y: 'у'}[c[0]]) + '́');  // 误用的拉丁 á é ó ý
  if (/[a-zA-Z]/.test(t)) errors.push(`${where} 俄语里混入拉丁字母：${t}`);
  if (/[\u4e00-\u9fff]/.test(t)) errors.push(`${where} 俄语里混入汉字：${t}`);
  return t;
};

export const norm = s => s.normalize('NFD').replace(/\u0301/g, '').normalize('NFC').toLowerCase().replace(/ё/g, 'е');

// 词典：点单词弹出原形、释义和构词。dict-*.txt 每行 “词干[, 词干…] || 原形 || 中文 || 构词”，morph.txt 给前缀、后缀的含义。
// 每个出现过的词形在构建时就查好，页面里只按词形取词条；只带上用到的词条。
export function buildDict(forms, errors, strict = !process.env.DICT_PARTIAL) {  // strict=false：缺词只提醒，不报错
  const ru = checkRu(errors), morph = {};
  fs.readFileSync(path.join(DIR, 'morph.txt'), 'utf8').split(/\r?\n/).forEach((l, i) => {
    if (!l.trim() || l.startsWith('#')) return;
    const [k, z] = l.split(' || ').map(x => x.trim());
    if (!z) errors.push(`morph.txt:${i + 1} 缺含义`);
    for (const m of k.split(', ')) morph[m] = z;
  });
  const entries = [], stems = new Map(), exact = new Map(), badMorph = new Set();
  for (const file of fs.readdirSync(DIR).filter(f => /^dict-\d+\.txt$/.test(f)).sort()) {
    fs.readFileSync(path.join(DIR, file), 'utf8').split(/\r?\n/).forEach((l, i) => {
      if (!l.trim() || l.startsWith('#')) return;
      const where = `${file}:${i + 1}`, f = l.split(' || ').map(x => x.trim());
      if (f.length < 3 || f.length > 4) { errors.push(`${where} 字段数不对：${l.slice(0, 50)}`); return; }
      // 前缀 “при-”、后缀 “-ени”、词尾 “+ый”、词根 “рост:生长”；前缀、后缀也可以就地写含义 “в-:向内”，否则查 morph.txt
      const parts = (f[3] || '').split(/\s+/).filter(Boolean).map(p => {
        const c = p.indexOf(':'), name = c < 0 ? p : p.slice(0, c), g = c < 0 ? '' : p.slice(c + 1);
        if (name.startsWith('+')) return ['e', name.slice(1)];
        const kind = name.startsWith('-') ? 's' : name.endsWith('-') ? 'p' : 'r';
        if (kind === 'r' && !g) errors.push(`${where} 词根缺含义：${p}`);
        if (kind !== 'r' && !g && !morph[name]) badMorph.add(name);
        return [kind, ru(name, where), g || morph[name] || ''];
      });
      const idx = entries.push([ru(f[1], where), f[2], parts]) - 1;
      for (const s0 of f[0].split(',').map(x => x.trim()).filter(Boolean)) {
        const s = norm(s0), map = s.startsWith('=') ? exact : stems, k2 = s.replace(/^=/, '');
        if (map.has(k2) && entries[map.get(k2)][0] !== entries[idx][0]) errors.push(`${where} 词干重复：${k2}`);
        map.set(k2, idx);
      }
    });
  }
  if (badMorph.size) errors.push(`morph.txt 缺少这些前缀/后缀的含义：${[...badMorph].join(' ')}`);
  const w = {}, e = [], at = new Map(), unknown = [];
  for (const form of forms) {
    let hit = exact.get(form);
    if (hit === undefined) for (let n = form.length; n >= 2 && hit === undefined; n--) if (form.length - n <= 5 && stems.has(form.slice(0, n))) hit = stems.get(form.slice(0, n));
    if (hit === undefined) { unknown.push(form); continue; }
    if (!at.has(hit)) at.set(hit, e.push(entries[hit]) - 1);
    w[form] = at.get(hit);
  }
  if (process.env.DICT_REPORT) fs.writeFileSync(process.env.DICT_REPORT, unknown.sort((a, b) => a.localeCompare(b, 'ru')).join('\n'));
  if (unknown.length) (strict ? x => errors.push(x) : console.warn)(`词典缺 ${unknown.length} 个词形，例如：${unknown.slice(0, 12).join(' ')}`);
  return {e, w};
}
