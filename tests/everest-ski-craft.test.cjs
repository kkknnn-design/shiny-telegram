// 《夜下珠峰》自己造关卡、自然地形、写实人物、狗和电池：node --test tests/everest-ski-craft.test.cjs
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const dir = path.join(__dirname, '../everest-ski/js/');
for (const f of ['core', 'terrain-data', 'towers-data', 'data', 'weather', 'physics', 'progress', 'race', 'life', 'plan', 'craft', 'i18n']) require(dir + f + '.js');
const SKI = globalThis.SKI; let W0; const world = async () => W0 || (W0 = await SKI.World.create(globalThis.TERRAIN));
const gear = n => SKI.gearStats(Object.fromEntries(SKI.GEAR.map(g => [g.id, n])), { ride: 0, cut: 0 });
const drain = it => { let r; while (!(r = it.next()).done); return r.value; };
const MADE = ['rgate', 'sgate', 'board', 'snowman', 'jside', 'csign', 'ladder'];
const levelOf = (w, q) => { const L = new SKI.Line(w, q.pts, [], SKI.specOf(q)); return { L, lv: SKI.freeLevel(SKI.lineLevel(w, q, L, { route: 'S' })) }; };
// 沿某条路线的一段，离中线 d 米，隔 s 米取一个点
const lineOn = (w, key, a, b, d) => { const R = SKI.getRoute(w, key), o = []; for (let s = a; s <= b; s += 60) { const p = R.point(s, d || 0); o.push([Math.round(p.x), Math.round(p.z)]); } return o; };

test('没有人工的机关：自己画的线、随机线、新关卡里都只有山里本来就有的东西', async () => {
  const w = await world(); assert.ok(!SKI.ITEM.gt); for (const q of SKI.ITEMS) assert.ok(!/旗|铝|雪砖|跳台|机关/.test(q.name + q.text), q.name);
  for (const id of [17, 18, 19, 20, 21]) { const lv = SKI.level(id), c = SKI.buildCourse(w, lv); assert.deepEqual([...new Set(c.objects.map(o => o.type))].filter(t => MADE.includes(t)), [], lv.name); for (const k of [lv.route, ...lv.alts]) assert.ok(!SKI.ROUTES[k].gates, k + ' 还有旗门'); }
  for (const t of [0, 1, 2]) { const d = SKI.dice(w, 977 + t, t); if (!d) continue; const { lv } = levelOf(w, d); assert.deepEqual([...new Set(SKI.buildCourse(w, lv).objects.map(o => o.type))].filter(q => MADE.includes(q)), []); }
});

test('雪坎、岩坎、裂缝都不规整：边是弯的，每一处都不一样', async () => {
  const w = await world(), R = SKI.getRoute(w, 'G'), K = R.shapes.filter(f => f.kind === 'kicker'); assert.ok(K.length >= 4);
  w.routes = [R]; const lip = (f, d) => { let best = -1, at = 0, o = {}; for (let s = f.s - 5; s < f.s + 6; s += .1) { const a = R.point(s, f.d + d), b = R.point(s + .5, f.d + d), k = w.height(a.x, a.z) - w.height(b.x, b.z); if (k > best) { best = k; at = s - f.s; } } return at; };
  const E = K.slice(0, 4).map(f => [-4, -2, 0, 2, 4].map(d => lip(f, d))); for (const q of E) assert.ok(Math.max(...q) - Math.min(...q) > .35, '唇口是直的：' + q.map(v => v.toFixed(2)));
  assert.ok(new Set(E.map(q => q.map(v => v.toFixed(1)).join())).size === E.length, '有两道雪坎长得一模一样'); assert.equal(new Set(K.map(f => f.sd.toFixed(3))).size, K.length);
});

test('山势说不通的地方放不了：高处没冰塔，没高坡不落冰，缓坡没岩坎也没雪崩', async () => {
  const w = await world(), top = new SKI.Line(w, lineOn(w, 'S', 60, 900), [], SKI.specOf({})), low = new SKI.Line(w, lineOn(w, 'S', 7300, 8200), [], SKI.specOf({})), mid = s => s.length * .5;
  assert.ok(top.alt[Math.round(mid(top) / SKI.LINE_DS)] > 7900); for (const k of ['sl', 'ar', 'fs', 'ic']) assert.match(SKI.stands(top, k, mid(top)), /冰塔/); assert.equal(SKI.stands(top, 'rk', mid(top)), ''); assert.equal(SKI.stands(low, 'sl', mid(low)), '');
  const flat = [...low.slope].every(v => v < 12); if (flat) { assert.ok(SKI.stands(low, 'dr', mid(low))); }
  const lay = SKI.layout(top, [['sl', 7], ['rk', 7]]); assert.ok(lay.some(q => q.k === 'sl' && !q.ok && q.why)); assert.ok(lay.some(q => q.k === 'rk' && q.ok), '不算数的东西不该占地方');
});

test('落冰从高的那一边下来，高处立着冰崖', async () => {
  const w = await world(); let n = 0;
  for (const id of [17, 18, 19, 20, 21]) { const lv = SKI.level(id), c = SKI.buildCourse(w, lv); for (const R of w.routes) for (const a of R.def.acts || []) if (a.k === 'ice') { n++; assert.ok(a.m === 1 || a.m === -1); const wall = c.objects.filter(o => o.type === 'icewall' && o.R === R && o.rs > a.s - 20 && o.rs < a.s + 150); assert.ok(wall.length >= 5, `${lv.name} 冰崖只有 ${wall.length} 段`); assert.ok(wall.every(o => Math.sign(o.d) === a.m), '冰崖立在低的一边'); assert.ok(wall.every(o => Math.abs(o.d) - o.r > R.at(R.hw, o.rs) - 4), '冰崖伸到路上来了'); } }
  assert.ok(n >= 1, '新关里没有落冰');
});

test('随机线：同一个数永远是同一条，三档都出得来，试滑员滑得到底', async () => {
  const w = await world(); let ok = 0;
  for (const t of [0, 1, 2]) { const a = SKI.dice(w, 4242 + t, t), b = SKI.dice(w, 4242 + t, t); assert.deepEqual(a, b); const d = drain(SKI.roll(w, 31 + t * 7, t)); if (!d) continue; ok++; assert.ok(d.tr.ok && d.tr.t > 25, '试滑 ' + JSON.stringify(d.tr)); const { L, lv } = levelOf(w, d); assert.ok(!SKI.crosses(L)); const g = SKI.layout(L, d.it).filter(q => q.ok).length; assert.ok(g >= 3, '只有 ' + g + ' 处地形'); assert.ok(lv.medal[0] < lv.medal[1] && lv.medal[1] < lv.medal[2]); assert.equal(lv.goals.length, 3); }
  assert.ok(ok >= 2, '三档只出来 ' + ok + ' 条');
});

test('今天的线：日期定了线就定了，跨年也不断', () => {
  assert.deepEqual(SKI.daySeed('2026-12-24'), SKI.daySeed('2026-12-24')); assert.notDeepEqual(SKI.daySeed('2026-12-24').seed, SKI.daySeed('2026-12-25').seed); assert.equal(SKI.dayGap('2026-12-31', '2027-01-01'), 1); assert.equal(SKI.dayGap('2027-03-01', '2027-02-28'), -1); assert.equal(SKI.dayOf(new Date(2027, 0, 5)), '2027-01-05');
});

test('别人发来的地形清单：乱七八糟的都挡在外面', () => {
  assert.deepEqual(SKI.cleanItems([['j1', 1.23456], ['gt', 2], ['zz', 1], ['j2', NaN], ['j2', -1], 'x', null, ['rk', 3, 4]]), [['j1', 1.235], ['rk', 3]]); assert.deepEqual(SKI.cleanItems('x'), []); assert.equal(SKI.cleanItems(Array.from({ length: 99 }, () => ['j1', 1])).length, 60);
});

test('没电了：一块电池都不捡，灯会灭；路过就捡，能一直亮到底', async () => {
  const w = await world(), c = SKI.buildCourse(w, SKI.level(18)), B = c.objects.filter(o => o.type === 'batt'); assert.ok(B.length >= 8);
  for (const all of [0, 1]) {
    const s = new SKI.Sim(w, c, gear(2)), got = new Set(); s.start(); let low = 1;
    for (let i = 0; i < 260 / SKI.STEP && s.phase !== 'done'; i++) { const was = s.batt; s.step(SKI.STEP, SKI.bot(s, [], 1)); if (!all && s.batt > was) s.batt = was; if (all) for (const o of B) if (!got.has(o.id) && Math.hypot(o.x - s.x, o.z - s.z) < 12) { got.add(o.id); s.batt = Math.min(1, s.batt + .5); } s.events.length = 0; low = Math.min(low, s.batt); }
    assert.equal(s.phase, 'done'); if (all) assert.ok(low > 0 && s.batt >= .4, '全捡了还是没电 ' + s.batt); else assert.equal(low, 0, '不捡也用不完');
  }
});

test('跟着狗走：狗一路带到终点，走的都是没有裂缝的地方', async () => {
  const w = await world(), s = new SKI.Sim(w, SKI.buildCourse(w, SKI.level(21)), gear(1)); s.start(); assert.ok(s.pal); let far = 0; for (let i = 0; i < 260 / SKI.STEP && s.phase !== 'done'; i++) { s.step(SKI.STEP, SKI.bot(s, [], 1)); s.events.length = 0; if (s.phase === 'run') far = Math.max(far, s.pal.dist); }
  assert.equal(s.phase, 'done'); assert.ok(far < 90, '狗跑没影了：' + far.toFixed(0)); assert.equal(s.crevasse || 0, 0);
});

test('写实的人：每个网格都能解开，数没坏，远处够省', async () => {
  global.window = undefined; require(dir + 'people-data.js'); SKI.Stage = SKI.Stage || class {}; for (const f of ['models', 'hands', 'hero', 'body', 'board', 'people']) require(dir + f + '.js');
  const M = await SKI.People.load({}), names = Object.keys(M); for (const n of ['guide', 'waver', 'porter', 'photographer', 'sitter_cup', 'sitter_blanket', 'climber', 'wave_arm']) assert.ok(M['p_' + n], n); for (let i = 0; i < 5; i++) assert.ok(M['hat' + i], 'hat' + i);
  for (const n of names) { let m = M[n], k = 0, last = 1e9; for (; m; m = m.low, k++) { const v = m.v, t = m.i.length / 3; assert.equal(v.length % 16, 0); assert.ok(t < last, n + ' 远的反而更细'); last = t; let bad = 0, hi = 0; for (let i = 0; i < v.length; i += 16) { for (let j = 0; j < 16; j++) if (!isFinite(v[i + j])) bad++; hi = Math.max(hi, Math.abs(v[i]), Math.abs(v[i + 1]), Math.abs(v[i + 2])); } assert.equal(bad, 0, n); assert.ok(hi < 2.6, n + ' 太大 ' + hi); for (const q of m.i) if (q >= v.length / 16) assert.fail(n + ' 索引越界'); } assert.equal(k, 3, n + ' 只有 ' + k + ' 档'); assert.ok(last <= 2400, n + ' 最远一档还有 ' + last + ' 面'); }
});
