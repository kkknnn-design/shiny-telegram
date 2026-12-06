// 「三练」每周复盘工具。流程见 tools/training-review.md。
//   node tools/training-review.mjs summary <数据目录>               打印这一周该看的东西
//   node tools/training-review.mjs check   <数据目录> <复盘草稿.json>  校验草稿（和 App 用同一套规则）
//   node tools/training-review.mjs publish <数据目录> <复盘草稿.json>  校验通过后写进 reviews.json（提交、推送另做）
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(here, '../training/index.html'), 'utf8');
const src = html.match(/\/\* coach:start[\s\S]*?\/\* coach:end \*\//);
if (!src) throw new Error('training/index.html 里找不到 coach:start … coach:end');
const ctx = vm.createContext({});
vm.runInContext(src[0] + '\n;globalThis.C = {coachApply, coachReviewCheck};', ctx);
export const {coachApply, coachReviewCheck} = ctx.C;

const readJSON = (f, d) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d;
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const monday = s => { const [y, m, d] = s.split('-').map(Number), x = new Date(y, m - 1, d); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return iso(x); };
const isDL = s => s.week === 5 || !!s.deload;
const done = en => en ? en.sets.filter(x => x.done) : [];
const top = en => { const w = done(en).filter(x => x.w != null && x.w !== '').map(x => +x.w || 0); return w.length ? Math.max(...w) : null; };
export const topOfState = S => key => { const ss = S.sessions.filter(s => s.done && !isDL(s) && s.ex[key] && top(s.ex[key]) != null).sort((a, b) => a.date < b.date ? -1 : 1); return ss.length ? top(ss.at(-1).ex[key]) : null; };
const DAY = {mon: '周一', wed: '周三', fri: '周五'}, POSE = {front: '正面', side: '侧面', back: '背面', other: '其他'};
const FEEL = ['', '很轻松', '轻松', '正常', '吃力', '很吃力'], EXQ = {good: '发力好', ok: '一般', lost: '没找到发力', form: '动作变形'};
// 直接训练的部位；间接参与（如卧推的三头）不计
const MUSCLE = {bench5: '胸', bench8: '胸', squat3: '股四头/臀', squat4: '股四头/臀', bss: '股四头/臀', rdl: '腘绳/臀', dl: '腘绳/臀', pull_mon: '背', pull_fri: '背', row: '背', lateral: '肩中束', ohp: '肩前束', curl: '肱二头', skull: '肱三头', revcrunch: '腹'};

function load(dir) {
  const d = readJSON(path.join(dir, 'data.json'), null);
  if (!d || d.app !== 'sanlian' || !d.state) throw new Error('没有有效的 data.json：手机还没同步过');
  const R = readJSON(path.join(dir, 'reviews.json'), {v: 1, reviews: []});
  return {d, S: d.state, R};
}

function summary(dir) {
  const {d, S, R} = load(dir), last = R.reviews.at(-1), out = [], p = (...a) => out.push(a.join(''));
  const ss = S.sessions.filter(s => s.done).sort((a, b) => a.date < b.date ? -1 : 1), name = Object.fromEntries(d.plan.map(e => [e.key, e.name]));
  const c = S.cycles.at(-1);
  p(`最近同步：${d.exportedAt}；训练 ${ss.length} 次；第 ${c.n} 轮自 ${c.start}${c.earlyDeload ? `，${c.earlyDeload} 那周提前减载` : ''}`);
  p(`上次复盘：${last ? last.id : '无（这是第一次）'}`);
  const fresh = last ? ss.filter(s => (s.finishedAt || 0) > Date.parse(last.dataTo || last.date)) : ss;
  const photos = (S.photos || []).filter(x => fs.existsSync(path.join(dir, x.path)));
  p(`上次复盘之后的新记录：训练 ${fresh.length} 次，新照片 ${photos.filter(x => !last || !(last.photosSeen || []).includes(x.id)).length} 张`);

  const notes = path.join(dir, 'notes.md');
  if (fs.existsSync(notes)) p('\n' + fs.readFileSync(notes, 'utf8').trim());
  p('\n## 每次训练（最近 5 周）');
  const weeks = [...new Set(ss.map(s => monday(s.date)))].slice(-5);
  for (const w of weeks) {
    const now = ss.filter(s => monday(s.date) === w);
    p(`\n### ${w} 那一周：完成 ${now.length}/3 次`);
    for (const s of now) {
      p(`- ${s.date} ${DAY[s.day]}（第${s.cycle}轮第${s.week}周${isDL(s) ? '，减载' : ''}）整体感觉：${FEEL[s.feel] || '未填'}${(s.pain || []).length ? '；不适：' + s.pain.join('、') : ''}${s.note ? '；备注：' + s.note : ''}`);
      for (const [k, en] of Object.entries(s.ex)) {
        const D = done(en); if (!D.length) { p(`    ${name[k] || k}：没做`); continue; }
        const t = en.t, hit = t ? D.length >= t.sets && D.every(x => +x.r >= t.lo) && (en.rir == null || en.rir >= t.rir) : null;
        p(`    ${name[k] || k} [${k}]：${D.map(x => `${x.w ?? '-'}×${x.r}`).join(' ')}${en.rir != null ? ` 余力${en.rir}` : ''}${t ? `（目标 ${t.sets}×${t.lo}${t.hi !== t.lo ? '–' + t.hi : ''} 余力${t.rir}）${hit ? '达标' : '未达标'}` : ''}${en.q || en.bad ? ` 感受：${[EXQ[en.q], en.bad ? (en.pain || []).join('、') + '不舒服' : ''].filter(Boolean).join('，')}` : ''}${en.note ? ` 「${en.note}」` : ''}`);
      }
    }
  }
  p('\n## 各动作走势（不含减载，顶组重量 / 估算1RM）');
  for (const e of d.plan) {
    const pts = ss.filter(s => !isDL(s) && done(s.ex[e.key]).length).map(s => ({date: s.date, w: top(s.ex[e.key]), e1: Math.max(...done(s.ex[e.key]).map(x => (+x.w || 0) * (1 + (+x.r || 0) / 30))), r: done(s.ex[e.key]).reduce((a, x) => a + (+x.r || 0), 0)}));
    if (pts.length) p(`- ${DAY[e.day]} ${e.name} [${e.key}]${e.off ? '（已停用）' : ''}：${pts.slice(-6).map(x => `${x.date.slice(5)} ${x.w || '自重'}/${x.e1 ? x.e1.toFixed(1) : x.r + '次'}`).join(' → ')}`);
  }
  p('\n## 每周实际正式组（只计直接训练）');
  for (const w of weeks) { const m = {}; for (const s of ss.filter(s => monday(s.date) === w)) for (const [k, en] of Object.entries(s.ex)) { const g = MUSCLE[k] || name[k] || k; m[g] = (m[g] || 0) + done(en).length; } p(`- ${w}：${Object.entries(m).filter(x => x[1]).map(([g, n]) => `${g}${n}`).join('，')}`); }
  p('\n## 当前计划');
  for (const day of ['mon', 'wed', 'fri']) p(`- ${DAY[day]}：${d.plan.filter(e => e.day === day).map(e => `${e.name}[${e.key}] ${e.sets}×${e.side ? '每侧' : ''}${e.reps.join('–')} 余力${e.rir} 休${e.rest.join('–')}s${e.hold ? ' 保持' : ''}${e.off ? ' 停用' : ''}`).join('；')}`);
  p(`\n## App 规则给出的下周（${d.next.monday}，第${d.next.cycle}轮第${d.next.week}周${d.next.week === 5 ? ' 减载' : ''}；导出时算的，未计入这次复盘）`);
  for (const x of d.next.items) p(`- ${DAY[x.day]} ${name[x.key]} [${x.key}]：${x.w ?? '-'} kg ${x.sets}×${x.reps}，${x.text}`);
  p('\n## 照片（用 Read 逐张看；新的在前）');
  const pl = photos.sort((a, b) => a.date < b.date ? 1 : -1);
  for (const x of pl.slice(0, 12)) p(`- ${x.date} ${POSE[x.pose]} id=${x.id}${last && (last.photosSeen || []).includes(x.id) ? '（上次看过）' : '（新）'} ${path.resolve(dir, x.path)}`);
  if (!pl.length) p('- 没有照片');
  const base = Object.keys(POSE).slice(0, 3).map(k => pl.filter(x => x.pose === k).at(-1)).filter(Boolean);
  if (pl.length > 12) p(`- 最早的对照：${base.map(x => `${POSE[x.pose]} ${x.date} ${path.resolve(dir, x.path)}`).join('；')}`);
  if (R.reviews.length) {
    p('\n## 以前的复盘');
    for (const r of R.reviews.slice(-4)) { const a = S.coach && S.coach.applied && S.coach.applied[r.id]; p(`- ${r.id}：${r.summary}\n    薄弱点：${(r.weak || []).map(x => x.title).join('、') || '无'}\n    调整：${(r.changes || []).map(x => x.what).join('；') || '无'}（${!a ? '手机还没应用' : a.undone ? '用户已撤销，不要原样再提' : a.skipped.length ? '部分没应用：' + a.skipped.map(x => x.key + ' ' + x.why).join('，') : '已应用'}）`); }
  }
  return out.join('\n');
}

const FROM = ['训练', '感受', '照片'], str = (v, n) => typeof v === 'string' && v.trim() && v.length <= n;
export function check(dir, r) {
  const {d, S, R} = load(dir), E = [], bad = m => E.push(m);
  if (!/^\d{4}-\d\d-\d\d$/.test(r.date || '') || r.id !== r.date) bad('id 和 date 要相同，写成 YYYY-MM-DD');
  if (R.reviews.some(x => x.id >= r.id)) bad(`已有 ${R.reviews.at(-1).id} 的复盘，日期要更新`);
  if (!str(r.summary, 300)) bad('summary 必填，300 字以内');
  const items = (a, w) => { if (!Array.isArray(a) || !a.length) return bad(w + ' 至少一条依据'); a.forEach(x => { if (!x || !FROM.includes(x.from) || !str(x.text, 200)) bad(`${w} 每条要有 from（${FROM.join('/')}）和 text（200 字内）`); }); };
  for (const w of r.weak || []) { if (!str(w.title, 40)) bad('薄弱点缺 title'); items(w.evidence, `薄弱点「${w.title}」`); }
  for (const c of r.changes || []) {
    if (!str(c.what, 60) || !str(c.why, 240)) bad(`调整 ${c.key} 要有 what（60 字内）和 why（240 字内）`);
    items(c.basis, `调整「${c.what}」`);
    // 照片的角度和光线误差大：只凭照片，最多改提示或加一个辅助动作
    if ((c.basis || []).length && c.basis.every(b => b.from === '照片') && !(c.op === 'add' || (c.op === 'set' && Object.keys(c.fields || {}).join() === 'tip'))) bad(`调整「${c.what}」只有照片依据，不够改主要安排`);
  }
  const have = new Map((S.photos || []).filter(x => fs.existsSync(path.join(dir, x.path))).map(x => [x.id, x]));
  if (!Array.isArray(r.photosSeen) || r.photosSeen.some(id => !have.has(id))) bad('photosSeen 列出这次看过的照片 id（没有就写 []）');
  const P = r.posture;
  if (!P) bad('posture 必填；没照片写 {"none": "原因"}');
  else if ((P.findings || []).length) {
    if (!(r.photosSeen || []).length) bad('没看照片不能写体态观察');
    if (!str(P.limits, 200)) bad('posture.limits 写清这次照片的局限');
    for (const f of P.findings) if (!['正面', '侧面', '背面', '其他'].includes(f.view) || !str(f.area, 20) || !str(f.text, 200) || !['高', '中', '低'].includes(f.confidence)) bad('体态观察每条要有 view、area、text、confidence（高/中/低）');
  } else if (!str(P.none, 200)) bad('没有体态观察时写 posture.none 说明原因');
  if (!Array.isArray(r.next) || !r.next.length || r.next.length > 5) bad('next 写 1–5 条下周注意');
  return E.concat([...coachReviewCheck(r, d.plan, topOfState(S))]);
}

function publish(dir, r) {
  const e = check(dir, r); if (e.length) return e;
  const f = path.join(dir, 'reviews.json'), R = readJSON(f, {v: 1, reviews: []}), {d} = load(dir);
  R.reviews.push({...r, dataTo: d.exportedAt});
  fs.writeFileSync(f, JSON.stringify(R, null, 1) + '\n');
  return [];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, dir, file] = process.argv.slice(2);
  try {
    if (cmd === 'summary' && dir) console.log(summary(dir));
    else if ((cmd === 'check' || cmd === 'publish') && dir && file) {
      const e = (cmd === 'check' ? check : publish)(dir, JSON.parse(fs.readFileSync(file, 'utf8')));
      if (e.length) { console.error('没通过：\n- ' + e.join('\n- ')); process.exitCode = 1; } else console.log(cmd === 'check' ? '校验通过' : '已写入 reviews.json');
    } else { console.error('用法：node tools/training-review.mjs summary|check|publish <数据目录> [复盘草稿.json]'); process.exitCode = 2; }
  } catch (err) { console.error(err.message); process.exitCode = 1; }
}
