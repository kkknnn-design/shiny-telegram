// 结算时的航拍回放：把刚才真正滑过的每一米画在真实的山坡上。镜头先跟着线头飞一遍，再拉远看全程。
// 线的位置就是滑行时每 1/20 秒记下的位置，没有修过；颜色越亮越快，离地的地方画出弧线和它下面的落差。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, sat, smooth, wrap, damp, toAlt } = SKI, V = SKI.V, M = SKI.M, tr = SKI.t;
  const add = V.add, mul = V.mul, sub = V.sub, norm = V.norm, cross = V.cross, dot = V.dot, S = 6;   // S：每个样点几个数
  // 一种颜色由暗到亮：余烬的暗红橙 → 白热的金
  const RAMP = [[0, 120, 38, 20], [.3, 201, 74, 24], [.6, 247, 142, 45], [.82, 255, 200, 98], [1, 255, 243, 208]];
  const ramp = k => { k = sat(k); let i = 1; while (i < RAMP.length - 1 && RAMP[i][0] < k) i++; const a = RAMP[i - 1], b = RAMP[i], t = (k - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(j => lerp(a[j], b[j], t)); };
  const css = k => `rgb(${ramp(k).map(v => v | 0).join(',')})`;
  const mmss = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

  class Replay {
    constructor(stage, root) {
      const s = stage.sim, P = s.path || []; this.stage = stage; this.w = stage.w; this.root = root; this.n = P.length / S; this.on = this.n > 20; this.t = 0; this.yawU = 0; this.elU = 0; this.zU = null; this.hold = false; this.time = 0; this.labels = []; if (!this.on) { root.classList.remove('has'); return; }
      const n = this.n, X = this.X = new Float64Array(n), Y = this.Y = new Float64Array(n), Z = this.Z = new Float64Array(n), T = this.T = new Float32Array(n), W = this.v = new Float32Array(n), F = this.F = new Uint8Array(n), D = this.D = new Float32Array(n);
      for (let i = 0; i < n; i++) { X[i] = P[i * S]; Y[i] = P[i * S + 1]; Z[i] = P[i * S + 2]; T[i] = P[i * S + 3]; W[i] = P[i * S + 4]; F[i] = P[i * S + 5]; D[i] = i ? D[i - 1] + (F[i] & 2 ? 0 : Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1], Z[i] - Z[i - 1])) : 0; }
      this.len = D[n - 1]; this.vmax = 8; for (const v of W) this.vmax = Math.max(this.vmax, v); this.vmin = this.vmax * .35; this.kv = v => (v - this.vmin) / (this.vmax - this.vmin); this.dur = clamp(6 + this.len / 260, 8, 28); this.head = 0; this.pulled = 0;
      this.build(); this.plan(); this.pick(); this.dom(); root.classList.add('has');
    }
    close() { if (!this.on) return; this.on = false; this.root.classList.remove('has'); this.stage.R.ribbon = null; for (const [t, k, f] of this.ears || []) t.removeEventListener(k, f); }
    // 样点之间取值
    idx(d) { let a = 0, b = this.n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (this.D[m] <= d) a = m; else b = m; } return a + sat((d - this.D[a]) / Math.max(1e-3, this.D[b] - this.D[a])) * (this.F[b] & 2 ? 0 : 1); }
    at(d) { const u = this.idx(clamp(d, 0, this.len)), i = Math.min(this.n - 2, Math.floor(u)), t = u - i; return [lerp(this.X[i], this.X[i + 1], t), lerp(this.Y[i], this.Y[i + 1], t), lerp(this.Z[i], this.Z[i + 1], t)]; }
    val(A, d) { const u = this.idx(clamp(d, 0, this.len)), i = Math.min(this.n - 2, Math.floor(u)); return lerp(A[i], A[i + 1], u - i); }

    // ---------- 线 ----------
    build() {
      const n = this.n, O = this.O = [this.X[n >> 1], this.Y[n >> 1], this.Z[n >> 1]], L = [], C = [], { X, Y, Z, F, D } = this, tan = i => { const a = i > 0 && !(F[i] & 2) ? i - 1 : i, b = i < n - 1 && !(F[i + 1] & 2) ? i + 1 : i; return norm([X[b] - X[a] || 1e-4, Y[b] - Y[a], Z[b] - Z[a]]); };
      const put = (A, p, t, side, d, k, kind) => A.push(p[0] - O[0], p[1] - O[1], p[2] - O[2], side, t[0], t[1], t[2], d, sat(k), kind), dup = A => { for (let q = 0; q < 10; q++) A.push(A[A.length - 10]); };
      for (let i = 0; i < n; i++) {
        const t = tan(i), k = this.kv(this.v[i]), air = F[i] & 1, p = [X[i], Y[i] + .12, Z[i]]; if (F[i] & 2 && L.length) { dup(L); put(L, p, t, -1, D[i], k, air); }
        put(L, p, t, -1, D[i], k, air); put(L, p, t, 1, D[i], k, air);
        if (air) { const h = this.w.height(X[i], Z[i]); if (!C.length || !(F[i - 1] & 1)) { if (C.length) dup(C); if (C.length) put(C, p, t, 1, D[i], k, 2); } put(C, p, t, 1, D[i], k, 2); put(C, [X[i], Math.min(h + .1, Y[i]), Z[i]], t, 0, D[i], k, 2); }
      }
      // 上次最快的那条，淡淡地垫在下面作比较
      const pl = this.stage.plan, G = this.stage.ghostRun || (pl && pl.n > 4 ? Array.from({ length: Math.ceil(pl.n / 2) }, (_, i) => [pl.x[i * 2], 0, pl.z[i * 2]]) : null), Q = []; if (G && G.length > 4) { this.old = this.stage.ghostRun ? 1 : 2; for (let i = 0; i < G.length; i++) { const a = G[Math.max(0, i - 1)], b = G[Math.min(G.length - 1, i + 1)], p = [G[i][0], this.w.height(G[i][0], G[i][2]) + .1, G[i][2]], t = norm([b[0] - a[0] || 1e-4, b[1] - a[1], b[2] - a[2]]); if (i && Math.hypot(G[i][0] - G[i - 1][0], G[i][2] - G[i - 1][2]) > 30) { dup(Q); put(Q, p, t, -1, 0, 0, 3); } put(Q, p, t, -1, 0, 0, 3); put(Q, p, t, 1, 0, 0, 3); } }
      this.stage.R.ribbon = { o: O, head: 0, sets: this.stage.R.ribbonSets([Q, C, L]) };
    }

    // ---------- 机位 ----------
    clear(p, c) { const d = sub(c, p), l = V.len(d), n = 18; for (let i = 1; i <= n; i++) { const t = Math.pow(i / n, 1.6), x = p[0] + d[0] * t, z = p[2] + d[2] * t; if (p[1] + d[1] * t + 1.5 + l * t * .004 < this.w.height(x, z)) return 0; } return 1; }
    plan() { // 全景：绕着这段路试一圈，挑看得最全、最正对山坡的那个角度
      const n = 26, P = Array.from({ length: n }, (_, i) => this.at(this.len * i / (n - 1))), a = P[0], b = P[n - 1], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of P) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
      const C = [0, 1, 2].map(k => (lo[k] + hi[k]) / 2), R0 = V.len(sub(hi, lo)) / 2, front = Math.atan2(b[0] - a[0], -(b[2] - a[2])); let best = null;
      for (const da of [0, .45, -.45, .9, -.9, 1.35, -1.35]) for (const el of [.24, .42, .62, .85]) {
        const c = this.pos(C, front + da, el, R0 * 2.6); if (c[1] < this.w.height(c[0], c[2]) + 25) continue; let vis = 0; for (let i = 0; i < n; i += 2) vis += this.clear(add(P[i], [0, 1, 0]), c);
        const f = norm(sub(C, c)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f); let x0 = 9e9, x1 = -9e9, y0 = 9e9, y1 = -9e9; for (const p of P) { const q = sub(p, C), x = dot(q, r), y = dot(q, u); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const sc = vis / (n / 2) * 1.6 + Math.sqrt((x1 - x0) * (y1 - y0) + 1) / R0 * .35 + .25 * Math.cos(da) - Math.abs(el - .42) * .5; if (!best || sc > best.sc) best = { sc, az: front + da, el };
      }
      this.over = Object.assign({ C, D: R0 * 2.6 }, best || { az: front, el: .7 }); this.front = front; this.P = Array.from({ length: 90 }, (_, i) => this.at(this.len * i / 89)); this.half = .36; this.fit();
    }
    pos(C, az, el, D) { const c = Math.cos(el); return [C[0] + Math.sin(az) * c * D, C[1] + Math.sin(el) * D, C[2] - Math.cos(az) * c * D]; }
    frameX() { const W = innerWidth || 1600, H = innerHeight || 900, L = W > 900 ? Math.min(480, W * .84) + W * .075 : 0; return { asp: W / H, x0: (L + W) / 2 / W * 2 - 1, hx: (W - L) / W * .86 }; }
    fit() { // 让整条线刚好装进右边那块地方，下面留给剖面图
      const O = this.over, A = this.frameX(), tan = Math.tan(this.half); let C = O.C.slice(), D = O.D;
      for (let k = 0; k < 9; k++) { const c = this.pos(C, O.az, O.el, D), f = norm(sub(C, c)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of this.P) { const q = sub(p, c), z = Math.max(dot(q, f), D * .05), x = dot(q, r) / z / tan / A.asp, y = dot(q, u) / z / tan; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } C = add(C, add(mul(r, (x0 + x1) / 2 * D * tan * A.asp), mul(u, (y0 + y1) / 2 * D * tan))); D = Math.max(140, D * clamp(Math.max((x1 - x0) / 2 / A.hx, (y1 - y0) / 2 / .60), .4, 2.5)); }
      O.C1 = C; O.D1 = D; O.cx = A.x0;
    }
    camera(dt) {
      const O = this.over, d = this.head * this.len, z = this.zoom, look = -Math.min(46, this.len * .03), F0 = this.at(d), c0 = this.f0 || F0; let F = [0, 0, 0], w = 0; for (let i = -4; i <= 4; i++) { const p = this.at(d + look * .4 + i * 16), k = Math.exp(-i * i * .12); F = add(F, mul(p, k)); w += k; } F = mul(F, 1 / w); this.f0 = F = this.f0 ? [0, 1, 2].map(k => damp(c0[k], F[k], this.hold ? 14 : 7, dt)) : F;
      const a = this.at(d - 130), b = this.at(d + 130), h = Math.atan2(b[0] - a[0], -(b[2] - a[2])); if (this.az === undefined) { this.az = h; const L = this.w.height(F[0] + Math.sin(h + .75) * 130, F[2] - Math.cos(h + .75) * 130), Q = this.w.height(F[0] + Math.sin(h - .75) * 130, F[2] - Math.cos(h - .75) * 130); this.sd = L < Q ? 1 : -1; } this.az += wrap(h - this.az) * (1 - Math.exp(-dt * .9));
      const az0 = this.az + this.sd * .62, az = az0 + wrap(O.az - az0) * z + this.yawU, el = clamp(lerp(.60, O.el, z) + this.elU, .06, 1.45), D = Math.exp(lerp(Math.log(250), Math.log(O.D1), z)), C = [0, 1, 2].map(k => lerp(F[k], O.C1[k], smooth(0, 1, z))); let e = this.pos(C, az, el, D);
      const g0 = this.w.height(e[0], e[2]) + 9 + D * .02; this.lift = damp(this.lift || 0, Math.max(0, g0 - e[1]), 5, dt); e[1] = Math.max(e[1] + this.lift, g0 - 6);
      const f = norm(sub(C, e)), A = this.frameX(), tan = Math.tan(this.half), cy = lerp(.10, .13, z); return { cam: e, yaw: Math.atan2(f[0], -f[2]) - Math.atan(O.cx * tan * A.asp), pitch: Math.asin(f[1]) - Math.atan(cy * tan), half: this.half };
    }

    // ---------- 标注 ----------
    pick() { // 只标最要紧的几处：摔倒、最快、最长的几次腾空、做成的动作
      const L = [], s = this.stage.sim, best = (() => { let k = 0; for (let i = 0; i < this.n; i++) if (this.v[i] > this.v[k]) k = i; return k; })(), near = m => { let k = 0, e = 1e9; for (let i = 0; i < this.n; i++) { const q = Math.abs(this.T[i] - m.t); if (q < e) { e = q; k = i; } } return this.D[k]; };
      L.push({ k: 'top', d: this.D[best], text: `${Math.round(this.v[best] * 3.6)} km/h`, w: 5 });
      for (const m of s.marks || []) if (m.k === 'crash') L.push({ k: 'crash', d: near(m), p: [m.x, m.y, m.z], text: SKI.whyText ? SKI.whyText(m.name) : tr('摔倒'), w: 4 }); else if (m.k === 'air') L.push({ k: 'air', d: near(m), p: [m.x, m.y, m.z], text: m.name.trick ? `${m.name.trick}　${m.name.t.toFixed(1)} s` : tr('腾空 {n} 秒', { n: m.name.t.toFixed(2) }), w: m.name.t + (m.name.trick ? 1.2 : 0) });
      const A = L.filter(q => q.k === 'air').sort((a, b) => b.w - a.w).slice(0, 6), Cr = L.filter(q => q.k === 'crash').slice(0, 5); this.L = [L[0], ...Cr, ...A].map(q => Object.assign(q, { p: q.p || this.at(q.d), vis: 1 }));
    }
    dom() {
      const r = this.root; r.innerHTML = `<div class="lb">${this.L.map(q => `<span class="${q.k}"><b>${q.text}</b></span>`).join('')}</div><div class="pf"><div class="cap"><span class="now"></span><span class="sc"><i>${Math.round(this.vmin * 3.6)}</i><u style="background:linear-gradient(90deg,${[0, .3, .6, .82, 1].map(css).join(',')})"></u><i>${Math.round(this.vmax * 3.6)} km/h</i></span></div><canvas></canvas><div class="ft"><span>${tr('{n} 米', { n: SKI.num(Math.round(toAlt(this.Y[0]))) })}</span><span class="tip">${this.old ? (this.old === 2 ? tr('白线是你画的') : tr('白线：{who}', { who: this.stage.rivalWho || tr(SKI.SELF.best) })) + '　' : ''}${tr('拖动转视角，滚轮拉近')}</span><span>${tr('{n} 米', { n: SKI.num(Math.round(toAlt(this.Y[this.n - 1]))) })}</span></div></div>`;
      this.el = [...r.querySelectorAll('.lb span')]; this.now = r.querySelector('.now'); this.cv = r.querySelector('canvas'); this.chart();
      const on = (t, k, f, o) => { t.addEventListener(k, f, o); (this.ears = this.ears || []).push([t, k, f]); }, pf = this.cv; let drag = null;
      on(r, 'pointerdown', e => { if (e.target === pf) { drag = 'scrub'; scrub(e); } else drag = [e.clientX, e.clientY]; try { r.setPointerCapture(e.pointerId); } catch (q) { /* 没有就算了 */ } });
      on(r, 'pointermove', e => { if (drag === 'scrub') scrub(e); else if (drag) { this.yawU -= (e.clientX - drag[0]) * .005; this.elU = clamp(this.elU + (e.clientY - drag[1]) * .004, -.9, 1); drag = [e.clientX, e.clientY]; } });
      on(r, 'pointerup', () => { drag = null; }); on(r, 'pointercancel', () => { drag = null; }); on(r, 'wheel', e => { e.preventDefault(); this.zU = clamp((this.zU === null ? this.zoom : this.zU) + clamp(e.deltaY, -160, 160) * .0011, 0, 1.12); }, { passive: false });
      on(r, 'dblclick', () => { this.t = 0; this.head = 0; this.hold = false; this.zU = null; this.yawU = this.elU = 0; }); on(g, 'resize', () => { this.fit(); this.chart(); });
      const scrub = e => { const b = pf.getBoundingClientRect(); this.head = sat((e.clientX - b.left) / b.width); this.hold = true; if (this.zU === null) this.zU = .12; };
    }
    chart() { // 剖面：横轴滑过的路程，纵轴海拔，颜色还是速度
      const c = this.cv, W = c.clientWidth || 700, H = c.clientHeight || 90, k = Math.min(2, g.devicePixelRatio || 1), x = c.getContext('2d'); c.width = W * k; c.height = H * k; x.scale(k, k); const lo = toAlt(this.Y.reduce((a, b) => Math.min(a, b), 1e9)), hi = toAlt(this.Y.reduce((a, b) => Math.max(a, b), -1e9)), m = 9, px = d => m + d / this.len * (W - 2 * m), py = a => m + (hi - a) / Math.max(1, hi - lo) * (H - 2 * m); this.px = px; this.py = py;
      const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(160,185,225,.16)'); gr.addColorStop(1, 'rgba(160,185,225,.02)'); x.beginPath(); x.moveTo(m, H); const st = Math.max(1, Math.floor(this.n / W)); for (let i = 0; i < this.n; i += st) x.lineTo(px(this.D[i]), py(toAlt(this.Y[i]))); x.lineTo(W - m, H); x.fillStyle = gr; x.fill();
      x.lineWidth = 2; x.lineCap = 'round'; for (let i = st; i < this.n; i += st) { x.beginPath(); x.moveTo(px(this.D[i - st]), py(toAlt(this.Y[i - st]))); x.lineTo(px(this.D[i]), py(toAlt(this.Y[i]))); x.strokeStyle = css(this.kv(this.v[i])); x.stroke(); }
      for (const q of this.L) { const X = px(q.d), Y = py(toAlt(q.p[1])); x.beginPath(); x.fillStyle = '#070c16'; x.arc(X, Y, 6, 0, 7); x.fill(); if (q.k === 'crash') { x.strokeStyle = '#e8eefb'; x.lineWidth = 2; x.beginPath(); x.moveTo(X - 3.4, Y - 3.4); x.lineTo(X + 3.4, Y + 3.4); x.moveTo(X + 3.4, Y - 3.4); x.lineTo(X - 3.4, Y + 3.4); x.stroke(); } else { x.beginPath(); x.arc(X, Y, 4, 0, 7); x.fillStyle = q.k === 'top' ? css(1) : '#070c16'; x.fill(); x.strokeStyle = '#e8eefb'; x.lineWidth = 1.6; x.stroke(); } }
      this.base = x.getImageData(0, 0, c.width, c.height); this.k = k;
    }

    // ---------- 每帧 ----------
    draw(dt) {
      const st = this.stage, R = st.R; this.time += dt; if (!this.hold) { this.t = Math.min(this.dur, this.t + dt); this.head = smooth(0, 1, this.t / this.dur) * .35 + this.t / this.dur * .65; }
      const want = this.zU !== null ? this.zU : this.t >= this.dur ? 1 : 0; this.zoom = this.zoom === undefined ? 0 : damp(this.zoom, want, this.zU !== null ? 6 : 1.15, dt); const v = this.camera(dt), d = this.head * this.len, i = Math.min(this.n - 1, Math.round(this.idx(d))), p = this.at(d), q = this.at(Math.min(this.len, d + 2)), r0 = this.at(Math.max(0, d - 2)), k = this.kv(this.v[i]);
      const Rb = R.ribbon; if (Rb) { Rb.head = this.hold && this.zoom > .5 ? this.len + 9 : this.t >= this.dur && !this.hold ? this.len + 9 : d; Rb.wide = lerp(1.5, 1.15, this.zoom); }
      const f = norm(add(sub(q, r0), [0, 0, 1e-5])), r = norm(cross(f, [0, 1, 0])), n = cross(r, f), D = V.len(sub(v.cam, p)), sc = clamp(D / 90, 1, 9) * smooth(3200, 1500, D), c = ramp(k);
      // 回放要看得见山：暴雪和大雾的晚上，画这一帧时把雾、云和飞雪收薄，画完放回去
      const E = st.E, keep = [E.fog, E.mist, E.cover, E.snow]; E.fog = [Math.min(E.fog[0], 1 / 26000), ...E.fog.slice(1)]; if (E.mist) E.mist = E.mist.map((x, j) => (j === 2 ? Math.min(x, .0003) : j === 3 ? Math.min(x, .6) : x)); E.cover = Math.min(E.cover || 0, .3); E.snow = Math.min(E.snow, 500);
      st.draw(dt, { cam: v.cam, yaw: v.yaw, pitch: v.pitch, half: v.half, noLamp: true, sharp: 1, post: { uHyp: 0, uFrost: 0, uHit: 0, uGog: 0, uFade: 0 }, more: [{ p: add(p, [0, 3.2, 0]), r: 26, c: [2.2, 1.55, .85], k: 1e9 }], extra: () => {
        if (sc > .05) R.add('ghost', SKI.tintRec(M.basis(mul(r, 1), n, mul(f, -1), p)).map((x, j) => (j < 12 && j % 4 !== 3 ? x * Math.max(.05, sc) : x)), 1);
        const pul = 1 + .25 * Math.sin(this.time * 5); R.puff(p[0], p[1] + .8 * sc, p[2], Math.max(1.6, D * .010) * pul, c[0] / 255 * 1.6, c[1] / 255 * 1.6, c[2] / 255 * 1.6, .55, 1, 0, 1, 4);
      } });
      [E.fog, E.mist, E.cover, E.snow] = keep; this.marks(v, d, dt); this.readout(d, i);
    }
    marks(v, d, dt) {
      const m = this.stage.R.vp, W = innerWidth, H = innerHeight, box = []; this.tick = (this.tick || 0) + dt; const re = this.tick > .3; if (re) this.tick = 0; const all = this.t >= this.dur || this.hold, L = W > 900 ? Math.min(480, W * .84) + W * .075 : 0;
      this.L.forEach((q, i) => { const e = this.el[i], p = sub(add(q.p, [0, .8, 0]), v.cam), w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15], x = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, y = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w; if (re) q.vis = this.clear(add(q.p, [0, 2, 0]), v.cam); const X = (x + 1) / 2 * W, Y = (1 - y) / 2 * H, bw = e.w || (e.w = e.offsetWidth || 90); let on = w > 1 && q.vis && (all || q.d <= d + 1) && X > L + 6 && X < W - bw - 8 && Y > 50 && Y < H * .80; if (on) { for (const b of box) if (Math.abs(b[1] - Y) < 26 && X < b[0] + b[2] + 8 && X + bw + 8 > b[0]) { on = false; break; } if (on) box.push([X, Y, bw]); } e.classList.toggle('on', !!on); if (on) e.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`; });
    }
    readout(d, i) {
      const c = this.cv, x = c.getContext('2d'); if (!this.base) return; x.putImageData(this.base, 0, 0); const X = this.px(d), Y = this.py(toAlt(this.Y[i])); x.strokeStyle = 'rgba(232,238,251,.55)'; x.lineWidth = 1; x.beginPath(); x.moveTo(X, 2); x.lineTo(X, c.height / this.k - 2); x.stroke(); x.beginPath(); x.arc(X, Y, 5, 0, 7); x.fillStyle = css(this.kv(this.v[i])); x.fill(); x.strokeStyle = '#070c16'; x.lineWidth = 2; x.stroke();
      const t = `<b>${mmss(this.T[i])}</b><b>${Math.round(this.v[i] * 3.6)}</b> km/h<b>${SKI.num(Math.round(toAlt(this.Y[i])))}</b> m`; if (t !== this.nowT) { this.nowT = t; this.now.innerHTML = t; }
    }
  }
  SKI.Replay = Replay;
})(typeof window !== 'undefined' ? window : globalThis);
