// 俄语口述“每日两题”的排课与内容检查：node --test tests/oral.test.cjs
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const Plan = require('../tools/library/oral.js');
const data = JSON.parse(fs.readFileSync(path.join(root, 'tools/library/oral/oral-data.json'), 'utf8'));
const day = n => `d${n}`;

test('没学完就不换题，学完后第二天才换', () => {
  const order = ['a', 'b', 'c', 'd'], st = Plan.blank();
  assert.deepEqual(Plan.today(st, order, day(1)), ['a', 'b']);
  Plan.mark(st, 'a', 'ok');
  assert.deepEqual(Plan.today(st, order, day(2)), ['a', 'b']);
  Plan.mark(st, 'b', 'hard');
  assert.ok(Plan.done(st));
  assert.deepEqual(Plan.today(st, order, day(3)), ['c', 'd']);
  Plan.mark(st, 'c', 'ok'); Plan.mark(st, 'd', 'ok');
  assert.deepEqual(Plan.today(st, order, day(3)), ['c', 'd']);
});

test('第一轮不漏题、不重复；第二轮先出还不熟的，全会了就从头再来', () => {
  for (const s of data.subjects) {
    const st = Plan.blank(), seen = [];
    for (let i = 0; i < s.order.length / 2; i++) {
      const p = Plan.today(st, s.order, day(i));
      seen.push(...p); p.forEach(id => Plan.mark(st, id, id === s.order[3] ? 'hard' : 'ok'));
    }
    assert.deepEqual([...seen].sort(), [...s.order].sort());
    assert.deepEqual(Plan.today(st, s.order, 'x'), [s.order[3]]);
    assert.equal(st.round, 2);
    Plan.mark(st, s.order[3], 'ok');
    assert.deepEqual(Plan.today(st, s.order, 'y'), s.order.slice(0, 2));
  }
});

test('再点一次取消标记；复习旧题时第一次点击不会把标记取消', () => {
  const st = Plan.blank(), order = ['a', 'b'];
  st.marks.a = 'ok'; Plan.today(st, order, day(1));
  Plan.mark(st, 'a', 'ok'); assert.equal(st.cur.a, 'ok'); assert.equal(st.marks.a, 'ok');
  Plan.mark(st, 'a', 'ok'); assert.equal(st.cur.a, undefined);
});

test('物理课题覆盖讲义全部 44 节', () => {
  const src = data.subjects[0].groups.map(g => g[1].map(id => +data.topics[id].src.slice(1)));
  assert.deepEqual(src[0], [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 16, 17, 18, 19, 20, 21]);
  assert.deepEqual(src[1], Array.from({length: 24}, (_, i) => i + 1));
});

test('老师要求背的公式（Шп）都出现了', () => {
  const tags = id => new Set(data.subjects[0].groups[id][1].flatMap(t => data.topics[t].secs.flatMap(s => s.items.map(x => x.n).filter(Boolean)))
    .flatMap(n => n.replace('Шп-', '').split(', ').map(Number)));
  const miss = (set, list) => list.filter(n => !set.has(n));
  assert.deepEqual(miss(tags(0), Array.from({length: 37}, (_, i) => i + 1)), []);
  assert.deepEqual(miss(tags(1), [...Array.from({length: 18}, (_, i) => i + 1), 35, 36]), []);
});
