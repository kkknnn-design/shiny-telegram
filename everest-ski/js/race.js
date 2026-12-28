// 和以前的自己比：幻影怎么在前面等、怎么出发、每一刻在哪儿、摆什么姿势。只算数，不碰画面。
(function (g) {
  'use strict';
  const SKI = g.SKI, { sat, lerp, clamp, smooth, wrap } = SKI, HZ = 5, TAU = Math.PI * 2;
  const soft = (a, n) => { for (let k = 0; k < n; k++) { let p = a[0]; for (let i = 1; i < a.length - 1; i++) { const c = a[i]; a[i] = (p + 2 * c + a[i + 1]) / 4; p = c; } } return a; };
  const cr = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));   // 过点的平滑曲线，免得每秒五个点看着一顿一顿

  SKI.SELF = { first: '第一次的你', last: '上一次的你', best: '最快的你' };
  // 三个以前的自己。同一次滑行只列一回
  SKI.selves = q => { const o = []; if (q && q.ghost && q.time) o.push({ id: 'best', t: q.time, g: q.ghost, land: q.land }); for (const id of ['last', 'first']) { const s = q && q[id]; if (s && s.g && s.t && !o.some(e => Math.abs(e.t - s.t) < .006)) o.push({ id, t: s.t, g: s.g, land: s.land }); } return o; };
  SKI.pickSelf = (q, want, fr) => { if (want === 'off') return null; const f = (fr || []).find(e => 'f' + e.id === want); if (f) return { id: want, n: f.n, f: 1, t: f.t, g: f.g, land: f.land }; const o = SKI.selves(q); return o.find(e => e.id === want) || o[0] || null; };
  SKI.rivalKind = id => /^f/.test(id) ? 'friend' : id; SKI.rivalName = rv => rv.f ? SKI.esc(rv.n || SKI.t('朋友')) : SKI.t(SKI.SELF[rv.id]);   // 名字是别人起的，进界面前一律转义
  // 滑完一次，记下这一次；头一次永远留着。要在改“最快”之前调用，这样老存档里最快的那次能当作第一次
  SKI.keepSelf = (q, t, ghost) => { if (!ghost) return; const me = { t, g: ghost, land: SKI.LAND }; if (!q.first) q.first = q.ghost && q.time ? { t: q.time, g: q.ghost, land: q.land } : me; q.last = me; };

  class Rival {
    // G：每秒 5 个点 [x, y, z, 朝向, 翻转, 状态]；T：那次的成绩；prog：每个点在这条路上走了多远
    constructor(w, G, T, prog) {
      const n = this.n = G.length, F = () => new Float64Array(n); this.w = w; this.T = Math.max(T || 0, (n - 1) / HZ - .2); this.prog = prog;
      const X = this.X = F(), Y = this.Y = F(), Z = this.Z = F(), H = this.H = F(), V = this.V = F(), L = F(), C = F(), A = this.A = F(), D = F(); this.G = G;
      for (let i = 0; i < n; i++) { X[i] = G[i][0]; Z[i] = G[i][2]; }
      this.cut = i => i < 0 || i >= n - 1 || Math.hypot(G[i + 1][0] - G[i][0], G[i + 1][2] - G[i][2]) > 17;   // 摔了被送回路上，中间是断开的
      for (let i = 1; i < n - 1; i++) if (!this.cut(i - 1) && !this.cut(i)) { X[i] = (G[i - 1][0] + 2 * G[i][0] + G[i + 1][0]) / 4; Z[i] = (G[i - 1][2] + 2 * G[i][2] + G[i + 1][2]) / 4; }
      for (let i = 0; i < n; i++) { const h = w.height(X[i], Z[i]), st = G[i][5] || 0; A[i] = !(st & 1) && G[i][1] - w.height(G[i][0], G[i][2]) > .55 ? 1 : 0; Y[i] = A[i] ? Math.max(h, G[i][1]) : h; D[i] = i ? D[i - 1] + (this.cut(i - 1) ? 0 : Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1], Z[i] - Z[i - 1])) : 0; }
      let h = G[0][3]; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = X[b] - X[a], dz = Z[b] - Z[a], s = Math.hypot(dx, dz); V[i] = this.cut(a) || (b > i && this.cut(i)) ? 0 : Math.hypot(s, Y[b] - Y[a]) * HZ / Math.max(1, b - a); if (s > .25) h += wrap(Math.atan2(dx, -dz) - h); H[i] = h; }
      for (let i = 1; i < n - 1; i++) L[i] = A[i] ? 0 : clamp(Math.atan((H[i + 1] - H[i - 1]) * HZ / 2 * V[i] / 9.8) * .85, -.8, .8);
      this.L = soft(L, 3); for (let i = 0; i < n; i++) C[i] = (G[i][5] || 0) & 2 || (V[i] > 15 && Math.abs(L[i]) < .22) ? 1 : clamp(.30 + Math.abs(L[i]) * .5, 0, .6) * (V[i] > 1 ? 1 : .25); this.C = soft(C, 3); soft(A, 1);
      // 起步时站在你前面十来米。这点便宜按距离算，不按秒：越快，让的秒数越少，所以它总在前面十几米；后半程慢慢还掉，到终点一秒不差
      let k = 0; while (k < n - 2 && D[k] < 14) k++; const T1 = this.T, lead = this.lead = clamp(k / HZ, .8, Math.max(.8, T1 * .11)), N = Math.ceil(T1 * HZ), E = this.E = new Float64Array(N + 1), S = Float64Array.from(V, (_, i) => { let a = 0, c = 0; for (let q = Math.max(0, i - 7); q <= Math.min(n - 1, i + 7); q++) { a += V[q]; c++; } return a / c; }), rate = (T1 > 40 ? .3 : .5) / HZ; E[0] = lead;
      for (let i = 1; i <= N; i++) { const t = i / HZ, ramp = .5 * (Math.exp(-(t - 1 / HZ) / .5) - Math.exp(-t / .5)), goal = Math.min(lead, 15 / Math.max(4.5, S[Math.min(n - 1, i)])) * (1 - smooth(.5, .96, t / T1)); E[i] = Math.max(0, Math.min((T1 - t) * .9, E[i - 1] - ramp + clamp(goal - E[i - 1], -rate, rate * .7) * smooth(.3, 1.2, t))); }
    }
    // 你的表走到 t 秒时，幻影重演到第几秒
    tau(t) { if (t <= 0) return this.lead; if (t >= this.T) return t; return t + this.val(this.E, t * HZ, this.E.length); }
    val(A, u, n) { const i = clamp(Math.floor(u), 0, (n || this.n) - 2); return lerp(A[i], A[i + 1], sat(u - i)); }
    pos(u) {
      const n = this.n, i = clamp(Math.floor(u), 0, n - 2), t = sat(u - i), a = i > 0 && !this.cut(i - 1) ? i - 1 : i, d = i + 2 < n && !this.cut(i + 1) ? i + 2 : i + 1; if (this.cut(i)) { const k = t < .5 ? i : i + 1; return [this.X[k], this.Y[k], this.Z[k]]; }
      const x = cr(this.X[a], this.X[i], this.X[i + 1], this.X[d], t), z = cr(this.Z[a], this.Z[i], this.Z[i + 1], this.Z[d], t), air = lerp(this.A[i], this.A[i + 1], t), h = this.w.height(x, z); return [x, air > .02 ? lerp(h, Math.max(h, cr(this.Y[a], this.Y[i], this.Y[i + 1], this.Y[d], t)), smooth(0, .5, air)) : h, z];
    }
    progress(tau) { return this.val(this.prog, tau * HZ); }
    at(time) {
      const tau = this.tau(time), end = (this.n - 1) / HZ, u = Math.min(tau, end) * HZ, i = clamp(Math.floor(u), 0, this.n - 2), k = sat(u - i), G = this.G, over = Math.max(0, tau - end), go = smooth(0, .9, time);
      let p = this.pos(u), yaw = lerp(this.H[i], this.H[i + 1], k), v = this.val(this.V, u) * go, lean = this.val(this.L, u) * go, crouch = lerp(.12, this.val(this.C, u), go), air = smooth(.15, .8, this.val(this.A, u)), a = 1;
      const raw = G[i][3] + wrap(G[i + 1][3] - G[i][3]) * k; if (air > 0) yaw += wrap(raw - yaw) * air;   // 空中转体照当时的朝向
      const f0 = G[i][4] || 0, flip = (f0 + wrap((G[i + 1][4] || 0) - f0) * k) * (air > .2 ? 1 : 0), fall = lerp((G[i][5] || 0) & 1, (G[i + 1][5] || 0) & 1, k);
      if (this.cut(i)) a = Math.abs(k * 2 - 1);
      if (over) { // 到了终点：横过板子刹住，回头等你，等一会儿散掉
        const s = Math.min(this.V[this.n - 2] || 0, 14) * .9 * (1 - Math.exp(-over / .9)), h = this.H[this.n - 2]; p = [p[0] + Math.sin(h) * s, 0, p[2] - Math.cos(h) * s]; p[1] = this.w.height(p[0], p[2]); const b = smooth(0, .7, over); yaw = h + 1.25 * b; lean = -.45 * b * (1 - smooth(.7, 1.6, over)); crouch = lerp(crouch, .15, smooth(.8, 1.8, over)); v *= 1 - b; a *= 1 - smooth(6, 8, over);
      }
      // 等你的时候、到了终点以后，扭过身来看你
      const look = over ? smooth(1.2, 2, over) : 1 - smooth(.1, .8, time); return { p, yaw, v, lean, crouch, air, flip, fall, look, over, a, tau, u };
    }
  }
  SKI.Rival = Rival;
})(typeof window !== 'undefined' ? window : globalThis);
