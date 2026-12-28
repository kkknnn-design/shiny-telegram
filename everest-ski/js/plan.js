// 自己规划的线路：地图上点几个点，顺成一条滑得过去的曲线，量出真实坡面上的长度、落差和陡缓；滑的时候盯着滑到了哪儿。
// 这条线只是一条线，不会改动山的形状，所以前面是悬崖就真的是悬崖。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, toAlt } = SKI, DS = 4, DEG = 57.29578;
  const blur = (a, r) => { const n = a.length, o = new Float64Array(n); for (let i = 0; i < n; i++) { let s = 0, w = 0; const k = Math.min(r, i, n - 1 - i); for (let j = -k; j <= k; j++) { const q = r + 1 - Math.abs(j); s += a[i + j] * q; w += q; } o[i] = s / w; } return o; };

  class Line {
    constructor(world, pts, routes, spec) {
      this.spec = spec || null; this.pts = pts; const P = pts, e = P.length - 1, X = [], Z = [], K = []; if (e < 1) { this.n = P.length; this.x = P.map(p => p[0]); this.z = P.map(p => p[1]); this.length = 0; return; }
      // 向心样条：点挤在一起也不会打结
      const D = [], ext = (a, b) => [a[0] * 2 - b[0], a[1] * 2 - b[1]]; for (let i = 0; i < e; i++) {
        const p = [i ? P[i - 1] : ext(P[0], P[1]), P[i], P[i + 1], i + 2 <= e ? P[i + 2] : ext(P[e], P[e - 1])], T = [0]; for (let k = 1; k < 4; k++) T.push(T[k - 1] + Math.max(.5, Math.sqrt(Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1])))); const L = Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]), n = Math.max(2, Math.ceil(L / 3)), mix = (a, b, u, v, t) => [((v - t) * a[0] + (t - u) * b[0]) / (v - u), ((v - t) * a[1] + (t - u) * b[1]) / (v - u)];
        for (let k = 0; k < n; k++) { const t = T[1] + (T[2] - T[1]) * k / n, a = mix(p[0], p[1], T[0], T[1], t), b = mix(p[1], p[2], T[1], T[2], t), c = mix(p[2], p[3], T[2], T[3], t); D.push([...mix(mix(a, b, T[0], T[2], t), mix(b, c, T[1], T[3], t), T[1], T[2], t), i + k / n]); }
      } D.push([...P[e], e]);
      let acc = 0; X.push(D[0][0]); Z.push(D[0][1]); K.push(0); for (let i = 1; i < D.length; i++) { let [a, b, k] = D[i - 1]; const q = D[i]; let l = Math.hypot(q[0] - a, q[1] - b); while (acc + l >= DS && X.length < 9000) { const t = (DS - acc) / l; a += (q[0] - a) * t; b += (q[1] - b) * t; k += (q[2] - k) * t; X.push(a); Z.push(b); K.push(k); l = Math.hypot(q[0] - a, q[1] - b); acc = 0; } acc += l; }
      if (acc > 1) { X.push(P[e][0]); Z.push(P[e][1]); K.push(e); } const n = this.n = X.length; this.x = X; this.z = Z; this.k = K; this.length = (n - 1) * DS;
      const rs = world.routes; world.routes = routes || []; const y = new Float64Array(n); for (let i = 0; i < n; i++) y[i] = toAlt(world.height(X[i], Z[i])); world.routes = rs;
      const h = this.alt = blur(y, 3), sl = this.slope = new Float64Array(n); let up = 0, len = 0, st = 0, si = 0; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2); sl[i] = Math.atan2(h[a] - h[b], Math.max(1, (b - a) * DS)) * DEG; if (i) { up += Math.max(0, h[i] - h[i - 1]); len += Math.hypot(DS, h[i] - h[i - 1]); } if (sl[i] > st) { st = sl[i]; si = i; } }
      // 离线四十多米的地方比脚下高多少米（正数是右边高，负数是左边高）：有没有冰崖、攒不攒得住雪，看的就是它
      const hi = this.hi = new Float32Array(n); for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), l = Math.hypot(X[b] - X[a], Z[b] - Z[a]) || 1, rx = -(Z[b] - Z[a]) / l * 46, rz = (X[b] - X[a]) / l * 46, c = world.base(X[i], Z[i]), p = (world.base(X[i] + rx, Z[i] + rz) - c) / SKI.VX, q = (world.base(X[i] - rx, Z[i] - rz) - c) / SKI.VX; hi[i] = p > q ? Math.max(0, p) : -Math.max(0, q); }
      this.up = up; this.real = len; this.steep = st; this.steepAt = si * DS; this.drop = h[0] - h[n - 1]; this.mean = Math.atan2(this.drop, this.length) * DEG;
    }
    yaw(i) { const a = clamp(Math.round(i), 0, this.n - 1), b = Math.min(this.n - 1, a + 3), c = b === a ? a - 3 : a; return Math.atan2(this.x[b] - this.x[Math.max(0, c)], -(this.z[b] - this.z[Math.max(0, c)])); }
    // 离哪一段最近：返回 { d, i, seg }，seg 是落在第几个点之后
    near(x, z) { let q = 1e18, b = 0; for (let i = 0; i < this.n; i++) { const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < q) { q = d; b = i; } } return { d: Math.sqrt(q), i: b, seg: Math.floor(this.k ? this.k[b] : 0) }; }
    // 陡缓分五档：上坡、缓、正好、陡、像悬崖
    grade(i) { const s = this.slope[i]; return s < -1.5 ? 0 : s < 16 ? 1 : s < 32 ? 2 : s < 47 ? 3 : 4; }
    runs() { const o = []; for (let i = 0; i < this.n; i++) { const k = this.grade(i), p = o[o.length - 1]; if (p && p.k === k) p.b = i; else if (p && i - p.a < 4) { p.k = Math.max(p.k, k); p.b = i; } else o.push({ k, a: p ? p.b : 0, b: i }); } return o; }
    key() { let h = 7; for (const p of this.pts) for (const v of p) h = (h * 31 + Math.round(v)) | 0; const S = this.spec; if (S && S.g) { h = (h * 31 + 977 + S.s * 7 + S.r) | 0; for (const [k, t] of S.it) h = ((h * 31 + k.charCodeAt(0) * 131 + k.charCodeAt(1)) * 31 + Math.round(t * 1000)) | 0; } return h; }   // 地形、雪况、规则变了就是另一条线
  }

  // 沿线滑的进度。只能一段一段往前推，抄近路跳过大弯不算数
  class LineRun {
    constructor(line) { this.L = line; this.p = 0; this.d = 0; this.sum = 0; this.w = 0; this.done = false; this.splits = []; }
    update(s, dt) {
      const L = this.L, a = Math.max(0, Math.floor(this.p) - 12), b = Math.min(L.n - 1, Math.floor(this.p) + 22); let q = 1e18, k = a; for (let i = a; i <= b; i++) { const d = (L.x[i] - s.x) ** 2 + (L.z[i] - s.z) ** 2; if (d < q) { q = d; k = i; } } this.d = Math.sqrt(q);
      if (this.d < 45) { if (k > this.p) this.p = k; if (s.v > 1) { this.sum += this.d * dt; this.w += dt; } } while (this.splits.length <= this.p) this.splits.push(s.time);
      const e = L.n - 1; if (!this.done && this.p >= e - 3) { const y = L.yaw(e), f = (s.x - L.x[e]) * Math.sin(y) - (s.z - L.z[e]) * Math.cos(y); if (f > -3 && Math.hypot(s.x - L.x[e], s.z - L.z[e]) < 45) { this.p = e; this.done = true; } } return this.done;
    }
    back() { const L = this.L, i = Math.max(0, Math.floor(this.p) - 2); const path = []; for (let k = i; k < L.n && k < i + 60; k++) path.push([L.x[k], L.z[k]]); if (path.length < 2) path.unshift([L.x[Math.max(0, i - 1)], L.z[Math.max(0, i - 1)]]); return { x: L.x[i], z: L.z[i], yaw: L.yaw(i), path }; }
    get off() { return this.w ? this.sum / this.w : 0; }
    get drop() { const L = this.L; return Math.max(0, L.alt[0] - L.alt[Math.floor(this.p)]); }
  }
  SKI.Line = Line; SKI.LineRun = LineRun; SKI.LINE_DS = DS; SKI.LINE_BOX = [-9900, 7900, -9400, 8400];
})(typeof window !== 'undefined' ? window : globalThis);
