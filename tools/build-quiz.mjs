// 选择题题库：tools/library/quiz/<id>.json + <id>.why.txt（解析）+ <id>.math.txt（公式对照，可无）
//   → tools/library/quiz-data/<id>.json（公式已用 KaTeX 排好，俄语单词已标成可点的 <span class="w">，附点词词典）。
// 用法：node tools/build-quiz.mjs，然后 python tools/build-library.py。
//
// <id>.why.txt，每题一段：
//   @ 题号 || 口述课题编号（可空，如 m1，给出“讲义 §”链接） || 题干开头（核对用，防止题号错位）
//   ^ 考点（这题考哪个知识点）
//   ! 一句话结论          - 推导或说明的一步          = 独立成行的公式（LaTeX，\quad 处手机上可换行）
//   x 错误选项 ; 错误选项 || 错在哪里（每个错误选项都必须讲到；选项照题库原文写）
//   * 要记住的 / 容易错的
//   行内公式写 \( … \)；前缀、后缀、词尾写 {-ость}（不当单词、不可点）。小数写 0,5 就行，公式里的逗号间距和俄语单位会自动处理。
// <id>.math.txt，每行 “题库原文 || LaTeX”：题干和选项里的这段文字显示成公式（题干原文不动，作答记录按它保存）。
//   单个拉丁字母、数字 + 单位会自动转换，不用写。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, blockTex, buildDict, inlineTex, norm} from './ru-text.mjs';

const SRC = path.join(ROOT, 'tools/library/quiz'), OUT = path.join(ROOT, 'tools/library/quiz-data');
const topics = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/library/oral/oral-data.json'), 'utf8')).topics;
const esc = s => s.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const read = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split(/\r?\n/) : null;
const WORD = /[А-Яа-яЁё]+(?:-[А-Яа-яЁё]+)*/g;
const UNIT = 'Дж/\\(моль·К\\)|кг·м/с|кг·м²|рад/с²|рад/с|м/с²|м/с|км/ч|км|г/моль|моль|Н·м|Дж·К|Дж/К|кДж|Дж|кПа|кВт|Вт|кг|см|нм|Гц|Па|рад|Н|К|м|с|г';
const comma = t => t.replace(/(\d),(\d)/g, '$1{,}$2');
const unitTex = u => u.replace('²', '^2').replaceAll('·', '\\cdot ');
// “数字 + 单位”、括号里的单位 → 公式；hold 负责排版并占位
const units = (s, hold) => s.replace(/(\d+) °C/g, (_, n) => hold(n + '\\,^\\circ\\mathrm{C}'))
  .replace(new RegExp(`([−]?\\d[\\d,]*) (${UNIT})(?![А-Яа-яё/·²])`, 'g'), (_, n, u) => hold(n.replace('−', '-') + '\\,' + unitTex(u)))
  .replace(new RegExp(`(?<=[（(])(${UNIT})(?=[)）])`, 'g'), (_, u) => hold(unitTex(u)));
let bad = 0;
// 来源文件的指纹：build-library.py 用同样的算法核对，防止改了题库却忘了先运行这个脚本
const fingerprint = id => {
  const h = crypto.createHash('sha256');
  for (const f of [id + '.json', id + '.why.txt', id + '.math.txt']) if (fs.existsSync(path.join(SRC, f))) h.update(fs.readFileSync(path.join(SRC, f), 'utf8').replaceAll('\r', ''));
  return h.digest('hex').slice(0, 16);
};

fs.mkdirSync(OUT, {recursive: true});
for (const file of fs.readdirSync(SRC).filter(f => f.endsWith('.json')).sort()) {
  const id = file.slice(0, -5), qz = JSON.parse(fs.readFileSync(path.join(SRC, file), 'utf8')), errors = [], forms = new Set();
  const items = qz.sections.flatMap(s => s.items), seen = new Set();
  items.forEach((x, i) => {
    const where = `${file} 第 ${i + 1} 题`;
    if (!x.q || !x.zh || !Array.isArray(x.o) || x.o.some(o => o.length !== 2 || !o[0] || !o[1]) || !(x.a >= 0 && x.a < x.o.length)) errors.push(`${where} 缺字段，或选项、答案下标有误`);
    if (seen.has(x.q)) errors.push(`${where} 题面重复（作答记录按题面保存）`);
    seen.add(x.q);
  });

  /* 公式 */
  const mathErr = where => m => errors.push(`${where} 公式错误：${m}`);
  const table = (read(path.join(SRC, id + '.math.txt')) || []).filter(l => l.trim() && !l.startsWith('#')).map((l, i) => {
    const [a, b] = l.split(' || ');
    if (!b) errors.push(`${id}.math.txt 第 ${i + 1} 条缺 LaTeX：${l}`);
    return [a.trim(), (b || '').trim(), 0];
  }).sort((a, b) => b[0].length - a[0].length);
  const words = s => esc(s).replace(/&[a-z]+;|[А-Яа-яЁё]+(?:-[А-Яа-яЁё]+)*/g, w => { if (w[0] === '&') return w; forms.add(norm(w)); return `<span class="w">${w}</span>`; });
  // 纯文字里的公式：先按对照表（长的在前），再自动处理“数字 + 单位”和单个拉丁字母
  function plain(s, where) {
    const eq = [], hold = t => { eq.push(`<span class="m">${inlineTex(comma(t), mathErr(where))}</span>`); return `\u0001${eq.length - 1}\u0002`; };
    if (table.length) {
      for (const r of table) if (s.includes(r[0])) { r[2]++; s = s.split(r[0]).join(hold(r[1])); }
      s = units(s, hold);
      s = s.replace(/(?<![A-Za-zА-Яа-яё\u0001])[A-Za-zω](?![A-Za-zА-Яа-яё])/g, c => hold(c === 'ω' ? '\\omega ' : c));
      if (/[²³⁰-₟½√∮∫=<>≤≥·⟨⟩_α-ωΑ-Ω]|[A-Za-z]/.test(s)) errors.push(`${where} 还有没转成公式的内容：${s.replace(/\u0001\d+\u0002/g, '□')}`);
    }
    return words(s).replace(/\u0001(\d+)\u0002/g, (_, i) => eq[i]);
  }
  // 解析文字：行内公式写在 \( \) 里；公式外面的单位也排成公式，不当单词
  function rich(s, where) {
    const eq = [], hold = t => { eq.push(`<span class="m">${inlineTex(comma(t), mathErr(where))}</span>`); return `\u0001${eq.length - 1}\u0002`; };
    s = units(s.replace(/\\\((.+?)\\\)/g, (_, t) => hold(t)).replace(/\{(.+?)\}/g, (_, t) => { eq.push(`<span class="mor" lang="ru">${esc(t)}</span>`); return `\u0001${eq.length - 1}\u0002`; }), hold)
      .replace(new RegExp(`(?<![А-Яа-яё/·])(${UNIT})(?![А-Яа-яё/·²])`, 'g'), (_, u) => hold(unitTex(u)));
    return words(s).replace(/\u0001(\d+)\u0002/g, (_, i) => eq[i]);
  }

  /* 解析 */
  const why = new Map(), wl = read(path.join(SRC, id + '.why.txt'));
  let cur = null, it = null;
  (wl || []).forEach((line, i) => {
    if (!line.trim() || line.startsWith('#')) return;
    const where = `${id}.why.txt:${i + 1}`, k = line[0], t = line.slice(1).trim();
    if (k === '@') {
      const [n, topic, head] = t.split('||').map(x => x.trim());
      it = items[n - 1];
      if (!it || !head || !it.q.startsWith(head)) { errors.push(`${where} 题号与题干对不上：${t}`); it = it || items[0]; }
      if (why.has(+n)) errors.push(`${where} 第 ${n} 题重复`);
      if (topic && !topics[topic]) errors.push(`${where} 没有口述课题 ${topic}`);
      cur = {k: '', s: '', d: [], x: [], m: [], seen: new Set()};
      if (topic) cur.t = [topic, topics[topic].src, topics[topic].zh];
      why.set(+n, cur);
    } else if (k === '!') cur.s = rich(t, where);
    else if (k === '^') cur.k = rich(t, where);
    else if (k === '-') cur.d.push(['p', rich(t, where)]);
    else if (k === '=') cur.d.push(['f', blockTex(comma(t), mathErr(where))]);
    else if (k === '*') cur.m.push(rich(t, where));
    else if (k === 'x') {
      const c = t.indexOf(' || '), names = t.slice(0, c).split(' ; ').map(x => x.trim()), idx = names.map(x => it.o.findIndex(o => o[0] === x));
      idx.forEach((j, a) => { if (c < 0 || j < 0 || j === it.a || cur.seen.has(j)) errors.push(`${where} 不是这题的错误选项或重复：${names[a]}`); cur.seen.add(j); });
      cur.x.push([idx, rich(t.slice(c + 4), where), names.every(x => x.length <= 26) ? 1 : 0]);  // 短选项在解析里重印一遍，长的只标字母
    } else errors.push(`${where} 无法识别：${line.slice(0, 40)}`);
  });

  let n = 0;
  const sections = qz.sections.map(s => ({name: s.name, items: s.items.map(x => {
    const where = `${file} 第 ${++n} 题`, w = why.get(n);
    const out = {q: x.q, h: plain(x.q, where), zh: plain(x.zh, where), o: x.o.map(([r, z]) => r === z ? [plain(r, where)] : [plain(r, where), plain(z, where)]), a: x.a};
    if (w) {
      if (!w.k || !w.s || !w.d.length) errors.push(`${where} 解析缺考点、结论或步骤`);
      const left = x.o.map((_, i) => i).filter(i => i !== x.a && !w.seen.has(i));
      if (left.length) errors.push(`${where} 没讲到的错误选项：${left.map(i => x.o[i][0]).join(' / ')}`);
      delete w.seen;
      out.why = w;
    } else if (x.why) out.why = {k: '', s: plain(x.why, where), d: [], x: [], m: []};  // 还没写详细解析的题
    else errors.push(`${where} 没有解析：${x.q.slice(0, 40)}`);
    if (x.fig) out.fig = x.fig;
    if (x.new) out.new = true;
    return out;
  })}));
  table.filter(r => !r[2]).forEach(r => errors.push(`${id}.math.txt 没用到：${r[0]}`));
  // 没有 why.txt 的题库（解析还是 JSON 里的简短版）允许缺词：没有词条的词去掉标记，不可点
  const dict = buildDict(forms, errors, why.size > 0 && !process.env.DICT_PARTIAL);
  const unmark = v => typeof v === 'string' ? v.replace(/<span class="w">([^<]*)<\/span>/g, (m, w) => norm(w) in dict.w ? m : w) : Array.isArray(v) ? v.map(unmark) : v;
  for (const s of sections) for (const x of s.items) { x.h = unmark(x.h); x.o = unmark(x.o); }
  if (errors.length) {
    console.error(errors.slice(0, +process.env.MAX || 40).join('\n')); console.error(`${id}：共 ${errors.length} 处问题，未写出`); bad++;
    continue;
  }
  const {sections: _, ...head} = qz;
  fs.writeFileSync(path.join(OUT, file), JSON.stringify({...head, src: fingerprint(id), sections, dict}));
  console.log(`${id}：${items.length} 题，词形 ${Object.keys(dict.w).length} 个、词条 ${dict.e.length} 条，公式对照 ${table.length} 条`);
}
if (bad) process.exit(1);
