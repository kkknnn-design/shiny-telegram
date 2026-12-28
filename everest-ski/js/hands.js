// 会动的手：十六根骨头，外形只建一次，每帧按关节弯。戴一副露指毛线手套，指尖冻得发红。
// 右手的坐标：手腕在原点，手指朝 -Z，手背朝 +Y，拇指在 -X。左手是它的镜像。单位米。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, sat, smooth, noise } = SKI, V = SKI.V, { solid, hex, STRIDE } = SKI.MK, { add, sub, mul, dot, cross, norm, len, mix } = V;
  // 食指到小指：掌指关节的位置、三节长度、四处半径、天生的外撇
  const FIN = [
    { a: [-.0275, .0020, -.0880], l: [.0410, .0250, .0170], r: [.0096, .0085, .0078, .0068], s: .07 },
    { a: [-.0055, .0045, -.0930], l: [.0450, .0290, .0178], r: [.0099, .0087, .0080, .0070], s: .015 },
    { a: [.0155, .0025, -.0885], l: [.0415, .0268, .0174], r: [.0093, .0082, .0075, .0066], s: -.05 },
    { a: [.0345, -.0020, -.0800], l: [.0330, .0195, .0155], r: [.0082, .0072, .0066, .0058], s: -.13 }];
  const THU = { a: [-.0215, -.0095, -.0230], l: [.0430, .0325, .0205], r: [.0150, .0112, .0100, .0084] };
  // 一个姿势：每根手指 [掌指弯, 中节弯, 末节弯, 外撇]，拇指 [张开, 对掌, 自转, 掌指弯, 末节弯]
  const REST = [[.30, .42, .26, 0], [.32, .44, .28, 0], [.34, .44, .28, 0], [.36, .42, .28, 0], [.62, .50, -.35, .20, .22]];

  const rot = (ax, a) => { const c = Math.cos(a), s = Math.sin(a), t = 1 - c, [x, y, z] = ax; return [t * x * x + c, t * x * y + s * z, t * x * z - s * y, t * x * y - s * z, t * y * y + c, t * y * z + s * x, t * x * z + s * y, t * y * z - s * x, t * z * z + c]; };  // 列主序 3×3
  const m3 = (a, b) => { const o = []; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o.push(a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2]); return o; };
  const v3 = (m, p) => [m[0] * p[0] + m[3] * p[1] + m[6] * p[2], m[1] * p[0] + m[4] * p[1] + m[7] * p[2], m[2] * p[0] + m[5] * p[1] + m[8] * p[2]];
  const X = [1, 0, 0], Y = [0, 1, 0], I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  // 正向：姿势 -> 每根骨头的 [朝向, 起点]，和每根骨头的末端
  function bones(A) {
    const B = [[I3, [0, 0, 0]]], E = [[0, 0, -.09]];
    for (let i = 0; i < 4; i++) { const f = FIN[i], q = A[i]; let R = m3(rot(Y, f.s + (q[3] || 0)), rot(X, -q[0])), p = f.a; for (let k = 0; k < 3; k++) { if (k) R = m3(R, rot(X, -q[k])); const e = add(p, v3(R, [0, 0, -f.l[k]])); B.push([R, p]); E.push(e); p = e; } }
    // 拇指：先张开（往 -X），再对掌（往 -Y），最后绕自己转；指腹那一面朝 -Y（自己的坐标里）
    const [ab, op, ro, f1, f2] = A[4], d = [-Math.sin(ab) * Math.cos(op), -Math.sin(op), -Math.cos(ab) * Math.cos(op)], n0 = norm(sub(X, mul(d, d[0]))), b0 = cross(d, n0), n = add(mul(n0, Math.cos(ro)), mul(b0, Math.sin(ro))), z = mul(d, -1), y = mul(n, -1), x = cross(y, z); let R = [...x, ...y, ...z], p = THU.a;
    for (let k = 0; k < 3; k++) { if (k) R = m3(R, rot(X, -(k === 1 ? f1 : f2))); const e = add(p, v3(R, [0, 0, -THU.l[k]])); B.push([R, p]); E.push(e); p = e; }
    return { B, E };
  }
  const rad = (i, k) => (i < 4 ? FIN[i] : THU).r[k];
  // 每根手指三段胶囊：[起点, 终点, 起半径, 终半径]
  const caps = A => { const { B, E } = bones(A), L = []; for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) { const b = 1 + i * 3 + k; L.push([B[b][1], E[b], rad(i, k), rad(i, k + 1), i, k]); } return L; };
  const PALM = [[[-.004, .000, -.012], [-.0265, .001, -.084], .0165, .0108], [[.001, .001, -.012], [-.0055, .0025, -.089], .0168, .0112], [[.006, .000, -.012], [.0150, .001, -.084], .0165, .0106], [[.012, -.002, -.012], [.0335, -.0025, -.076], .0155, .0096], [[.020, -.0085, -.018], [.0325, -.0080, -.060], .0130, .0100]];
  const WRIST = [[[-.0105, 0, .070], [-.0095, 0, -.012], .0190, .0172], [[.0105, 0, .070], [.0095, 0, -.012], .0190, .0172]];
  const cap = (x, y, z, c) => { const [a, b, ra, rb] = c, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1), u = px - dx * t, v = py - dy * t, w = pz - dz * t; return Math.sqrt(u * u + v * v + w * w) - ra - (rb - ra) * t; };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };

  // ---------- 外形 ----------
  let BASE = null;
  function build(skinC, wool, hem) {
    if (BASE) return BASE; const C = caps(REST), { B, E } = bones(REST), G = .0021, SK = skinC || 0xa87a62;
    const palm = (x, y, z, e) => { let d = 9; for (const c of PALM) d = smin(d, cap(x, y, z, c), .013); for (const c of WRIST) d = smin(d, cap(x, y, z, c), .016); return d - e; };
    const seg = (i, k) => C[i * 3 + k];
    // 手套：手掌，加上每根手指到第一节中间
    const cut = [.70, .68, .70, .72, .62], gl = C.filter(c => c[5] === 0).map((c, i) => [c[0], mix(c[0], c[1], cut[i]), c[2] + G, lerp(c[2], c[3], cut[i]) + G]), t2 = [seg(4, 1)[0], mix(seg(4, 1)[0], seg(4, 1)[1], .42), seg(4, 1)[2] + G, lerp(seg(4, 1)[2], seg(4, 1)[3], .42) + G];
    const fg = (x, y, z) => { const p = palm(x, y, z, G); let d = p; for (let i = 0; i < 4; i++) d = Math.min(d, smin(p, cap(x, y, z, gl[i]), .011)); return Math.min(d, smin(p, smin(cap(x, y, z, seg(4, 0)) - G, cap(x, y, z, t2), .006), .018)); };
    // 手指：从手套里伸出来的部分，骨节略粗，指腹略鼓
    const fs = (x, y, z) => { let d = 9; for (let i = 0; i < 5; i++) { const q = i < 4 ? [seg(i, 0), seg(i, 1), seg(i, 2)] : [seg(4, 1), seg(4, 2)]; let e = cap(x, y, z, q[0]); for (let k = 1; k < q.length; k++) e = smin(e, cap(x, y, z, q[k]), .0035); const T = q[q.length - 1], R = B[1 + i * 3 + 2][0], pu = add(mix(T[0], T[1], .82), v3(R, [0, -.0016, 0])), kn = i < 4 ? seg(i, 1)[0] : seg(4, 2)[0], kr = i < 4 ? rad(i, 1) : rad(4, 2); e = smin(e, Math.hypot(x - pu[0], y - pu[1], z - pu[2]) - T[3] * 1.04, .004); e = smin(e, Math.hypot(x - kn[0], y - kn[1], z - kn[2]) - kr * 1.045, .003); d = Math.min(d, e); } return Math.max(d, z - .0); };
    const red = hex(0xb4584c), base = hex(SK), pale = hex(0xc39a84);
    const tone = (x, y, z) => { let t = 0, k = 0, w = 9; for (let i = 0; i < 5; i++) { const c = seg(i, 2), a = cap(x, y, z, c); if (a < w) { w = a; t = sat(dot(sub([x, y, z], c[0]), norm(sub(c[1], c[0]))) / len(sub(c[1], c[0]))); } for (let q = 1; q < 3; q++) { const p = seg(i, q)[0], d = Math.hypot(x - p[0], y - p[1], z - p[2]); k = Math.max(k, smooth(.0135, .006, d)); } } const n = .5 + .5 * noise(x * 160 + 3, z * 160 + y * 90); return mix(mix(base, pale, .22 * n), red, clamp((w < .004 ? .42 * smooth(.15, .95, t) : 0) + .24 * k + .06 * n, 0, .6)); };
    const S = solid(fs, [-.090, -.090, -.205], [.066, .026, .002], [76, 58, 102], 15, tone, .46), K = solid(fg, [-.080, -.052, -.142], [.058, .028, .048], [64, 38, 88], 14, null, .95);
    // 手套的针脚：每根手指、手掌各自成圈，圈数取整，接缝不露
    const vW = hex(wool || 0x66717c), vH = hex(hem || 0x8a4436), parts = [[[0, 0, .05], [0, 0, -.095], 56], ...gl.slice(0, 4).map(c => [c[0], c[1], 18]), [seg(4, 0)[0], seg(4, 0)[1], 24], [t2[0], t2[1], 20]], PZ = 1 / .0036;
    const axes = parts.map(([a, b, n]) => { const d = norm(sub(b, a)), u = norm(cross(d, Math.abs(d[1]) > .8 ? X : Y)); return { a, d, u, w: cross(d, u), n, L: len(sub(b, a)) }; }), pd = (q, i) => { if (i === 0) return palm(q[0], q[1], q[2], 0) + .0012; const c = parts[i], r = i < 5 ? .0094 : i === 5 ? .0125 : .0106, dd = cap(q[0], q[1], q[2], [c[0], c[1], r, r]); return dd; };
    const kv = [], ki = [], map = new Map(); for (let t = 0; t < K.i.length; t += 3) {
      const P = [0, 1, 2].map(k => { const o = K.i[t + k] * STRIDE; return [K.v[o], K.v[o + 1], K.v[o + 2]]; }), c = mul(add(add(P[0], P[1]), P[2]), 1 / 3); let bi = 0, bd = 9; for (let i = 0; i < parts.length; i++) { const d = pd(c, i); if (d < bd) { bd = d; bi = i; } } const A = axes[bi], ang = p => { const q = sub(p, A.a); return Math.atan2(dot(q, A.w), dot(q, A.u)) / 6.28318; }, ac = ang(c);
      for (let k = 0; k < 3; k++) { let a = ang(P[k]); a -= Math.round(a - ac); const id = K.i[t + k] + '|' + bi + '|' + Math.round(a * 1e3); let j = map.get(id); if (j === undefined) { j = kv.length / STRIDE; map.set(id, j); const o = K.i[t + k] * STRIDE, v = Array.from(K.v.subarray(o, o + STRIDE)), s = dot(sub(P[k], A.a), A.d); v[6] = s * PZ; v[7] = a * A.n; const h = bi > 0 && bi !== 5 ? smooth(A.L - .0042, A.L - .0032, s) : bi === 0 ? smooth(.024, .026, P[k][2]) : 0; const f = .88 + .24 * (.5 + .5 * noise(P[k][0] * 70, P[k][2] * 70)); for (let q = 0; q < 3; q++) v[8 + q] = lerp(vW[q] * f, vH[q], h); v[11] = 0; kv.push(...v); } ki.push(j); } }
    // 指甲
    const nv = [], ni = []; for (let i = 0; i < 5; i++) { const [R, p] = B[1 + i * 3 + 2], L = (i < 4 ? FIN[i] : THU).l[2], r = rad(i, 3), w = r * .76, l = r * 1.02, base0 = nv.length / STRIDE, zc = -L * .84, NC = hex(0xdba793), NT = hex(0xf0dcc8);
      for (let a = 0; a <= 8; a++) for (let b = 0; b <= 8; b++) { const u = b / 4 - 1, v = a / 4 - 1, sq = Math.pow(Math.abs(v), 3), W = w * (1 - .16 * sq), h = Math.cos(u * .95) * (r * 1.075) + r * .055 - (v < 0 ? .16 * r * v * v : .30 * r * v * v) - (Math.abs(u) > .99 || Math.abs(v) > .99 ? .0008 : 0), q = [Math.sin(u * .95) / Math.sin(.95) * W, h, zc - v * l], P = add(p, v3(R, q)), N = v3(R, norm([Math.sin(u * .95), Math.cos(u * .95), -v * .25])), c = mix(NC, NT, smooth(.74, .9, v)); nv.push(...P, ...N, 0, 0, ...c, 0, .24, 0, 0, 0); }
      for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) { const q = base0 + a * 9 + b; ni.push(q, q + 1, q + 10, q, q + 10, q + 9); } }
    { const a = nv, q = [0, 1, 10].map(k => [a[k * STRIDE], a[k * STRIDE + 1], a[k * STRIDE + 2]]), N = [a[3], a[4], a[5]]; if (dot(cross(sub(q[1], q[0]), sub(q[2], q[0])), N) < 0) for (let t = 0; t < ni.length; t += 3) { const s = ni[t + 1]; ni[t + 1] = ni[t + 2]; ni[t + 2] = s; } }
    const nS = S.v.length / STRIDE, nK = kv.length / STRIDE, v = new Float32Array(S.v.length + kv.length + nv.length); v.set(S.v); v.set(kv, S.v.length); v.set(nv, S.v.length + kv.length); const ix = [...S.i, ...ki.map(q => q + nS), ...ni.map(q => q + nS + nK)], n = v.length / STRIDE;
    // 蒙皮：离哪根骨头近就跟着哪根；关节前后各一小段两边都跟
    const bi = new Uint8Array(n * 2), bw = new Float32Array(n), JW = .0065;
    for (let q = 0; q < n; q++) {
      const o = q * STRIDE, p = [v[o], v[o + 1], v[o + 2]]; let f = -1, bd = q < nS || q >= nS + nK ? 9 : palm(p[0], p[1], p[2], 0) + .0006; for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) { const c = seg(i, k), d = cap(p[0], p[1], p[2], c) - (i === 4 && k === 0 ? .002 : 0); if (d < bd) { bd = d; f = i; } }
      if (q >= nS + nK) { bi[q * 2] = bi[q * 2 + 1] = 1 + ((q - nS - nK) / 81 | 0) * 3 + 2; bw[q] = 0; continue; }
      const cand = f < 0 ? [0, 1, 2, 3, 4] : [f]; let a = 0, b = 0, w = 0, best = -1; for (const i of cand) { // 沿着这根手指走到了第几节
        const J = [seg(i, 0)[0], seg(i, 1)[0], seg(i, 2)[0]], at = k => { const d = norm(sub(seg(i, k)[1], seg(i, k)[0])), e = k ? norm(sub(seg(i, k - 1)[1], seg(i, k - 1)[0])) : i < 4 ? norm([d[0] * .5, d[1] * .3, d[2]]) : norm([-.35, -.25, -.9]); return dot(sub(p, J[k]), norm(add(d, e))); }, s2 = at(2), s1 = at(1), s0 = at(0), wd = i === 4 ? .015 : .0105, base1 = 1 + i * 3;
        if (f < 0) { const c = seg(i, 0), near = smooth(i === 4 ? .024 : .0135, i === 4 ? .006 : .004, cap(p[0], p[1], p[2], c)), k = near * smooth(-wd, wd, s0); if (k > best) { best = k; a = 0; b = base1; w = k; } continue; }
        if (s2 > -JW) { a = base1 + 1; b = base1 + 2; w = smooth(-JW, JW, s2); } else if (s1 > -JW * 1.3) { a = base1; b = base1 + 1; w = smooth(-JW * 1.3, JW * 1.3, s1); } else { a = 0; b = base1; w = smooth(-wd, wd, s0); } }
      bi[q * 2] = a; bi[q * 2 + 1] = b; bw[q] = w;
    }
    const inv = B.map(([R, p]) => { const T = [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]]; return [T, mul(v3(T, p), -1)]; }); void E;
    const ixL = ix.slice(); for (let t = 0; t < ixL.length; t += 3) { const s = ixL[t + 1]; ixL[t + 1] = ixL[t + 2]; ixL[t + 2] = s; } const Ix = n > 65535 ? Uint32Array : Uint16Array;
    return (BASE = { v, n, bi, bw, inv, R: new Ix(ix), L: new Ix(ixL) });
  }
  // 按姿势把外形弯好，写进 out。left = 镜像成左手
  function skin(out, A, left) {
    const S = BASE, { B } = bones(A), T = B.map(([R, p], b) => { const [Ri, t] = S.inv[b], Q = m3(R, Ri); return [...Q, ...add(v3(R, t), p)]; }), v = S.v, e = left ? -1 : 1;
    for (let q = 0, o = 0; q < S.n; q++, o += STRIDE) {
      const a = T[S.bi[q * 2]], b = T[S.bi[q * 2 + 1]], w = S.bw[q], k = 1 - w, x = v[o], y = v[o + 1], z = v[o + 2], i = v[o + 3], j = v[o + 4], l = v[o + 5];
      const m0 = a[0] * k + b[0] * w, m1 = a[1] * k + b[1] * w, m2 = a[2] * k + b[2] * w, m4 = a[3] * k + b[3] * w, m5 = a[4] * k + b[4] * w, m6 = a[5] * k + b[5] * w, m7 = a[6] * k + b[6] * w, m8 = a[7] * k + b[7] * w, m9 = a[8] * k + b[8] * w;
      out[o] = e * (m0 * x + m4 * y + m7 * z + a[9] * k + b[9] * w); out[o + 1] = m1 * x + m5 * y + m8 * z + a[10] * k + b[10] * w; out[o + 2] = m2 * x + m6 * y + m9 * z + a[11] * k + b[11] * w;
      const nx = m0 * i + m4 * j + m7 * l, ny = m1 * i + m5 * j + m8 * l, nz = m2 * i + m6 * j + m9 * l, L = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); out[o + 3] = e * nx * L; out[o + 4] = ny * L; out[o + 5] = nz * L;
    }
    return out;
  }
  const mesh = (A, left, wool) => { const S = build(), v = S.v.slice(); if (wool) { const a = hex(wool), b = hex(0x66717c); for (let o = 0; o < v.length; o += STRIDE) if (v[o + 15] === 14) for (let k = 0; k < 3; k++) v[o + 8 + k] *= a[k] / b[k]; } skin(v, A, left); return { v, i: left ? S.L : S.R, n: S.R.length }; };
  const mixP = (a, b, t) => a.map((q, i) => q.map((v, k) => lerp(v, b[i][k] === undefined ? 0 : b[i][k], t)));

  // ---------- 姿势 ----------
  const P = {
    rest: REST,
    open: [[.05, .16, .10, .06], [.04, .16, .10, .01], [.06, .18, .10, -.04], [.10, .20, .12, -.10], [.85, .45, -.30, .05, .05]],
    fist: [[1.35, 1.55, .85, 0], [1.40, 1.60, .90, 0], [1.42, 1.60, .90, 0], [1.42, 1.55, .85, 0], [.35, .95, -.60, .70, .80]],
    // 捏勺子：勺柄夹在拇指、食指、中指之间，靠在虎口上。捏饼：拇指在近面，食指中指在背面
    pen: [[.558, .911, .413, -.021], [.638, .814, .0, .228], [.998, .989, .45, 0], [1.055, 1.003, .442, 0], [.365, .647, -.821, .428, -.145]],
    pinch: [[1.396, .049, -.005, -.20], [1.502, .05, 0, -.20], [1.052, .751, .25, 0], [1.023, .738, .283, 0], [-.055, .888, -1.357, -.10, -.149]],
    flat: [[.10, .14, .08, .05], [.09, .13, .08, .01], [.11, .14, .08, -.03], [.14, .16, .10, -.08], [.70, .32, -.20, .12, .10]] };
  // 手指一节一节地合拢，碰到东西那一节就停，后面的接着弯。sdf(手坐标里的点) = 离表面多远
  function close(open, full, sdf, skinT) {
    const A = open.map(q => q.slice()), s0 = skinT === undefined ? .0004 : skinT, hit = i => { let m = 9; for (const c of caps(A)) if (c[4] === i) for (let t = 0; t <= 1.001; t += .2) { const p = mix(c[0], c[1], t); m = Math.min(m, sdf(p) - lerp(c[2], c[3], t) - (c[5] === 0 ? .0021 : 0)); } return m; };
    for (let i = 0; i < 5; i++) { const J = i < 4 ? [0, 1, 2] : [3, 4], all = i < 4 ? [] : [0, 1, 2];
      if (all.length) { let lo = 0, hi = 1; const o = open[4], f = full[4], set = u => { for (let k = 0; k < 5; k++) A[4][k] = k < 3 ? lerp(o[k], f[k], u) : o[k]; }; set(1); if (hit(4) < s0) { for (let q = 0; q < 12; q++) { const u = (lo + hi) / 2; set(u); if (hit(4) < s0) hi = u; else lo = u; } set(lo); } }
      for (const k of J) { let last = open[i][k], ok = last; for (let q = 1; q <= 26; q++) { A[i][k] = lerp(open[i][k], full[i][k], q / 26); if (hit(i) < s0) { let lo = ok, hi = A[i][k]; for (let w = 0; w < 8; w++) { A[i][k] = (lo + hi) / 2; if (hit(i) < s0) hi = A[i][k]; else lo = A[i][k]; } ok = lo; break; } ok = A[i][k]; } A[i][k] = ok; void last; } }
    return A;
  }
  SKI.Hands = { build, skin, mesh, bones, caps, close, mixP, P, PALM, WRIST, FIN, THU, cap };
})(typeof window !== 'undefined' ? window : globalThis);
