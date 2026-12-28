// 一整个人：连体羽绒服是一张不断开的曲面，十八根骨头带着它弯。胯、膝、肩、肘、腕都长在一起。
// 站姿坐标：原点在两胯中间，x 右、y 上、−z 朝前，单位米。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, sat, smooth, noise } = SKI, V = SKI.V, { Mesh, spline, hex, STRIDE } = SKI.MK, { add, sub, mul, dot, cross, norm, mix, len } = V, PI = Math.PI, TAU = PI * 2, SC = .94;
  const U = .315, F = .285, T = .430, L = .400, NB = 18, WEB = 0x14161a, DARK = 0x1c2026;
  // 骨头编号：0 胯 1 胸；每侧八根：上臂根 上臂 小臂 手 大腿根 大腿 小腿 脚。左 k=0，右 k=1
  const id = (k, q) => 2 + 8 * k + q, PEL = 0, CHE = 1;
  // 一条肢体的两个坐标架：Y 朝根，Z 朝关节顶出去的一面，X 两段共用
  function frames(S, E, W, hint) {
    const Y = norm(sub(S, E)), D = norm(sub(W, E)); let Z = sub(mul(Y, dot(D, Y)), D), h = sub(hint, mul(Y, dot(hint, Y))); const l = len(Z), k = smooth(.05, .22, l); h = norm(h); Z = norm(add(mul(norm(l > 1e-5 ? Z : h), k), mul(h, 1 - k))); Z = norm(sub(Z, mul(Y, dot(Z, Y)))); const X = cross(Y, Z), Y2 = mul(D, -1), X2 = norm(sub(X, mul(Y2, dot(X, Y2)))); return { X, Y, Z, X2, Y2, Z2: cross(X2, Y2) };
  }
  const SIDE = [-1, 1].map(e => {
    const S = [e * .160, .434, -.002], E = add(S, mul(norm([e * .60, -.76, -.24]), U)), W = add(E, mul(norm([e * .36, -.74, -.57]), F)), H = [e * .090, .005, .002], K = add(H, mul(norm([e * .11, -.90, -.40]), T)), A = add(K, mul(norm([e * .035, -.985, .19]), L));
    return { e, S, E, W, H, K, A, arm: frames(S, E, W, [e * .5, -.3, 1]), leg: frames(H, K, A, [0, 0, -1]) };
  });

  // ---------- 曲面 ----------
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
  const tab = K => { const n = 256, lo = K[0][0], hi = K[K.length - 1][0], w = K[0].length - 1, T = new Float32Array((n + 1) * w); for (let i = 0; i <= n; i++) { const y = lerp(lo, hi, i / n); let q = 0; while (q < K.length - 2 && y > K[q + 1][0]) q++; const a = K[q], b = K[q + 1], t = sat((y - a[0]) / (b[0] - a[0])), e = t * t * (3 - 2 * t); for (let c = 0; c < w; c++) T[i * w + c] = lerp(a[c + 1], b[c + 1], lerp(t, e, .6)); } return (y, c) => { const u = clamp((y - lo) / (hi - lo), 0, 1) * n, i = Math.min(n - 1, u | 0), f = u - i; return T[i * w + c] * (1 - f) + T[(i + 1) * w + c] * f; }; };
  // 上身每一高度：半宽、前、后、前后偏
  const BODY = tab([[-.128, .050, .046, .052, .010], [-.105, .110, .084, .096, .010], [-.060, .152, .106, .122, .008], [0, .162, .111, .126, .004], [.055, .151, .103, .112, 0], [.10, .145, .100, .105, 0], [.18, .159, .114, .113, 0], [.27, .183, .133, .126, 0], [.345, .196, .138, .131, 0], [.400, .193, .125, .126, .002], [.440, .172, .109, .114, .006], [.478, .130, .097, .103, .010], [.512, .101, .093, .097, .008], [.545, .095, .092, .095, .004], [.560, .092, .090, .093, .002]]);
  const ARM = tab([[-.035, .079], [.04, .081], [.13, .0690], [.24, .0592], [.315, .0570], [.39, .0535], [.46, .0472], [.52, .0412], [.56, .0352], [.585, .0305], [.600, .0275]]);
  const LEG = tab([[-.08, .098], [0, .109], [.09, .1080], [.20, .0980], [.32, .0855], [.43, .0800], [.52, .0815], [.62, .0850], [.71, .0910], [.77, .0970], [.80, .0985]]);
  const HEM = T + L - .040, P23 = 1 / .84;
  function dTrunk(x, y, z) {
    const w = BODY(y, 0), c = BODY(y, 3), Z = z - c, d = Z < 0 ? BODY(y, 1) : BODY(y, 2), r = Math.pow(Math.pow(Math.abs(x) / w, 2 * P23) + Math.pow(Math.abs(Z) / d, 2 * P23), .42), rad = Math.hypot(x, Z), sf = r > .05 ? rad / r : Math.min(w, d); let q = (r - 1) * sf * .92;
    q = Math.max(q, y - .556, -.128 - y); if (y > .46) { const i = Math.pow(Math.pow(Math.abs(x) / .076, 2) + Math.pow(Math.abs(Z) / .074, 2), .5); q = Math.max(q, Math.min((1 - i) * .074, y - .485)); }
    return q;
  }
  // 沿肢体走多远、在哪个方向上：两段在关节处平滑过渡
  function along(q, leg, x, y, z) {
    const S = leg ? q.H : q.S, E = leg ? q.K : q.E, f = leg ? q.leg : q.arm, L1 = leg ? T : U, dx = x - E[0], dy = y - E[1], dz = z - E[2];
    const a = -(dx * f.Y[0] + dy * f.Y[1] + dz * f.Y[2]), b = -(dx * f.Y2[0] + dy * f.Y2[1] + dz * f.Y2[2]), t = smooth(-.055, .055, (a + b) * .5); void S; return [L1 + a * (1 - t) + b * t, t, dx, dy, dz, a, b];
  }
  function dLimb(q, leg, x, y, z) {
    const f = leg ? q.leg : q.arm, L1 = leg ? T : U, R = leg ? LEG : ARM, dx = x - (leg ? q.K : q.E)[0], dy = y - (leg ? q.K : q.E)[1], dz = z - (leg ? q.K : q.E)[2], a = -(dx * f.Y[0] + dy * f.Y[1] + dz * f.Y[2]), b = -(dx * f.Y2[0] + dy * f.Y2[1] + dz * f.Y2[2]), l2 = dx * dx + dy * dy + dz * dz;
    const c = clamp(a, leg ? -L1 - .03 : -L1, 0), e = clamp(b, 0, (leg ? L : F) + .02), r1 = Math.sqrt(Math.max(0, l2 - a * a) + (a - c) * (a - c)), r2 = Math.sqrt(Math.max(0, l2 - b * b) + (b - e) * (b - e)); let d = smin(r1 - R(L1 + c, 0), r2 - R(L1 + e, 0), .05);
    if (leg) d = Math.max(d, L1 + b - HEM); else d = Math.max(d, L1 + b - U - F + .004); return d;
  }
  const arc = Array.from({ length: 9 }, (_, i) => { const a = lerp(-.25, PI + .25, i / 8); return [Math.cos(a) * .104, .492 - .038 * Math.sin(a), .010 + Math.sin(a) * .094, .024 + .017 * Math.sin(a)]; });
  function dHood(x, y, z) { let m = 9; for (let i = 0; i < 8; i++) { const a = arc[i], b = arc[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = x - a[0], wy = y - a[1], wz = z - a[2], t = clamp((wx * ux + wy * uy + wz * uz) / (ux * ux + uy * uy + uz * uz), 0, 1); m = Math.min(m, Math.hypot(wx - ux * t, wy - uy * t, wz - uz * t) - lerp(a[3], b[3], t)); } return m; }
  // 臀、三角肌：没有它们，胯和肩就像插进去的管子
  function body(x, y, z) {
    let d = dTrunk(x, y, z); if (y < .16) { const h = Math.hypot(Math.abs(x) - .074, y + .032, z - .048) - .098; d = smin(d, h, .06); const a = dLimb(SIDE[0], 1, x, y, z), b = dLimb(SIDE[1], 1, x, y, z); d = smin(d, smin(a, b, .025), .075); }
    if (y > .02 || Math.abs(x) > .2) { const q = SIDE[x < 0 ? 0 : 1], h = Math.hypot(Math.abs(x) - .156, y - .444, z + .002) - .073; if (y > .3) d = smin(d, h, .05); d = smin(d, dLimb(q, 0, x, y, z), .055); }
    if (y > .38) d = smin(d, dHood(x, y, z), .022); return d;
  }
  const grad = (f, x, y, z, e) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };

  // ---------- 每一点跟着哪几根骨头 ----------
  // 返回 [胯胸, 左臂, 右臂, 左腿, 右腿] 的份额
  function part(x, y, z) {
    const dt = dTrunk(x, Math.min(y, .50), z), o = [1, 0, 0, 0, 0], hip = Math.min(dt, Math.hypot(Math.abs(x) - .074, y + .032, z - .048) - .098);
    if (y < .22) for (const k of [0, 1]) { const q = SIDE[k], dl = dLimb(q, 1, x, y, z); o[3 + k] = smooth(-.075, .060, hip - dl - .030 * smooth(.0, .10, y) + .10 * smooth(-.10, -.20, y)) * smooth(-.030, .030, x * q.e); }
    if (y > -.30) for (const k of [0, 1]) { const q = SIDE[k]; if (x * q.e < .08) continue; const da = dLimb(q, 0, x, y, z); o[1 + k] = smooth(-.050, .055, dt - da) * smooth(.085, .150, x * q.e); }
    const a = Math.min(1, o[1] + o[2]), l = Math.min(1, o[3] + o[4]); if (a > 0 && l > 0) { if (o[1] + o[2] > l) o[3] = o[4] = 0; else o[1] = o[2] = 0; } o[0] = Math.max(0, 1 - o[1] - o[2] - o[3] - o[4]); return o;
  }
  const W18 = new Float32Array(NB);
  function weights(x, y, z, only) { // only：'pel' 'che' 'body' 只在躯干里分；数组直接照给
    W18.fill(0); if (Array.isArray(only)) { for (const [b, w] of only) W18[b] = w; return W18; } const c = smooth(.05, .30, y); if (only === 'che') W18[CHE] = 1; else if (only === 'pel') W18[PEL] = 1; else { if (only && y > .30) { W18[CHE] = 1; return W18; }
      const o = only ? [1, 0, 0, 0, 0] : part(x, y, z); const cc = only === 'pack' ? .55 + .45 * c : only === 'strap' ? lerp(c, .55 + .45 * c, smooth(-.06, .10, z)) : c; W18[PEL] = o[0] * (1 - cc); W18[CHE] = o[0] * cc;
      for (const k of [0, 1]) { const q = SIDE[k]; if (o[1 + k] > 0) { const [s] = along(q, 0, x, y, z), f = smooth(U - .085, U + .085, s), t = smooth(.02, .27, s); W18[id(k, 0)] += o[1 + k] * (1 - f) * (1 - t); W18[id(k, 1)] += o[1 + k] * (1 - f) * t; W18[id(k, 2)] += o[1 + k] * f; }
        if (o[3 + k] > 0) { const [s] = along(q, 1, x, y, z), f = smooth(T - .105, T + .105, s), t = smooth(.05, .34, s); W18[id(k, 4)] += o[3 + k] * (1 - f) * (1 - t); W18[id(k, 5)] += o[3 + k] * (1 - f) * t; W18[id(k, 6)] += o[3 + k] * f; } } } return W18;
  }
  // 一点最多四根骨头，压成 8 个字节
  function packW(W, B, o) { let s = 0; const top = []; for (let i = 0; i < NB; i++) if (W[i] > .004) top.push(i); top.sort((a, b) => W[b] - W[a]); top.length = Math.min(4, top.length); for (const i of top) s += W[i]; let left = 255; for (let q = 0; q < 4; q++) { const i = top[q]; if (i === undefined) { B[o + q] = 0; B[o + 4 + q] = 0; continue; } const w = q === top.length - 1 ? left : Math.min(left, Math.round(W[i] / s * 255)); left -= w; B[o + q] = i; B[o + 4 + q] = w; } }
  // 给现成的网格配骨头：fn(x,y,z) 返回 only
  function skinify(m, fn) { const n = m.v.length / STRIDE, B = new Uint8Array(n * 8); for (let q = 0; q < n; q++) { const o = q * STRIDE, x = m.v[o], y = m.v[o + 1], z = m.v[o + 2]; packW(weights(x, y, z, fn ? fn(x, y, z) : undefined), B, q * 8); } m.b = B; m.sk = 1; return m; }

  // ---------- 布面坐标 ----------
  // 绗线都是有方向的：胸口背后走 V 字，胳膊腿上是朝手脚尖指过去的人字。三种绗法一种比一种密、斜、薄。st 每块布一格多长，k 躯干的 V 有多深，sl 四肢斜多少，amp 鼓多高
  const STY = [{ st: [.070, .066, .066, .078, .078], k: .10, sl: .38, amp: .66 }, { st: [.052, .053, .053, .061, .061], k: .17, sl: .78, amp: .48 }, { st: [.043, .046, .046, .053, .053], k: .20, sl: 1.02, amp: .38 }], styOf = t => t < 2 ? 0 : t < 5 ? 1 : 2;
  const vee = c => Math.sqrt(c * c + .02);
  // 第几块布、沿它走多远、绕到哪个角度、离拼缝多远
  function where(x, y, z) {
    const o = part(x, y, z).slice(); let r = 0, m2 = 0; for (let i = 1; i < 5; i++) if (o[i] > o[r]) r = i; for (let i = 0; i < 5; i++) if (i !== r) m2 = Math.max(m2, o[i]); const gap = o[r] - m2, L = [[y, Math.atan2(z - .005, x)]];
    for (let i = 1; i < 5; i++) { if (!(o[i] > 0) && i !== r) { L.push(null); continue; } const leg = i > 2, q = SIDE[(i - 1) % 2], [s, t, dx, dy, dz] = along(q, leg, x, y, z), f = leg ? q.leg : q.arm, X = dx * (f.X[0] * (1 - t) + f.X2[0] * t) + dy * (f.X[1] * (1 - t) + f.X2[1] * t) + dz * (f.X[2] * (1 - t) + f.X2[2] * t), Z = dx * (f.Z[0] * (1 - t) + f.Z2[0] * t) + dy * (f.Z[1] * (1 - t) + f.Z2[1] * t) + dz * (f.Z[2] * (1 - t) + f.Z2[2] * t); L.push([s, Math.atan2(Z, X * q.e)]); }
    return { o, r, gap, L };
  }
  // [第几块布, 横着几米, 第几格, 角度, 离拼缝多远, 沿这块布走多远]
  function weave(w, S) {
    const r = w.r, [s, a] = w.L[r], c = Math.cos(a); let u, v; if (r === 0) { v = (s - S.k * vee(c)) / S.st[0] + 9.35; u = a * .165; }
    else { const leg = r > 2; v = (s + S.sl * (leg ? .088 : .060) * Math.sqrt(a * a + .05)) / S.st[r] + 20 * r + .3; u = a * (leg ? .092 : .066); } return [r, u, v, a, w.gap, s];
  }
  const cloth = (x, y, z, S) => weave(where(x, y, z), S || STY[1]);
  // 拼色：离“弹力侧片”和“肩部”的边各有多远，里面为正。几块布交界处按份额掺，线条才连得起来
  const hw = K => { const f = tab(K); return s => f(s, 0); };
  const TS = hw([[-.12, .62], [-.04, .50], [.05, .37], [.12, .37], [.22, .47], [.31, .60], [.36, .42], [.41, -.10], [.56, -.8]]), AI = hw([[-.04, .8], [.05, .78], [.16, .50], [.28, .36], [.42, .34], [.52, .50], [.60, .6]]), LO = hw([[-.08, .62], [.02, .48], [.14, .36], [.30, .27], [.46, .25], [.60, .30], [.72, .46], [.80, .5]]), LI = hw([[-.08, .8], [.04, .62], [.16, .40], [.30, .27], [.44, .33], [.58, .56], [.70, .80], [.80, .9]]);
  // 第三个数是亮色线：离线的中心几个“半宽”（1 以内是实的，-1.75 到 -2.1 之间还有一道细的）。胳膊外侧一道从肩到腕收尖，身侧和腿外侧顺着弹力布的前沿走
  const taper = (s, a, b) => Math.max(.0003, Math.min(1, (s - a) / .10, (b - s) / .16));
  function seams(w, x) {
    let P = 0, Y = 0, B = 0, n = 0; const cl = v => clamp(v, -30, 30);
    for (let i = 0; i < 5; i++) { const k = w.o[i]; if (!(k > 0)) continue; const [s, a] = w.L[i], A = Math.abs(a); n += k;
      if (i === 0) { const p = (TS(s) - Math.min(A, PI - A)) * .165, h = .0036 * taper(s, -.07, .40); P += k * p; Y += k * (s - .262 - .50 * Math.sqrt(x * x + .0002)) * .89; B += k * (s > .39 ? -30 : a > 0 ? 30 : cl((p + .0052) / h)); }
      else if (i < 3) { P += k * (AI(s) - (PI - A)) * .064; Y += k * (.172 + .062 * Math.cos(a) - s); B += k * cl((a - lerp(.10, -1.05, smooth(.08, .46, s))) * .060 / (lerp(.0095, .0050, sat(s / .5)) * taper(s, .045, .575))); }
      else { const p = (LI(s) - A) * .092; P += k * Math.max((LO(s) - (PI - A)) * .092, p); Y += k * -.12; B += k * (a < 0 ? 30 : cl((p + .0058) / (.0040 * taper(s, .05, .70)))); } }
    return [P / (n || 1), Y / (n || 1), B / (n || 1)];
  }
  // 绒把每一格撑起来：格格不一样，针脚边上收出小褶
  function puff(c, amp) {
    const [r, u, v, a, gap] = c, i = Math.floor(v), f = v - i, s = Math.pow(Math.max(0, Math.sin(PI * f)), .52), sd = r * 17.3, A = (r === 0 ? .0125 : r < 3 ? .0098 : .0118) * amp, b = smooth(.02, .34, gap), e = Math.min(f, 1 - f);
    let d = A * (.86 + .5 * noise(i * 3.1 + sd, Math.cos(a) * 1.3 + 4)) * (s - .60); d += .0036 * amp * s * noise(u * 11 + i * 5.3 + sd, f * 1.6 + i); d += .0021 * amp * Math.exp(-e * 11) * (noise(u * 46 + i * 9.7, sd + (f < .5 ? 3 : 8)) - .1); return d * b - .0035 * (1 - smooth(0, .20, gap)); }
  // 膝、肘的补强布是盾形的，上下两头都是人字尖；底下不鼓
  const KNEE = { s0: .322, s1: .548, dip: .040, w: s => s < .30 ? lerp(.66, .90, s / .30) : lerp(.90, .46, Math.pow((s - .30) / .70, 1.25)) }, ELB = { s0: .234, s1: .400, dip: .026, w: s => s < .30 ? lerp(.70, .94, s / .30) : lerp(.94, .50, Math.pow((s - .30) / .70, 1.25)) };
  const flat = c => { const r = c[0]; if (!r) return 0; const K = r > 2 ? KNEE : ELB, d = c[3] - PI / 2, t0 = (c[5] - K.s0) / (K.s1 - K.s0), t = t0 - K.dip / (K.s1 - K.s0) * (1 - Math.min(1, Math.abs(d) / .8)) * sat(t0); if (t < -.1 || t > 1.1) return 0; return smooth(-.04, .05, t) * smooth(1.04, .95, t) * smooth(1.06, .92, Math.abs(d) / K.w(sat(t))); };
  const belt = (x, y, z) => { let d = -.0125 * Math.exp(-Math.pow((y - .045) / .020, 2)); for (const k of [0, 1]) { const q = SIDE[k]; if (x * q.e > 0 && y < .05) { const [s] = along(q, 1, x, y, z); d -= .0100 * Math.exp(-Math.pow((s - .118 - .02 * (z + .02) * 4) / .019, 2)); } } return d; };

  // ---------- 主曲面：每 8 毫米一格 ----------
  let BASE = null; const CORE = [];
  function base() {
    if (BASE) return BASE; const h = .0082, lo = [-.53, -.80, -.335], n = [130, 167, 66], W = n[0] + 1, H = n[1] + 1, D = n[2] + 1, G = new Float32Array(W * H * D), at = new Int32Array(W * H * D).fill(-1);
    for (let k = 0; k < D; k++) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = (k * H + j) * W + i, e = ((k & ~3) * H + (j & ~3)) * W + (i & ~3), c = ((k & ~1) * H + (j & ~1)) * W + (i & ~1); if (e !== q && Math.abs(G[e]) > .075) { G[q] = G[e]; continue; } if (c !== q && Math.abs(G[c]) > .034) { G[q] = G[c]; continue; } G[q] = body(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h); }
    const P = [], I = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], O = [0, 1, W, W + 1, W * H, W * H + 1, W * H + W, W * H + W + 1], v = new Float32Array(8);
    for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) { const q = (k * H + j) * W + i; let m = 0; for (let c = 0; c < 8; c++) { v[c] = G[q + O[c]]; if (v[c] < 0) m |= 1 << c; } if (m === 0 || m === 255) continue; let x = 0, y = 0, z = 0, t = 0; for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const u = v[a] / (v[a] - v[b]); x += (a & 1) + u * ((b & 1) - (a & 1)); y += ((a >> 1) & 1) + u * (((b >> 1) & 1) - ((a >> 1) & 1)); z += (a >> 2) + u * ((b >> 2) - (a >> 2)); t++; } at[q] = P.length / 3; P.push(lo[0] + (i + x / t) * h, lo[1] + (j + y / t) * h, lo[2] + (k + z / t) * h); }
    const quad = (a, b, c, e, flip) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; flip ? I.push(a, c, b, a, e, c) : I.push(a, b, c, a, c, e); }, Q = (i, j, k) => (k * H + j) * W + i;
    for (let k = 1; k < n[2]; k++) for (let j = 1; j < n[1]; j++) for (let i = 1; i < n[0]; i++) { const q = Q(i, j, k), s = G[q] < 0; if (s !== G[q + 1] < 0) quad(at[Q(i, j - 1, k - 1)], at[Q(i, j, k - 1)], at[q], at[Q(i, j - 1, k)], !s); if (s !== G[q + W] < 0) quad(at[Q(i - 1, j, k - 1)], at[Q(i - 1, j, k)], at[q], at[Q(i, j, k - 1)], !s); if (s !== G[q + W * H] < 0) quad(at[Q(i - 1, j - 1, k)], at[Q(i, j - 1, k)], at[q], at[Q(i - 1, j, k)], !s); }
    const c = P.length / 3, NM = new Float32Array(c * 3), AO = new Float32Array(c), WT = new Uint8Array(c * 8), WH = [], CUT = new Uint8Array(c), SM = new Float32Array(c * 3);
    for (let q = 0; q < c; q++) {
      let x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2], N; for (let r = 0; r < 2; r++) { N = grad(body, x, y, z, .004); const d = clamp(body(x, y, z), -.006, .006); x -= N[0] * d; y -= N[1] * d; z -= N[2] * d; } P[q * 3] = x; P[q * 3 + 1] = y; P[q * 3 + 2] = z; NM.set(N, q * 3);
      const w = where(x, y, z); WH.push(w); CUT[q] = N[1] > .55 && y > .53 || N[1] < -.55 && y < -.70 || y > .47 && Math.hypot(x, z) < .085 ? 1 : 0; SM.set(seams(w, x), q * 3); packW(weights(x, y, z), WT, q * 8); let o = 0; for (const s of [.03, .075, .15]) o += clamp(body(x + N[0] * s, y + N[1] * s, z + N[2] * s) / (s * .9), 0, 1); AO[q] = .34 + .66 * o / 3;
    }
    return BASE = { P, I, NM, AO, WT, WH, CUT, SM, c };
  }
  function core(k) {
    k = k === undefined ? 1 : k; if (CORE[k]) return CORE[k]; const S = STY[k], { P, I, NM, AO, WT, WH, CUT, SM, c } = base(), X = new Float32Array(c * 3), C = [];
    for (let q = 0; q < c; q++) {
      const x = P[q * 3], y = P[q * 3 + 1], z = P[q * 3 + 2], K = weave(WH[q], S), cut = CUT[q], dp = SM[q * 3], dy = SM[q * 3 + 1], arm = K[0] === 1 || K[0] === 2; K.cut = cut; C.push(K); let d = 0;
      if (!cut) { const fl = flat(K), pan = smooth(.004, -.018, dp); d = -.004 * fl + (1 - fl) * (puff(K, S.amp) * (y > .50 ? .4 : 1) * (arm ? 1 - .8 * smooth(.50, .57, K[5]) : 1) * pan - .0030 * (1 - pan)) - .0022 * (Math.exp(-dp * dp * 2.6e4) + (dp < 0 ? Math.exp(-dy * dy * 2.6e4) : 0)); }
      d += belt(x, y, z); X[q * 3] = x + NM[q * 3] * d; X[q * 3 + 1] = y + NM[q * 3 + 1] * d; X[q * 3 + 2] = z + NM[q * 3 + 2] * d;
    }
    const N = new Float32Array(c * 3); for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, e = I[t + 2] * 3, ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], wx = X[e] - X[a], wy = X[e + 1] - X[a + 1], wz = X[e + 2] - X[a + 2], x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx; for (const q of [a, b, e]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } }
    // 拼缝和绕一圈的接头处把点拆开，两边各用各的布面坐标
    const map = new Map(), out = [], idx = [], wt = [], per = [0, .165, .066, .066, .092, .092].map((v, i) => [TAU * .165, TAU * .066, TAU * .066, TAU * .092, TAU * .092][i]);
    for (let t = 0; t < I.length; t += 3) { const T3 = [I[t], I[t + 1], I[t + 2]], R = T3.map(q => C[q][0]), r = R[0] === R[1] || R[0] === R[2] ? R[0] : R[1] === R[2] ? R[1] : R[0], uv = T3.map(q => C[q][0] === r ? [C[q][1], C[q][2]] : null), ok = uv.find(Boolean); for (let i = 0; i < 3; i++) if (!uv[i]) uv[i] = [ok[0], Math.floor(ok[1]) + .02]; let M = Math.max(uv[0][0], uv[1][0], uv[2][0]); for (const w of uv) if (M - w[0] > per[r] * .5) w[0] += per[r];
      for (let i = 0; i < 3; i++) { const q = T3[i], key = q + '|' + r + '|' + (uv[i][0] > C[q][1] + .01 && C[q][0] === r ? 1 : 0) + (C[q][0] === r ? '' : 'x' + Math.round(uv[i][0] * 40) + ',' + Math.round(uv[i][1])); let j = map.get(key); if (j === undefined) { j = out.length; map.set(key, j); out.push([q, uv[i][0], uv[i][1]]); } idx.push(j); } }
    return CORE[k] = { X, N, AO, C, WT, SM, out, idx, P };
  }
  // 顶点的颜色位存的是：明暗、离侧片边多远、离肩部边多远、离亮色线多远；档位放在金属度那一位（档 + 1），颜色由着色器查 SUIT_PAL
  function suit(tier, inner) {
    const c = core(styOf(tier)), n = c.out.length, v = new Float32Array(n * STRIDE), B = new Uint8Array(n * 8), d = hex(inner || 0x14161a);
    for (let j = 0; j < n; j++) { const [q, u, w] = c.out[j], o = j * STRIDE, l = Math.hypot(c.N[q * 3], c.N[q * 3 + 1], c.N[q * 3 + 2]) || 1, cut = c.C[q].cut, a = c.AO[q]; v[o] = c.X[q * 3]; v[o + 1] = c.X[q * 3 + 1]; v[o + 2] = c.X[q * 3 + 2]; v[o + 3] = c.N[q * 3] / l; v[o + 4] = c.N[q * 3 + 1] / l; v[o + 5] = c.N[q * 3 + 2] / l; v[o + 6] = u; v[o + 7] = cut ? .5 : w; if (cut) { v[o + 8] = d[0] * a; v[o + 9] = d[1] * a; v[o + 10] = d[2] * a; } else { v[o + 8] = a; v[o + 9] = c.SM[q * 3]; v[o + 10] = c.SM[q * 3 + 1]; v[o + 11] = c.SM[q * 3 + 2]; v[o + 13] = tier + 1; } v[o + 12] = .42; v[o + 15] = cut ? 14 : 7; for (let e = 0; e < 8; e++) B[j * 8 + e] = c.WT[q * 8 + e]; }
    return { v, i: n > 65535 ? new Uint32Array(c.idx) : new Uint16Array(c.idx), n: c.idx.length, b: B, sk: 1 };
  }

  // ---------- 贴着身体表面找点 ----------
  const cast = (o, d, r0) => { let r = r0 || .24; for (let i = 0; i < 26; i++) { const e = body(o[0] + d[0] * r, o[1] + d[1] * r, o[2] + d[2] * r); if (Math.abs(e) < .0004) break; r -= e * .85; if (r < .004) { r = .004; break; } } return r; };
  const onT = (y, a, up) => { const o = [0, y, .005], d = [Math.cos(a), 0, Math.sin(a)], r = cast(o, d) + (up || 0); return [o[0] + d[0] * r, y, o[2] + d[2] * r]; };
  // 肢体上：沿轴 s 米、角度 a（0 朝外，π/2 朝关节顶出去的一面）
  const axis = (q, leg, s) => { const f = leg ? q.leg : q.arm, E = leg ? q.K : q.E, L1 = leg ? T : U, w = .07, x = s - L1, t = smooth(-w, w, x), p = add(E, mul(add(mul(f.Y, 1 - t), mul(f.Y2, t)), -x)), X = norm(mix(f.X, f.X2, t)), Z = norm(mix(f.Z, f.Z2, t)), b = Math.max(0, 1 - Math.abs(x) / w), n = norm(add(f.Y, f.Y2)); void n; return [add(p, mul(Z, -b * b * .010)), X, Z]; };
  const onL = (k, leg, s, a, up) => { const q = SIDE[k], [o, X, Z] = axis(q, leg, s), d = norm(add(mul(X, Math.cos(a) * -q.e), mul(Z, Math.sin(a)))), r = cast(o, d, .17) + (up || 0); return add(o, mul(d, r)); };

  // ---------- 拉链、补强布、口袋、裤脚 ----------
  function trims(m, o) {
    const pal = SKI.SUIT_PAL[o.tier || 0], up2 = (c, k) => hex(c).map(q => q * k + .004), dk = o.trim || up2(pal.p, 1.5), line = (f, n) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), fr = -PI / 2;
    // 一片补强布：边上收下去，中间略鼓，纹理不横断
    const patch = (at, n, k, up, wd, hd, uv) => { m.loft(Array.from({ length: n + 1 }, (_, i) => Array.from({ length: k + 1 }, (_, j) => { const u = i / n * 2 - 1, w = j / k * 2 - 1, e = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 7)), .5) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(w), 7)), .5); return at(i / n, j / k, lerp(-.012, up, e) + .0016 * noise(i * .7, j * .6) * e); })), false, uv || ((s, t) => [t * wd, 100 + s * hd])); };
    m.color(dk).set(.62, 0, 0, 7);
    const shield = (k, leg, K, n, j, up, ribs) => { const at = (s, w, h) => onL(k, leg, lerp(K.s0, K.s1, s) + K.dip * s * (1 - Math.abs(w)), PI / 2 + w * K.w(s), h); m.color(dk).set(.62, 0, 0, 7); patch((s, t, u) => at(s, t * 2 - 1, u + ribs * Math.sin(s * PI * 10) * smooth(.16, .30, s) * smooth(.86, .70, s) * smooth(1, .7, Math.abs(t * 2 - 1))), n, j, up, leg ? .17 : .12, leg ? .24 : .18);
 };
    for (const k of [0, 1]) { shield(k, 1, KNEE, 46, 22, .0082, .0021); shield(k, 0, ELB, 34, 18, .0070, .0015); }
    m.color(0x23272d).set(.7, 0, 0, 7); for (const k of [0, 1]) { // 裤脚护套：盖住靴筒，内侧加一块防冰爪的硬布
      m.loft(line(s => Array.from({ length: 40 }, (_, j) => onL(k, 1, lerp(.700, HEM - .002, s), j / 40 * TAU, .0045 + .0035 * Math.sin(s * PI) + .0015 * noise(j * .5, s * 4))), 12), true, (s, t) => [t * .60, 100 + s * .09]);
      m.color(0x0d0f12).set(.8, 1, 0, 13).tube(Array.from({ length: 41 }, (_, j) => onL(k, 1, HEM - .006, j / 40 * TAU, .0070)), [.0030, .0075], 8, { open: true, up: [0, 1, 0], uv: (s, t) => [t * .02, s * .56] }); m.color(0x2c3037).set(.45, 0, 0, 8); patch((s, t, up) => onL(k, 1, lerp(.690, HEM - .012, s), PI + lerp(-.75, .75, t), up), 14, 14, .0125, .1, .1, () => [0, 0]); m.color(0x23272d).set(.7, 0, 0, 7);
      const z = line(s => onL(k, 1, lerp(.16, .690, s), .10, .0062), 56); m.color(dk).set(.62, 0, 0, 7).tube(z, [.0018, .0120], 8, { up: [SIDE[k].e, 0, 0], uv: (p, q) => [q * .05, 100 + p * .3] }); m.color(0x0d0f12).set(.6, 1, 0, 13).tube(z.map((p, i) => onL(k, 1, lerp(.16, .690, i / 56), .10, .0085)), [.0018, .0042], 7, { up: [SIDE[k].e, 0, 0], uv: (p, q) => [q * .012, p * .54] }); if (o.tier > 1) { const zp = (t, h) => onL(k, 1, lerp(.150, .236, t), lerp(1.02, .62, t), h); m.color(dk).set(.62, 0, 0, 7).tube(line(t => zp(t, .0095), 14), [.0016, .0095], 7, { up: [0, 1, 0], uv: (p, q) => [q * .04, 100 + p * .1] }); m.color(0x0d0f12).set(.6, 1, 0, 13).tube(line(t => zp(t, .0118), 14), [.0012, .0028], 6, { up: [0, 1, 0], uv: (p, q) => [q * .012, p * .08] }); } m.color(0xc9ced4).set(.2, 1, 0, 10).box(onL(k, 1, .175, .10, .012), [.005, .016, .008], .0015); m.color(0x23272d).set(.7, 0, 0, 7); }
    // 前襟、主拉链
    m.color(dk).set(.6, 0, 0, 7); const da = w => w / .13; m.loft(line(s => [-1, -.7, 0, .7, 1].map(w => onT(lerp(-.060, .515, s), fr + w * da(.017), Math.abs(w) > .9 ? .001 : .0075)), 64), false, (s, t) => [t * .04, 100 + s * .58]);
    m.color(o.tier > 1 ? o.acc : 0x0d0f12).set(.6, 1, 0, 13).tube(line(s => onT(lerp(-.055, .512, s), fr, .0100), 64), [.0024, .0052], 7, { up: [1, 0, 0], uv: (s, t) => [t * .014, s * .56] });
    m.color(0xc9ced4).set(.2, 1, 0, 10).box(onT(.482, fr, .0135), [.007, .016, .004], .0015); m.color(o.acc).set(.8, 1, 0, 13).tube([onT(.476, fr, .015), onT(.450, fr + .03, .014), onT(.434, fr + .05, .012)], [.0012, .0040], 6, { up: [1, 0, 0], uv: (s, t) => [t * .01, s * .05] });
    // 胸前两只斜口袋：和绗线一个走向
    const fx = x => Math.atan2(-.118 * Math.sqrt(1 - Math.pow(x / .19, 2)), x); for (const s of [-1, 1]) { const at = (t, up) => { const x = lerp(.030, .104, t); return onT(.186 + .50 * x, fx(s * x), up); }, A = line(t => at(t, .0065), 20); m.color(dk).set(.6, 0, 0, 7).tube(A, [.0016, .0100], 8, { up: [0, 1, 0], uv: (p, q) => [q * .05, 100 + p * .3] }); m.color(0x0d0f12).set(.6, 1, 0, 13).tube(line(t => at(t, .0088), 20), [.0018, .0038], 7, { up: [0, 1, 0], uv: (p, q) => [q * .012, p * .10] }); m.color(o.acc).set(.8, 1, 0, 13).tube([at(.98, .010), onT(.226, fx(s * .108), .013), onT(.212, fx(s * .110), .011)], [.0010, .0034], 6, { up: [1, 0, 0], uv: (p, q) => [q * .01, p * .04] }); }
    // 热压的字：小臂外侧和大腿外侧各一条，胸口一个小标
    if (o.tier > 0) { const PR = SKI.ATLAS.print, MK = SKI.ATLAS.mark, uvr = (R4, f) => (s, t) => { const [a, b] = f(s, t).map((q, i) => (q - (i ? .10 : .045)) / (i ? .80 : .91)); return [lerp(R4[0], R4[2], clamp(a, 0, 1)), lerp(R4[1], R4[3], clamp(b, 0, 1))]; }; m.color([.78, .81, .85]).set(.5, 0, 0, 1);
      for (const k of [0, 1]) { const e = k ? -1 : 1, rd = k ? (s, t) => [1 - s, 1 - t] : (s, t) => [s, t]; patch((s, t, up) => onL(k, 0, lerp(.365, .492, s), -1.72 + e * (t - .5) * .28, up), 26, 5, .0040, 1, 1, uvr(PR, rd)); patch((s, t, up) => onL(k, 1, lerp(.148, .304, s), .98 + e * (t - .5) * .178, up), 34, 5, .0050, 1, 1, uvr(PR, rd)); }   // 右边要反着绕，布面才朝外
      patch((s, t, up) => onT(lerp(.352, .312, s), Math.atan2(-.118, .088 + (t - .5) * .040), up), 8, 8, .0050, 1, 1, uvr(MK, (s, t) => [t, s])); }
    // 袖口：收紧的弹力边，压在手套护腕里面
    for (const k of [0, 1]) { m.color(0x24282e).set(.9, 0, 0, 14).loft(line(s => Array.from({ length: 28 }, (_, j) => onL(k, 0, lerp(.545, .592, s), j / 28 * TAU, .0030 * Math.sin(s * PI) + .0008)), 8), true, (s, t) => [s * 12, t * 40]); }
    // 领口包边：一圈抓绒，翻过领沿
    { const N = 56, E = a => [Math.cos(a) * .0715, .005 + Math.sin(a) * .0695], P = [[.534, .0010], [.545, .0028], [.556, .0026]].map(([y, u]) => Array.from({ length: N }, (_, j) => onT(y, j / N * TAU, u))), top = P[2].map((p, j) => { const q = E(j / N * TAU); return [(p[0] + q[0]) / 2, .5635, (p[2] + q[1]) / 2]; }); m.color(0x1a1d22).set(.95, 0, 0, 14).loft([...P, P[2].map((p, j) => mix([p[0], .5620, p[2]], top[j], .4)), top, ...[[.559, 1.02], [.550, .985], [.528, .97]].map(([y, k]) => top.map((_, j) => { const q = E(j / N * TAU); return [q[0] * k, y, q[1] * k]; }))], true, (s, t) => [s * 14, t * 90]); }
    // 立领里衬
    m.color(0x15181c).set(.95, 0, 0, 14).loft(line(s => Array.from({ length: 40 }, (_, j) => { const a = j / 40 * TAU, y = lerp(.490, .553, s); return [Math.cos(a) * .0745, y, .005 + Math.sin(a) * .0725]; }), 8), true, (p, q) => [p * 18, q * 100]);
  }
  SKI.HERO = { styOf, NB, U, F, T, L, SC, HEM, PEL, CHE, id, SIDE, frames, body, part, weights, skinify, packW, suit, trims, onT, onL, cloth, core };

  // ---------- 骨头：姿势 → 十八个刚体变换（对偶四元数） ----------
  const Qm = (X, Y, Z) => { const t = X[0] + Y[1] + Z[2]; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4]; } else if (X[0] > Y[1] && X[0] > Z[2]) { const s = Math.sqrt(1 + X[0] - Y[1] - Z[2]) * 2; q = [s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; } else if (Y[1] > Z[2]) { const s = Math.sqrt(1 + Y[1] - X[0] - Z[2]) * 2; q = [(Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]; } else { const s = Math.sqrt(1 + Z[2] - X[0] - Y[1]) * 2; q = [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s]; } return q; };
  const qm = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], qc = q => [-q[0], -q[1], -q[2], q[3]];
  const qr = (q, v) => { const t = mul(cross([q[0], q[1], q[2]], v), 2); return add(v, add(mul(t, q[3]), cross([q[0], q[1], q[2]], t))); };
  const arcQ = (a, b) => { const d = dot(a, b); if (d < -.9995) { const x = norm(Math.abs(a[0]) < .8 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0])); return [x[0], x[1], x[2], 0]; } const c = cross(a, b), s = Math.sqrt((1 + d) * 2); return [c[0] / s, c[1] / s, c[2] / s, s / 2]; };
  const I4 = [0, 0, 0, 1];
  // 站姿里每根骨头的朝向（四元数）和原点；手、脚用自己网格的坐标
  const BIND = { q: Array(NB).fill(I4), o: Array.from({ length: NB }, () => [0, 0, 0]) };
  SIDE.forEach((s, k) => { const A = s.arm, G = s.leg, set = (i, q, o) => { BIND.q[id(k, i)] = q; BIND.o[id(k, i)] = o; }; set(0, I4, s.S); set(1, Qm(A.X, A.Y, A.Z), s.S); set(2, Qm(A.X2, A.Y2, A.Z2), s.E); set(4, I4, s.H); set(5, Qm(G.X, G.Y, G.Z), s.H); set(6, Qm(G.X2, G.Y2, G.Z2), s.K); });
  // 从某根骨头的自身坐标建的网格（靴、手套）：绑定时就用自身坐标
  function rig() { return { q: BIND.q.slice(), o: BIND.o.slice(), R: Array(NB).fill(I4), T: Array.from({ length: NB }, () => [0, 0, 0]), out: new Float32Array(NB * 8) }; }
  // P：{ pel:{x,y,z,o}, che:{x,y,z,o}, arm:[{S,W,hint}×2], leg:[{H,A,hint}×2], hand:[m×2], foot:[m×2] }，左在前
  function solve(P, J) {
    J = J || { Q: Array(NB).fill(I4), O: Array.from({ length: NB }, () => [0, 0, 0]), out: new Float32Array(NB * 8), j: [] }; const put = (i, q, o) => { J.Q[i] = q; J.O[i] = o; };
    const qp = Qm(P.pel.x, P.pel.y, P.pel.z), qc0 = Qm(P.che.x, P.che.y, P.che.z); put(PEL, qp, P.pel.o); put(CHE, qc0, P.che.o); J.j = [];
    for (const k of [0, 1]) { const B = SIDE[k];
      const limb = (root, Lk, S, W, hint, l1, l2, par, upB, fB, a) => { let d = sub(W, S), l = len(d), R = (l1 + l2) * .9965; if (l > R) { S = lerpV(S, sub(W, mul(d, R / l)), 1); } const E = SKI.elbow(S, W, l1, l2, hint), f = frames(S, E, W, hint), dir = mul(f.Y, -1), d0 = qr(par, mul(fB.Y, -1)), sw = qm(arcQ(d0, dir), par); put(id(k, a), sw, S); put(id(k, a + 1), Qm(f.X, f.Y, f.Z), S); put(id(k, a + 2), Qm(f.X2, f.Y2, f.Z2), E); void root; void Lk; void upB; return { S, E, W, f }; };
      const A = P.arm[k], G = P.leg[k]; J.j[k] = { arm: limb(0, 0, A.S, A.W, A.hint, U, F, qc0, 0, B.arm, 0), leg: limb(0, 0, G.H, G.A, G.hint, T, L, qp, 0, B.leg, 4) };
      for (const [q, m] of [[3, P.hand && P.hand[k]], [7, P.foot && P.foot[k]]]) if (m) put(id(k, q), Qm([m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]), [m[12], m[13], m[14]]); }
    return J;
  }
  const lerpV = (a, b, t) => mix(a, b, t);
  // 写成着色器要的对偶四元数；B 是绑定姿势（默认站姿）
  function duals(J, B, out) {
    B = B || BIND; out = out || J.out; for (let i = 0; i < NB; i++) { const q = qm(J.Q[i], qc(B.q[i])), t = sub(J.O[i], qr(q, B.o[i])), d = qm([t[0] / 2, t[1] / 2, t[2] / 2, 0], q); out.set(q, i * 8); out.set(d, i * 8 + 4); } return out;
  }
  // 在处理器上弯一个点（测试和贴着身体摆东西时用）
  function bend(D, p, w) { let q = [0, 0, 0, 0], d = [0, 0, 0, 0], r = null; for (let i = 0; i < NB; i++) { if (!(w[i] > 0)) continue; const a = D.subarray(i * 8, i * 8 + 4), s = r && a[0] * r[0] + a[1] * r[1] + a[2] * r[2] + a[3] * r[3] < 0 ? -w[i] : w[i]; if (!r) r = a; for (let c = 0; c < 4; c++) { q[c] += D[i * 8 + c] * s; d[c] += D[i * 8 + 4 + c] * s; } } const l = Math.hypot(...q); q = q.map(v => v / l); d = d.map(v => v / l); const t = qm(d, qc(q)); return add(qr(q, p), [t[0] * 2, t[1] * 2, t[2] * 2]); }
  // 手套和靴子各有两截：手掌 + 护腕、靴壳 + 靴筒。p 关节在哪，a 上半截朝哪，w 过渡多长
  const JT = (p, a, w0, w1) => ({ p, a: norm(a), w0, w1 }), JOINT = { boot: JT([0, .160, .061], [0, .175, -.047], -.008, .030), sboot: JT([0, .115, .038], [0, .185, -.018], -.010, .055), handR: JT([.0563, -.0175, .120], [.0085, -.035, .102], -.016, .026), handL: JT([-.0563, -.0175, .120], [-.0085, -.035, .102], -.016, .026), gloR: JT([0, 0, .030], [0, -.002, .1], -.016, .026) }; JOINT.gloL = JOINT.griL = JOINT.griR = JOINT.gloR;
  function jointed(m, name) { const J = JOINT[name], n = m.v.length / STRIDE, B = new Uint8Array(n * 8); for (let q = 0; q < n; q++) { const o = q * STRIDE, w = Math.round(255 * smooth(J.w0, J.w1, (m.v[o] - J.p[0]) * J.a[0] + (m.v[o + 1] - J.p[1]) * J.a[1] + (m.v[o + 2] - J.p[2]) * J.a[2])), a = w < 128 ? 0 : 1; B[q * 8] = a; B[q * 8 + 1] = 1 - a; B[q * 8 + 4] = a ? w : 255 - w; B[q * 8 + 5] = a ? 255 - w : w; } m.b = B; m.sk = 1; return m; }
  // 下半截跟着矩阵 m，上半截朝 dir；lim 最多弯多少
  function pair(m, J, W, dir, lim) {
    const q0 = Qm([m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]), o = new Float32Array(16), a = qr(q0, J.a); if (lim) { const c = clamp(dot(a, dir), -1, 1), t = Math.acos(c); if (t > lim) dir = norm(mix(a, dir, lim / t)); } const q1 = qm(arcQ(a, dir), q0), put = (i, q, t) => { o.set(q, i * 8); o.set(qm([t[0] / 2, t[1] / 2, t[2] / 2, 0], q), i * 8 + 4); }; put(0, q0, [m[12], m[13], m[14]]); put(1, q1, sub(W, qr(q1, J.p))); return o;
  }
  const unmat = m => { const o = [1, 0, 0, m[3], 0, 1, 0, m[7], 0, 0, 1, m[11], 0, 0, 0, m[15]]; return o; };
  Object.assign(SKI.HERO, { JOINT, jointed, pair, unmat, BIND, solve, duals, bend, Qm, qr, qm, qc, rig });
  if (typeof module !== 'undefined') module.exports = SKI;
})(typeof window !== 'undefined' ? window : globalThis);
