// 第一人称的身体：一整条连着弯的袖子和裤腿、带拉链口袋的上身、安全带和背包、会握东西的手。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, sat, smooth, noise } = SKI, V = SKI.V, { Mesh, solid, spline, hex, STRIDE } = SKI.MK, PI = Math.PI, TAU = PI * 2;
  const DARK = 0x1c2026, WEB = 0x14161a;
  // 羽绒衣料的一格一格：绗缝不是等深的一圈沟，深浅、鼓法每格都不一样，缝线也略斜
  const puff = (v, a, sd, dep) => { const id = Math.floor(v), f = v - id, s = Math.pow(Math.max(0, Math.sin(PI * f)), .55); return 1 - dep * (.55 + .55 * noise(id * 3.1 + sd, Math.cos(a) * 1.3 + 4)) * (1 - s) + .030 * s * noise(Math.cos(a) * 1.7 + id * 1.9 + sd, Math.sin(a) * 1.7 + f * .8); };
  // 一片布：y 从 y0 到 y1，角度从 a0 到 a1；at(y, a) 给出那一点
  const sheet = (m, y0, y1, n, a0, a1, k, at, uv) => m.loft(Array.from({ length: n + 1 }, (_, i) => { const y = lerp(y0, y1, i / n); return Array.from({ length: k + 1 }, (_, j) => at(y, lerp(a0, a1, j / k))); }), a1 - a0 > 6.28, (s, t) => uv(lerp(y0, y1, s), lerp(a0, a1, t)));
  const prof = K => y => { let i = 0; while (i < K.length - 2 && y > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], t = sat((y - a[0]) / (b[0] - a[0])), e = t * t * (3 - 2 * t); return a.slice(1).map((v, q) => lerp(v, b[q + 1], e)); };

  // ---------- 袖子：原点在肘，+Y 到肩，−Y 到腕，肘弯朝 −Z ----------
  const ARM = prof([[-.300, .034], [-.262, .040], [-.222, .046], [-.17, .0545], [-.08, .0595], [0, .0620], [.10, .0650], [.20, .0700], [.29, .0780], [.33, .0760], [.365, .056], [.383, .004]]);
  function sleeve(m, c, dark, knit) {
    const B = -.075, step = .066, SE = .45, r0 = (y, a) => ARM(y)[0] * (1 + .030 * noise(Math.cos(a) * 1.2 + y * 7, Math.sin(a) * 1.2 + 3)), V0 = (y, a, h) => (y + .011 * Math.cos(a - .7)) / step + (h ? .46 : 0) + 7;
    const at = h => (y, a) => { const e = Math.min(1, Math.min(a - SE - (h ? PI : 0), SE + (h ? TAU : PI) - a) / .16), edge = .945 + .055 * Math.sqrt(Math.max(0, e)), r = r0(y, a) * puff(V0(y, a, h), a, h * 9, .085) * edge; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
    m.color(c).set(.42, 0, B, 7); for (const h of [0, 1]) sheet(m, -.292, .383, 118, SE + h * PI, SE + PI + h * PI, 20, at(h), (y, a) => [a * .062, V0(y, a, h)]);
    // 两片布之间的直缝，压着一道细牙边
    m.color(V.mul(hex(c), .62)).set(.6, 0, B, 0); for (const a of [SE, SE + PI]) m.tube(Array.from({ length: 70 }, (_, i) => { const y = lerp(-.29, .35, i / 69), r = r0(y, a) * .948; return [Math.cos(a) * r, y, Math.sin(a) * r]; }), .0016, 6);
    // 光面补强：肩头、肘后、小臂外侧，料子厚，不绗缝
    const pan = (y0, y1, ac, aw, n, k, up) => sheet(m, y0, y1, n, ac - aw, ac + aw, k, (y, a) => { const u = (y - y0) / (y1 - y0) * 2 - 1, v = (a - ac) / aw, e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 7)), .5) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v), 9)), .5), r = ARM(y)[0] * (1.004 + .020 * noise(a * 1.4 + y * 11, y * 9)) + lerp(-.007, up, e); return [Math.cos(a) * r, y, Math.sin(a) * r]; }, (y, a) => [a * .062, .5 + (y - (y0 + y1) / 2) * .9]);
    m.color(dark || DARK).set(.62, 0, B, 7); pan(.170, .372, SE + PI * .5 - .35, 1.75, 34, 26, .0042); pan(-.085, .070, PI / 2, .92, 26, 16, .0040);
    // 肩头盖一整块补强布，纹路平铺，收口的地方才不会皱成一朵花
    { const Y0 = .312, H = .0785, rc = y => { const t = (y - Y0) / H; return lerp(.070, .0835 * Math.sqrt(Math.max(0, 1 - t * t)), Math.min(1, t / .05)); }; sheet(m, Y0, Y0 + H, 22, 0, TAU, 44, (y, a) => { const r = rc(y) * (1 + .018 * noise(Math.cos(a) * 2, Math.sin(a) * 2 + y * 9)); return [Math.cos(a) * r, y, Math.sin(a) * r]; }, (y, a) => { const r = rc(y) + (y - Y0) * -.4; return [.5 + Math.cos(a) * r * .8, .5 + Math.sin(a) * r * .8]; }); m.color(V.mul(hex(c), .8)).set(.6, 0, B, 0).tube(Array.from({ length: 41 }, (_, i) => { const a = i / 40 * TAU, r = .0805; return [Math.cos(a) * r, Y0 + .007, Math.sin(a) * r]; }), .0011, 5); }
    m.color(dark || DARK).set(.8, 0, B, 14); sheet(m, -.306, -.284, 5, 0, TAU, 30, (y, a) => { const r = .0355 + .0028 * Math.sin((y + .306) / .022 * PI) + .0004 * Math.sin(a * 40); return [Math.cos(a) * r, y, Math.sin(a) * r]; }, (y, a) => [y * 280, a * 9]);
    // 吃饭时手腕弯得多，袖口朝着眼睛：里面鼓着一截毛线手套
    if (knit) { m.color(knit).set(.9, 0, B, 14); m.loft([[-.3200, .003], [-.3188, .0140], [-.3155, .0232], [-.3105, .0300], [-.3040, .0344], [-.2960, .0350]].map(([y, r]) => Array.from({ length: 31 }, (_, i) => { const a = i / 30 * TAU; return [Math.cos(a) * r, y, Math.sin(a) * r]; })), false, (s, t) => [s * 12, t * 40]); return; }
    // 袖口往里收，箍住手套，不留一圈黑洞
    m.color(V.mul(hex(0x3a3f46), .55)).set(.9, 0, B, 14); m.loft([[-.3055, .0350], [-.3035, .0305], [-.2985, .0240], [-.291, .0165], [-.286, .004]].map(([y, r]) => Array.from({ length: 31 }, (_, i) => { const a = i / 30 * TAU; return [Math.cos(a) * r, y, Math.sin(a) * r * .86]; })), false, (s, t) => [s * 12, t * 40]);
  }
  // ---------- 上身、腿、袖子现在是一整件，见 hero.js；这里只在它表面上找点 ----------
  const HR = SKI.HERO, onBody = (y, a, k, up) => HR.onT(y, a, up || 0), stick = (p, up) => { for (let i = 0; i < 10; i++) { const e = .003, f = HR.body, d = f(p[0], p[1], p[2]), n = V.norm([f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)]); p = V.add(p, V.mul(n, (up - d) * .8)); } return p; };
  // 安全带、主锁、背包和肩带、氧气管：滑雪时才背
  function rig(m, c, acc, worn) {   // worn：营地里站着的人，背包、气瓶和管子另外画
    const fr = -PI / 2, ring = (y, dy, up, h, t, col, n) => { m.color(col).set(.75, 1, 0, 13).tube(Array.from({ length: (n || 56) + 1 }, (_, i) => { const a = i / (n || 56) * TAU; return onBody(y + dy * Math.sin(a), a, 1, up); }), [t, h], 9, { open: true, up: [0, 1, 0], uv: (s, q) => [q * h * 2.4, s * 1.05] }); };
    ring(.050, -.012, .0085, .0245, .0060, 0x23272d); ring(.050, -.012, .0150, .0125, .0020, WEB); ring(.066, -.012, .0148, .0020, .0014, acc);
    const L = Array.from({ length: 33 }, (_, i) => { const u = i / 32 * TAU, o = onBody(.045, fr, 1, .030); return [o[0] + Math.sin(u) * .005, .040 + Math.cos(u) * .038, o[2] - .001 + .007 * Math.sin(u * 2)]; }); m.color(0xc23a28).set(.7, 1, 0, 13).tube(L, [.0030, .0085], 8, { open: true, up: [1, 0, 0], uv: (s, q) => [q * .02, s * .2] });
    const loop = (P, r, col) => { m.color(col).set(.2, 1, 0, 10).tube(P, r, 9, { open: true }); }, oval = (o, w, h, tl) => Array.from({ length: 29 }, (_, i) => { const u = i / 28 * TAU; return [o[0] + Math.cos(u) * w * (1 + .18 * Math.sin(u)), o[1] + Math.sin(u) * h, o[2] + Math.cos(u) * w * tl - .002]; });
    { const o = onBody(.0, fr, 1, .040); loop(oval([o[0], o[1] - .010, o[2]], .021, .036, .3), .0044, 0xc2c7cd); m.color(acc).set(.3, 1, 0, 10).tube([[o[0] + .0215, -.032, o[2] + .004], [o[0] + .0225, .006, o[2] + .004]], .0068, 12); }
    for (const [a, y, col] of [[-.30, .008, 0xb23a30], [-.14, .006, 0xc2c7cd], [PI + .24, .008, 0xd9a23c]]) { const o = onBody(y + .025, a, 1, .020); loop(oval([o[0], o[1] - .040, o[2]], .015, .032, .8), .0036, col); }
    m.color(0x15171b).set(.4, 0, 0, 16).box(onBody(.050, fr + .34, 1, .019), [.034, .026, .008], .003); m.color(0xc2c7cd).set(.2, 1, 0, 10).box(onBody(.050, fr + .34, 1, .024), [.020, .016, .004], .001);
    // 大腿上的安全带腿环，前面一根布条连到腰带
    for (const k of [0, 1]) { const e = HR.SIDE[k].e, S0 = a => .150 + .030 * Math.sin(a + 2.4), lp = (up, h, t, col) => m.color(col).set(.75, 1, 0, 13).tube(Array.from({ length: 49 }, (_, i) => { const a = i / 48 * TAU; return HR.onL(k, 1, S0(a), a, up); }), [t, h], 9, { open: true, up: HR.SIDE[k].leg.Y, uv: (p, q) => [q * h * 2.4, p * .62] }); lp(.0070, .0225, .0058, 0x23272d); lp(.0128, .0115, .0020, WEB);
      m.color(WEB).set(.75, 1, 0, 13).tube(Array.from({ length: 11 }, (_, i) => { const t = i / 10; return stick([e * lerp(.030, .062, t), lerp(.030, -.115, t), -.16], .012); }), [.0020, .0095], 8, { up: [1, 0, 0], uv: (p, q) => [q * .02, p * .15] }); }
    // 肩带：厚垫 + 织带 + 调节扣，贴着胸口和肩头走
    for (const s of [-1, 1]) {
      const P = spline([[s * .128, .440, .115], [s * .118, .500, .060], [s * .116, .512, -.005], [s * .118, .480, -.075], [s * .122, .415, -.125], [s * .128, .335, -.140], [s * .142, .255, -.132], [s * .165, .185, -.095], [s * .186, .150, -.030], [s * .176, .115, .055], [s * .150, .085, .125]].map(p => stick(p, .0085)), 7).map(p => stick(p, .0085)), wd = t => lerp(.0290, .0150, smooth(.62, .80, t));
      m.color(0x22262c).set(.75, 0, 0, 14); { const Q = P.map(p => { const e = .003, f = HR.body; return V.norm([f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)]); }), n = P.length - 1, off = (i, u, h) => { const t = V.norm(V.sub(P[Math.min(n, i + 1)], P[Math.max(0, i - 1)])), x = V.norm(V.cross(t, Q[i])); return stick(V.add(P[i], V.mul(x, u)), h); }, row = (w, h0, h1, g) => P.map((_, i) => { const t = i / n, o = []; for (let c = 0; c <= 12; c++) { const u = c / 12 * 2 - 1, k = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 4)), .5); o.push(off(i, u * w(t) * s, lerp(h0, h1, k) * (g ? g(t) : 1))); } return o; });
        m.loft(row(wd, .0005, .0155, t => lerp(1, .62, smooth(.6, .85, t))), false, (p, q) => [p * 190, q * 34]); m.color(WEB).set(.75, 1, 0, 13).loft(row(() => .0115, .0135, .0178, t => lerp(1, .66, smooth(.6, .85, t))), false, (p, q) => [q * .026, p * .4]); m.color(acc).set(.7, 1, 0, 13).tube(P.map((_, i) => off(i, .0125 * s, lerp(.0178, .0118, smooth(.6, .85, i / n)))), [.0012, .0018], 6, { uv: (p, q) => [q * .01, p * .4] }); }
      const b = stick(P[44], .020); m.color(0x101215).set(.4, 0, 0, 16).box(b, [.034, .020, .010], .003);
      m.color(WEB).set(.75, 1, 0, 13).tube([0, 1, 2].map(q => stick([b[0] - s * .002 * q, b[1] - .010 - q * .011, b[2] - .01], .016 - .003 * q)), [.0012, .0085], 6, { up: [1, 0, 0], uv: (p, q) => [q * .02, p * .1] });
    }
    { const y = .372, A = spline([[-.122, y, -.150], [-.060, y - .004, -.162], [0, y - .006, -.164], [.060, y - .004, -.162], [.122, y, -.150]].map(p => stick(p, .016)), 5), bk = A[10]; m.color(WEB).set(.75, 1, 0, 13).tube(A, [.0015, .0080], 7, { up: [0, 1, 0], uv: (p, q) => [q * .018, p * .25] }); m.color(0x101215).set(.4, 0, 0, 16).box([0, bk[1], bk[2] - .004], [.040, .022, .011], .003); m.color(acc).set(.35, 0, 0, 16).box([0, bk[1], bk[2] - .0105], [.012, .012, .003], .001); }
    // 对讲机插在左肩带上
    { const o = stick([-.124, .420, -.14], .030); m.with(p => [p[0] + o[0] + .128, p[1] + o[1] - .428, p[2] + o[2] + .146], () => { m.color(0x16181c).set(.45, 0, 0, 16).box([-.128, .428, -.146], [.044, .078, .022], .005); m.color(0x0b0c0e).set(.8, 0, 0, 13).box([-.128, .440, -.1585], [.030, .034, .002], .001); m.color(0x15171b).tube([[-.144, .464, -.146], worn ? [-.146, .530, -.136] : [-.145, .478, -.142]], [.0040, .0032], 9); m.color([.9, .05, .02], .8).set(.3, 0, 0, 0).ball([-.115, .462, -.158], .0024, 8, 5); }); }
    if (worn) return;
    // 氧气管：从背包右侧绕过腋下，夹在右肩带上，再上到面罩
    const HP = [[.130, .300, .175], [.200, .270, .080], [.196, .250, -.030], [.172, .280, -.105], [.142, .345, -.150], [.124, .410, -.150], [.120, .470, -.120]].map((p, i) => i ? stick(p, i < 4 ? .014 : .030) : p), HO = spline(HP.concat([[.118, .540, -.105], [.108, .620, -.050], [.096, .690, .010]]), 30); m.color(0x343a42).set(.45, 0, 0, 16).tube(HO, t => .0098 + .0014 * Math.sin(t * 430), 12); m.color(acc).set(.35, 0, 0, 16).box(V.add(HP[5], [.004, -.02, -.002]), [.024, .012, .026], .003);
    // 背包：贴着背，顶上露出气瓶口，侧面有压缩带
    const pk = (y, k) => { const t = (y - .02) / .53, w = .150 * (1 - .25 * Math.pow(Math.abs(t * 2 - 1), 5)), d = .150 * (1 - .28 * Math.pow(Math.abs(t * 2 - 1), 4)); const a = k * TAU, c1 = Math.cos(a), s1 = Math.sin(a), q = .52, f = 1 + .025 * noise(c1 * 2 + y * 9, s1 * 2); return [Math.sign(c1) * Math.pow(Math.abs(c1), q) * w * f, y, .205 + Math.sign(s1) * Math.pow(Math.abs(s1), q) * d * .62 * f]; };
    const K = []; for (let i = 0; i <= 34; i++) { const y = lerp(.02, .55, i / 34); K.push(Array.from({ length: 48 }, (_, j) => pk(y, j / 48))); } m.color(0x2a2f37).set(.6, 0, 0, 7).loft(K, true, (s, t) => [t * .9, 100 + s * .53]).cap(K[0]).cap(K[34], true);
    for (const y of [.14, .30, .44]) m.color(WEB).set(.75, 1, 0, 13).tube(Array.from({ length: 49 }, (_, j) => { const p = pk(y, j / 48); return [p[0] * 1.012, y, .205 + (p[2] - .205) * 1.03]; }), [.0016, .0095], 7, { open: true, up: [0, 1, 0], uv: (s, q) => [q * .02, s * 1] }); m.color(acc).set(.5, 0, 0, 7).box([0, .50, .304], [.10, .03, .004], .002); void c;
  }

  const one = (fn, cr) => { const m = new Mesh(); fn(m); return m.done(cr || 62); };
  const ACCS = [0xb23a30, 0x2f8f9f, 0xff7a2f, 0xe2462f, 0xe9b44c, 0xf2f4ee, 0x2a2d32, 0xd98a5a], RIGW = (x, y, z) => z > .108 && y > -.02 && Math.abs(x) < .165 ? 'pack' : Math.abs(x) > .105 && y > .06 && y < .30 && !(Math.abs(x) > .17 && z < -.09) ? 'strap' : (z > .06 && y > .05 && y < .30) || (Math.abs(x) < .050 && y < .20 && z < 0) || y > .53 ? 'body' : undefined;
  // 一整个人：衣服、拼布拉链、安全带背包，都按同一套骨头弯
  SKI.SUIT_ACC = ACCS; SKI.wornRig = (suit, tier) => HR.skinify(one(m => rig(m, suit, ACCS[tier || 0], 1)), RIGW);
  SKI.bodyMeshes = (suit, tier, bare) => { const acc = ACCS[tier || 0], M = { suit: HR.suit(suit), trim: HR.skinify(one(m => HR.trims(m, { acc, bare }))) }; if (!bare) M.rig = HR.skinify(one(m => rig(m, suit, acc)), RIGW); return M; };
  SKI.sleeve = c => one(m => sleeve(m, c, 0x3a3f46));
  // 关节在中间的一条肢体：从 S 到 W，上段 l1 下段 l2，关节朝 hint 顶出去。够不着时肩膀往前送
  SKI.limbM = (S, W, l1, l2, hint, tilt) => {
    let d = V.sub(W, S), l = V.len(d), R = (l1 + l2) * .992; if (l > R) S = V.sub(W, V.mul(d, R / l)); const E = SKI.elbow(S, W, l1, l2, hint), Y = V.norm(V.sub(S, E)), D = V.norm(V.sub(W, E)), th = Math.acos(clamp(-V.dot(Y, D), -1, 1)); let Z = V.sub(V.mul(Y, V.dot(D, Y)), D); if (V.len(Z) < .06) Z = V.sub(hint, V.mul(Y, V.dot(hint, Y))); Z = V.norm(Z); const X = V.cross(Y, Z), m = SKI.M.basis(X, Y, Z, E); void tilt;
    m[3] = m[7] = m[11] = 1; m[15] = th; m.E = E; m.S = S; return m;
  };

  // ================= 姿势：脚踩在板上，手在胸前，中间的膝、胯、背、肩、肘全都算出来连上 =================
  const { add, sub, mul, dot, cross, norm, mix } = { add: V.add, sub: V.sub, mul: V.mul, dot: V.dot, cross: V.cross, norm: V.norm, mix: V.mix }, M = SKI.M, { damp, wrap } = SKI, tint = SKI.tintRec, Spring = SKI.Spring;
  const ARMU = HR.U, ARML = HR.F, SC = 1, clampV = (a, m) => a.map(v => clamp(v, -m, m));
  const spin = (ax, a) => { const c = Math.cos(a), s = Math.sin(a); return q => { const p = dot(q, ax), k = cross(ax, q); return [q[0] * c + k[0] * s + ax[0] * p * (1 - c), q[1] * c + k[1] * s + ax[1] * p * (1 - c), q[2] * c + k[2] * s + ax[2] * p * (1 - c)]; }; };
  Object.assign(SKI.Stage.prototype, {
    skier(dt) {
      const s = this.sim, C = this.cam, F = s.frame(), G = this.G = [], v = s.v, half = this.half; if (s.phase === 'crash') { this.flail(dt); return; } if (this.board) { this.boarder(dt); return; }
      const push = (n, m, near, bn) => G.push(['me_' + n, m, near, bn]); this.hq = { arm: [], leg: [] };
      // 陡坡上低头才看得到自己的板；向前看时把下半身绕眼睛略微抬起来，板尖总在画面下沿
      const Nn = s.grounded ? [s.nx, s.ny, s.nz] : norm(cross(F.r, F.d)), w = this.stance(); let base = this.foot;
      const fl = s.grounded ? 0 : s.flip, Y = this.sty; let d = F.d, n = Nn, r = F.r, turnF = q => q; if (!s.grounded) {
        const hv = Math.hypot(s.vx, s.vz), a = clamp(Math.atan2(s.vy, Math.max(hv, 3)) * .55, -.7, .4) + fl + .10 + .52 * Y.safety + .92 * Y.truck + .16 * Y.eagle + .52 * Y.cross; r = [Math.cos(s.yaw), 0, Math.sin(s.yaw)]; turnF = spin(r, fl);
        d = [Math.sin(s.yaw) * Math.cos(a), Math.sin(a), -Math.cos(s.yaw) * Math.cos(a)]; n = cross(r, d); this.airD = d; const f0 = [Math.sin(s.yaw), 0, -Math.cos(s.yaw)];
        base = add(C, turnF(add(sub(this.foot, sub(C, this.turnOff)), add([0, .50 * Y.safety + .50 * Y.truck + .30 * Y.cross + .24 * Y.eagle + .26 * Y.tuck, 0], mul(f0, .16 * Y.safety + .20 * Y.truck + .22 * Y.cross + .10 * Y.eagle + .10 * Y.tuck))))); }
      const tip = sub(add(base, mul(d, .98)), C), ang = Math.atan2(-dot(tip, this.u0), dot(tip, this.f0)), want = clamp((ang < -1.6 ? ang + TAU : ang) - half * .72, 0, 1.25) * (1 - smooth(.3, .95, Math.abs(this.free[0]))); this.delta = damp(this.delta, want, 14, dt); const rot = this.rot = spin(this.r0, this.delta), rotH = spin(this.r0, this.delta * .72);
      this.trunk(dt, turnF); const T = this.T; this.extras(push); void T;
      const edge = clamp(s.lean * 1.05, -.95, .95), air = s.grounded ? 0 : sat(s.airT * 3); this.edgeK = edge;
      for (const k of [-1, 1]) {
        const inner = k * s.lean > 0, st = (inner ? 1 : -1) * Math.abs(s.lean) * .11, ch = s.grounded ? noise(this.time * 21 + k * 9, k) * .006 * sat(v / 16) * (1 + s.ice) : 0, yawO = s.plow * -k * .16 * (1 - sat(s.slip * 2)) + (air ? k * (.05 * Math.sin(this.time * 2.3) + .40 * Y.eagle - .36 * Y.cross) : 0), c1 = Math.cos(yawO), s1 = Math.sin(yawO);
        const d2 = add(mul(d, c1), mul(r, s1)), r2 = sub(mul(r, c1), mul(d, s1)), e = edge + s.plow * k * -.28 * (Math.abs(s.lean) < .2 ? 1 : .3) + (air ? k * (.06 - .34 * Y.eagle + .10 * Y.cross) : 0), ce = Math.cos(e), se = Math.sin(e), X = sub(mul(r2, ce), mul(n, se)), Y1 = add(mul(n, ce), mul(r2, se)), Z = mul(d2, -1);
        let p = add(base, add(mul(r, k * (w * (1 + air * .25) + (air ? .30 * Y.eagle + .03 * Y.cross : 0))), mul(d, st))); if (s.grounded) { const g0 = this.w.height(p[0], p[2]); p[1] = lerp(p[1], g0, .7) - .045 * this.deep * (1 - s.ice) + ch + (s.ladder ? .03 : 0); } else p = add(p, mul(n, .02 * k * Math.sin(this.time * 3) + (k > 0 ? .075 : 0) * Y.cross));
        // m[3] 是给雪板分左右用的，靴子得另拿一份，否则左脚会缺红色
        const rel = sub(p, C), m = tint(M.basis(rot(X), rot(Y1), rot(Z), rot(rel))); m[3] = k > 0 ? 1 : 0; if (k > 0) { const q = rot(n); this.R.skiN = [q[0], q[1], q[2], 1 - air]; } (this.skp = this.skp || [])[k > 0 ? 1 : 0] = q => rot(add(rel, add(add(mul(X, q[0]), mul(Y1, q[1])), mul(Z, q[2])))); (this.skd = this.skd || [])[k > 0 ? 1 : 0] = q => rot(add(add(mul(X, q[0]), mul(Y1, q[1])), mul(Z, q[2]))); push('ski', m, 0); this.hq.leg[k > 0 ? 1 : 0] = { m: ((mb) => { mb[3] = 1; return mb; })(m.slice()), n: 'boot', hint: norm(add(add(rot(d2), mul(rot(r2), k * .16)), mul(rot(n), .25))) };
      }
      this.arms(dt, push); this.body3(push, rotH);
    },
    // 手脚都定好了，把整个人连起来：胯夹在背和两条腿中间，够不着就整个胯挪过去，不是把腿拉断
    body3(push, turn, near) {
      const T = this.T, Q = this.hq, id = q => q, w = turn || id, A = Q.leg.map(l => M.at(l.m, HR.JOINT[l.n].p)), To = w(T.o), Tx = w(T.x), Ty = w(T.y), mid = mul(add(A[0], A[1]), .5), u = norm(sub(To, mid)), y = norm(mix(Ty, u, .38)), ax = sub(A[1], A[0]); let x = norm(mix(Tx, norm(ax), dot(ax, Tx) > 0 ? .38 : 0)); x = norm(sub(x, mul(y, dot(x, y)))); const z = cross(x, y); let o = sub(add(To, mul(Ty, .12)), mul(y, .12));
      const hip = k => add(o, add(mul(x, HR.SIDE[k].H[0]), add(mul(y, HR.SIDE[k].H[1]), mul(z, HR.SIDE[k].H[2])))); for (let i = 0; i < 6; i++) for (const k of [0, 1]) { const d = sub(A[k], hip(k)), l = V.len(d), t = clamp(l, .34, (HR.T + HR.L) * .985); if (Math.abs(t - l) > 1e-4) o = add(o, mul(d, 1 - t / l)); }
      const J = this.hj = HR.solve({ pel: { x, y, z, o }, che: T, arm: Q.arm, leg: [0, 1].map(k => ({ H: hip(k), A: A[k], hint: Q.leg[k].hint })) }, this.hj), I = tint(M.basis([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0])), D = HR.duals(J); near = near || 0;
      for (const n of ['suit', 'trim', 'rig']) push(n, I.slice(), near, D);
      [0, 1].forEach(k => { const l = Q.leg[k], j = J.j[k], a = Q.arm[k]; push(l.n, HR.unmat(l.m), near, HR.pair(l.m, HR.JOINT[l.n], A[k], norm(sub(j.leg.E, A[k])), .62)); if (a.m) push(a.n + (k ? 'R' : 'L'), HR.unmat(a.m), near, HR.pair(a.m, HR.JOINT[a.n + (k ? 'R' : 'L')], a.W, norm(sub(j.arm.E, a.W)))); if (a.pole) push('pole', a.pole, near); });
    },
    // 上身的朝向：跟着看的方向，前倾多少看姿势；腿往弯里倒得多，背倒得少
    trunk(dt, turnF) {
      const s = this.sim, q = this.tk || (this.tk = { th: .4, l: 0, y: 0 }), air = !s.grounded, pu = s.pushT > 0 && !air ? s.pushT * 1.12 % 1 : 0, dip = pu ? (pu < .38 ? 1 - smooth(0, .38, pu) : smooth(.38, 1, pu)) : 0;
      q.th = damp(q.th, .36 + .56 * s.tuck + .30 * s.charge - .10 * s.plow + .16 * s.bump + (air ? .22 * this.sty.tuck + .34 * this.sty.truck + .30 * this.sty.safety - .12 * this.sty.eagle : 0) + (pu ? .10 + .30 * dip : 0) + .03 * Math.sin(this.breath * TAU), 8, dt); q.l = damp(q.l, s.lean * .42 + s.wind * .05, 7, dt); q.y = damp(q.y, clamp(-s.steer * .09, -.2, .2), 5, dt);
      const y = this.cy - this.free[0] * .84 + q.y, up0 = air ? [0, 1, 0] : norm(mix([0, 1, 0], this.n, .55)), hz = [Math.sin(y), 0, -Math.cos(y)], r1 = norm(cross(hz, up0)), f1 = cross(up0, r1), cl = Math.cos(q.l), sl = Math.sin(q.l), up = add(mul(up0, cl), mul(r1, sl)), X = sub(mul(r1, cl), mul(up0, sl)), c = Math.cos(q.th), k = Math.sin(q.th);
      const x = turnF(X), Yt = turnF(add(mul(up, c), mul(f1, k))), z = turnF(sub(mul(up, k), mul(f1, c))), neck = add(mul(Yt, -.118), mul(z, .088)); this.T = { x, y: Yt, z, o: sub(neck, mul(Yt, .575)) };
    },
    onT(q) { const T = this.T; return add(T.o, add(add(mul(T.x, q[0] * SC), mul(T.y, q[1] * SC)), mul(T.z, q[2] * SC))); },
    // 胸前坐标：x 右 y 上 z 后，跟着镜头的朝向，但不跟抬头低头
    chest() { const p = this.basePitch, y = this.cy - this.free[0] * .84, cp = Math.cos(p), sp = Math.sin(p), f = [Math.sin(y) * cp, sp, -Math.cos(y) * cp], r = [Math.cos(y), 0, Math.sin(y)], u = cross(r, f), k = this.roll * .72, c = Math.cos(k), s = Math.sin(k); return { x: sub(mul(r, c), mul(u, s)), y: add(mul(u, c), mul(r, s)), z: mul(f, -1) }; },
    // 手的惯性：人往下一沉、一转身，手和杖慢半拍才跟上，左右手轻重不同，所以永远不会一起停住
    inertia(dt, inv) {
      const q = this.iner || (this.iner = { c: null, v: [0, 0, 0], a: [0, 0, 0], y: 0, w: 0, h: [new Spring([0, 0, 0], 95, 8.5), new Spring([0, 0, 0], 80, 7.4)], p: [new Spring([0, 0, 0], 74, 5.2), new Spring([0, 0, 0], 62, 4.6)] }), C = this.cam, yaw = this.cy - this.free[0];
      let a = [0, 0, 0], wy = 0; if (q.c && dt > .001) { const vl = mul(sub(C, q.c), 1 / dt); if (V.len(sub(vl, q.v)) < 9) { a = mul(sub(vl, q.v), 1 / dt); wy = wrap(yaw - q.y) / dt; } q.v = vl; } q.c = C.slice(); q.y = yaw; q.a = mix(q.a, clampV(a, 45), 1 - Math.exp(-dt * 16)); q.w = damp(q.w, clamp(wy, -3, 3), 10, dt);
      const L = inv(q.a); return [0, 1].map(k => { const e = k ? 1 : -1, o = [-L[0] * .0034 - q.w * .036, -L[1] * .0046, -L[2] * .0024 - e * q.w * .030], m = k ? 1.12 : .92; q.h[k].to(clampV(mul(o, m), .085), dt); q.p[k].to(clampV([-L[0] * .020 - q.w * .20, L[1] * .006, -L[2] * .016 + Math.abs(q.w) * .05], .42), dt); return { h: q.h[k].x, p: q.p[k].x }; });
    },
    arms(dt, push) {
      const s = this.sim, B = this.chest(), v = s.v, t = this.time, out = q => add(add(mul(B.x, q[0]), mul(B.y, q[1])), mul(B.z, q[2])), inv = q => [dot(q, B.x), dot(q, B.y), dot(q, B.z)], I = this.inertia(dt, inv), g = s.grounded, lean = s.lean, al = Math.abs(lean);
      // 换刃时，弯内侧那只手点杖
      const st = Math.sign(s.steer) * (Math.abs(s.steer) > .20 ? 1 : 0); if (st && st !== this.lastSteer) { if (g && v > 4 && v < 29 && s.plow < .5 && this.lastSteer !== 0) this.plant[st > 0 ? 1 : 0] = { t: 0, q: clamp(1.25 - v / 40, .55, 1.15) }; this.lastSteer = st; }
      const pushT = s.pushT > 0 && g ? s.pushT * 1.12 : 0, cyc = pushT % 1; if (pushT && Math.floor(pushT + .62) !== this.pushN) { this.pushN = Math.floor(pushT + .62); this.out.push({ t: 'push' }); }
      const idle = this.idle = damp(this.idle || 0, g && v < .7 && !pushT && s.charge < .05 ? 1 : 0, 3.2, dt), rough = g ? sat((v - 5) / 26) * (1.15 - .5 * s.ice) + s.slip * sat(v / 18) * .8 : 0, open = smooth(.10, .52, al);
      // 停着的时候隔几秒会有个小动作：磕一下杖、活动活动手腕
      if (idle > .9) { const q = this.fid || (this.fid = { t: -2.5, k: 0, n: 0 }); q.t += dt; if (q.t > 1.5) { q.t = -3 - Math.random() * 5; q.k = Math.random() < .5 ? 0 : 1; q.n = Math.random() < .6 ? 0 : 1; } } else this.fid = null;
      for (const k of [0, 1]) {
        const e = k ? 1 : -1, H = this.hands[k], P = this.poles[k], N = (f, a, o) => noise(t * f + k * 37 + o, o * 3 + k * 5) * a, ins = e * lean > 0 ? al : 0, ots = e * lean < 0 ? al : 0, el = { v: 0 }; let h, p;
        // 巡航：弯里侧的手抬高往前送，外侧的手压低张开；速度快一点，手自然往前收
        h = [e * (.325 - .02 * sat(v / 30)) + e * (.085 * ots - .035 * ins) + N(.55, .030, 1), -.352 + .075 * ins - .050 * ots + N(.7, .026, 2) + .010 * Math.sin(this.breath * TAU + k), -.560 - .055 * ins - .035 * ots + N(.45, .034, 3)];
        p = [e * (.13 + .16 * ots) + N(.6, .11, 4), -.84, .50 + .16 * sat(v / 28) + N(.5, .13, 5) - .10 * ins];
        if (s.plow > .06) { const q = s.plow, w = N(1.7, .05, 6) * (1 + s.slip); h = mix(h, [e * (.46 + .05 * s.slip) + w * .5, -.235 + w + .07 * s.slip * (e * s.steer > 0 ? 1 : -1), -.44 - .06 * s.slip], q); p = mix(p, [e * .36, -.60, .72], q); }
        // 抱杖下蹲：直着冲时两手并在下巴前，一压弯外侧的手就要张开去找平衡
        if (s.tuck > .02 && !pushT) { const a = s.tuck, sp = open * (ots ? 1 : .42); h = mix(h, [e * lerp(.120, .36, sp) + N(.8, .012, 7), lerp(-.262, -.335, sp) + (ins ? .05 * open : 0) + N(1.1, .010, 8), lerp(-.520, -.545, sp) + N(.9, .014, 9)], a); p = mix(p, [e * lerp(.20, .34, sp), lerp(-.42, -.62, sp), .86], a); el.v = a * (1 - sp); }
        if (pushT) { const c2 = (cyc + (k ? .035 : 0)) % 1, a = c2 < .38 ? smooth(0, .38, c2) : 1 - smooth(.38, 1, c2); h = [e * lerp(.31, .25, a), lerp(-.60, -.17, a), lerp(-.06, -.58, a)]; p = [e * .06, lerp(-.50, -.96, a), lerp(.87, .20, a)]; }
        if (s.charge > .05 && g) h = mix(h, [e * .37, -.46, -.26], s.charge * .85);
        // 站着：两根杖戳在雪里，人撑在上面
        if (idle > .02) { const R = this.restP || (this.restP = [null, null]); const z0 = add(this.cam, out([e * .40, -.9, -.60])); if (!R[k] || idle < .4 || Math.hypot(R[k][0] - z0[0], R[k][2] - z0[2]) > .34) R[k] = [z0[0], this.w.height(z0[0], z0[2]), z0[2]]; let u = 0, tw = 0; const q = this.fid; if (q && q.t > 0 && q.k === k) { const b = Math.sin(Math.min(1, q.t / 1.5) * PI); if (q.n) tw = Math.sin(q.t * 7) * .5 * b; else u = Math.abs(Math.sin(q.t * 4.2)) * .085 * b; }
          const h1 = [e * .335 + N(.35, .012, 10), -.330 + u + .006 * Math.sin(this.breath * TAU), -.450 + N(.3, .012, 11)], tp = inv(sub(add(R[k], [0, u, 0]), this.cam)); h = mix(h, h1, idle); p = mix(norm(p), add(norm(sub(tp, h1)), [tw * .3, 0, tw * .2]), idle); }
        if (!g) { const a = sat(s.airT * 2.6), f = Math.sin(t * 5.1 + k * 2.4) * .06, f2 = Math.cos(t * 4.3 + k * 2.9) * .05, Y = this.sty, sp = clamp(s.spin / 5, -1, 1), q = Math.abs(sp); h = mix(h, [e * (.46 + f * .6), -.18 + f + .10 * clamp(-s.vy / 9, -.6, 1), -.42 + f2], a); p = mix(p, [e * .45 + f, -.66, .55 + f2 * 2], a);
          // 转体：外侧手甩到身后，里侧手抱过胸前；翻的时候两只手收到胸口
          if (q > .05) { h = mix(h, e * sp > 0 ? [e * .52, -.14, -.16] : [e * .08, -.25, -.44], q); p = mix(p, e * sp > 0 ? [e * .75, -.2, .5] : [e * .55, -.45, .55], q); } h = mix(h, [e * .20, -.34, -.40], Y.tuck * (1 - q)); p = mix(p, [e * .45, -.2, .85], Y.tuck);
          if (Y.eagle > .01) { h = mix(h, [e * (.54 + f * .4), .03 + f, -.44], Y.eagle); p = mix(p, [e * .85, -.25, .35], Y.eagle); } if (Y.cross > .01) { h = mix(h, [e * (.50 + f * .4), -.16 + f, -.38], Y.cross); p = mix(p, [e * .72, -.35, .55], Y.cross); }
          // 抓板：手真的落在那只板的外侧边上，杖顺着板放
          const G = Y.truck > .01 ? Y.truck : k ? Y.safety : 0; if (G > .01) { const K = this.skp[k], D = this.skd[k]; h = mix(h, inv(K(Y.truck > .01 ? [e * .068, .030, -.46] : [.074, .026, -.34])), G); p = mix(p, inv(D([e * .30, .10, 1])), G); } if (!k && Y.safety > .01 && Y.truck < .01) { h = mix(h, [-.54, .04 + f, -.30], Y.safety); p = mix(p, [-.70, .30, .50], Y.safety); } }
        // 点杖：手腕先把杖尖甩到前面，戳住的那一下手从上面越过去，再顺势往前收
        const pl = this.plant[k]; if (pl) { pl.t += dt; const T = pl.t / pl.q; if (T < .17) { const a = smooth(0, .17, T); h = [e * lerp(.33, .30, a), lerp(-.34, -.27, a), lerp(-.56, -.66, a)]; p = [e * -.02, -.84, lerp(.35, -.52, a)]; } else if (T < .40 && g) { if (!pl.tip) { const w = add(this.cam, add(out(H.x), mul(out(norm(P.x)), 1.1))); pl.tip = [w[0], this.w.height(w[0], w[2]), w[2]]; this.out.push({ t: 'plant', side: e }); H.v[1] += .35; for (let i = 0; i < 7; i++) this.grain(pl.tip, [s.vx * .3 + (Math.random() - .5) * 2, 1 + Math.random() * 1.4, s.vz * .3 + (Math.random() - .5) * 2], .4, .009); this.R.stamp(pl.tip[0], pl.tip[2], 0, 1, .03, .03, 1, .5, 1); } const a = (T - .17) / .23; h = [e * .33, -.30 + .03 * Math.sin(a * PI), lerp(-.62, -.40, a)]; const q = inv(sub(pl.tip, this.cam)); p = norm(sub(q, H.x)); if (p[2] > .85) pl.t = .41 * pl.q; } else if (T < .62 && g) { const a = smooth(.40, .62, T); h = mix([e * .35, -.40, -.36], h, a); p = mix([e * .12, -.52, .86], norm(p), a); } else this.plant[k] = null; }
        // 惯性、颤动、风：叠在姿势上面
        const lo = smooth(.35, 1.1, Math.abs(this.free[0])), fre = (1 - Math.max(pl ? .4 : 0, idle * .8)), buzz = rough * .0062; h = add(h, mul(I[k].h, fre * (1 - .35 * s.tuck))); h = add(h, [noise(t * 23 + k * 31, 5) * buzz, noise(t * 27 + k * 13, 8) * buzz * 1.5, 0]); p = add(norm(p), mul(I[k].p, fre)); p = add(p, [noise(t * 19 + k * 11, 3) * rough * .035, 0, noise(t * 17 + k * 7, 6) * rough * .045 + .004 * v * (g ? .5 : 1)]);
        if (lo > 0) h = [h[0], h[1] - .10 * lo, h[2] + .06 * lo];
        const gb = !g && (this.sty.truck > .02 || (k && this.sty.safety > .02)); H.k = pl ? 240 : gb ? 420 : 105; H.c = pl ? 22 : gb ? 36 : 13.5; P.k = pl ? 260 : 96; P.c = pl ? 24 : 11.5; H.to(h, dt); P.to(p, dt); this.arm1(k, e, H.x, norm(P.x), out, inv, push, el.v);
      }
    },
    // 肩、肘、腕、手、杖：小臂对准护腕，杖在手心里可以斜一点，手腕只弯到人能弯的程度
    arm1(k, e, h, p, out, inv, push, tk) {
      const pu = this.sim.pushT > 0 && this.sim.grounded ? 1 : 0, S = inv(this.onT(HR.SIDE[k].S)), hint = norm([e * (.90 - tk * .1), -.66 + tk * .1 + pu * .1, .42]), Yp = mul(p, -1), J = HR.JOINT[k ? 'handR' : 'handL']; let wr = h, el, Z = [0, 0, 1], Y = Yp, X;
      for (let i = 0; i < 3; i++) { // 手的朝向和小臂互相决定，来回几次就稳了
        el = SKI.elbow(S, wr, ARMU, ARML, hint); const back = norm(sub(el, i ? wr : h)), flat = sub(back, mul(Yp, dot(back, Yp))), fl = V.len(flat) < .05 ? [0, 0, 1] : norm(flat); Z = norm(mix(fl, back, .62)); Y = norm(sub(Yp, mul(Z, dot(Yp, Z)))); X = cross(Y, Z); wr = add(h, add(add(mul(X, J.p[0]), mul(Y, J.p[1])), mul(Z, J.p[2])));
      }
      let Zp = sub(Z, mul(Yp, dot(Z, Yp))); Zp = norm(Zp); const Xp = cross(Yp, Zp); void push;
      this.hq.arm[k] = { S: out(S), W: out(wr), hint: out(hint), m: tint(M.basis(out(X), out(Y), out(Z), out(h))), n: 'hand', pole: tint(M.basis(out(Xp), out(Yp), out(Zp), out(h))) };
    },
    flail(dt) {
      const s = this.sim, G = this.G = [], push = (n, m, near, bn) => G.push(['me_' + n, m, near, bn]), B = { x: this.r0, y: this.u0, z: mul(this.f0, -1) }, out = q => add(add(mul(B.x, q[0]), mul(B.y, q[1])), mul(B.z, q[2])), inv = q => [dot(q, B.x), dot(q, B.y), dot(q, B.z)], t = s.crashT, c = Math.cos(.5), k0 = Math.sin(.5);
      const Yt = out([0, c, -k0]), Zt = out([0, k0, c]); this.T = { x: B.x, y: Yt, z: Zt, o: sub(add(mul(Yt, -.118), mul(Zt, .088)), mul(Yt, .575)) }; this.hq = { arm: [], leg: [] };
      for (const k of [0, 1]) { const e = k ? 1 : -1, H = this.hands[k], P = this.poles[k]; H.k = 60; H.c = 8; H.to([e * (.30 + .24 * Math.sin(t * 9 + k * 2)), -.12 + .30 * Math.sin(t * 7.3 + k), -.42 + .16 * Math.cos(t * 8 + k)], dt); P.to([e * Math.sin(t * 8), Math.cos(t * 6 + k), .5 * Math.sin(t * 5)], dt); if (this.board) this.boardArm(k, e, H.x, [e * .3, 0, -.9], out, inv, push, 0, k === 0); else this.arm1(k, e, H.x, norm(P.x), out, inv, push, 0); }
      if (this.board) { this.flailBoard(push, out, inv, t); this.body3(push, null, 1); return; }
      for (const k of [-1, 1]) { const a = t * 6 + k, d = norm([Math.sin(a) * .5 + k * .4, Math.cos(a * .8), -.6]), r = norm(cross(d, [0, 0, 1])), n = cross(r, d), hip = this.onT([k * .10, 0, 0]), at = add(inv(hip), [k * .14 + Math.sin(a * .7) * .12, -.52 + Math.cos(a) * .10, -.28]), m = tint(M.basis(out(r), out(n), out(mul(d, -1)), out(at))), b = m.slice(); m[3] = k > 0 ? 1 : 0; this.R.skiN = null; push('ski', m, 0); this.hq.leg[k > 0 ? 1 : 0] = { m: b, n: 'boot', hint: out([k * .2, .2, -1]) }; } this.body3(push, null, 1);
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
