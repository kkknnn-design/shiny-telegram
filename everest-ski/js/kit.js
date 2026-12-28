// 营地里站着的那个人：身上穿的、手里拿的就是你现在的装备。换装时对着他看。
// 人的坐标：两脚中间的雪面是原点，x 右、y 上、−z 是他面朝的方向，单位米。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, smooth, noise, damp, wrap } = SKI, V = SKI.V, M = SKI.M, { Mesh, spline } = SKI.MK, { add, sub, mul, dot, cross, norm, mix, len } = V, HR = SKI.HERO, tint = SKI.tintRec, PI = Math.PI, TAU = PI * 2, SOLE = { boot: .026, sboot: .013 }, HEAD = [0, .105, -.015], NECK = [0, .600, .020];
  const one = (fn, cr) => { const m = new Mesh(); fn(m); return m.done(cr || 55); };

  // ---------- 只有这里用得到的几件 ----------
  // 抓绒头套：镜框下面、面罩上面露出来的都是它，一点皮肤也不露
  function hood(m) {
    const K = [[-.225, .066, .068, .034], [-.180, .066, .070, .030], [-.145, .067, .074, .020], [-.120, .069, .084, .008], [-.100, .072, .091, .002], [-.070, .078, .096, .004], [-.030, .085, .099, .008], [.020, .091, .106, .012], [.070, .089, .106, .014], [.110, .070, .084, .014]], N = 40;
    m.color(0x23272e).set(.95, 0, 0, 14).loft(K.map(([y, a, b, z]) => Array.from({ length: N }, (_, j) => { const u = -j / N * TAU, f = Math.max(0, -Math.sin(u)); return [Math.cos(u) * a * (1 - .10 * f * f * smooth(-.02, -.12, y)), y, z + Math.sin(u) * b]; })), true, (s, t) => [s * 60, t * 90]);
    for (const k of [-1, 1]) m.color(0x101215).set(.8, 1, 0, 13).tube(spline([[k * .110, .010, -.020], [k * .098, -.045, -.022], [k * .083, -.092, -.036], [k * .052, -.124, -.052], [0, -.134, -.058]], 7), [.0014, .0080], 7, { up: [k, 0, 0], uv: (a, b) => [b * .018, a * .2] }).tube(spline([[k * .112, .010, .045], [k * .100, -.040, .012], [k * .085, -.088, -.030]], 6), [.0014, .0065], 7, { up: [k, 0, 0], uv: (a, b) => [b * .018, a * .14] }); m.color(0x16181b).set(.4, 0, 0, 16).box([.046, -.130, -.054], [.030, .015, .010], .003);
  }
  // 气瓶：绑在背包侧面，低档一瓶，双瓶的两边各一瓶
  function tanks(m, tier) {
    for (const k of tier >= 4 ? [1, -1] : [1]) m.with(p => [p[0] + k * .213, p[1] + .025, p[2] + .212], () => { SKI.MK.bottle(m, tier, 0); m.color(0x15171b).set(.75, 1, 0, 13); for (const y of [.150, .330]) { m.tube(Array.from({ length: 33 }, (_, i) => { const a = i / 32 * TAU; return [Math.cos(a) * .0645, y, Math.sin(a) * .0645]; }), [.0016, .0110], 7, { open: true, up: [0, 1, 0], uv: (a, b) => [b * .024, a * .42] }); m.box([-k * .068, y, 0], [.016, .022, .040], .003); } });
  }
  // 供氧管：从瓶阀翻过右肩，夹在肩带上，再接到面罩。靠近面罩那一截跟着头转
  const INLET = add(add(NECK, HEAD), [.020, -.115, -.124]);
  function hose(tier) {
    const P = spline([[.213, .606, .180], [.208, .640, .125], [.176, .612, .045], [.144, .548, -.035], [.128, .496, -.110], [.108, .474, -.165], [.078, .492, -.200], [.044, .545, -.190], INLET], 26).map(p => { for (let i = 0; i < 6; i++) { const d = HR.body(p[0], p[1], p[2]); if (d > .016) break; const e = .003, f = HR.body, n = norm([f(p[0] + e, p[1], p[2]) - d, f(p[0], p[1] + e, p[2]) - d, f(p[0], p[1], p[2] + e) - d]); p = add(p, mul(n, .017 - d)); } return p; });
    const m = one(q => { q.color(0x24282e).set(.55, 0, 0, 16).tube(P, t => .0094 + .0013 * Math.sin(t * TAU * 58), 12); q.color([0xb8bcc0, 0x3a6ea5, 0xd9772f, 0xe2462f, 0xe9b44c, 0x58c9c4, 0xd9e04a, 0xd98a5a][tier]).set(.35, 0, 0, 16).box(add(P[Math.round(P.length * .5)], [.003, 0, .004]), [.026, .014, .028], .003); });
    const n = m.v.length / 16, B = new Uint8Array(n * 8); for (let q = 0; q < n; q++) { const o = q * 16, w = Math.round(255 * smooth(.20, .02, Math.hypot(m.v[o] - INLET[0], m.v[o + 1] - INLET[1], m.v[o + 2] - INLET[2]))); B[q * 8] = 0; B[q * 8 + 1] = 1; B[q * 8 + 4] = w; B[q * 8 + 5] = 255 - w; } m.b = B; m.sk = 1; return m;
  }
  // 远征用的蓝色塑料桶：营地里什么都装在里面，打蜡的家伙就摆在桶盖上
  function barrel(m) {
    const ring = (y, r) => Array.from({ length: 48 }, (_, j) => { const a = -j / 48 * TAU; return [Math.cos(a) * r, y, Math.sin(a) * r]; }), S = [[-.08, .188], [.05, .196], [.06, .203], [.075, .203], [.085, .196], [.26, .196], [.27, .203], [.285, .203], [.295, .196], [.42, .194], [.445, .180]];
    m.color(0x174a86).set(.36, 0, 0, 16).loft(S.map(([y, r]) => ring(y, r)), true, (a, b) => [b, a]); m.color(0x101215).set(.42, 0, 0, 16).loft([[.432, .196], [.436, .206], [.462, .208], [.476, .200], [.478, .176], [.470, .170]].map(([y, r]) => ring(y, r)), true, (a, b) => [b, a]).cap(ring(.470, .171), true); m.color(0xb9bec4).set(.22, 1, 0, 10).tube(Array.from({ length: 49 }, (_, j) => { const a = j / 48 * TAU; return [Math.cos(a) * .2075, .449, Math.sin(a) * .2075]; }), [.0026, .0070], 7, { open: true, up: [0, 1, 0] }).box([0, .449, .213], [.040, .018, .010], .003);
    m.color(0xe9e6da).set(.6, 0, 0, 0).loft([.13, .22].map(y => Array.from({ length: 13 }, (_, j) => { const a = lerp(1.05, 2.05, j / 12); return [Math.cos(a) * .1972, y, Math.sin(a) * .1972]; })), false);
  }

  // ---------- 看哪儿 ----------
  // turn 他转过来多少（0 正对镜头，正数是把右肩让到前面）；at 镜头对着他身上哪一点；d 离多远；up 镜头比那一点高多少
  const LOOK = {
    ski: { turn: -.16, at: [.12, .90, 0], d: 2.75, up: .10 }, board: { turn: -.16, at: [.12, .84, 0], d: 2.65, up: .10 }, edge: { turn: 1.02, at: [.380, .76, -.185], d: .36, up: .05 }, boot: { turn: -.55, at: [0, .20, -.06], d: 1.08, up: .30 }, pole: { turn: .42, at: [-.30, .72, -.18], d: 2.0, up: .08 }, lamp: { turn: 1.62, at: [.0, 1.30, -.35], d: 2.5, up: .30 },
    suit: { turn: .38, at: [.02, .93, 0], d: 2.85, up: .12 }, o2: { turn: 3.14 + .62, at: [.06, 1.28, .12], d: 1.55, up: .16 }, helmet: { turn: .52, at: [0, 1.635, -.02], d: .82, up: .02 }, wax: { barrel: 1, turn: .30, d: .86, up: .30 }, glove: { turn: .16, at: [-.15, 1.27, -.30], d: .84, up: .06 }, pack: { turn: 3.14 - .46, at: [0, 1.22, .16], d: 1.60, up: .14 },
  };

  class Kit {
    constructor(R) { this.R = R; this.key = {}; this.lv = {}; this.turn = .38; this.push = 0; this.spin = 0; this.zoom = 1; this.zm = 1; this.lift = 0; this.look = [0, 0]; this.cur = null; this.J = null; this.at = [0, 1, 0]; this.d = 2.9; this.up = .1; }
    // 只重做变了的那几件
    part(n, key, fn) { const k = key.join(); if (this.key[n] === k) return; this.key[n] = k; const m = fn(); this.R.addMesh('kit_' + n, m); }
    wear(lv) { SKI.MK.tone(lv.suit || 0, () => this.dress(lv)); }
    dress(lv) {
      const L = id => lv[id] || 0, K = SKI.MK, B = SKI.BOARD, s = L('suit'), jo = (n, fn) => HR.jointed(one(fn), n), Lv = this.lv = Object.assign({}, lv); void Lv;
      this.part('suit', [s], () => HR.suit(s)); this.part('trim', [s], () => HR.skinify(one(m => HR.trims(m, { acc: SKI.SUIT_ACC[s], tier: s }), 62))); this.part('rig', [s], () => SKI.wornRig(SKI.SUITS[s], s)); this.part('hood', [0], () => one(hood)); this.part('helmet', [L('helmet'), L('lamp'), s], () => one(m => K.helmet(m, L('helmet'), [0, 0, 0], L('lamp'), 1), 48));
      this.part('pack', [L('pack'), s], () => one(m => B.pack(m, L('pack'), 1))); this.part('tanks', [L('o2')], () => one(m => tanks(m, L('o2')), 48)); this.part('hose', [L('o2')], () => hose(L('o2'))); this.part('barrel', [0], () => one(barrel)); this.part('wax', [L('wax')], () => one(m => B.wax(m, L('wax'))));
      this.part('gloL', [L('glove'), s], () => jo('gloL', m => B.glove(m, -1, L('glove'), .50))); this.part('griR', [L('glove'), s], () => jo('griR', m => B.glove(m, 1, L('glove'), 1.55, [[-.022, -.006, -.012], [-.036, -.018, -.022], [-.041, -.046, -.026], [-.038, -.078, -.026]])));
      if (lv.ride) { this.part('board', [L('board'), L('cut'), L('edge'), s], () => one(m => B.board(m, L('board'), L('cut'), L('edge')))); for (const k of ['L', 'R']) this.part('foot' + k, ['s', L('boot'), s], () => jo('sboot', m => B.softBoot(m, L('boot'), 1))); }
      else { this.part('ski', [L('ski'), L('cut'), L('edge'), s], () => one(m => K.ski(m, L('ski'), L('cut'), L('edge')), 48)); this.part('pole', [L('pole'), s], () => one(m => K.pole(m, L('pole')), 48)); this.part('handL', [L('glove'), s], () => HR.jointed(one(m => K.hand(m, -1, L('glove')), 48), 'handL')); for (const k of ['L', 'R']) this.part('foot' + k, ['b', L('boot'), s], () => HR.jointed(one(m => K.boot(m, L('boot'), SKI.SUITS[s], 0), 48), 'boot')); }
      this.R.decks(L('ski'), L('board'), s);
    }
    drag(dx) { this.push += dx; this.spin = dx; }
    wheel(d) { this.zm = clamp(this.zm * Math.exp(d), .55, 1.5); }
    pick(slot) { if (slot !== this.cur) { this.cur = slot; this.push = 0; this.zm = 1; } }
    // 这一帧镜头该看哪儿：返回世界坐标的目标点、距离、高差
    update(dt, base, yaw) {
      const q = LOOK[this.cur] || LOOK.suit, D = r => damp(0, 1, r, dt); this.base = [base[0], base[1] - .045, base[2]]; const goal = q.turn + this.push; this.turn += wrap(goal - this.turn) * D(6.5); if (Math.abs(this.push) > TAU) this.push = wrap(this.push);
      this.lift = damp(this.lift, this.cur === 'glove' ? 1 : 0, 5.5, dt); this.zoom = damp(this.zoom, this.zm, 9, dt); this.yaw = yaw + PI + this.turn; const w = q.barrel ? this.barrelAt(yaw, [0, .52, 0]) : this.world(q.at); this.at = this.fresh ? w : mix(this.at, w, D(5.5)); this.d = this.fresh ? q.d : damp(this.d, q.d, 5.5, dt); this.up = this.fresh ? q.up : damp(this.up, q.up, 5.5, dt); this.fresh = 0; return { at: this.at, d: this.d * this.zoom, up: this.up };
    }
    world(p) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), b = this.base; return [b[0] + c * p[0] - s * p[2], b[1] + p[1], b[2] + s * p[0] + c * p[2]]; }
    barrelAt(yaw, p) { const b = this.base, c = Math.cos(yaw), s = Math.sin(yaw), x = -1.02, f = .25; return [b[0] + c * x + s * f + p[0], b[1] + p[1], b[2] + s * x - c * f + p[2]]; }
    // 头灯在哪、朝哪照（头灯那一页真的亮起来）
    beam() { return this.lampAt || { p: this.world([0, 1.7, -.15]), d: norm(sub(this.world([0, .6, -3]), this.world([0, 1.7, -.15]))) }; }
    draw(t, yaw) {
      const R = this.R, lv = this.lv, ride = lv.ride ? 1 : 0, bt = ride ? 'sboot' : 'boot', W = tint(M.yaw(this.yaw, this.base)), br = Math.sin(t * 1.55), sw = noise(t * .16, 3), wm = m => tint(M.mul(W, m)), put = (n, m, D) => R.add('kit_' + n, D ? W.slice() : wm(m), 1, D);
      // 站着：重心在右腿上，左脚往外撇一点，胸口跟着呼吸
      const ft = [-1, 1].map(e => M.yaw(e < 0 ? -.34 : .12, [e * (e < 0 ? .165 : .120), -SOLE[bt] - .014, e < 0 ? -.045 : .035])), an = ft.map(m => M.at(m, HR.JOINT[bt].p)), pr = .030 + .012 * sw, po = [.020 + .012 * sw, (ride ? .905 : .940) - .001 * br, .035], pel = { x: norm([Math.cos(pr), Math.sin(pr), .04]), y: null, z: null, o: po }; pel.y = norm(sub([0, 1, 0], mul(pel.x, pel.x[1]))); pel.z = cross(pel.x, pel.y);
      const th = -.015 + .008 * br, cr = -.022 - .010 * sw, cy = norm([Math.sin(-cr), Math.cos(cr), -th]), cx = norm(sub([1, 0, -.03], mul(cy, dot([1, 0, -.03], cy)))), che = { x: cx, y: cy, z: cross(cx, cy), o: [po[0], po[1] + .003 * br, po[2]] }, C = M.basis(che.x, che.y, che.z, che.o), sh = [0, 1].map(k => M.at(C, HR.SIDE[k].S));
      // 头：慢慢左右看，看手套的时候低头看自己的手
      const lk = this.lift, ly = lerp(.26 * noise(t * .11, 7) + .10 * noise(t * .31, 2), -.34, lk), lp = lerp(-.02 + .05 * noise(t * .13, 11), -.26, lk), H = M.mul(M.mul(C, M.yaw(ly, NECK)), M.rx(lp)), Hh = M.mul(H, M.basis([1, 0, 0], [0, 1, 0], [0, 0, 1], HEAD));
      const arm = [], G = [];
      // 右手：从外侧扣住立着的板
      const bx = ride ? .415 : .372, bz = ride ? -.215 : -.185, half = ride ? .128 : .0445, gh = ride ? 1.10 : 1.08, lean = ride ? .030 : .022, X0 = [bx - gh * lean, gh, bz + gh * .01];
      { const E = add(X0, [half, 0, 0]), hint = [.75, -.62, .35]; let Z = [.1, -.1, 1], X, Y, wr = E; for (let i = 0; i < 4; i++) { Z = norm(Z); Y = norm(sub([1, .10, .12], mul(Z, dot([1, .10, .12], Z)))); X = cross(Y, Z); wr = add(E, add(mul(Y, .019), mul(Z, .066))); const w = add(wr, mul(Z, .030)), el = SKI.elbow(sh[1], w, HR.U, HR.F, hint); Z = mix(norm(sub(el, wr)), [.05, 0, 1], .42); } arm[1] = { S: sh[1], W: add(wr, mul(Z, .030)), hint }; G[1] = ['griR', M.basis(X, Y, Z, wr), 'gloR']; }
      // 左手：双板时握着一根杖；看手套时抬到胸前翻过来看；单板时垂在身侧
      { const hint0 = [-.70, -.62, .42], J = HR.JOINT.handL, ph = [-.330, 1.050, -.235], pd = norm([-.05, -1, -.02]); let a0 = null;
        if (!ride) { const Yp = mul(pd, -1); let wr = ph, X, Y, Z; for (let i = 0; i < 4; i++) { const el = SKI.elbow(sh[0], wr, HR.U, HR.F, hint0), back = norm(sub(el, i ? wr : ph)), fl = norm(sub(back, mul(Yp, dot(back, Yp)))); Z = norm(mix(fl, back, .62)); Y = norm(sub(Yp, mul(Z, dot(Yp, Z)))); X = cross(Y, Z); wr = add(ph, add(add(mul(X, J.p[0]), mul(Y, J.p[1])), mul(Z, J.p[2]))); } a0 = { W: wr, m: M.basis(X, Y, Z, ph) }; let Zp = norm(sub(Z, mul(Yp, dot(Z, Yp)))); this.poleM = M.basis(cross(Yp, Zp), Yp, Zp, ph); }
        const f0 = norm([.10, -1, -.10]), rest = { o: [-.262, .800 + .003 * br, -.085], f: f0, up: [-.92, 0, -.38] }, show = { o: [-.150, 1.245 + .004 * br, -.345], f: norm([.60, .72, -.18]), up: norm([.10, .12, -1]) }, k = ride ? lk : smooth(.02, 1, lk), A = ride ? rest : { o: [-.315, 1.08, -.215], f: norm([.05, -.25, -1]), up: [-.9, .4, 0] }, o = mix(A.o, show.o, k), f = norm(mix(A.f, show.f, k)), Z = mul(f, -1), Y = norm(sub(mix(A.up, show.up, k), mul(Z, dot(mix(A.up, show.up, k), Z)))), X = cross(Y, Z), hint = norm(mix(hint0, [-.85, -.95, .10], lk));
        if (!ride && lk < .02) { arm[0] = { S: sh[0], W: a0.W, hint: hint0 }; G[0] = ['handL', a0.m, 'handL']; } else { arm[0] = { S: sh[0], W: add(o, mul(Z, .030)), hint }; G[0] = ['gloL', M.basis(X, Y, Z, o), 'gloL']; } }
      const J = this.J = HR.solve({ pel, che, arm, leg: [0, 1].map(k => ({ H: add(po, add(add(mul(pel.x, HR.SIDE[k].H[0]), mul(pel.y, HR.SIDE[k].H[1])), mul(pel.z, HR.SIDE[k].H[2]))), A: an[k], hint: [k ? .16 : -.34, .1, -1] })) }, this.J), D = HR.duals(J);
      for (const n of ['suit', 'trim', 'rig']) put(n, null, D); [0, 1].forEach(k => { put('foot' + 'LR'[k], null, HR.pair(ft[k], HR.JOINT[bt], an[k], norm(sub(J.j[k].leg.E, an[k])), .62)); const [n, m, j] = G[k]; put(n, null, HR.pair(m, HR.JOINT[j], arm[k].W, norm(sub(J.j[k].arm.E, arm[k].W)))); });
      put('hood', Hh); put('helmet', Hh); put('pack', M.mul(C, M.basis([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, .015, .205]))); put('tanks', C);
      { const rel = (m, p) => { const q = HR.Qm([m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]), o = sub(M.at(m, p), HR.qr(q, p)), d = HR.qm([o[0] / 2, o[1] / 2, o[2] / 2, 0], q); return [...q, ...d]; }, a = M.mul(H, M.basis([1, 0, 0], [0, 1, 0], [0, 0, 1], mul(NECK, -1))); put('hose', null, new Float32Array([...rel(a, INLET), ...rel(C, INLET)])); }
      // 板竖在右手边，板头朝上，板面朝前；双板底对底
      const up = norm([-lean, 1, .01]), F = norm(sub([0, 0, -1], mul(up, dot([0, 0, -1], up)))), Zk = mul(up, -1), L = ride ? .735 : .775;
      if (ride) put('board', M.basis(cross(F, Zk), F, Zk, add([bx, 0, bz], mul(up, L - .02)))); else for (const k of [1, 0]) { const Yk = mul(F, k ? 1 : -1), m = wm(M.basis(cross(Yk, Zk), Yk, Zk, add(add([bx, 0, bz], mul(up, L)), mul(Yk, .0015)))); m[3] = k; R.add('kit_ski', m, 1); }
      if (!ride) { put('pole', this.poleM); const q = norm([.10, 1, -.03]), Zq = norm(sub([0, 0, 1], mul(q, dot([0, 0, 1], q)))); put('pole', M.basis(cross(q, Zq), q, Zq, [-.480, 1.060, -.140])); }
      { const o = this.barrelAt(yaw, [0, 0, 0]); R.add('kit_barrel', tint(M.yaw(yaw + .5, o)), 1); R.add('kit_wax', tint(M.yaw(yaw - .35, add(o, [0, .472, 0]))), 1); }
      { const m = M.mul(W, Hh), p = M.at(m, [0, .068, -.172]); this.lampAt = { p, d: norm(sub(M.at(m, [0, -.30, -.90]), p)) }; }
    }
  }
  SKI.Kit = Kit; SKI.KIT_LOOK = LOOK;
  if (typeof module !== 'undefined') module.exports = SKI;
})(typeof window !== 'undefined' ? window : globalThis);
