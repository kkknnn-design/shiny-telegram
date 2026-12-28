// 数学工具、噪声、珠峰地形（真实高程 + 细节 + 雪道）。浏览器和 Node 共用，不碰 DOM。
(function (g) {
  'use strict';
  const SKI = g.SKI = g.SKI || {};
  // 高程数据的署名和免责声明：许可证第 6 条规定的原句（改编过的数据用 produced using 那一句），设置页和片尾都要有，不能改也不能删
  SKI.DEM = ['Produced using Copernicus WorldDEM-30 and WorldDEM-90 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.', 'The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30 and WorldDEM-90.'];

  // ---------- 语言 ----------
  // 中文原文就是键；{n} 之类的空由 o 填。词典在 i18n.js，没有词典时原样返回
  SKI.dict = null; SKI.t = (s, o) => { const v = (SKI.dict && SKI.dict[s]) || s; return o ? v.replace(/\{(\w+)\}/g, (m, k) => k in o ? o[k] : m) : v; };

  // ---------- 数学 ----------
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const sat = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
  const damp = (cur, to, rate, dt) => cur + (to - cur) * (1 - Math.exp(-rate * dt));
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // 竖直方向拉高 1.3 倍，坡更陡、山更压人；海拔读数、地层、雪线都按真实高度换算
  const VX = 1.3, Y0 = 5300, toY = a => Y0 + (a - Y0) * VX, toAlt = y => Y0 + (y - Y0) / VX;
  Object.assign(SKI, { clamp, lerp, sat, smooth, wrap, damp, rng, VX, Y0, toY, toAlt });

  // ---------- 噪声：256×256 随机表 + 五次插值，-1..1 ----------
  const NT = new Float32Array(65536);
  { const r = rng(20261223); for (let i = 0; i < 65536; i++) NT[i] = r() * 2 - 1; }
  function noise(x, z) {
    const xi = Math.floor(x), zi = Math.floor(z);
    let fx = x - xi, fz = z - zi;
    fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    fz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
    const x0 = xi & 255, x1 = (xi + 1) & 255, z0 = (zi & 255) << 8, z1 = ((zi + 1) & 255) << 8;
    const a = NT[z0 | x0], b = NT[z0 | x1], c = NT[z1 | x0], d = NT[z1 | x1];
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }
  // 冰塔区的断块：边界是弯的，每块各自歪斜、高低不一
  const BK = { edge: 0, rnd: 0, tilt: 0, tx: 0 };
  function blocks(x, z) {
    const wx = x + noise(x * .8 + 3, z * .8) * .42, wz = z + noise(x * .8, z * .8 + 8) * .42, xi = Math.floor(wx), zi = Math.floor(wz);
    let f1 = 9, f2 = 9, id = 0, ox = 0, oz = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const k = (((zi + j) & 255) << 8) | ((xi + i) & 255);
      const dx = wx - (xi + i + 0.5 + NT[k] * 0.46), dz = wz - (zi + j + 0.5 + NT[(k + 7919) & 65535] * 0.46), q = dx * dx + dz * dz;
      if (q < f1) { f2 = f1; f1 = q; id = k; ox = dx; oz = dz; } else if (q < f2) f2 = q;
    }
    BK.edge = Math.sqrt(f2) - Math.sqrt(f1); BK.rnd = NT[(id * 31 + 17) & 65535]; BK.tx = NT[(id * 53 + 101) & 65535]; BK.tilt = BK.tx * ox + NT[(id * 71 + 211) & 65535] * oz;
    return BK;
  }
  SKI.noise = noise;
  SKI.noiseTable = NT;

  // ---------- 高程解包 ----------
  async function inflate(b64) {
    const bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const st = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(st).arrayBuffer());
  }
  SKI.inflate = inflate;
  async function unpack(t) {
    const raw = await inflate(t.data), n = t.n, N = n * n, q = new Int32Array(N), h = new Float32Array(N);
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
      const u = raw[k] | (raw[N + k] << 8);
      const p = (u >>> 1) ^ -(u & 1);
      const a = i ? q[k - 1] : 0, b = j ? q[k - n] : 0, c = i && j ? q[k - n - 1] : 0;
      q[k] = (p + a + b - c) & 0xffff;
      h[k] = toY(q[k] * t.scale + t.min);
    }
    return { x0: t.x0, z0: t.z0, step: t.step, n, h };
  }

  // 双三次采样，顺带给出坡度
  let GX = 0, GZ = 0;
  function cubic(G, x, z) {
    const n = G.n, u = clamp((x - G.x0) / G.step, 1, n - 2.001), v = clamp((z - G.z0) / G.step, 1, n - 2.001);
    const i = u | 0, j = v | 0, s = u - i, t = v - j, s2 = s * s, t2 = t * t, s3 = s2 * s, t3 = t2 * t;
    const a0 = -.5 * s + s2 - .5 * s3, a1 = 1 - 2.5 * s2 + 1.5 * s3, a2 = .5 * s + 2 * s2 - 1.5 * s3, a3 = -.5 * s2 + .5 * s3;
    const d0 = -.5 + 2 * s - 1.5 * s2, d1 = -5 * s + 4.5 * s2, d2 = .5 + 4 * s - 4.5 * s2, d3 = -s + 1.5 * s2;
    const b0 = -.5 * t + t2 - .5 * t3, b1 = 1 - 2.5 * t2 + 1.5 * t3, b2 = .5 * t + 2 * t2 - 1.5 * t3, b3 = -.5 * t2 + .5 * t3;
    const e0 = -.5 + 2 * t - 1.5 * t2, e1 = -5 * t + 4.5 * t2, e2 = .5 + 4 * t - 4.5 * t2, e3 = -t + 1.5 * t2;
    const h = G.h;
    let k = (j - 1) * n + i - 1;
    const r0 = h[k] * a0 + h[k + 1] * a1 + h[k + 2] * a2 + h[k + 3] * a3, g0 = h[k] * d0 + h[k + 1] * d1 + h[k + 2] * d2 + h[k + 3] * d3; k += n;
    const r1 = h[k] * a0 + h[k + 1] * a1 + h[k + 2] * a2 + h[k + 3] * a3, g1 = h[k] * d0 + h[k + 1] * d1 + h[k + 2] * d2 + h[k + 3] * d3; k += n;
    const r2 = h[k] * a0 + h[k + 1] * a1 + h[k + 2] * a2 + h[k + 3] * a3, g2 = h[k] * d0 + h[k + 1] * d1 + h[k + 2] * d2 + h[k + 3] * d3; k += n;
    const r3 = h[k] * a0 + h[k + 1] * a1 + h[k + 2] * a2 + h[k + 3] * a3, g3 = h[k] * d0 + h[k + 1] * d1 + h[k + 2] * d2 + h[k + 3] * d3;
    GX = (g0 * b0 + g1 * b1 + g2 * b2 + g3 * b3) / G.step;
    GZ = (r0 * e0 + r1 * e1 + r2 * e2 + r3 * e3) / G.step;
    return r0 * b0 + r1 * b1 + r2 * b2 + r3 * b3;
  }

  // 高程数据之外的喜马拉雅：几条弯弯曲曲、断断续续的主脉，支脉从主脉上岔出去；往南是低山，往北是高原
  function range(x, z) {
    let u = (x * .94 + z * .34) / 1000, v = (z * .94 - x * .34) / 1000; const q = noise(u * .017 + 5, v * .017), q2 = noise(u * .046 + 11, v * .046 + 3); u += q2 * 9; v += q * 26 + q2 * 7;
    const belt = Math.exp(-Math.pow((v + 2) / 24, 2)), big = .55 + .75 * noise(u * .031 + 7, v * .02), floor = v > 0 ? lerp(4300, 2300, smooth(6, 70, v)) : lerp(4700, 5000, smooth(6, 40, -v));
    const rd = (a, b, k) => { const n = 1 - Math.min(1, Math.abs(noise(a, b)) * k); return n * n; }, main = rd(u * .021 + 3, v * .085 + 9, 2.6), spur = rd(u * .16 + 21, v * .055 + 2, 2.3), s2 = rd(u * .33 + v * .12, v * .21 - u * .07 + 40, 2.2), s3 = rd(u * .71 + 9, v * .63, 2.2);
    const r = main * .62 + spur * (.18 + .30 * main) + s2 * (.07 + .22 * spur) + s3 * .09 * (.3 + main);
    return toY(floor + r * Math.max(.25, big) * (belt * 3700 + (v < 0 ? 900 : 1700)));
  }
  // 三十米一格的数据会把山脊抹圆：记下每一点比周围高出多少，画山时再还给它
  function detail(G) {
    const n = G.n, h = G.h, a = new Float32Array(n * n), b = new Float32Array(n * n), w = [.0702, .1311, .1907, .2161, .1907, .1311, .0702];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0; for (let k = -3; k <= 3; k++) s += w[k + 3] * h[j * n + clamp(i + k, 0, n - 1)]; a[j * n + i] = s; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0; for (let k = -3; k <= 3; k++) s += w[k + 3] * a[clamp(j + k, 0, n - 1) * n + i]; const d = h[j * n + i] - s; b[j * n + i] = d > 0 ? d * .95 : d * .60; }
    return b;
  }

  // 冰塔带和碎石带：把量出来的点抹成 20 m 一格的底图，地面跟着起伏、露冰、铺石头
  function belt() {
    const { T, M } = SKI.towers ? SKI.towers() : { T: [], M: [] }; if (!T.length) return null;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const p of T) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    x0 -= 160; z0 -= 160; const st = 20, w = Math.ceil((x1 + 160 - x0) / st) + 1, h = Math.ceil((z1 + 160 - z0) / st) + 1, d = new Float32Array(w * h * 4);
    const put = (L, r0, r1, f) => { for (const p of L) { const i0 = Math.floor((p[0] - x0) / st), j0 = Math.floor((p[1] - z0) / st), n = Math.ceil(r1 / st); for (let j = Math.max(0, j0 - n); j <= Math.min(h - 1, j0 + n); j++) for (let i = Math.max(0, i0 - n); i <= Math.min(w - 1, i0 + n); i++) f((j * w + i) * 4, smooth(r1, r0, Math.hypot(x0 + i * st - p[0], z0 + j * st - p[1])), p); } };
    put(T, 34, 92, (k, v, p) => { d[k] = 1 - (1 - d[k]) * (1 - v * .85); d[k + 2] += v * Math.cos(p[3]); d[k + 3] += v * Math.sin(p[3]); }); put(M, 14, 46, (k, v) => { d[k + 1] = Math.max(d[k + 1], v); });
    return { x0, z0, st, w, h, d };
  }

  // ---------- 路线：控制点 -> 2 m 一个采样 ----------
  const DS = 2, CELL = 8, REACH = 176;
  function gauss(a, sigma) {
    const r = Math.ceil(sigma * 3), n = a.length, o = new Float64Array(n), w = [];
    let sum = 0;
    for (let i = -r; i <= r; i++) { const k = Math.exp(-i * i / (2 * sigma * sigma)); w.push(k); sum += k; }
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = -r; k <= r; k++) {           // 端点按直线外推，坡度不会被抹平
        let j = i + k, v;
        if (j < 0) v = 2 * a[0] - a[Math.min(n - 1, -j)];
        else if (j >= n) v = 2 * a[n - 1] - a[Math.max(0, 2 * n - 2 - j)];
        else v = a[j];
        s += v * w[k + r];
      }
      o[i] = s / sum;
    }
    return o;
  }
  class Route {
    constructor(world, def, main) {
      this.def = def; this.main = main || null;
      const P = def.points, dense = [], e = P.length - 1;
      // 岔线两端的切线跟主线一致，滑进去和汇回来都是缓弯
      const lead = (p, q, m) => { const o = {}; if (!main || !main.locate(p[0], p[1], o)) return p; const l = Math.hypot(q[0] - p[0], q[1] - p[1]) * 1.8 * m; return [q[0] + main.tx[o.i] * l, q[1] + main.tz[o.i] * l]; };
      const P0 = lead(P[0], P[1], -1), Pn = lead(P[e], P[e - 1], 1);
      for (let i = 0; i < P.length - 1; i++) {
        const a = i ? P[i - 1] : P0, b = P[i], c = P[i + 1], d = i + 2 <= e ? P[i + 2] : Pn;
        for (let k = 0; k < 60; k++) {
          const t = k / 60, t2 = t * t, t3 = t2 * t;
          dense.push([0, 1].map(m => .5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t2 + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t3)));
        }
      }
      dense.push(P[P.length - 1]);
      const xs = [dense[0][0]], zs = [dense[0][1]];
      let acc = 0;
      for (let i = 1; i < dense.length; i++) {
        let [x0, z0] = dense[i - 1]; const [x1, z1] = dense[i];
        let L = Math.hypot(x1 - x0, z1 - z0);
        while (acc + L >= DS) {
          const t = (DS - acc) / L;
          x0 += (x1 - x0) * t; z0 += (z1 - z0) * t; xs.push(x0); zs.push(z0);
          L = Math.hypot(x1 - x0, z1 - z0); acc = 0;
        }
        acc += L;
      }
      const X = this.x = gauss(xs, 5), Z = this.z = gauss(zs, 5), n = this.n = X.length;
      this.length = (n - 1) * DS;
      this.tx = new Float64Array(n); this.tz = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1;
        this.tx[i] = dx / l; this.tz[i] = dz / l;
      }
      // 纵剖面：真实高程沿路线平滑，再保证一直向下
      let y = new Float64Array(n), cr = new Float64Array(n), hw = new Float64Array(n), bw = new Float64Array(n), wl = new Float64Array(n), ar = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const nx = -this.tz[i], nz = this.tx[i];
        const c = world.base(X[i], Z[i]), r = world.base(X[i] + nx * 12, Z[i] + nz * 12), l = world.base(X[i] - nx * 12, Z[i] - nz * 12);
        y[i] = (c * 2 + r + l) / 4 + (i < 12 ? (c - (c * 2 + r + l) / 4) * (1 - i / 12) : 0);
        cr[i] = clamp((r - l) / 24, -.15, .15);
        hw[i] = this.pick('hw', i * DS); bw[i] = this.pick('bowl', i * DS) || .0035; wl[i] = this.pick('wall', i * DS) || 0; ar[i] = this.pick('arete', i * DS) || 0;
      }
      const calm = def.calm || 0; y = gauss(y, 8 + calm * 26);   // calm：把起伏收平，站在脊上能看见前面的路
      if (def.top) { const lift = toY(def.top) - y[0]; for (let i = 0; i < 90; i++) y[i] += lift * Math.pow(1 - i / 90, 2); }
      // 岔线离主线近的两头跟着主线的坡面走，离远了才走自己的真实坡面
      const K = new Float64Array(n), T = new Float64Array(n); let ia = 0, ib = n - 1;
      if (main) {
        const A = {}; main.locate(X[n - 1], Z[n - 1], A); this.to = A.s; main.locate(X[0], Z[0], A); this.from = A.s;
        for (let i = 0; i < n; i++) if (main.locate(X[i], Z[i], A)) { K[i] = 1 - smooth(18, 84, Math.abs(A.d)); T[i] = main.at(main.y, A.s) + main.at(main.cross, A.s) * A.d; }
        while (ia < n >> 1 && K[ia] > 0) ia++; while (ib > n >> 1 && K[ib] > 0) ib--;
        for (let i = 0; i < ia; i++) y[i] = lerp(y[i], T[i], K[i]);
      }
      const minG = .072 * DS, maxG = 1.42 * DS;   // 跟着真实坡面走：最缓约 4°，最陡约 55°
      for (let i = 1; i < n; i++) y[i] = Math.max(Math.min(y[i], y[i - 1] - minG), y[i - 1] - maxG);
      // 长坡不是一块斜板：一段缓台接一段陡坎，站在坎口看不见下面
      { const d = new Float64Array(n), ph = (def.seed || def.points[0][0]) * .37; for (let i = 1; i < n; i++) d[i] = y[i - 1] - y[i]; const g = gauss(d, 40);
        for (let i = 1; i < n; i++) { const q = i * DS, sl = g[i] / DS, a = q / 236 * 6.283 + ph + 1.1 * noise(q * .0021 + ph, 7), k = smooth(.20, .42, sl) * lerp(.46, .20, smooth(.85, 1.3, sl)) * smooth(30, 150, q) * smooth((n - 1) * DS - 30, (n - 1) * DS - 150, q) * (1 - calm); d[i] = Math.max(minG, d[i] * (1 + k * Math.sin(a + .55 * Math.sin(a)))); }
        for (let i = 1; i < n; i++) y[i] = y[i - 1] - d[i]; }
      if (main) {
        let m = ib; while (m < n - 1 && K[m] < .5) m++; const e = T[m] - y[m], lo = Math.max(ia, Math.floor(m * .12)); for (let i = 0; i < n; i++) y[i] += e * smooth(lo, m, i);
        for (let i = 0; i < n; i++) if (i < ia || i > ib) y[i] = lerp(y[i], T[i], K[i]);
      }
      this.y = gauss(y, 4); this.cross = gauss(cr, 12); this.hw = gauss(hw, 14); this.bowl = gauss(bw, 14); this.wall = gauss(wl, 10); this.arete = gauss(ar, 12);
      // 查找表：每 8 m 一格，记最近的采样点
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
      for (let i = 0; i < n; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
      this.gx = x0 - REACH - CELL; this.gz = z0 - REACH - CELL;
      const w = this.gw = Math.ceil((x1 - x0 + 2 * REACH) / CELL) + 3, hh = this.gh = Math.ceil((z1 - z0 + 2 * REACH) / CELL) + 3;
      const best = new Float32Array(w * hh).fill(REACH * REACH), idx = this.grid = new Int32Array(w * hh).fill(-1), R = Math.ceil(REACH / CELL);
      for (let i = 0; i < n; i += 2) {
        const ci = Math.floor((X[i] - this.gx) / CELL), cj = Math.floor((Z[i] - this.gz) / CELL);
        for (let j = Math.max(0, cj - R); j <= Math.min(hh - 1, cj + R); j++) for (let k = Math.max(0, ci - R); k <= Math.min(w - 1, ci + R); k++) {
          const dx = this.gx + (k + .5) * CELL - X[i], dz = this.gz + (j + .5) * CELL - Z[i], q = dx * dx + dz * dz, m = j * w + k;
          if (q < best[m]) { best[m] = q; idx[m] = i; }
        }
      }
      this.buckets = [];
    }
    pick(key, s) {
      let v = this.def.sections[0][key];
      for (const c of this.def.sections) if (s >= c.from) v = c[key];
      return v;
    }
    toMain(s) { return this.main ? lerp(this.from, this.to, s / this.length) : s; }
    section(s) { let v = this.def.sections[0]; for (const c of this.def.sections) if (s >= c.from) v = c; return v; }
    // 世界坐标 -> (沿路线距离 s, 横向偏移 d，右为正)
    locate(x, z, out) {
      const i = Math.floor((x - this.gx) / CELL), j = Math.floor((z - this.gz) / CELL);
      if (i < 0 || j < 0 || i >= this.gw || j >= this.gh) return false;
      let k = this.grid[j * this.gw + i];
      if (k < 0) return false;
      let bq = 1e18, b = k;
      for (let m = Math.max(0, k - 6), e = Math.min(this.n - 1, k + 6); m <= e; m++) {
        const dx = x - this.x[m], dz = z - this.z[m], q = dx * dx + dz * dz;
        if (q < bq) { bq = q; b = m; }
      }
      const dx = x - this.x[b], dz = z - this.z[b], tx = this.tx[b], tz = this.tz[b];
      out.i = b;
      out.s = b * DS + dx * tx + dz * tz;
      out.d = -dx * tz + dz * tx;
      return true;
    }
    at(arr, s) {
      const u = clamp(s / DS, 0, this.n - 1.001), i = u | 0, t = u - i, n = this.n;
      const a = arr[i > 0 ? i - 1 : 0], b = arr[i], c = arr[i + 1], d = arr[i + 2 < n ? i + 2 : n - 1];
      return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    }
    point(s, d) {
      const x = this.at(this.x, s), z = this.at(this.z, s), tx = this.at(this.tx, s), tz = this.at(this.tz, s), l = Math.hypot(tx, tz);
      const over = s < 0 ? s : s > this.length ? s - this.length : 0;
      return { x: x - tz / l * d + tx / l * over, z: z + tx / l * d + tz / l * over, yaw: Math.atan2(tx, -tz) };
    }
    // 会改变雪面的地物，按 10 m 分桶
    addShape(f) {
      for (let b = Math.max(0, Math.floor((f.s - f.back) / 10)); b <= Math.floor((f.s + f.front) / 10); b++) (this.buckets[b] = this.buckets[b] || []).push(f);
    }
  }
  SKI.Route = Route;

  // ---------- 世界 ----------
  const L = { i: 0, s: 0, d: 0 }, BQ = [0, 0, 0, 0], WH = [0, 0, 0, 0], WO = [0, 0, 0, 0];
  // 五种路面里除了蓝冰以外的四种，各段的“底子”：[新雪, 风壳, 碎冰, 碎石]，越大越常见
  const SURF = SKI.SURF = { ridge: [.10, .62, 0, .10], tri: [.62, .30, 0, 0], col: [.10, .72, 0, .26], colsouth: [.10, .72, 0, .2], spur: [.30, .44, 0, .34], lhotse: [.34, .46, .10, 0], cwm: [.60, .34, 0, 0], powder: [.95, 0, 0, 0], icefall: [.24, .20, .62, 0], alley: [.24, .20, .5, 0], canyon: [.24, .2, .5, 0], blueice: [.1, .3, .3, 0], glacier: [.26, .32, .46, .34], camp: [.20, .30, .20, .52],
    couloir: [.58, .34, 0, 0], gully: [.58, .30, 0, .1], swface: [.42, .42, 0, .22], swgully: [.5, .36, 0, .2], hornbein: [.36, .52, 0, .1], nsummit: [.10, .64, 0, .18], norton: [.44, .46, 0, .12], nface: [.46, .42, 0, .18], nstep: [.36, .36, .34, 0], nridge: [.14, .62, 0, .28], nuptse: [.62, .3, 0, 0], shoulder: [.44, .42, 0, .1], kang: [.98, .02, 0, 0], blade: [.24, .60, 0, .05], melt: [0, .1, .1, 0], pumo: [.44, .46, 0, .06], rongbuk: [.46, .34, .16, .10], seracs: [.34, .44, .34, .16], cornice: [.12, .60, 0, .10], kala: [.44, .40, 0, .22] }, SF0 = [.40, .36, 0, 0];
  class World {
    static async create(T) {
      const w = new World();
      w.near = await unpack(T.near); w.far = await unpack(T.far); w.outer = await unpack(T.wide); w.det = detail(w.near); w.belt = belt();
      w.routes = [];
      return w;
    }
    base(x, z) {
      const N = this.near, half = (N.n - 1) * N.step;
      const e = Math.min(x - N.x0, N.x0 + half - x, z - N.z0, N.z0 + half - z);
      if (e >= 900) return cubic(N, x, z);
      const f = this.wide(x, z);
      if (e <= 100) return f;
      const fx = GX, fz = GZ, t = smooth(100, 900, e), h = cubic(N, x, z);
      GX = lerp(fx, GX, t); GZ = lerp(fz, GZ, t);
      return lerp(f, h, t);
    }
    wide(x, z) {
      const F = this.far, half = (F.n - 1) * F.step, e = Math.min(x - F.x0, F.x0 + half - x, z - F.z0, F.z0 + half - z);
      if (e >= 5000) return cubic(F, x, z);
      const p = this.rim(x, z); if (e <= 300) return p;
      const px = GX, pz = GZ, t = smooth(300, 5000, e), h = cubic(F, x, z); GX = lerp(px, GX, t); GZ = lerp(pz, GZ, t); return lerp(p, h, t);
    }
    // 四周约九十公里以内都是实测的山，再往外才是推算的
    rim(x, z) {
      const F = this.outer, half = (F.n - 1) * F.step, e = Math.min(x - F.x0, F.x0 + half - x, z - F.z0, F.z0 + half - z);
      if (e >= 14000) return cubic(F, x, z);
      const p = range(x, z); if (e <= 1000) { GX = GZ = 0; return p; }
      const t = smooth(1000, 14000, e), h = cubic(F, x, z); GX *= t; GZ *= t; return lerp(p, h, t);
    }
    // 冰塔带 [塔, 碎石, 冰流方向 x, z]；不在带里返回 false
    inBelt(x, z, q) {
      const B = this.belt; if (!B) return false; const u = (x - B.x0) / B.st, v = (z - B.z0) / B.st; if (u < 0 || v < 0 || u >= B.w - 1 || v >= B.h - 1) return false;
      const i = u | 0, j = v | 0, p = u - i, r = v - j, k = (j * B.w + i) * 4, m = k + B.w * 4, d = B.d; for (let n = 0; n < 4; n++) q[n] = (d[k + n] * (1 - p) + d[k + 4 + n] * p) * (1 - r) + (d[m + n] * (1 - p) + d[m + 4 + n] * p) * r;
      const l = Math.hypot(q[2], q[3]) || 1; q[2] /= l; q[3] /= l; return q[0] > .004 || q[1] > .004;
    }
    // 高度、岩石、蓝冰。sp = 网格间距，太细的起伏在粗网格上跳过
    sample(x, z, sp, o) {
      let h = this.base(x, z);
      const bx = GX / VX, bz = GZ / VX, g2 = bx * bx + bz * bz, sl = Math.sqrt(g2 / (1 + g2)), al = toAlt(h);
      const n1 = noise(x * .0143, z * .0143), n2 = sp < 10 ? noise(x * .0417 + 31, z * .0417) : 0;
      let rock = smooth(.655, .80, sl + n1 * .085 + n2 * .05 + smooth(7600, 8300, al) * .035);
      // 5450 m 以下是冰川表碛，雪少石多
      const low = smooth(5560, 5250, al);
      rock = Math.max(rock, low * smooth(-.15, .5, n1 + n2 * .6) * .8);
      let ice = 0;
      if (al > 6650 && al < 7750) {                 // 洛子壁的蓝冰
        const r = Math.hypot(x + 480, z - 2150);
        if (r < 1500) ice = smooth(1500, 1000, r) * smooth(.12, .42, n1 * .55 + n2 * .6 + .16);
      }
      let sf = SF0, away = smooth(260, 620, Math.hypot(x, z)), rough = 1, on = 0, s = -1, d = 0, route = null, W = 0, T = 0, M = 0, dh = 0, blk = 1, zone = 0, crack = 0, face = 0, near = 1e9, lineIce = 0, knife = 0, nw = 0, cap = 1e9;
      for (const R of this.routes) {
        if (!R.locate(x, z, L)) continue;
        const qs = L.s, qd = L.d, ad = Math.abs(qd), hw = R.at(R.hw, qs), sec = R.section(qs); away = Math.min(away, smooth(hw * 1.2 + 14, REACH - 4, ad));
        const end = R.main ? smooth(-8, 46, qs) * smooth(R.length + 8, R.length - 46, qs) : Math.min(smooth(-60, -12, qs), smooth(R.length + 60, R.length + 10, qs));
        const w = (1 - smooth(hw, hw * 2.1 + 22, ad)) * end;
        blk = Math.min(blk, smooth(hw * .95, hw + 16, ad) + 1 - end);
        if (sec.blocks) zone = Math.max(zone, smooth(REACH - 6, 90, ad) * (sec.to ? smooth(sec.to + 60, sec.to - 60, qs) : 1) * (R.main ? smooth(0, 120, qs) : smooth(sec.from - 40, sec.from + 80, qs)));
        else if (sec.wall) zone = Math.max(zone, smooth(REACH - 6, 90, ad));
        if (sec.id === 'blade') { const k = R.at(R.arete, qs) * end; if (k > .3) { const e = Math.max(0, ad - hw * 1.1); cap = Math.min(cap, R.at(R.y, qs) - Math.min(e * .95, 60 + e * .35) + smooth(REACH * .62, REACH - 8, ad) * 500 + (1 - k) * 60); } }   // 刀背：两边的山体都不许比路高，否则就成了在沟里滑
        if (w <= 0) continue;
        const bowl = R.at(R.bowl, qs), bd = Math.min(ad, hw + 7), t = R.at(R.y, qs) + R.at(R.cross, qs) * qd + bowl * (bowl > .01 ? bd * bd : ad * ad);
        const wt = w * w * w * w / (1.012 - w); W += wt; T += wt * t; M = Math.max(M, w);
        const wall = R.at(R.wall, qs); if (wall > .3) { // 峡谷冰墙：断面一凸一凹，顶上高低不齐，只往外退不往里挤
          const c = blocks(qs * .105, (qd > 0 ? 40 : 0) + ad * .06), e = smooth(0, .12, c.edge), jag = (1 + c.rnd) * 2.1 * e + (1 - e) * 2.6, top = 1 + .30 * c.tx + c.tilt * .5; let j2 = 0; if (sp < 2) { const q = blocks(qs * .42, (qd > 0 ? 90 : 60) + ad * .2); j2 = (1 + q.rnd) * .45 * smooth(0, .14, q.edge); }
          const k = smooth(hw * .92 + jag + j2, hw + 2.6 + jag * 1.2 + j2, ad) * smooth(hw + 46, hw + 14, ad); if (nw < 4) { WH[nw] = wall * k * top * end; WO[nw++] = smooth(hw * 1.5 + 9, hw + 1, ad) * end; } if (k > .02) { ice = Math.max(ice, .9 * k); rock *= 1 - k; } } else if (nw < 4) { WH[nw] = 0; WO[nw++] = smooth(hw * 1.5 + 9, hw + 1, ad) * end; }
        const q = (1 - smooth(hw * .9, hw * 1.5 + 6, ad)) * end;
        if (q > on) on = q;
        if (ad - hw < near) { near = ad - hw; s = qs; d = qd; route = R; sf = sec.sf || SURF[sec.id] || SF0; knife = R.at(R.arete, qs) * smooth(hw * 2.1 + 22, hw * 1.7 + 12, ad); }
        if (sec.ice !== undefined) lineIce = Math.max(lineIce, q * smooth(.30, .55, n1 * .4 + n2 * .75 + sec.ice));
        if (sp < 5) {
          const list = R.buckets[Math.floor(qs / 10)];
          if (list) for (const f of list) {
            if (f.kind === 'kicker') { // 风吹出来的雪坎：迎风面又长又缓，背风面一刀断下去；唇口弯着，两头慢慢消进坡里
              const q0 = qd - f.d, v = Math.abs(q0), W2 = f.w * 1.9 + 3;
              if (v < W2) {
                const k = smooth(.8, f.w, v), lip = f.s + q0 * f.sk + v * v * .030 + k * (noise(q0 * .17 + f.sd, f.sd) * 1.8 + (sp < 2 ? noise(q0 * .62 + f.sd, 5.3) * .45 : 0)), u = (qs - lip) / f.len, side = smooth(W2, f.w * .45, v + noise(qs * .13 + f.sd, q0 * .11) * 1.6 * k);
                dh += end * f.h * side * (u <= 0 ? (u > -1 ? Math.pow(u + 1, 1.7) : 0) : Math.max(0, 1 - (qs - lip) / (1.6 + k * 1.3)));
              }
            } else if (f.kind === 'roll') { const u = (qs - f.s - noise(qd * .05 + f.sd, f.sd) * f.len * .30) / f.len; if (u > -1 && u < 1) dh += q * f.h * Math.min(1.1, .88 + .30 * noise(qd * .07, f.sd + 4)) * .5 * (1 + Math.cos(u * Math.PI)); }
            else if (f.kind === 'bumps') { const k = q * smooth(f.s, f.s + 20, qs) * smooth(f.end, f.end - 20, qs); dh += k * f.h * clamp(.46 + .85 * noise(qs * .125 + noise(qd * .17, f.sd) * .8, qd * .23 + f.sd) + .30 * noise(qs * .29 + 7, qd * .46), 0, 1.15); }
            else if (f.kind === 'drop') { // 上游垫高，到坎边直落；边沿参差，断面露着石头；一侧留斜坡可以绕
              const e = qs - f.s - smooth(0, 7, ad) * (noise(qd * .085 + f.sd, f.sd) * 3.0 + noise(qd * .29 + f.sd, 8.1) * 1.1 + (sp < 2 ? noise(qd * .9 + f.sd, 2.2) * .3 : 0)), k = smooth(f.hl, f.hl - 5, ad) * (1 - .85 * smooth(hw * .55, hw * .85, qd * f.side)); if (e > -62 && e < 1.4) dh += end * f.h * k * smooth(-62, -8, e) * (e < 0 ? 1 : 1 - e / 1.4);
              if (f.h > 1.8 && e > -.5 && e < 2.6) face = Math.max(face, smooth(-.5, .3, e) * smooth(2.6, 1.5, e) * smooth(.3, .8, k) * end);
            } else if (f.kind === 'crevasse') {
              const v = (qd - f.d) / f.hl;
              if (v > -1 && v < 1) {
                const u = qs - f.s - f.k * (qd - f.d) + noise(qd * .21 + f.seed, f.seed) * 1.1 + (sp < 2 ? noise(qd * .52 + f.seed, 6.6) * .42 : 0);
                let half = f.w * .5 * Math.sqrt(1 - v * v) * clamp(.95 + .32 * noise(qd * .12 + f.seed * 3.1, f.seed), .7, 1.06); if (f.bridge !== undefined) { const w = .22 + .45 * noise(u * .45 + f.seed, qd > f.bridge ? 3 : 9); half *= smooth(1.7 + w, 3.0 + w, Math.abs(qd - f.bridge)); }
                if (f.lip && u < 0 && u > -10) dh += f.lip * Math.pow((u + 10) / 10, 1.8) * smooth(0, .3, 1 - Math.abs(v)) * end;
                if (half > .25) { const m = smooth(half + .75, half - .45, Math.abs(u)) * smooth(.5, .9, w); if (m > crack) { crack = m; this.depth = f.depth; } }
              }
            }
          }
        }
      }
      for (let i = 0; i < nw; i++) if (WH[i] > 0) { let k = 1; for (let j = 0; j < nw; j++) if (j !== i) k = Math.min(k, 1 - WO[j]); dh += WH[i] * k; }   // 两条线交汇的地方，冰墙让出口子
      if (zone > 0 && blk > 0 && sp < 9) {        // 冰瀑：雪道之外是错落的冰块，有的立着，有的塌成碎冰堆
        const k = zone * Math.min(1, blk); let c = blocks(x * .062, z * .062); const pile = smooth(.10, -.40, c.rnd);
        let e = (Math.pow(.5 + .5 * c.rnd, 1.5) * 15 - 1.5 + c.tilt * 13) * smooth(.01, .06 + .12 * Math.abs(c.tx), c.edge) - 7 * smooth(.09, 0, c.edge) * (.55 + .45 * c.tx); const cr = c.rnd;
        if (sp < 4.5) { c = blocks(x * .19 + 31, z * .19); e += (c.rnd * 1.9 + c.tilt * 4.4) * lerp(.55, 1.5, pile) * smooth(0, .10, c.edge) - 1.5 * smooth(.08, 0, c.edge); }
        if (sp < 1.6) { c = blocks(x * .61, z * .61 + 17); e += (c.rnd * .42 + c.tilt * 1.2) * lerp(.40, 1.25, pile) * smooth(0, .13, c.edge); }
        dh += k * e;
        ice = Math.max(ice, k * (.55 + .35 * cr)); rock *= 1 - k * .85; rough = lerp(1, .35, k);
      }
      if (away > 0) { const N = this.near, u = (x - N.x0) / N.step, v = (z - N.z0) / N.step; if (u > 40 && v > 40 && u < N.n - 41 && v < N.n - 41) { const i = u | 0, j = v | 0, p = u - i, q = v - j, D = this.det, k = j * N.n + i; h += away * smooth(40, 70, Math.min(u, v, N.n - u, N.n - v)) * ((D[k] * (1 - p) + D[k + 1] * p) * (1 - q) + (D[k + N.n] * (1 - p) + D[k + N.n + 1] * p) * q); } }
      if (M > 0) h = lerp(h, T / W, M);
      rock *= 1 - on; rough *= 1 - on * .93; ice = Math.max(ice * (1 - on * (dh > 3 ? 0 : 1)), lineIce);
      if (face > 0) rock = Math.max(rock, face * smooth(-.25, .30, noise(x * .31 + 4, z * .31) + .22));
      // 刀脊：高程数据三十米一格，把山脊抹成了圆顶。雪道两侧削下去，峰顶只留几步宽
      if (cap < h) h = cap + (h - cap) * .06;
      { const rr = Math.hypot(x, z), top = 1 - smooth(60, 170, rr); if (knife > 0 || top > 0) { const n = Math.max(0, top > 0 ? Math.min(near, rr - 4.5) : near); if (n > 0) h -= Math.min(28, Math.pow(n, 1.10) * 1.25) * Math.max(knife, top); } }
      h += dh;
      if (crack > 0) h -= this.depth * crack;
      // 陡坡上顺着坡向的雪槽和岩肋：把噪声沿下坡方向抹开
      if (sp < 60 && sl > .40 && M < 1) {
        const k = smooth(.40, .74, sl) * (1 - M) * (1 - low) * (.30 + 1.15 * smooth(-.35, .45, noise(x * .0019 + 3, z * .0019 + 8))), l = Math.sqrt(g2), ux = bx / l, uz = bz / l; let a = 0, b = 0, c = 0;
        for (let i = -1; i <= 2; i++) { const t = i * 62, X = x + ux * t, Z = z + uz * t; a += 1 - Math.abs(noise(X * .0105 + 40, Z * .0105)) * 2.4; if (sp < 30) b += 1 - Math.abs(noise((x + ux * t * .4) * .0262 + 9, (z + uz * t * .4) * .0262)) * 2.4; if (sp < 9) c += 1 - Math.abs(noise((x + ux * t * .22) * .071 + 5, (z + uz * t * .22) * .071)) * 2.4; }
        h += k * ((a * .25 - .22) * 34 + (b * .25 - .22) * 13 + (c * .25 - .22) * 4.2 * (1 - rock * .5));
      }
      // 冰塔带的地面：顺着冰流一道道冰脊和融水沟，沟里露蓝冰；碎石带高出一道
      let t0 = 0, m0 = 0;
      if (sp < 60 && this.inBelt(x, z, BQ)) {
        const [t, m, fx, fz] = BQ; t0 = t; m0 = m; const free = 1 - M; let a = 0, b = 0; for (let i = -1; i <= 1; i++) { const X = x + fx * i * 26, Z = z + fz * i * 26; a += 1 - Math.abs(noise(X * .023 + 7, Z * .023)) * 2.5; if (sp < 9) b += 1 - Math.abs(noise((x + fx * i * 9) * .071 + 3, (z + fz * i * 9) * .071)) * 2.5; }
        a = a / 3 - .22; b = b / 3 - .22; h += t * free * (1 - m) * (a * 8.5 + b * 2.6) + m * (1 - on) * (1.2 + n1 * 2.2 + n2 * 1.6);
        ice = Math.max(ice, t * (1 - m) * smooth(.02, .45, -a - b * .5 + n2 * .7 + .12) * lerp(1, .55, on)); rock = Math.max(rock, m * smooth(-.55, .15, n2 + n1 * .5) * (1 - on * .55)); rough = Math.max(rough, m * .6);
      }
      // 细节起伏
      const A = rough * (1 + rock * 1.4);
      h += A * n1 * 2.4;
      if (sp < 10) h += A * n2 * 1.0;
      if (sp < 5) {
        const n3 = noise(x * .091, z * .091 + 57);
        h += rough * (rock * (1.5 - 3 * Math.abs(n3)) + (1 - rock) * n3 * .3) + on * n3 * .16 * (1 - ice);
        if (sp < 2) {
          const n4 = noise(x * .27 + 11, z * .27), e = 1 - ice * .7;
          h += rough * rock * n4 * .55 + (.035 + .05 * rough) * n4 * e;
        }
      }
      // 路面：一片一片地换，边界清楚，滑的时候可以挑着走
      if (sp < 9) {
        const e1 = noise(x * .0092 + 60, z * .0092 + 11) + noise(x * .034, z * .034 + 70) * .36, e2 = noise(x * .0104 + 17, z * .0104 + 83) + noise(x * .039 + 9, z * .039) * .36, e3 = noise(x * .0128 + 5, z * .0128 + 44) + noise(x * .047 + 3, z * .047) * .42; ice = sat(ice);
        const gr = smooth(.62, .80, e3 * .8 + sf[3] + m0 * (1 - .55 * on) * .9 + low * .26 * (1 - on * .5)) * (1 - ice), rb = smooth(.62, .80, -e2 * .8 + sf[2] + t0 * .12 + zone * .25) * (1 - ice * .7) * (1 - gr), pw = smooth(.40, .62, e1 * .85 + sf[0]) * (1 - ice) * (1 - gr) * (1 - rb), cr = smooth(.38, .58, e2 * .85 + sf[1]) * (1 - ice) * (1 - gr) * (1 - rb) * (1 - pw);
        o.pow = pw; o.crust = cr; o.rub = rb; o.grav = gr;
      } else o.pow = o.crust = o.rub = o.grav = 0;
      o.h = h; o.rock = rock; o.ice = sat(ice); o.deep = crack; o.on = on; o.s = s; o.d = d; o.route = route;
      return h;
    }
    height(x, z) { return this.sample(x, z, 0, this._o || (this._o = {})); }
    get gx() { return GX; }
    get gz() { return GZ; }
  }
  SKI.World = World;
  SKI.DS = DS;
  if (typeof module !== 'undefined') module.exports = SKI;
})(typeof window !== 'undefined' ? window : globalThis);
