// 《夜下珠峰》的规则检查：node --test tests/everest-ski.test.cjs
// 不开浏览器，只查地形、路线、解锁、存档；机器人把每一关每条岔路都滑到底（十来秒）。装备、单板、比赛、早饭在 everest-ski-more.test.cjs。
const test = require('node:test');
const assert = require('node:assert');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const path = require('node:path');
const dir = path.join(__dirname, '../everest-ski/js/');
for (const f of ['core', 'terrain-data', 'towers-data', 'data', 'weather', 'physics', 'progress', 'race', 'life', 'plan', 'icons', 'i18n', 'title', 'share', 'live']) require(dir + f + '.js');
const SKI = globalThis.SKI || require(dir + 'core.js');
const gearAt = (n, ride) => Object.assign({ ride: ride || 0, cut: 0 }, Object.fromEntries(SKI.GEAR.map(g => [g.id, n])));
// 每关按正常进度该有的装备档次
const EXPECT = { 1: 0, 2: 0, 3: 1, 4: 1, 5: 1, 6: 2, 7: 2, 8: 2, 9: 2, 10: 3, 11: 3, 12: 3, 13: 3, 14: 3, 15: 3, 16: 2, 17: 2, 18: 2, 19: 2, 20: 2, 21: 1 };

async function ride(id, plan, board) {
  const w = await SKI.World.create(globalThis.TERRAIN), lv = SKI.LEVELS.find(l => l.id === id), s = new SKI.Sim(w, SKI.buildCourse(w, lv), gearAt(EXPECT[id], board));
  s.start(); while (s.phase !== 'done' && s.phase !== 'fail' && s.time < 900 && s.falls < 8) { s.step(SKI.STEP, SKI.bot(s, plan, 1)); s.events.length = 0; }
  const r = s.result(); return { id, plan, board, phase: s.phase, time: r.time, falls: r.falls, medal: lv.medal };
}

if (!isMainThread) ride(workerData.id, workerData.plan, workerData.board).then(r => parentPort.postMessage(r));
else {
  const run = (id, plan, board) => new Promise((ok, no) => { const w = new Worker(__filename, { workerData: { id, plan, board } }); w.once('message', ok); w.once('error', no); });
  const store = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };

  test('每一关、每条岔路，双板单板都滑得到底', async () => {
    const jobs = []; for (const l of SKI.LEVELS) for (const b of [0, 1]) if (l.id === 11) jobs.push([11, [], b]); else { jobs.push([l.id, [], b]); for (const a of l.alts) jobs.push([l.id, [a], b]); }
    const out = [], next = async () => { for (let j; (j = jobs.shift());) out.push(await run(...j)); }; await Promise.all(Array.from({ length: Math.min(10, Math.max(4, require('node:os').cpus().length >> 1)) }, next));
    assert.equal(out.length, 2 * SKI.LEVELS.reduce((n, l) => n + (l.id === 11 ? 1 : 1 + l.alts.length), 0));
    for (const r of out) { assert.ok(r.time > 30, '太快了，不像真滑过'); const who = `第 ${r.id} 关 ${r.plan} ${r.board ? '单板' : '双板'}`; assert.equal(r.phase, 'done', `${who} 没滑到底：${r.phase}`); assert.ok(r.falls <= 2, `${who} 摔了 ${r.falls} 次`); }
    // 不能太简单：主线最顺的一次也不该比金牌快太多
    for (const r of out.filter(r => !r.plan.length && !SKI.level(r.id).points)) assert.ok(r.time > r.medal[0] * .8, `第 ${r.id} 关金牌太松：${r.time.toFixed(1)} / ${r.medal[0]}`);
  });

  test('地形是真的珠峰：几处海拔对得上', async () => {
    const w = await SKI.World.create(globalThis.TERRAIN); w.routes = [];
    const alt = (x, z) => SKI.toAlt(w.height(x, z));
    assert.ok(Math.abs(alt(0, 0) - 8848) < 25, '峰顶 ' + alt(0, 0));   // 卫星高程 30～90 米一格，尖处会偏低，营地位置每年也在变
    const S = SKI.getRoute(w, 'S'); for (const p of SKI.PLACES.S) if (p.alt) assert.ok(Math.abs(SKI.toAlt(S.at(S.y, p.s)) - p.alt) < 120, `${p.name} ${SKI.toAlt(S.at(S.y, p.s)) | 0} / ${p.alt}`);
  });

  test('峰顶是刀脊，不是圆包', async () => {
    const w = await SKI.World.create(globalThis.TERRAIN); SKI.buildCourse(w, SKI.LEVELS[0]);
    let low = 0; for (let a = 0; a < 8; a++) if (w.height(Math.sin(a * .785) * 22, -Math.cos(a * .785) * 22) < w.height(0, 0) - 9) low++;
    assert.ok(low >= 5, '四周只有 ' + low + ' 面是下去的');
  });

  test('关卡、金牌、目标、旧物都齐', () => {
    assert.equal(SKI.LEVELS.length, 21); assert.equal(new Set(SKI.LEVELS.map(l => l.id)).size, 21); assert.equal(SKI.level(11).id, 11);
    for (const l of SKI.LEVELS) { assert.ok(l.medal[0] < l.medal[1] && l.medal[1] < l.medal[2], l.name); assert.equal(l.goals.length, 3, l.name); assert.ok(l.alts.length, l.name + ' 没有岔路'); for (const k of [l.route, ...l.alts]) assert.ok(SKI.ROUTES[k], k); }
    for (const r of SKI.RELICS) assert.ok(SKI.LEVELS.some(l => l.id === r.level), r.name);
    for (let i = 1; i < SKI.LEVELS.length; i++) assert.ok(SKI.LEVELS[i].hour > SKI.LEVELS[0].hour, '天色只会越来越晚');
    assert.ok(SKI.LEVELS.every(l => l.hour < '05:30'), '不要日出');
  });

  test('滑到终点才解锁下一段，装备要够钱才能换', () => {
    const P = new SKI.Progress(store()); assert.ok(P.unlocked(1)); assert.ok(!P.unlocked(2)); P.S.levels[1] = { time: 80 }; assert.ok(P.unlocked(2)); assert.ok(!P.unlocked(11));
    assert.equal(P.buy('ski'), false); P.S.money = SKI.PRICES[1]; assert.ok(P.buy('ski')); assert.equal(P.S.money, 0); assert.equal(P.S.gear.ski, 1);
  });

  test('存档能存、能读、能搬，坏文件不会弄丢进度', () => {
    const st = store(), P = new SKI.Progress(st); P.S.money = 777; P.S.levels[1] = { time: 61.2 }; P.save(); assert.equal(new SKI.Progress(st).S.money, 777);
    const Q = new SKI.Progress(store()); Q.import(P.export()); assert.equal(Q.S.levels[1].time, 61.2); assert.throws(() => Q.import('{"v":9}')); assert.equal(Q.S.money, 777);
    st.setItem('x', 'x'); const bad = { getItem: () => '{坏的', setItem() {} }; assert.equal(new SKI.Progress(bad).S.money, 0);
  });

  test('见闻都有说明，触发的地方也都有', () => {
    const src = ['life', 'scene'].map(f => require('node:fs').readFileSync(dir + f + '.js', 'utf8')).join('\n');
    for (const q of SKI.SIGHTS) { assert.ok(q.text.length > 15, q.name); const body = src.slice(src.indexOf('SKI.Life') > 0 ? 0 : 0); assert.ok((body.match(new RegExp(`'${q.id}'`, 'g')) || []).length >= 2, `见闻「${q.name}」没有触发的地方`); }
    assert.equal(new Set(SKI.SIGHTS.map(q => q.id)).size, SKI.SIGHTS.length);
  });

  test('自由滑哪儿都能落脚', async () => {
    const w = await SKI.World.create(globalThis.TERRAIN);
    for (const [x, z] of [[-1500, -700], [-7400, -4600], [900, 300], [-3000, 900], [2500, 2500]]) {
      const lv = SKI.freeLevel({ route: 'S', at: { x, z } }), s = new SKI.Sim(w, SKI.buildCourse(w, lv), gearAt(1)); s.start(); for (let i = 0; i < 600; i++) s.step(SKI.STEP, { turn: 0, tuck: false, brake: true, edge: false, jump: false, grab: false });
      assert.ok(Number.isFinite(s.x + s.y + s.z), `${x},${z}`); assert.ok(s.y > w.height(s.x, s.z) - 3, '掉到地底下了');
    }
  });

  const IDLE = { go: false, turn: 0, tuck: false, brake: false, edge: false, jump: false, grab: false };
  const drop = async (key, at) => { const w = await SKI.World.create(globalThis.TERRAIN), lv = SKI.LEVELS.find(l => l.route === key && at < l.s1 - 150), s = new SKI.Sim(w, SKI.buildCourse(w, lv), gearAt(1)); s.start(); s.place(SKI.getRoute(w, key), at, 0, 0); return s; };

  test('按住 W 才走，松开就停，陡坡上也不会自己溜', async () => {
    for (const at of [60, 700, 2300, 3000, 5400]) {
      const s = await drop('S', at), step = (sec, i) => { for (let t = 0; t < sec; t += SKI.STEP) { s.step(SKI.STEP, Object.assign({}, IDLE, i)); s.events.length = 0; } };
      step(3, {}); assert.ok(s.v < .8, `${at} 米处没按 W 却在动：${s.v.toFixed(1)} m/s`);
      step(3, { go: true }); const fast = s.v; assert.ok(fast > 3, `${at} 米处按住 W 走不起来：${fast.toFixed(1)} m/s`);
      step(9, {}); assert.ok(s.v < 1, `${at} 米处松开 W 停不下来：${s.v.toFixed(1)} m/s`);
    }
  });

  test('雪檐、落冰、冰崩都会触发，滑过的轨迹都记下来', async () => {
    const w = await SKI.World.create(globalThis.TERRAIN);
    for (const id of [1, 3, 4]) {
      const lv = SKI.LEVELS.find(l => l.id === id), s = new SKI.Sim(w, SKI.buildCourse(w, lv), gearAt(EXPECT[id])), hit = new Set(); s.start();
      while (s.phase !== 'done' && s.phase !== 'fail' && s.time < 400) { s.step(SKI.STEP, SKI.bot(s, [], 1)); for (const e of s.events) if (e.t === 'act' || e.k === 'cornice' || e.k === 'ice' || e.k === 'blast') hit.add(e.k); s.events.length = 0; }
      const n = (SKI.ROUTES[lv.route].acts || []).filter(a => a.s > lv.s0 + 25 && a.s < lv.s1 - 60).length;
      assert.ok(n > 0, `第 ${id} 关没有机关`); assert.ok(hit.size > 0, `第 ${id} 关 ${n} 处机关一处也没触发`);
      assert.ok(s.path.length / 6 > s.time * 3, `第 ${id} 关轨迹太稀`); assert.ok(s.path.every(Number.isFinite));
    }
  });

  test('自己画的线：量得准，不能抄近路，存得住', async () => {
    const w = await SKI.World.create(globalThis.TERRAIN), R = SKI.getRoute(w, 'S'), P = [60, 500, 900, 1500, 1900].map(q => { const p = R.point(q, 0); return [p.x, p.z]; }), L = new SKI.Line(w, P);
    assert.ok(L.drop > 500 && L.drop < 1300, '落差 ' + L.drop); assert.ok(L.length > 1500 && L.length < 2300, '长度 ' + L.length); assert.equal(L.key(), new SKI.Line(w, P).key()); assert.notEqual(L.key(), new SKI.Line(w, P.slice().reverse()).key());
    const a = new SKI.LineRun(L); for (let i = 0; i < L.n; i++) a.update({ x: L.x[i] + 3, z: L.z[i], v: 10, time: i * .3 }, .3); assert.ok(a.done, '沿着线滑却没到终点');
    const b = new SKI.LineRun(L); for (const i of [0, L.n - 1]) b.update({ x: L.x[i], z: L.z[i], v: 1, time: i }, .1); assert.ok(!b.done, '直接跳到终点也算滑完了');
    const st = store(), Q = new SKI.Progress(st); Q.S.lines.push({ name: '试', pts: P }); Q.save(); assert.deepEqual(new SKI.Progress(st).S.lines[0].pts.map(p => p.map(Math.round)), P.map(p => p.map(Math.round)));
  });

  test('37 个成就各有各的图标', () => {
    assert.equal(SKI.ACHIEVEMENTS.length, 37); const all = SKI.ACHIEVEMENTS.map(a => SKI.icon(a.id, 1, 64).replaceAll(a.id, ''));
    all.forEach((q, i) => assert.match(q, /<svg/, SKI.ACHIEVEMENTS[i].name)); assert.equal(new Set(all).size, 37, '有两个图标是一样的');
  });

  test('九种语言：界面上每一句都有译文', () => {
    const fs = require('node:fs'), HAN = /[\u4e00-\u9fff]/, keys = new Set();
    for (const f of fs.readdirSync(dir)) if (f.endsWith('.js') && !/terrain-data|towers-data|people-data/.test(f)) for (const m of fs.readFileSync(dir + f, 'utf8').matchAll(/(?:\$t|\btr|SKI\.t)\(\s*'((?:[^'\\]|\\.)*)'/g)) { const k = m[1].replace(/\\'/g, "'").replace(/\\n/g, '\n'); if (HAN.test(k)) keys.add(k); }
    // 当参数传进去的句子：板型、动作、装备说明、落脚点、和朋友比时的报错
    const src = f => fs.readFileSync(dir + f + '.js', 'utf8'); for (const f of ['share', 'live', 'duo', 'craft']) for (const m of src(f).replace(/\/\/.*$/gm, '').matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) if (HAN.test(m[1])) keys.add(m[1]); for (const m of src('main').match(/DROPS = (\[\[.*?\]\]);/)[1].matchAll(/'([^']*)'/g)) if (HAN.test(m[1])) keys.add(m[1]);
    for (const c of SKI.CUTS) keys.add(c.name).add(c.text); for (const T of [SKI.STYLE, SKI.STYLE_B]) for (const k in T) if (HAN.test(T[k][0])) keys.add(T[k][0]); for (const g of SKI.GEAR) for (const r of [0, 1]) for (const q of SKI.gains(g.id, gearAt(2, r))) if (HAN.test(q[0])) keys.add(q[0]);
    assert.ok(keys.size > 250, '只找到 ' + keys.size + ' 句');
    const put = o => { if (typeof o === 'string') { if (HAN.test(o)) keys.add(o); } else if (o && typeof o === 'object') for (const k in o) if (k !== 'sections') put(o[k]); };
    [SKI.WX_TEXT, SKI.LEVELS, SKI.PLACES, SKI.RELICS, SKI.GEAR, SKI.SIGHTS, SKI.ACHIEVEMENTS].forEach(put); for (const k in SKI.ROUTES) { put(SKI.ROUTES[k].name); }
    const ph = q => (q.match(/\{\w\}/g) || []).sort().join('');
    for (const [l, name] of SKI.LANGS) { assert.ok(SKI.title(l).includes('<svg'), name); if (l === 'zh') continue; require(dir + 'lang/' + l + '.js'); const D = SKI.DICTS[l], miss = [...keys].filter(k => !D[k]); assert.deepEqual(miss.slice(0, 6), [], `${name}缺 ${miss.length} 句`); for (const k of keys) assert.equal(ph(D[k]), ph(k), `${name}：${k}`); }
  });

  test('类里没有变量把同名方法盖掉', () => {   // 出过一次：this.wake = 0 盖掉 wake()，结算页去装备页就回不来
    const fs = require('node:fs'), bad = [];
    for (const f of fs.readdirSync(dir)) if (f.endsWith('.js') && !/terrain-data|towers-data|people-data/.test(f)) for (const b of fs.readFileSync(dir + f, 'utf8').split(/\n  class /).slice(1)) for (const m of b.matchAll(/^    (?:async )?([a-zA-Z_]\w*)\([^)]*\) \{/gm)) if (m[1] !== 'constructor' && new RegExp('this\\.' + m[1] + ' *(=(?!=)|\\+=|-=)').test(b)) bad.push(`${f} ${m[1]}`);
    assert.deepEqual(bad, []);
  });

  test('成绩影子永远是半透明的，贴着镜头时不画', () => {   // 出过一次：透明度 0 被当成“不是影子”，重滑一关时镜头被实心身体挡死
    const fs = require('node:fs'); assert.match(fs.readFileSync(dir + 'shaders.js', 'utf8'), /if\(uGhost>0\.\)/); assert.match(fs.readFileSync(dir + 'render.js', 'utf8'), /if \(G\.a > \.004\)/);
  });

  test('和以前的自己比：幻影先在前面，到终点时一秒不差', async () => {
    const w = await SKI.World.create(globalThis.TERRAIN), lv = SKI.level(3), c = SKI.buildCourse(w, lv), s = new SKI.Sim(w, c, gearAt(1)); s.start(); while (s.phase === 'run' || s.phase === 'crash') { s.step(SKI.STEP, SKI.bot(s, [], 1)); s.events.length = 0; if (s.time > 400) break; }
    assert.equal(s.phase, 'done'); const G = SKI.unpackGhost(JSON.parse(JSON.stringify(SKI.packGhost(s.ghost)))), T = s.time, o = {}; let m = 0;
    assert.equal(G.length, s.ghost.length); for (let i = 0; i < G.length; i += 7) assert.ok(Math.hypot(G[i][0] - s.ghost[i][0], G[i][2] - s.ghost[i][2]) < .06, '存下来的位置走样了');
    const prog = G.map(p => { c.route.locate(p[0], p[2], o); return m = Math.max(m, o.s); }), R = new SKI.Rival(w, G, T, prog), P0 = R.at(0).p, d0 = Math.hypot(P0[0] - G[0][0], P0[2] - G[0][2]);
    assert.ok(d0 > 6 && d0 < 26, `出发时在前面 ${d0.toFixed(1)} 米`); assert.ok(Math.abs(R.tau(T) - T) < .06, '终点前要把先走的几秒还清');
    let last = R.tau(0); for (let t = .1; t < T + 4; t += .1) { const u = R.tau(t), q = R.at(t); assert.ok(u >= last - .05, '幻影倒退了'); assert.ok(t >= T || u >= t - .02, '半路上就吃亏了'); last = u; for (const x of [...q.p, q.yaw, q.lean, q.crouch, q.air, q.a]) assert.ok(Number.isFinite(x)); assert.ok(q.p[1] > w.height(q.p[0], q.p[2]) - .1, '幻影钻进雪里'); }
    assert.ok(R.at(T - 1.5).over === 0 && R.at(T + 1).over > .5, '到终点的时刻不对');
  });

  test('三个以前的自己：第一次、上一次、最快，老存档也能用', () => {
    const g = SKI.packGhost([[1, 2, 3, .5], [4, 5, 6, .6, 1.5, 2]]), P = new SKI.Progress(null), q = P.S.levels[1] = { time: 60, ghost: [5, 10, 15, 25, 15, 15, 15, 5], land: 1 }, r = t => ({ level: SKI.LEVELS[0], finished: true, time: t });
    assert.deepEqual(SKI.unpackGhost(q.ghost).map(p => p.slice(0, 4)), [[1, 2, 3, .5], [4, 5, 6, .6]]); assert.deepEqual(SKI.unpackGhost(g)[1], [4, 5, 6, .6, 1.5, 2]);
    assert.deepEqual(SKI.selves(q).map(e => e.id), ['best']); assert.equal(SKI.pickSelf(q, 'first').id, 'best'); assert.equal(SKI.pickSelf(q, 'off'), null); assert.equal(SKI.pickSelf({}, 'best'), null);
    SKI.keepSelf(q, 70, g); assert.equal(q.first.t, 60); assert.equal(q.last.t, 70); assert.deepEqual(SKI.selves(q).map(e => e.id), ['best', 'last']);
    SKI.keepSelf(q, 50, g); q.time = 50; q.ghost = g; assert.deepEqual(SKI.selves(q).map(e => e.id + e.t), ['best50', 'first60']); assert.equal(SKI.pickSelf(q, 'last').id, 'best');
    const old = new SKI.Progress(null); assert.equal(old.S.set.rival, 'best'); assert.ok(!('ghost' in old.S.set));
  });
}
