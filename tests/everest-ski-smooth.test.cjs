// 《夜下珠峰》不卡、不抖、不断音：画面姿势、画质选档、地形分帧、后台算素材。
// node --test tests/everest-ski-smooth.test.cjs（不开浏览器，十几秒）
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, '../everest-ski/js/');
for (const f of ['core', 'terrain-data', 'towers-data', 'data', 'weather', 'physics', 'models', 'shaders', 'render', 'sound', 'music']) require(dir + f + '.js');
const SKI = globalThis.SKI, src = f => fs.readFileSync(dir + f + '.js', 'utf8');
let W; const world = () => (W = W || SKI.World.create(globalThis.TERRAIN));
const sim = (w, id, ride) => { const c = SKI.buildCourse(w, SKI.level(id)), s = new SKI.Sim(w, c, Object.assign(Object.fromEntries(SKI.GEAR.map(g => [g.id, 4])), { ride: ride || 0, cut: 0 })); s.start(); return s; };
const at = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * p)] || 0;

test('高刷新率屏幕上，人不会上下抽：每一帧的高低变化是顺的', async () => {
  const w = await world();
  for (const [id, hz] of [[20, 240], [17, 60], [4, 144]]) {
    const s = sim(w, id), dt = 1 / hz, acc = [], turn = []; let H = [], flips = 0, pg = true, T = 0;
    for (let i = 0; i < 45 * hz && s.phase !== 'done'; i++) {
      s.hide(); const b = SKI.bot(s, [], 1); s.advance(dt, b); s.show(dt); s.events.length = 0; if (s.phase !== 'run') { H = []; continue; }
      H.push([s.y, s.nx, s.ny, s.nz]); if (H.length > 3) H.shift(); if (H.length < 3 || s.v < 8) continue; T += dt; if (s.grounded !== pg) { flips++; pg = s.grounded; }
      const [A, B, C] = H; acc.push(Math.abs(C[0] - 2 * B[0] + A[0]) / dt / dt / 9.8); turn.push(Math.acos(Math.min(1, B[1] * C[1] + B[2] * C[2] + B[3] * C[3])) * 57.3 / dt);
    }
    assert.ok(T > 15, `第 ${id} 关只滑了 ${T.toFixed(0)} 秒`); assert.ok(at(acc, .95) < 2.2, `第 ${id} 关 ${hz} 赫兹：高低突变 ${at(acc, .95).toFixed(1)}g`); assert.ok(at(turn, .95) < 60, `第 ${id} 关脚下坡向一秒转 ${at(turn, .95).toFixed(0)}°`); assert.ok(flips / T < 1.2, `第 ${id} 关一秒离地落地 ${(flips / T).toFixed(1)} 回`);
  }
});

test('冲过粗糙的陡坡，不会一秒里离地落地十几次', async () => {
  const w = await world();
  for (const id of [20, 13]) { const s = sim(w, id); let worst = 0, win = []; for (let i = 0; i < 70 * 120 && s.phase !== 'done'; i++) { const g = s.grounded; s.step(SKI.STEP, SKI.bot(s, [], 1)); s.events.length = 0; win.push(s.grounded !== g ? 1 : 0); if (win.length > 120) win.shift(); worst = Math.max(worst, win.reduce((a, b) => a + b, 0)); } assert.ok(worst <= 9, `第 ${id} 关有一秒离地落地 ${worst} 次`); }
});

test('画面用的姿势不改变物理：看一帧、不看一帧，滑出来一模一样', async () => {
  const w = await world(), run = see => { const s = sim(w, 4), dt = 1 / 97; for (let i = 0; i < 97 * 14; i++) { if (see) s.hide(); s.advance(dt, { go: true, turn: i % 200 < 60 ? 1 : i % 200 > 140 ? -1 : 0, keys: 1, jump: i % 300 < 20 }); if (see) s.show(dt); s.events.length = 0; } if (see) s.hide(); return [s.x, s.y, s.z, s.yaw, s.v, s.time]; };
  const a = run(false), b = run(true); a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-6, `第 ${i} 个量差了 ${v - b[i]}`));
  const s = sim(w, 4); for (let i = 0; i < 200; i++) { s.hide(); s.advance(1 / 60, { go: true }); s.show(1 / 60); } s.recall(); const p = [s.x, s.z]; s.hide(); assert.deepEqual([s.x, s.z], p, '按 R 换了地方，不能又被拉回去'); assert.equal(s.grounded, true);
});

test('陷在坑里或顶着崖壁按住 W：三秒多以后提醒按 R，正常滑不会乱提醒', async () => {
  const w = await world(), s = sim(w, 4), ev = []; for (let i = 0; i < 60 * 6; i++) { const x = s.x, z = s.z; s.watch(1 / 60, { go: true }); s.went = true; s.x = x; s.z = z; } ev.push(...s.events.splice(0)); assert.equal(ev.filter(e => e.t === 'stuck').length, 1);
  const q = sim(w, 3); let n = 0; for (let i = 0; i < 60 * 40 && q.phase !== 'done'; i++) { q.advance(1 / 60, SKI.bot(q, [], 1)); n += q.events.splice(0).filter(e => e.t === 'stuck').length; } assert.equal(n, 0);
});

test('画质：看显卡名字起步，太慢时最多两步到位，屏幕小的时候不跳空档', () => {
  const S = SKI.STEPS, k = SKI.startStep; for (const n of ['ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 Laptop GPU Direct3D11', 'AMD Radeon RX 6600', 'ANGLE (Intel, Intel(R) Arc(TM) B580 Graphics', 'Apple M2']) assert.equal(k(n), 0, n); for (const n of ['ANGLE (Intel, Intel(R) Graphics (0x00007D67) Direct3D11 vs_5_0', 'AMD Radeon(TM) 780M Graphics', 'Intel(R) Iris(R) Xe Graphics']) assert.equal(S[k(n)][0], 'low', n); assert.ok(k('') > 0 && k('') < 5);
  for (let i = 1; i < S.length; i++) { assert.ok(S[i][1] < S[i - 1][1] && S[i][2] <= S[i - 1][2]); assert.ok(S[i][2] >= S[i][1]); }
  { const a = SKI.slower(0, 170, 4.1), b = SKI.slower(a, 60, 4.1); assert.ok(a >= 4 && b >= 6, `慢了十倍要两步到位，不能一档一档试：0→${a}→${b}`); } assert.equal(SKI.slower(2, 14, 4.1), 3); assert.equal(SKI.quicker(3, 1.6, 4.1), 0, '独显凉下来后要一次升回最高'); assert.equal(SKI.quicker(6, 6.2, 4.1), 5, '余量不多时只升一档'); for (let lv = 1; lv < S.length; lv++) for (const ms of [.8, 2, 4, 6.4]) { const n = SKI.quicker(lv, ms, 4.1); assert.ok(n >= 0 && n < lv); } for (let lv = 0; lv < S.length - 1; lv++) for (const px of [1, 2.07, 4.1]) for (const ms of [13, 20, 40, 200]) { const n = SKI.slower(lv, ms, px); assert.ok(n > lv && n < S.length); assert.ok(n === S.length - 1 || Math.min(S[n][1], px) < Math.min(S[lv][1], px) * .97, `从 ${lv} 档到 ${n} 档，在 ${px} 百万像素的屏上等于没变`); }
  assert.deepEqual(Object.keys(SKI.FIXED), ['high', 'mid', 'low']); for (const q in SKI.FIXED) assert.equal(S[SKI.FIXED[q]][0], q); assert.ok(SKI.QUALITY.low.lite && !SKI.QUALITY.high.lite);
});

test('雪面着色器：分支里只用带梯度的取样，不然 Windows 上等于没跳过', () => {
  const s = src('shaders'), part = (a, b) => { const i = s.indexOf(a); assert.ok(i >= 0, a); return s.slice(i, s.indexOf(b, i + a.length)); }, plain = /(?<![A-Za-z])texture\(/g;
  for (const n of ['SHADE', 'ICE', 'ROCK']) assert.equal((part(`const ${n} = \``, '`;').match(plain) || []).length, 0, n); assert.equal((part('S.terrainFS', '\n  S.').match(plain) || []).length, 3, '只有最外层的三次可以用普通取样'); assert.ok(s.split('#ifdef LITE').length > 4);
});

test('镜头跳远时地形分几帧补：每帧都有完整的底，补完和一口气算的一样', async () => {
  const w = await world(), mk = () => { const o = Object.create(SKI.Renderer.prototype); o.w = w; o.gl = { UNSIGNED_BYTE: 1 }; o.upload = () => { }; o.lv = Array.from({ length: 12 }, (_, n) => ({ n, sp: .5 * 2 ** n, gx: null, gz: 0, ok: 0, row: null, skip: false, H: new Float32Array(65536), N: new Float32Array(65536 * 4), S: new Uint8Array(65536 * 4) })); return o; };
  const A = mk(), B = mk(), y = (x, z) => [x, w.height(x, z) + 1.6, z], p0 = y(-300, 900), p1 = y(-700, 1500); A.updateTerrain(p0); assert.equal(A.low, 0); assert.ok(A.lv.every(l => l.ok === 2));
  A.updateTerrain(p1); assert.ok(A.low > 0 && A.low < 9, '远处的几级马上就能用'); let n = 0, last = A.low; while (A.low && n++ < 400) { A.updateTerrain([p1[0] + n * .05, p1[1], p1[2]]); assert.ok(A.low <= last); last = A.low; } assert.equal(A.low, 0);
  const e = [p1[0] + n * .05, p1[1], p1[2]]; B.updateTerrain(e); A.updateTerrain(e); for (let i = 0; i < 12; i++) { const a = A.lv[i], b = B.lv[i]; assert.equal(a.gx, b.gx); assert.equal(a.gz, b.gz); let d = 0; for (let j = a.gz - 1; j < a.gz + 250; j += 7) for (let k = a.gx - 1; k < a.gx + 250; k += 7) { const q = (j & 255) << 8 | (k & 255); d = Math.max(d, Math.abs(a.H[q] - b.H[q]), Math.abs(a.N[q * 4] - b.N[q * 4])); } assert.ok(d < 1e-4, `第 ${i} 级差 ${d}`); }
  const hi = [e[0], w.height(e[0], e[2]) + 260, e[2]]; A.updateTerrain(hi); assert.ok(A.low >= 1 && A.lv[0].skip, '飞高了就不画最细的'); assert.ok(A.lv[6].ok === 2);
});

test('音效素材：后台线程和主线程算出来的一样，拼出来的后台程序能跑', () => {
  const vm = require('node:vm'), sr = 24000; let code = ''; const wasB = globalThis.Blob, wasW = globalThis.Worker, wasU = URL.createObjectURL; class W { constructor(u) { this.u = u; } }
  globalThis.Blob = class { constructor(a) { code = a.join(''); } }; globalThis.Worker = W; URL.createObjectURL = () => 'blob:x'; const st = globalThis.setTimeout; globalThis.setTimeout = () => 0; try { assert.ok(SKI.Snd.worker() instanceof W); } finally { globalThis.Blob = wasB; globalThis.Worker = wasW; URL.createObjectURL = wasU; globalThis.setTimeout = st; }
  const out = [], box = vm.createContext({ Float32Array, Math, console, postMessage: m => out.push(m) }); vm.runInContext('var self=globalThis;' + code, box);
  for (const [k, a] of [['tex', ['powder']], ['hit', ['crunch', 1]], ['pluck', [146.83, 40]], ['space', [.3, .2, .3, [[.02, .5]], .01]], ['ins', ['wire', 5]], ['ins', ['piano', 4]], ['ins', ['crisp', 2]]]) { out.length = 0; box.onmessage({ data: [7, k, a, sr] }); const [id, q] = out[0], p = SKI.Snd.calc(k, a, sr); assert.equal(id, 7); assert.equal(q.length, p.length, k); q.forEach((d, i) => { assert.equal(d.length, p[i].length); let e = 0; for (let j = 0; j < d.length; j += 5) e = Math.max(e, Math.abs(d[j] - p[i][j])); assert.ok(e < 1e-6, `${k} 差 ${e}`); }); }
});
