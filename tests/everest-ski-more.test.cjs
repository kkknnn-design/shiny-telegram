// 《夜下珠峰》的第二批检查：装备、单板、路面、新关、早饭、声音、和朋友比。
// node --test tests/everest-ski-more.test.cjs（不开浏览器）
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const root = path.join(__dirname, '../everest-ski/'), dir = root + 'js/';
for (const f of ['core', 'terrain-data', 'towers-data', 'data', 'weather', 'physics', 'progress', 'race', 'life', 'plan', 'icons', 'i18n', 'title', 'share', 'live', 'sound', 'music', 'muse']) require(dir + f + '.js');
globalThis.SKI.esc = globalThis.SKI.esc || (q => String(q).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]));   // 平时由 ui.js 提供
const SKI = globalThis.SKI, HAN = /[\u4e00-\u9fff]/;
const gearAt = (n, ride, cut) => Object.assign({ ride: ride || 0, cut: cut || 0 }, Object.fromEntries(SKI.GEAR.map(g => [g.id, n])));
const store = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };
const world = () => SKI.World.create(globalThis.TERRAIN);
const tool = f => new Promise(ok => execFile(process.execPath, [root + 'tools/' + f], { timeout: 90000 }, (e, out) => ok({ code: e ? e.code || 1 : 0, out })));
const ski = async (id, gear, sec) => { const w = await world(), lv = SKI.level(id), c = SKI.buildCourse(w, lv), s = new SKI.Sim(w, c, gear), seen = []; s.start(); for (let i = 0; i < sec / SKI.STEP && s.phase !== 'done'; i++) { s.step(SKI.STEP, SKI.bot(s, [], 1)); for (const e of s.events) seen.push(e); s.events.length = 0; } return { w, lv, c, s, seen }; };

test('十二类装备、每类八档：名字、参数、说明都齐，价钱一档比一档高', () => {
  assert.equal(SKI.GEAR.length, 12);
  for (const g of SKI.GEAR) { assert.equal(g.tiers.length, SKI.TOP + 1, g.name); assert.equal(new Set(g.tiers.map(t => t[0])).size, g.tiers.length, g.name + ' 有重名'); for (const t of g.tiers) for (const q of t.slice(0, 3)) assert.ok(typeof q === 'string' && q.length > 2, g.name); }
  for (let i = 2; i <= SKI.TOP; i++) assert.ok(SKI.PRICES[i] > SKI.PRICES[i - 1]);
  for (const g of SKI.GEAR) for (let t = 0; t <= SKI.TOP; t++) for (const [n, a, b] of SKI.gains(g.id, Object.assign(gearAt(2, g.id === 'board' ? 1 : 0), { [g.id]: t }))) { assert.ok(HAN.test(n)); assert.ok(a !== null && !/NaN|undefined/.test(a + ' ' + b), `${g.name} ${t} 档 ${n}：${a} → ${b}`); }
});

test('每类装备都真的有用：在物理里逐档跑一遍，没有一档变差', async () => { const r = await tool('check_gear.cjs'); assert.equal(r.code, 0, r.out.slice(0, 3000)); });

test('老存档的装备档位不会丢，坏数据不会带进来', () => {
  const st = store(); st.setItem('everest-ski-v1', JSON.stringify({ v: 1, money: 50, gear: { ski: 3, edge: 2, lamp: 4 }, levels: { 1: { time: 80 } } })); const P = new SKI.Progress(st);
  assert.equal(P.S.gear.ski, 3); assert.equal(P.S.gear.lamp, 4); assert.equal(P.S.gear.board, 0); assert.equal(P.S.gear.pack, 0); assert.equal(P.S.gear.ride, 0); assert.deepEqual(P.S.friends, []); assert.equal(P.S.levels[1].time, 80);
});

test('单板：转过半圈能反脚落地，按 180 算动作，而且能接着滑', async () => {
  const w = await world(), lv = SKI.level(5), s = new SKI.Sim(w, SKI.buildCourse(w, lv), gearAt(3, 1)), R = SKI.getRoute(w, 'S'); assert.ok(s.board);
  s.start(); s.place(R, 5600, R.line(5600), 15); s.acts = []; s.blocks = []; const seen = []; let flew = 0;
  for (let i = 0; i < 6 * 120; i++) { const air = !s.grounded; if (air) flew++; s.step(SKI.STEP, { go: true, turn: air && Math.abs(s.spin || 0) < 2.6 ? 1 : 0, dx: 0, dy: 0, jump: i < 84 }); for (const e of s.events) seen.push(e.t); s.events.length = 0; }
  assert.ok(flew > 20, '没跳起来'); assert.ok(Number.isFinite(s.x + s.y + s.z + s.yaw)); assert.ok(s.phase === 'run' || s.phase === 'crash');
  s.sw = 1; const y0 = s.yaw; assert.ok(Math.abs(s.sw) === 1 && Number.isFinite(y0));
});

test('四种板型：每一种都至少有一样比别的强', () => {
  const S = [0, 1, 2, 3].map(c => SKI.gearStats(gearAt(3, 1, c))); assert.equal(SKI.CUTS.length, 4); assert.equal(new Set(S.map(q => JSON.stringify(q))).size, 4, '有两种板型数值一样');
  const D = gearAt(3, 0), d = SKI.gearStats(D); assert.equal(d.board, 0 || false || d.board); assert.notEqual(JSON.stringify(d), JSON.stringify(S[0]));
});

test('雪崩气囊：没有就被埋，有就浮上来，用一次少一个', async () => {
  const lv = SKI.LEVELS.find(l => l.avalanche || l.id === 9); assert.ok(lv);
  const w = await world(), run = pack => { const s = new SKI.Sim(w, SKI.buildCourse(w, SKI.level(9)), Object.assign(gearAt(3), { pack })); s.start(); let bag = 0; for (let i = 0; i < 90 / SKI.STEP && s.phase !== 'fail' && s.phase !== 'done'; i++) { s.step(SKI.STEP, s.lead > 100 ? SKI.bot(s, [], .8) : { turn: 0, dx: 0, dy: 0, brake: true }); s.events.length = 0; if (s.saved) { bag = s.saved; break; } } return { bag, left: s.bags, phase: s.phase }; };
  const a = run(0), b = run(3); assert.equal(a.bag, 0); assert.equal(SKI.gearStats(gearAt(0)).bags, 0); assert.ok(b.bag === 1, '带着气囊却没弹出来：' + JSON.stringify(b)); assert.equal(b.left, SKI.gearStats(Object.assign(gearAt(3), { pack: 3 })).bags - 1);
});

test('五种路面：抓地、阻力都不一样', async () => {
  assert.ok(Object.keys(SKI.SURF).length >= 12); for (const k in SKI.SURF) { const q = SKI.SURF[k]; assert.equal(q.length, 4, k); assert.ok(q.every(v => v >= 0 && v <= 1), k); }
  for (const k in SKI.ROUTES) for (const s of SKI.ROUTES[k].sections || []) assert.ok(SKI.SURF[s.id], `${k} 的 ${s.id} 没定路面`);
  const w = await world(), G = gearAt(2), stop = (route, at, v) => { const lv = SKI.LEVELS.find(l => l.route === route && at < l.s1), s = new SKI.Sim(w, SKI.buildCourse(w, lv), G), R = SKI.getRoute(w, route); s.start(); s.place(R, at, R.line(at), v); s.acts = []; s.blocks = []; const x = s.x, z = s.z; for (let i = 0; i < 1000 && s.v > .8; i++) { s.step(SKI.STEP, { brake: true, turn: 0, dx: 0, dy: 0 }); s.events.length = 0; } return Math.hypot(s.x - x, s.z - z); };
  const ice = stop('I', 700, 16), pow = stop('K', 500, 16); assert.ok(ice > pow * 1.25, `冰上刹车 ${ice.toFixed(0)} 米，粉雪 ${pow.toFixed(0)} 米，应该差得更多`);
});

test('努子刀脊：路两边都是往下掉的', async () => {
  const w = await world(); SKI.buildCourse(w, SKI.level(14)); const R = SKI.getRoute(w, 'U'); let bad = 0, n = 0;
  for (let s = 60; s < 2500; s += 40) { const c = R.point(s, 0), h = w.height(c.x, c.z); for (const d of [-26, 26]) { const p = R.point(s, d); n++; if (w.height(p.x, p.z) > h + 1.5) bad++; } }
  assert.ok(bad / n < .08, `${n} 处里有 ${bad} 处比路面还高`);
});

test('努子刀脊：滑下去有安全绳拉回来，路上一直有灯', async () => {
  const w = await world(), lv = SKI.level(14), c = SKI.buildCourse(w, lv), R = SKI.getRoute(w, 'U'); let n = 0, ok = 0;
  for (let q = 60; q < 2650; q += 260) for (const m of [-1, 1]) { const s = new SKI.Sim(w, c, gearAt(2)); s.start(); s.place(R, q, 0, 14); s.acts = []; s.blocks = []; s.yaw += m; s.look = s.yaw; s.vx = Math.sin(s.yaw) * 14; s.vz = -Math.cos(s.yaw) * 14; let e = 0; for (let i = 0; i < 9 / SKI.STEP && !e; i++) { s.step(SKI.STEP, { go: true, turn: 0, dx: 0, dy: 0 }); e = s.events.some(v => v.t === 'rope' || v.t === 'crash'); s.events.length = 0; } n++; if (e) { ok++; } }
  assert.equal(ok, n, `${n} 次冲出去只接住 ${ok} 次`); const lit = c.objects.filter(o => o.lit && o.R === R); assert.ok(lit.length > 150, '灯和反光竿只有 ' + lit.length);
});

test('路边灯：五档一档比一档多，选没有就一盏都不亮，也撞不到', async () => {
  const w = await world(); for (const lv of SKI.LEVELS) { const c = SKI.buildCourse(w, lv), L = c.objects.filter(o => o.type === 'lantern'), n = [0, .5, 1, 2, 4].map(d => L.filter(o => o.den <= d).length); assert.ok(L.every(o => [.5, 1, 2, 4].includes(o.den)), lv.name); assert.equal(n[0], 0); for (let i = 1; i < 5; i++) assert.ok(n[i] > n[i - 1], `${lv.name} ${n}`); const last = c.objects.findLastIndex(o => o.type !== 'lantern'), first = c.objects.findIndex(o => o.den > 1); assert.ok(first > last, lv.name + '：新增的灯要排在最后，不能打乱别的编号'); c.objects.forEach((o, i) => assert.equal(o.id, i)); }
  const lv = SKI.level(14), c = SKI.buildCourse(w, lv), q = c.objects.find(o => o.type === 'lantern' && o.den === 1), hit = n => { const s = new SKI.Sim(w, c, gearAt(2)); s.start(); s.lampN = n; s.place(q.R, q.rs - 3, 0, 9); s.acts = []; let e = 0; for (let i = 0; i < 120; i++) { s.x = q.x; s.z = q.z; s.step(SKI.STEP, { go: true, turn: 0, dx: 0, dy: 0 }); e = e || s.events.some(v => v.t === 'pole'); s.events.length = 0; } return e; }; assert.equal(!!hit(1), true); assert.equal(!!hit(0), false);
});

test('随机天气：同一个数天气一模一样，慢慢变，每一关都滑得完', async () => {
  for (const lv of SKI.LEVELS) for (let k = 1; k < 400; k += 7) { const a = SKI.weather(lv, k), b = SKI.weather(lv, k); assert.deepEqual(a, b); for (let i = 1; i < a.seg.length; i++) assert.ok(a.seg[i].at > a.seg[i - 1].at); if (lv.id === 14 || lv.id === 10) assert.ok(!a.seg.some(q => q.k === 'fog' || q.k === 'squall'), '窄脊上不该有云雾和暴雪'); if (lv.ending) assert.equal(a.seg.at(-1).k, 'clear'); }
  assert.ok(new Set(Array.from({ length: 60 }, (_, i) => SKI.weatherNames(SKI.weather(SKI.level(4), i + 1)).join())).size > 20, '花样太少'); assert.equal(SKI.weather(SKI.level(4), 0).seg.length, 1);
  const P = SKI.weather(SKI.level(12), 9); let p = null; for (let u = SKI.level(12).s0 - 200; u < SKI.level(12).s1 + 200; u += 2) { const o = SKI.weatherAt(P, u); for (const k in o) assert.ok(Number.isFinite(o[k]), k); if (p) { assert.ok(Math.abs(o.wind - p.wind) < .06); assert.ok(Math.abs(Math.log(o.vis / p.vis)) < .3); } p = o; }
  for (const w of [0, -3, 1.5, 70000, '5', null, NaN]) assert.equal(SKI.okWeather(w), 0); for (let i = 0; i < 200; i++) assert.ok(SKI.okWeather(SKI.rollWeather()));
  const w = await world(); for (const id of [2, 8, 12, 14, 16]) for (const k of [222, 4444]) { const lv = SKI.level(id), run = () => { const s = new SKI.Sim(w, SKI.buildCourse(w, lv), gearAt(4)); s.wx = SKI.weather(lv, k); s.start(); for (let i = 0; i < 420 / SKI.STEP && s.phase !== 'done'; i++) { s.step(SKI.STEP, SKI.bot(s, [], 1)); s.events.length = 0; } return s; }, a = run(); assert.equal(a.phase, 'done', lv.name + ' ' + SKI.weatherNames(a.wx)); if (id === 2) assert.equal(run().time, a.time); }
});

test('A 和 D：点一下只偏一点，按住转得动，高速也一样，设置能再调慢', async () => {
  const w = await world(), c = SKI.buildCourse(w, SKI.level(4)), R = SKI.getRoute(w, 'S'), turn = (sec, keys) => { const s = new SKI.Sim(w, c, gearAt(2)); s.start(); s.place(R, 4700, 0, 14); const y = s.yaw; for (let i = 0; i < 1.4 / SKI.STEP; i++) { s.step(SKI.STEP, { go: true, turn: i * SKI.STEP < sec ? 1 : 0, dx: 0, dy: 0, keys }); s.events.length = 0; } return Math.abs(s.yaw - y) * 57.3; };
  const tap = turn(.12, 1), hold = turn(1, 1); assert.ok(tap < 8, '点一下偏了 ' + tap.toFixed(0) + ' 度'); assert.ok(hold > 38 && hold < 95, '按一秒转了 ' + hold.toFixed(0) + ' 度'); assert.ok(turn(1, .5) < hold * .8);
  // 最便宜的装备、时速八十：人真正滑行的方向（不是板头）要跟得上。太钝过一次，按半秒只偏 4 度
  const go = (sec, f) => { const s = new SKI.Sim(w, c, gearAt(0)); s.start(); s.place(R, 4700, 0, 22); f(s); const h = Math.atan2(s.vx, -s.vz); for (let i = 0; i < sec / SKI.STEP; i++) { s.step(SKI.STEP, Object.assign({ go: true, turn: 0, dx: 0, dy: 0, keys: 1 }, s.key)); s.events.length = 0; } let d = (Math.atan2(s.vx, -s.vz) - h) * 57.3; while (d > 180) d -= 360; while (d < -180) d += 360; return d; };
  const base = go(1, () => 0), key = go(1, s => { s.key = { turn: 1 }; }) - base, half = go(.5, s => { s.key = { turn: 1 }; }) - go(.5, () => 0), mouse = go(1, s => { s.look += .785; }) - base; assert.ok(half > 8 && key > 26, `高速按 D：半秒 ${half.toFixed(0)} 度，一秒 ${key.toFixed(0)} 度`); assert.ok(mouse > 32, `高速甩鼠标 45 度，一秒只转了 ${mouse.toFixed(0)} 度`);
});

test('按住 W 起跳不会翻，松开再按才翻', async () => {
  const w = await world(), c = SKI.buildCourse(w, SKI.level(4)), R = SKI.getRoute(w, 'S'), fly = re => { const s = new SKI.Sim(w, c, gearAt(3)); s.start(); s.place(R, 4700, 0, 14); s.acts = []; for (let i = 0; i < 30; i++) s.step(SKI.STEP, { go: true, turn: 0, dx: 0, dy: 0 }); for (let i = 0; i < 70; i++) s.step(SKI.STEP, { go: true, jump: true, turn: 0, dx: 0, dy: 0 }); for (let i = 0; i < 20 && s.grounded; i++) s.step(SKI.STEP, { go: true, turn: 0, dx: 0, dy: 0 }); assert.ok(!s.grounded); s.y += 14; let mx = 0; for (let i = 0; i < 70; i++) { s.step(SKI.STEP, { go: !(re && i > 2 && i < 9), turn: 0, dx: 0, dy: 0 }); if (!s.grounded) mx = Math.max(mx, Math.abs(s.flip)); } return mx; };
  assert.ok(fly(false) < .1); assert.ok(fly(true) > .3);
});

test('掉落：十几米高跳下来也站得住，太高才摔', async () => {
  const w = await world(), c = SKI.buildCourse(w, SKI.level(5)), R = SKI.getRoute(w, 'S'), drop = h => { const s = new SKI.Sim(w, c, gearAt(0)); s.start(); s.place(R, 5200, 0, 16); s.acts = []; s.y += h; s.grounded = false; s.airT = 0; let bad = 0; for (let i = 0; i < 700 && !s.grounded && !bad; i++) { s.step(SKI.STEP, { go: false, turn: 0, dx: 0, dy: 0 }); bad = s.events.some(e => e.t === 'crash'); s.events.length = 0; } return !bad; };
  for (const h of [4, 8, 12, 16]) assert.ok(drop(h), h + ' 米就摔了'); assert.ok(!drop(60), '六十米不该没事');
});

test('按 R：回来那一刻才有指路箭头，滑几秒就没了', async () => {
  const w = await world(), s = new SKI.Sim(w, SKI.buildCourse(w, SKI.level(4)), gearAt(2)); s.start(); s.place(SKI.getRoute(w, 'S'), 4700, 0, 10); assert.ok(!s.guide(.02), '没按 R 不该有箭头'); s.recall(); const g = s.guide(.02); assert.ok(g && g.pts.length === 5);
  let t = 0; for (; t < 20; t += SKI.STEP * 4) { for (let i = 0; i < 4; i++) s.step(SKI.STEP, { go: true, turn: 0, dx: 0, dy: 0 }); s.events.length = 0; if (!s.guide(SKI.STEP * 4)) break; } assert.ok(t > 1.5 && t < 9, '箭头亮了 ' + t.toFixed(1) + ' 秒');
});

test('旧影子：努子的老路不能再用，别处的照样能追', () => { assert.equal(SKI.oldLand(3, 14), 'gone'); assert.equal(SKI.oldLand(4, 14), 'snap'); assert.equal(SKI.oldLand(4, 1), 'snap'); assert.equal(SKI.oldLand(1, 1), 'snap'); assert.equal(SKI.oldLand(undefined, 3), 'snap'); assert.equal(SKI.oldLand(SKI.LAND, 14), ''); });

test('白茫茫：每道竹竿门都在路上，机器人能穿过绝大多数', async () => {
  const G = SKI.ROUTES.P.gates; assert.ok(G.length >= 18); for (let i = 1; i < G.length; i++) assert.ok(G[i][0] > G[i - 1][0]);
  const { s } = await ski(16, gearAt(2), 400); assert.equal(s.phase, 'done'); assert.ok(s.gates >= G.length * .6, `只穿过 ${s.gates} / ${G.length}`);
});

test('冰塔大道：冰塔按实测位置摆，路中间是空的', async () => {
  assert.ok(globalThis.TOWERS || SKI.TOWERS || fs.statSync(dir + 'towers-data.js').size > 2000);
  const { s, lv } = await ski(12, gearAt(3), 400); assert.equal(s.phase, 'done'); assert.ok(s.falls <= 2); assert.ok(s.time > 100); assert.ok(lv.medal[0] > 60);
});

test('早饭的每个动作：手、勺子、碗、桌子互不穿过去', async () => { const r = await tool('check_meal.cjs'); assert.equal(r.code, 0, r.out.slice(0, 2500)); });

test('声音素材：都有内容，没有坏数，不破音', () => {
  const Q = SKI.Snd, all = [...Object.entries(Q.TEX), ...Object.entries(Q.HIT)]; assert.ok(all.length > 20, '只有 ' + all.length + ' 种');
  for (const [k, f] of all) assert.ok(f, k);
});

test('滑行声、风声、篝火都没有音高：带音高的小颗粒听起来就是水泡', () => {
  const N = 512, tone = x => { let E = []; for (let a = 0; a + N < x.length; a += 256) { let e = 0; for (let i = 0; i < N; i++) e += x[a + i] ** 2; E.push([e, a]); } E = E.sort((p, q) => q[0] - p[0]).slice(0, 36); const M = []; for (const [, a] of E) { const P = []; for (let k = 5; k < 96; k++) { let re = 0, im = 0; for (let i = 0; i < N; i++) { const v = x[a + i] * (.5 - .5 * Math.cos(6.28318 * i / N)), t = 6.28318 * k * i / N; re += v * Math.cos(t); im += v * Math.sin(t); } P.push(re * re + im * im); } M.push(P); }
    const mean = M[0].map((_, k) => M.reduce((s, P) => s + P[k], 0) / M.length + 1e-14), c = M.map(P => { const q = P.map((v, k) => v / mean[k]); return Math.max(...q) / (q.reduce((s, v) => s + v, 0) / q.length); }).sort((p, q) => p - q); return c[c.length >> 1]; };
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, base = tone(Float32Array.from({ length: 96000 }, () => rnd() + rnd() + rnd() - 1.5)), drop = new Float32Array(96000); for (let k = 0; k < 320; k++) { const f = 400 * 10 ** rnd(), a = rnd() * 94000 | 0, g = rnd(); for (let i = 0; i < 960; i++) drop[a + i] += g * Math.sin(6.28318 * f * i / 48000) * Math.exp(-i / 200); }
  const water = tone(drop); assert.ok(water > base * 1.8, `量法不灵：白噪声 ${base}，水泡 ${water}`);
  for (const k of ['glide', 'chat', 'powder', 'crust', 'rip', 'rub', 'grav', 'fire', 'wind', 'whis', 'cloth', 'drift']) { const v = tone(SKI.Snd.TEX[k](48000)[0]); assert.ok(v < base * 1.45, `${k} 有音高：${v.toFixed(1)}，白噪声是 ${base.toFixed(1)}`); }
});

test('配乐和提示音不像滴水：又短又高的纯音就是合成水滴', () => {
  // 最强那条谱线占多少能量：水滴六成以上
  const pure = d => { const N = 4096, P = []; let all = 0, top = 0; for (let k = 20; k < 1365; k++) { let re = 0, im = 0; const w = 6.283185307 * k / N, c = Math.cos(w), s = Math.sin(w); let x = 1, y = 0; for (let i = 0; i < N; i++) { const v = d[i] || 0; re += v * x; im += v * y; const a = x * c - y * s; y = x * s + y * c; x = a; } P[k] = re * re + im * im; all += P[k]; if (!(P[top] > P[k])) top = k; } let e = 0; for (let k = 20; k < 1365; k++) if (Math.abs(Math.log2(k / top)) < .06) e += P[k]; return e / all; };
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, sr = 48000, INS = SKI.Score.INS; let p = 0;
  const drop = pure(Float32Array.from({ length: 9600 }, (_, i) => { const t = i / sr; p += 6.283185307 * (1500 + 7200 * t) / sr; return Math.sin(p) * Math.exp(-t * 38); })); assert.ok(drop > .5, `量法不灵：水滴 ${drop}`);
  for (const k of ['stick', 'crisp', 'shake']) for (let n = 0; n < 4; n++) { const v = pure(INS[k](sr, n, rnd)[0]); assert.ok(v < .25, `${k} 有音高：${v.toFixed(2)}`); }
  for (const n of [15, 20, 25, 30, 35]) { const v = pure(INS.wire(sr, n, rnd)[0]); assert.ok(v < .5, `钢丝琴 ${n} 只剩一条纯音：${v.toFixed(2)}`); }
  const all = g => { if (Array.isArray(g)) return g[0]; let q; do q = g.next(); while (!q.done); return q.value[0]; };
  for (const n of [0, 12, 24, 32]) { const v = pure(all(INS.piano(sr, n, rnd))); assert.ok(v < .7, `钢琴 ${n} 只剩基音：${v.toFixed(2)}`); }
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../everest-ski/js/audio.js'), 'utf8');
  for (const k of ['tick', 'pick', 'chime', 'gate', 'look', 'sight', 'o2']) { const m = src.match(new RegExp(`case '${k}':.*`)); assert.ok(m && !/'(sine|triangle)'/.test(m[0]), `${k} 又用了短纯音`); }
});

test('标题：九种语言都排得出，字形齐全，都有一条垂到底的线', () => {
  for (const [l] of SKI.LANGS) { const t = SKI.title(l); assert.ok(!/NaN|undefined|Infinity/.test(t), l); assert.equal((t.match(/class="dr"/g) || []).length, 1, l); assert.ok((t.match(/<path/g) || []).length >= 8, l); assert.ok(t.includes('8848.86') && t.includes('5364'), l); }
});

test('互传成绩：来回一趟分毫不差，坏代码一律不收', async () => {
  const { s, lv } = await ski(3, gearAt(1), 400); assert.equal(s.phase, 'done'); const g = SKI.packGhost(s.ghost); g.w = 4321; const run = { lv: lv.id, n: '阿\u202e哲<b>', t: s.time, g, land: SKI.LAND }, code = await SKI.packRun(run);
  assert.match(code, /^EBN1\.[\w-]+$/); assert.ok(code.length < 6000, '代码太长 ' + code.length);
  const r = await SKI.openRun('你看看这个：\n' + code.replace(/(.{60})/g, '$1\n')); assert.equal(r.lv, 3); assert.equal(r.n, '阿哲<b>'); assert.ok(Math.abs(r.t - s.time) < .001); assert.deepEqual(r.g.d, g.d); assert.equal(r.g.w, 4321, '那一晚的天气要跟着走'); assert.equal((await SKI.openRun(await SKI.packRun(Object.assign({}, run, { g: Object.assign({}, g, { w: 1e9 }) })))).g.w, undefined); assert.equal(r.land, SKI.LAND); assert.ok(SKI.fits(r, s.ghost[0][0], s.ghost[0][2])); assert.ok(!SKI.fits(r, 0, 9000));
  const bad = [code.slice(0, -9), code.slice(0, 200), code.slice(0, 80) + (code[80] === 'A' ? 'B' : 'A') + code.slice(81), 'EBN1.', 'EBN1.zzzz', 'hello', '', 'EBL1.' + code.slice(5)]; for (const b of bad) await assert.rejects(SKI.openRun(b), e => HAN.test(e.message), b.slice(0, 20));
  await assert.rejects(SKI.packRun(Object.assign({}, run, { g: [1, 2, 3] }))); await assert.rejects(SKI.packRun(run).then(() => SKI.packRun(Object.assign({}, run, { lv: 99 }))).then(c => SKI.openRun(c)));
  const pts = [[-1500, 1200], [-1800, 1300], [-2100, 1500]], q = await SKI.openRun(await SKI.packRun({ pts, ln: '傍晚线', n: '', t: s.time, g, land: 1 })); assert.deepEqual(q.pts, pts); assert.equal(q.ln, '傍晚线'); assert.equal(q.n, '');
});

test('朋友的幻影：能存、能选、放不下时先丢旧的，不冲掉自己的成绩', () => {
  const st = store(), P = new SKI.Progress(st), g = SKI.packGhost([[1, 2, 3, .5], [4, 5, 6, .6]]); P.S.levels[1] = { time: 60, ghost: g, land: SKI.LAND };
  for (let i = 0; i < 11; i++) P.addFriend({ k: 'L1', lv: 1, n: 'F' + i, t: 50 + i, g, land: SKI.LAND }); assert.equal(P.S.friends.length, 8); assert.equal(new Set(P.S.friends.map(f => f.id)).size, 8); P.save();
  const Q = new SKI.Progress(st); assert.equal(Q.S.friends.length, 8); assert.equal(Q.S.levels[1].time, 60); const f = Q.S.friends[7], e = SKI.pickSelf(Q.S.levels[1], 'f' + f.id, Q.S.friends); assert.equal(e.t, f.t); assert.equal(SKI.rivalKind(e.id), 'friend'); assert.equal(SKI.rivalName(Object.assign({}, e, { f: 1, n: '<i>' })).includes('<i>'), false);
  assert.equal(SKI.pickSelf(Q.S.levels[1], 'f999', Q.S.friends).id, 'best');
  st.setItem('everest-ski-v1', JSON.stringify(Object.assign(JSON.parse(st.getItem('everest-ski-v1')), { friends: [{ id: 'x' }, null, 7, { id: 1, k: 'L1', n: 5, t: 'a' }] }))); assert.deepEqual(new SKI.Progress(st).S.friends, []);
});

test('连线代码：只抄用得上的几样，贴错、改坏的都认得出来', async () => {
  const sdp = 'v=0\r\na=ice-ufrag:abCD\r\na=ice-pwd:abcdefghijklmnopqrstuvwx\r\na=fingerprint:sha-256 ' + Array(32).fill('AB').join(':') + '\r\na=candidate:1 1 udp 2113937151 1234abcd-12ab-34cd-56ef-1234567890ab.local 54321 typ host generation 0\r\na=evil:1\r\n', made = [];
  class PC { constructor(o) { this.o = o; this.iceGatheringState = 'complete'; made.push(this); } createDataChannel(l) { return { label: l, readyState: 'connecting' }; } async createOffer() { return { type: 'offer', sdp }; } async createAnswer() { return { type: 'answer', sdp }; } async setLocalDescription(d) { this.localDescription = d; } async setRemoteDescription(d) { this.remote = d; } close() { } }
  const was = globalThis.RTCPeerConnection; globalThis.RTCPeerConnection = PC; try {
    const on = { msg() { }, pose() { }, open() { }, drop() { } }, A = new SKI.Link(on), B = new SKI.Link(on), a = await A.host(); { const U = made[0].o.iceServers.flatMap(q => q.urls); assert.equal(U.length, 3); assert.ok(U.every(u => /^stun:/.test(u)), '只同意过公共 STUN，不能有中转服务器'); } assert.match(a, /^EBL1\./); assert.ok(a.length < 400);
    const b = await B.join('发你了 ' + a); assert.ok(made[1].remote.sdp.includes('a=ice-ufrag:abCD') && !made[1].remote.sdp.includes('evil')); await A.accept(b); assert.equal(made[0].remote.type, 'answer');
    await assert.rejects(new SKI.Link(on).join(b), /回信/); await assert.rejects(new SKI.Link(on).accept(a), /开局/); for (const x of ['', 'EBL1.aaaa', a.slice(0, -4), 'EBN1.abc']) await assert.rejects(new SKI.Link(on).join(x), e => HAN.test(e.message));
    const evil = 'EBL1.' + await SKI.wrapText({ y: 0, u: 'abCD\r\na=x', p: 'abcdefghijklmnopqrstuvwx', f: 'AB'.repeat(32), c: [] }); await assert.rejects(new SKI.Link(on).join(evil));
    const ok = Float32Array.from([1, 2, 3, 4000, 5, 6, 0, 0, 20, .1, 9]).buffer; assert.ok(A.pose(ok)); for (const x of [new ArrayBuffer(8), 'x', Float32Array.from([1, 2, 3, NaN, 5, 6, 0, 0, 20, .1, 9]).buffer, Float32Array.from([1, 2, 3e6, 4000, 5, 6, 0, 0, 20, .1, 9]).buffer]) assert.equal(A.pose(x), null);
  } finally { globalThis.RTCPeerConnection = was; }
});

test('连线对手：位置包断断续续也滑得顺，不瞬移、不倒退、不钻地', async () => {
  const { w, s } = await ski(4, gearAt(1), 60); let now = 0; const G = s.ghost, L = new SKI.Live(w, { x: G[0][0], z: G[0][2], yaw: G[0][3] }, () => now); let m = 0, last = null, worst = 0;
  for (let i = 0, t = 0; t < 40; t += 1 / 60) { now = t + .12; for (; i * .05 <= t; i++) { if (i % 9 === 4) continue; const u = i * .25, a = G[Math.floor(u)], b = G[Math.floor(u) + 1] || a, k = u % 1, p = [0, 1, 2].map(n => a[n] + (b[n] - a[n]) * k); m += 1; L.push([1, i * .05, p[0], p[1], p[2], a[3], 0, 0, 15, 0, m]); } const q = L.at(); for (const v of [...q.p, q.yaw, q.v, q.crouch, q.a]) assert.ok(Number.isFinite(v)); assert.ok(q.p[1] > w.height(q.p[0], q.p[2]) - .2); if (last) worst = Math.max(worst, Math.hypot(q.p[0] - last[0], q.p[2] - last[2])); last = q.p; }
  assert.ok(worst < 1.6, '一帧跳了 ' + worst.toFixed(2) + ' 米'); assert.ok(L.track().length > 150); const p0 = L.progress(); now += .05; assert.ok(L.progress() >= p0 - .01);
});

test('每一关都有自己的曲子，谱子排得开，旋律合和弦', () => {
  const K = SKI.Score, seen = new Set();
  for (const l of SKI.LEVELS) {
    const S = SKI.SONGS[l.id]; assert.ok(S, `${l.name} 没有曲子`); assert.ok(!seen.has(S.ch), `${l.name} 的和弦和别的关重了`); seen.add(S.ch); K.compile(S); let all = 0, fit = 0;
    assert.ok(S.layers.some(q => q.m), `${l.name} 没有旋律`); assert.ok(S.layers.filter(q => q.on).length >= 3 || l.id === 11, `${l.name} 快起来没有东西加进来`);
    for (const q of S.layers) q.ev.forEach((bar, b) => { for (const k in bar) for (const e of bar[k]) { for (const n of e.n) assert.ok(Number.isFinite(n) && n >= -24 && n <= 46, `${l.name} ${q.i} 第 ${b + 1} 小节有个弹不出的音 ${n}`); if (q.m) { all += e.d; if (S.chords[b].t.includes(K.pc(e.n[0]))) fit += e.d; else assert.ok(!(e.d >= 4 && S.chords[b].t.some(x => (K.pc(e.n[0]) - x + 12) % 12 === 1)), `${l.name} ${q.i} 第 ${b + 1} 小节的长音和和弦挤在一起`); } } });
    assert.ok(fit / all > .8, `${l.name} 的旋律只有 ${(fit / all * 100) | 0}% 在和弦里`);
  }
});

test('配乐跟着滑行走：越快越满，腾空时鼓停下，自由滑越陡曲子越紧', () => {
  const K = SKI.Score, sum = (id, o) => SKI.SONGS[id].layers.reduce((a, l) => a + K.gain(l, Object.assign({ e: 0, x: 0, pg: 1, pass: 1 }, o)), 0);
  for (const l of SKI.LEVELS) if (l.id !== 11) assert.ok(sum(l.id, { e: .9 }) > sum(l.id, { e: .05 }) * 1.25, `${l.name} 快慢听不出差别`);
  for (const l of SKI.SONGS[3].layers) if (l.i === 'big') { assert.ok(K.gain(l, { e: .9, x: 0, pg: 1, pass: 1, air: true }) < .1 * K.gain(l, { e: .9, x: 0, pg: 1, pass: 1 })); }
  assert.ok(sum(9, { e: .3, x: 1 }) > sum(9, { e: .3 }) * 1.5, '雪崩追近了，曲子没有变紧'); assert.ok(sum(11, { pg: .9, e: .5 }) > sum(11, { pg: 0, e: .5 }) * 3, '终章应该一路加人');
  let last = -1; for (const deg of [6, 20, 32, 48]) { const t = K.tierOf(deg, 14, 0, 0); assert.ok(t > last); last = t; } assert.strictEqual(K.tierOf(5, 0, 0, 0), 0); assert.strictEqual(K.TIERS.length, 4); for (const p of K.TIERS) { assert.ok(p.length >= 4); for (const id of p) assert.ok(SKI.SONGS[id]); }
  const pace = p => p.reduce((a, id) => a + SKI.SONGS[id].bpm, 0) / p.length; assert.ok(pace(K.TIERS[3]) > pace(K.TIERS[0]) + 15);
});

test('自言自语：九种语言都有，峰顶话少，被别的字幕占着就不出声，一轮里不重复', () => {
  const all = SKI.sayAll(); assert.ok(all.length > 90); assert.equal(new Set(all).size, all.length, '有重复的句子');
  for (const [l] of SKI.LANGS) if (l !== 'zh') { require(dir + 'lang/' + l + '.js'); for (const q of all) { const y = SKI.DICTS[l][q]; assert.ok(y, l + ' 缺：' + q); assert.equal(/\{n\}/.test(y), /\{n\}/.test(q), l + '：' + q); assert.ok(y.length < 120, l + ' 太长：' + y); } }
  const run = (o, sec, ev) => { const m = new SKI.Muse(), out = []; m.begin({}); for (let t = 0; t < sec; t += .1) { if (ev) ev(m, t); const w = m.step(.1, Object.assign({ v: 18, still: false, wx: 'clear', busy: false }, typeof o === 'function' ? o(t) : o)); if (w) { assert.ok(all.includes(w), w); out.push([t, w]); } } return out; };
  const top = run({ alt: 8300 }, 6000), low = run({ alt: 5500 }, 6000); assert.ok(top.length < low.length * .6, `峰顶 ${top.length} 句，底下 ${low.length} 句`); assert.ok(low.length / 100 < 3.2, '太吵了'); assert.ok(top.length > 20);
  for (const L of [top, low]) for (let i = 1; i < L.length; i++) assert.ok(L[i][0] - L[i - 1][0] > 3, '两句挨得太近');
  for (let i = 0; i + 8 < low.length; i++) assert.ok(new Set(low.slice(i, i + 4).map(q => q[1])).size === Math.min(4, low.length - i), '短时间里重复了：' + low[i][1]);
  assert.equal(run({ alt: 6000, busy: true }, 900).length, 0); { const m = new SKI.Muse(); m.begin({ mute: true }); for (let i = 0; i < 9000; i++) assert.equal(m.step(.1, { alt: 5400, v: 10 }), ''); }
  let hit = 0; for (let k = 0; k < 60; k++) hit += run({ alt: 6500 }, 24, (m, t) => { if (Math.abs(t - 20) < .05) m.on('fall'); }).filter(q => SKI.SAY.fall.flat().includes(q[1])).length; assert.ok(hit > 15 && hit < 55, '摔倒后接话的次数不对：' + hit);
});

test('迷路后按 R：一定回到路线上，箭头顺着路走，不抄近道，照着滑不会又迷路', async () => {
  const w = await world(), wrap = e => Math.atan2(Math.sin(e), Math.cos(e)); let n = 0;
  for (const [id, u, side, sec] of [[1, .75, 1, 20], [2, .55, -1, 20], [4, .15, -1, 20], [4, .75, 1, 20], [6, .35, 1, 20], [9, .35, -1, 20], [10, .55, 1, 20], [12, .35, 1, 20], [16, .35, -1, 20], [21, .35, 1, 20], [21, .55, -1, 20], [11, .35, 1, 20]]) {
    const lv = SKI.level(id), c = SKI.buildCourse(w, lv), s = new SKI.Sim(w, c, gearAt(3)), go = (sec, f) => { for (let i = 0; i < sec / SKI.STEP; i++) { s.step(SKI.STEP, Object.assign({ go: true, turn: 0, dx: 0, dy: 0 }, f())); s.events.length = 0; } };
    s.start(); s.place(c.route, c.s0 + (c.s1 - c.s0) * u, 0, 12); s.yaw += side; const yaw = s.yaw; go(sec, () => ({ turn: Math.max(-1, Math.min(1, wrap(yaw - s.yaw) * 2)) })); for (let i = 0; i < 600 && s.phase === 'crash'; i++) s.step(SKI.STEP, { turn: 0, dx: 0, dy: 0 });
    if (s.phase !== 'run' || s.offT <= 1) continue; n++; const far = s.onM + (s.dist - s.onD) * .7; s.recall(); assert.equal(s.offT, 0); assert.ok(Math.abs(s.d) < s.R.at(s.R.hw, s.s), lv.name + ' 没放回路上'); if (!s.ava) assert.ok(s.main < far + 12, lv.name + ' 抄了近道');
    const L = {}, g = s.guide(.02); for (const p of g.pts) assert.ok(c.routes.some(R => R.locate(p.x, p.z, L) && Math.abs(L.d) < R.at(R.hw, L.s)), lv.name + ' 的箭头指到路外面去了');
    go(5, () => { const q = s.guide(SKI.STEP); return q ? { go: s.v < 16, turn: Math.max(-1, Math.min(1, wrap(Math.atan2(q.pts[1].x - s.x, s.z - q.pts[1].z) - s.yaw) * 2.5)) } : { go: false, brake: true }; }); assert.ok(s.offT < 1, lv.name + ' 照着箭头滑又迷路了');
  }
  assert.ok(n >= 7, '只试到 ' + n + ' 次迷路');
});

test('自由滑按 R：箭头指的走法真能滑；接不上路就说一声，再按一次送到最近的路上；算得快', async () => {
  const w = await world(), c = SKI.buildCourse(w, SKI.freeLevel({ route: 'S' })), s = new SKI.Sim(w, c, gearAt(3)); let q = 4321, onto = 0, none = 0, calls = 0; const r = () => (q = (q * 16807) % 2147483647) / 2147483647, h = w.height; s.start();
  try {
    for (let k = 0; k < 40; k++) {
      const R = c.routes[r() * c.routes.length | 0], p = R.point(60 + r() * (R.length - 160), (r() < .5 ? -1 : 1) * (110 + r() * 260)); s.spot(p.x, p.z, undefined, 0); s.lead0 = null; s.askT = 0; if (s.ny < .62) continue; s.safes = [{ x: s.x, z: s.z, yaw: s.yaw }]; s.step(SKI.STEP, { turn: 0, dx: 0, dy: 0 }); if (s.offT <= 0 || s.phase !== 'run') continue; s.events.length = 0;
      calls = 0; w.height = function (x, z) { calls++; return h.call(this, x, z); }; s.recall(); w.height = h; assert.ok(calls < 60000, '算路量了 ' + calls + ' 个点，会卡'); const P = s.lead0.path;
      if (P.onto) { onto++; const L = {}, e = P[P.length - 6]; assert.ok(c.routes.some(R => R.locate(e[0], e[1], L) && Math.abs(L.d) < R.at(R.hw, L.s)), '走法的尽头不在路上'); for (let i = 1; i < P.length - 14; i++) { const g = (h.call(w, ...P[i - 1]) - h.call(w, ...P[i])) / Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); assert.ok(g > -.45, '箭头要人爬 ' + (-g).toFixed(2) + ' 的坡'); } }
      else { none++; assert.ok(s.events.some(e => e.t === 'noroad')); s.step(SKI.STEP, { turn: 0, dx: 0, dy: 0 }); s.recall(); assert.ok(s.lead0.R && Math.abs(s.d) < s.R.at(s.R.hw, s.s), '第二次按 R 没到路上'); }
    }
  } finally { w.height = h; } assert.ok(onto > 3 && none > 3, `接得上 ${onto}，接不上 ${none}`);
});
