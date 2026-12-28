// 所有模型都在这里用代码建出来。局部坐标：-Z 朝前，+X 朝右，+Y 朝上，单位米。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, sat, smooth, rng, noise } = SKI;
  const V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)],
  };
  SKI.V = V;
  const hex = c => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255].map(v => Math.pow(v, 2.2));

  // 顶点：pos3 nrm3 uv2 color4(rgb, 自发光) mat4(粗糙, 金属, 飘动, 类型)
  // 类型：0 普通  1 贴图  2 随实例换色  3 岩石  4 冰  5 随实例换色的贴图  6 毛皮  7 羽绒尼龙  8 皮革  9 碳纤维  10 金属
  //       11 雪板板面  12 镀膜镜片  13 发泡(金属=1 时是织带)  14 毛线  15 皮肤  16 漆面硬壳  17 食物与木器(金属度那一位是种类)
  const STRIDE = 16;
  class Mesh {
    constructor() { this.v = []; this.i = []; this.col = [1, 1, 1, 0]; this.mat = [.7, 0, 0, 0]; this.m = null; }
    color(c, em) { const h = typeof c === 'number' ? hex(c) : c; this.col = [h[0], h[1], h[2], em || 0]; return this; }
    set(rough, metal, flutter, type) { this.mat = [rough, metal || 0, flutter || 0, type || 0]; return this; }
    get n() { return this.v.length / STRIDE; }
    p(pos, uv, fl) {
      if (this.m) pos = this.m(pos);
      const m = this.mat;
      this.v.push(pos[0], pos[1], pos[2], 0, 0, 0, uv ? uv[0] : 0, uv ? uv[1] : 0, ...this.col, m[0], m[1], fl === undefined ? m[2] : fl, m[3]);
      return this.n - 1;
    }
    tri(a, b, c) { this.i.push(a, b, c); }
    quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
    // 一圈圈截面连成曲面；rings[k] 是点数组，close 表示首尾相接
    loft(rings, close, uvf) {
      const base = this.n, m = rings[0].length, w = close ? m + 1 : m, L = Mesh.skip, pick = (n, min) => { const o = [], s = L > 1 ? Math.max(1, Math.min(L, Math.floor((n - 1) / min))) : 1; for (let i = 0; i < n - 1; i += s) o.push(i); o.push(n - 1); return o; }, A = pick(rings.length, 3), K = pick(w, close ? 6 : 3), q = K.length;   // skip>1 时隔着取，得到远处用的低面数版本
      for (const a of A) for (const k of K) this.p(rings[a][k % m], uvf ? uvf(a / (rings.length - 1), k / (w - 1)) : [a / (rings.length - 1), k / (w - 1)]);
      for (let a = 0; a < A.length - 1; a++) for (let k = 0; k < q - 1; k++) { const b = base + a * q + k; this.quad(b, b + 1, b + q + 1, b + q); }
      return this;
    }
    cap(ring, flip) {
      const c = ring.reduce((a, b) => V.add(a, b)).map(v => v / ring.length), b = this.p(c), f = this.n;
      ring.forEach(q => this.p(q));
      for (let k = 0; k < ring.length; k++) { const x = f + k, y = f + (k + 1) % ring.length; flip ? this.tri(b, y, x) : this.tri(b, x, y); }
      return this;
    }
    // 沿路径的管子：rad(t, 角度) 返回半径或 [横, 竖]
    tube(path, rad, seg, o) {
      o = o || {};
      let up = o.up || [0, 1, 0]; const rings = [], n = path.length;
      for (let i = 0; i < n; i++) {
        const t = V.norm(V.sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
        let r = V.cross(t, up); if (V.len(r) < .02) r = V.cross(t, [1, 0, .01]); r = V.norm(r); const u = V.cross(r, t); up = u;
        const ring = [];
        for (let k = 0; k < seg; k++) {
          const a = k / seg * Math.PI * 2, q = typeof rad === 'function' ? rad(i / (n - 1), a) : rad, rx = q.length ? q[0] : q, ry = q.length ? q[1] : q;
          ring.push(V.add(path[i], V.add(V.mul(r, Math.cos(a) * rx), V.mul(u, Math.sin(a) * ry))));
        }
        rings.push(ring);
      }
      this.loft(rings, true, o.uv);
      if (!o.open) { this.cap(rings[0]); this.cap(rings[n - 1], true); }
      return this;
    }
    box(c, s, b) {
      b = b === undefined ? Math.min(...s) * .12 : b;
      const h = s.map(v => v / 2);
      const face = (n, u, v, hn, hu, hv) => {
        const P = (a, e, w) => V.add(c, V.add(V.mul(n, w), V.add(V.mul(u, a), V.mul(v, e))));
        const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, e]) => this.p(P(a * (hu - b), e * (hv - b), hn), [(a + 1) / 2, (e + 1) / 2]));
        this.quad(...q);
        return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, e]) => P(a * (hu - b), e * (hv - b), hn));
      };
      const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], N = a => V.mul(a, -1);
      face(X, Y, Z, h[0], h[1], h[2]); face(N(X), Z, Y, h[0], h[2], h[1]); face(Y, Z, X, h[1], h[2], h[0]); face(N(Y), X, Z, h[1], h[0], h[2]); face(Z, X, Y, h[2], h[0], h[1]); face(N(Z), Y, X, h[2], h[1], h[0]);
      if (b > 0) {                               // 倒角：12 条棱 + 8 个角
        const E = (ax, i, j) => {
          for (const a of [-1, 1]) for (const e of [-1, 1]) {
            const mk = (p, q, w) => { const r = [0, 0, 0]; r[ax] = w * (h[ax] - b); r[i] = a * p; r[j] = e * q; return V.add(c, r); };
            const q = [mk(h[i], h[j] - b, -1), mk(h[i] - b, h[j], -1), mk(h[i] - b, h[j], 1), mk(h[i], h[j] - b, 1)].map(p => this.p(p));
            a * e > 0 ? this.quad(q[0], q[1], q[2], q[3]) : this.quad(q[3], q[2], q[1], q[0]);
          }
        };
        E(0, 1, 2); E(1, 2, 0); E(2, 0, 1);
        for (const a of [-1, 1]) for (const e of [-1, 1]) for (const f of [-1, 1]) {
          const q = [[a * h[0], e * (h[1] - b), f * (h[2] - b)], [a * (h[0] - b), e * h[1], f * (h[2] - b)], [a * (h[0] - b), e * (h[1] - b), f * h[2]]].map(p => this.p(V.add(c, p)));
          a * e * f > 0 ? this.tri(q[0], q[1], q[2]) : this.tri(q[0], q[2], q[1]);
        }
      }
      return this;
    }
    ball(c, r, a, b, f) {
      const s = r.length ? r : [r, r, r], rings = []; a = a || 10; b = b || 7;
      for (let j = 0; j <= b; j++) {
        const v = j / b * Math.PI, ring = [];
        for (let k = 0; k < a; k++) { const u = k / a * Math.PI * 2; let q = [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)]; const m = f ? f(q) : 1; ring.push([c[0] + q[0] * s[0] * m, c[1] + q[1] * s[1] * m, c[2] + q[2] * s[2] * m]); }
        rings.push(ring);
      }
      return this.loft(rings, true);
    }
    with(f, fn) { const o = this.m; this.m = o ? p => o(f(p)) : f; fn(this); this.m = o; return this; }
    // 法线：按面积加权；同位置的顶点合并，除非夹角太大
    done(crease) {
      const v = this.v, I = this.i, S = STRIDE, n = this.n, fn = [], at = new Map(), lim = Math.cos((crease || 50) * Math.PI / 180);
      const key = k => `${Math.round(v[k * S] * 2e4)},${Math.round(v[k * S + 1] * 2e4)},${Math.round(v[k * S + 2] * 2e4)}`, ks = [];
      for (let k = 0; k < n; k++) ks.push(key(k));
      for (let t = 0; t < I.length; t += 3) {
        const P = [0, 1, 2].map(k => { const q = I[t + k] * S; return [v[q], v[q + 1], v[q + 2]]; }), f = V.cross(V.sub(P[1], P[0]), V.sub(P[2], P[0]));
        fn.push(f);
        for (let k = 0; k < 3; k++) { const q = ks[I[t + k]]; let a = at.get(q); if (!a) at.set(q, a = []); a.push(t / 3); }
      }
      const out = new Float32Array(I.length * S), map = new Map(), idx = [], ov = []; let c = 0;
      for (let t = 0; t < I.length; t += 3) {
        const f = fn[t / 3], fl = V.len(f); if (fl < 1e-12) continue; const fu = V.mul(f, 1 / fl);
        for (let k = 0; k < 3; k++) {
          let s = [0, 0, 0];
          for (const q of at.get(ks[I[t + k]])) { const m = fn[q], l = V.len(m); if (l > 1e-12 && V.dot(m, fu) / l > lim) s = V.add(s, m); }
          s = V.norm(s);
          const id = `${I[t + k]}|${s.map(e => Math.round(e * 60)).join()}`;
          let j = map.get(id);
          if (j === undefined) {
            j = c++; map.set(id, j); const q = I[t + k] * S;
            for (let e = 0; e < S; e++) ov.push(v[q + e]);
            ov[j * S + 3] = s[0]; ov[j * S + 4] = s[1]; ov[j * S + 5] = s[2];
          }
          idx.push(j);
        }
      }
      return { v: new Float32Array(ov), i: c > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), n: idx.length };
    }
  }
  // 把几块已经算好法线的网格并成一块
  const merge = L => { let n = 0, q = 0; for (const m of L) { n += m.v.length; q += m.n; } const v = new Float32Array(n), i = n / STRIDE > 65535 ? new Uint32Array(q) : new Uint16Array(q); n = q = 0; for (const m of L) { v.set(m.v, n); const b = n / STRIDE; for (let k = 0; k < m.n; k++) i[q + k] = m.i[k] + b; n += m.v.length; q += m.n; } return { v, i, n: q }; };
  Mesh.skip = 1; const lowOf = f => { Mesh.skip = 3; const m = f(); Mesh.skip = 1; return m; };
  SKI.Mesh = Mesh; SKI.STRIDE = STRIDE;

  // ---------- 贴图集 4096×1536：上面一条是经幡、门旗、标签，下面五条是五档雪板的板面 ----------
  // 每档雪板的颜色和图案；其余是经幡、门旗、气瓶标签
  const SKIN = [['#8a2f2a', '#d9c9a8', '#2a1c1a'], ['#1f5d6b', '#e8e2d2', '#0e2a33'], ['#16181c', '#ff7a2f', '#3b4048'], ['#c9ced3', '#0f2f57', '#e2462f'], ['#0c0e12', '#e9b44c', '#5de0e6'], ['#0e3a40', '#e9f3f0', '#58c9c4'], ['#c9cdc6', '#1f2226', '#d9e04a'], ['#0b0e26', '#d98a5a', '#5a78ff']];
  const AT = (a, b, c, d) => [a / 2048, (b - 256) / 768, c / 2048, (d - 256) / 768];
  SKI.ATLAS = { flag: k => AT(k * 128, 256, k * 128 + 128, 384), gate: AT(0, 384, 192, 512), label: AT(256, 384, 512, 512), carbon: AT(640, 256, 768, 384), tent: AT(512, 384, 768, 512) };
  // 双板板面：4096×256 像素，横向 0 = 板尾，1024 = 板头，竖向 48 个单位
  const skiArt = (x, k) => {
    const [a, b, d] = SKIN[k]; {             // 横向是板长：0 = 板尾，1024 = 板头。站在板上往下看，看得见的是 520 往后
      const Y = 0; x.save(); x.beginPath(); x.rect(0, Y, 1024, 48); x.clip(); x.lineJoin = 'round'; x.lineCap = 'round';
      x.fillStyle = a; x.fillRect(0, Y, 1024, 48); const T = (s, u, v, f, col, sp) => { x.fillStyle = col; x.font = f + ' Bahnschrift, "Arial Narrow", sans-serif'; x.textBaseline = 'middle'; if ('letterSpacing' in x) x.letterSpacing = (sp || 0) + 'px'; x.fillText(s, u, v); if ('letterSpacing' in x) x.letterSpacing = '0px'; };
      const poly = (P, col) => { x.fillStyle = col; x.beginPath(); P.forEach((p, i) => i ? x.lineTo(p[0], Y + p[1]) : x.moveTo(p[0], Y + p[1])); x.fill(); };
      const peaks = [0, 9, 6, 17, 13, 27, 19, 41, 30, 36, 22, 26, 15, 18, 8, 11, 3, 0], ridge = (u0, w, h, col, lit) => { x.fillStyle = col; x.beginPath(); x.moveTo(u0, Y + 48); peaks.forEach((q, i) => x.lineTo(u0 + i * w, Y + 48 - q * h)); x.fill(); x.fillStyle = lit; peaks.forEach((q, i) => { if (i && i < peaks.length - 1 && q > peaks[i - 1] && q > peaks[i + 1]) { x.beginPath(); x.moveTo(u0 + i * w, Y + 48 - q * h); x.lineTo(u0 + (i + .75) * w, Y + 48 - lerp(q, peaks[i + 1], .75) * h); x.lineTo(u0 + (i + .32) * w, Y + 48 - q * h * .62); x.lineTo(u0 + (i + .12) * w, Y + 48 - q * h * .72); x.fill(); } }); };
      // 等高线：真的一圈圈描出来，不是像素点
      const topo = (f, u0, u1, step, lw, col) => { const G = 2.5, nx = Math.ceil((u1 - u0) / G), ny = Math.ceil(52 / G), H = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) H.push(f(u0 + i * G, j * G - 2)); x.strokeStyle = col; let lo = 1e9, hi = -1e9; H.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); });
        for (let L = Math.ceil(lo / step); L * step < hi; L++) { const z = L * step; x.lineWidth = L % 4 ? lw : lw * 1.9; x.beginPath(); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = j * (nx + 1) + i, A = H[q] - z, B = H[q + 1] - z, C = H[q + nx + 2] - z, D = H[q + nx + 1] - z, P = [], X = u0 + i * G, V = Y + j * G - 2; if (A * B < 0) P.push([X + G * A / (A - B), V]); if (B * C < 0) P.push([X + G, V + G * B / (B - C)]); if (D * C < 0) P.push([X + G * D / (D - C), V + G]); if (A * D < 0) P.push([X, V + G * A / (A - D)]); for (let e = 0; e + 1 < P.length; e += 2) { x.moveTo(P[e][0], P[e][1]); x.lineTo(P[e + 1][0], P[e + 1][1]); } } x.stroke(); } };
      if (k === 0) { const g = x.createLinearGradient(0, 0, 1024, 0); g.addColorStop(0, '#6b221d'); g.addColorStop(.6, '#8f322a'); g.addColorStop(1, '#a8452f'); x.fillStyle = g; x.fillRect(0, Y, 1024, 48); ['#d9c9a8', '#c98a3a', '#2a1c1a'].forEach((q, i) => { for (let j = 0; j < 4; j++) { const u = 648 + i * 74 + j * 14; poly([[u + 14, 0], [u + 14 + 10.5 - j * 2.2, 0], [u - 8 + 10.5 - j * 2.2, 48], [u - 8, 48]], q); } }); x.fillStyle = d; x.fillRect(0, Y + 21, 380, 6); T('TREK 88', 430, Y + 25, '700 27px', b); T('178', 575, Y + 25, '400 14px', b); T('NAMCHE RENTAL  No. 27', 884, Y + 25, '600 9px', b, 1); }
      if (k === 1) { const g = x.createLinearGradient(0, Y, 0, Y + 48); g.addColorStop(0, '#123a49'); g.addColorStop(1, '#2f7f86'); x.fillStyle = g; x.fillRect(0, Y, 1024, 48); x.fillStyle = '#f0c27a'; x.beginPath(); x.arc(884, Y + 15, 7.5, 0, 7); x.fill(); ridge(596, 27, 1.02, '#0b2630', '#e8e2d2'); ridge(520, 21, .55, '#174a57', 'rgba(232,226,210,.55)'); x.strokeStyle = 'rgba(232,226,210,.65)'; x.lineWidth = 1.1; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(30, Y + 10 + i * 9); x.lineTo(330 - i * 40, Y + 10 + i * 9); x.stroke(); } T('ALPINE 90', 372, Y + 25, '700 25px', b); T('128 / 90 / 114   R 19', 500, Y + 26, '400 10px', b); }
      if (k === 2) { const g = x.createLinearGradient(800, 0, 1024, 0); g.addColorStop(0, '#ff7a2f'); g.addColorStop(1, '#ff9a4a'); poly([[842, 0], [1024, 0], [1024, 48], [806, 48]], g); poly([[826, 0], [834, 0], [798, 48], [790, 48]], '#ff7a2f'); poly([[814, 0], [818, 0], [782, 48], [778, 48]], '#f2f2ee'); for (let i = 0; i < 6; i++) poly([[884 + i * 10, 0], [884 + i * 10 + 5 - i * .6, 0], [848 + i * 10 + 5 - i * .6, 48], [848 + i * 10, 48]], '#16181c'); x.fillStyle = b; x.fillRect(0, Y + 3.5, 770, 1.3); x.fillRect(0, Y + 43.2, 770, 1.3); T('CARBON 95', 590, Y + 25, '700 26px', '#f2f2ee', .6); T('178 cm  ·  131 / 95 / 117  ·  R 20', 180, Y + 25, '400 11.5px', '#aab0b8'); }
      if (k === 3) { x.fillStyle = '#c3cad1'; x.fillRect(0, Y, 1024, 48); poly([[596, 0], [952, 0], [972, 24], [952, 48], [716, 48]], b); topo((u, v) => noise(u * .012 + 3, v * .021 + 2) * 6 + noise(u * .03, v * .05 + 9) * 2, 600, 980, .8, .34, 'rgba(70,120,180,.55)'); poly([[952, 0], [1024, 0], [1024, 48], [952, 48], [972, 24]], '#c3cad1'); poly([[941, 0], [946, 0], [966, 24], [946, 48], [941, 48], [961, 24]], '#e2462f'); [['#e2462f', 0, 16], ['#f1f3f5', 20, 5], ['#e2462f', 29, 3]].forEach(([c, o, w]) => poly([[574 - o, 0], [574 - o + w, 0], [694 - o + w, 48], [694 - o, 48]], c)); T('Ti 92', 742, Y + 25, '700 31px', '#f4f6f8'); T('RACE STOCK', 836, Y + 26, '600 11px', '#e2462f', 1); T('180  ·  R 21', 392, Y + 25, '700 13px', b); }
      if (k === 4) { // 最后一档：沿着珠峰的等高线
        topo((u, v) => (noise(u * .0115, v * .0115 + 9) * .9 + noise(u * .0242, v * .0242) * .35 - Math.hypot((u - 850) / 260, (v - 24) / 90) * 1.15) * 9, 540, 1024, 1, .70, b); const g = x.createLinearGradient(540, 0, 660, 0); g.addColorStop(0, a); g.addColorStop(1, 'rgba(12,14,18,0)'); x.fillStyle = g; x.fillRect(540, Y, 122, 48); poly([[850, 15.5], [857.6, 30], [842.4, 30]], b); T('8848.86', 330, Y + 25, '700 30px', b); T('EXPEDITION  180  ·  R 22', 110, Y + 25, '400 13px', '#8f959e'); x.fillStyle = d; x.fillRect(0, Y + 22.4, 90, 2.4); }
      if (k === 5) { const g = x.createLinearGradient(0, 0, 1024, 0); g.addColorStop(0, '#0a2a30'); g.addColorStop(.7, '#14545c'); g.addColorStop(1, '#6fd6cf'); x.fillStyle = g; x.fillRect(0, Y, 1024, 48); for (let i = 0; i < 26; i++) { const u = 560 + i * 17 + 5 * Math.sin(i * 2.3), h = 8 + 26 * Math.abs(Math.sin(i * 1.7)) * (i / 26); poly([[u, 48], [u + 5, 48 - h], [u + 9, 48 - h * .72], [u + 15, 48]], i % 3 ? 'rgba(233,243,240,.30)' : 'rgba(233,243,240,.72)'); poly([[u + 3, 0], [u + 7, h * .7], [u + 12, 0]], 'rgba(10,42,48,.55)'); } T('SERAC 94', 372, Y + 25, '700 26px', b, 1); T('181  ·  R 20', 200, Y + 25, '400 12px', d); }
      if (k === 6) { x.fillStyle = '#cfd3cc'; x.fillRect(0, Y, 1024, 48); x.strokeStyle = 'rgba(40,44,50,.55)'; x.lineWidth = .7; for (let j = 0; j < 9; j++) for (let i = 0; i < 46; i++) { const u = 560 + i * 9.4 + (j & 1) * 4.7, v = Y + j * 6.2, r = 3.4; if (noise(i * .16, j * .3 + 4) < -.12) continue; x.beginPath(); for (let q = 0; q <= 6; q++) { const t = q * 1.0472 + .5236; q ? x.lineTo(u + Math.cos(t) * r, v + Math.sin(t) * r) : x.moveTo(u + Math.cos(t) * r, v + Math.sin(t) * r); } if (noise(i * .21 + 9, j * .5) > .22) { x.fillStyle = d; x.fill(); } x.stroke(); } poly([[0, 0], [540, 0], [516, 48], [0, 48]], b); poly([[546, 0], [554, 0], [530, 48], [522, 48]], d); T('HEXA Ti 95', 330, Y + 25, '700 27px', '#eef0ea'); T('182  ·  R 21', 190, Y + 25, '400 12px', d); }
      if (k === 7) { // 最后一档：从峰顶到大本营的那条线，烫在碳布上
        topo((u, v) => (noise(u * .010 + 7, v * .016 + 3) * 1.1 + noise(u * .027, v * .03 + 5) * .4) * 7, 560, 1024, 1.1, .42, 'rgba(90,120,255,.55)'); ridge(560, 25, .92, 'rgba(18,24,64,.92)', b); x.strokeStyle = b; x.lineWidth = 1.5; x.beginPath(); [[985, 8], [952, 15], [926, 11], [890, 22], [848, 19], [806, 31], [760, 27], [700, 38], [640, 34], [590, 41]].forEach((p, i) => i ? x.lineTo(p[0], Y + p[1]) : x.moveTo(p[0], Y + p[1])); x.stroke(); x.fillStyle = b; x.beginPath(); x.arc(985, Y + 8, 3.2, 0, 7); x.arc(590, Y + 41, 3.2, 0, 7); x.fill(); T('No. 001', 410, Y + 25, '700 28px', b, 1); T('184  ·  R 23', 240, Y + 25, '400 12.5px', '#8b93b8'); }
      x.restore(); }
  };
  // 单板板面：4096×768 像素，横向 0 = 板尾，1024 = 板头，竖向 192 个单位，上边是脚跟一侧
  const boardArt = (x, k) => {
    const [a, b, d] = SKIN[k], P = (Q, col) => { x.fillStyle = col; x.beginPath(); Q.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.fill(); }, T = (s, u, v, f, col, sp) => { x.fillStyle = col; x.font = f + ' Bahnschrift, "Arial Narrow", sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'center'; if ('letterSpacing' in x) x.letterSpacing = (sp || 0) + 'px'; x.fillText(s, u, v); if ('letterSpacing' in x) x.letterSpacing = '0px'; x.textAlign = 'left'; }, G = (S, u0, u1) => { const g = x.createLinearGradient(u0, 0, u1, 0); S.forEach(([p, c]) => g.addColorStop(p, c)); x.fillStyle = g; x.fillRect(0, 0, 1024, 192); }, r = rng(31 + k);
    // 一条山脊：从 u0 到 u1，底在脚尖一侧，亮面朝板头
    const range = (u0, u1, base, amp, dark, lit, sd, n) => { const Q = []; for (let i = 0; i <= n; i++) { const t = i / n, u = lerp(u0, u1, t), e = i % 2 ? .55 + .45 * noise(i * 1.7 + sd, 3) : .18 + .25 * noise(i * 1.3 + sd, 8); Q.push([u, base - amp * Math.max(.05, e) * (.35 + .65 * Math.sin(t * Math.PI))]); } P([[u0, 200], ...Q, [u1, 200]], dark); for (let i = 1; i < n; i += 2) { const A = Q[i - 1], B = Q[i], C = Q[i + 1], m = q => [lerp(B[0], C[0], q), lerp(B[1], C[1], q)], h = Math.min(A[1], C[1]) - B[1]; P([B, m(.9), [m(.62)[0] - 3, m(.62)[1] + h * .22], m(.5), [B[0] + (C[0] - B[0]) * .22, B[1] + h * .62], [B[0] - 1, B[1] + h * .42]], lit); } };
    const topo = (f, step, lw, col) => { const S = 4, nx = 256, ny = 48, H = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) H.push(f(i * S, j * S)); x.strokeStyle = col; let lo = 1e9, hi = -1e9; for (const v of H) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let L = Math.ceil(lo / step); L * step < hi; L++) { const z = L * step; x.lineWidth = L % 5 ? lw : lw * 2; x.beginPath(); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = j * (nx + 1) + i, A = H[q] - z, B = H[q + 1] - z, C = H[q + nx + 2] - z, D = H[q + nx + 1] - z, E = []; if (A * B < 0) E.push([i * S + S * A / (A - B), j * S]); if (B * C < 0) E.push([i * S + S, j * S + S * B / (B - C)]); if (D * C < 0) E.push([i * S + S * D / (D - C), j * S + S]); if (A * D < 0) E.push([i * S, j * S + S * A / (A - D)]); for (let e = 0; e + 1 < E.length; e += 2) { x.moveTo(E[e][0], E[e][1]); x.lineTo(E[e + 1][0], E[e + 1][1]); } } x.stroke(); } };
    x.save(); x.beginPath(); x.rect(0, 0, 1024, 192); x.clip(); x.lineJoin = 'round'; x.fillStyle = a; x.fillRect(0, 0, 1024, 192);
    if (k === 0) { G([[0, '#6b221d'], [.5, '#8f322a'], [1, '#a8452f']], 0, 1024); ['#d9c9a8', '#c98a3a', '#2a1c1a'].forEach((q, i) => P([[700 + i * 40, 0], [726 + i * 40, 0], [640 + i * 40, 192], [614 + i * 40, 192]], q)); T('NAMCHE', 512, 74, '700 58px', b, 3); T('RENTAL  No. 27', 512, 124, '600 24px', b, 3); P([[0, 88], [180, 88], [180, 104], [0, 104]], d); T('SHOP', 885, 98, '700 34px', b, 2); }
    if (k === 1) { G([[0, '#0f3340'], [.55, '#2f7f86'], [1, '#e9a86a']], 0, 1024); x.fillStyle = '#f7dcae'; x.beginPath(); x.arc(884, 62, 27, 0, 7); x.fill(); range(420, 1040, 210, 150, '#1d5562', 'rgba(232,226,210,.5)', 4, 15); range(560, 1060, 216, 118, '#0b2630', b, 9, 13); T('ALPINE', 512, 60, '700 50px', b, 5); T('155', 200, 98, '700 64px', 'rgba(232,226,210,.8)'); }
    if (k === 2) { P([[700, 0], [1024, 0], [1024, 192], [610, 192]], b); P([[676, 0], [688, 0], [598, 192], [586, 192]], b); P([[655, 0], [661, 0], [571, 192], [565, 192]], '#f2f2ee'); for (let i = 0; i < 7; i++) P([[790 + i * 30, 0], [790 + i * 30 + 15 - i * 1.6, 0], [700 + i * 30 + 15 - i * 1.6, 192], [700 + i * 30, 192]], a); T('CARBON', 512, 78, '700 56px', '#f2f2ee', 1); T('158 W', 512, 124, '400 24px', '#aab0b8', 2); P([[0, 14], [470, 14], [468, 19], [0, 19]], b); P([[0, 173], [420, 173], [418, 178], [0, 178]], b); }
    if (k === 3) { x.fillStyle = '#c3cad1'; x.fillRect(0, 0, 1024, 192); P([[600, 0], [968, 0], [1000, 96], [968, 192], [510, 192]], b); topoClip(() => topo((u, v) => noise(u * .012 + 3, v * .014 + 2) * 6 + noise(u * .03, v * .03 + 9) * 2, .9, .9, 'rgba(90,140,200,.55)'), [[600, 0], [968, 0], [1000, 96], [968, 192], [510, 192]]); [['#e2462f', 0, 34], ['#f1f3f5', 44, 10], ['#e2462f', 64, 6]].forEach(([c, o, w]) => P([[560 - o, 0], [560 - o + w, 0], [470 - o + w, 192], [470 - o, 192]], c)); T('Ti', 850, 100, '700 116px', '#f4f6f8'); T('RACE STOCK  161', 250, 98, '700 28px', b, 3); }
    if (k === 4) { topo((u, v) => (noise(u * .0075, v * .0075 + 9) * .9 + noise(u * .016, v * .016) * .35 - Math.hypot((u - 800) / 330, (v - 96) / 250) * 1.25) * 9, 1, 1.15, b); P([[800, 70], [824, 116], [776, 116]], b); T('8848.86', 330, 98, '700 66px', b, 1); }
    if (k === 5) { G([[0, '#0a2a30'], [.6, '#14545c'], [1, '#8fe3da']], 0, 1024); for (let i = 0; i < 30; i++) { const u = 430 + i * 21 + r() * 12, h = (30 + 120 * r()) * (.35 + .65 * i / 30), w = 9 + r() * 12; P([[u - w, 200], [u - 2, 192 - h], [u + 3, 192 - h * .92], [u + w, 200]], i % 2 ? '#1c6f78' : 'rgba(233,243,240,.85)'); P([[u, 192 - h], [u + 3, 192 - h * .92], [u + w, 200], [u + 2, 200]], 'rgba(10,42,48,.45)'); } T('SERAC', 300, 84, '700 66px', b, 4); T('161', 300, 132, '400 24px', d, 3); }
    if (k === 6) { x.fillStyle = '#cfd3cc'; x.fillRect(0, 0, 1024, 192); x.lineWidth = 1.3; x.strokeStyle = 'rgba(40,44,50,.5)'; for (let j = 0; j < 12; j++) for (let i = 0; i < 38; i++) { const u = 450 + i * 17.3 + (j & 1) * 8.65, v = j * 15 + 14, q0 = 9.2, z = noise(i * .16, j * .22 + 4); if (z < -.16) continue; x.beginPath(); for (let q = 0; q <= 6; q++) { const t = q * 1.0472 + .5236; q ? x.lineTo(u + Math.cos(t) * q0, v + Math.sin(t) * q0) : x.moveTo(u + Math.cos(t) * q0, v + Math.sin(t) * q0); } if (noise(i * .21 + 9, j * .4) > .20) { x.fillStyle = d; x.fill(); } x.stroke(); } P([[0, 0], [430, 0], [360, 192], [0, 192]], b); P([[442, 0], [462, 0], [392, 192], [372, 192]], d); T('HEXA', 200, 82, '700 68px', '#eef0ea', 3); T('Ti  162', 200, 134, '400 26px', d, 3); }
    if (k === 7) { topo((u, v) => (noise(u * .008 + 7, v * .009 + 3) * 1.1 + noise(u * .02, v * .02 + 5) * .4) * 7, 1.1, .8, 'rgba(90,120,255,.5)'); range(440, 1060, 214, 168, '#131a44', b, 21, 17); x.strokeStyle = b; x.lineWidth = 5; x.beginPath(); [[964, 34], [902, 62], [868, 46], [800, 92], [742, 78], [668, 126], [606, 112], [530, 158]].forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.stroke(); x.fillStyle = b; for (const q of [[964, 34], [530, 158]]) { x.beginPath(); x.arc(q[0], q[1], 9, 0, 7); x.fill(); } T('No. 001', 250, 92, '700 60px', b, 2); T('162', 250, 138, '400 24px', '#8b93b8', 3); }
    // 出厂信息：板腰后面一行小字
    x.restore(); function topoClip(f, Q) { x.save(); x.beginPath(); Q.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.clip(); f(); x.restore(); }
  };
  // 换了板就把板面重画进贴图集：y 512–768 是双板，768–1536 是单板
  SKI.drawDecks = function (c, ski, board) { const x = c.getContext('2d'); x.setTransform(4, 0, 0, 256 / 48, 0, 512); skiArt(x, ski || 0); x.setTransform(4, 0, 0, 4, 0, 768); boardArt(x, board || 0); x.setTransform(1, 0, 0, 1, 0, 0); };
  SKI.drawAtlas = function () {
    const c = document.createElement('canvas'); c.width = 4096; c.height = 1536;
    const x = c.getContext('2d'), r = rng(5); x.fillStyle = '#fff'; x.fillRect(0, 0, 4096, 1536);
    const weave = (X, Y, W, H, a, b, s) => { for (let j = 0; j * s < H; j++) for (let i = 0; i * s < W; i++) { x.fillStyle = (i + j) % 4 < 2 ? a : b; x.fillRect(X + i * s, Y + j * s, s, s); } };
    x.save(); x.setTransform(2, 0, 0, 2, 0, -512); x.beginPath(); x.rect(0, 256, 2048, 256); x.clip();
    // 经幡：蓝白红绿黄，中间印风马纹样
    ['#1c4fa8', '#e9e6dc', '#b5231f', '#1f7a43', '#e3b51f'].forEach((a, k) => {
      const X = k * 128; x.fillStyle = a; x.fillRect(X, 256, 128, 128); x.strokeStyle = x.fillStyle = 'rgba(16,12,20,.62)'; x.lineWidth = 3; x.strokeRect(X + 9, 265, 110, 110); x.lineWidth = 1.2; x.strokeRect(X + 14, 270, 100, 100);
      for (let j = 0; j < 9; j++) { if (j > 2 && j < 6) continue; for (let i = 0; i < 90;) { const w = 3 + r() * 8; x.fillRect(X + 19 + i, 276 + j * 10, Math.min(w, 90 - i), 5); i += w + 3; } }
      x.beginPath(); x.ellipse(X + 62, 322, 17, 9, 0, 0, 7); x.fill(); x.fillRect(X + 48, 326, 4, 13); x.fillRect(X + 72, 326, 4, 13); x.beginPath(); x.ellipse(X + 82, 311, 7, 5, -.7, 0, 7); x.fill(); x.beginPath(); x.moveTo(X + 62, 296); x.lineTo(X + 70, 313); x.lineTo(X + 54, 313); x.fill();
    });
    weave(640, 256, 128, 128, '#1b1d22', '#2c3037', 4);
    // 门旗：白底斜箭
    x.fillStyle = '#fff'; x.fillRect(0, 384, 192, 128); x.fillStyle = '#4a4a4a'; for (let i = -1; i < 5; i++) { x.beginPath(); x.moveTo(i * 48, 384); x.lineTo(i * 48 + 22, 384); x.lineTo(i * 48 + 62, 448); x.lineTo(i * 48 + 22, 512); x.lineTo(i * 48, 512); x.lineTo(i * 48 + 40, 448); x.fill(); }
    x.fillStyle = '#fff'; x.fillRect(190, 384, 66, 128);
    x.fillStyle = '#e9e4d6'; x.fillRect(256, 384, 256, 128); x.fillStyle = '#1a2230'; x.font = '700 44px Bahnschrift, sans-serif'; x.textBaseline = 'alphabetic'; x.fillText('O₂ 4L', 272, 436); x.font = '600 24px Bahnschrift, sans-serif'; x.fillText('300 BAR · MEDICAL', 272, 470); x.fillStyle = '#c8402c'; x.fillRect(256, 486, 256, 26);
    x.fillStyle = '#fff'; x.fillRect(512, 384, 256, 128); x.fillStyle = '#c4c4c4'; for (let i = 0; i < 256; i += 16) x.fillRect(512 + i, 384, 1, 128); for (let i = 0; i < 128; i += 16) x.fillRect(512, 384 + i, 256, 1); x.fillStyle = '#383838'; x.font = '700 34px Bahnschrift, sans-serif'; x.fillText('BASE 8848', 556, 460); x.restore();
    return c;
  };
  const uvRect = (R) => (a, b) => [lerp(R[0], R[2], a), lerp(R[1], R[3], b)];

  // 每一档板面用哪种料：0 旧漆木、1 缎面、2 碳布、3 拉丝钛、4 碳布烫金
  const STYLE = [0, 1, 2, 3, 4, 1, 3, 4];
  const GLOVE = [[0x6a4526, 0x23262b, 0x8a5527, 0x1e2025, 0x191b1f, 0x1a2c30, 0x9a6a34, 0x15182c], [0x6a5a48, 0x1f5d6b, 0xe8641f, 0xc93a28, 0xd9a23c, 0x58c9c4, 0xd9e04a, 0xd98a5a], [0x34383f, 0x1d5563, 0x24272d, 0x9f2f22, 0x202328, 0x1c6a70, 0x2a2d32, 0x26348a]];   // 皮、饰条、手背
  // ---------- 雪板 ----------
  // 八档钢刃：普通钢、修过的、抛亮的、冷处理发蓝、带锯齿、粉末钢、氮化（金色）、碳化钨
  const EDGE = [[0xa9aeb4, .40], [0xcfd4d9, .26], [0xe6eaee, .14], [0x9fc0e4, .14], [0xdfe4e8, .16], [0xc9cfd6, .08], [0xe0b040, .12], [0x59626c, .10]], edgeOf = (m, e) => m.color(EDGE[e || 0][0]).set(EDGE[e || 0][1], 1, 0, 10);
  // 锯齿和嵌条：只在脚下那一截
  const teeth = (m, S, e) => { if (e !== 4 && e !== 7) return; const h = e === 4 ? .15 : .20, at = z => { let q = 0; while (q < S.length - 2 && S[q + 1].z > z) q++; const a = S[q], b = S[q + 1], t = sat((a.z - z) / (a.z - b.z)); return [lerp(a.w, b.w, t), lerp(a.y, b.y, t)]; }; for (const k of [-1, 1]) for (let z = -h; z <= h; z += e === 4 ? .006 : .020) { const [w, y] = at(z); if (e === 4) m.box([k * (w + .0003), y + .0011, z], [.0016, .0024, .0032], 0); else m.color(0x23272c).set(.10, 1, 0, 10).box([k * (w + .0002), y + .0014, z], [.0014, .0030, .0165], 0); } };
  function ski(m, tier, cut, edge) {
    const L = [1.76, 1.77, 1.78, 1.8, 1.8, 1.81, 1.82, 1.84][tier] + [0, .05, .02, -.05][cut || 0], waist = [.088, .09, .095, .092, .095, .094, .095, .096][tier] + [0, -.019, .017, -.002][cut || 0], tip = waist + .036, tail = waist + .022, z0 = L * .46, TS = [...Array.from({ length: 50 }, (_, i) => i / 50 * .91), ...Array.from({ length: 23 }, (_, i) => .91 + .09 * Math.sin(i / 22 * 1.5708))], N = TS.length - 1;
    const S = [];
    for (let i = 0; i <= N; i++) {
      const t = TS[i], z = z0 - t * L, u = t * 2 - 1;
      let w = lerp(waist, u > 0 ? tip : tail, Math.pow(Math.abs(u), 1.7));
      if (t > .915) w *= Math.pow(Math.max(.0012, 1 - Math.pow((t - .915) / .0851, 2.35)), 1 / 2.2);
      if (t < .03) w *= .72 + .28 * t / .03;
      const y = Math.pow(sat((t - .80) / .2), 2) * .085 + Math.pow(sat(((cut === 3 ? .17 : .09) - t) / (cut === 3 ? .17 : .09)), 2) * (cut === 3 ? .070 : .022), th = lerp(.0055, .0125, Math.pow(Math.max(0, Math.cos(u * 1.35)), 1.4));
      S.push({ t, z, w: w / 2, y, th });
    }
    m.color(0x0c0d0f).set(.22, 0, 0, 16); m.loft(S.map(s => [[s.w - .002, s.y, s.z], [-s.w + .002, s.y, s.z]]), false, (a, b) => [a * L, b * .1]);        // 板底：石磨纹
    edgeOf(m, edge);   // 钢刃：底面 2 毫米宽、侧面 2 毫米高
    for (const k of [-1, 1]) m.loft(S.map(s => { const a = [[k * (s.w - .002), s.y - .0002, s.z], [k * s.w, s.y - .0002, s.z], [k * (s.w + .0002), s.y + .0022, s.z], [k * (s.w - .0008), s.y + .0024, s.z]]; return k > 0 ? a.reverse() : a; }), false, (a, b) => [a * L, .01 + b * .006]);
    edgeOf(m, edge); teeth(m, S, edge);
    m.color([0x3b2a20, 0x20313a, 0x101216, 0x59626c, 0x0b0c0f, 0x123038, 0x4a5058, 0x0d1024][tier]).set(.42, 0, 0, 16);                // 侧墙
    for (const k of [-1, 1]) m.loft(S.map(s => { const a = [[k * (s.w - .0008), s.y + .0024, s.z], [k * (s.w - .0026), s.y + s.th * .7, s.z], [k * (s.w - .0046), s.y + s.th, s.z]]; return k > 0 ? a.reverse() : a; }), false);
    m.color([1, 1, 1], STYLE[tier] / 8).set(.3, 0, 0, 11);                                                      // 板面：印花 + 清漆，边缘有一圈倒角
    const X = [-1, -.955, -.86, -.45, 0, .45, .86, .955, 1];
    m.loft(S.map(s => X.map(k => { const e = Math.abs(k); return [k * (s.w - .0046), s.y + s.th + (e > .99 ? 0 : e > .94 ? .0009 : .0013 + (1 - k * k) * .0012), s.z]; })), false, (a, b) => [TS[Math.round(a * N)] * .992 + .004, X[Math.round(b * 8)] * .5 + .5]);
    const T = S[N - 1], B = S[1]; m.color(0xbfc4ca).set(.25, 1, 0, 10);                                    // 板头板尾的金属护片
    m.loft(S.filter(s => s.t < .02).map(s => X.map(k => [k * (s.w + .0004), s.y + s.th + .0024 - k * k * .001, s.z])), false); m.tube(Array.from({ length: 13 }, (_, k) => { const a = k / 12 * 6.283; return [Math.cos(a) * .006, T.y + T.th + .002, T.z + .022 + Math.sin(a) * .006]; }), .0013, 6, { open: true });
    // 固定器：前片两枚针臂和拨杆，后片转塔、双叉、垫高器和止滑器
    const y = .0148, acc = [0x9a9a98, 0xb4532a, 0xff7a2f, 0xe2462f, 0xe9b44c, 0x58c9c4, 0xd9e04a, 0xd98a5a][tier], dark = 0x17191c, steel = 0xd5d8dc;
    const screw = (x, z, q) => { m.color(0x9aa0a6).set(.25, 1, 0, 10).tube([[x, q, z], [x, q + .0022, z]], t => t > .9 ? .0034 : .0042, 10); m.color(0x0d0e10).set(.8, 0, 0, 0).box([x, q + .0023, z], [.0045, .0006, .0011], 0).box([x, q + .0023, z], [.0011, .0006, .0045], 0); };
    m.color(dark).set(.38, 0, 0, 16).box([0, y + .005, -.172], [.060, .010, .112], .003); m.color(0x2a2d33).box([0, y + .012, -.158], [.040, .008, .062], .003);
    for (const [x, z] of [[-.021, -.122], [.021, -.122], [-.021, -.219], [.021, -.219]]) screw(x, z, y + .010);
    for (const k of [-1, 1]) { m.color(acc).set(.30, 1, 0, 10).loft([[0, .013, .016], [.012, .012, .015], [.026, .010, .013], [.036, .008, .010], [.041, .005, .006]].map(([h, a, b]) => Array.from({ length: 12 }, (_, i) => { const q = -i / 12 * 6.283; return [k * (.034 - h * .10) + Math.cos(q) * a * .55, y + .011 + h, -.158 + Math.sin(q) * b]; })), true); m.color(steel).set(.14, 1, 0, 10).tube([[k * .033, y + .040, -.158], [k * .019, y + .040, -.158], [k * .0165, y + .040, -.158]], t => t > .9 ? .0018 : .0034, 10); m.color(0x2a2d33).set(.4, 0, 0, 16).tube([[k * .038, y + .018, -.140], [k * .038, y + .018, -.176]], .0046, 8); }
    m.color(acc).set(.28, 1, 0, 10).tube([[0, y + .014, -.205], [0, y + .022, -.232], [0, y + .036, -.262]], t => [lerp(.014, .009, t), .0034], 12); m.color(steel).set(.2, 1, 0, 10).tube([[-.030, y + .013, -.206], [.030, y + .013, -.206]], .003, 8);
    m.color(dark).set(.38, 0, 0, 16).box([0, y + .005, .172], [.056, .010, .150], .003); for (const [x, z] of [[-.02, .112], [.02, .112], [-.02, .232], [.02, .232]]) screw(x, z, y + .010);
    m.color(acc).set(.28, 1, 0, 10).tube([[0, y + .010, .172], [0, y + .018, .172], [0, y + .020, .172], [0, y + .050, .172], [0, y + .056, .172]], t => [.027, .027, .0225, .0215, .018][Math.round(t * 4)], 22); m.color(0x24272c).set(.36, 0, 0, 16).box([0, y + .062, .170], [.040, .016, .058], .005); m.color(acc).set(.3, 1, 0, 10).box([0, y + .074, .182], [.034, .006, .034], .002).box([0, y + .080, .192], [.030, .005, .024], .002);
    m.color(steel).set(.12, 1, 0, 10); for (const k of [-1, 1]) m.tube([[k * .0085, y + .050, .162], [k * .0085, y + .050, .126]], .0036, 8);
    for (const k of [-1, 1]) m.color(0x9aa0a6).set(.24, 1, 0, 10).tube([[k * .030, y + .006, .118], [k * .056, y + .006, .126], [k * .061, y + .018, .190], [k * .061, y + .034, .240]], .0032, 8).color(dark).set(.7, 0, 0, 13).tube([[k * .061, y + .034, .236], [k * .061, y + .040, .262]], [.0075, .006], 10);
    for (const k of [-1, 1]) m.color(0x2a2d33).set(.34, 0, 0, 16).box([k * .024, y + .010, -.06], [.006, .012, .10], .002);   // 冰爪插槽
  }
  // ---------- 雪靴和裤腿 ----------
  const foot = (z, w, h, b) => { const r = []; for (let k = 0; k < 22; k++) { const a = k / 22 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); r.push([Math.sign(c) * Math.pow(Math.abs(c), .70) * w, Math.max(b, b + h * .42 + s * h * .58), z]); } return r; };
  const smoothRings = (K, n) => { const o = []; for (let i = 0; i <= n; i++) { const u = i / n * (K.length - 1), a = Math.min(K.length - 2, Math.floor(u)), t = u - a, e = t * t * (3 - 2 * t); o.push(foot(...[0, 1, 2, 3].map(k => lerp(K[a][k], K[a + 1][k], k ? e : t)))); } return o; };
  // 高山靴：分体鞋底带齿、橡胶护边、鞋头、鞋身；kind 0 = 八千米双层靴（自带雪套和冰爪），1 = 系带皮靴。原点在脚底，脚尖朝 −Z
  function alpine(m, kind, c) {
    const Z = kind ? .92 : 1, K = [[-.170, .006, .014, .034], [-.166, .024, .044, .026], [-.156, .038, .066, .024], [-.135, .049, .086, .023], [-.095, .056, .098, .023], [-.045, .056, .120, .023], [.010, .050, .150, .023], [.060, .047, .168, .023], [.105, .046, .150, .023], [.128, .036, .110, .025], [.138, .010, .040, .034]].map(q => [q[0] * Z, q[1], q[2], q[3]]);
    const up = smoothRings(K, 30), sole = (z0, z1, w, y0, y1) => m.loft(Array.from({ length: 9 }, (_, k) => { const z = lerp(z0, z1, k / 8), e = Math.sqrt(Math.max(.06, 1 - Math.pow(Math.abs(k / 4 - 1), 5))) * w; return [[e, y0, z], [e * 1.03, y1, z], [-e * 1.03, y1, z], [-e, y0, z]]; }), true, () => [0, 0]);
    m.color(0x131417).set(.86, 0, 0, 13); sole(-.172 * Z, -.020, .056, .008, .032); sole(.020, .142 * Z, .049, .008, .032); m.box([0, .027, 0], [.078, .012, .07], .003); for (let k = 0; k < 10; k++) { if (k === 5) continue; const z = lerp(-.150, .124, k / 9) * Z; for (const q of [-1, 1]) m.box([q * .036, .005, z], [.028, .011, .016], .002); }
    m.color(kind ? 0x6b4a2c : V.mul(hex(c), .9)).set(.5, 0, 0, 16); sole(-.171 * Z, .141 * Z, .0585, .030, .040);
    if (kind) {
      m.color(c).set(.56, 0, 0, 8).loft(up, true, (a, b) => [a * .5, b * .4]); m.tube([[0, .10, .052], [0, .135, .050], [0, .175, .046], [0, .205, .044]], t => [lerp(.052, .061, t), lerp(.068, .074, t)], 22, { up: [0, 0, -1], uv: (a, b) => [b * .4, a * .12] });
      m.color(0x2a1c12).set(.7, 0, 0, 13).tube([[0, .196, .045], [0, .222, .044]], [.0665, .080], 22, { up: [0, 0, -1], uv: (a, b) => [a * .02, b * .4] });
      m.color(0xb5342a).set(.8, 1, 0, 13); for (let k = 0; k < 6; k++) { const t = k / 5, y = lerp(.118, .196, Math.pow(t, .8)), z = lerp(-.078, -.026, Math.min(1, t * 1.5)), w = .026; for (const q of [-1, 1]) m.tube([[-w * q, y, z + .012], [0, y + .010, z - .003], [w * q, y + .012, z + .012]], .0026, 6); }
      m.color(0xc9a34a).set(.22, 1, 0, 10); for (let k = 0; k < 6; k++) { const t = k / 5, y = lerp(.120, .200, Math.pow(t, .8)), z = lerp(-.070, -.016, Math.min(1, t * 1.5)); for (const q of [-1, 1]) m.ball([q * .029, y, z], .0042, 7, 5); }
      m.color(0x17120e).set(.8, 0, 0, 13).loft(smoothRings(K.slice(0, 5).map(q => [q[0] * 1.012, q[1] + .0022, q[2] * .56, q[3]]), 12), true); return;
    }
    m.color(0x17191d).set(.62, 0, 0, 13).loft(smoothRings(K.map(q => [q[0] * 1.012, q[1] + .003, q[2] * .50 + .004, q[3]]), 30), true); m.color(c).set(.42, 0, 0, 7).loft(up, true, (a, b) => [a * .6, b * 2]);
    const g = t => 1 + .045 * Math.sin(t * 31 + 1) * (1 - t * .6); m.tube(Array.from({ length: 26 }, (_, k) => { const t = k / 25; return [0, lerp(.09, .335, t), lerp(.048, .026, t)]; }), (t, a) => { const w = g(t) * (1 + .02 * Math.sin(a * 3 + t * 9)); return [lerp(.055, .080, t) * w, lerp(.076, .086, t) * w]; }, 26, { up: [0, 0, -1], uv: (a, b) => [b * .5, a * 2.4] });
    m.color(0x17191d).set(.7, 1, 0, 13).tube(Array.from({ length: 16 }, (_, k) => { const t = k / 15; return [lerp(.012, .034, t), lerp(.125, .325, t), lerp(-.046, -.054, t)]; }), [.0035, .011], 8, { up: [1, 0, 0], uv: (a, b) => [b * .03, a * .2] }).tube([[0, .312, .028], [0, .338, .026]], [.0835, .0905], 26, { up: [0, 0, -1], uv: (a, b) => [a * .02, b * .5] }).tube([[0, .150, .043], [0, .168, .042]], [.0655, .0850], 26, { up: [0, 0, -1], uv: (a, b) => [a * .02, b * .5] });
    m.color(0xc9ced4).set(.2, 1, 0, 10).box([.060, .159, -.012], [.012, .022, .026], .002);
    m.color(0xd98a2a).set(.3, 1, 0, 10); for (const q of [-1, 1]) { m.box([q * .040, .001, -.085], [.010, .005, .150], .001).box([q * .036, .001, .085], [.010, .005, .095], .001); for (const z of [-.150, -.095, -.035, .055, .118]) m.tube([[q * .046, .004, z], [q * .049, -.016, z], [q * .050, -.034, z]], t => lerp(.0085, .0012, t), 5); m.tube([[q * .022, .004, -.150], [q * .023, .002, -.188], [q * .024, -.008, -.206]], t => lerp(.0080, .0016, t), 5); } m.box([0, .001, 0], [.020, .004, .12], .001);
    m.color(0x23262b).set(.7, 1, 0, 13).tube([[-.060, .034, -.060], [-.048, .098, -.064], [0, .124, -.066], [.048, .098, -.064], [.060, .034, -.060]], [.0028, .009], 8, { uv: (a, b) => [b * .02, a * .25] });
  }
  function boot(m, tier, legColor, high) {
    const shell = [0x5a5f66, 0xd8d4c8, 0x1d2026, 0xe9ecef, 0x15171b, 0x1b5a63, 0xe4e6e2, 0x1c2350][tier], acc = [0x2c3036, 0x1f5d6b, 0xff7a2f, 0xe2462f, 0xe9b44c, 0x58c9c4, 0xd9e04a, 0xd98a5a][tier], liner = 0x17191d, y = .062, carbon = tier === 2 || tier >= 4;
    m.color(0x101113).set(.85, 0, 0, 13); m.loft([[-.155, .03], [-.13, .044], [-.05, .05], [.05, .04], [.13, .043], [.165, .034]].map(([z, w]) => [[w, y - .028, z], [w, y - .002, z], [-w, y - .002, z], [-w, y - .028, z]]), true, () => [0, 0]);
    for (let k = 0; k < 9; k++) for (const s of [-1, 1]) m.box([s * .021, y - .031, -.140 + k * .036], [.030, .009, .018], .003);
    m.color(shell).set(.26, 0, 0, 16); m.loft(smoothRings([[-.166, .004, .010, y + .010], [-.163, .018, .034, y + .002], [-.156, .031, .054, y - .002], [-.142, .041, .070, y - .004], [-.12, .048, .084, y - .004], [-.05, .052, .112, y - .004], [.02, .047, .15, y - .004], [.09, .047, .155, y - .004], [.14, .043, .12, y - .004], [.162, .02, .06, y]], 34), true);
    m.color(acc).set(.3, 0, 0, 16); m.loft([-.1205, -.1195, -.1125, -.1115].map((z, i) => foot(z, [.0478, .0494, .0504, .0494][i], [.0838, .0856, .0890, .0875][i], y - .003)), true);   // 鞋头护边
    const cuff = [0x3b4047, 0x2a6a78, 0x2a2e36, 0x23272e, 0x1b1d22, 0x14333a, 0x24272c, 0x12152c][tier];
    m.color(shell).set(.26, 0, 0, 16).tube([[0, .13, .064], [0, .16, .061], [0, .19, .057]], (t, a) => [.0565, .0735], 30, { up: [0, 0, -1] });
    m.color(cuff).set(.30, 0, 0, carbon ? 9 : 16).tube([[0, .166, .0612], [0, .168, .0610], [0, .2, .056], [0, .235, .047], [0, .27, .036], [0, .305, .024], [0, .335, .014]], (t, a) => { const e = (1 + .024 * Math.pow(Math.max(0, Math.sin(a)), 6)) * (t < .1 ? .97 : 1.045); return [lerp(.059, .066, t) * e, lerp(.077, .08, t) * e]; }, 30, { up: [0, 0, -1], uv: (a, b) => [b * .44, a * .19] });
    m.color(0x0c0d0f).set(.8, 0, 0, 0).tube([[0, .160, .0615], [0, .166, .0612]], [.0598, .0768], 30, { up: [0, 0, -1], open: true });                                     // 两截之间的缝
    for (const s of [-1, 1]) { m.color(0xc9ced4).set(.18, 1, 0, 10).ball([s * .0605, .188, .064], [.0035, .0085, .0085], 14, 8).color(0x15171b).set(.4, 0, 0, 16).box([s * .0636, .188, .064], [.0012, .010, .0022], 0);   // 踝部铆钉
      m.color(acc).set(.30, 0, 0, 16).tube(spline([[s * .0500, .100, .115], [s * .0535, .098, .060], [s * .0560, .092, .0], [s * .0560, .084, -.060], [s * .0525, .078, -.105]], 5), [.0022, .0042], 7, { up: [1, 0, 0] }); }                                                                                             // 侧面压条
    m.color(0x15171b).set(.6, 0, 0, 13).box([0, y - .008, -.165], [.066, .022, .024], .004).box([0, y - .008, .158], [.060, .024, .020], .004); m.color(0xc9ced4).set(.2, 1, 0, 10); for (const s of [-1, 1]) m.ball([s * .034, y - .004, -.158], [.003, .0055, .0055], 10, 7);        // 前后靴舌和低技术接口
    if (high !== 0) m.color(liner).set(.9, 0, 0, 13).tube([[0, .325, .018], [0, .352, .008], [0, .360, .005]], [.0665, .0805], 24, { up: [0, 0, -1] });
    if (high !== 0) m.color(acc).set(.7, 1, 0, 13).tube([[0, .292, .029], [0, .325, .017]], [.0735, .0885], 26, { up: [0, 0, -1], open: true, uv: (a, b) => [a * .034, b * .48] });                        // 魔术贴束带
    for (const [q, z, w, tl] of [[.118, -.075, .056, .02], [.155, -.035, .054, .01], [.225, -.024, .066, -.02], [.278, -.042, .070, -.03]]) { if (high === 0 && q > .2) continue; // 铝合金扣：扣体、齿条、钢丝圈
      m.color(0x8c9198).set(.3, 1, 0, 10); m.with(p => [p[0] + w * .86, p[1] + q, p[2] + z], () => { m.box([0, 0, 0], [.012, .017, .024], .003); m.color(acc).set(.26, 1, 0, 10).box([-.012, .006, -.008], [.030, .0055, .015], .002); });
      m.color(0xc9ced4).set(.16, 1, 0, 10).tube([[w * .72, q + .003, z - .014], [w * .30, q + .010 + tl * .2, z - .032], [-w * .35, q + .010, z - .032], [-w * .82, q + .003, z - .012]], .0019, 7).tube([[w * .72, q - .004, z - .012], [w * .30, q + .002, z - .030], [-w * .35, q + .002, z - .030], [-w * .82, q - .003, z - .010]], .0019, 7);
      m.color(0x24272c).set(.35, 0, 0, 16); for (let k = 0; k < 4; k++) m.box([-w * .84 + k * .0005, q, z - .012 + k * .006], [.008, .013, .0035], .001); }
    m.color(acc).set(.28, 1, 0, 10).box([0, .185, .134], [.018, .055, .010], .003); m.color(0xc9ced4).set(.16, 1, 0, 10).tube([[-.012, .165, .132], [.012, .165, .132]], .003, 8);          // 步行/滑行拨杆
    if (high === 0) return; const top = high || .5, P = []; for (let i = 0; i <= 60; i++) { const t = i / 60; P.push([0, lerp(.29, top, t), lerp(.030, -.09 * (top / .5), t)]); }   // 羽绒裤腿：一节一节鼓起来
    const F = top > .6 ? 8 : 4; m.color(legColor).set(.4, 0, 0, 7).tube(P, t => { const b = lerp(.086, .106, t) * (.90 + .13 * Math.pow(Math.abs(Math.sin(t * Math.PI * F)), .40)) * Math.sqrt(1 - Math.pow(Math.max(0, (t - .84) / .16), 2) * .9998); return [b, b * 1.04]; }, 30, { up: [0, 0, -1], uv: (a, b) => [b * .6, a * F] });
    m.color(0x15171b).set(.75, 1, 0, 13).tube([[0, .285, .031], [0, .305, .024]], [.084, .090], 28, { up: [0, 0, -1], uv: (a, b) => [a * .02, b * .5] });
  }
  // ---------- 雪杖：原点在握把中部 ----------
  function pole(m, tier) {
    const c = [0x8f959c, 0x3d6f86, 0x24272c, 0x17191d, 0x101216, 0x16333a, 0x2a2d32, 0x14183a][tier], a = [0xb23a30, 0xe8e2d2, 0xff7a2f, 0xe2462f, 0xe9b44c, 0x58c9c4, 0xd9e04a, 0xd98a5a][tier], metal = tier < 2, L = 1.08, uv = r => (s, b) => [s * L, b * r * 6.283];
    const G = [[.0945, .0135], [.088, .0205], [.074, .0205], [.060, .0172], [.040, .0180], [.022, .0168], [.004, .0180], [-.014, .0168], [-.032, .0178], [-.050, .0168], [-.070, .0178], [-.084, .0205], [-.092, .0190], [-.100, .0160], [-.210, .0150], [-.216, .0120]];
    m.color(0x1a1b1f).set(.88, 0, 0, 13).tube(G.map(q => [0, q[0], 0]), t => { const r = G[Math.round(t * (G.length - 1))][1]; return [r, r * 1.14]; }, 22, { uv: () => [0, 0] });          // 发泡握把，指槽
    m.color(0x0d0e10); for (let k = 0; k < 5; k++) m.tube([[0, -.118 - k * .018, 0], [0, -.121 - k * .018, 0]], [.0158, .0180], 20, { open: true, uv: () => [0, 0] });
    m.color(a).set(.28, 0, 0, 16).tube([[0, .093, 0], [0, .099, 0], [0, .1025, 0]], t => [.0182, .0185, .0130][Math.round(t * 2)], 22);
    m.color(0x24272c).set(.8, 1, 0, 13); { const Q = [[.010, .086, .014], [.028, .070, .032], [.041, .030, .042], [.044, -.02, .044], [.036, -.066, .038], [.016, -.088, .022], [.002, -.060, .019], [0, .0, .0195], [.004, .066, .016]], W = []; for (let i = 0; i < Q.length - 1; i++) for (let k = 0; k < 5; k++) { const t = k / 5; W.push(V.mix(Q[i], Q[i + 1], t)); } W.push(Q[Q.length - 1]); const A = W.map(p => [[p[0], p[1], p[2] - .0085], [p[0], p[1], p[2] + .0085]]), B2 = W.map(p => [[p[0] + .0016, p[1], p[2] + .0085], [p[0] + .0016, p[1], p[2] - .0085]]), u = (s, b) => [.02 + b * .017, s * .42 + .01]; m.loft(A, false, u).loft(B2, false, u); }
    m.color(a).set(.4, 0, 0, 16).box([.0445, -.02, .044], [.003, .020, .019], .001);
    if (metal) m.color(c).set(.26, 1, 0, 10); else m.color(c).set(.3, 0, 0, 9);
    m.tube([[0, -.2, 0], [0, -.34, 0], [0, -L + .32, 0]], .0082, 20, { uv: uv(.0082) }); m.tube([[0, -L + .34, 0], [0, -L + .2, 0], [0, -L, 0]], .0066, 18, { uv: uv(.0066) });
    m.color(a).set(.3, 0, 0, 16).tube([[0, -.335, 0], [0, -.40, 0]], .0085, 20, { open: true }).tube([[0, -.412, 0], [0, -.417, 0]], .0085, 20, { open: true }).tube([[0, -.44, 0], [0, -.448, 0]], .0085, 20, { open: true });
    m.color(0xe8e8e4).set(.5, 0, 0, 0); for (let k = 0; k < 7; k++) m.box([.0068, -L + .10 + k * .024, 0], [.0008, .0016, k % 2 ? .004 : .0075], 0);                                     // 下节长度刻度
    if (tier >= 1) { m.color(0x202328).set(.34, 0, 0, 16).tube([[0, -L + .305, 0], [0, -L + .312, 0], [0, -L + .355, 0], [0, -L + .362, 0]], t => [.0105, .0135, .0135, .0105][Math.round(t * 3)], 18); m.color(a).set(.28, 1, 0, 10).box([.0165, -L + .334, 0], [.0055, .042, .013], .0018); m.color(0xc9ced4).set(.18, 1, 0, 10).tube([[.013, -L + .318, -.009], [.013, -L + .318, .009]], .0022, 8); }
    m.color(0x1c1e22).set(.5, 0, 0, 16).tube([[0, -L + .026, 0], [0, -L + .032, 0], [0, -L + .056, 0], [0, -L + .066, 0]], t => [.0085, .0125, .0118, .0075][Math.round(t * 3)], 16); const r = tier >= 4 ? .058 : .049, ring = []; for (let k = 0; k <= 36; k++) { const q = k / 36 * 6.283; ring.push([Math.cos(q) * r, -L + .040 - .004 * Math.cos(q * 3), Math.sin(q) * r]); }
    m.tube(ring, [.0050, .0028], 8, { open: true }); m.color(a).tube(ring.map(q => [q[0] * .93, q[1] + .001, q[2] * .93]), .0014, 5, { open: true }).color(0x1c1e22); for (let k = 0; k < 6; k++) { const q = k / 6 * 6.283; m.tube([[Math.cos(q) * .01, -L + .046, Math.sin(q) * .01], [Math.cos(q) * r * .6, -L + .043, Math.sin(q) * r * .6], [Math.cos(q) * r, -L + .040, Math.sin(q) * r]], t => [lerp(.0065, .0035, t), .0022], 8); }
    m.color(0xcfd3d8).set(.14, 1, 0, 10).tube([[0, -L + .028, 0], [0, -L - .016, 0], [0, -L - .035, 0], [0, -L - .050, 0]], t => [.0060, .0052, .0040, .0011][Math.round(t * 3)], 14, { uv: uv(.005) });
  }
  // ---------- 手套：掌面和手指是山羊皮，手背是软壳，指节有护壳；握着原点处的雪杖，s=-1 时镜像成左手 ----------
  const spline = (P, n) => { const o = []; for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; o.push([0, 1, 2].map(e => .5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t * t * t))); } o.push(P[P.length - 1]); return o; };
  function hand(m, s, tier) {
    const G = GLOVE[0][tier], A = GLOVE[1][tier], B = GLOVE[2][tier];
    const M = p => [p[0] * s, p[1], p[2]], go = fn => m.with(M, () => { const k = m.i.length; fn(); if (s < 0) for (let q = k; q < m.i.length; q += 3) { const t = m.i[q]; m.i[q] = m.i[q + 1]; m.i[q + 1] = t; } });
    go(() => {
      [.041, .0145, -.012, -.038].forEach((y, i) => { // 手指：三节，节间有折痕，侧面一道缝线
        const w = [.0168, .0178, .0172, .0154][i], k = [0, .004, .001, -.005][i], P = spline([[.052, y, .012], [.046, y + .001, -.03 - k], [.018, y, -.046 - k], [-.017, y - .002, -.036], [-.034, y - .004, -.008], [-.022, y - .005, .016]], 7), n = P.length - 1;
        m.color(G).set(.74, 0, 0, 8).tube(P, t => { const j = t * 3; return w * (1 - .15 * t) * (1 + .055 * Math.cos((j - .5) * 6.283)) * (t > .97 ? .45 : t > .93 ? .80 : 1); }, 18, { uv: (a, b) => [a * 2.94 + .02, b] });
        if (tier >= 1) { const q = P[Math.round(n * .27)]; m.color(tier >= 4 ? 0x2a2c31 : tier === 1 ? 0x2b3a3f : A).set(.5, 0, 0, tier >= 3 ? 9 : 16).with(p => V.add(p, [q[0] + .008, q[1], q[2] - w * .52]), () => m.ball([0, 0, 0], [.0155, .0122, .0095], 14, 9)); }
      });
      m.color(G).set(.74, 0, 0, 8).tube(spline([[.045, .02, .045], [.030, .052, .034], [.004, .066, .010], [-.022, .058, -.010], [-.034, .046, -.022]], 7), t => .0200 * (1 - .20 * t) * (1 + .05 * Math.cos((t * 2 - .4) * 6.283)) * (t > .97 ? .45 : t > .93 ? .82 : 1), 18, { uv: (a, b) => [a * 1.94 + 1.0, b] });
      m.color(B).set(.4, 0, 0, 7).tube(spline([[.049, .0, -.020], [.056, -.001, .0], [.057, -.002, .02], [.057, -.004, .06], [.055, -.011, .1]], 6), t => [lerp(.0245, .033, t) * (1 + .03 * Math.sin(t * 15)), lerp(.052, .042, t)], 26, { up: [0, 1, 0], uv: (a, b) => [b * .24, a * 2] });   // 手背软壳
      m.color(G).set(.74, 0, 0, 8).tube(spline([[.033, .012, .000], [.030, .006, .030], [.034, .0, .070]], 7), t => [lerp(.010, .014, t), lerp(.040, .034, t)], 18, { up: [0, 1, 0], uv: () => [.001, 0] });                                                                            // 掌面
      m.color(A).set(.35, 0, 0, tier >= 3 ? 9 : 16).tube(spline([[.0775, .022, -.006], [.0845, .020, .018], [.0855, .014, .052]], 6), t => [.0042, .0135 * (1 - .5 * Math.pow(Math.abs(t * 2 - 1), 3))], 14, { up: [0, 1, 0], uv: (a, b) => [a * .06, b * .05] });
      m.color(B).set(.4, 0, 0, 7).tube(spline([[.055, -.010, .088], [.056, -.014, .108], [.0565, -.019, .126], [.058, -.027, .150], [.062, -.040, .180], [.064, -.045, .190]], 6), t => { const q = (t > .30 && t < .42) ? .90 : 1; return [lerp(.040, .063, t) * q * (t > .97 ? .93 : 1), lerp(.044, .064, t) * q * (t > .97 ? .93 : 1)]; }, 30, { uv: (a, b) => [b * .36, a * 3] });    // 护腕
      m.color(0x15171b).set(.8, 1, 0, 13).tube([[.0555, -.0135, .112], [.0562, -.0165, .1185], [.057, -.0195, .125]], [.0455, .0495], 28, { uv: (a, b) => [a * .017, b * .3] });
      m.color(A).set(.8, 1, 0, 13).tube(spline([[.094, .010, .112], [.1035, -.012, .118], [.0985, -.040, .123]], 5), [.0022, .0090], 8, { up: [0, 0, 1], uv: (a, b) => [b * .02, a * .07] }); m.color(0x9aa0a6).set(.2, 1, 0, 10).box([.1025, -.004, .1165], [.005, .013, .021], .0015);
      m.color(0x101114).set(.95, 0, 0, 13).tube([[.0635, -.044, .187], [.0645, -.0465, .194]], [.0615, .0625], 26, { uv: () => [0, 0] });
    });
  }
  // 一段羽绒袖管：从原点沿 +Y 长 1，半径 1。绗缝把它勒成一节一节，绒撑起来的地方不平
  function limb(m, c, folds, r0, r1, seed) {
    m.color(c).set(.4, 0, 0, 7); const n = folds * 13, P = []; for (let i = 0; i <= n; i++) P.push([0, i / n, 0]); const z = seed || 0;
    return m.tube(P, (t, a) => { const f = t * folds, b = Math.pow(Math.abs(Math.sin(f * Math.PI)), .42), q = lerp(r0, r1, t) * (.885 + .125 * b + b * .05 * noise(Math.cos(a) * 1.7 + Math.floor(f) * 3.1 + z, Math.sin(a) * 1.7 + f * .6)) * Math.sqrt(1 - Math.pow(Math.max(0, 1 - Math.min(t, 1 - t) / .075), 2) * .9999); return [q, q]; }, 32, { up: [0, 0, -1], uv: (a, b) => [b * .46, a * folds] });
  }
  // ---------- 头盔、雪镜、头灯、氧气面罩 ----------
  // 头灯：八档八个样子。坐标是头盔的，装在额头正前方
  function headlamp(m, tier) {
    const acc = [0x8c8f92, 0xe8e2d2, 0xff7a2f, 0xe2462f, 0xe9b44c, 0x58c9c4, 0xd9e04a, 0x6fa8ff][tier], Y = .068, Z = -.150, box = (w, h, d, x, y, z) => m.color([0x3a3e45, 0x24272c, 0x1a1c20, 0x1a1c20, 0x15171a, 0x15171a, 0x202329, 0x101216][tier]).set(.32, 0, 0, 16).box([x || 0, Y + (y || 0), Z + (z || 0)], [w, h, d], Math.min(w, h, d) * .30);
    const eye = (x, y, z, r, c) => { m.color(0xc9ced4).set(.12, 1, 0, 10).tube([[x, Y + y, Z + z - .009], [x, Y + y, Z + z - .015]], [r * 1.24, r * 1.24], 22); m.color(c || [1, .95, .85], 1).set(.1, 0, 0, 0).ball([x, Y + y, Z + z - .0150], [r, r, r * .38], 16, 8); };
    m.color(0x15171b).set(.8, 1, 0, 13).tube([[0, .030, -.146], [0, .060, -.139], [0, .096, -.120]], [.0016, .0105], 8, { up: [1, 0, 0], uv: (a, b) => [b * .02, a * .07] });
    if (tier === 0) { box(.040, .034, .024); eye(0, 0, -.001, .0098); }
    else if (tier === 1) { box(.050, .034, .025); eye(-.011, 0, -.001, .0092); eye(.0125, 0, -.001, .0066); m.color(acc).box([0, Y + .0185, Z], [.026, .004, .016], .001); }
    else if (tier === 2) { box(.054, .038, .026); eye(-.011, 0, -.002, .0108); eye(.0135, 0, -.002, .0072); m.color(acc).box([0, Y + .020, Z], [.030, .006, .018], .002); }
    else if (tier === 3) { box(.072, .034, .024); for (const x of [-.022, 0, .022]) eye(x, 0, -.001, .0088); m.color(acc).box([-.0365, Y, Z], [.003, .024, .016], .001).box([.0365, Y, Z], [.003, .024, .016], .001); }
    else if (tier === 4) { m.color(0x15171a).set(.32, 0, 0, 16).tube([[0, Y, Z + .012], [0, Y, Z - .004], [0, Y, Z - .013]], t => [.0245, .0275, .0285][Math.round(t * 2)], 30); m.color(acc).set(.24, 1, 0, 10).tube([[0, Y, Z - .0125], [0, Y, Z - .0165]], .0290, 30, { open: true }); eye(0, 0, -.004, .0215); }
    else if (tier === 5) { box(.076, .038, .026); eye(-.019, 0, -.002, .0142); eye(.019, 0, -.002, .0142, [.90, .96, 1]); m.color(acc).box([0, Y + .0205, Z], [.044, .004, .018], .001); }
    else if (tier === 6) { box(.090, .026, .024); m.color([1, .97, .90], 1).set(.1, 0, 0, 0).box([0, Y, Z - .0125], [.078, .0115, .003], .001); for (let k = -3; k < 4; k++) m.color(0xc9ced4).set(.2, 1, 0, 10).box([k * .0112, Y, Z - .0136], [.0012, .0115, .002], 0); m.color(acc).set(.3, 0, 0, 16).box([0, Y + .0145, Z], [.018, .005, .014], .001); m.color([.1, .9, .5], .8).ball([0, Y + .0150, Z - .0075], .0016, 8, 5); }
    else { box(.062, .044, .028); m.color(acc).set(.22, 1, 0, 10).tube([[-.010, Y, Z - .012], [-.010, Y, Z - .017]], .0195, 28, { open: true }); eye(-.010, 0, -.002, .0150, [.80, .92, 1]); eye(.0185, .008, -.002, .0060); eye(.0185, -.009, -.002, .0060); }
    if (tier >= 3) { m.color(0x15171a).set(.5, 0, 0, 16).box([0, .048, .160], [.060, .036, .022], .006); m.color(acc).box([0, .048, .172], [.034, .008, .002], .001); m.color(0x101114).set(.6, 0, 0, 13).tube(spline([[.028, .050, .158], [.092, .052, .098], [.124, .046, .010], [.098, .054, -.086], [.030, .064, -.140]], 7), .0026, 7); }   // 脑后电池和线
  }
  // worn：穿在人身上时，面罩后面那截短管不画（人身上有整根的）
  function helmet(m, tier, c, lamp, worn) {
    const shell = [0x7c8288, 0x1f5d6b, 0x20242a, 0xe9ecef, 0x14161a, 0x17424a, 0xe6e8e4, 0x171c44][tier], a = [0x40444a, 0xe8e2d2, 0xff7a2f, 0xe2462f, 0xe9b44c, 0x58c9c4, 0xd9e04a, 0xd98a5a][tier], carbon = tier === 2 || tier >= 4;
    m.with(p => V.add(p, c), () => {
      const dome = (k0, k1, g, dy) => { const R = []; for (let j = 0; j <= 18; j++) { const v = lerp(k0, k1, j / 18), ring = []; for (let k = 0; k < 44; k++) { const u = k / 44 * 6.283, f = Math.max(0, -Math.sin(u)), vv = v * (1 - .17 * f * f); ring.push([Math.sin(vv) * Math.cos(u) * (.118 + g), Math.cos(vv) * (.135 + g) + .01 + dy, Math.sin(vv) * Math.sin(u) * (.146 + g)]); } R.push(ring); } return R.map(r => r.slice().reverse()); };
      m.color(shell).set(.24, 0, 0, carbon ? 9 : 16).loft(dome(0, 1.70, 0, 0), true, (p, q) => [q * .8, p * .24]); m.color(0x0f1012).set(.85, 0, 0, 13).loft(dome(1.66, 1.78, .0022, 0), true, () => [0, 0]);                         // 外壳 + 包边
      const dy = (x, z) => Math.sqrt(Math.max(0, 1 - x * x / .0139 - z * z / .0213)) * .135 + .01;
      m.color(a).set(.28, 0, 0, 16); for (const s of [-1, 1]) m.tube(Array.from({ length: 21 }, (_, k) => { const z = lerp(-.088, .110, k / 20), x = s * (.030 + .012 * Math.sin(k / 20 * 3.14)); return [x, dy(x, z) - .0012, z]; }), t => [.0062 * Math.pow(Math.sin(.06 + t * 3.02), .6), .0034], 10, { up: [0, 1, 0] });
      m.color(0x07080a).set(.9, 0, 0, 0); for (const x of [-.066, 0, .066]) for (const z of [-.036, .046]) m.ball([x, dy(x, z) - .0008, z], [.0085, .0042, .025], 14, 6);                                 // 通风口
      m.color(0x1a1c20).set(.8, 1, 0, 13).tube(Array.from({ length: 41 }, (_, k) => { const u = k / 40 * 6.283; return [Math.cos(u) * .1215, .024 + .02 * Math.max(0, Math.sin(u)), Math.sin(u) * .1495]; }), [.0022, .0175], 8, { open: true, uv: (p, q) => [q * .07, p * .85] }); m.color(a).set(.3, 0, 0, 16).box([.1218, .026, .035], [.004, .036, .022], .001).box([-.1218, .026, .035], [.004, .036, .022], .001);
      const face = (gx, gy, dz, n, k) => { const R = []; for (let j = 0; j <= n; j++) { const r = []; for (let i = 0; i <= 30; i++) { const u = lerp(-1.18, 1.18, i / 30), v = lerp(-1, 1, j / n), e = 1 - .20 * Math.pow(Math.abs(v), 3) - .13 * Math.exp(-u * u * 34) * smooth(.1, 1, v); r.push([Math.sin(u) * .100 * e * gx, -.012 - v * .043 * gy * (1 - .25 * Math.pow(Math.abs(u / 1.18), 3)), -.062 - Math.cos(u) * .080 * (1 - .05 * v * v) + dz]); } R.push(r); } return R; };
      const rim = F => [...F[0], ...F.slice(1, -1).map(r => r[30]), ...F[F.length - 1].slice().reverse(), ...F.slice(1, -1).map(r => r[0]).reverse(), F[0][0]];
      m.color(0x0c0d0f).set(.95, 0, 0, 13).loft(face(1.09, 1.19, .016, 8), false, () => [0, 0]).tube(rim(face(1.07, 1.15, .011, 10)), [.0065, .0085], 10, { open: true, uv: () => [0, 0] }); m.color(0x15161a).set(.36, 0, 0, 16).tube(rim(face(1.045, 1.09, .004, 12)), [.0056, .0062], 12, { open: true }); m.color(a).set(.3, 0, 0, 16).tube(rim(face(1.018, 1.035, -.0005, 14)), [.0022, .0024], 8, { open: true }); m.color([.06, .10, .16]).set(.05, 0, 0, 12).loft(face(1.01, 1.02, 0, 16), false);   // 海绵、边框、镀膜镜片
      headlamp(m, lamp || 0);
      m.color(0x202329).set(.6, 0, 0, 13).loft([[-.112, .030, .016], [-.118, .044, .026], [-.128, .057, .033], [-.142, .062, .034], [-.153, .052, .029], [-.158, .030, .018]].map(([z, w, h]) => Array.from({ length: 24 }, (_, k) => { const u = -k / 24 * 6.283; return [Math.cos(u) * w * .85, -.095 + Math.sin(u) * h - .006 * Math.abs(Math.cos(u)), z + .03]; })), true, () => [0, 0]); m.color(0x33373e).set(.35, 0, 0, 16).tube([[0, -.1, -.120], [0, -.1, -.136], [0, -.1, -.140]], t => [.0235, .0225, .016][Math.round(t * 2)], 20); m.color(a).tube([[0, -.1, -.1385], [0, -.1, -.1425]], .008, 14);
      m.color(0x15171a).set(.8, 1, 0, 13); for (const s of [-1, 1]) m.tube(spline([[s * .048, -.088, -.106], [s * .092, -.066, -.052], [s * .116, -.030, .02]], 5), [.0014, .0075], 8, { uv: (p, q) => [q * .03, p * .14] });
      if (!worn) m.color(0x2b2f36).set(.55, 0, 0, 16).tube(spline([[.02, -.115, -.12], [.06, -.17, -.06], [.09, -.2, .06], [.08, -.18, .16]], 26), t => .0125 + .0018 * Math.sin(t * 245), 12);
    });
  }
  // ---------- 氧气瓶 ----------
  function bottle(m, tier, big) {
    const c = [0xb8bcc0, 0x3a6ea5, 0xd9772f, 0x1a1c20, 0x15171b, 0x17424a, 0xdfe2dc, 0x171c44][tier], R = SKI.ATLAS.label, r = .062, h = .40, P = [], T = [10, 16, 16, 9, 9, 9, 16, 9][tier];
    for (let k = 0; k <= 9; k++) { const a = k / 9 * Math.PI / 2; P.push([-Math.cos(a) * r, Math.sin(a) * r]); } for (let k = 1; k < 8; k++) P.push([h * k / 8, r]); for (let k = 0; k <= 9; k++) { const a = k / 9 * Math.PI / 2; P.push([h + Math.sin(a) * r * .9, lerp(.018, r, Math.cos(a))]); }
    m.color(c).set(tier === 0 ? .34 : .28, tier === 0 ? 1 : 0, 0, T).loft(P.map(([y, q]) => Array.from({ length: 34 }, (_, k) => { const a = k / 34 * 6.283; return [Math.cos(a) * q, y + r, Math.sin(a) * q]; })).reverse(), true, (a, b) => [a * .5, b * .39]);
    m.color([1, 1, 1]).set(.42, 0, 0, 1).loft([.1, .22].map(y => Array.from({ length: 21 }, (_, k) => { const a = -.3 + k / 20 * 3.4; return [Math.cos(a) * (r + .0009), y + r, Math.sin(a) * (r + .0009)]; })).reverse(), false, (a, b) => [lerp(R[2], R[0], b), lerp(R[1], R[3], a)]);
    m.color(0x1a1c20).set(.85, 1, 0, 13); for (const y of [.055, .285]) m.tube([[0, y + r, 0], [0, y + .022 + r, 0]], r + .0018, 34, { open: true, uv: (a, b) => [a * .022, b * .4] });
    const y = h + r; m.color(0xc9a34a).set(.22, 1, 0, 10).tube([[0, y + r * .8, 0], [0, y + r * 1.1, 0], [0, y + r * 1.15, 0], [0, y + r * 1.6, 0]], t => [.019, .019, .0145, .0145][Math.round(t * 3)], 18); m.color(0x8c9198).set(.24, 1, 0, 10).box([0, y + r * 1.85, 0], [.040, .034, .034], .005); m.color(0xb23a30).set(.34, 0, 0, 16).tube([[.020, y + r * 1.85, 0], [.026, y + r * 1.85, 0], [.046, y + r * 1.85, 0], [.050, y + r * 1.85, 0]], (t, a) => [.010, .0185, .0185, .014][Math.round(t * 3)] * (1 + .05 * Math.cos(a * 8)), 32);
    m.color(0xc9ced4).set(.16, 1, 0, 10).tube([[0, y + r * 1.85, .017], [0, y + r * 1.85, .031]], .0185, 24); m.color(0xf0f1ee).set(.4, 0, 0, 0).tube([[0, y + r * 1.85, .0312], [0, y + r * 1.85, .0318]], .0162, 24); m.color(0xc8402c).set(.4).box([.004, y + r * 1.85 + .005, .0326], [.0016, .013, .0006], 0);
    if (big) m.color(0x3a3f46).set(.5, 0, 0, 16).tube(spline([[-.02, y + r * 1.85, 0], [-.075, y + r * 1.9, .015], [-.115, h * .86, .05], [-.115, h * .5, .085], [-.10, .3, .1]], 22), t => .0062 + .0007 * Math.sin(t * 300), 9);
  }
  // ---------- 登山者 ----------
  function person(m, o) {
    const suit = o.suit, q = (t, k) => .88 + .14 * Math.pow(Math.abs(Math.sin(t * Math.PI * k)), .42), w = o.wide || .11, lump = (a, t, k, z) => 1 + .045 * noise(Math.cos(a) * 1.9 + Math.floor(t * k) * 2.7 + z, Math.sin(a) * 1.9 + t * k * .7) * Math.abs(Math.sin(t * Math.PI * k));
    const leg = s => { const st = o.step ? s * .11 : 0; const y = o.boot == null ? 0 : .075; return spline([[s * w, .22 + y, st + .02 - y * .16], [s * w, .34 + y * .5, st + .01 - y * .16], [s * w * .98, .47, st * .7 - .06], [s * .1, .62, st * .4 - .02], [s * .09, .80, .03]], 9); }, lr = t => lerp(.082, .118, t) * q(t, 7), tb = t => lerp(.138, .154, t) * q(t, 7), tw = t => lerp(1, .50, Math.pow(Math.max(0, (t - .80) / .20), 1.6)), cz = t => .04 - .07 * t;
    m.color(suit).set(.4, 0, 0, 7);
    for (const s of [-1, 1]) m.tube(leg(s), (t, a) => { const r = lr(t) * lump(a, t, 7, s * 5); return [r, r * 1.05]; }, 24, { uv: (a, b) => [b * .6, a * 7] });
    m.tube(Array.from({ length: 64 }, (_, k) => { const t = k / 63; return [0, lerp(.74, 1.36, t), cz(t)]; }), (t, a) => { const r = tw(t) * lump(a, t, 7, 1); return [lerp(.178, .212, Math.sin(t * 2.2)) * q(t, 7) * r, tb(t) * r]; }, 34, { up: [0, 0, -1], uv: (a, b) => [b * 1.1, a * 7] });
    m.tube(spline([[0, 1.29, -.01], [0, 1.38, .004], [0, 1.47, .012], [0, 1.56, .016], [0, 1.64, .012], [0, 1.70, .004], [0, 1.722, 0]], 5), (t, a) => { const r = [.112, .142, .162, .167, .150, .098, .012], u = t * 6, i = Math.min(5, u | 0), e = lerp(r[i], r[i + 1], u - i) * (1 + .03 * noise(Math.cos(a) * 2 + t * 3, Math.sin(a) * 2)) * (.955 + .055 * Math.pow(Math.abs(Math.sin(t * Math.PI * 4)), .5)); return [e, e * 1.08]; }, 28, { up: [0, 0, -1], uv: (a, b) => [b * .9, a * 4] });
    // 拉链、胸袋、膝盖补强、安全带和主锁
    const front = (t, x) => [x || 0, lerp(.74, 1.36, t), cz(t) - lerp(.138, .154, t) * (.955 + .055 * Math.pow(Math.abs(Math.sin(t * Math.PI * 7)), .6)) * tw(t) * Math.sqrt(Math.max(.05, 1 - Math.pow((x || 0) / .2, 2))) - .006], dk = 0x1b1d22;
    m.color(dk).set(.7, 1, 0, 13).tube(Array.from({ length: 48 }, (_, k) => front(.02 + k / 47 * .93)), [.0032, .013], 8, { up: [1, 0, 0], uv: (a, b) => [b * .03, a * .58] }); m.color(0xc9ced4).set(.2, 1, 0, 10).tube(Array.from({ length: 48 }, (_, k) => V.add(front(.02 + k / 47 * .93), [0, 0, -.0032])), .0021, 6); { const z = front(.80); m.box([0, z[1] - .012, z[2] - .009], [.008, .024, .004], .0015); }
    for (const s of [-1, 1]) { m.color(dk).set(.7, 1, 0, 13).tube([0, 1, 2, 3, 4, 5, 6, 7].map(k => front(.80 - k * .027, s * (.092 + k * .0022))), [.003, .0075], 8, { uv: (a, b) => [b * .02, a * .1] });
      const P = leg(s), n = P.length - 1, at = t => { const u = clamp(t, 0, .9999) * n, i = Math.floor(u); return V.mix(P[i], P[i + 1], u - i); };
      m.color(V.mul(hex(dk), 1.25)).set(.4, 0, 0, 7).loft(Array.from({ length: 21 }, (_, j) => { const v = clamp((j - 1) / 18, 0, 1), t = lerp(.27, .50, v), c = at(t), T = V.norm(V.sub(at(t + .03), at(t - .03))), F = [0, T[2], -T[1]], cut = j === 0 || j === 20, wd = 1.02 * Math.pow(1 - Math.pow(Math.abs(v * 2 - 1), 4), .25) * .55 + .47; return Array.from({ length: 19 }, (_, i) => { const e = clamp((i - 1) / 16, 0, 1), a = lerp(-wd, wd, e), r = lerp(.082, .118, t) * (cut || i === 0 || i === 18 ? .90 : 1.075 + .014 * Math.sin(v * 22 + s) * Math.sin(e * Math.PI)); return V.add(c, V.add([Math.sin(a) * r, 0, 0], V.mul(F, Math.cos(a) * r * 1.05))); }); }), false, (a, b) => [b * .24, .25 + a * .5]);
      const h = P[Math.round(.80 * n)]; m.color(0x2b5f9e).set(.7, 1, 0, 13).tube(Array.from({ length: 31 }, (_, k) => { const a = k / 30 * 6.283, r = .1165; return [h[0] + Math.cos(a) * r, h[1] - .012 * Math.sin(a) + s * Math.cos(a) * .020, h[2] + Math.sin(a) * r * 1.05]; }), [.0036, .017], 8, { open: true, uv: (a, b) => [b * .04, a * .7] }); }
    m.color(0x2b5f9e).set(.7, 1, 0, 13).tube(Array.from({ length: 45 }, (_, k) => { const a = k / 44 * 6.283; return [Math.cos(a) * .199, .858 + .012 * Math.sin(a), cz(.19) + Math.sin(a) * .158]; }), [.0042, .021], 8, { open: true, uv: (a, b) => [b * .05, a * 1.1] });
    { const f = cz(.19) - .162; m.color(0xd9502f).set(.7, 1, 0, 13).tube(spline([[0, .885, f], [.010, .855, f - .016], [0, .815, f - .020], [-.010, .785, f - .012], [0, .765, f + .010]], 4), [.0035, .009], 8, { uv: (a, b) => [b * .02, a * .13] }); m.color(0xc9ced4).set(.18, 1, 0, 10); for (const [x, y] of [[.120, .80], [-.118, .80], [-.140, .805]]) m.tube(Array.from({ length: 23 }, (_, k) => { const a = k / 22 * 6.283; return [x + Math.sin(a) * .004, y + Math.sin(a) * .046 - .004, cz(.19) - .128 + Math.cos(a) * .021 * (1 + .25 * Math.sin(a))]; }), .0046, 8, { open: true }); }
    for (const s of [-1, 1]) {
      const H = o.hands ? o.hands(s) : [s * .27, .92, -.26], E = [s * .38, .98, .04], S = [s * .185, 1.30, .0], st = o.step ? s * .11 : 0;
      const n0 = m.n, mid = t => V.mix(V.mix(S, E, t), V.mix(E, H, t), t); m.color(suit).set(.4, 0, 0, 7); sleeve(m, [[s * .092, 1.282, .002], [s * .192, 1.240, .004], mid(.42), mid(.70), H], 8, .088, .060, s * 9); m.color(dk).set(.7, 1, 0, 13).tube([V.mix(H, E, .24), V.mix(H, E, .14)], [.058, .058], 20, { uv: (a, b) => [b * .36, a * .04] }); m.color(0x1b1d22).set(.6, 0, 0, 8); { const d = V.norm(V.sub(H, E)), G = V.add(H, V.mul(d, .018)); m.tube(spline([V.add(H, V.mul(d, -.03)), G, V.add(G, V.add(V.mul(d, .045), [-s * .008, -.010, 0])), V.add(G, V.add(V.mul(d, .062), [-s * .030, -.042, .006])), V.add(G, V.add(V.mul(d, .030), [-s * .040, -.060, .012]))], 6), t => { const k = pill(t); return [.052 * k, .034 * k]; }, 18, { up: [1, 0, 0], uv: (q, b) => [q * .2, b * .3] }).tube(spline([V.add(G, [-s * .034, .010, .0]), V.add(G, V.add(V.mul(d, .030), [-s * .056, -.002, -.004])), V.add(G, V.add(V.mul(d, .056), [-s * .056, -.020, -.004]))], 5), t => .0185 * pill(t), 12, { uv: (q, b) => [q * .1, b * .1] }); }
      if (o.arm) o.arm.push([n0, m.n]);
      if (!o.noBoots) m.with(p => { const c = Math.cos(.09 * s), q = Math.sin(.09 * s); return [s * w + p[0] * c - p[2] * q, p[1] - (o.boot == null ? 0 : .031), st - .012 + p[2] * c + p[0] * q]; }, () => { if (o.boot == null) alpine(m, 0, o.shoe || 0xd9a51e); else boot(m, o.boot, suit, 0); });
      { const y = o.noBoots ? .232 : o.boot == null ? .250 : .322; m.color(dk).set(.7, 1, 0, 13).tube([[s * w, y - .028, st + .019], [s * w, y, st + .018]], t => t < .5 ? [.0865, .0935] : [.0885, .0955], 26, { up: [0, 0, -1], uv: (a, b) => [a * .028, b * .56] }); }
    }
    m.color(0x23262c).set(.6, 0, 0, 7).box([0, 1.09, .22], [.30, .46, .17], .06); m.color(o.pack || 0x3b4048).box([0, 1.29, .24], [.26, .14, .19], .05);
    m.with(p => [p[0] + .1, p[1] * .9 + .90, p[2] + .33], () => bottle(m, o.o2 === undefined ? 2 : o.o2));
    m.with(p => [p[0] * 1.13, p[1] * 1.13 + 1.575, p[2] * 1.13 - .035], () => helmet(m, o.helmet || 0, [0, 0, 0]));
    if (o.axe) { m.color(0x9aa0a8).set(.26, 1, 0, 10).tube([[.27, .94, -.27], [.29, .30, -.40]], .011, 10).box([.27, .97, -.27], [.02, .022, .22], .006); }
  }

  // ---------- 各种实例化的物件 ----------
  // 从距离场抽表面（surface nets）。先粗算一遍，只在表面附近细算
  function solid(f, lo, hi, n, type, paint, rough, whole, bake) {
    const [nx, ny, nz] = n, d = [0, 1, 2].map(k => (hi[k] - lo[k]) / n[k]), W = nx + 1, H = ny + 1, D = nz + 1, F = new Float32Array(W * H * D), at = new Int32Array(W * H * D).fill(-1), far = 1.9 * Math.max(...d) * 2;
    for (let k = 0; k < D; k++) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const q = (k * H + j) * W + i, c = ((k & ~1) * H + (j & ~1)) * W + (i & ~1), e = ((k & ~3) * H + (j & ~3)) * W + (i & ~3);
      if (e !== q && Math.abs(F[e]) > far * 2.6) { F[q] = F[e]; continue; } if (c !== q && Math.abs(F[c]) > far) { F[q] = F[c]; continue; } F[q] = f(lo[0] + i * d[0], lo[1] + j * d[1], lo[2] + k * d[2]);
    }
    const P = [], I = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const v = [0, 1, 2, 3, 4, 5, 6, 7].map(c => F[((k + (c >> 2)) * H + j + ((c >> 1) & 1)) * W + i + (c & 1)]); let m = 0; for (let c = 0; c < 8; c++) if (v[c] < 0) m |= 1 << c; if (m === 0 || m === 255) continue;
      let x = 0, y = 0, z = 0, t = 0; for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const u = v[a] / (v[a] - v[b]); x += (a & 1) + u * ((b & 1) - (a & 1)); y += ((a >> 1) & 1) + u * (((b >> 1) & 1) - ((a >> 1) & 1)); z += (a >> 2) + u * ((b >> 2) - (a >> 2)); t++; }
      at[(k * H + j) * W + i] = P.length / 3; P.push(lo[0] + (i + x / t) * d[0], lo[1] + (j + y / t) * d[1], lo[2] + (k + z / t) * d[2]);
    }
    const quad = (a, b, c, e, flip) => { if (a < 0 || b < 0 || c < 0 || e < 0) return; flip ? I.push(a, c, b, a, e, c) : I.push(a, b, c, a, c, e); }, ID = (i, j, k) => (k * H + j) * W + i;
    for (let k = 1; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) {
      const q = ID(i, j, k), s = F[q] < 0;
      if (s !== F[q + 1] < 0) quad(at[ID(i, j - 1, k - 1)], at[ID(i, j, k - 1)], at[q], at[ID(i, j - 1, k)], !s);
      if (s !== F[q + W] < 0) quad(at[ID(i - 1, j, k - 1)], at[ID(i - 1, j, k)], at[q], at[ID(i, j, k - 1)], !s);
      if (s !== F[q + W * H] < 0) quad(at[ID(i - 1, j - 1, k)], at[ID(i, j - 1, k)], at[q], at[ID(i - 1, j, k)], !s);
    }
    if (whole) { // 只留最大的一块，去掉塔尖上断开的碎点
      const n = P.length / 3, up = new Int32Array(n).map((_, q) => q), root = q => { while (up[q] !== q) q = up[q] = up[up[q]]; return q; }, cnt = {}; for (let t = 0; t < I.length; t += 3) { const a = root(I[t]); up[root(I[t + 1])] = a; up[root(I[t + 2])] = a; }
      for (const q of I) { const a = root(q); cnt[a] = (cnt[a] || 0) + 1; } const top = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0]; let w = 0; for (let t = 0; t < I.length; t += 3) if (root(I[t]) === top) { I[w++] = I[t]; I[w++] = I[t + 1]; I[w++] = I[t + 2]; } I.length = w;
    }
    const c = P.length / 3, v = new Float32Array(c * STRIDE), N = new Float32Array(c * 3);
    // 在算好的格子里取值：往里走多远才出去（厚薄），往外走有多空（明暗）
    const gx = (x, y, z) => { const a = clamp((x - lo[0]) / d[0], 0, nx - .001), b = clamp((y - lo[1]) / d[1], 0, ny - .001), e = clamp((z - lo[2]) / d[2], 0, nz - .001), i = a | 0, j = b | 0, k = e | 0, u = a - i, t = b - j, w = e - k, q = (k * H + j) * W + i, L = (o) => (F[o] * (1 - u) + F[o + 1] * u) * (1 - t) + (F[o + W] * (1 - u) + F[o + W + 1] * u) * t; return L(q) * (1 - w) + L(q + W * H) * w; };
    const thick = (x, y, z, a, b, e) => { let p = 0, g = -.01; for (const s of [.08, .16, .28, .44, .64, .9]) { const w = gx(x - a * s, y - b * s, z - e * s); if (w > 0) return p + (s - p) * clamp(-g / (w - g), 0, 1); p = s; g = w; } return 1; };
    const open = (x, y, z, a, b, e) => { let o = 0; for (const s of [.14, .34, .7]) o += clamp(gx(x + a * s, y + b * s, z + e * s) / (s * .62), 0, 1); return o / 3; };
    for (let t = 0; t < I.length; t += 3) { const [a, b, e] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[e] - P[a], wy = P[e + 1] - P[a + 1], wz = P[e + 2] - P[a + 2], x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx; for (const q of [a, b, e]) { N[q] += x; N[q + 1] += y; N[q + 2] += z; } }
    for (let q = 0; q < c; q++) { const o = q * STRIDE, l = Math.hypot(N[q * 3], N[q * 3 + 1], N[q * 3 + 2]) || 1; const K = bake ? [thick(P[q * 3], P[q * 3 + 1], P[q * 3 + 2], N[q * 3] / l, N[q * 3 + 1] / l, N[q * 3 + 2] / l), open(P[q * 3], P[q * 3 + 1], P[q * 3 + 2], N[q * 3] / l, N[q * 3 + 1] / l, N[q * 3 + 2] / l), 0] : paint ? paint(P[q * 3], P[q * 3 + 1], P[q * 3 + 2], N[q * 3 + 1] / l) : null; v.set([P[q * 3], P[q * 3 + 1], P[q * 3 + 2], N[q * 3] / l, N[q * 3 + 1] / l, N[q * 3 + 2] / l, 0, 0, K ? K[0] : .6, K ? K[1] : .7, K ? K[2] : .8, K && K[3] || 0, rough || .4, 0, 0, type], o); }
    return { v, i: c > 65535 ? new Uint32Array(I) : new Uint16Array(I), n: I.length };
  }
  const n3 = (x, y, z) => (noise(x, y) + noise(y + 31.7, z) + noise(z + 57.3, x)) * .62;
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
  // 随机平面切出来的一块断体
  function shard(r, c, rad, h, lean, sides) {
    const P = []; for (let i = 0; i < sides; i++) { const a = (i + r() * .85) / sides * 6.283, t = (r() - .42) * .55, e = Math.cos(t); P.push([Math.cos(a) * e, Math.sin(t), Math.sin(a) * e, rad * (.72 + r() * .5)]); }
    for (let i = 0; i < 2; i++) { const a = r() * 6.283, t = .75 + r() * .7, e = Math.cos(t); P.push([Math.cos(a) * e, Math.sin(t), Math.sin(a) * e, h * (.80 + r() * .22) * Math.sin(t)]); }
    return (x, y, z) => { const X = x - c[0] - lean[0] * y, Y = y - c[1], Z = z - c[2] - lean[1] * y; let m = -9; for (const p of P) m = Math.max(m, X * p[0] + Y * p[1] + Z * p[2] - p[3]); return m; };
  }
  function seracF(seed) {
    const r = rng(seed), S = [shard(r, [0, 0, 0], .92, 2.7 + r() * .7, [(r() - .5) * .34, (r() - .5) * .34], 6)], n = 2 + (r() * 3 | 0);
    for (let i = 0; i < n; i++) { const a = r() * 6.283, d = .55 + r() * .5; S.push(shard(r, [Math.cos(a) * d, -.1, Math.sin(a) * d], .34 + r() * .34, .7 + r() * 1.5, [Math.cos(a) * (r() - .35) * .7, Math.sin(a) * (r() - .35) * .7], 5)); }
    const K = Array.from({ length: 3 }, () => { const a = r() * 6.283, t = (r() - .5) * 1.1; return [Math.cos(a) * Math.cos(t), Math.sin(t), Math.sin(a) * Math.cos(t), (r() - .3) * .9, .022 + r() * .04]; }), T = [(r() - .5) * .5, (r() - .5) * .5], q = seed * 3.7, ua = r() * 6.283;
    return (x, y, z) => {
      let f = 9; for (const s of S) f = Math.min(f, s(x, y, z)); if (f > .8) return f;
      const lay = y + x * T[0] + z * T[1], w = n3(x * 1.1 + q, y * .9, z * 1.1);
      f += noise(lay * 2.3 + q, 1.5) * .10 + noise(lay * 7.1, q) * .045 + w * .15 + n3(x * 3.1, y * 2.6 + q, z * 3.1) * .065 + n3(x * 7.3 + q, y * 6.1, z * 7.3) * .026;   // 冰层厚薄不一、被风啃过
      f += .24 * smooth(.95, .15, y) * smooth(-.2, .9, (x * Math.cos(ua) + z * Math.sin(ua)));                                             // 根部一侧被掏空
      for (const k of K) f = Math.max(f, k[4] - Math.abs(x * k[0] + y * k[1] + z * k[2] - k[3] + w * .12) - Math.max(0, .5 - y) * .05);                 // 裂缝
      return f;
    };
  }
  // 绒布冰塔：不是一根根尖锥，是一片连着根的冰帆。每座是几个斜面切出来的，棱是刀口，面往里凹；
  // 都朝太阳那边歪，有的断了尖，脚下是碎冰和一圈鼓起来的老冰
  function spireF(seed, solo) {
    const r = rng(seed), q = seed * 2.3, lz = .10 + r() * .14, T = [];
    // w 是底的半宽，差不多有高的一半；el 把它拉成一面帆；D = 每个面的朝向、远近、往里凹多少
    const add = (x, z, h, w, el) => { const n = 3 + (r() * 2.4 | 0), a0 = r() * 6.283, D = Array.from({ length: n }, (_, i) => { const a = a0 + (i + (r() - .5) * .55) / n * 6.283, c = Math.cos(a), e = Math.sin(a); return [c, e, w * (.62 + r() * .5) * Math.hypot(c * el, e), .94 + r() * .22]; }); T.push({ x, z, h, D, lx: (r() - .5) * .34, lz: lz * (.5 + r()), cut: r() < .30 ? [r() * 6.283, .70 + r() * .2, .3 + r() * .7] : null, R: w * Math.max(1, el) * 1.9 }); };
    if (solo) { add(0, 0, 2.9 + r() * 1.4, .95 + r() * .2, 1 + r() * .35); if (r() < .7) add((r() < .5 ? -1 : 1) * (.5 + r() * .3), (r() - .5) * .6, 1.1 + r() * 1.2, .55 + r() * .2, 1.2); }
    else { const n = 5 + (r() * 3 | 0), pk = (r() - .5) * 1.8; for (let i = 0; i < n; i++) { const x = -2.35 + 4.7 * (i + .5 + (r() - .5) * .7) / n, k = Math.exp(-(x - pk) * (x - pk) / 2.6), h = 1.3 + 3.3 * k * (.62 + r() * .42) + r() * .7; add(x, (r() - .5) * .8, h, .42 + h * (.24 + r() * .10), 1.0 + r() * .9); } for (let i = 0; i < 3; i++) add((r() - .5) * 4.6, (r() < .5 ? -1 : 1) * (.8 + r() * .7), .8 + r() * 1.3, .5 + r() * .35, 1 + r()); }
    const C = Array.from({ length: solo ? 5 : 13 }, () => { const a = r() * 6.283, d = (solo ? 1.0 : 1.6) + r() * (solo ? .4 : 1.0), z = .08 + r() * r() * .24; return [[Math.cos(a) * d * (solo ? 1 : 1.15), -.05 + z * .3, Math.sin(a) * d * .85], z, shard(r, [0, 0, 0], z, z * (.7 + r() * .7), [(r() - .5) * .5, (r() - .5) * .5], 5)]; });
    const ex = solo ? .9 : 4.6, ez = solo ? .8 : 2.4, mh = solo ? .16 : .40;
    return (x, y, z) => {
      let f = 9, tk = 1; const wx = x + noise(y * .9 + q, z * .7) * .16, wz = z + noise(x * .8 - q, y * .8) * .16;
      for (const t of T) {
        if (y > t.h + .3) { f = Math.min(f, Math.max(.4, (y - t.h) * .8)); continue; } const X = wx - t.x - t.lx * y, Z = wz - t.z - t.lz * y, u = clamp(1 - y / t.h, 0, 1.25); if (X * X + Z * Z > (t.R + 1.3) * (t.R + 1.3)) { f = Math.min(f, Math.hypot(X, Z) - t.R); continue; } let m = -9; for (const D of t.D) { const e = (X * D[0] + Z * D[1] - D[2] * Math.pow(u, D[3])) * .88; if (e > m) m = e; }
        m = Math.max(m, (y - t.h) * .5); if (t.cut) m = Math.max(m, (y - t.h * t.cut[1] + (X * Math.cos(t.cut[0]) + Z * Math.sin(t.cut[0])) * t.cut[2]) * .8); if (m < f) tk = u * t.R; f = smin(f, m, .10);
      }
      const g = (y + .10 - mh * Math.exp(-(x * x / ex + z * z / ez)) - noise(x * 1.3 + q, z * 1.5) * .13 + .055 * (x * x / ex + z * z / ez)) * .8; f = smin(f, g, .26);
      if (y < .8) for (const k of C) { const a = x - k[0][0], b = y - k[0][1], c = z - k[0][2]; if (a * a + b * b + c * c < k[1] * k[1] * 7) f = Math.min(f, k[2](a, b, c)); }
      const bx = Math.max(Math.abs(x) - (solo ? 1.55 : 3.22), Math.abs(z - .2) - (solo ? 1.6 : 2.2)) + noise(y * 1.3 + q, x + z) * .10; if (bx > -.4) f = -smin(-f, -bx, .3);   // 不许伸出格子，不然会留下一道直直的切口
      if (f > .42 || f < -.42) return f;
      const A = smooth(-.1, .7, y) * clamp(tk * 1.6, .12, 1), cu = Math.abs(noise(x * 1.7 + z * 1.0 + q, y * 1.25 - z * .8)), cv = Math.abs(noise(x * 3.9 - z * 2.6, y * 2.9 + q + z));
      return f + A * (cu * .17 + cv * .075 - .06) + noise((y + x * .11 - z * .07) * 3.1 + q, .5) * .014 + noise(x * 3.2 + q, z * 3.2 + y * .25) * .045 + n3(x * 6.1, y * 5.3 + q, z * 6.1) * .020;   // 太阳化出来的浅窝、融水冲的竖槽
    };
  }
  const capped = f => (x, y, z) => { const a = f(x, y, z); return y > .3 && a < .5 ? smin(a, f(x, y - .15, z) + .035, .10) : a; };   // 顶上压着一层雪
  function archF(seed) {
    const r = rng(seed), q = seed * 1.3; return (x, y, z) => {
      const X = x + noise(y * .22 + q, 4) * .7, a = Math.atan2(y + 1, X), R = Math.hypot(X / 5.7, (y + 1) / 6.7); let t = 1.15 + .55 * Math.abs(Math.cos(a)) + noise(a * 1.7 + q, 2) * .45;
      let f = Math.max(Math.abs(R - 1) * 5.9 - t, Math.abs(z + noise(a * 1.3, q) * .7) - t * 1.05) + n3(x * .55, y * .5 + q, z * .55) * .55 + n3(x * 1.6, y * 1.4, z * 1.6 + q) * .24 + n3(x * 4, y * 3.4, z * 4) * .08 + noise(y * 1.6 + x * .3, q) * .16;
      if (y > 2.2) { const i = Math.round(x * 1.7), jx = i / 1.7 + noise(i * .77, q) * .2, l = Math.max(0, noise(i * 1.31 + 5, q + 2)) * 2.4, yt = 6.7 * Math.sqrt(Math.max(0, 1 - Math.pow(jx / 5.7, 2))) - 1 - 1.1; const e = yt - y; if (l > .3 && e > -.6 && e < l) f = Math.min(f, Math.hypot(x - jx, z - noise(i * 2.1, 9) * .8) - .16 * (1 - e / l)); }   // 冰柱
      return f;
    };
  }
  // 冰墙：局部 +X 朝外，断面在 -X 一侧。上缘参差，层理一条条凸出来，有竖缝和掏空的檐
  function wallF(seed) {
    const r = rng(seed), q = seed * 1.9, C = Array.from({ length: 4 }, (_, i) => [-5 + i * 3.1 + r() * 1.6, .05 + r() * .16, (r() - .5) * .22]), T = (r() - .5) * .10;
    return (x, y, z) => {
      const top = 14.5 + noise(z * .31 + q, 2) * 4.2 + noise(z * .9, q) * 1.6, lay = y + z * T, w = n3(x * .5, y * .4 + q, z * .5);
      let f = Math.max(-x - 1.6 + noise(z * .42 + q, y * .13) * 1.35 + noise(z * 1.5, y * .3 + q) * .45 + noise(lay * .75, q) * .42 + noise(lay * 2.3, q + 4) * .20 - .9 * smooth(3.4, .6, y) - .055 * y, x - 2.6, y - top, Math.abs(z) - 6.9);
      f += w * .5 + n3(x * 1.5 + q, y * 1.3, z * 1.5) * .22 + n3(x * 4, y * 3.4 + q, z * 4) * .07;
      for (const c of C) f = Math.max(f, c[1] + .05 * Math.max(0, y - 6) - Math.abs(z - c[0] - c[2] * y - w * .5) - Math.max(0, x - .4) * .5);
      return f;
    };
  }
  function rockF(seed) {
    const r = rng(seed), S = [shard(r, [0, -.2, 0], .92, .95 + r() * .3, [(r() - .5) * .3, (r() - .5) * .3], 7), shard(r, [(r() - .5) * .9, -.3, (r() - .5) * .9], .5, .7, [(r() - .5) * .6, (r() - .5) * .6], 5)], T = [(r() - .5) * .7, (r() - .5) * .7], q = seed * 2.9;
    return (x, y, z) => { const lay = y + x * T[0] + z * T[1]; return Math.min(S[0](x, y, z), S[1](x, y, z)) + noise(lay * 4.2, q) * .055 + noise(lay * 11, q + 3) * .022 + n3(x * 2.1 + q, y * 2.1, z * 2.1) * .07 + n3(x * 6, y * 6 + q, z * 6) * .028; };
  }
  // 把距离场抽出来的面和手搭的网格合成一件
  const join = (a, b) => { const n = a.v.length / STRIDE, v = new Float32Array(a.v.length + b.v.length), I = new Uint32Array(a.i.length + b.i.length); v.set(a.v); v.set(b.v, a.v.length); I.set(a.i); for (let q = 0; q < b.i.length; q++) I[a.i.length + q] = b.i[q] + n; return { v, i: I, n: I.length }; };
  function cloth(m, x0, y0, w, h, uv, nx, ny, amp, dir) {
    const rows = []; const b = m.n; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) m.p([x0 + w * i / nx, y0 - h * j / ny, 0], uv(i / nx, j / ny), amp * (dir ? i / nx : j / ny));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = b + j * (nx + 1) + i; m.quad(q, q + nx + 1, q + nx + 2, q + 1); m.quad(q, q + 1, q + nx + 2, q + nx + 1); }
  }
  // ---------- 有机形体：椭球、骨节平滑地融在一起 ----------
  const ell = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = Math.sqrt(a * a + b * b + d * d); return (k - 1) * Math.min(r[0], r[1], r[2]) * (k < 1 ? 1 : 1 / Math.max(1, .55 + .45 * k)); };
  const cap2 = (x, y, z, a, b, ra, rb) => { const vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2], t = sat(((x - a[0]) * vx + (y - a[1]) * vy + (z - a[2]) * vz) / (vx * vx + vy * vy + vz * vz)); return Math.hypot(x - a[0] - vx * t, y - a[1] - vy * t, z - a[2] - vz * t) - lerp(ra, rb, t); };
  // 四足动物的身子（腿另画，才能跑）。P：[骨点a, 骨点b, 半径a, 半径b]，k 融合半径
  const beast = (bones, k, fur) => (x, y, z) => { let f = 9; for (const b of bones) f = smin(f, cap2(x, y, z, b[0], b[1], b[2], b[3]), k); return f + (fur ? fur(x, y, z) : 0); };
  const two = b => b.flatMap(q => [q, [[-q[0][0], q[0][1], q[0][2]], [-q[1][0], q[1][1], q[1][2]], q[2], q[3]]]);
  // 给一块皮毛植上真的毛：毛根均匀撒在表面上，顺着 flow 倒伏；法线用底下那块皮的，光影才是一整片，不会一根根乱闪
  //   o.flow(点,法线) 毛往哪边倒  o.len(点,法线) 多长  o.tone(点) 颜色  o.lift 翘起多少  o.w 毛根半宽
  const plant = (b, count, o) => {
    const r = rng(o.seed || 9), S = STRIDE, P = q => [b.v[q * S], b.v[q * S + 1], b.v[q * S + 2]], Nn = q => [b.v[q * S + 3], b.v[q * S + 4], b.v[q * S + 5]], sum = []; let all = 0;
    for (let t = 0; t < b.n; t += 3) { const p = P(b.i[t]); all += V.len(V.cross(V.sub(P(b.i[t + 1]), p), V.sub(P(b.i[t + 2]), p))); sum.push(all); }
    const v = [], idx = [], put = (p, n, c) => { v.push(...p, ...n, 0, 0, ...c, 0, .9, 0, 0, 6); return v.length / S - 1; };
    for (let k = 0; k < count; k++) {
      const w = (k + r()) / count * all; let lo = 0, hi = sum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; sum[m] < w ? lo = m + 1 : hi = m; }
      let u = r(), e = r(); if (u + e > 1) { u = 1 - u; e = 1 - e; } const [A, B, C] = [0, 1, 2].map(q => b.i[lo * 3 + q]), mx = f => V.add(V.add(V.mul(f(A), 1 - u - e), V.mul(f(B), u)), V.mul(f(C), e)), p = mx(P), n = V.norm(mx(Nn)), L = o.len(p, n) * (.7 + .5 * r()); if (L < .004) continue;
      const f = o.flow(p, n), jt = () => (r() - .5) * (o.mess || .4), fl = V.norm(V.add(V.sub(f, V.mul(n, V.dot(f, n))), [jt(), jt(), jt()])), d0 = V.norm(V.add(fl, V.mul(n, o.lift || .35))), d1 = V.norm(V.add(V.add(fl, V.mul(n, (o.lift || .35) * .1)), [0, -(o.sag || .1), 0])), sd = V.norm(V.cross(d0, n)), h = o.w || .0022;
      const c = V.mul(o.tone(p, n, r()), .9 + .22 * r()), a0 = V.add(p, V.mul(n, -.003)), a1 = V.add(a0, V.mul(d0, L * .5)), a2 = V.add(a1, V.mul(d1, L * .5)), n1 = V.norm(V.add(n, V.mul(sd, (r() - .5) * .5)));
      const q0 = put(V.add(a0, V.mul(sd, h)), n1, V.mul(c, .82)), q1 = put(V.sub(a0, V.mul(sd, h)), n1, V.mul(c, .82)), q2 = put(V.add(a1, V.mul(sd, h * .8)), n1, c), q3 = put(V.sub(a1, V.mul(sd, h * .8)), n1, c), q4 = put(a2, n1, V.mul(c, 1.1)); idx.push(q0, q1, q3, q0, q3, q2, q2, q3, q4);
    }
    const out = merge([b, { v: new Float32Array(v), i: Uint32Array.from(idx), n: idx.length }]); out.low = b; out.lk = 9; return out;
  };
  const H = c => hex(c), mixc = (a, b, t) => V.mix(a, b, sat(t));

  // ---------- 人：约五头身。头光滑圆润，五官是贴上去的简单图形；每人靠脸型、眼型、眉形、鼻子、嘴、胡子、发型区分 ----------
  // w 宽 L 长 jaw 下巴宽 sq 方 nose[横,竖,前] ear neck；eye[间距,高,半宽,半高] tilt 眼尾上扬 flat 上眼皮压平 pup 瞳孔 lash 睫毛 brow[高,粗,斜,拱]
  // tone 毛发(0黑 .5棕 1白) mouth[高,半宽,粗] blush 红晕 mole 痣 tan 雪镜晒痕 beard 0无 1络腮 2八字胡 3八字胡加山羊胡 hair 发型
  const FACES = [
    { n: '阿爸', skin: 0xb08a70, w: .93, L: 1.12, jaw: .92, sq: .1, nose: [.0108, .0150, .0205, 1, .55, -.34], neck: .90, eye: [.0290, -.0010, .0125, .0052], tilt: -.16, flat: .10, pup: .0046, lash: 0, brow: [.0190, .0042, -.22, 6], tone: 1, mouth: [-.0560, .0150, .0012], blush: .5, mole: 0, tan: .3, beard: 3, hair: 1 },
    { n: '向导', skin: 0xc0957a, w: .98, L: 1.0, jaw: .95, sq: .2, nose: [.0098, .0112, .0165, .55, .35, .05], neck: .94, eye: [.0300, .0000, .0128, .0082], tilt: .16, flat: .45, pup: .0056, lash: 0, brow: [.0205, .0036, .20, 5], tone: 0, mouth: [-.0500, .0200, .0014], blush: .3, mole: 0, tan: .8, beard: 0, hair: 2 },
    { n: '冰瀑医生', skin: 0x9a745d, w: 1.04, L: .98, jaw: 1.16, sq: 1, nose: [.0140, .0120, .0165, .25, 1, 0], neck: 1.06, eye: [.0310, .0010, .0088, .0092], tilt: 0, flat: .12, pup: .0056, lash: 0, brow: [.0195, .0052, .02, 2], tone: 0, mouth: [-.0520, .0165, .0014], blush: .2, mole: 0, tan: .2, beard: 1, hair: 3 },
    { n: '外国人', skin: 0xe2bfa9, w: .95, L: 1.09, jaw: 1.0, sq: .45, nose: [.0100, .0165, .0265, 1, .30, .06], neck: .96, eye: [.0285, .0015, .0100, .0118], tilt: -.05, flat: .18, pup: .0058, lash: 0, brow: [.0225, .0034, -.06, 7], tone: .5, mouth: [-.0555, .0155, .0013], blush: .6, mole: 0, tan: 1, beard: 1, hair: 4 },
    { n: '大姐', skin: 0xcca58a, w: 1.03, L: .92, jaw: 1.04, sq: 0, nose: [.0088, .0082, .0115, .1, .45, .18], neck: .80, eye: [.0315, -.0030, .0125, .0132], tilt: .05, flat: 0, pup: .0076, lash: 1, brow: [.0225, .0020, .02, 15], tone: 0, mouth: [-.0465, .0150, .0013], blush: 1, mole: 1, tan: 0, beard: 0, hair: 5 },
    { n: '胖大叔', skin: 0xb68c71, w: 1.09, L: .94, jaw: 1.22, sq: .3, nose: [.0168, .0138, .0205, .1, .70, 0], neck: 1.12, eye: [.0320, .0010, .0118, .0050], tilt: -.05, flat: .05, pup: .0046, lash: 0, brow: [.0185, .0040, -.14, 10], tone: .08, mouth: [-.0515, .0190, .0014], blush: .9, mole: 0, tan: .3, beard: 2, hair: 1 },
    { n: '小妹', skin: 0xd6b29a, w: .95, L: .98, jaw: .88, sq: 0, nose: [.0076, .0078, .0120, .25, .20, .42], neck: .78, eye: [.0290, -.0020, .0122, .0112], tilt: .20, flat: .12, pup: .0066, lash: 1, brow: [.0215, .0022, .14, 9], tone: .15, mouth: [-.0475, .0130, .0013], blush: .8, mole: 0, tan: .4, beard: 0, hair: 6 },
  ];
  SKI.FACES = FACES;
  // 给着色器的五官参数：每张脸 5 个 vec4
  SKI.faceTable = () => new Float32Array(FACES.flatMap(o => [...o.eye, o.tilt, o.flat, o.pup, o.lash, ...o.brow, o.tone, ...o.mouth, o.blush, o.mole, o.tan, o.beard]));
  function headF(o) {
    const w = o.w, L = o.L, J = o.jaw, N = o.nose, ny = -.0225 * L, full = o.beard === 1;
    return (x, y, z) => {
      const a = Math.abs(x) / w, Y = y < 0 ? y / L : y;
      let f = smin(ell(a, Y, z, [0, .022, .008], [.0800, .0880, .0890]), ell(Math.max(0, a - .022 * o.sq), Y, z, [0, -.040, -.012], [.0610 * J - .010 * o.sq, .0540, .0660]), .058);
      if (full) f = smin(f, ell(Math.max(0, a - .022 * o.sq), Y, z, [0, -.052, -.016], [.0600 * J - .006 * o.sq, .0520, .0660]), .012);
      f = smin(f, ell(a, Y, z, [.0800, -.0040, .012], [.0110, .0185, .0125]), .007);
      return smin(f, cap2(x, y, z, [0, -.055, .018], [0, -.098, .019], .0350 * o.neck, .0355 * o.neck), .012);
    };
  }
  // 头发：帽檐下面露出来的那一圈
  function hairF(o) {
    const w = o.w, st = o.hair, lo = [0, -.052, -.050, -.066, -.098, -.070, -.112][st], fr = [0, -.014, -.030, -.020, -.030, -.034, -.034][st], th = [0, .0020, .0045, .0060, .0090, .0060, .0070][st];
    return (x, y, z) => { const a = Math.abs(x) / w, n = noise(x * 60 + z * 90, y * 14 + 3) * .0030 + noise(x * 170 + z * 200, y * 30) * .0014, e = ell(a, y, z, [0, .030, .012], [.0775, .0810, .0940]), sh = y < .02 ? (.02 - y) * (st === 4 || st === 6 ? .02 : .10) : 0; let f = e - th - n + (st >= 4 ? -Math.max(0, .01 - y) * .10 : 0) + sh * .12;
      const front = fr + .22 * Math.max(0, .02 - y) + n * 2, low = lerp(-.022, lo, smooth(-.004, .046, z)) + n * 5; f = Math.max(f, front - z, low - y, y - .060); return Math.max(f, .0075 - Math.hypot((z - .013) / 1.05, (y + .006) / 1.6) * .55); };
  }
  // 鼻子单独细建一块：鼻头、鼻梁、鼻翼和脸圆滑地接上，边缘沉到脸皮下面，看不出接缝
  function noseP(o, base) {
    const [w, h, d, br, wi, up] = o.nose, ny = -.0240 * o.L, sf = y => { let z = -.13; for (let i = 0; i < 60; i++) { const f = base(0, y, z); if (f < 1e-5) break; z += Math.max(f, 2e-5); } return z; }, z0 = sf(ny), zb = sf(ny + .030), tip = [0, ny + up * d * .35, z0 - d * .52], root = [0, ny + .030, zb + .0015];
    const raw = (x, y, z) => { const a = Math.abs(x); let n = ell(x, y, z, tip, [w, h * .72, d * .62]); if (br > .05) n = smin(n, cap2(x, y, z, root, [0, tip[1] + h * .10, tip[2] + d * .22], .0030 + .0022 * br, w * .62), .0050 * (.4 + br)); n = smin(n, ell(a, y, z, [w * .86, ny - h * .22, z0 - d * .10], [w * (.36 + .22 * wi), h * .44, d * .42]), .0030); return n; };
    const f = (x, y, z) => { const n = raw(x, y, z), q = Math.hypot((Math.abs(x) - w * .52) * 1.0, y - (tip[1] - h * .52), z - (z0 - d * .30)) - w * .20; return Math.max(smin(base(x, y, z), n, .0045), -(q * .8) - .0002 * 0) + .0011 * smooth(.0045, .0095, n); };
    return { f, lo: [-.030, ny - h - .012, z0 - d * 1.3 - .004], hi: [.030, ny + .046, z0 + .022], tip, ny, z0 };
  }
  function head(o, live, res) {
    const S = hex(o.skin), q = (res || 1) * (Mesh.skip > 1 ? .56 : 1), id = FACES.indexOf(o), P = [], put = (h, cf, uvf, mat) => { for (let i = 0; i < h.v.length; i += STRIDE) { const x = h.v[i], y = h.v[i + 1], z = h.v[i + 2]; h.v.set([...uvf(x, y), ...cf(x, y, z), ...mat], i + 6); } P.push(h); };
    put(solid(headF(o), [-.105, -.175, -.125], [.105, .125, .115], [32, 46, 36].map(v => v * q | 0), 15), (x, y, z) => { const t = 1 - .16 * smooth(-.07, -.12, y) * smooth(-.07, -.02, z); return [S[0] * t, S[1] * t, S[2] * t, sat((.05 - z) / .15)]; }, (x, y) => [x, y], [live ? 0 : .5, live ? 0 : 1, id, 15]);
    { const N = noseP(o, headF(o)), h = o.nose[1], d = o.nose[2]; put(solid(N.f, N.lo, N.hi, [40, 44, 34].map(v => v * q | 0), 15), (x, y, z) => { const k = smooth(N.z0 - d * .10, N.z0 - d * .80, z), un = smooth(N.tip[1] - h * .10, N.tip[1] - h * .62, y) * smooth(N.z0 + .001, N.z0 - d * .25, z), sd = smooth(.35, 1.0, Math.abs(x) / o.nose[0]) * k * .10, t = 1 - .40 * un - sd; return [S[0] * t * (1 + .10 * k), S[1] * t * (1 - .17 * k), S[2] * t * (1 - .20 * k), sat((.05 - z) / .15)]; }, (x, y) => [x, y], [live ? 0 : .5, live ? 0 : 1, id, 15]); }
    const B = hex([0x15100d, 0x15100d, 0x15100d, 0x15100d, 0x7a5636, 0x130d0b, 0x241812][o.hair]), G = o.tone > .8 ? hex(0x8d877f) : B;
    if (o.hair) put(solid(hairF(o), [-.105, -.125, -.050], [.105, .065, .120], [30, 27, 25].map(v => v * q | 0), 6), (x, y, z) => { const n = .75 + .6 * noise(x * 130 + z * 170, y * 22); return [G[0] * n, G[1] * n, G[2] * n, 0]; }, () => [0, 0], [.7, 0, 0, 6]);
    if (o.hair >= 5) {   // 两边分开的刘海；大姐编两条辫子
      const m = new Mesh(); m.color(V.mul(B, 1.7)).set(.42, 0, 0, 6); for (const s of [-1, 1]) for (let j = 0; j < 4; j++) m.tube(spline([[s * (.002 + .010 * j), .062, -.078 + .001 * j], [s * (.022 + .011 * j), .044 - .004 * j, -.0815 + .004 * j], [s * (.050 + .005 * j), .016 - .006 * j, -.066 + .008 * j], [s * (.066 + .003 * j), -.018 - .010 * j, -.036 + .010 * j]], 5), t => [.0062 * (1 - .5 * t), .0046 * (1 - .4 * t)], 8);
      if (o.hair === 5) { for (const s of [-1, 1]) m.tube(spline([[s * .072, .02, -.006], [s * .080, -.03, -.018], [s * .080, -.09, -.028], [s * .074, -.17, -.046], [s * .066, -.25, -.066]], 8), (t, a) => (.0195 - .009 * t) * (1 + .20 * Math.abs(Math.sin(t * 19 + (a > 3.14 ? 1.57 : 0)))), 14); m.color(0xb5231f).set(.95, 0, 0, 14); for (const s of [-1, 1]) m.tube([[s * .0672, -.236, -.062], [s * .0655, -.256, -.0675]], .0125, 12); }
      P.push(m.done(75));
    }
    return merge(P);
  }
  // 毛线帽：一针一针织出来的，翻边，几圈花纹；flaps 是带护耳和毛球的尼泊尔帽
  function hat(m, cs, flaps) { m.with(p => [p[0], p[1] + .012, p[2] + .002], () => hat0(m, cs, flaps)); }
  function hat0(m, cs, flaps) {
    const n = 26, R = [], rows = 30, dome = (j) => { const v = j / n * 1.64, r = []; for (let k = 0; k < 48; k++) { const u = k / 48 * 6.283; r.push([Math.sin(v) * Math.cos(u) * .0880, .034 + Math.cos(v) * (.090 + (flaps ? .022 * Math.pow(Math.max(0, Math.cos(v)), 3) : .008)), .010 + Math.sin(v) * Math.sin(u) * .1000]); } return r; };
    for (let j = 0; j <= n; j++) R.push(dome(j).reverse());
    const band = [[0, 9, 0], [9, 11, 1], [11, 13, 2], [13, 14, 1], [14, 17, 0], [17, 19, 2], [19, n, 0]]; for (const [a, b, c] of band) m.color(cs[flaps ? c % cs.length : 0]).set(.95, 0, 0, 14).loft(R.slice(a, b + 1), true, (s, t) => [lerp(a, b, s) / n * rows, t * 58]);
    m.color(cs[1]).set(.95, 0, 0, 14).tube(Array.from({ length: 49 }, (_, k) => { const u = k / 48 * 6.283; return [Math.cos(u) * .0895, .040 + .006 * Math.sin(u), .010 + Math.sin(u) * .1015]; }), (t, a) => [.0082, .0210], 12, { open: true, uv: (s, t) => [t * 16, s * 62] });
    if (flaps) { for (const s of [-1, 1]) { m.color(cs[0]).tube([[s * .087, .038, .010], [s * .087, -.004, .006], [s * .083, -.045, -.002], [s * .076, -.078, -.012]], t => [lerp(.038, .009, t * t), .0085], 14, { up: [1, 0, 0], uv: (a, b) => [a * 14, b * 22] }); m.color(cs[2]).tube([[s * .076, -.078, -.012], [s * .074, -.14, -.02], [s * .068, -.19, -.028]], .0036, 8, { uv: (a, b) => [a * 20, b * 3] }).ball([s * .067, -.196, -.029], .0105, 9, 7); } m.color(cs[1]).set(.95, 0, 0, 14).with(p => p, () => m.ball([0, .158, .010], .0215, 16, 11, q => 1 + .14 * Math.sin(q[0] * 23) * Math.sin(q[2] * 23) * Math.cos(q[1] * 17))); }
  }
  const HATS = [[0x7a2420, 0xd9a441, 0x24507a], [0x24405a, 0xd9dde2, 0x8a2f2a], [0x2c2f36, 0xe8641f, 0x9aa0a6], [0x4a5a34, 0xd8cfb8, 0xa8452f], [0x3a2f4a, 0xc98a2e, 0xb5524a]];
  const bez = (A, B, C, n) => Array.from({ length: n + 1 }, (_, k) => { const t = k / n; return V.mix(V.mix(A, B, t), V.mix(B, C, t), t); }), puffy = (t, k) => .88 + .14 * Math.pow(Math.abs(Math.sin(t * Math.PI * k)), .42);
  const dome0 = (t, k) => Math.sqrt(Math.max(.0004, 1 - Math.pow(Math.max(0, 1 - t / k), 2))), pill = t => Math.sqrt(Math.max(.0004, 1 - Math.pow(Math.abs(t * 2 - 1), 5)));
  // 袖子：从腋窝里圆圆地鼓出来，顺着肩头往下，袖口收在罗纹里
  function sleeve(m, P, n, r0, r1, seed) { const Q = spline(P, 12); m.tube(Q, (t, a) => { const r = lerp(r0, r1, smooth(.1, 1, t)) * (.90 + .125 * Math.pow(Math.abs(Math.sin(t * Math.PI * n)), .45)) * dome0(t, .13) * (t > .955 ? lerp(1, .80, (t - .955) / .045) : 1) * (1 + .035 * noise(Math.cos(a) * 1.7 + seed + Math.floor(t * n) * 2.3, Math.sin(a) * 1.7 + t * n)); return [r, r]; }, 22, { uv: (a, b) => [b * .45, a * n] }); return Q; }
  const cuff = (m, a, b, r) => m.tube([V.mix(b, a, .02), V.mix(b, a, -.10), V.mix(b, a, -.20)], t => r * (1 + .06 * Math.sin(t * 9)), 18, { uv: (s, t) => [s * 10, t * 26] });
  // 羽绒身子：从胯到脖子，原点在胯
  function torso(m, len, w) { m.color([1, 1, 1]).set(.4, 0, 0, 7).tube(Array.from({ length: 49 }, (_, k) => { const t = k / 48; return [0, t * len, .02 - .07 * t * t]; }), t => { const u = Math.max(0, (t - .80) / .20), r = puffy(t, 6) * w; return [lerp(.205, .212, Math.sin(t * 2.2)) * r * lerp(1, .40, Math.pow(u, 1.55)), lerp(.172, .164, t) * r * lerp(1, .50, Math.pow(u, 1.7))]; }, 34, { up: [0, 0, -1], uv: (a, b) => [b * 1.2, a * 6] }); m.color(0x17191d).set(.75, 1, 0, 13).tube(Array.from({ length: 44 }, (_, k) => { const t = .015 + k / 43 * .955, u = Math.max(0, (t - .80) / .20); return [0, t * len, .02 - .07 * t * t - lerp(.172, .164, t) * w * lerp(1, .50, Math.pow(u, 1.7)) * (.955 + .062 * Math.pow(Math.abs(Math.sin(t * Math.PI * 6)), .6)) - .003]; }), [.0032, .0115], 8, { up: [1, 0, 0], uv: (a, b) => [b * .03, a * .5] }); }
  const HEADK = 1.27;
  const cs2 = o => o.mit || 0x6b4a2c;
  SKI.VILLAGE = { k: HEADK, sit: [0, .40 + .54 * .80 + .245, -.070], stand: [0, .70 + .54 * .80 + .245, -.070] };

  // ---------- 动物 ----------
  const BEASTS = {
    yak: { leg: [.42, .36, .085, .055, .040], hip: [[.20, .78, .52], [.20, .74, -.46]], c: 0x120e0c,
      f: beast([[[0, 1.02, .62], [0, 1.18, -.30], .33, .40], [[0, 1.18, -.30], [0, 1.02, -.72], .38, .24], [[0, 1.02, -.72], [0, .88, -1.08], .23, .185], [[0, .88, -1.08], [0, .74, -1.30], .175, .118], [[0, 1.0, .72], [0, .55, .92], .07, .13], ...two([[[.10, 1.0, -1.02], [.23, 1.02, -1.0], .035, .03]])], .16, (x, y, z) => z > -.95 && y < .98 ? -.10 * smooth(.98, .62, y) * (.8 + .5 * noise(x * 21 + 3, z * 21)) * (y > .34 ? 1 : 0) + (y < .36 ? .3 : 0) : noise(x * 20, z * 20 + y * 9) * .012),
      box: [[-.56, .30, -1.5], [.56, 1.70, 1.12], [34, 40, 72]], paint: (x, y, z) => { const n = .75 + .6 * noise(x * 14, z * 14 + y * 5); if (z < -1.24 && y < .86) return V.mul(H(0x6b5a4c), n); return V.mul(H(y > 1.3 ? 0x1d1512 : 0x0f0b0a), n); },
      extra: m => { m.color(0x57493a).set(.45); for (const s of [-1, 1]) m.tube([[s * .10, 1.04, -1.04], [s * .26, 1.10, -1.06], [s * .36, 1.26, -1.12], [s * .33, 1.42, -1.20]], t => lerp(.036, .008, t), 10); m.color(0x8f2b22).set(.9).box([0, 1.50, .06], [.62, .10, .78], .04); m.color(0x35506b).set(.8).ball([.40, 1.24, .08], [.20, .30, .42], 14, 9).color(0xb0722a).ball([-.40, 1.24, .08], [.20, .30, .42], 14, 9); m.color(0xb5231f).set(.9, 0, .02).tube([[0, .66, -.98], [0, .58, -1.02]], .035, 8); m.color(0xb08a3a).set(.25, 1, 0).tube([[0, .60, -1.0], [0, .50, -1.0]], t => lerp(.028, .05, t), 12); for (const s of [-1, 1]) { m.color(0x120a06).set(.08, 0, 0, 0).ball([s * .112, .935, -1.165], [.015, .021, .024], 10, 7); m.color([1, .85, .6], .5).ball([s * .121, .943, -1.172], [.006, .008, .008], 7, 5); } } },
    dog: { leg: [.24, .23, .044, .030, .022], hip: [[.085, .44, .25], [.09, .44, -.24]], c: 0x7d5a38,
      f: beast([[[0, .52, .28], [0, .52, -.22], .115, .145], [[0, .55, -.24], [0, .70, -.42], .12, .085], [[0, .73, -.44], [0, .73, -.49], .100, .094], [[0, .69, -.52], [0, .672, -.63], .062, .046]], .06, (x, y, z) => noise(x * 60, z * 60 + y * 30) * .008),
      tail: [0, .575, .335], box: [[-.22, .30, -.72], [.22, .90, .46], [26, 38, 74]], paint: (x, y, z) => { const n = .8 + .5 * noise(x * 40, z * 40 + y * 11); return V.mul(H(z < -.62 ? 0x4d3424 : y < .47 || (z < -.51 && y < .705) || (z < -.49 && y > .772 && y < .790 && Math.abs(x) > .030 && Math.abs(x) < .052) || (z < -.24 && y < .60) ? 0xa67c4e : 0x5e412b), n); },
      extra: m => { m.color(0xb5231f).set(.8).tube(Array.from({ length: 13 }, (_, k) => { const u = k / 12 * 6.283; return [Math.cos(u) * .098, .645 + .045 * Math.sin(u), -.355 + Math.sin(u) * .070]; }), .012, 6, { open: true }); for (const s of [-1, 1]) { m.color(0x4a2a12).set(.06, 0, 0, 0).ball([s * .044, .742, -.560], [.0130, .0150, .0120], 12, 8).color(0x050302).ball([s * .0455, .742, -.5665], [.0072, .0082, .0068], 9, 6); m.color([1, .9, .7], .5).ball([s * .048, .748, -.5695], [.0045, .0050, .0040], 7, 5); } m.color(0x0a0808).set(.18).ball([0, .688, -.692], [.017, .013, .012], 10, 7); } },
    leopard: { leg: [.27, .26, .056, .038, .034], hip: [[.095, .48, .36], [.095, .47, -.34]], c: 0x8f8a80,
      f: beast([[[0, .55, .38], [0, .56, -.32], .135, .145], [[0, .58, -.34], [0, .66, -.56], .125, .09], [[0, .685, -.58], [0, .68, -.65], .102, .084], [[0, .650, -.66], [0, .640, -.725], .056, .044], [[0, .55, .46], [0, .30, .84], .055, .062], [[0, .30, .84], [0, .34, 1.22], .062, .055], ...two([[[.06, .755, -.58], [.075, .775, -.57], .026, .014]])], .07, (x, y, z) => noise(x * 50, z * 50 + y * 20) * .006),
      box: [[-.24, .18, -.80], [.24, .84, 1.32], [24, 34, 104]], paint: (x, y, z) => { const n = .9 + .2 * noise(x * 40, z * 40), u = z * 9.5 + noise(y * 9, x * 9) * .5, v = Math.atan2(y - .55, Math.abs(x) + .02) * 2.3, i = Math.floor(u), j = Math.floor(v + (i & 1) * .5), d = Math.hypot(u - i - .5, v + (i & 1) * .5 - j - .5), ring = smooth(.44, .36, d) * smooth(.16, .24, d), belly = y < .46 && z < .5 ? .25 : 1; return V.mul(mixc(H(0xa9a294), H(0x1b1816), ring * belly * .9 + (z > .84 ? .5 * smooth(-.2, .3, Math.sin(z * 34)) : 0)), n); },
      extra: m => { m.color([.62, 1, .55], .62).set(.06, 0, 0, 0).ball([.042, .697, -.712], [.0150, .0165, .0125], 10, 7).ball([-.042, .697, -.712], [.0150, .0165, .0125], 10, 7); m.color(0x08100a).ball([.043, .697, -.7235], [.0050, .0075, .0030], 8, 6).ball([-.043, .697, -.7235], [.0050, .0075, .0030], 8, 6); m.color(0x3a2520).set(.5).ball([0, .650, -.765], [.014, .010, .008], 8, 5); } },
    bharal: { leg: [.31, .33, .050, .032, .022], hip: [[.09, .60, .34], [.09, .60, -.30]], c: 0x3a3632,
      f: beast([[[0, .68, .36], [0, .70, -.28], .165, .17], [[0, .74, -.32], [0, .98, -.52], .115, .07], [[0, 1.0, -.54], [0, .92, -.735], .078, .050], [[0, .70, .50], [0, .60, .58], .03, .02], ...two([[[.05, 1.03, -.55], [.12, 1.05, -.52], .018, .012]])], .07, (x, y, z) => noise(x * 40, z * 40 + y * 20) * .006),
      box: [[-.24, .42, -.84], [.24, 1.16, .66], [24, 40, 70]], paint: (x, y, z) => { const n = .85 + .35 * noise(x * 30, z * 30 + y * 9); return V.mul(H(y < .58 ? 0xb9b2a4 : z < -.35 && y < .82 ? 0x2c2927 : 0x6b665f), n); },
      extra: m => { m.color(0x35302a).set(.5); for (const s of [-1, 1]) m.tube([[s * .035, 1.06, -.56], [s * .10, 1.17, -.54], [s * .22, 1.17, -.46], [s * .30, 1.08, -.38]], t => lerp(.032, .010, t), 9); for (const s of [-1, 1]) { m.color(0x120c08).set(.06, 0, 0, 0).ball([s * .056, .990, -.622], [.011, .0145, .0155], 10, 7); m.color([.9, .95, .6], .55).ball([s * .063, .995, -.626], [.004, .005, .006], 7, 5); } m.color(0x1a1614).set(.3).ball([0, .915, -.782], [.020, .015, .010], 9, 6); } },
  };
  SKI.BEASTS = BEASTS;

  SKI.buildModels = function () {
    const M = {};
    for (const k in BEASTS) {
      const b = BEASTS[k], s = solid(b.f, b.box[0], b.box[1], b.box[2], 6, b.paint, .9), m = new Mesh(); b.extra(m); const e = m.done(50), n = s.v.length / STRIDE, v = new Float32Array(s.v.length + e.v.length); v.set(s.v); v.set(e.v, s.v.length); M[k] = { v, i: Uint16Array.from([...s.i, ...Array.from(e.i, q => q + n)]), n: s.n + e.n };
      const L = b.leg, u = new Mesh(); u.color(b.c).set(.9, 0, 0, 6).tube([[0, .05, 0], [0, -L[0] * .4, .012], [0, -L[0], 0]], t => [lerp(L[2] * 1.25, L[3], t), lerp(L[2] * 1.7, L[3] * 1.1, t)], 10); M[k + 'U'] = u.done(70);
      const w = new Mesh(); w.color(b.c).set(.9, 0, 0, 6).tube([[0, .02, 0], [0, -L[1] * .6, 0], [0, -L[1] * .93, 0]], t => lerp(L[3], L[4], t), 9); w.color(k === 'yak' || k === 'bharal' ? 0x14100e : b.c).ball([0, -L[1] * .95, -L[4] * .9], [L[4] * 1.5, L[4] * .9, L[4] * 2.1], 9, 6); M[k + 'W'] = w.done(70);
    }
    { // 狗：身子、尾巴、腿都植毛。尾巴从屁股上翘起来往背上卷，根细、中间蓬、尖收拢，像喜马拉雅牧羊犬
      const brown = H(0x5e412b), tan = H(0xa67c4e), cream = H(0xd8c19b), P = spline([[0, -.05, -.05], [0, .055, .040], [.004, .150, .070], [.014, .222, .034], [.030, .240, -.048], [.048, .196, -.118], [.056, .130, -.146]], 7), n = P.length - 1;
      const near = p => { let b = 9, at = 0, T = 0; for (let i = 0; i < n; i++) { const a = P[i], e = V.sub(P[i + 1], a), u = sat(V.dot(V.sub(p, a), e) / V.dot(e, e)), d = V.len(V.sub(p, V.add(a, V.mul(e, u)))); if (d < b) { b = d; at = i + u; T = e; } } return [b, at / n, T]; };
      const rad = t => lerp(.030, .052, smooth(.08, .50, t)) * Math.sqrt(sat((1.03 - t) / .30) || .0001), tone = t => mixc(mixc(brown, tan, smooth(.30, .72, t)), cream, smooth(.62, 1.02, t));
      const T = solid((x, y, z) => { const q = near([x, y, z]); return q[0] - rad(q[1]); }, [-.10, -.12, -.24], [.14, .33, .16], [24, 44, 40], 6, (x, y, z) => V.mul(tone(near([x, y, z])[1]), .72), .9);
      M.dogT = plant(T, 3400, { seed: 77, w: .0020, lift: .42, mess: .42, sag: .16, len: p => { const t = near(p)[1]; return lerp(.022, .062, smooth(.02, .42, t)) * lerp(1, .72, smooth(.75, 1, t)); }, flow: p => V.norm(near(p)[2]), tone: (p, _, r) => tone(near(p)[1] + (r - .5) * .22) });
      // 身子：背上的毛短、顺着往后倒，脖子一圈和屁股后面长
      const pb = BEASTS.dog.paint, ears = [-1, 1].map(s => solid((x, y, z) => { const u = x * s - .088, t = sat((.795 - y) / .13), c = u - .036 * Math.sin(t * 1.9), w = .040 * Math.sqrt(sat(1.06 - t) * lerp(.62, 1, smooth(0, .45, t))); return Math.max(cap2(c * 2.6, y, z + .425 - .012 * t, [0, .790, 0], [0, .685, 0], w * .8, w) * .55, Math.abs(c) - .010); }, [s > 0 ? .05 : -.17, .62, -.50], [s > 0 ? .17 : -.05, .85, -.36], [26, 40, 26], 6, (x, y, z) => V.mul(mixc(brown, H(0x2c1c13), smooth(.80, .68, y)), .85 + .3 * noise(x * 50, y * 50 + z * 20)), .9));
      M.dog = plant(merge([M.dog, ...ears]), 5600, { seed: 5, w: .0021, lift: .22, mess: .30, sag: .12, len: p => Math.abs(p[0]) > .098 && p[2] < -.37 ? .020 : p[2] < -.40 ? (p[1] > .60 && p[2] < -.56 ? 0 : .012) : lerp(.024, .046, Math.max(smooth(-.14, -.32, p[2]) * smooth(-.44, -.36, p[2]) , smooth(.26, .36, p[2]))), flow: p => Math.abs(p[0]) > .098 && p[2] < -.37 ? [0, -1, .15] : [p[0] * .8, -.35 - .9 * smooth(.60, .44, p[1]), 1], tone: p => pb(p[0], p[1], p[2]) });
      // 腿：大腿埋进身子里，往下收细；小腿有腕子和分趾的爪子
      const leg = (f, lo, hi, g, up) => { const c = (x, y, z) => mixc(tan, up ? brown : tan, up ? smooth(-.17, -.01, y + .3 * z) : 0); return plant(solid(f, lo, hi, g, 6, (x, y, z) => V.mul(c(x, y, z), .8 + .35 * noise(x * 40, z * 40 + y * 13)), .9), up ? 620 : 420, { seed: up ? 21 : 22, w: .0018, lift: .20, mess: .3, sag: .1, len: p => up ? lerp(.014, .030, smooth(-.02, .05, p[2]) * smooth(-.22, -.08, p[1])) : p[1] < -.19 ? .006 : .012, flow: p => [0, -1, .35], tone: p => c(...p) }); };
      M.dogU = leg((x, y, z) => smin(ell(x, y, z, [0, .005, .005], [.052, .105, .080]), cap2(x, y, z, [0, -.06, .004], [0, -.24, 0], .044, .0275), .05), [-.08, -.29, -.11], [.08, .13, .12], [16, 36, 22], 1);
      M.dogW = leg((x, y, z) => { let f = smin(cap2(x, y, z, [0, .01, 0], [0, -.196, 0], .0275, .0190), ell(x, y, z, [0, -.212, -.018], [.030, .020, .040]), .022); for (const s of [-1.5, -.5, .5, 1.5]) f = smin(f, ell(x, y, z, [s * .0135, -.217, -.046 + Math.abs(s) * .006], [.0085, .0125, .017]), .006); return f; }, [-.045, -.24, -.08], [.045, .05, .05], [22, 42, 28], 0);
    }
    { // 鼠兔
      const f = beast([[[0, .055, .03], [0, .062, -.03], .045, .042], [[0, .085, -.055], [0, .080, -.085], .032, .020], ...two([[[.018, .115, -.050], [.028, .125, -.048], .010, .010]])], .03); const s = solid(f, [-.08, -.01, -.12], [.08, .16, .10], [16, 18, 22], 6, (x, y, z) => V.mul(H(0x6e5a44), .8 + .4 * noise(x * 160, z * 160)), .9); M.pika = s;
    }
    for (const [k, c, w, r] of [['goose', 0x9a9c9c, 1.45, 1], ['chough', 0x0c0c0f, .78, .52]]) { // 鸟：身子和一只翅膀，翅膀画两次、镜像
      const m = new Mesh(); m.color(c).set(.8); if (k === 'goose') { m.tube([[0, 0, .40], [0, .015, .18], [0, .02, -.05], [0, .035, -.24], [0, .045, -.42], [0, .05, -.56], [0, .045, -.64]], t => [.02, .085, .105, .07, .034, .032, .026][Math.round(t * 6)], 12); m.color(0xe4e2da).ball([0, .055, -.59], [.036, .036, .052], 10, 7); m.color(0x161616).tube([[-.034, .075, -.575], [0, .092, -.585], [.034, .075, -.575]], .008, 6); m.color(0xd98a2a).tube([[0, .048, -.635], [0, .042, -.70]], t => lerp(.017, .006, t), 8); }
      else { m.tube([[0, 0, .26], [0, .005, .12], [0, .01, -.02], [0, .03, -.13], [0, .04, -.19]], t => [.016, .040, .058, .040, .022][Math.round(t * 4)], 12); m.color(0xe0b020).set(.4).tube([[0, .038, -.19], [0, .030, -.235]], t => lerp(.011, .003, t), 7); } M[k] = m.done(60);
      const g = new Mesh(); g.color(c).set(.85); const A = []; for (let i = 0; i <= 10; i++) { const t = i / 10, x = t * w * .5, ch = r * lerp(.24, .05, Math.pow(t, 1.6)), z = lerp(-.10, .04, t * t) * r; A.push([[x, .012 * (1 - t), z], [x, .018 * (1 - t), z + ch * .35], [x, 0, z + ch]]); } g.loft(A, false).loft(A.map(q => q.slice().reverse()), false); M[k + 'W'] = g.done(70);
    }
    { // 岔口和沿线的风灯：竹竿上吊着一盏，灯芯颜色随线路
      const m = new Mesh(); m.color(0xb8945a).set(.8).tube([[0, -.3, 0], [0, 1.32, 0], [.05, 1.42, 0], [.16, 1.45, 0]], .013, 8); m.color(0x1a1c20).set(.5, .4).tube([[.16, 1.45, 0], [.16, 1.36, 0]], .004, 5).tube([[.16, 1.355, 0], [.16, 1.325, 0]], t => lerp(.018, .052, t), 12).tube([[.16, 1.17, 0], [.16, 1.145, 0]], .05, 12); for (let k = 0; k < 4; k++) { const a = k * 1.571 + .78; m.tube([[.16 + Math.cos(a) * .046, 1.33, Math.sin(a) * .046], [.16 + Math.cos(a) * .046, 1.16, Math.sin(a) * .046]], .0035, 5); } m.color([1, 1, 1], 1).set(.3, 0, 0, 2).tube([[.16, 1.18, 0], [.16, 1.25, 0], [.16, 1.32, 0]], t => .030 + .010 * Math.sin(t * 3.14), 12); M.lantern = m.done(60);
    }
    { // 旧物：石堆，压着一条哈达
      const m = new Mesh(), r = rng(12); let y = -.06; m.set(.92, 11, 0, 17); for (let k = 0; k < 7; k++) { const w = lerp(.27, .11, Math.pow(k / 6, .8)), h = lerp(.17, .085, k / 6) * (.85 + r() * .4), n = k < 2 ? 4 : k < 4 ? 2 : 1; for (let j = 0; j < n; j++) { const a = j / n * 6.283 + k * 1.1 + r(), d = n > 1 ? w * .62 : 0; m.color(V.mul(hex(0x7a746c), .55 + r() * .6)).ball([Math.cos(a) * d, y + h * .5, Math.sin(a) * d], [w * (n > 1 ? .62 : 1) * (.85 + r() * .3), h * .60, w * (n > 1 ? .62 : 1) * (.85 + r() * .3)], 11, 7, q => 1 + .24 * noise(q[0] * 2.2 + k * 3 + j, q[2] * 2.2 + q[1] * 1.7)); } y += h * .92; } m.color(0xe9ecf0, .05).set(.8, 0, 0, 0); for (let k = 0; k < 3; k++) m.with(p => { const c = Math.cos(k * 2.1), s = Math.sin(k * 2.1); return [p[0] * c - p[2] * s, p[1] + y - .06, p[0] * s + p[2] * c]; }, () => cloth(m, .05, 0, .75, .09, () => [0, 0], 8, 2, .30, true)); m.color([1, .75, .4], 1).set(.3, 0, 0, 0).ball([0, y + .05, 0], .018, 8, 6); M.relic = m.done(38);
    }
    { // 铁皮炉：烧牦牛粪，炉口透着红光
      const m = new Mesh(), P = (y, r) => Array.from({ length: 22 }, (_, k) => { const a = -k / 22 * 6.283; return [Math.cos(a) * r, y, Math.sin(a) * r]; }); m.color(0x2a2422).set(.6, .6).loft([P(.10, .25), P(.16, .30), P(.44, .31), P(.47, .33)], true).loft([P(.47, .33), P(.45, .29), P(.30, .27)], true); for (let k = 0; k < 3; k++) { const a = k * 2.09; m.tube([[Math.cos(a) * .22, .18, Math.sin(a) * .22], [Math.cos(a) * .30, -.1, Math.sin(a) * .30]], .016, 6); } m.color([1, .28, .06], 1).set(.9); const r = rng(4); for (let k = 0; k < 16; k++) { const a = r() * 6.28, d = r() * .2; m.color([1, .16 + r() * .22, .03], .72 + r() * .28).ball([Math.cos(a) * d, .36 + r() * .05, Math.sin(a) * d], [.06, .035, .05], 7, 5); } for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283; m.color([1, .30, .08], .9).box([Math.cos(a) * .303, .24, Math.sin(a) * .303], [.03, .06, .03], .004); } M.fire = m.done(60);
    }
    { // 自动气象站：三脚架、横杆、百叶箱、风杯
      const m = new Mesh(); m.color(0xc9ced4).set(.3, .9); for (let k = 0; k < 3; k++) { const a = k * 2.09; m.tube([[0, 1.3, 0], [Math.cos(a) * .8, -.2, Math.sin(a) * .8]], .02, 8); } m.tube([[0, .4, 0], [0, 2.2, 0]], .024, 10).tube([[-.8, 2.0, 0], [.8, 2.0, 0]], .014, 8); m.color(0xf0f1f2).set(.5); for (let k = 0; k < 6; k++) m.tube([[.5, 1.62 + k * .035, 0], [.5, 1.635 + k * .035, 0]], .075, 14); m.color(0x20242a).set(.3).box([0, 1.1, .1], [.34, .42, .16]); m.color(0x101a34).set(.12, .4).with(p => [p[0], p[1] * .8 + p[2] * .6 + 1.55, p[2] * .8 - p[1] * .6 - .22], () => m.box([0, 0, 0], [.52, .40, .02], .003)); m.color(0x15171a).set(.5, 0).tube([[-.8, 2.0, 0], [-.8, 2.14, 0]], .012, 8); M.station = m.done(50); const c = new Mesh(); c.color(0x15171a).set(.5); for (let k = 0; k < 3; k++) { const a = k * 2.094; c.tube([[0, 0, 0], [Math.cos(a) * .12, 0, Math.sin(a) * .12]], .004, 5).ball([Math.cos(a) * .13, 0, Math.sin(a) * .13], .030, 9, 6); } M.cups = c.done(60);
    }
    { // 人的头和帽子（身子在 people-data.js；早饭桌边三个人的身子在 camp.js）
      // 头和帽子单独画，才能转头看人、眨眼、说话，也能随意搭配
      FACES.forEach((o, k) => { const f = () => head(o, 1, 1); M['head' + k] = f(); M['head' + k].low = lowOf(f); M['head' + k].lk = 24; });
      HATS.forEach((c, k) => { const f = () => { const m = new Mesh(); hat(m, c, k !== 1 && k !== 2); return m.done(58); }; M['hat' + k] = f(); M['hat' + k].low = lowOf(f); });
      { const m = new Mesh(); m.color(0x1a1c20).set(.4, 0, 0, 16).box([0, .043, -.0985], [.040, .028, .019], .005).color([1, .93, .8], 1).set(.2, 0, 0, 0).ball([0, .043, -.1095], [.012, .0105, .005], 12, 7); M.hatlamp = m.done(50); }
      const a = new Mesh(); a.color([1, 1, 1]).set(.4, 0, 0, 7).tube(Array.from({ length: 31 }, (_, k) => { const t = k / 30; return [t * .06 * Math.sin(t * 3), t * .46, 0]; }), t => lerp(.084, .060, t) * puffy(t, 6) * dome0(t, .16), 20, { uv: (q, b) => [b * .42, q * 6] }); a.color(0x8a2f2a).set(.95, 0, 0, 14).with(p => p, () => a.ball([.0, .525, 0], [.054, .070, .034], 16, 11)); a.tube(spline([[.04, .505, 0], [.072, .528, -.006], [.082, .556, -.010]], 4), t => .0175 * (t > .95 ? .6 : 1), 12); M.wave = a.done(60);
    }
    for (let k = 0; k < 4; k++) { const f = rockF(40 + k * 7); M['rock' + k] = solid(f, [-1.4, -.6, -1.4], [1.4, 1.35, 1.4], [26, 18, 26], 3); M['rock' + k].low = solid(f, [-1.4, -.6, -1.4], [1.4, 1.35, 1.4], [11, 8, 11], 3); }
    for (let k = 0; k < 5; k++) { const f = capped(seracF(91 + k * 13)); M['serac' + k] = solid(f, [-2, -.7, -2], [2, 3.75, 2], [38, 44, 38], 4, null, 0, false, true); M['serac' + k].low = solid(f, [-2, -.7, -2], [2, 3.75, 2], [14, 18, 14], 4, null, 0, false, true); }
    for (let k = 0; k < 2; k++) M['arch' + k] = solid(capped(archF(7 + k * 5)), [-9.2, -1.6, -3.4], [9.2, 8.6, 3.4], [76, 44, 30], 4, null, 0, false, true);
    // 0–6 是连成片的，7–9 是单独一座（立在路中间的用它，脚印小）
    for (let k = 0; k < 10; k++) { const so = k > 6, f = spireF(311 + k * 17, so), a = so ? [-1.7, -.6, -1.5] : [-3.4, -.6, -2.2], b = so ? [1.7, 4.75, 2.0] : [3.4, 5.6, 2.6], n = so ? [34, 60, 36] : [62, 66, 46]; M['spire' + k] = solid(f, a, b, n, 4, null, .95, true, true); const lo = q => solid(f, a, b, n.map(v => Math.round(v * q)), 4, null, .95, true, true), l = M['spire' + k].low = lo(.5); l.low = lo(.25); l.lk = 34; M['spire' + k].lk = 12; }
    for (let k = 0; k < 3; k++) { const f = capped(wallF(23 + k * 11)); M['icewall' + k] = solid(f, [-3.6, -2, -7.6], [3, 21, 7.6], [22, 74, 50], 4, null, 0, false, true); M['icewall' + k].low = solid(f, [-3.6, -2, -7.6], [3, 21, 7.6], [9, 26, 18], 4, null, 0, false, true); }
    { const m = new Mesh(); m.color(0x17191d).set(.5).tube([[0, -.3, 0], [0, 1.92, 0]], .017, 10); m.color([1, 1, 1], .85).set(.3, 0, 0, 2).tube([[0, 1.62, 0], [0, 1.9, 0]], .024, 10); m.color([1, 1, 1], .10).set(.7, 0, 0, 5); const R = SKI.ATLAS.gate; cloth(m, .02, 1.55, .62, .42, (a, b) => [lerp(R[0], R[2], a), lerp(R[1], R[3], b)], 8, 4, .13, true); m.color(0x17191d).set(.6, 0, 0, 0).ball([0, 1.92, 0], .022, 8, 5); M.gate = m.done(60); }
    { const m = new Mesh(); m.color(0x9aa0a6).set(.35, .8).tube([[0, -.4, 0], [0, 5.6, 0]], t => lerp(.045, .028, t), 12); for (let k = 0; k < 3; k++) { const a = k * 2.09; m.tube([[0, 3.2, 0], [Math.cos(a) * 1.3, -.2, Math.sin(a) * 1.3]], .012, 6); } m.color([1, .62, .28], 1).set(.3).ball([0, 5.62, 0], .10, 12, 8); M.mast = m.done(60); }
    { // 经幡：两端固定、中间下垂的绳子，横向按实例拉伸
      const m = new Mesh(), N = 25, sag = t => -1.5 * (1 - Math.pow(t * 2 - 1, 2)) * .55; m.color(0xcfc8b8).set(.9).tube(Array.from({ length: 41 }, (_, k) => [k / 40 - .5, sag(k / 40), 0]), .006, 5, { open: true });
      m.color([1, 1, 1], .03).set(.85, 0, 0, 1); for (let k = 0; k < N; k++) { const R = SKI.ATLAS.flag(k % 5), t = (k + .14) / N, w = .72 / N; m.with(p => [p[0], p[1] + sag(t + w / 2), p[2]], () => cloth(m, t - .5, 0, w, .42, (a, b) => [lerp(R[0], R[2], a), lerp(R[1], R[3], b)], 3, 4, .22)); } M.flagline = m.done(60);
    }
    { // 峰顶：测量觇标 + 缠在下面的经幡和哈达
      const m = new Mesh(); m.color(0xb5231f).set(.4, .3).tube([[0, -.4, 0], [0, 2.15, 0]], .024, 10); for (let k = 0; k < 3; k++) { const a = k * 2.09 + .4; m.color(0xc4c8cc).set(.3, .9).tube([[0, 1.5, 0], [Math.cos(a) * .7, -.15, Math.sin(a) * .7]], .012, 8); } m.color(0xe3b51f).set(.4).ball([0, 2.2, 0], .07, 12, 8);
      const r = rng(3); for (let k = 0; k < 26; k++) { const R = SKI.ATLAS.flag(k % 5), a = r() * 6.28, y = .15 + r() * .75; m.color([1, 1, 1]).set(.85, 0, 0, 1).with(p => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[2] * s, p[1] + y, p[0] * s + p[2] * c]; }, () => cloth(m, .02 + r() * .05, 0, .34 + r() * .2, .3, (u, v) => [lerp(R[0], R[2], u), lerp(R[1], R[3], v)], 4, 3, .12, true)); }
      M.summit = m.done(60);
    }
    { // 帐篷：骨架撑起的穹顶，亮灯时布面透光
      const m = new Mesh(), W = 1.15, D = 1.4, H = 1.18, R = SKI.ATLAS.tent, rings = []; m.color([1, 1, 1], .5).set(.75, 0, 0, 5);
      for (let j = 0; j <= 10; j++) { const v = j / 10 * Math.PI / 2, ring = []; for (let k = 0; k < 24; k++) { const u = k / 24 * Math.PI * 2, rib = 1 - .035 * Math.pow(Math.abs(Math.sin(u * 3)), .6); ring.push([Math.cos(u) * W * Math.pow(Math.cos(v), .55) * rib, Math.sin(v) * H * rib - .05, Math.sin(u) * D * Math.pow(Math.cos(v), .55) * rib]); } rings.push(ring); }
      for (let q = 0; q < 4; q++) m.loft(rings.map(o => { const e = []; for (let k = 0; k <= 6; k++) e.push(o[(q * 6 + 6 - k) % 24]); return e; }), false, (a, b) => [lerp(R[0], R[2], b), lerp(R[3], R[1], a)]);   // 分四片，字样不会在接缝处翻面
      m.color(0x16181c).set(.5, 0, 0, 0); for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, P = []; for (let j = 0; j <= 20; j++) { const v = j / 20 * Math.PI; P.push([Math.cos(a) * Math.cos(v) * W * 1.012, Math.sin(v) * H * 1.012 - .05, Math.sin(a) * Math.cos(v) * D * 1.012]); } m.tube(P.map(p => { const e = Math.pow(Math.abs(Math.hypot(p[0] / W, p[2] / D)), -.45); return [p[0] * Math.min(e, 1.6), p[1], p[2] * Math.min(e, 1.6)]; }), .014, 6); }
      m.color(0xb9bec4).set(.8); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + .5; m.tube([[Math.cos(a) * W * .8, .72, Math.sin(a) * D * .8], [Math.cos(a) * W * 1.9, -.1, Math.sin(a) * D * 1.8]], .005, 4); }
      M.tent = m.done(60);
    }
    { // 两架并排的铝梯，前后方向按实例拉伸
      const m = new Mesh().color(0xc9ced4).set(.28, 1), n = 15; for (const x of [-.86, -.44, .44, .86]) m.box([x, 0, 0], [.035, .07, 1], .004); for (const c of [-.65, .65]) for (let k = 0; k < n; k++) m.with(p => [p[0] + c, p[1], p[2] * .14 + (k + .5) / n - .5], () => m.box([0, 0, 0], [.4, .03, .16], .006)); for (const c of [0]) for (let k = 0; k < n; k++) m.with(p => [p[0] + c, p[1], p[2] * .14 + (k + .5) / n - .5], () => m.box([0, .0, 0], [.86, .03, .16], .006)); M.ladder = m.done(30);
    }
    { const m = new Mesh(); m.color(0xc9a86a).set(.8).tube([[0, -.2, 0], [0, 1.05, 0]], .009, 6); m.color([1, .42, .12], .12).set(.6); cloth(m, .008, 1.03, .2, .13, () => [0, 0], 3, 2, .05, true); m.color([1, 1, .9], .55).set(.2).tube([[0, .8, 0], [0, .88, 0]], .013, 8); M.wand = m.done(60); }
    { // 牛皮鼓：木鼓身、铜圈、绷绳，架在三脚架上，旁边挂一根弯槌
      const m = new Mesh(); m.with(p => [p[0], p[2] * .94 + p[1] * .34 + .86, -p[1] * .94 + p[2] * .34], () => { m.color(0x8a2f22).set(.45, 0, 0, 16).tube(Array.from({ length: 13 }, (_, k) => [0, -.15 + k * .025, 0]), t => .335 + .035 * Math.sin(t * 3.14), 36); m.color(0xd9c49a).set(.75, 0, 0, 8); for (const s of [-1, 1]) m.ball([0, s * .150, 0], [.332, .018, .332], 36, 6); m.color(0xb98a3a).set(.3, 1, 0, 10); for (const s of [-1, 1]) m.tube(Array.from({ length: 41 }, (_, k) => { const a = k / 40 * 6.283; return [Math.cos(a) * .342, s * .146, Math.sin(a) * .342]; }), .012, 8, { open: true }); m.color(0xe6dcc4).set(.9, 0, 0, 13); for (let k = 0; k < 24; k++) { const a = k / 12 * 3.1416, b = a + .131 * (k & 1 ? 1 : -1); m.tube([[Math.cos(a) * .350, -.14, Math.sin(a) * .350], [Math.cos((a + b) / 2) * .378, 0, Math.sin((a + b) / 2) * .378], [Math.cos(b) * .350, .14, Math.sin(b) * .350]], .0045, 5); } });
      m.color(0x5d4027).set(.75, 0, 0, 0); for (const [x, z] of [[-.40, -.30], [.40, -.30], [0, .46]]) m.tube([[x * 1.25, -.2, z * 1.25], [x * .55, .62, z * .55], [x * .30, 1.02, z * .30]], .022, 9); m.color(0x7a5634).tube(spline([[.46, 1.10, -.05], [.50, .86, -.09], [.47, .66, -.12], [.38, .56, -.13]], 6), .011, 9); m.color(0x3a2a1e).set(.85, 0, 0, 8).ball([.36, .55, -.13], [.045, .035, .035], 12, 9); M.drum = m.done(50);
    }
    { // 头灯电池：一节厚电池盒，插头线，四格绿灯
      const m = new Mesh(); m.with(p => [p[0] * 2.3, p[1] * 2.3 + .30, p[2] * 2.3], () => { m.color(0x1d2126).set(.42, 0, 0, 16).box([0, 0, 0], [.098, .150, .052], .014); m.color(0x33383f).box([0, .083, 0], [.090, .024, .046], .008); m.color(0xd9502f).set(.45, 0, 0, 16).box([0, -.030, -.0275], [.070, .050, .004], .002); m.color([.30, 1, .45], 1).set(.3); for (let k = 0; k < 4; k++) for (const z of [-.0275, .0275]) m.box([-.027 + k * .018, .035, z], [.012, .026, .004], .001); m.color(0x15171b).set(.6, 0, 0, 13).tube(spline([[.02, .094, 0], [.03, .125, .004], [.062, .128, .006], [.070, .085, .004]], 6), .0055, 8); m.color(0xb8bec6).set(.25, 1, 0, 10).tube([[.070, .085, .004], [.070, .066, .004]], .008, 10); }); M.batt = m.done(50);
    }
    { const m = new Mesh(); m.with(p => [p[0] * 1.5, p[1] * 1.5, p[2] * 1.5], () => bottle(m, 2)); m.color([.35, .85, 1], 1).set(.2).tube([[0, .30, 0], [0, .325, 0]], .1, 18, { open: true }).tube([[0, .62, 0], [0, .645, 0]], .1, 18, { open: true }); M.o2 = m.done(50); }
    { const m = new Mesh(); m.with(p => { const c = .32, s = .95; return [p[0], p[1] * c - p[2] * s + .05, p[1] * s + p[2] * c - .25].map(v => v * 1.15); }, () => { bottle(m, 1); m.color(0x9a5a30).set(.9).tube([[0, .15, 0], [0, .2, 0]], .0632, 18, { open: true }).tube([[0, .33, 0], [0, .345, 0]], .0632, 18, { open: true }); }); M.junk = m.done(50); }
    { // 影子对手：半透明的滑雪者
      Mesh.skip = 2; const m = new Mesh(); person(m, { suit: 0x9fd8ff, helmet: 2, wide: .13, noBoots: 1, hands: s => [s * .34, .98, -.38] }); for (const s of [-1, 1]) { m.with(p => [p[0] + s * .13, p[1], p[2]], () => { ski(m, 4); boot(m, 4, 0x9fd8ff, .3); }); m.with(p => [p[0] + s * .35, p[1] * .98 + p[2] * .3 + .98, p[2] * .9 - p[1] * .55 - .38], () => pole(m, 4)); } M.ghost = m.done(55); Mesh.skip = 1;
    }
    for (const bd of [0, 1]) { // 幻影：同一个人，但能动。颜色那几位改存“这个点归谁管”——x 手臂、y 上身、z 雪杖，姿势在着色器里摆
      Mesh.skip = 2; const m = new Mesh(), arm = []; person(m, { suit: 0xffffff, helmet: 2, wide: bd ? .24 : .13, noBoots: 1, arm, hands: s => bd ? [s * .50, 1.02, -.20] : [s * .34, .98, -.38] }); const n0 = m.n; if (bd) { const B = SKI.BOARD, tn = q => [q[2], q[1], -q[0]]; m.with(tn, () => { B.board(m, 4, 0); for (const k of [0, 1]) m.with(B.footAt(k), () => B.softBoot(m, 4)); }); } else for (const s of [-1, 1]) m.with(p => [p[0] + s * .13, p[1], p[2]], () => { ski(m, 4); boot(m, 4, 0xffffff, .3); }); const n1 = m.n;
      if (!bd) for (const s of [-1, 1]) m.with(p => [p[0] + s * .35, p[1] * .98 + p[2] * .3 + .98, p[2] * .9 - p[1] * .55 - .38], () => pole(m, 4)); Mesh.skip = 1;
      const A = [.185, 1.30, 0], D = V.sub([.38, .98, .04], A), dd = V.dot(D, D);
      for (let i = 0; i < m.n; i++) { const o = i * STRIDE, y = m.v[o + 1], p = [Math.abs(m.v[o]), y, m.v[o + 2]], r = arm.some(q => i >= q[0] && i < q[1]), pl = i >= n1 ? 1 : 0; let a = pl, top = pl; if (r) { a = smooth(-.05, .40, V.dot(V.sub(p, A), D) / dd); top = 1; } else if (i < n0) top = smooth(.80, .92, y); m.v[o + 8] = a; m.v[o + 9] = top; m.v[o + 10] = pl; }
      M[bd ? 'phanb' : 'phan'] = m.done(55);
    }
    return M;
  };
  // ---------- 早饭：炖菜、土豆饼、酥油茶，和围着炉子的人 ----------
  SKI.buildSupper = function () {
    // 深度是按顶点算的，贴着镜头的长木板要切碎，不然远近会乱
    const tess = (m, L) => { const v = m.v, I = m.i, out = [], mid = new Map(), len = (a, b) => Math.hypot(v[a * STRIDE] - v[b * STRIDE], v[a * STRIDE + 1] - v[b * STRIDE + 1], v[a * STRIDE + 2] - v[b * STRIDE + 2]), half = (a, b) => { const k = a < b ? a * 1e6 + b : b * 1e6 + a; let q = mid.get(k); if (q === undefined) { q = v.length / STRIDE; for (let j = 0; j < STRIDE; j++) v.push((v[a * STRIDE + j] + v[b * STRIDE + j]) / 2); mid.set(k, q); } return q; }, st = []; for (let i = 0; i < I.length; i += 3) st.push([I[i], I[i + 1], I[i + 2]]); while (st.length) { const [a, b, c] = st.pop(), x = len(a, b), y = len(b, c), z = len(c, a), q = Math.max(x, y, z); if (q <= L) { out.push(a, b, c); continue; } if (q === x) { const h = half(a, b); st.push([a, h, c], [h, b, c]); } else if (q === y) { const h = half(b, c); st.push([a, b, h], [a, h, c]); } else { const h = half(c, a); st.push([a, b, h], [h, b, c]); } } m.i = out; return m; };
    const M = {}, one = (fn, c, L) => { const m = new Mesh(); fn(m); if (L) tess(m, L); return m.done(c || 55); }, circ = (y, r, n, f) => Array.from({ length: n || 44 }, (_, k) => { const a = -k / (n || 44) * 6.283, q = f ? f(a) : 1; return [Math.cos(a) * r * q, y, Math.sin(a) * r * q]; });
    const lathe = (m, P, n) => { const L = P.reduce((a, q, i) => i ? a + Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1]) : 0, 0), C = 6.283 * Math.max(...P.map(q => q[1])); return m.loft(P.map(([y, r]) => circ(y, r, n)), true, (a, b) => [b * C, a * L + .001]); };
    FACES.forEach((o, k) => { M['head' + k] = head(o, 1, 1.6); });
    HATS.forEach((c, k) => { M['hat' + k] = one(m => hat(m, c, k !== 1 && k !== 2)); });
    M.coat = one(m => torso(m, .58, 1.02), 60);
    M.scarf = one(m => { m.color([1, 1, 1]).set(.95, 0, 0, 14).tube(Array.from({ length: 33 }, (_, k) => { const u = k / 32 * 6.283; return [Math.cos(u) * .088, .012 * Math.sin(u), Math.sin(u) * .086]; }), [.034, .040], 14, { open: true, uv: (a, b) => [b * 14, a * 60] }); // 垂下来的那一头贴着胸口走：先量衣服鼓到哪儿，再搭在外面，不然会被棉胆切成两截
      const cv = M.coat.v, front = (x, y) => { let z = 9, n = 0, s = 0; for (let i = 0; i < cv.length; i += STRIDE) { const dx = cv[i] - x, dy = cv[i + 1] - y; if (cv[i + 2] < -.05 && Math.abs(dx) < .030 && Math.abs(dy) < .034) { z = Math.min(z, cv[i + 2]); s += cv[i + 2]; n++; } } return n ? z * .7 + s / n * .3 : -.17; };
      const Z = [], rows = 26, x0 = t => .046 + .022 * t; for (let j = 0; j <= rows; j++) { const t = j / rows, y = .565 - .315 * t; Z.push(front(x0(t), y)); } for (let k = 0; k < 3; k++) for (let j = 1; j < rows; j++) Z[j] = Math.min(Z[j], (Z[j - 1] + Z[j + 1]) / 2);
      const row = (j, back) => { const t = j / rows, y = .565 - .315 * t; return Array.from({ length: 13 }, (_, i) => { const u = i / 6 - 1, w = .034 * (1 - .10 * Math.sin(t * 3)), e = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 5))); return [x0(t) + u * w, y - .575, lerp(Z[j], -.125, smooth(.10, 0, t)) + .035 + (back ? .004 : -.004 - .012 * e) + .0015 * Math.sin(u * 5 + t * 9)]; }); };
      const uv = (a, b) => [a * 88, b * 11]; m.loft(Array.from({ length: rows + 1 }, (_, j) => row(j).reverse()), false, uv).loft(Array.from({ length: rows + 1 }, (_, j) => row(j, 1)), false, uv); for (let i = 0; i <= 8; i++) { const p = row(rows)[1 + Math.round(i * 10 / 8)]; m.tube(spline([[p[0], p[1] + .004, p[2] + .004], [p[0] + .002 * Math.sin(i * 7), p[1] - .018, p[2] + .003], [p[0] + .004 * Math.sin(i * 5), p[1] - .036, p[2] + .007]], 4), [.0036, .0030], 6); } });
    M.limbT = one(m => limb(m, [1, 1, 1], 5, .80, 1));
// 邦典：已婚妇女系在身前的横条围裙。三幅窄布拼成，每幅的条纹互相错开半格
    M.apron = one(m => { const C = [0xa8232c, 0x1f6b4a, 0xe0a52e, 0x27407f, 0xd9552a, 0xe9e2cf, 0x6b2a5e, 0x1e8a8c, 0xc23a58, 0x2b2430], top = .055, bot = -.56, R = (u, y) => { const t = (top - y) / (top - bot), r = .188 + .075 * t + .006 * Math.sin(u * 9 + t * 3) * t; return [Math.sin(u) * r, y, -Math.cos(u) * r * .92 - .004]; };
      for (let p = 0; p < 3; p++) { const u0 = -.80 + p * .5333, u1 = u0 + .5333; let y = top, i = p * 3; while (y > bot + .001) { const h = Math.min(y - bot, .0095 + .0125 * Math.abs(Math.sin(i * 2.7 + 1))), c = C[(i * 3 + (i >> 2)) % C.length], y1 = y - h; m.color(c).set(.92, 0, 0, 0).loft([y1, y].map(v => Array.from({ length: 9 }, (_, k) => { const q = R(lerp(u0 + .006, u1 - .006, k / 8), v); return q; })), false); y = y1; i++; } }
      m.color(0x2b1c22).set(.9, 0, 0, 0); for (let p = 0; p < 4; p++) { const u = -.80 + p * .5333; m.tube(Array.from({ length: 16 }, (_, k) => { const q = R(u, lerp(top, bot, k / 15)); return [q[0], q[1], q[2] - .001]; }), .0030, 6); } m.tube(Array.from({ length: 24 }, (_, k) => { const q = R(lerp(-.80, .80, k / 23), bot); return q; }), .0042, 6); m.color(0xc8893a).set(.8, 0, 0, 0).tube(Array.from({ length: 49 }, (_, k) => { const u = k / 48 * 6.283, q = R(u, top + .006); return [q[0], q[1], q[2]]; }), [.006, .017], 8, { open: true, up: [0, 1, 0] }); });
    // 深色长袍的下摆
    M.robe = one(m => { m.color(0x2a1a20).set(.95, 0, 0, 0); m.loft(Array.from({ length: 19 }, (_, j) => { const t = j / 18, y = lerp(.12, -.82, t); return Array.from({ length: 49 }, (_, k) => { const u = k / 48 * 6.283, r = .180 + .085 * Math.pow(t, .8) + .009 * Math.sin(u * 8 + t * 2) * t + .004 * Math.sin(u * 19) * t; return [Math.sin(u) * r, y, -Math.cos(u) * r * .92]; }); }).reverse(), false); m.color(0x8a2430).set(.9).tube(Array.from({ length: 49 }, (_, k) => { const u = k / 48 * 6.283, r = .265 + .009 * Math.sin(u * 8 + 2); return [Math.sin(u) * r, -.815, -Math.cos(u) * r * .92]; }), .006, 6, { open: true }); });
    // 手：掌心朝下、手指朝 -Z。open 越小越伸开
    const fist = (m, s, c, open, knit) => { const U = knit ? (a, b) => [a * 26, b * 16] : () => [9, 9]; m.color(c).set(.55, knit ? 0 : 1, 0, knit ? 14 : 15); const L = [[.041, .070], [.0140, .077], [-.0140, .073], [-.040, .058]]; m.loft(Array.from({ length: 13 }, (_, j) => { const v = j / 12 * Math.PI; return Array.from({ length: 22 }, (_, k) => { const u = -k / 22 * 6.283; return [Math.cos(u) * Math.sin(v) * .053, Math.sin(u) * Math.sin(v) * .0235, .015 - Math.cos(v) * -.054]; }); }), true, U); L.forEach(([x, l], i) => { const P = []; for (let k = 0; k <= 12; k++) { const t = k / 12, a = open * (.35 + 1.9 * t) * t; P.push([x * (1 + .10 * t), -.002 - Math.sin(a) * l * t * .9, -.020 - Math.cos(a * .8) * l * t]); } m.tube(P, t => (.0134 - (i === 3 ? .0018 : 0)) * (1 - .16 * t) * (1 + .035 * Math.cos(t * 14)) * (t > .97 ? .5 : t > .9 ? .85 : 1), 14, { uv: U }); }); m.tube(spline([[s * .032, -.004, .038], [s * .062, -.012, .008], [s * .061, -.024 * open - .004, -.022], [s * .046, -.038 * open - .006, -.042]], 5), t => .0155 * (1 - .18 * t) * (t > .97 ? .5 : t > .9 ? .85 : 1), 14, { uv: U }); m.tube([[0, 0, .045], [0, .002, .085], [0, .004, .13]], t => [lerp(.033, .031, t), lerp(.025, .027, t)], 18, { uv: U }); };
    M.palmR = one(m => fist(m, -1, 0xa88168, .75)); M.palmL = one(m => fist(m, 1, 0xa88168, .75)); M.flatR = one(m => fist(m, -1, 0xc49c80, .22)); M.myR = one(m => fist(m, -1, 0x3f444c, 1.05, 1)); M.myL = one(m => fist(m, 1, 0x3f444c, .62, 1));
    // 粗陶碗：外面半截露着陶胎，里面上了釉
    M.bowl = one(m => { m.color(0x7a5a40).set(.6, 8, 0, 17); lathe(m, [[0, .036], [.003, .0405], [.010, .0415], [.012, .0445], [.018, .0545], [.030, .0705]], 56); m.color(0xd9ccb4).set(.2, 8, 0, 17); lathe(m, [[.030, .0705], [.046, .0835], [.062, .0915], [.076, .0955], [.0795, .0958], [.0812, .0945], [.0805, .0926], [.074, .0905], [.058, .0850], [.040, .0725], [.026, .0520], [.020, .0300], [.019, .0010]], 56); m.color(0x4a2a18).set(.2, 8, 0, 17); lathe(m, [[.0775, .0961], [.0800, .0963], [.0818, .0947], [.0812, .0922], [.0790, .0921]], 56); }, 42);
    // 炖菜：原点在汤面中心，汤面半径 .090
    const rot = (r) => { const a = r() * 6.283, b = (r() - .5) * 1.4, c = r() * 6.283, X = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)], t = V.norm(V.cross(X, [Math.cos(c), .3, Math.sin(c)])); return [X, t, V.cross(X, t)]; };
    const chunk = (c, h, R, k, amp, sd) => (x, y, z) => { const p = [x - c[0], y - c[1], z - c[2]], d = Math.hypot(...p); if (d > .045) return d - .036; const q = R.map((v, i) => Math.abs(V.dot(v, p)) - h[i] + k), o = Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(0, Math.max(...q)) - k; return o + amp * (noise(x * 95 + sd, z * 95 + y * 60) + .5 * noise(x * 210 + sd, z * 210 + y * 170)); };
    const pile = (list, paint, kind, col) => { const f = (x, y, z) => { let d = 9; for (const q of list) { const e = q(x, y, z); if (e < d) d = e; } return Math.max(d, -.009 - y); }, s = solid(f, [-.092, -.010, -.092], [.092, .034, .092], [108, 26, 108], 17, paint, .35); for (let i = 0; i < s.v.length; i += STRIDE) s.v[i + 13] = kind; return s; };
    const r = rng(21), spud = [], meat = [], put = (a, d, y) => [Math.cos(a) * d, y, Math.sin(a) * d];
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 * 2.3 + r() * .5, d = k < 3 ? .018 + r() * .012 : .044 + r() * .024; spud.push(chunk(put(a, d, k < 3 ? .012 : .001 + r() * .005), [.0135 + r() * .004, .0105 + r() * .003, .0125 + r() * .004], rot(r), .0062, .0011, k * 3)); }
    for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 * 1.7 + 1.1 + r() * .5, d = k < 3 ? .012 + r() * .018 : .038 + r() * .030; meat.push(chunk(put(a, d, k < 3 ? .017 : .003 + r() * .005), [.0145 + r() * .005, .0085 + r() * .003, .0105 + r() * .003], rot(r), .0036, .0019, k * 5 + 40)); }
    const spudC = (x, y, z) => V.mul(hex(0xe6bf62), .92 + .14 * noise(x * 60, z * 60 + y * 30)), meatC = (x, y, z) => V.mul(hex(0x7a4326), .85 + .35 * noise(x * 50 + 9, z * 50 + y * 40));
    for (let q = 0; q < 3; q++) { M['spud' + q] = pile(spud.filter((_, i) => i % 3 === q), spudC, 1); M['meat' + q] = pile(meat.filter((_, i) => i % 3 === q), meatC, 2); }   // 分三拨，吃着吃着就少了
    M.broth = one(m => { m.color(0xffffff).set(.1, 0, 0, 17); const R = []; for (let j = 0; j <= 7; j++) { const t = j / 7; R.push(circ(t > .9 ? .0016 : 0, .0905 * Math.pow(t, .8) + .0002, 48)); } m.loft(R.reverse(), true, () => [1, 0]); }, 70);
    M.garnish = one(m => { // 手揪面片、青菜、葱花、辣椒碎
      for (let k = 0; k < 11; k++) { const a = k / 11 * 6.283 * 3.1 + r(), d = .012 + r() * .056, c = put(a, d, .006 + (.060 - d) * .20 + r() * .003), q = r() * 6.283, l = .016 + r() * .007, w = .0098 + r() * .003, dx = Math.cos(q), dz = Math.sin(q), b = .004 + r() * .005, tw = (r() - .5) * 1.4; m.color([.74, .55, .31]).set(.35, 1, 0, 17).tube(Array.from({ length: 13 }, (_, i) => { const t = i / 12 * 2 - 1; return [c[0] + dx * t * l, c[1] + b * (1 - t * t * 1.6) + .0012 * Math.sin(t * 5 + k), c[2] + dz * t * l]; }), t => { const e = Math.sqrt(Math.max(.02, 1 - Math.pow(Math.abs(t * 2 - 1), 5))); return [w * e * (1 + .12 * Math.sin(t * 9 + k)), .00135]; }, 16, { up: V.norm([-dz * tw * .4, 1, dx * tw * .4]) }); }
      for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283 * 2.1 + .4 + r() * .6, d = .016 + r() * .054, c = put(a, d, .009 + (.062 - d) * .20), q = r() * 6.283, l = .021 + r() * .010, w = .0115 + r() * .004, A = []; m.color(V.mul(hex([0x2f7a22, 0x3f8f2a, 0x256b20][k % 3]), .9 + r() * .3)).set(.3, 3, 0, 17); for (let i = 0; i <= 14; i++) { const t = i / 14, e = Math.sin(Math.pow(t, .75) * Math.PI) * .98 + .06, y = .0075 * Math.sin(t * 2.6) - .010 * t * t; A.push(Array.from({ length: 11 }, (_, j) => { const u = j / 5 - 1, x = (t - .4) * l * 2, z = u * w * e, h = y + .0052 * u * u * e + .0020 * Math.sin(t * 13 + u * 3) * Math.abs(u); return [c[0] + Math.cos(q) * x - Math.sin(q) * z, c[1] + h, c[2] + Math.sin(q) * x + Math.cos(q) * z]; })); } m.loft(A, false, (s, t) => [s, t]); }
      for (let k = 0; k < 26; k++) { const a = r() * 6.283, d = r() * .076, y = .003 + Math.max(0, .055 - d) * .36, q = r() * 6.283, tl = (r() - .5) * .9, R = .0026 + r() * .0016, c = put(a, d, y); m.color(V.mul(hex(k % 3 ? 0x7cc043 : 0xc9e08a), .9 + r() * .3)).set(.25, 3, 0, 17); const P = Array.from({ length: 17 }, (_, i) => { const u = i / 16 * 6.283; return [c[0] + Math.cos(u) * R, c[1] + Math.sin(u + q) * R * tl, c[2] + Math.sin(u) * R]; }); m.tube(P, [.0007, .0013], 7, { open: true, uv: () => [.3, .2] }); }
      for (let k = 0; k < 16; k++) { const a = r() * 6.283, d = r() * .074, c = put(a, d, .0025 + Math.max(0, .055 - d) * .36); m.color(k % 4 ? 0xb3200f : 0xd9b25a).set(.2, 10, 0, 17).ball(c, [.0013 + r() * .0014, .0007, .0011 + r() * .0010], 8, 5); }
    }, 60);
    M.spoon = one(m => { m.color(0x9a6a3c).set(.45, 7, 0, 17).tube(spline([[0, .003, .205], [0, .005, .15], [0, .004, .08], [0, .001, .02], [0, -.004, -.008]], 6), t => [lerp(.0085, .0058, Math.sin(Math.min(1, t * 1.25) * 1.57)), .0042], 14); const S = [], S2 = []; for (let j = 0; j <= 16; j++) { const t = j / 16, w = .0235 * Math.sqrt(Math.max(.015, 1 - Math.pow(t * 2 - 1, 2))) * (1 - .10 * t), row = d => Array.from({ length: 11 }, (_, i) => { const k = i / 5 - 1; return [k * (w + d), -.0015 - (.0115 + d) * (1 - k * k) * Math.pow(Math.sin(Math.max(.04, t) * 3.10), .8) - (d ? .0005 : 0), -.005 - t * .060]; }); S.push(row(0)); S2.push(row(.0026).reverse()); } m.loft(S, false).loft(S2, false); }, 50);
    // 勺里的一口：汤，加上一块土豆 / 一块肉 / 一片揪面片
    const leaf = (m, c, l) => m.color(0x3f8f2a).set(.3, 3, 0, 17).tube([[c[0] - l, c[1], c[2] - .002], [c[0], c[1] + .003, c[2] - .004], [c[0] + l, c[1] + .001, c[2]]], [.0048, .0007], 8, { uv: (a, b) => [a, b] });
    const bite1 = (c, h, sd, paint, kind) => { const f = chunk([0, 0, 0], h, rot(r), kind === 2 ? .0034 : .0058, kind === 2 ? .0018 : .0010, sd), s = solid(f, [-.02, -.016, -.02], [.02, .016, .02], [34, 28, 34], 17, paint, .35); for (let i = 0; i < s.v.length; i += STRIDE) { s.v[i] += c[0]; s.v[i + 1] += c[1]; s.v[i + 2] += c[2]; s.v[i + 13] = kind; } return s; };
    M.sip = one(m => { m.color(0xffffff).set(.1, 0, 0, 17).loft([0, .35, .7, 1].map(t => circ(t > .9 ? .0004 : 0, .0205 * t + .0002, 24).map(p => [p[0] * .96, p[1] - .0030, p[2] * 1.28 - .035])).reverse(), true, () => [1, 0]); });
    M.bit0 = bite1([.002, .0035, -.036], [.0125, .0088, .0112], 71, spudC, 1); M.bit1 = bite1([-.001, .0025, -.035], [.0132, .0078, .0098], 83, meatC, 2);
    M.bit2 = one(m => { m.color([.74, .55, .31]).set(.35, 1, 0, 17).tube([[-.019, .000, -.030], [-.010, .0052, -.033], [.002, .0062, -.036], [.013, .0030, -.038], [.019, -.004, -.039]], t => [.0112 * Math.sqrt(Math.max(.05, 1 - Math.pow(Math.abs(t * 2 - 1), 4))), .0014], 16); leaf(m, [.002, .0085, -.030], .010); });
    M.dash = one(m => { leaf(m, [-.007, .0060, -.050], .008); m.color(0x7cc043).set(.25, 3, 0, 17); for (const c of [[.010, .002, -.024], [-.011, .002, -.026], [.004, .002, -.056]]) m.tube(Array.from({ length: 13 }, (_, i) => { const u = i / 12 * 6.283; return [c[0] + Math.cos(u) * .0032, c[1], c[2] + Math.sin(u) * .0032]; }), [.0007, .0013], 7, { open: true, uv: () => [.3, .2] }); m.color(0xb3200f).set(.2, 10, 0, 17).ball([.011, .0015, -.046], [.0016, .0009, .0013], 8, 5); });
    // 土豆饼：三张摞着，边缘煎得参差焦脆；上面一块正在化的黄油
    const cake = (m, y, R, sd, th) => { const rim = a => 1 + .055 * noise(Math.cos(a) * 2.2 + sd, Math.sin(a) * 2.2) + .030 * noise(Math.cos(a) * 9 + sd, Math.sin(a) * 9) + .014 * noise(Math.cos(a) * 25, Math.sin(a) * 25 + sd), ox = .005 * Math.sin(sd * 3), oz = .005 * Math.cos(sd * 5), hh = (x, z) => .0011 * noise(x * 300 + sd, z * 300) + .0024 * noise(x * 60, z * 60 + sd), L = []; for (let j = 0; j <= 15; j++) { const t = j / 15; L.push(circ(0, R * t + .0003, 64, a => lerp(1, rim(a), t)).map(p => [p[0] + ox, y + th * (t > .97 ? .52 : t > .9 ? .86 : 1) + hh(p[0], p[2]) - .0045 * Math.pow(t, 4), p[2] + oz])); } for (const [t, h] of [[1.0, .22], [.96, .02], [.6, 0]]) L.push(circ(0, R * t, 64, a => lerp(1, rim(a), t)).map(p => [p[0] + ox, y + th * h - (t > .95 ? .0045 : 0), p[2] + oz])); m.color([1, 1, 1]).set(.5, 4, 0, 17).loft(L.reverse(), true); };
    // 撕开的饼：角度从 a0 到 a1，半径从 r0(a) 到 r1(a)；撕口露出里面松软的白瓤
    const torn = (m, a0, a1, r0, r1, sd, n) => {
      n = n || 30; const th = .0085, hh = (x, z) => .0011 * noise(x * 300 + sd, z * 300) + .0024 * noise(x * 60, z * 60 + sd), at = (i, t, h) => { const a = lerp(a0, a1, i / n) + .05 * noise(t * 5 + sd, i ? 3 : 9) * (i === 0 || i === n ? 1 : 0), r = lerp(r0(a), r1(a), t); return [Math.sin(a) * r, h, -Math.cos(a) * r]; }, K = 14, top = [], bot = [];
      for (let j = 0; j <= K; j++) { const t = j / K, T = [], B = []; for (let i = 0; i <= n; i++) { const p = at(i, t, 0), e = smooth(1, .90, t); T.push([p[0], th * lerp(.5, 1, e) + hh(p[0], p[2]) - .004 * Math.pow(t, 4), p[2]]); B.push([p[0], th * .06 * e - .003 * Math.pow(t, 4), p[2]]); } top.push(T); bot.push(B); }
      m.color([1, 1, 1]).set(.5, 4, 0, 17).loft(top, false).loft(bot.slice().reverse(), false); m.loft([top[K], bot[K]], false);
      const crumb = (A, B) => { const N = A.length, L = []; for (let j = 0; j <= 4; j++) { const t = j / 4; L.push(A.map((p, i) => { const q = B[i], b = Math.sin(t * Math.PI) * (.0022 + .0016 * noise(i * 1.7 + sd, j * 2.1)), c = A[Math.min(N - 1, i + 1)], d = A[Math.max(0, i - 1)], nx = c[2] - d[2], nz = d[0] - c[0], l = Math.hypot(nx, nz) || 1; return [lerp(p[0], q[0], t) + nx / l * b, lerp(p[1], q[1], t), lerp(p[2], q[2], t) + nz / l * b]; })); } m.color(0xf0dca0).set(.75, 1, 0, 17).loft(L, false).loft(L.slice().reverse(), false); };
      crumb(top.map(q => q[0]), bot.map(q => q[0])); crumb(top.map(q => q[n]), bot.map(q => q[n])); if (r0((a0 + a1) / 2) > .006) crumb(top[0], bot[0]);
    };
    const rimF = sd => a => .090 * (1 + .055 * noise(Math.cos(a) * 2.2 + sd, Math.sin(a) * 2.2) + .030 * noise(Math.cos(a) * 9 + sd, Math.sin(a) * 9));
    const A6 = Math.PI / 3, rim8 = rimF(8), sec = (a0, a1, r0) => one(m => torn(m, a0 * A6, a1 * A6, r0 || (() => .001), rim8, 8, Math.round((a1 - a0) * 11)), 60);   // 剩下的几瓣：撕口露出松软的白瓤
    M.sec5 = one(m => m.with(p => [p[0] - .005 * Math.sin(24), p[1], p[2] - .005 * Math.cos(40)], () => cake(m, 0, .090, 8, .0085)), 60); M.sec4 = sec(-2.5, 2.5); M.sec3 = sec(-1.5, 2.5); M.sec2 = sec(-1.5, 1.5); M.sec1 = sec(-.5, 1.5); M.sec1b = sec(-.5, 1.5, a => .036 + .008 * Math.abs(Math.sin(a * 6)) + .002 * noise(a * 20, 3)); M.tornS = sec(-.5, .5);
    M.tornB = one(m => torn(m, -.52, .52, a => .036 + .010 * Math.abs(Math.sin(a * 6)) + .002 * noise(a * 20, 3), rimF(8), 8, 22), 60);
    M.dab = one(m => { m.color(0xc02a10).set(.2, 10, 0, 17).ball([0, 0, 0], [.012, .0035, .010], 14, 8, p => 1 + .25 * noise(p[0] * 3, p[2] * 3)); });
    M.butter = one(m => { m.color(0xf6d465).set(.2, 5, 0, 17); const A = []; for (let j = 0; j <= 6; j++) { const t = j / 6; A.push(circ(0, .032 * t + .0002, 40, a => 1 + .22 * noise(Math.cos(a) * 1.6 + 3, Math.sin(a) * 1.6) * t).map(p => [p[0] + .004, .0398 + .0008 * (1 - t * t) + .0011 * noise(p[0] * 60, p[2] * 60) - (t > .9 ? .0012 : 0), p[2]])); } m.loft(A.reverse(), true); m.color(0xfbe08a).set(.2, 5, 0, 17); const s = solid(chunk([0, 0, 0], [.0125, .0048, .0105], [[Math.cos(.5), 0, Math.sin(.5)], [0, 1, 0], [-Math.sin(.5), 0, Math.cos(.5)]], .0034, .0007, 2), [-.02, -.008, -.02], [.02, .008, .02], [30, 14, 30], 17), b = m.n; for (let i = 0; i < s.v.length; i += STRIDE) m.v.push(s.v[i], s.v[i + 1] + .0435, s.v[i + 2], s.v[i + 3], s.v[i + 4], s.v[i + 5], 0, 0, ...m.col.slice(0, 3), 0, .2, 5, 0, 17); for (const i of s.i) m.i.push(b + i); }, 70);
    { const mv = (S, k, x, y, z) => { const v = S.v.slice(); for (let i = 0; i < v.length; i += STRIDE) { v[i] = v[i] * k + x; v[i + 1] = (v[i + 1] - .0398) * (k < 1 ? .85 : 1) + y; v[i + 2] = v[i + 2] * k + z; } return { v, i: S.i, n: S.n }; }, B = M.butter; M.butter = mv(B, 1, 0, .0096, 0); M.butterS = mv(B, .58, .017, .0096, -.030); }
    { const s = solid(chunk([0, 0, 0], [.0105, .0062, .0072], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], .0032, .0015, 9), [-.018, -.012, -.014], [.018, .012, .014], [30, 20, 24], 17, (x, y, z) => V.mul(hex(0x5a2a18), .8 + .5 * noise(x * 90 + 3, z * 90 + y * 60)), .5); for (let i = 0; i < s.v.length; i += STRIDE) s.v[i + 13] = 2; M.treat = s; }
    M.dish = one(m => { m.color(0xb9bdc2).set(.25, 1, 0, 10); lathe(m, [[0, .024], [.002, .028], [.011, .040], [.0135, .0425], [.0142, .0416], [.0115, .0385], [.0045, .026], [.004, .001]], 40); }, 42);
    M.plate = one(m => { m.color(0xeceae2).set(.22, 0, 0, 16); lathe(m, [[0, .080], [.002, .092], [.006, .104], [.014, .126], [.0165, .131], [.0178, .1305], [.0165, .127], [.010, .108], [.007, .094], [.0068, .001]], 64); m.color(0x24507a).set(.22, 0, 0, 16); lathe(m, [[.0150, .1292], [.0172, .1318], [.0186, .1305], [.0172, .1276]], 64); }, 42);
    M.chili = one(m => { m.color(0xb9bdc2).set(.2, 1, 0, 10); lathe(m, [[0, .020], [.002, .024], [.014, .034], [.018, .0365], [.0186, .0355], [.015, .0325], [.005, .021], [.0045, .001]], 36); m.color(0xc02a10).set(.2, 10, 0, 17); const A = []; for (let j = 0; j <= 8; j++) { const t = j / 8; A.push(circ(0, .0315 * t + .0002, 32).map(p => [p[0], .0125 + .0042 * (1 - t * t) + .0016 * noise(p[0] * 130, p[2] * 130), p[2]])); } m.loft(A.reverse(), true); m.color(0x8a5a30).set(.5, 7, 0, 17).tube([[.010, .016, .005], [.030, .030, .012], [.056, .047, .020]], [.0026, .0018], 8); });
    M.cup = one(m => { m.color(0xe9e6dc).set(.22, 0, 0, 16); lathe(m, [[0, .030], [.0015, .0345], [.005, .0360], [.074, .0395], [.0775, .0402], [.0785, .0392], [.076, .0372], [.060, .0362], [.050, .0355], [.049, .001]], 48); m.color(0x24507a).set(.22, 0, 0, 16); lathe(m, [[.0745, .0398], [.0772, .0408], [.0790, .0396], [.0768, .0372]], 48); m.color(0x101114).set(.6); for (const [a, y, s] of [[.5, .012, .004], [2.1, .05, .0028], [4.4, .006, .005]]) m.ball([Math.cos(a) * .0378, y, Math.sin(a) * .0378], [s * .5, s, s], 8, 5); m.color(0xe9e6dc).set(.22, 0, 0, 16).tube(spline([[.036, .062, 0], [.058, .062, 0], [.066, .045, 0], [.056, .024, 0], [.036, .019, 0]], 6), [.0052, .0036], 12); }, 45);
    M.tea = one(m => { m.color(0xffffff).set(.1, 9, 0, 17); m.loft([0, .3, .6, .85, 1].map(t => circ(t > .95 ? .0009 : 0, .0368 * t + .0002, 40)).reverse(), true); }, 70);
    M.thermos = one(m => { m.color(0xa82a20).set(.25, 0, 0, 16); lathe(m, [[0, .060], [.004, .065], [.236, .065], [.256, .060], [.272, .048], [.284, .038]], 48); m.color(0xd4d8dc).set(.16, 1, 0, 10); lathe(m, [[0, .0658], [.012, .0664], [.014, .0652]], 48); lathe(m, [[.228, .0656], [.240, .0660], [.243, .0640]], 48); lathe(m, [[.282, .038], [.286, .0415], [.330, .0400], [.338, .0350], [.341, .020], [.341, .001]], 44); for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283, y = .12 + .035 * Math.sin(k * 2.3); m.color(k % 2 ? 0xf0c9c0 : 0xf2d9a0).set(.3, 0, 0, 16); for (let j = 0; j < 5; j++) { const q = j / 5 * 6.283; m.with(p => [p[0] * Math.cos(a) - p[2] * Math.sin(a), p[1], p[0] * Math.sin(a) + p[2] * Math.cos(a)], () => m.ball([.0648, y + Math.sin(q) * .012, Math.cos(q) * .012], [.0012, .0085, .0085], 9, 5)); } } m.color(0x24272c).set(.35, 0, 0, 16).tube(spline([[.064, .222, 0], [.104, .216, 0], [.112, .15, 0], [.104, .086, 0], [.064, .072, 0]], 6), [.0085, .0055], 12); }, 45);
    M.pot = one(m => { m.color(0xb0b5ba).set(.3, 1, 0, 10); lathe(m, [[0, .19], [.008, .225], [.03, .240], [.30, .246], [.306, .262], [.311, .262], [.311, .243], [.30, .239], [.05, .232], [.05, .001]], 56); for (const s of [-1, 1]) m.color(0x8c9198).tube(spline([[s * .245, .25, -.055], [s * .295, .262, -.035], [s * .295, .262, .035], [s * .245, .25, .055]], 5), .0085, 10); }, 45);
    M.potStew = one(m => { m.color(0xffffff).set(.1, 0, 0, 17).loft([0, .2, .5, .8, 1].map(t => circ(0, .238 * t + .0003, 44)).reverse(), true, () => [.38, 0]); const q = rng(5); for (let k = 0; k < 44; k++) { const a = q() * 6.28, d = Math.sqrt(q()) * .215, t = k % 4; m.color([0xe6bf62, 0x6a3420, 0xe3c890, 0x3f8f2a][t]).set(.35, [1, 2, 1, 3][t], 0, 17).ball([Math.cos(a) * d, .0015, Math.sin(a) * d], [.017 + q() * .008, .008 + q() * .006, .014 + q() * .008], 13, 9, p => 1 + .16 * noise(p[0] * 2 + k * 3, p[2] * 2 + p[1])); } }, 60);
    M.ladle = one(m => { m.color(0xb8bdc3).set(.22, 1, 0, 10).tube(spline([[0, 0, 0], [0, .15, .008], [0, .30, .02], [0, .42, .05], [0, .455, .035], [0, .445, .010]], 6), [.0085, .0042], 12); m.with(p => [p[0], p[1] - .02, p[2] - .045], () => { lathe(m, [[.030, .047], [.012, .044], [-.006, .032], [-.014, .012], [-.015, .001]].reverse().map(q => q), 30); lathe(m, [[.030, .047], [.013, .0425], [-.004, .031], [-.012, .012], [-.0128, .001]], 30); m.color(0xffffff).set(.1, 0, 0, 17).loft([0, .5, 1].map(t => circ(.018, .0440 * t + .0002, 26)).reverse(), true, () => [1, 0]); }); });
    M.stove = one(m => { const r = rng(31); m.set(.95, 11, 0, 17); for (let j = 0; j < 4; j++) for (let k = 0; k < 15; k++) { const a = (k + (j & 1) * .5) / 15 * 6.283; if (Math.cos(a - 1.571 * 3) > .80 && j < 3) continue; m.color(V.mul(hex(0x7d7268), .7 + r() * .6)).ball([Math.cos(a) * .34, .075 + j * .135, Math.sin(a) * .34], [.088, .074, .088], 14, 9, q => 1 + .16 * noise(q[0] * 2.3 + k + j * 7, q[2] * 2.3 + q[1] * 2)); } m.set(.95, 0, 0, 0); for (let k = 0; k < 26; k++) { const a = r() * 6.28, d = r() * .22; m.color([1, .14 + r() * .26, .03], .75 + r() * .25).ball([Math.cos(a) * d, .05 + r() * .05, Math.sin(a) * d], [.05, .03, .045], 10, 7, q => 1 + .2 * noise(q[0] * 3 + k, q[2] * 3)); } }, 60);
    M.table = one(m => { const r = rng(6); for (let k = 0; k < 5; k++) m.color(V.mul(hex(0x846549), .78 + r() * .34)).set(.6, 6, 0, 17).box([(r() - .5) * .02, r() * .002, -.30 + k * .15], [1.9, .035, .144], .005); m.color(0x4a3524).set(.7, 6, 0, 17); for (const x of [-.82, .82]) { m.box([x, -.045, 0], [.05, .055, .66], .005); for (const z of [-.26, .26]) m.box([x, -.24, z], [.05, .46, .05], .005); } }, 55, .13);
    M.stool = one(m => { m.color(0x8a5f3a).set(.6, 6, 0, 17).tube([[0, .395, 0], [0, .400, 0], [0, .428, 0], [0, .433, 0]], t => [.166, .172, .172, .166][Math.round(t * 3)], 34); m.color(0x4a3524).set(.7, 7, 0, 17); for (let k = 0; k < 4; k++) { const a = k * 1.571 + .78; m.tube([[Math.cos(a) * .12, .40, Math.sin(a) * .12], [Math.cos(a) * .17, -.05, Math.sin(a) * .17]], .014, 10); } }, 55, .22);
    M.awning = one(m => { const W = 2.35, D = 1.9, H2 = 2.12, A = []; for (let j = 0; j <= 18; j++) { const t = j / 18 * 2 - 1; A.push(Array.from({ length: 27 }, (_, k) => { const u = k / 26 * 2 - 1; return [u * W, H2 + .42 * (1 - Math.abs(t)) - .10 * (1 - u * u) * (1 - t * t) + .025 * noise(u * 5, t * 5), t * D]; })); } m.color(0xa8916a).set(.9, 0, 0, 0).loft(A, false).loft(A.map(r => r.slice().reverse()), false); for (const s of [-1, 1]) m.with(p => [p[0], p[1], p[2] + s * D], () => { m.color(0x9a4030).set(.9); cloth(m, -W, H2, W * 2, .24, () => [0, 0], 30, 3, .10); }); m.color(0xb8945a).set(.6, 7, 0, 17); for (const x of [-1, 1]) for (const z of [-1, 1]) m.tube([[x * W, -.3, z * D], [x * W, .8, z * D], [x * W, H2 + .02, z * D]], .026, 14); m.tube([[-W, H2 + .41, 0], [W, H2 + .41, 0]], .022, 10); for (const z of [-1, 1]) m.tube([[-W, H2, z * D], [W, H2, z * D]], .018, 10); });
    M.bulb = one(m => { m.color(0x17191d).set(.5, 0, 0, 0).tube([[0, .10, 0], [0, .40, 0]], .0035, 6).tube([[0, .055, 0], [0, .06, 0], [0, .105, 0]], .017, 16); m.color([1, .72, .36], 1).set(.1).ball([0, .012, 0], [.032, .040, .032], 18, 12); });
    M.floor = one(m => { const r = rng(9); for (let k = 0; k < 150; k++) { const x = (r() - .5) * 5.2, z = (r() - .5) * 4.6, s = .16 + r() * .26; m.color(V.mul(hex(0x6e645a), .55 + r() * .6)).set(.9, 11, 0, 17).ball([x, -.035 + r() * .012, z], [s, .042, s * (.7 + r() * .5)], 11, 5, q => 1 + .20 * noise(q[0] * 2 + k, q[2] * 2)); } }, 55, .22);
    M.crate = one(m => { m.color(0x2f5d50).set(.4, 0, 0, 16).box([0, .17, 0], [.52, .34, .36], .02); m.color(0xd9dde2).set(.5, 0, 0, 0).box([0, .20, -.182], [.30, .10, .004], .001); m.color(0x1d2026).set(.8, 1, 0, 13).box([.14, .175, 0], [.03, .352, .372], .003).box([-.14, .175, 0], [.03, .352, .372], .003); }, 55, .22);
    return M;
  };
  // 第一人称看到的装备，随装备等级重建
  SKI.MK = { Mesh, solid, spline, hex, STRIDE, foot, smoothRings, FACES, EDGE, edgeOf, teeth, ski, boot, pole, hand, helmet, bottle };
  SKI.SUITS = [0x3d4a5c, 0xb8432e, 0xe8641f, 0xf0a020, 0xff6a1a, 0x1d8f8c, 0xd8cf34, 0x2a3c9c];
  Object.assign(SKI.MK, { STYLE, GLOVE, pole, hand, ski, boot, person, V });
  SKI.buildGear = function (lv) {
    const L = id => (lv && lv[id]) || 0, suit = SKI.SUITS[L('suit')], one = fn => { const m = new Mesh(); fn(m); return m.done(48); };
    return {
      ski: one(m => ski(m, L('ski'), L('cut'), L('edge'))), boot: SKI.HERO.jointed(one(m => boot(m, L('boot'), suit, 0)), 'boot'), pole: one(m => pole(m, L('pole'))), handR: SKI.HERO.jointed(one(m => hand(m, 1, L('glove'))), 'handR'), handL: SKI.HERO.jointed(one(m => hand(m, -1, L('glove'))), 'handL'),
      helmet: one(m => helmet(m, L('helmet'), [0, 0, 0])), bottle: one(m => { if (L('o2') >= 4) { m.with(p => [p[0] - .075, p[1], p[2]], () => bottle(m, L('o2'), 1)); m.with(p => [p[0] + .075, p[1], p[2]], () => bottle(m, L('o2'))); } else bottle(m, L('o2'), 1); }),
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
