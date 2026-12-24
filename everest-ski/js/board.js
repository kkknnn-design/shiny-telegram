// 单板：板、绑带固定器、软靴、松开的手套、背包和雪蜡的模型，以及侧身站在板上的第一人称姿势。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, sat, smooth, noise } = SKI, V = SKI.V, { Mesh, spline, hex, STYLE, GLOVE } = SKI.MK, PI = Math.PI, TAU = PI * 2;
  const ACC = [0x9a9a98, 0xb4532a, 0xff7a2f, 0xe2462f, 0xe9b44c, 0x58c9c4, 0xd9e04a, 0xd98a5a], DARK = 0x17191c, STEEL = 0xd0d4d9, one = fn => { const m = new Mesh(); fn(m); return m.done(50); };
  const sb = (c, p) => Math.sign(c) * Math.pow(Math.abs(c), p), ST = .265, ANG = [-.32, .14], CUFF = [0, .300, .020];   // 两脚离板中心多远、各往外撇多少
  // 右脚前掌朝 +X（脚尖一侧），板头朝 −Z。左脚在前
  const footAt = i => { const z = i ? ST : -ST, a = ANG[i], c = Math.cos(a), s = Math.sin(a); return p => { const x = -p[2], w = p[0]; return [x * c - w * s, p[1], z + x * s + w * c]; }; };
  SKI.footAt = footAt;

  // ---------- 板 ----------
  function board(m, tier, cut) {
    const L = [1.52, 1.55, 1.58, 1.61, 1.60, 1.61, 1.62, 1.62][tier] + [0, .06, .01, -.05][cut || 0], W = [.252, .254, .256, .250, .258, .258, .256, .260][tier] + [0, -.012, .018, 0][cut || 0], tip = W + [.044, .034, .060, .042][cut || 0], tail = W + [.040, .030, .016, .042][cut || 0], H = L / 2, C0 = H - [.17, .13, .22, .18][cut || 0], C1 = H - [.16, .10, .13, .18][cut || 0], S = [], N = 76;
    for (let i = 0; i <= N; i++) { const e = i / N * 2 - 1, t = .5 - .5 * Math.sign(e) * (1 - Math.pow(1 - Math.abs(e), 1.45)) * -1, z = lerp(H, -H, t), nose = z < 0, a = Math.abs(z), C = nose ? C0 : C1, wm = nose ? tip : tail; let w = a < C ? lerp(W, wm, Math.pow(a / C, 1.9)) : wm * Math.pow(Math.max(.0008, 1 - Math.pow((a - C) / (H - C + .0004), 2.25)), 1 / (cut === 1 && !nose ? 3.4 : 2.05)); const y = Math.pow(sat((a - (C - .03)) / (H - C + .03)), 2) * (cut === 1 ? (nose ? .050 : .022) : nose ? .062 : .056), th = lerp(.0060, .0112, Math.pow(Math.max(0, Math.cos(a / H * 1.38)), 1.2)); S.push({ t, z, w: w / 2, y, th }); }
    m.color(0x0b0c0e).set(.22, 0, 0, 16).loft(S.map(s => [[s.w - .002, s.y, s.z], [0, s.y, s.z], [-s.w + .002, s.y, s.z]]), false, (a, b) => [a * L, b * .26]);
    m.color(0xd4d8dd).set(.24, 1, 0, 10); for (const k of [-1, 1]) m.loft(S.map(s => { const a = [[k * (s.w - .002), s.y - .0002, s.z], [k * s.w, s.y - .0002, s.z], [k * (s.w + .0002), s.y + .0022, s.z], [k * (s.w - .0006), s.y + .0024, s.z]]; return k > 0 ? a.reverse() : a; }), false, (a, b) => [a * L, .01 + b * .006]);
    m.color([0x3b2a20, 0x20313a, 0x101216, 0x59626c, 0x0b0c0f, 0x123038, 0x4a5058, 0x0d1024][tier]).set(.42, 0, 0, 16); for (const k of [-1, 1]) m.loft(S.map(s => { const q = Math.min(1, s.w / .02), a = [[k * (s.w - .0006), s.y + .0024, s.z], [k * (s.w - .0014 * q), s.y + s.th * .8, s.z], [k * (s.w - .0036 * q), s.y + s.th, s.z]]; return k > 0 ? a.reverse() : a; }), false);
    const X = [-1, -.975, -.90, -.5, 0, .5, .90, .975, 1]; m.color([1, 1, 1], 1 + STYLE[tier] / 8).set(.3, 0, 0, 11).loft(S.map(s => X.map(k => [k * (s.w - .0036 * Math.min(1, s.w / .02)), s.y + s.th + (Math.abs(k) > .99 ? 0 : .0008 + (1 - k * k) * .0010), s.z])), false, (a, b) => [S[Math.round(a * N)].t * .992 + .004, X[Math.round(b * 8)] * .5 * .92 + .5]);
    // 两脚中间的防滑垫：一片片小金字塔，单脚蹬雪时后脚踩这里
    m.color(0x1b1d21).set(.8, 0, 0, 13); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0 || i === 2) m.box([-.048 + i * .024, .0165, -.030 + j * .024], [.017, .006, .017], .003);
    for (const i of [0, 1]) m.with(footAt(i), () => bind(m, tier, i ? 1 : -1));
  }
  // 绑带固定器：圆盘、底板、后跟环、靠背、踝带和脚趾带。原点在脚底，脚尖朝 −Z；s 是外侧
  function bind(m, tier, s) {
    const acc = ACC[tier], y = .0135, carbon = tier === 2 || tier >= 4, ring = (P, r) => m.tube(spline(P, 6), r, 10, { up: [0, 1, 0], uv: (a, b) => [a * .3, b * .05] });
    m.color(0x24272c).set(.45, 0, 0, 16).tube([[0, y, 0], [0, y + .010, 0], [0, y + .0105, 0]], t => t > .9 ? .046 : .052, 32); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + .78, x = Math.cos(a) * .030, z = Math.sin(a) * .030; m.color(0x9aa0a6).set(.25, 1, 0, 10).tube([[x, y + .0104, z], [x, y + .0126, z]], .0052, 12); m.color(0x0d0e10).set(.8, 0, 0, 0).box([x, y + .0127, z], [.0062, .0006, .0014], 0).box([x, y + .0127, z], [.0014, .0006, .0062], 0); }
    m.color(DARK).set(.42, 0, 0, carbon ? 9 : 16); for (const k of [-1, 1]) { m.loft(Array.from({ length: 13 }, (_, i) => { const t = i / 12, z = lerp(-.122, .108, t), w = lerp(.047, .043, t), h = lerp(.012, .034, smooth(.25, 1, t)); return [[k * (w - .026 * (1 - smooth(.1, .5, Math.abs(t - .5)))), y, z], [k * (w + .013), y, z], [k * (w + .015), y + h, z], [k * (w + .009), y + h + .002, z], [k * (w + .006), y + .010, z], [k * (w - .026 * (1 - smooth(.1, .5, Math.abs(t - .5)))), y + .009, z]].map(p => p).slice()[k > 0 ? 'reverse' : 'slice'](); }), true, (a, b) => [a * .24, b * .1]); }
    m.box([0, y + .005, -.100], [.082, .010, .030], .004).box([0, y + .005, .096], [.078, .010, .026], .004); m.color(0x2c3036).set(.85, 0, 0, 13).box([0, y + .012, -.098], [.074, .008, .040], .005).box([0, y + .012, .094], [.070, .008, .036], .005);   // 减震垫
    m.color(acc).set(.26, 1, 0, 10); ring([[-.060, y + .034, .070], [-.063, y + .070, .118], [-.040, y + .094, .150], [0, y + .100, .160], [.040, y + .094, .150], [.063, y + .070, .118], [.060, y + .034, .070]], [.0042, .0090]);   // 后跟环
    { // 靠背：弧形一片，往前倾，顶上比底下宽
      const P = []; for (let i = 0; i <= 14; i++) { const t = i / 14, h = lerp(.050, .300, t), R = lerp(.058, .066, t), a1 = lerp(.95, 1.10, smooth(0, .4, t)) * (1 - .30 * smooth(.72, 1, t)), z0 = .092 - h * .20, q = []; for (let j = 0; j <= 16; j++) { const a = lerp(-a1, a1, j / 16); q.push([Math.sin(a) * R, y + h - .020 * smooth(.8, 1, t) * Math.abs(j / 8 - 1), z0 + Math.cos(a) * R * 1.05]); } P.push(q); }
      m.color(carbon ? 0x1a1c20 : 0x2a2e34).set(.40, 0, 0, carbon ? 9 : 16).loft(P, false, (a, b) => [a * .25, b * .15]); m.loft(P.map(q => q.map(p => [p[0] * .93, p[1], (p[2] - .02) * .985 + .014]).reverse()), false, (a, b) => [a * .25, b * .15]); m.color(0x101215).set(.8, 0, 0, 13).tube([...P[14], ...P.slice(1, 14).reverse().map(q => q[16]), ...P[0].slice().reverse(), ...P.slice(1, 14).map(q => q[0]), P[14][0]], .0040, 7, { open: true, uv: () => [0, 0] });
      m.color(acc).set(.3, 0, 0, 16).box([0, y + .200, .118], [.022, .060, .008], .003); }
    // 踝带、趾带：宽垫子绕过靴面，外侧是齿条和扣
    const strap = (P, w, T) => { const Q = spline(P, 8), n = Q.length - 1; m.color(0x202328).set(.60, 0, 0, 8).tube(Q, t => [.0060 * (.55 + .45 * Math.sin(PI * clamp(t * 1.1 - .05, 0, 1))), w * (.45 + .55 * Math.pow(Math.max(0, Math.sin(PI * clamp(t, .02, .98))), .5))], 12, { up: T, uv: (a, b) => [a * .8, b * .3] }); m.color(acc).set(.45, 0, 0, 16).tube(Q.slice(Math.round(n * .22), Math.round(n * .78)).map(p => [p[0] * 1.03, p[1] + .0052, p[2]]), [.0016, w * .34], 8, { up: T });
      const e = s > 0 ? Q[n - 5] : Q[5], b = s > 0 ? Q[n] : Q[0], d = V.norm(V.sub(b, e)); m.color(0x8f949b).set(.24, 1, 0, 10).with(p => [e[0] + p[0], e[1] + p[1], e[2] + p[2]], () => m.box([s * .006, .002, 0], [.014, .034, .024], .004)); m.color(0x111316).set(.5, 0, 0, 16); for (let k = 0; k < 9; k++) { const q = V.add(e, V.mul(d, -.012 + k * .0062)); m.box([q[0] + s * .006, q[1], q[2]], [.004, .0032, .016], .0008); } };
    strap([[-.062, y + .040, .052], [-.066, y + .078, .012], [-.050, y + .122, -.028], [0, y + .142, -.046], [.050, y + .122, -.028], [.066, y + .078, .012], [.062, y + .040, .052]], .0270, [0, .45, .9]);
    strap([[-.060, y + .016, -.074], [-.057, y + .045, -.102], [-.036, y + .066, -.120], [0, y + .073, -.126], [.036, y + .066, -.120], [.057, y + .045, -.102], [.060, y + .016, -.074]], .0190, [0, .6, .8]);
  }
  // ---------- 软靴：橡胶底、皮面、织带护踝、旋钮拉线 ----------
  function softBoot(m, tier, pants) {
    const c = [0x4a4038, 0x23323a, 0x24262b, 0xc9c5ba, 0x1a1c20, 0x1b3a40, 0xb9bdb6, 0x181c38][tier], acc = ACC[tier], K = [[-.160, .010, .020, .032], [-.154, .030, .052, .028], [-.140, .043, .074, .026], [-.110, .051, .092, .025], [-.060, .053, .116, .025], [-.010, .050, .150, .025], [.040, .049, .178, .025], [.085, .049, .170, .025], [.112, .042, .130, .027], [.124, .018, .050, .034]].map(q => q.slice());
    m.color(0x141518).set(.86, 0, 0, 13).loft(Array.from({ length: 25 }, (_, i) => { const z = lerp(-.160, .124, i / 24), u = (z + .160) / .284, w = .053 * Math.pow(Math.max(.02, 1 - Math.pow(Math.abs(u * 2 - 1), 4.5)), .5) * (1 - .10 * smooth(.35, .6, u) * (1 - smooth(.6, .85, u))); return [[w, .013, z], [w * 1.05, .034, z], [-w * 1.05, .034, z], [-w, .013, z]]; }), true, () => [0, 0]);
    m.color(c).set(.60, 0, 0, 8).loft(SKI.MK.smoothRings(K, 32), true, (a, b) => [a * .5, b * .4]); m.color(V.mul(hex(c), .55)).set(.7, 0, 0, 13).loft(SKI.MK.smoothRings(K.slice(0, 4).map(q => [q[0] * 1.012, q[1] + .0022, q[2] * .62, q[3]]), 12), true); 
    const up = spline([[0, .112, .038], [0, .160, .036], [0, .210, .032], [0, .260, .026], [0, .300, .020]], 6); m.color(c).set(.60, 0, 0, 8).tube(up, t => [lerp(.052, .061, t), lerp(.068, .072, t)], 28, { up: [0, 0, -1], uv: (a, b) => [b * .4, a * .22] }); m.color(0x15171a).set(.85, 0, 0, 13).tube([[0, .292, .021], [0, .312, .018]], [.0625, .0735], 26, { up: [0, 0, -1], uv: () => [0, 0] });
    m.color(V.mul(hex(c), .72)).set(.55, 1, 0, 13); for (const k of [-1, 1]) m.tube(spline([[k * .050, .060, .092], [k * .057, .105, .062], [k * .058, .150, .022], [k * .048, .190, -.018]], 6), [.0022, .0190], 8, { up: [0, .5, .85], uv: (a, b) => [b * .04, a * .2] });
    m.color(0x202226).set(.9, 0, 0, 13).tube(spline([[0, .082, -.120], [0, .108, -.082], [0, .150, -.045], [0, .205, -.038], [0, .270, -.044]], 7), [.0195, .0040], 12, { up: [0, .5, -.85], uv: () => [0, 0] });   // 靴舌
    m.color(acc).set(.7, 1, 0, 13); for (let k = 0; k < 8; k++) { const t = k / 7, y = lerp(.092, .272, t), z = -.100 + .068 * smooth(0, .45, t) - .012 * smooth(.6, 1, t); for (const q of [-1, 1]) m.tube([[q * .026, y - .003, z + .012], [0, y + .005, z - .004], [-q * .026, y + .011, z + .010]], .0015, 5); }
    m.color(DARK).set(.4, 0, 0, 16).tube([[.0, .262, -.050], [.0, .266, -.064]], .0165, 22); m.color(acc).set(.3, 1, 0, 10).tube([[.0, .2655, -.062], [.0, .2675, -.070]], (t, a) => .0140 * (1 + .05 * Math.cos(a * 14)), 28); m.color(acc).set(.6, 1, 0, 13).tube([[-.014, .300, .092], [-.014, .335, .094], [.014, .335, .094], [.014, .300, .092]], .0022, 6);
    void pants;
  }
  // ---------- 松开的手套：手腕在原点，手指朝 −Z，手背朝 +Y，拇指在 −X；c 是手指弯多少 ----------
  function glove(m, s, tier, c) {
    const [G, A, B] = GLOVE.map(q => q[tier]), M = p => [p[0] * s, p[1], p[2]], go = fn => m.with(M, () => { const k = m.i.length; fn(); if (s < 0) for (let q = k; q < m.i.length; q += 3) { const t = m.i[q]; m.i[q] = m.i[q + 1]; m.i[q + 1] = t; } });
    go(() => {
      const curl = (o, dir, L, bends) => { const P = [o]; let a = 0, p = o; L.forEach((l, i) => { a += bends[i]; p = V.add(p, [dir[0] * l * Math.cos(a), dir[1] * l * Math.cos(a) - Math.sin(a) * l, dir[2] * l * Math.cos(a)]); P.push(p); }); return P; };
      [[-.0300, .078, .148, .10], [-.0100, .084, .162, .03], [.0105, .080, .152, -.05], [.0300, .072, .126, -.14]].forEach(([x, z, , sp], i) => { const l = [.0420, .0460, .0430, .0360][i], q = c * [1, 1.02, 1.08, 1.16][i], d = V.norm([-Math.sin(sp), 0, -Math.cos(sp)]), K = curl([x, .003, -z + .012], d, [.012, l, l * .72, l * .52], [.10 * q, .48 * q, .82 * q, .46 * q]), P = spline(K, 6), n = P.length - 1, w = [.0148, .0154, .0148, .0134][i];
        m.color(G).set(.74, 0, 0, 8).tube(P, t => w * (1 - .16 * t) * (1 + .045 * Math.cos((t * 3.4 - .5) * TAU)) * (t > .97 ? .48 : t > .93 ? .82 : 1), 16, { uv: (a, b) => [a * 2.9 + .02, b] });
        if (tier >= 1) { const e = P[Math.round(n * .30)]; m.color(tier === 1 ? 0x2b3a3f : tier >= 4 ? 0x2a2c31 : A).set(.5, 0, 0, tier >= 3 ? 9 : 16).with(p => V.add(p, [e[0], e[1] + w * .55, e[2]]), () => m.ball([0, 0, 0], [.0115, .0085, .0145], 14, 9)); } });
      { const K = curl([-.024, -.006, -.018], V.norm([-.66, -.18, -.72]), [.030, .034, .026], [.10, .22 + .35 * c, .20 + .5 * c]); m.color(G).set(.74, 0, 0, 8).tube(spline(K, 7), t => .0182 * (1 - .20 * t) * (1 + .045 * Math.cos((t * 2 - .4) * TAU)) * (t > .97 ? .48 : t > .93 ? .82 : 1), 16, { uv: (a, b) => [a * 1.9 + 1, b] }); }
      m.color(G).set(.74, 0, 0, 8).tube(spline([[.001, -.004, .016], [0, -.003, -.016], [0, -.001, -.052], [.001, .000, -.082], [.001, .000, -.094]], 6), t => [lerp(.0340, .0455, smooth(0, .55, t)) * (t > .95 ? .90 : 1), lerp(.0205, .0168, t) * (t > .95 ? .8 : 1)], 24, { up: [0, 1, 0], uv: (a, b) => [a * .001, 0] });
      m.color(B).set(.4, 0, 0, 7).tube(spline([[.001, .006, .024], [0, .008, -.012], [0, .009, -.048], [0, .008, -.078]], 6), t => [lerp(.0350, .0450, smooth(0, .6, t)) * (1 + .02 * Math.sin(t * 15)), .0175], 24, { up: [0, 1, 0], uv: (a, b) => [b * .24, a * 2] });
      m.color(A).set(.35, 0, 0, tier >= 3 ? 9 : 16).tube(spline([[-.036, .0225, -.077], [-.012, .0275, -.083], [.012, .0270, -.081], [.036, .0205, -.072]], 6), [.0110, .0050], 12, { up: [0, 1, 0], uv: (a, b) => [a * .08, b * .05] });
      m.color(B).set(.4, 0, 0, 7).tube(spline([[.001, 0, -.006], [0, 0, .014], [0, 0, .034], [0, -.001, .066], [0, -.002, .104], [0, -.002, .112]], 6), t => { const n = t > .24 && t < .38 ? .90 : 1; return [lerp(.0380, .0600, t) * n * (t > .97 ? .93 : 1), lerp(.0290, .0560, t) * n * (t > .97 ? .93 : 1)]; }, 30, { up: [0, 1, 0], uv: (a, b) => [b * .36, a * 3] });
      m.color(0x15171b).set(.8, 1, 0, 13).tube([[0, 0, .024], [0, 0, .031], [0, 0, .038]], [.0435, .0360], 28, { up: [0, 1, 0], uv: (a, b) => [a * .017, b * .3] }); m.color(A).set(.8, 1, 0, 13).tube(spline([[-.030, .031, .031], [.004, .0385, .031], [.036, .026, .031]], 5), [.0090, .0022], 8, { up: [0, 1, 0], uv: (a, b) => [b * .02, a * .07] }); m.color(0x101114).set(.95, 0, 0, 13).tube([[0, -.002, .106], [0, -.002, .114]], [.0590, .0550], 26, { up: [0, 1, 0], uv: () => [0, 0] });
    });
  }
  // ---------- 背包 ----------
  function pack(m, tier) {
    const c = [0x2a2f37, 0x23424c, 0x8a3420, 0xb9322a, 0x1d2025, 0x15424a, 0xa9b028, 0x1d2860][tier], acc = [0x8c8f92, 0xe8e2d2, 0xffb070, 0xf4f4f0, 0xe9b44c, 0x9fe6df, 0x24272c, 0xd98a5a][tier], pk = (y, k) => { const t = y / .56, w = .150 * (1 - .24 * Math.pow(Math.abs(t * 2 - 1), 5)), d = .150 * (1 - .26 * Math.pow(Math.abs(t * 2 - 1), 4)), a = k * TAU, c1 = Math.cos(a), s1 = Math.sin(a), f = 1 + .025 * noise(c1 * 2 + y * 9, s1 * 2); return [sb(c1, .52) * w * f, y, sb(s1, .52) * d * .62 * f]; }, K = [];
    for (let i = 0; i <= 36; i++) K.push(Array.from({ length: 48 }, (_, j) => pk(i / 36 * .56, j / 48))); m.color(c).set(.6, 0, 0, 7).loft(K, true, (s, t) => [t * .9, .5 + .12 * Math.sin(s * 9)]).cap(K[0]).cap(K[36], true);
    for (const y of [.13, .30, .45]) m.color(0x14161a).set(.75, 1, 0, 13).tube(Array.from({ length: 49 }, (_, j) => { const p = pk(y, j / 48); return [p[0] * 1.012, y, p[2] * 1.03]; }), [.0016, .0095], 7, { open: true, up: [0, 1, 0], uv: (s, q) => [q * .02, s] });
    m.color(V.mul(hex(c), .8)).set(.55, 0, 0, 7).tube(spline([[0, .07, .098], [0, .16, .112], [0, .28, .112], [0, .37, .098]], 6), t => [.104 * (1 - .22 * Math.pow(Math.abs(t * 2 - 1), 4)), .030 * (1 - .8 * Math.pow(Math.abs(t * 2 - 1), 6))], 28, { up: [0, 0, 1], uv: (a, b) => [b * .6, .4 + a * .1] }); m.color(acc).set(.5, 1, 0, 13).tube(spline([[-.080, .345, .122], [0, .360, .128], [.080, .345, .122]], 6), [.0020, .0030], 6);
    for (const k of [-1, 1]) m.color(0x1c1f24).set(.8, 0, 0, 14).tube(spline([[k * .075, .52, -.085], [k * .090, .50, -.150], [k * .098, .36, -.178], [k * .110, .20, -.150], [k * .122, .06, -.080]], 7), [.0085, .0270], 12, { up: [k, 0, .2], uv: (p, q) => [p * 90, q * 34] });
    m.color(acc).set(.6, 1, 0, 13).tube([[-.030, .555, -.02], [-.026, .600, -.02], [.026, .600, -.02], [.030, .555, -.02]], [.0040, .0085], 8); 
    if (tier === 1 || tier === 0) { m.color(0xd9772f).set(.35, 0, 0, 16).tube([[.165, .10, .0], [.165, .50, .0]], .011, 14); m.color(0xc9ced4).set(.2, 1, 0, 10).tube([[.165, .50, 0], [.165, .60, 0]], .006, 10); }   // 雪铲柄、探杆
    if (tier >= 2) { for (const k of tier === 3 || tier >= 5 ? [-1, 1] : [0]) m.color(acc).set(.7, 1, 0, 13).tube(spline(k ? [[k * .145, .12, .02], [k * .152, .30, .01], [k * .132, .50, .0]] : [[-.12, .535, .03], [0, .568, .05], [.12, .535, .03]], 6), [.0026, .0110], 8, { up: k ? [0, 0, 1] : [0, 0, 1], uv: (a, b) => [b * .02, a * .4] }); trigger(m, [-.100, .33, -.195]); if (tier >= 4) { m.color(0x0d0e10).set(.7, 0, 0, 0).tube([[.10, .42, .098], [.10, .42, .104]], .028, 26); m.color(0x8c9198).set(.3, 1, 0, 10); for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; m.box([.10 + Math.cos(a) * .013, .42 + Math.sin(a) * .013, .1055], [.004, .018, .001], 0); } } }
  }
  const trigger = (m, o) => m.with(p => V.add(p, o), () => { m.color(0x14161a).set(.6, 0, 0, 13).box([0, -.022, .004], [.030, .058, .014], .004); m.color(0xd8301e).set(.34, 0, 0, 16).box([0, .016, -.008], [.046, .018, .018], .006).box([0, -.012, -.007], [.016, .046, .012], .004); });
  // 充起来的气囊：脑后左右两个大鼓包
  function bag(m, tier) { m.color(tier === 3 ? 0xffc22e : 0xff6a1a).set(.42, 0, 0, 7); for (const k of [-1, 1]) m.tube(spline([[0, .95, .20], [k * .16, .93, .16], [k * .33, .84, .0], [k * .41, .70, -.16], [k * .41, .55, -.30], [k * .34, .41, -.38], [k * .26, .31, -.38]], 8), t => .142 * Math.pow(Math.max(.02, Math.sin(PI * clamp(t * .55 + .45, 0, 1))), .42) * (1 + .03 * Math.cos(t * 44)), 26, { uv: (a, b) => [b * .8, a * 4] }); m.color(0xf3f1ea).set(.5, 0, 0, 0).box([0, .80, .02], [.16, .05, .002], .001); }
  // ---------- 雪蜡：一块蜡、熨斗和铜刷 ----------
  function wax(m, tier) {
    const c = [0xd9d2b8, 0x3f8f5a, 0x2d5fb0, 0x3a3d44, 0x7a8894, 0x9adfe0, 0xe6b84a, 0x5a63c8][tier]; m.color(c).set(.34, 0, 0, 16).box([-.060, .018, .010], [.100, .034, .052], .008); m.color(V.mul(hex(c), .8)).box([-.060, .0355, .010], [.070, .002, .030], .001); m.color(0xf2f2ee).set(.6, 0, 0, 0); for (let k = 0; k < 4; k++) m.box([-.060, .0368, -.001 + k * .007], [[.052, .040, .047, .030][k], .0006, .0022], 0);
    m.color(0x8f949b).set(.18, 1, 0, 10).box([.085, .010, -.010], [.070, .012, .120], .004); m.color(0x24272c).set(.4, 0, 0, 16).box([.085, .034, -.006], [.052, .036, .086], .012); m.color(ACC[tier]).set(.36, 0, 0, 16).tube(spline([[.085, .050, .034], [.085, .088, .030], [.085, .098, -.006], [.085, .088, -.044], [.085, .050, -.046]], 7), .0098, 14); m.color(0x1b1d21).set(.7, 0, 0, 13).tube(spline([[.085, .060, .042], [.085, .050, .090], [.120, .014, .130], [.200, .008, .120]], 7), .0040, 8);
    m.color(0x7a4a26).set(.5, 0, 0, 17).box([-.055, .030, -.075], [.130, .020, .040], .007); m.color(0xc99a4a).set(.4, 1, 0, 10); for (let i = 0; i < 15; i++) for (let j = 0; j < 4; j++) m.box([-.112 + i * .0082, .011, -.088 + j * .0086], [.0030, .020, .0030], 0);
  }

  const old = SKI.buildGear;
  SKI.buildGear = lv => { const L = id => (lv && lv[id]) || 0, b = L('boot'), h = L('glove'); return Object.assign(old(lv), { board: one(m => board(m, L('board'), L('cut'))), sboot: one(m => softBoot(m, b)), gloR: one(m => glove(m, 1, h, .62)), gloL: one(m => glove(m, -1, h, .62)), griR: one(m => glove(m, 1, h, 1.75)), griL: one(m => glove(m, -1, h, 1.75)), pack: one(m => pack(m, L('pack'))), bag: one(m => bag(m, L('pack'))), trig: one(m => trigger(m, [0, 0, 0])), wax: one(m => wax(m, L('wax'))) }); };
  SKI.BOARD = { board, softBoot, glove, pack, bag, wax, footAt, ST };

  // ================= 侧身站着的姿势 =================
  const { add, sub, mul, dot, cross, norm, mix } = V, M = SKI.M, { damp, wrap } = SKI, tint = SKI.tintRec, SC = .94, ARMU = .315, ARML = .285;
  const spin = (ax, a) => { const c = Math.cos(a), s = Math.sin(a); return q => { const p = dot(q, ax), k = cross(ax, q); return [q[0] * c + k[0] * s + ax[0] * p * (1 - c), q[1] * c + k[1] * s + ax[1] * p * (1 - c), q[2] * c + k[2] * s + ax[2] * p * (1 - c)]; }; };
  if (SKI.Stage) Object.assign(SKI.Stage.prototype, {
    boarder(dt) {
      const s = this.sim, C = this.cam, F = s.frame(), G = this.G = [], v = s.v, half = this.half, S = s.sw, Y = this.sty, gd = s.grounded, push = (n, m, near) => G.push(['me_' + n, m, near]); let base = this.foot, d = F.d, n = gd ? [s.nx, s.ny, s.nz] : norm(cross(F.r, F.d)), r = F.r, turnF = q => q; const sp = clamp(s.spin / 5, -1, 1);
      if (!gd) { const hv = Math.hypot(s.vx, s.vz), a = clamp(Math.atan2(s.vy, Math.max(hv, 3)) * .5, -.6, .35) + s.flip + .06 + .16 * Y.safety + .52 * Y.truck + .22 * Y.eagle; r = [Math.cos(s.yaw), 0, Math.sin(s.yaw)]; turnF = spin(r, s.flip); d = [Math.sin(s.yaw) * Math.cos(a), Math.sin(a), -Math.cos(s.yaw) * Math.cos(a)]; n = cross(r, d); const f0 = [Math.sin(s.yaw), 0, -Math.cos(s.yaw)], g = Math.max(Y.safety, Y.truck, Y.eagle);
        base = add(C, turnF(add(sub(this.foot, sub(C, this.turnOff)), add([0, .10 + .36 * g + .24 * Y.tuck + .16 * Y.cross, 0], add(mul(r, S * (.16 * Y.safety + .22 * Y.eagle)), mul(f0, .10 * Y.tuck + .16 * g + .10 * Y.truck)))))); }
      // 板横过来：急刹时脚跟刃朝坡下；拧板时上下身反着转
      const yo = gd ? -S * 1.22 * s.plow * (1 - sat(s.slip * 1.4)) : S * (.95 * Y.cross + .10 * Math.sin(this.time * 2.1)) + sp * .12, c1 = Math.cos(yo), s1 = Math.sin(yo), d2 = add(mul(d, c1), mul(r, s1)), r2 = sub(mul(r, c1), mul(d, s1)), e = gd ? clamp(s.lean * 1.12, -1, 1) - S * .42 * s.plow + .02 * noise(this.time * 19, 3) * sat(v / 16) * (1 + s.ice) : S * (.26 * Y.safety - .50 * Y.eagle) + .06 * Math.sin(this.time * 1.7), ce = Math.cos(e), se = Math.sin(e), Xr = sub(mul(r2, ce), mul(n, se)), Yb = add(mul(n, ce), mul(r2, se));
      const X = mul(Xr, S), Z = mul(d2, -S); if (gd) { const h = this.w.height(base[0], base[2]); base = base.slice(); base[1] = lerp(base[1], h, .7) - .040 * this.deep * (1 - s.ice) + Math.abs(se) * .075 + (s.ladder ? .03 : 0); }
      const tip = sub(add(base, mul(d, .74)), C), ang = Math.atan2(-dot(tip, this.u0), dot(tip, this.f0)), want = clamp((ang < -1.6 ? ang + TAU : ang) - half * .64, 0, 1.30) * (1 - smooth(.3, .95, Math.abs(this.free[0]))); this.delta = damp(this.delta, want, 14, dt); const rot = this.rot = spin(this.r0, this.delta), rotH = spin(this.r0, this.delta * .72), rel = sub(base, C);
      const bp = this.bp = q => rot(add(rel, add(add(mul(X, q[0]), mul(Yb, q[1])), mul(Z, q[2])))), bd = q => rot(add(add(mul(X, q[0]), mul(Yb, q[1])), mul(Z, q[2])));
      { const q = rot(n); this.R.skiN = [q[0], q[1], q[2], gd ? 1 : 0]; } push('board', tint(M.basis(rot(X), rot(Yb), rot(Z), rot(rel))), 0);
      // 上身：朝着脚尖那边，往前进方向拧开一些；急刹时整个人转过来正对坡下
      const fb = this.fbody === undefined ? s.yaw + S * 1.0 : this.fbody, to = s.yaw + S * (1.02 - .92 * s.plow * (gd ? 1 : 0) + .10 * s.tuck - .25 * s.charge) - (gd ? s.steer * .10 : 0) + sp * .30 - S * .75 * (gd ? 0 : Y.cross) + this.free[0] * .12; this.fbody = fb + wrap(to - fb) * (1 - Math.exp(-dt * (gd ? 7 : 11)));
      this.boardTrunk(dt, turnF); const T = this.T, tr = () => tint(M.basis(T.x, T.y, T.z, T.o, [SC, SC, SC])); push('trunk', tr(), 1); push('rig', tr(), 1); this.extras(push);
      for (const i of [0, 1]) { // 0 左脚（板头那边），1 右脚
        const f = footAt(i), o = f([0, 0, 0]), ax = q => V.sub(f(q), o), bm = tint(M.basis(bd(ax([1, 0, 0])), bd([0, 1, 0]), bd(ax([0, 0, 1])), bp([o[0], .004, o[2]]))); push('sboot', bm, 0);
        const k = i ? 1 : -1, cuff = bp(V.add(f(CUFF), [0, 0, 0])), toe = bd(ax([0, 0, -1])); this.leg(push, rotH(add(T.o, add(mul(T.x, k * .098), mul(T.y, .005)))), cuff, norm(add(add(toe, mul(bd([0, 0, k]), gd ? .42 : .42 + .55 * Math.max(Y.safety, Y.truck, Y.eagle, .6 * Y.tuck))), mul(rot(n), .30)))); }
      this.boardArms(dt, push);
    },
    // 摔倒翻滚：两只脚还绑在同一块板上
    flailBoard(push, out, inv, t) {
      const a = t * 6, d = norm([1, .5 * Math.cos(a * .8), .35 * Math.sin(a * .7)]), n = norm(sub([.1 * Math.sin(a), .8, .6 + .3 * Math.cos(a)], mul(d, dot([.1 * Math.sin(a), .8, .6 + .3 * Math.cos(a)], d)))), hip = inv(this.onT([0, 0, 0])), at = add(hip, [Math.sin(a * .7) * .10, -.50 + Math.cos(a) * .08, -.34]), Z = d, X = cross(n, Z), bm = M.basis(out(X), out(n), out(Z), out(at)), bp = q => out(add(at, add(add(mul(X, q[0]), mul(n, q[1])), mul(Z, q[2])))), bd = q => out(add(add(mul(X, q[0]), mul(n, q[1])), mul(Z, q[2]))); this.R.skiN = null; push('board', tint(bm), 0);
      for (const i of [0, 1]) { const f = footAt(i), o = f([0, 0, 0]), ax = q => sub(f(q), o), k = i ? 1 : -1; push('sboot', tint(M.basis(bd(ax([1, 0, 0])), bd([0, 1, 0]), bd(ax([0, 0, 1])), bp([o[0], .004, o[2]]))), 0); this.leg(push, this.onT([k * .10, 0, 0]), bp(f(CUFF)), out([k * .2, .2, -1])); }
    },
    boardTrunk(dt, turnF) {
      const s = this.sim, q = this.tk || (this.tk = { th: .5, l: 0, y: 0 }), S = s.sw, air = !s.grounded, Y = this.sty, toe = s.lean * S; q.th = damp(q.th, .40 + .46 * s.tuck + .34 * s.charge - .06 * s.plow + .20 * s.bump + .22 * Math.max(0, -toe) - .10 * Math.max(0, toe) + (air ? .22 * Y.tuck + .40 * Y.safety + .46 * Y.truck + .26 * Y.eagle : 0) + .03 * Math.sin(this.breath * TAU), 8, dt); q.l = damp(q.l, s.lean * .46 + s.wind * .05, 7, dt);
      const up0 = air ? [0, 1, 0] : norm(mix([0, 1, 0], this.n, .55)), ty = s.yaw, rt = norm(cross([Math.sin(ty), 0, -Math.cos(ty)], up0)), up = add(mul(up0, Math.cos(q.l)), mul(rt, Math.sin(q.l))), hz = [Math.sin(this.fbody), 0, -Math.cos(this.fbody)], r1 = norm(cross(hz, up)), f1 = cross(up, r1), c = Math.cos(q.th), k = Math.sin(q.th);
      const x = turnF(r1), Yt = turnF(add(mul(up, c), mul(f1, k))), z = turnF(sub(mul(up, k), mul(f1, c))), look = this.cy - this.free[0] * .8, vw = [Math.sin(look), 0, -Math.cos(look)], neck = add(add(mul(Yt, -.130), mul(z, .050)), mul(vw, -.045)); this.T = { x, y: Yt, z, o: sub(neck, mul(Yt, .575 * SC)) };
    },
    // 气囊把手，和充起来的气囊
    extras(push) { const s = this.sim, T = this.T; if (s.g.bags) { const o = this.onT([-.128, .335, -.158]); push('trig', tint(M.basis(T.x, T.y, T.z, o, s.bags > 0 ? [SC, SC, SC] : [.001, .001, .001])), 1); } if (s.bagT > 0) { const k = SC * smooth(9, 8.7, s.bagT) * lerp(.35, 1, smooth(0, 1.6, s.bagT)); const a = s.look, f = [Math.sin(a), 0, -Math.cos(a)], j = .008 * Math.sin(this.time * 31) * sat(s.v / 20); push('bag', tint(M.basis([Math.cos(a), 0, Math.sin(a)], [0, 1, 0], mul(f, -1), [f[0] * -.02, -.86 * k + j, f[2] * -.02], [k, k, k])), 1); } },
    boardArms(dt, push) {
      const s = this.sim, B = this.chest(), v = s.v, t = this.time, S = s.sw, out = q => add(add(mul(B.x, q[0]), mul(B.y, q[1])), mul(B.z, q[2])), inv = q => [dot(q, B.x), dot(q, B.y), dot(q, B.z)], I = this.inertia(dt, inv), gd = s.grounded, toe = clamp(s.lean * S / .6, -1, 1), tw = Math.max(0, toe), hw = Math.max(0, -toe), Y = this.sty;
      const go = s.pushT > 0 && gd && v < 6 ? 1 : 0; this.hop = damp(this.hop || 0, go, 5, dt); const cyc = s.pushT * 1.25, sw = Math.sin(cyc * TAU); if (go && Math.floor(cyc + .25) !== this.pushN) { this.pushN = Math.floor(cyc + .25); this.out.push({ t: 'push', board: 1 }); }   // 起步：甩着胳膊蹭，把板往前带
      const idle = this.idle = damp(this.idle || 0, gd && v < .7 && !go && s.charge < .05 ? 1 : 0, 3.2, dt), rough = gd ? sat((v - 5) / 26) * (1.15 - .5 * s.ice) + s.slip * sat(v / 18) * .8 : 0;
      if (idle > .9) { const q = this.fid || (this.fid = { t: -2.5, n: 0 }); q.t += dt; if (q.t > 1.8) { q.t = -3 - Math.random() * 5; q.n = Math.random() < .5 ? 0 : 1; } } else this.fid = null;
      for (const k of [0, 1]) {
        const e = k ? 1 : -1, front = (S > 0) === (k === 0), H = this.hands[k], N = (f, a, o) => noise(t * f + k * 37 + o, o * 3 + k * 5) * a; let h, dir = front ? [-.10 * S, .05, -1] : [.35 * S, -.10, -.9], grip = 0;
        // 前手指着要去的方向，后手垂在身侧；前刃弯里前手探到脚尖那边，后刃弯里后手跟上来
        h = front ? [S * (-.150 + .150 * tw - .130 * hw) + N(.5, .034, 1), -.345 + .055 * tw + .030 * hw + N(.7, .028, 2) + .010 * Math.sin(this.breath * TAU), -.600 + .06 * hw + N(.45, .034, 3)] : [S * (.330 - .060 * hw + .06 * tw) + N(.55, .036, 4), -.400 + .115 * hw - .02 * tw + N(.6, .030, 5) + .010 * Math.sin(this.breath * TAU + 1), -.200 - .230 * hw + .10 * tw + N(.4, .040, 6)];
        if (s.tuck > .02) h = mix(h, front ? [-.085 * S + N(.8, .012, 7), -.405 + N(1.1, .010, 8), -.505] : [.250 * S, -.440, -.080], s.tuck * (1 - .7 * Math.abs(toe)));
        if (s.plow > .04) { const w = N(1.7, .05, 6) * (1 + s.slip); h = mix(h, [e * (.36 + .06 * s.slip) + w * .5, -.290 + w + .06 * s.slip * (e * s.steer > 0 ? 1 : -1), -.500], s.plow); dir = mix(dir, [e * .35, .05, -.9], s.plow); }
        if (this.hop > .02) h = mix(h, front ? [-.20 * S + .10 * sw * S, -.36 + .06 * Math.abs(sw), -.54 + .07 * sw] : [.32 * S - .10 * sw * S, -.36 + .06 * Math.abs(sw), -.26 - .13 * sw], this.hop);
        if (s.charge > .05 && gd) h = mix(h, front ? [-.24 * S, -.52, -.36] : [.30 * S, -.52, -.04], s.charge * .85);
        if (idle > .02) { let q1 = front ? [-.120 * S, -.500 + .008 * Math.sin(this.breath * TAU), -.420] : [.270 * S, -.470, -.180]; const q = this.fid; if (q && q.t > 0) { const b = smooth(0, .3, q.t) * smooth(1.8, 1.45, q.t); q1 = mix(q1, q.n ? (front ? [-.06 * S, -.300, -.430] : [.030 * S + .012 * Math.sin(q.t * 9), -.315, -.375 - .014 * Math.sin(q.t * 9)]) : front ? [-.19 * S, -.33 + .02 * Math.sin(q.t * 6), -.50] : q1, b); } h = mix(h, q1, idle); }   // 停着：手搭在大腿上，隔一会儿紧一紧手套
        if (!gd) { const a = sat(s.airT * 2.8), f = Math.sin(t * 5.1 + k * 2.4) * .05, f2 = Math.cos(t * 4.3 + k * 2.9) * .045, spn = clamp(s.spin / 5, -1, 1), q = Math.abs(spn); h = mix(h, front ? [-.36 * S + f * .6, -.19 + f + .08 * clamp(-s.vy / 9, -.6, 1), -.52 + f2] : [.46 * S + f * .6, -.20 + f, -.26 + f2], a);
          if (q > .05) h = mix(h, e * spn > 0 ? [e * .46, -.16, -.20] : [e * .02, -.28, -.42], q); h = mix(h, [e * .19, -.36, -.40], Y.tuck * (1 - q));
          // 抓板：手指真的扣在板边上
          const at = (p, w) => { h = mix(h, inv(bpOf(this, p)), w); grip = Math.max(grip, w); }; if (!front && Y.safety > .01) at([S * .150, .035, -S * .06], Y.safety); if (front && Y.truck > .01) at([-.020, .085, -S * .770], Y.truck); if (front && Y.eagle > .01) at([-S * .150, .035, -S * .06], Y.eagle);
          if (front && Y.safety > .01) h = mix(h, [-.40 * S, .02 + f, -.44], Y.safety); if (!front && Y.truck > .01) h = mix(h, [.46 * S, -.02 + f, -.30], Y.truck); if (!front && Y.eagle > .01) h = mix(h, [.44 * S, .06 + f, -.40], Y.eagle); if (Y.cross > .01) h = mix(h, front ? [.10 * S, -.24, -.46] : [.44 * S, -.12, .02], Y.cross); }
        const buzz = rough * .0060, lo = smooth(.35, 1.1, Math.abs(this.free[0])); h = add(h, mul(I[k].h, (1 - .8 * idle) * 1.15 * (1 - grip))); h = add(h, [noise(t * 23 + k * 31, 5) * buzz, noise(t * 27 + k * 13, 8) * buzz * 1.5 - .08 * lo, .04 * lo]);
        H.k = grip > .02 ? 420 : 92; H.c = grip > .02 ? 36 : 12.5; H.to(h, dt); this.boardArm(k, e, H.x, dir, out, inv, push, grip, front);
      }
    },
    boardArm(k, e, h, dir, out, inv, push, grip, front) {
      const S0 = inv(this.onT([e * .170, .462, -.004])), sg = this.sim.sw, hint = norm(front ? [-sg * .55, -.86, .10] : [sg * .20, -.70, .72]); let wr = h, el = SKI.elbow(S0, wr, ARMU, ARML, hint), Z = [0, 0, 1], X, Y;
      const up = grip > .02 ? inv(mul(this.T.z, -1)) : norm([e * (front ? .30 : .75), .80, .25]);
      for (let i = 0; i < 3; i++) { const f = norm(sub(h, el)), a = norm(mix(f, norm(dir), .30 * (1 - grip))); Z = mul(a, -1); Y = norm(sub(up, mul(Z, dot(up, Z)))); X = cross(Y, Z); wr = add(h, mul(Z, .080)); el = SKI.elbow(S0, wr, ARMU, ARML, hint); }
      push((grip > .45 ? 'gri' : 'glo') + (k ? 'R' : 'L'), tint(M.basis(out(X), out(Y), out(Z), out(wr))), 1); push('arm', SKI.limbM(out(S0), out(add(wr, mul(Z, .030))), ARMU, ARML, out(hint)), 1);
    },
  });
  const bpOf = (st, p) => st.bp(p);
  if (typeof module !== 'undefined') module.exports = SKI;
})(typeof window !== 'undefined' ? window : globalThis);
