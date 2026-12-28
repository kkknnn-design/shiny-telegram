// 一局滑行的舞台：镜头、身体动作、雪痕、飞雪、天气、地物。规则在 physics.js，这里只管看得见的东西。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, sat, smooth, wrap, damp, rng, noise, toY, toAlt } = SKI, V = SKI.V, M = SKI.M, TAU = Math.PI * 2;
  const add = V.add, mul = V.mul, sub = V.sub, norm = V.norm, dot = V.dot, cross = V.cross, mix = V.mix, mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

  // 每一关一种天气：snow 飘雪粒数 drift 贴地吹雪 halo 月晕 cover 云量 mist[海拔,半厚,密度,亮度] haze 光束里的雪尘
  const WX = SKI.WEATHER = {
    1: { snow: 700, flake: .7, drift: .55, mist: [6050, 420, .00022, .5], haze: .22 },
    2: { snow: 2600, flake: .62, drift: 1, halo: 1, mist: [6300, 500, .00020, .4], haze: .5 },
    3: { snow: 300, flake: .6, drift: .35, mist: [6150, 260, .00030, .6], haze: .2 },
    4: { snow: 260, flake: .8, drift: .22, mist: [6080, 90, .0011, .9], haze: .28 },
    5: { snow: 2800, flake: 1.2, drift: .1, mist: [5480, 150, .0009, .8], haze: .42, soft: 1 },
    6: { snow: 900, flake: .8, drift: .8, mist: [6350, 300, .0003, .5], haze: .3 },
    7: { snow: 300, flake: .7, drift: .35, mist: [6400, 260, .0003, .4], haze: .25 },
    8: { snow: 9000, flake: 1.15, drift: 1.6, cover: .82, mist: [7400, 1500, .0011, 1.2], haze: 1 },
    9: { snow: 1400, flake: .8, drift: .9, mist: [6050, 260, .0005, .6], haze: .4 },
    10: { snow: 260, flake: .6, drift: .5, mist: [5950, 200, .0006, .8], haze: .22 },
    11: { snow: 420, flake: .8, drift: .5, mist: [5850, 220, .0006, .8], haze: .26 },
    12: { snow: 160, flake: .6, drift: .25, mist: [5900, 160, .0005, .6], haze: .2 },
    13: { snow: 3600, flake: 1.15, drift: .25, mist: [5600, 300, .0005, .6], haze: .36, soft: 1 },
    14: { snow: 1500, flake: .6, drift: 1.3, halo: .7, mist: [6500, 300, .0004, .5], haze: .4 },
    15: { snow: 140, flake: .6, drift: .12, mist: [5800, 140, .0009, .8], haze: .34 },
    16: { snow: 11000, flake: 1.35, drift: 1.5, cover: 1, mist: [5700, 700, .0004, 1.1], haze: .9 },
    17: { snow: 900, flake: 1.1, drift: .12, mist: [5180, 90, .0009, .8], haze: .4, soft: 1 },
    18: { snow: 320, flake: .7, drift: .4, mist: [6000, 200, .0004, .4], haze: .5 },
    19: { snow: 240, flake: .6, drift: .3, mist: [6250, 160, .0005, .7], haze: .24 },
    20: { snow: 1700, flake: .7, drift: 1.1, mist: [5500, 260, .0006, .7], haze: .34 },
    21: { snow: 700, flake: .8, drift: .1, cover: .9, mist: [5600, 700, .0004, 1], haze: .9 },
  };
  SKI.makeEnv = function (lv) {
    const x = lv.wx || WX[lv.id] || WX[1], w = lv.wind || .3;
    return {
      moonDir: SKI.azel(...lv.moon), moonCol: [.262, .288, .342].map(v => v * smooth(-3, 4, lv.moon[1])), amb: lv.dark ? [.34, .36, .42] : 0, lst: lv.lst, cloud: toY(lv.cloud), wind: w, wd: [.96, .28], dawn: lv.sky, day: 0, cover: x.cover || 0, halo: x.halo || 0, haze: x.haze || .25,
      snow: x.snow, flake: x.flake, snowW: x.soft ? [.7, -.95, .25] : [w * 9.5, -.9, w * 2.8], fog: [1 / (lv.storm ? 5200 : 30000), 3500], mist: [toY(x.mist[0]), x.mist[1] * SKI.VX, x.mist[2], x.mist[3]], milk: 1, ecl: [0, 0, 1, 0],
    };
  };

  // 沿 +Y 的一段肢体：从 a 到 b，半径 r
  const limbY = (a, b, r, hint) => { const y0 = sub(b, a), l = V.len(y0) || 1e-4, Y = mul(y0, 1 / l); let Z = sub(hint, mul(Y, dot(hint, Y))); Z = V.len(Z) < .02 ? [0, 0, 1] : norm(Z); const X = cross(Y, Z); return tint(M.basis(X, Y, Z, a, [r, l, r])); };
  const tint = (m, r, g_, b, k) => { m[3] = r === undefined ? 1 : r; m[7] = g_ === undefined ? 1 : g_; m[11] = b === undefined ? 1 : b; m[15] = k === undefined ? 1 : k; return m; };
  const elbow = (a, c, l1, l2, hint) => { const d = sub(c, a), l = clamp(V.len(d), .05, (l1 + l2) * .995), n = norm(d), x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); let u = sub(hint, mul(n, dot(hint, n))); u = norm(u); return add(a, add(mul(n, x), mul(u, h))); };
  // 弹簧：手、身体高度都靠它，动作才有惯性
  class Spring { constructor(x, k, c) { this.x = x.slice ? x.slice() : [x]; this.v = this.x.map(() => 0); this.k = k; this.c = c; } to(t, dt) { const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n; for (let q = 0; q < n; q++) for (let i = 0; i < this.x.length; i++) { this.v[i] += ((t[i] - this.x[i]) * this.k - this.v[i] * this.c) * h; this.x[i] += this.v[i] * h; } return this.x; } }

  // ---------- 粒子池 ----------
  class Pool {
    constructor(n) { this.n = n; this.a = Array.from({ length: n }, () => ({ t: 1, life: 0 })); this.i = 0; }
    add(o) { const p = this.a[this.i]; this.i = (this.i + 1) % this.n; Object.assign(p, o); p.t = 0; return p; }
    clear() { for (const p of this.a) { p.t = 1; p.life = 0; } }
  }

  class Stage {
    constructor(R, world) {
      this.R = R; this.w = world; this.time = 0; this.opt = { shake: 1, fov: 0, goggle: 1, blur: 1 }; this.grains = new Pool(4200); this.puffs = new Pool(520); this.drift = new Pool(110); this.chunks = new Pool(120); this.lampOn = true; this.lamp = 1; this.rnd = rng(5);
      this.o = {}; this.gearKey = ''; this.fxs = []; this.gates = []; R.cam = R.cam || [0, 0, 0];
    }
    setGear(lv) {
      const k = JSON.stringify(lv); if (k === this.gearKey) return; this.gearKey = k; const G = SKI.buildGear(lv), B = SKI.bodyMeshes(SKI.SUITS[(lv && lv.suit) || 0], (lv && lv.suit) || 0); for (const n in B) this.R.addMesh('me_' + n, B[n]); for (const n of lv && lv.ride ? ['board', 'sboot', 'gloR', 'gloL', 'griR', 'griL'] : ['ski', 'boot', 'pole', 'handR', 'handL']) this.R.addMesh('me_' + n, G[n]); for (const n of ['trig', 'bag']) this.R.addMesh('me_' + n, G[n]); this.R.decks((lv && lv.ski) || 0, (lv && lv.board) || 0); this.board = !!(lv && lv.ride);
    }
    load(level, lv, had) {
      this.level = level; this.setGear(lv); this.course = SKI.buildCourse(this.w, level); this.routes0 = this.w.routes; this.sim = new SKI.Sim(this.w, this.course, lv); this.sim.had = had || {};
      this.E = SKI.makeEnv(level); this.baseMoon = this.E.moonCol.slice(); this.R.setSky(this.E); this.skyAt = this.E.dawn; this.R.resetTerrain(); this.R.resetTracks();
      this.items = this.course.objects.map(q => this.item(q)).filter(Boolean); this.lamps = this.course.objects.filter(q => q.type === 'lantern'); this.falling = this.course.objects.filter(q => q.fall); this.gates = this.course.objects.filter(q => q.gate !== undefined); this.wob = new Map(); this.prints = this.makePrints();
      this.reset();
      { const s = this.sim, f = s.yaw, H = a => this.w.height(s.x + Math.sin(f + a) * 450, s.z - Math.cos(f + a) * 450), e = level.id === 1 || H(1.4) < H(-1.4) ? 1 : -1; this.gaze = level.R || level.guide ? null : { t: 0, a: e * (level.id === 1 ? 1.75 : .95), p: -.05 }; }
      if (SKI.Life) this.life = new SKI.Life(this);
      return this;
    }
    // 自己画的线：每隔一段左右交替插一根带荧光棒的竹竿，终点两根
    setLine(L) {
      const o = this.marks = []; if (!L || L.n < 2) return; const put = (i, d, c, big, den) => { const y = L.yaw(i), x = L.x[i] + Math.cos(y) * d, z = L.z[i] + Math.sin(y) * d, h = this.w.height(x, z), m = M.yaw(y + d, [x, h, z], big ? 1.7 : 1); tint(m, .55, .2, .1, 1); m[3] = 1; m[7] = .55; m[11] = .2; m[15] = 1; o.push({ x, y: h + (big ? 1.65 : .95), z, m, c, big, den: den || 0 }); };
      const e = L.n - 1; for (let i = 9, k = 0; i < e - 6; i += 9, k++) { const m = k % 2 ? 6.5 : -6.5; put(i, m, [1.25, .40, .07], 0, k % 4 < 2 ? .5 : 1); put(i, -m, [1.25, .40, .07], 0, 2); if (i + 5 < e - 6) put(i + 5, m, [1.25, .40, .07], 0, 4); } for (const d of [-7, 7]) put(e, d, [.10, .62, 1.5], 1);
    }
    plantFlag(p) { if (!p) { this.flag = null; return; } const y = this.w.height(p.x, p.z), m = M.yaw((p.yaw || 0) + 1.2, [p.x, y, p.z], 1.35); m[3] = 1; m[7] = .55; m[11] = .2; m[15] = 1; this.flag = { x: p.x, y: y + 1.3, z: p.z, m }; }
    // 去营地转了一圈再回来：地形、天空换回这一关的
    revive() { this.w.routes = this.routes0; this.R.setSky(this.E); this.skyAt = this.E.dawn; this.R.resetTerrain(); this.R.resetTracks(); }
    // 重来一次：地形、天空不用重建
    retry(lv, had) { this.sim = new SKI.Sim(this.w, this.course, lv); this.sim.had = had || {}; this.setGear(lv); this.R.resetTracks(); this.reset(); if (SKI.Life) this.life = new SKI.Life(this); }
    reset() {
      const s = this.sim; this.grains.clear(); this.puffs.clear(); this.drift.clear(); this.chunks.clear(); this.fxs.length = 0; if (this.clear0 === undefined || this.clearOf !== this.E) { this.clearOf = this.E; this.clear0 = this.E.fog[0]; this.snow0 = this.E.snow; this.mist0 = this.E.mist[3]; this.driftK = undefined; this.visM = 0; } this.fog0 = this.clear0; this.haze0 = this.E.haze; this.blind = 0; this.cam = null; this.view = null; this.lampDir = null;
      this.n = [s.nx, s.ny, s.nz]; this.sp = .3; this.free = [0, 0]; this.pitchOff = 0; this.splat = 0; this.splatS = 0; this.hit = 0; this.fade = 1; this.shake = 0; this.kick = 0; this.delta = .5; this.fovK = 0; this.roll = 0; this.plant = [null, null]; this.lastSteer = 0; this.out = []; this.breath = 0; this.breathP = 0; this.snowOn = .15; this.lastFeet = null; this.quake = 0; this.wake = 0; this.sheets = [];
      this.eye = new Spring([1.3], 90, 13); this.hands = [new Spring([-.34, -.38, -.60], 110, 15), new Spring([.34, -.38, -.60], 110, 15)]; this.poles = [new Spring([-.06, -.78, .62], 120, 15), new Spring([.06, -.78, .62], 120, 15)];
    }
    // ---------- 静态地物 ----------
    item(q) {
      const t = q.type; if (!q.sunk && (t === 'climber' || t === 'sitter' || t === 'stander')) { q.sunk = 1; if (t === 'sitter') q.y += clamp(this.w.height(q.x + Math.sin(q.yaw) * .42, q.z - Math.cos(q.yaw) * .42) - q.y, -.24, .24); q.who = SKI.People.who(q); q.y -= t === 'sitter' ? .022 : .038; }   // 脚踩进雪里，不浮着
      const y = M.yaw(q.yaw, [q.x, q.y, q.z], q.sc3 || q.scale), S = this.w, ph = (q.id * .37) % 1; let n = t, sh = 1, far = 1500;
      if (t === 'rock' || t === 'serac' || t === 'arch' || t === 'icewall') { n = q.spire ? 'spire' + (q.solo ? 7 + q.id % 3 : q.id % 7) : t + q.id % { rock: 4, serac: 5, arch: 2, icewall: 3 }[t]; y[3] = q.scale; y[7] = ph; y[11] = 1; y[15] = 1; if (q.fall) return null; if (t === 'rock') { y[13] -= q.scale * .18; } far = q.scale > 1.5 ? 2600 : 900; }
      else if (t === 'tent') { const c = [[.85, .42, .05], [.80, .20, .06], [.72, .58, .12], [.16, .36, .52]][q.tint]; this.flatten(q, y, 1.6); tint(y, c[0], c[1], c[2], q.lit ? 1 : .0); }
      else if (t === 'climber' || t === 'sitter' || t === 'stander' || t === 'fire' || t === 'lantern' || t === 'relic' || t === 'junk' || t === 'o2' || t === 'batt') return { q, dyn: 1, n, rec: tint(y), far: t === 'lantern' ? 260 : 420 };
      else if (t === 'flagline') { const b = M.yaw(q.yaw, [q.x, q.y + (q.tie ? 1.0 : q.lift), q.z], [q.span, 1, 1]); return { q, n, rec: tint(b), sh, far: 700 }; }
      else if (t === 'ladder') { const c = Math.cos(q.yaw), s = Math.sin(q.yaw), f = [s * Math.cos(q.pitch), Math.sin(q.pitch), -c * Math.cos(q.pitch)], r = [c, 0, s], u = cross(r, f); const b = M.basis(r, u, mul(f, -1), [q.x, q.y, q.z], [1, 1, q.len / 5]); return { q, n, rec: tint(b), sh, far: 400 }; }
      else if (t === 'wand') { this.lean(q, y, .06); y[3] = 1; y[7] = .55; y[11] = .2; y[15] = 1; far = 420; }
      else tint(y);
      return { q, n, rec: y, sh, far };
    }
    flatten(q, m, r) { // 帐篷顺着地面稍微倾斜
      const h = (x, z) => this.w.height(q.x + x, q.z + z), a = (h(r, 0) - h(-r, 0)) / (2 * r), b = (h(0, r) - h(0, -r)) / (2 * r), n = norm([-clamp(a, -.35, .35), 1, -clamp(b, -.35, .35)]), f0 = [Math.sin(q.yaw), 0, -Math.cos(q.yaw)], rr = norm(cross(f0, n)), f = cross(n, rr), B = M.basis(rr, n, mul(f, -1), [q.x, q.y - .05, q.z], [q.scale, q.scale, q.scale]); for (let i = 0; i < 16; i++) m[i] = B[i];
    }
    lean(q, m, k) { m[4] += (this.rnd() - .5) * k * 2; m[6] += (this.rnd() - .5) * k * 2; }
    // 本来就在雪上的脚印：营地之间、人走过的地方；还有动物的
    makePrints() {
      const B = {}, put = (x, z, a, k, s, d) => { const key = `${Math.floor(x / 8)},${Math.floor(z / 8)}`; (B[key] = B[key] || []).push([x, z, Math.sin(a), -Math.cos(a), k, s, d]); }, c = this.course, r = rng(c.level.seed * 31 + 7), R = c.route; this.putPrint = put;
      const trail = (a, b, off, wob, dir) => { let side = 1; for (let s = a; s < b; s += .68 + r() * .1) { const d = off(s) + Math.sin(s * .07) * wob + Math.sin(s * .023 + 2) * wob * 1.6, p = R.point(s, d + side * .13); put(p.x, p.z, p.yaw + (dir < 0 ? Math.PI : 0) + (r() - .5) * .2, 1, 1, .75 + r() * .25); side = -side; } };
      if (c.level.route === 'S') { for (const [a, b] of [[c.s0 - 60, Math.min(c.s1, c.s0 + 500)], [7000, 7600], [8450, 9700], [9900, 10680], [4560, 4900], [1840, 2010]]) if (b > c.s0 - 100 && a < c.s1 + 200) trail(Math.max(a, 2), b, s => (s > 8000 ? (s > 9850 ? 1 : -1) * (R.at(R.hw, s) * 1.12 + 3.6) : R.at(R.hw, s) * .55), .8, -1); }
      for (const q of c.objects) if (q.type === 'tent' && q.lit || q.type === 'stander') for (let i = 0; i < 14; i++) { const a = r() * TAU, d = 1.6 + r() * 3.4; put(q.x + Math.cos(a) * d, q.z + Math.sin(a) * d, r() * TAU, 1, 1, .6 + r() * .3); }
      for (const q of c.objects) { const st = q.type === 'stander', cl = q.type === 'climber'; if (st || cl || q.type === 'sitter') for (const s of [-1, 1]) { const F = SKI.People.FEET[SKI.People.who(q)][s < 0 ? 0 : 1], X = F[0] * q.scale, Z = F[1] * q.scale, co = Math.cos(q.yaw), si = Math.sin(q.yaw); put(q.x + X * co - Z * si, q.z + X * si + Z * co, q.yaw, 1, 1.32, 1); } }   // 站着的人踩出来的雪窝
      return B;
    }
    decals(x0, z0, size, far) { if (far) return; const n = size / 8; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const l = this.prints[`${Math.floor(x0 / 8 + i)},${Math.floor(z0 / 8 + j)}`]; if (l) for (const [x, z, dx, dz, k, s, d] of l) this.R.stamp(x, z, dx, dz, (k === 2 ? .062 : .078) * s, (k === 2 ? .068 : .165) * s, d, .35, k, .6, 0); } }

    // ---------- 每帧推进 ----------
    update(dt, inp) {
      const s = this.sim; this.time += dt; this.dt = dt; this.out.length = 0;
      if (inp.dx || inp.dy) { const f = inp.free || s.phase === 'done' || s.phase === 'ready'; if (f && s.phase !== 'ready') { this.free[0] = clamp(this.free[0] + inp.dx, -2.6, 2.6); } else if (s.phase === 'run' || s.phase === 'ready') s.look = s.yaw + clamp(wrap(s.look + inp.dx - s.yaw), -1.25, 1.25); this.pitchOff = clamp(this.pitchOff - inp.dy, -1.15, 1.05); }
      { const k = s.grounded && s.phase === 'run' ? Math.sign(inp.turn || 0) * sat(s.keyT || 0) : 0; this.peek = damp(this.peek || 0, k * .20 * Math.min(1, inp.keys || 1), k ? 7 : 5, dt); }   // 用按键转弯时，眼睛先往弯里看
      if (this.gaze) { const G = this.gaze; if (s.phase === 'ready') { G.t += dt; this.free[0] = G.a * (1 - smooth(1.6, 9, G.t)); this.pitchOff = G.p * (1 - smooth(1.6, 9, G.t)); } else this.gaze = null; }   // 出发前先望一眼远处，再慢慢转回来
      if (!inp.free && s.phase !== 'done' && !this.gaze) { this.free[0] = damp(this.free[0], 0, 7, dt); const q = this.pitchOff; if (s.v > 4) this.pitchOff = damp(q, clamp(q, -.30, .32), 3, dt); }
      s.advance(dt, inp); this.inp = inp;
      const ev = s.events.splice(0); for (const e of ev) { this.onEvent(e); this.out.push(e); }
      this.effects(dt); if (this.life) this.life.update(dt);
      // 天色随里程慢慢变
      const L = this.level; if (L.sky1 !== undefined) { this.E.dawn = lerp(L.sky, L.sky1, sat((s.main - L.s0) / (L.s1 - L.s0))); if (Math.abs(this.E.dawn - this.skyAt) > .012) { this.skyAt = this.E.dawn; this.R.setSky(this.E); } }
      if (L.dark) { const off = s.batt === 0 || s.lampOff ? 1 : 0; this.eyes = damp(this.eyes || 0, off, off ? .45 : 2.5, dt); const k = lerp(.34, 1.25, this.eyes); this.E.amb = [k, k * 1.05, k * 1.22]; }   // 灯一灭，眼睛几秒钟里慢慢适应星光
      if (L.eclipse) { const k = L.free ? 1 : sat((s.main - L.s0) / 1500), e = smooth(0, 1, k); this.E.ecl = [lerp(2.4, .12, e), lerp(-.9, -.10, e), 2.65, smooth(.05, .35, k)]; const d = smooth(.25, .85, k); this.E.moonCol = [lerp(this.baseMoon[0], .078, d), lerp(this.baseMoon[1], .030, d), lerp(this.baseMoon[2], .020, d)]; this.E.milk = 1 + d * .9; this.ecl = d; }
      this.camera(dt); this.skier(dt); return this.out;
    }
    onEvent(e) {
      const s = this.sim;
      if (e.t === 'land') { this.eye.v[0] -= 1.2 + e.hit * .30; this.burst(e.hit); if (e.hit > 6) this.splash(.55); this.shake = Math.max(this.shake, e.hit * .05); }
      else if (e.t === 'bump') { this.eye.v[0] -= e.v * .4; this.shake = Math.max(this.shake, .15 + e.v * .05); }
      else if (e.t === 'pop') { this.eye.v[0] += 2.4; }
      else if (e.t === 'switch') this.free[0] = wrap(this.free[0] + Math.PI);   // 反脚落地：板掉了个头，头还没转过来
      else if (e.t === 'airbag') { this.quake = 1; this.shake = 1.5; this.splash(1); this.hit = .35; }
      else if (e.t === 'crash') { this.splash(1); this.hit = e.why === 'crevasse' ? .2 : .9; this.shake = 1.2; this.burst(12); this.crashDir = Math.sin(this.time * 13) > 0 ? 1 : -1; this.snowOn = 1; }
      else if (e.t === 'rope') { this.fade = .85; this.cam = null; this.lastFeet = null; this.shake = .7; this.eye.x[0] = 1.0; } else if (e.t === 'respawn') { this.fade = 1; this.cam = null; this.lastFeet = null; this.eye.x[0] = 1.2; }
      else if (e.t === 'pole') this.wob.set(e.id, 1);
      else if (e.t === 'finish') { if (this.sim.ava && this.life) this.life.mark('avalanche'); } else if (e.t === 'thud') { const q = this.course.objects[e.id]; if (e.near < 70 && this.life) this.life.mark('serac', [q.x, q.y + 3, q.z]); this.collapse(q); this.quake = Math.max(this.quake, sat(1.4 - e.near / 60)); }
      else if (e.t === 'avalanche') this.quake = 1;
      else if (e.t === 'act') this.quake = Math.max(this.quake, { cornice: .7, ice: .35, blast: 1 }[e.k]); else if (e.t === 'blast') { this.splash(.9); this.shake = 1.4; }
    }
    splash(k) { if (this.splat < .25) this.splatS = Math.random(); this.splat = Math.max(this.splat, k); }
    collapse(q) { const m = -q.fall.m, r = q.R.point(q.rs, q.d + m * q.fall.len * .5); for (let i = 0; i < 46; i++) { const t = Math.random(), p = q.R.point(q.rs + (Math.random() - .5) * 5, q.d + m * q.fall.len * t); this.puff([p.x, q.y + .4 + Math.random(), p.z], [(Math.random() - .5) * 9, 1 + Math.random() * 4, (Math.random() - .5) * 9], 2.4 + Math.random() * 1.6, 1.2, 4.6, .34); } for (let i = 0; i < 160; i++) { const a = Math.random() * TAU, u = 3 + Math.random() * 8; this.grain([r.x, q.y + .6, r.z], [Math.cos(a) * u, 2 + Math.random() * 7, Math.sin(a) * u], 1.4, .03 + Math.random() * .05); } }
    grain(p, v, life, size, a) { this.grains.add({ x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], life, size, a: a || 1 }); }
    puff(p, v, life, s0, s1, a, c, soft) { this.puffs.add({ x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], life, s0, s1, a, r: Math.random() * 6.3, c: c || null, soft: soft || 0, w: (Math.random() - .5) * .9 }); }

    // ---------- 会动的山：断裂的雪檐、滚下来的冰、雪崩的气浪 ----------
    actFx(dt) {
      const s = this.sim, R0 = this.R;
      for (const a of s.acts) {
        if (a.k !== 'cornice' || a.t < 0 || a.over) continue; const Q = a.R, m = a.side || -1;
        for (let q = a.c0; q < a.c; q += .32) { // 裂缝：一条往前窜的黑线，隔一段分个小岔
          const d = (a.side ? s.brink(a, q) * m : Math.sin(q * .11) * 3 + Math.sin(q * .37) * .8), A = Q.point(q, d), B = Q.point(q + .5, a.side ? s.brink(a, q + .5) * m : Math.sin((q + .5) * .11) * 3 + Math.sin((q + .5) * .37) * .8), l = Math.hypot(B.x - A.x, B.z - A.z) || 1, dx = (B.x - A.x) / l, dz = (B.z - A.z) / l;
          R0.stamp(A.x, A.z, dx, dz, .10, .34, 1, .15, 0, .6); if (Math.random() < .07) { const e = (Math.random() < .5 ? -1 : 1) * (.6 + Math.random() * .5), c = Math.cos(e), n = Math.sin(e), ux = dx * c - dz * n, uz = dx * n + dz * c, L = 1 + Math.random() * 2.4; for (let j = 0; j < L; j += .4) R0.stamp(A.x + ux * j, A.z + uz * j, ux, uz, .055 * (1 - j / L * .6), .3, .9, .1, 0, .6); }
          if (Math.random() < .10) this.puff([A.x, this.w.height(A.x, A.z) + .1, A.z], [0, 1.2, 0], .8, .1, .7, .16);
        }
        a.c0 = Math.max(a.c0, a.c);
        const f1 = Math.min(a.f, a.end); if (a.f0 === undefined) a.f0 = Math.max(a.s - 4, f1); // 断口：整块整块地掉下去
        for (; a.f0 < f1; a.f0 += .8) { const hw = Q.at(Q.hw, a.f0), in0 = a.side ? s.brink(a, a.f0) : -hw * .8; for (let i = 0; i < 2; i++) { const d = m * lerp(in0, hw * 1.25, Math.random()), p = Q.point(a.f0 + Math.random(), d), y = this.w.height(p.x, p.z), rx = Math.cos(p.yaw) * m, rz = Math.sin(p.yaw) * m, u = 2.5 + Math.random() * 4; if (Math.random() < .62) this.chunks.add({ x: p.x, y: y + .2, z: p.z, vx: rx * u + s.vx * .12, vy: .6 + Math.random() * 1.6, vz: rz * u + s.vz * .12, r: .35 + Math.random() * Math.random() * 1.5, a: Math.random() * 6, w: (Math.random() - .5) * 5, ax: Math.random() * 6.3, k: Math.random() * 5 | 0, life: 3.4 }); this.puff([p.x, y + .5, p.z], [rx * u * .6, 1.4 + Math.random() * 2.4, rz * u * .6], 2 + Math.random() * 1.4, .9, 4.4, .30); } }
      }
      for (const b of s.blocks) { if (b.t > 9) continue; if (b.land) { b.land = 0; R0.stamp(b.x, b.z, b.vx / 14, b.vz / 14, b.r * .7, b.r * .8, 1, .8, 0, .6); for (let i = 0; i < 9; i++) this.puff([b.x + (Math.random() - .5) * b.r, b.y - b.r * .4, b.z + (Math.random() - .5) * b.r], [b.vx * .35 + (Math.random() - .5) * 5, 1.4 + Math.random() * 3, b.vz * .35 + (Math.random() - .5) * 5], 1.1 + Math.random() * .7, .5, 2.2 + b.r, .26); for (let i = 0; i < 16; i++) this.grain([b.x, b.y - b.r * .5, b.z], [b.vx * .5 + (Math.random() - .5) * 8, 2 + Math.random() * 5, b.vz * .5 + (Math.random() - .5) * 8], .9, .02 + Math.random() * .04, 1.3); } else if (Math.random() < dt * 14) this.puff([b.x, b.y, b.z], [b.vx * .2, .6, b.vz * .2], 1, .4, 1.7, .14); }
      // 暴雪：四十来米外就是一片灰，快到大本营才散
      this.air2(dt); const wo = this.level.white; if (wo) { const k = this.blind = 1 - smooth(wo[1], wo[2], s.main), E = this.E; this.fog0 = Math.max(this.clear0, 2.1 * k * k / wo[0] * Math.exp(((this.cam ? this.cam[1] : s.y) - 5000) / 3500)); E.fog[0] = this.fog0; E.snow = Math.round(this.snow0 * (.06 + .94 * k)); E.mist[3] = lerp(this.mist0, .85, k); E.whiteK = k; }
      // 气浪里什么都看不见
      const w = s.white || 0; if (w > .01 || this.whiteOn) { this.whiteOn = w > .01; this.E.haze = this.haze0 + w * 2.2; this.E.fog[0] = this.fog0 + w * w * .11 * Math.exp(((this.cam ? this.cam[1] : s.y) - 5000) / 3500); if (w > .1) { const F = s.frame(); if (Math.random() < w * dt * 26) { const k = s.push < 0 ? -1 : 1, a = 4 + Math.random() * 16; this.puff([s.x + F.d[0] * a - F.r[0] * k * 12, s.y + .5 + Math.random() * 3, s.z + F.d[2] * a - F.r[2] * k * 12], [s.vx * .9 + F.r[0] * k * 26, .5, s.vz * .9 + F.r[2] * k * 26], .9, 1.6, 5, .30 * w); } const sd = s.push < 0 ? -1 : 1; for (let i = 0; i < w * 520 * dt; i++) this.grain(add([s.x, s.y, s.z], [F.d[0] * (Math.random() * 16 + 2) - F.r[0] * sd * 8, .2 + Math.random() * 5, F.d[2] * (Math.random() * 16 + 2) - F.r[2] * sd * 8]), [s.vx * .9 + F.r[0] * sd * 34, (Math.random() - .5) * 4, s.vz * .9 + F.r[2] * sd * 34], .5, .006 + Math.random() * .010, 1.5); } }
    }
    // 随机天气：风、雪、云、雾、能见度跟着滑到的地方慢慢变
    setWeather(P) { this.sim.wx = P; this.wx = P; this.wxI = 0; const E = this.E; E.snowP = [0, 0, 0]; E.flap = 0; if (P.w) this.air2(0); }
    air2(dt) {
      const E = this.E, s = this.sim, P = s.wx; if (E.snowP) { for (let i = 0; i < 3; i++) E.snowP[i] += E.snowW[i] * dt; E.flap += dt * (5 + E.wind * 5); } if (!P || !P.w) return;
      const o = SKI.weatherAt(P, s.wxU()), y = this.cam ? this.cam[1] : s.y, thick = o.vis < 4000 ? 2.1 / o.vis * Math.exp((y - 5000) / 3500) * smooth(4000, 1500, o.vis) : 0; this.wxI = o.i; this.visM = o.vis;
      E.wind = o.wind; E.cover = o.cover; E.halo = o.halo; E.flake = o.flake; E.snowW = [lerp(.5, o.wind * 9.5, smooth(.15, .5, o.wind)), -.95, lerp(.2, o.wind * 2.8, smooth(.15, .5, o.wind))]; this.driftK = o.drift; this.snow0 = E.snow = Math.round(o.snow); this.haze0 = E.haze = o.haze; E.whiteK = o.milk; if (this.mist1 === undefined || this.mistOf !== E) { this.mistOf = E; this.mist1 = E.mist[3]; } this.mist0 = E.mist[3] = lerp(this.mist1, 2.6, o.milk); this.clear0 = this.fog0 = E.fog[0] = Math.max(1 / Math.max(o.vis, 5200), thick);
    }
    drawActs(cam) {
      const s = this.sim, R = this.R, t = this.time, lump = (x, y, z, r, ax, a, k, ph) => { const m = M.mul(M.yaw(ax, [x, y, z], r), M.rx(a)), c = 1.15; m[12] -= m[4] * c; m[13] -= m[5] * c; m[14] -= m[6] * c; m[3] = r; m[7] = ph; m[11] = 1; m[15] = 1; R.add('serac' + k, m, 1); };
      for (const b of s.blocks) if (b.t < 9) lump(b.x, b.y, b.z, b.r * .62, Math.atan2(b.vx, -b.vz), -b.a, b.k, b.ax / 6.3);
      for (const p of this.chunks.a) if (p.t < p.life) lump(p.x, p.y, p.z, p.r * .5, p.ax, p.a, p.k, p.ax / 6.3);
      for (const a of s.acts) if (a.k === 'blast' && a.t >= 0 && !(a.over && !a.hit) && (!a.hit || a.t - a.hit < 9)) { // 雪墙从山壁上滚下来，越滚越高
        const Q = a.R, u = a.hit ? 1 : Math.min(1, a.t / a.wait), after = a.hit ? a.t - a.hit : 0, front = lerp(430, 10, Math.pow(u, 1.35)) - after * 26, n = 260, fade = smooth(9, 4, after);
        for (let i = 0; i < n; i++) { // 每一团都在翻：从前缘底下卷起来，往后往上长大，再散掉
          const r1 = ((i * 73) % 97) / 97, r3 = ((i * 29) % 83) / 83, w = (t * (.16 + r3 * .10) + i * .137) % 1, lob = 30 * Math.sin(r1 * 19) + 16 * Math.sin(r1 * 47 + t * .3), q = clamp(a.s + 60 + r1 * (a.len + 130), 0, Q.length - 1), d = a.side * (front + lob * u + w * lerp(70, 190, u)), p = Q.point(q, d), z0 = lerp(10, 40, w) * lerp(.7, 1.15, u) * (.7 + r3 * .6), y = this.w.height(p.x, p.z) + z0 * .3 + w * lerp(22, 62, u) * (.5 + r3), k = lerp(.62, .98, w);
          R.puff(p.x, y, p.z, z0, .78 * k, .86 * k, .98 * k, .80 * Math.sin(Math.min(1, w * 1.25 + .12) * Math.PI) * fade * smooth(0, .8, a.t), .2, i * 2.4 + t * (.10 + r3 * .12) * (i & 1 ? 1 : -1), 1, .004);
        }
      }
    }
    // ---------- 雪痕与飞雪 ----------
    effects(dt) {
      { const G = this.vw && this.vw.ghost; if (G && G.far < 170 && G.q.air < .3 && G.q.v > 4) { const q = G.q, e = Math.min(.8, Math.abs(q.lean) * 1.1 + (q.over ? .6 : .10)), n = Math.min(2, e * q.v * dt * 2.4), r = [Math.cos(q.yaw), 0, Math.sin(q.yaw)], k = -Math.sign(q.lean || 1); for (let i = 0; i < n || (!i && Math.random() < n); i++) { const u = .7 + Math.random(); this.puff([G.p[0] + (Math.random() - .5) * .6, G.p[1] + .10, G.p[2] + (Math.random() - .5) * .6], [r[0] * k * 3.4 * u * e, .25 + 1.1 * u * e, r[2] * k * 3.4 * u * e], .32 + Math.random() * .25, .07, .20 + e * .20, .07, [.34 + G.c[0] * .38, .34 + G.c[1] * .38, .34 + G.c[2] * .38]); } } }   // 幻影扬起的雪也带着它的颜色
      const s = this.sim, R = this.R, on = s.grounded && s.phase !== 'crash' && s.phase !== 'fail', F = s.frame(), v = s.v, ice = s.ice, deep = sat((this.w.sample(s.x, s.z, 0, this.o).deep || 0)), rock = s.rockHere || 0;
      this.F = F; this.deep = damp(this.deep || 0, deep, 8, dt); const hs = Math.hypot(s.vx, s.vz) || 1e-3, st = sat(Math.abs(s.steer * v) / 10), side = s.steer >= 0 ? -1 : 1, pw = s.pow || 0, kd = (1 + .45 * pw - .42 * (s.crust || 0)) * (1 - .62 * (s.rub || 0)) * (1 - .9 * (s.grav || 0)), kw = 1 + .35 * pw;   // 雪往弯外飞；新雪沟深，风壳只划出浅印，碎石上几乎不留痕
      // 板痕：两只板一路压过去，横过来刮的时候就是一大片
      if (on && v > .15) {
        const w = this.stance(), BD = this.board, sl = Math.max(Math.sin(Math.min(1.2, s.slip)), BD ? s.plow * .9 : 0), hx = F.d[0], hz = F.d[2], hl = Math.hypot(hx, hz) || 1, dx = hx / hl, dz = hz / hl, feet = BD ? [[s.x + F.r[0] * .105 * clamp(s.lean * 2.4, -1, 1), s.z + F.r[2] * .105 * clamp(s.lean * 2.4, -1, 1)]] : [-1, 1].map(k => [s.x + F.r[0] * k * w, s.z + F.r[2] * k * w]);
        if (this.lastFeet) { const L = this.lastFeet, len = Math.hypot(feet[0][0] - L[0][0], feet[0][1] - L[0][1]); if (len < 6) { const n = Math.max(1, Math.ceil(len / .16)); for (let i = 1; i <= n; i++) { const t = i / n; for (let k = 0; k < feet.length; k++) { if (sl > .16) { const m = Math.hypot(s.vx, s.vz) || 1; R.stamp(lerp(L[k][0], feet[k][0], t), lerp(L[k][1], feet[k][1], t), s.vx / m, s.vz / m, .10 + .80 * sl, .15, lerp(.50, .16, ice) * (.6 + .4 * this.deep) * (1 - rock * .8) * kd, .8 * (1 - ice * .7) * kd, 3, .9); continue; } const inner = !BD && (k ? 1 : -1) * s.lean > 0, dep = lerp(.42, 1, st) * lerp(1, .24, ice) * (inner ? .72 : 1) * (.55 + .45 * Math.max(this.deep, pw * .8)) * (1 - rock * .8) * kd; R.stamp(lerp(L[k][0], feet[k][0], t), lerp(L[k][1], feet[k][1], t), dx, dz, (BD ? lerp(.185, .080, smooth(.05, .5, st)) : lerp(.105, .072, st)) * kw, BD ? .62 : .80, dep, sat(.25 + st * .75 + sl + pw * .3) * (1 - ice * .7) * Math.min(1, kd), 0, lerp(.60, .46, st)); } } } }
        this.lastFeet = feet;
      } else this.lastFeet = null;
      this.spray(dt);
      this.actFx(dt);
      for (const p of this.chunks.a) if (p.t < p.life) { p.t += dt; p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.w * dt; if ((p.i = (p.i || 0) + 1) % 3 === 0) { const h = this.w.height(p.x, p.z); if (p.y < h) { p.y = h; p.vy = Math.abs(p.vy) * .25; p.vx *= .8; p.vz *= .8; if (Math.random() < .5) this.puff([p.x, h + .3, p.z], [p.vx * .3, 1.5, p.vz * .3], 1.6, p.r, p.r * 3.4, .22); } } }
      // 粒子受力
      const wx = this.E.wd[0] * this.E.wind * 9, wz = this.E.wd[1] * this.E.wind * 9;
      for (const p of this.grains.a) if (p.t < p.life) { p.t += dt; const k = Math.exp(-1.9 * dt); p.vx = wx * .5 + (p.vx - wx * .5) * k; p.vz = wz * .5 + (p.vz - wz * .5) * k; p.vy = p.vy * k - 8.4 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
      for (const p of this.puffs.a) if (p.t < p.life) { p.t += dt; const k = Math.exp(-2.1 * dt); p.vx = wx * .8 + (p.vx - wx * .8) * k; p.vz = wz * .8 + (p.vz - wz * .8) * k; p.vy = p.vy * k - .5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
      // 贴着雪面跑的吹雪
      const df = this.driftK === undefined ? (this.level.wx || WX[this.level.id] || {}).drift || 0 : this.driftK, f0 = [Math.sin(s.look), 0, -Math.cos(s.look)], nd = Math.min(8, df * 60 * dt + (Math.random() < df * 60 * dt % 1 ? 1 : 0)); for (let i = 0; i < Math.floor(nd); i++) { const a = 5 + Math.random() * 42 + v * .8, b = (Math.random() - .5) * (24 + a), x = s.x + f0[0] * a - f0[2] * b - wx * .6, z = s.z + f0[2] * a + f0[0] * b - wz * .6; this.drift.add({ x, z, y: this.w.height(x, z) + .10, vx: wx * (1.1 + Math.random() * .7), vz: wz * (1.1 + Math.random() * .7), life: 1.1 + Math.random() * 1.3, s: .7 + Math.random() * 1.8, a: (.05 + .09 * Math.random()) * Math.min(1.2, .5 + df * .5), r: Math.random() * 6 }); }
      for (const p of this.drift.a) if (p.t < p.life) { p.t += dt; p.x += p.vx * dt; p.z += p.vz * dt; if ((this.dk = (this.dk || 0) + 1) % 3 === 0) p.y = damp(p.y, this.w.height(p.x, p.z) + .10, 20, dt * 3); }
      this.splat = Math.max(0, this.splat - dt * .42); this.hit = Math.max(0, this.hit - dt * 3); this.shake = Math.max(0, this.shake - dt * 2.4); this.quake = Math.max(s.ava ? sat(1.15 - s.lead / 130) * .8 : 0, this.quake - dt * .5); this.fade = Math.max(0, this.fade - dt * 2.6); this.snowOn = Math.max(.12, this.snowOn - dt * .05) + s.spray * dt * .1;
      for (const [k, v2] of this.wob) { const q = v2 - dt * .8; q > 0 ? this.wob.set(k, q) : this.wob.delete(k); }
      // 呼吸
      const eff = .30 + .55 * sat(s.v / 34) + .35 * s.tuck + .5 * s.hypoxia + (s.pushT > 0 ? .3 : 0); this.effort = damp(this.effort || .3, eff, .4, dt); this.breath += dt * lerp(.32, .85, sat(this.effort)); if (Math.floor(this.breath) !== Math.floor(this.breathP)) { this.out.push({ t: 'breath', k: this.effort }); this.exhale = .9; } this.breathP = this.breath; this.exhale = Math.max(0, (this.exhale || 0) - dt);
    }
    stance() { const s = this.sim; if (this.board) return 0; return lerp(.135, .175, Math.max(s.tuck, s.plow)); }

    // ---------- 镜头 ----------
    camera(dt) {
      const s = this.sim, a = s.phase === 'run' || s.phase === 'done' ? s.acc : 0, v = s.v, F = s.frame(), foot = this.foot = [s.x + s.vx * a, s.y + s.vy * a, s.z + s.vz * a], first = !this.cam;
      const hv = Math.hypot(s.vx, s.vz), tgt = s.grounded ? Math.atan2(-F.d[1], Math.hypot(F.d[0], F.d[2])) : clamp(Math.atan2(-s.vy, Math.max(hv, 4)) * .55 + .1, -.2, .8); this.sp = first ? tgt : damp(this.sp, tgt, s.grounded ? 3.6 : 1.7, dt);
      this.n = norm(mix(this.n, s.grounded ? [s.nx, s.ny, s.nz] : [0, 1, 0], first ? 1 : 1 - Math.exp(-dt * (s.grounded ? 9 : 2))));
      const lean = s.lean, hT = lerp(1.44, 1.12, s.tuck) - .13 * Math.abs(lean) - .24 * s.charge - .12 * s.plow - .05 * s.bump, h = clamp(this.eye.to([s.phase === 'crash' ? .5 : hT], dt)[0], .42, 1.60), up = norm(mix([0, 1, 0], this.n, .62));
      const E = add(foot, add(mul(up, h * (1 - .28 * (1 - Math.cos(lean)))), add(mul(F.r, Math.sin(lean) * h * .50), this.board ? add(mul(F.r, s.sw * (.13 + .09 * s.tuck) * (1 - s.plow)), mul(F.d, .04 + .10 * s.plow)) : mul(F.d, .16 + .10 * s.tuck - .12 * s.plow))));
      // 高速震颤、冰面颤动、地动
      const k = this.opt.shake, tm = this.time, j = s.grounded ? (sat((v - 12) / 30) ** 2 * lerp(.6, 1.7, s.ice) * (1 - .55 * (s.pow || 0) + .7 * (s.crust || 0)) * .011 + (.0055 * (s.rub || 0) + .0085 * (s.grav || 0)) * sat(v / 14) + s.slip * sat(v / 20) * .012 + (s.ladder ? .012 : 0)) : 0, q = (j + this.shake * .03 + this.quake * .010) * k, nz = (i, f) => noise(tm * f + i * 17.3, i * 5.1);
      E[1] += nz(1, 23) * q + Math.sin(this.breath * TAU) * .006; E[0] += nz(2, 19) * q * .6; E[2] += nz(3, 21) * q * .6;
      let pitch = -(this.sp * .64 + .055 + .05 * s.tuck) + this.pitchOff + nz(4, 17) * q * .55, yaw = s.look + this.free[0] + (this.peek || 0) + nz(5, 13) * q * .4; this.roll = damp(this.roll, lean * .33 + s.wind * .03, 9, dt); let roll = this.roll + nz(6, 15) * q * .5;
      // 腾空动作的轻重：0..1，手、腿、镜头都看它；翻的时候人绕着腰转，不是绕着眼睛转
      const Y = this.sty || (this.sty = { safety: 0, truck: 0, eagle: 0, cross: 0, tuck: 0 }), air = !s.grounded && s.phase !== 'crash'; for (const q of ['safety', 'truck', 'eagle', 'cross']) Y[q] = damp(Y[q], air && s.style === q ? 1 : 0, 9, dt); Y.tuck = damp(Y.tuck, air ? sat(Math.abs(s.flipV) / 4) : 0, 7, dt);
      if (air) { pitch += s.flip - (this.board ? .80 * Y.safety + .34 * Y.truck + .52 * Y.cross + .74 * Y.eagle : .46 * Y.safety + .26 * Y.truck + .36 * Y.cross + .26 * Y.eagle); const cf = 1 - Math.cos(s.flip), sf = Math.sin(s.flip), q = .48, D = this.turnOff = [-Math.sin(s.yaw) * sf * q, -cf * q, Math.cos(s.yaw) * sf * q]; E[0] += D[0]; E[1] += D[1]; E[2] += D[2]; } else this.turnOff = [0, 0, 0];
      const u = {}; if (s.phase === 'crash') { // 翻滚
        const t = s.crashT, L = s.crashLen, fall = s.why === 'crevasse' || s.why === 'cliff', w = 1 - Math.exp(-t * 2.4); if (fall) { pitch = lerp(pitch, -1.05, w); roll += Math.sin(t * 2.1) * .5; } else { roll += this.crashDir * w * TAU * 1.0; pitch += Math.sin(t * 7) * .5 * Math.exp(-t * 1.7) - .25 * w; } this.fade = Math.max(this.fade, smooth(L - .30, L - .02, t)); }
      if (s.phase === 'fail') { this.fade = Math.min(1, this.fade + dt * (s.why === 'cold' ? 3.0 : 4.4)); pitch -= .2; }
      this.fovK = damp(this.fovK, smooth(9, 38, v), 2.2, dt); const half = (31 + this.opt.fov / 2 + 6.5 * this.fovK) * Math.PI / 180;
      const gy = this.w.height(E[0], E[2]) + .28; if (E[1] < gy && s.phase !== 'crash') E[1] = gy;
      this.cam = E; this.cy = yaw; this.cp = pitch; this.cr = roll; this.half = half; this.basePitch = pitch - this.pitchOff;
      // 不倾斜的镜头轴，算身体用
      const cp = Math.cos(pitch), sp = Math.sin(pitch); this.f0 = [Math.sin(yaw) * cp, sp, -Math.cos(yaw) * cp]; this.r0 = [Math.cos(yaw), 0, Math.sin(yaw)]; this.u0 = cross(this.r0, this.f0);
      const e2 = this.cam; this.vel = [s.vx, s.vy, s.vz]; void e2; void u;
    }

    // 身体的姿势在 body.js 里
    // ---------- 画 ----------
    draw(dt, o) {
      const s = this.sim, R = this.R, C = this.cam, E = this.E, t = this.time; o = o || {}; const cam = o.cam || C, yaw = o.cam ? o.yaw : this.cy, pitch = o.cam ? o.pitch : this.cp, roll = o.cam ? o.roll || 0 : this.cr, tan = Math.tan(o.half || this.half); const v = s.v;
      this.sim.lampOff = !this.lampOn; this.lamp = damp(this.lamp, this.lampOn && !o.noLamp && this.sim.batt !== 0 ? (this.sim.batt !== null && this.sim.batt < .14 && Math.sin(this.time * 31) + Math.sin(this.time * 47.3) > .5 ? .25 : 1) : 0, this.sim.batt !== null ? 30 : 12, dt); const cp = Math.cos(pitch - .03), fwd = [Math.sin(yaw) * cp, Math.sin(pitch - .03), -Math.cos(yaw) * cp]; this.lampDir = this.lampDir ? norm(mix(this.lampDir, fwd, 1 - Math.exp(-dt * 22))) : fwd;
      const post = Object.assign({ uSpeed: smooth(15, 40, v) * this.opt.blur * (o.cam ? 0 : 1), uHyp: s.hypoxia, uFrost: smooth(.62, .04, s.warm) * lerp(.65, 1, s.g.frost === undefined ? 1 : s.g.frost), uFade: this.fade, uGog: this.opt.goggle && !o.cam ? 1 : 0, uHit: this.hit, uSplat: o.cam ? 0 : this.splat, uSplatS: this.splatS, uExp: o.exp || 1 }, o.post || {});
      const lits = (o.more || []).concat(this.lights(cam)); this.vw = { cam, yaw, pitch, roll, tan, env: E, time: t, lamp: { p: o.cam ? sub(add(C, [0, .1, 0]), cam) : [0, .10, 0], d: o.cam ? this.lampDir : this.lampDir, k: s.g.lampPower * this.lamp, r: s.g.lampRange }, vel: o.cam ? [0, 0, 0] : [s.vx, s.vy, s.vz], lits, post: { u: post, trail: o.trail || 0, blur: this.opt.blur && !o.sharp ? undefined : 0 }, decals: (a, b, c, d) => this.decals(a, b, c, d), snowOn: this.snowOn, ghost: this.ghostRec(cam), still: v < 3, fast: v > 34 };
      R.view(this.vw); R.begin(); this.drawItems(cam, t); if (this.life) this.life.draw(cam, t, dt); if (!o.cam) for (const q of this.G) R.addGear(...q);
      // 自己投在雪上的影子
      { const F = s.frame(), up = norm(add(mul(this.n, Math.cos(s.lean)), mul(F.r, Math.sin(s.lean)))), r = norm(cross(F.d, up)), d = cross(up, r); R.add('ghost', tint(M.basis(r, up, mul(d, -1), this.foot)), o.self ? 1 : 2); }
      this.drawParts(cam); this.drawActs(cam); if (s.ava) this.drawAvalanche(cam, dt); if (o.extra) o.extra(cam); R.frame(dt);
    }
    // 以前的自己此刻在哪儿、什么姿势（SKI.Rival 算好，这里摆进画面）
    ghostRec(cam) {
      const G = this.race, s = this.sim; if (!G || s.phase === 'fail') return null; const q = G.at(s.time), c = cam, W = this.w, f = [Math.sin(q.yaw), 0, -Math.cos(q.yaw)], h = (k, r) => W.height(q.p[0] + f[0] * k - f[2] * r, q.p[2] + f[2] * k + f[0] * r);
      const gs = (h(.9, 0) - h(-.9, 0)) / 1.8, gr = (h(0, .5) - h(0, -.5)) / 1, a = q.air, T = G.pos(Math.max(0, q.u - .5)), B = G.pos(q.u + .5), vy = (B[1] - T[1]) / Math.max(.5, Math.hypot(B[0] - T[0], B[2] - T[2])); let d = norm([f[0], lerp(gs, clamp(vy, -1, 1) * .55, a), f[2]]), n = norm(cross(norm([-f[2], gr * (1 - a), f[0]]), d)), r = cross(d, n); const R = (x, y, w) => { const e = Math.cos(w), i = Math.sin(w); return [add(mul(x, e), mul(y, i)), add(mul(y, e), mul(x, -i))]; };
      { const w = R(n, r, q.lean); n = w[0]; r = w[1]; } let p = [q.p[0], q.p[1] + .06 * (1 - a), q.p[2]]; if (q.flip || q.fall > .01) { const w = q.flip + q.fall * 1.35, up = q.fall > .01 ? .35 : .9, o = n; const e = R(d, n, w); d = e[0]; n = e[1]; p = add(p, sub(mul(o, up), mul(n, up * (1 - q.fall * .5)))); }
      const far = Math.hypot(p[0] - c[0], p[2] - c[2]), near = smooth(1.3, 4, far), al = q.a * (1 - .5 * q.fall) * near * smooth(1100, 800, far), C = this.rivalC; this.ghostGap = far; this.ghostAt = q;
      const back = Math.atan2(c[0] - p[0], -(c[2] - p[2])), tw = clamp(wrap(back - q.yaw), -1.25, 1.25) * q.look;
      // 光痕：它刚滑过的那几秒，越旧越淡；飞起来的地方断开
      const tr = [], o = p; if (q.v > .5 || q.over) {
        const P = [], K = []; for (let i = 0; i <= 64; i++) { const u = q.u - i * .5; if (u < 0) break; const e = i ? G.pos(u) : [p[0], W.height(p[0], p[2]), p[2]], b = P[P.length - 1], l = b ? Math.hypot(b[0] - e[0], b[2] - e[2]) : 1; if (l > 14) break; if (l < .12) continue; P.push(e); K.push(G.val(G.A, u) > .3 ? 0 : (1 - i / 64) * smooth(0, 3, i) * smooth(1.2, 5, Math.hypot(e[0] - c[0], e[2] - c[2])) * q.a); }
        for (let i = 0; i < P.length; i++) { const e = P[i], D = norm(sub(P[Math.max(0, i - 1)], P[Math.min(P.length - 1, i + 1)])); for (const side of [-1, 1]) tr.push(e[0] - o[0], e[1] - o[1] + .06, e[2] - o[2], side, D[0], D[1], D[2], 0, K[i], 4); }
      }
      if (G.board) { const o1 = r; r = mul(d, -1); d = o1; }   // 踩单板的影子：人朝脚尖那边站，脸扭向前方
      const sd = G.board ? lerp(-1.0, clamp(wrap(back - q.yaw - Math.PI / 2), -1.25, 1.25), q.look) : tw;
      return { mesh: G.board ? 'phanb' : 'phan', m: tint(M.basis(r, n, mul(d, -1), p), C[0], C[1], C[2]), a: al, pose: [q.crouch, q.air, -sd, G.board ? 0 : -q.lean * .45], trail: tr, o, c: C, p, far, q };
    }
    lights(cam) {
      const L = [], t = this.time, put = (p, r, c, w) => { const d = Math.hypot(p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]); if (d < r * 4 + 30) L.push({ p, r, c, k: w * r * r / (d * d + 9) }); };
      for (const f of this.course.fires) { const k = 1 + .16 * noise(t * 7 + f.x, 3) + .08 * noise(t * 17, f.z); put([f.x, f.y + .75, f.z], 15, [2.3 * k, 1.12 * k, .40 * k], 3); }
      for (const q of this.lamps) { if (q.den > this.sim.lampN) continue; const c = SKI.LINE_COLORS[q.color], k = q.lit ? 1.1 : .55; put([q.x, q.y + 1.35 * (q.scale || 1), q.z], q.lit ? 15 : q.scale ? 11 : 8.5, [c[0] * k, c[1] * k, c[2] * k], 1); }
      for (const i of this.items) if (i.q.type === 'tent' && i.q.lit) { const c = i.rec; put([i.q.x, i.q.y + .8, i.q.z], 6.5, [c[3] * .8, c[7] * .75, c[11] * .6], .7); }
      if (this.life) this.life.lights(put); L.sort((a, b) => b.k - a.k); return L.slice(0, 8);
    }
    drawItems(cam, t) {
      this.drawSparks(this.vw && this.vw.dt || .016);
      const R = this.R, s = this.sim;
      for (const i of this.items) {
        const q = i.q, dx = q.x - cam[0], dz = q.z - cam[2], d2 = dx * dx + dz * dz; if (q.type === 'lantern') { if (q.den > s.lampN) continue; const d = Math.sqrt(d2), fw = R.ax && R.ax.f; if (fw && d > 20 && dx * fw[0] + dz * fw[2] < -d * .5) continue; if (d < 2200) { const c = SKI.LINE_COLORS[q.color], w = this.wob.get(q.id) || 0; if (q.lit) { if (d > 6) { const k = smooth(6, 20, d) * lerp(1, .55, smooth(500, 2200, d)); R.puff(q.x, q.y + 2.76, q.z, .24 + d * .0030, c[0] * 2.6 * k, c[1] * 2.6 * k, c[2] * 2.6 * k, .9, 1, 0, 1, 2); if (d > 30 && d < 900) R.puff(q.x, q.y + 2.76, q.z, .9 + d * .010, c[0] * .20 * k, c[1] * .20 * k, c[2] * .20 * k, .8, 1, 0, 1, 2.2); } } else if (d > 14) { const m = s.lampN > 1 ? 1 : 0, y = q.y + 1.38 * (q.scale || 1), k = m ? 2.3 : 1.6; R.puff(q.x, y, q.z, .16 + Math.min(m ? 2.4 : .5, d * (m ? .0026 : .0012)), c[0] * k, c[1] * k, c[2] * k, .85, 1, 0, 1, m ? 2 : 1.7); if (m && d < 900) R.puff(q.x, y, q.z, .7 + d * .010, c[0] * .24, c[1] * .24, c[2] * .24, .8, 1, 0, 1, 2.2); } if (d < 260) { const m = i.rec; m[3] = c[0]; m[7] = c[1]; m[11] = c[2]; const a = Math.sin(t * 9) * w * .3; m[4] = a; R.add('lantern', m, 1); } } continue; }
        if (q.type === 'tent' && q.lit && d2 > 1600 && d2 < 9e6) { const c = i.rec; R.puff(q.x, q.y + .7, q.z, .55, c[3] * 1.1, c[7] * .9, c[11] * .6, .55, 1, 0, 1, 1.1); }
        if (q.type === 'fire' && d2 < 4e6) { const d = Math.sqrt(d2); R.puff(q.x, q.y + .8, q.z, 1.1, 1.8, .8, .22, .5, 1, 0, 1, 1.6); if (d < 90) this.fire(q, t, d); }
        if (d2 > i.far * i.far) continue;
        if (i.dyn) { if (s.gone.has(q.id)) continue; this.person(i, q, t, Math.sqrt(d2)); continue; }
        R.add(i.n, i.rec, i.sh);
      }
      // 竿头的反光条：头灯扫到才亮，雪越大散得越开
      if (this.gates.length) { const L = this.lampDir || [0, 0, -1], b = this.blind || 0; for (const q of this.gates) { const x = q.x - cam[0], y = q.y + 1.0 - cam[1], z = q.z - cam[2], d = Math.hypot(x, y, z); if (d > 420 || d < 3) continue; if (q.lit && q.den <= this.sim.lampN) { const k = smooth(3, 10, d) * smooth(420, 260, d) * (1 + 1.2 * smooth(.80, .97, (x * L[0] + y * L[1] + z * L[2]) / d) * this.lamp); R.puff(q.x, q.y + 1.0, q.z, .09 + d * .0026, 1.5 * k, .62 * k, .14 * k, .9, 1, 0, 1, 1.9); continue; } const hit = smooth(.80, .97, (x * L[0] + y * L[1] + z * L[2]) / d) * this.lamp, k = (hit * 4.4 + (q.lit && this.sim.lampN ? .34 : .06)) * smooth(3, 9, d) * Math.exp(-d / lerp(210, 74, b)); if (k > .01) { R.puff(q.x, q.y + 1.0, q.z, .10 + d * .0016 + b * d * .003, 1.5 * k, .92 * k, .34 * k, .9, 1, 0, 1, 1.9); if (b > .05 && d > 14) R.puff(q.x, q.y + 1.0, q.z, .5 + d * .012, .30 * k * b, .17 * k * b, .06 * k * b, .8, 1, 0, 1, 2); } } }
      for (const q of this.marks || []) { if (q.den > this.sim.lampN) continue; const d = Math.hypot(q.x - cam[0], q.z - cam[2]); if (d > (q.big ? 2600 : 900)) continue; if (d < 420) R.add('wand', q.m, 1); if (d > 5) { const k = (q.big ? 2.4 : 1.7) * smooth(4, 16, d); R.puff(q.x, q.y, q.z, (q.big ? .30 : .19) + Math.min(1.3, d * (q.big ? .0034 : .0031)), q.c[0] * k, q.c[1] * k, q.c[2] * k, .8, 1, 0, 1, 1.6); } }
      { const G = this.vw && this.vw.ghost; if (G && G.far > 14) { const k = smooth(14, 60, G.far) * G.a, d = G.far, n = G.q.v > 1 || G.q.look > .3 ? 1 : .7; R.puff(G.p[0], G.p[1] + 1.05, G.p[2], .34 + Math.min(2.2, d * .0042), G.c[0] * k * n, G.c[1] * k * n, G.c[2] * k * n, .62 * k, 1, 0, 1, 1.8); } }   // 离远了人只剩一个点，胸口那团光帮你找到它
      if (this.flag) { const q = this.flag, d = Math.hypot(q.x - cam[0], q.z - cam[2]); if (d < 420) R.add('wand', q.m, 1); if (d > 5 && d < 2400) R.puff(q.x, q.y, q.z, .14 + Math.min(.5, d * .0012), 1.3, .5, .2, .8, 1, 0, 1, 1.6); }
      // 会倒的冰塔
      for (const q of this.falling) { const a = s.fell.get(q.id) || 0, m = -q.fall.m, k = a * a * 1.52, y = M.yaw(q.yaw, [0, 0, 0], q.scale), tx = q.R.at(q.R.tx, q.rs), tz = q.R.at(q.R.tz, q.rs), ax = [tx * m, 0, tz * m], c = Math.cos(k), n = Math.sin(k), rt = v => { const p = dot(v, ax), x = cross(ax, v); return [v[0] * c + x[0] * n + ax[0] * p * (1 - c), v[1] * c + x[1] * n + ax[1] * p * (1 - c), v[2] * c + x[2] * n + ax[2] * p * (1 - c)]; }; const X = rt([y[0], y[1], y[2]]), Y = rt([y[4], y[5], y[6]]), Z = rt([y[8], y[9], y[10]]); R.add('serac' + q.id % 5, [...X, q.scale, ...Y, (q.id * .37) % 1, ...Z, 1, q.x, q.y - .3 * a, q.z, 1], 1); }
    }
    fire(q, t, d) { const R = this.R; for (let i = 0; i < 9; i++) { const u = (t * (1.1 + .12 * i) + i * .37) % 1, a = i * 2.4 + Math.floor(t * 1.1 + i * .37) * 1.7, r = .16 * (1 - u); R.puff(q.x + Math.cos(a) * r, q.y + .52 + u * .62, q.z + Math.sin(a) * r, .22 * (1 - u * .55), 2.6, 1.0 - .4 * u, .18, .75 * (1 - u), 2, a, 1, 0); } if (d < 40) for (let i = 0; i < 6; i++) { const u = (t * .45 + i * .171) % 1, a = i * 1.9; R.puff(q.x + Math.cos(a + u * 3) * u * .5 + u * .6 * this.E.wind, q.y + .8 + u * 2.6, q.z + Math.sin(a + u * 4) * u * .5, .012, 3.2, 1.3, .3, 1 - u, 1, 0, 1, 1.2); } if (d < 60) for (let i = 0; i < 5; i++) { const u = (t * .16 + i * .2) % 1; R.puff(q.x + u * 2.2 * this.E.wind + Math.sin(i + t * .5) * .2, q.y + 1.2 + u * 4, q.z + u * .5, .3 + u * 1.1, .30, .28, .28, .13 * (1 - u), 0, i + t * .1); } }
    // 人：坐着的、站着的、赶路的
    person(i, q, t, d) {
      const R = this.R, m = i.rec, ty = q.type; if (ty === 'lantern') return;
      if (ty === 'batt') { m[13] = q.y + .16 + Math.sin(t * 2.2 + q.id) * .05; const a = t * 1.1 + q.id; m[0] = Math.cos(a); m[2] = Math.sin(a); m[8] = -Math.sin(a); m[10] = Math.cos(a); R.add('batt', m, 1); if (d > 6) R.puff(q.x, q.y + .5, q.z, .16, .25, 1.5, .55, .6 + .25 * Math.sin(t * 3 + q.id), 1, 0, 1, 1.4); return; } if (ty === 'o2') { const y = q.y + .05; R.add('o2', m, 1); if (d > 10) R.puff(q.x, y + .4, q.z, .18, .3, .9, 1.7, .55 + .25 * Math.sin(t * 3 + q.id), 1, 0, 1, 1.3); return; } if (ty === 'relic' || ty === 'junk' || ty === 'fire') { if (d < 260) R.add(ty, m, 1); if (ty === 'relic' && d > 8 && d < 300) R.puff(q.x, q.y + .7, q.z, .12, 1.4, 1.1, .6, .35 + .3 * Math.sin(t * 2), 1, 0, 1, 1.2); return; }
      const SUIT = [[.50, .080, .040], [.045, .145, .36], [.56, .25, .025], [.085, .25, .135]][q.tint % 4];
      const n = q.who, c = q.scale, a = q.yaw, H = SKI.People.meta[n], sit = ty === 'sitter', ca = Math.cos(a), sa = Math.sin(a), at = v => [q.x + (ca * v[0] - sa * v[2]) * c, q.y + v[1] * c, q.z + (sa * v[0] + ca * v[2]) * c]; m[3] = SUIT[0]; m[7] = SUIT[1]; m[11] = SUIT[2];
      if (ty === 'climber') { const b = Math.sin(t * 3.1 + q.id) * .03; m[13] = q.y + Math.abs(b) - .03; R.add('p_climber', m, 1); const p = at([0, 1.66, -.27]); R.puff(p[0], p[1], p[2], .10, 1.7, 1.5, 1.2, .8, 1, 0, 1, 1.3); return; }
      m[5] = c * (1 + Math.sin(t * 1.5 + q.id) * .005); R.add('p_' + n, m, 1); if (d > 160 || !H) return;
      // 头会转过来看你
      const hp = at(H.head), C = this.cam, to = Math.atan2(C[0] - hp[0], -(C[2] - hp[2])), near = sat(1.4 - d / 30), idle = (H.headYaw || 0) + noise(t * .25 + q.id, 1) * .4, tw = clamp(wrap(to - a), -1.10, 1.10) * near + (1 - near) * idle; i.tw = i.tw === undefined ? idle : damp(i.tw, tw, 4, this.dt || .016); const pt = clamp(Math.atan2(C[1] - hp[1], Math.max(2, d)), -.4, .5) * near + (H.headPitch || 0) * (1 - near);
      this.head(q.id, a + i.tw, pt, hp, c * SKI.People.HEAD / SKI.VILLAGE.k, near, t);
      if (H.armMount) { const w = Math.sin(t * 7 + q.id) * .35, X = [ca, 0, sa], k = .20 + w * .62, Yn = [X[0] * Math.sin(k), Math.cos(k), X[2] * Math.sin(k)], Zn = [-sa, 0, ca], mm = M.basis(cross(Yn, Zn), Yn, Zn, at(H.armMount), [c, c, c]); mm[3] = SUIT[0]; mm[7] = SUIT[1]; mm[11] = SUIT[2]; R.add('p_wave_arm', mm, 1); }
    }
    head(id, yaw, pitch, p, c, near, t, face, hat, expr) {
      const f = face === undefined ? [0, 1, 5, 4, 2, 6, 3][id % 7] : face, h = hat === undefined ? [0, 3, 2, 4, 1, 0, 1][f] : hat, k = SKI.VILLAGE.k * c, m = M.mul(M.yaw(yaw, p, k), M.rx(pitch)), bl = (t * .23 + id * .37) % 1; m[3] = bl > .965 ? 0 : 1; m[7] = 0; m[11] = .35 + .6 * near; m[15] = 1; if (expr) { m[3] *= expr[0]; m[7] = expr[1]; m[11] = expr[2]; } this.R.add('head' + f, m, 1); const n = m.slice(); tint(n); this.R.add('hat' + h, n, 1); if (id % 3 === 0) this.R.add('hatlamp', n, 0);
    }
    drawParts(cam) {
      const R = this.R, near = this.delta, ax = this.r0, C = this.cam, warp = p => { // 眼前的雪粒跟着抬起来的雪板走
        const d = sub(p, C), l = V.len(d), k = near * smooth(4.2, 1.5, l); if (k < .01) return p; const c = Math.cos(k), s = Math.sin(k), q = dot(d, ax), x = cross(ax, d); return [C[0] + d[0] * c + x[0] * s + ax[0] * q * (1 - c), C[1] + d[1] * c + x[1] * s + ax[1] * q * (1 - c), C[2] + d[2] * c + x[2] * s + ax[2] * q * (1 - c)]; }, own = cam === C;
      { const q = this.sim, N = this.n, d = add([q.x, q.y, q.z], mul(cam, -1)); R.gp = [N[0], N[1], N[2], dot(d, N)]; } this.drawSpray(own ? warp : p => p); const s = this.sim, sx = .0065, vx = s.vx, vy = s.vy, vz = s.vz;
      for (const p of this.grains.a) if (p.t < p.life) { const q = own ? warp([p.x, p.y, p.z]) : [p.x, p.y, p.z], a = p.a * Math.min(1, (p.life - p.t) * 5) * .9; R.grain(q[0], q[1], q[2], p.size, (p.vx - vx) * sx, (p.vy - vy) * sx, (p.vz - vz) * sx, a); }
      for (const p of this.puffs.a) if (p.t < p.life) { const u = p.t / p.life, q = own ? warp([p.x, p.y, p.z]) : [p.x, p.y, p.z], c = p.c || [.80, .86, .95]; R.puff(q[0], q[1], q[2], lerp(p.s0, p.s1, Math.sqrt(u)), c[0], c[1], c[2], p.a * (1 - u) * smooth(0, .12, u), 0, p.r + p.w * p.t, 1, p.soft ? -Math.max(u, .001) : 1); }
      for (const p of this.drift.a) if (p.t < p.life) { const u = p.t / p.life; R.puff(p.x, p.y + p.s * .12, p.z, p.s * (.8 + .5 * u), .80, .87, .97, p.a * Math.sin(u * Math.PI), 0, p.r, 1); }
      if (this.exhale > 0 && own && s.phase !== 'crash') { const u = 1 - this.exhale / .9, f = this.f0, p = add(C, add(mul(f, .34 + u * .25), mul(this.u0, -.20 - u * .05))); R.puff(p[0], p[1], p[2], .08 + u * .20, .55, .60, .68, .055 * (1 - u) * smooth(22, 6, s.v), 0, this.breath, 1); }
    }
    drawAvalanche(cam) {
      const s = this.sim, A = s.ava, R = this.R, Q = this.course.route, t = this.time, lead = s.lead; if (lead > 420) return; const hw = Q.at(Q.hw, clamp(A.s, 0, Q.length));
      for (let i = 0; i < 90; i++) { const a = i * 2.399, u = (t * (.35 + (i % 7) * .05) + i * .137) % 1, d = (((i * 37) % 100) / 50 - 1) * (hw + 26), back = -u * 46 + ((i * 13) % 9), p = Q.point(clamp(A.s + back + 6, 0, Q.length - 1), d), y = Q.at(Q.y, clamp(A.s + back + 6, 0, Q.length - 1)) + 2 + u * 15 + 3 * Math.sin(a + t); R.puff(p.x, y, p.z, 5 + u * 13, .62, .70, .82, .30 * Math.sin(u * Math.PI), 0, a + t * .3, 1); }
      const n = sat(1.25 - lead / 70); if (n > 0) for (let i = 0; i < 26; i++) { const u = (t * 1.3 + i * .0385) % 1, m = i & 1 ? 1 : -1, d = s.d + m * (4 + ((i * 7) % 9)), p = s.R.point(Math.min(s.R.length - 1, s.s - 14 + u * 44), d); R.puff(p.x, this.w.height(p.x, p.z) + .6 + u * 2.6, p.z, 1 + u * 3.2, .66, .74, .86, .17 * n * Math.sin(u * Math.PI), 0, i + t, 1); }
    }
  }
  SKI.Stage = Stage; SKI.tintRec = tint; SKI.limbY = limbY; SKI.elbow = elbow; SKI.Spring = Spring;
})(typeof window !== 'undefined' ? window : globalThis);
