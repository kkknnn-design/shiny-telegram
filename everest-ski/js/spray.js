// 飞雪。三层叠起来：贴着板刃扬起的雪幕（一整张连着的薄帘子），帘子里蹦出来的雪粒，最后散成雾挂在身后。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, sat, smooth, noise } = SKI, V = SKI.V, TAU = Math.PI * 2, add = V.add, mul = V.mul, ROWS = 8, R01 = Math.random, rn = k => (R01() - .5) * k;
  const turnSide = (st, skid, side) => st > .22 || skid > .25 ? side : R01() < .5 ? -1 : 1;
  Object.assign(SKI.Stage.prototype, {
    // 火星：很快、很小，落地就灭
    spark(p, v) { const L = this.sparks || (this.sparks = []); if (L.length < 90) L.push({ p, v, t: 0, l: .16 + R01() * .34, k: .6 + R01() * .8 }); },
    drawSparks(dt) { const L = this.sparks; if (!L || !L.length) return; for (const q of L) { q.t += dt; q.v[1] -= 9.8 * dt; for (let i = 0; i < 3; i++) q.p[i] += q.v[i] * dt; const f = 1 - q.t / q.l; if (f > 0) for (let j = 0; j < 3; j++) { const b = j * .006; this.R.puff(q.p[0] - q.v[0] * b, q.p[1] - q.v[1] * b, q.p[2] - q.v[2] * b, .006 - j * .0014, 4.2 * q.k * f, 1.9 * q.k * f * f, .5 * f * f, f * (1 - j * .28), 1, 0, 1, 1.1 - j * .2); } } this.sparks = L.filter(q => q.t < q.l); },
    // 一条雪幕由许多“片”接成：每一片记着从哪儿、朝哪儿甩出去；画的时候按抛物线现算
    sheet(id, o) { const S = this.sheets || (this.sheets = []); let q = S.find(e => e.id === id && !e.end); if (!q || o.cut) { if (q) q.end = 1; q = { id, L: [], u: 0, seed: R01() * 50 }; S.push(q); if (S.length > 14) S.shift(); } o.t = 0; const b = q.L[q.L.length - 1]; if (b) q.u += Math.hypot(o.x - b.x, o.z - b.z); o.u = q.u; q.L.push(o); return q; },
    // 每一帧在雪上甩东西的地方
    spray(dt) {
      const s = this.sim, on = s.grounded && s.phase !== 'crash' && s.phase !== 'fail', F = this.F, v = s.v, ice = s.ice, pw = s.pow || 0, cr = s.crust || 0, rb = s.rub || 0, gv = s.grav || 0, soft = (1 - ice) * (1 - .55 * cr) * (1 - .45 * rb) * (1 - .92 * gv), rock = s.rockHere || 0, deep = Math.max(this.deep, pw * .85), side = s.steer >= 0 ? -1 : 1, st = sat(Math.abs(s.steer * v) / 10), wet = (1 - rock * .8) * (1 + .3 * pw - .35 * cr - .4 * rb - .85 * gv), B = this.board ? 1 : 0;
      const vx = s.vx, vy = s.vy, vz = s.vz, w = this.stance(), H = (x, z) => this.w.height(x, z);
      if (on && v > 2) {
        const carve = s.spray * wet, br = s.plow * smooth(3, 12, v), bow = sat((v - 5) / 18) * smooth(.15, .7, deep) * soft, skid = sat(s.slip * 1.8) * smooth(3, 12, v);
        for (const k of B ? [1] : [-1, 1]) {
          const turnin = st > .22 || skid > .25, dir = turnin ? side : B ? (br > .3 ? side : 0) : k, outer = dir === k || B, e0 = Math.max(carve * (turnin ? (outer ? 1 : .5) : .75), br * .95, skid) * lerp(1, .42, ice), e = Math.max(e0, bow * (outer ? .62 : .5)), id = 'k' + k; if (e < .05 || !dir) { this.cutSheet(id); continue; }
          // 板头先吃进雪里，雪从那儿掀起来，顺着板往后翻；刹车时整只板在推雪，雪被铲着往前跑，比人还快一点
          const foot = B ? 0 : k * w, A = lerp(1.30, .55, br), p = add([s.x, s.y, s.z], add(mul(F.d, A), mul(F.r, foot + dir * .045))); p[1] = H(p[0], p[2]) + .012; const gust = .72 + .75 * noise(this.time * 6.1 + k * 9, 5) + .10 * R01();
          const push = br * (3.2 + 2.6 * noise(this.time * 4.3 + k * 5, 2)), fw = 1.0 + .05 * br, lat = (.9 + 3.2 * e + 1.4 * e * e) * (1 - .35 * br) * (.8 + .4 * noise(this.time * 5.1, 9 + k)), up = (.9 + 2.6 * e + 3.6 * e * e) * gust * (.7 + .3 * soft), key = this.sideOf || (this.sideOf = {}), cut = key[id] !== dir; key[id] = dir;
          this.sheetT = this.sheetT || {}; if (cut || !((this.sheetT[id] = (this.sheetT[id] || 0) - dt) > 0)) { this.sheetT[id] = .016; this.sheet(id, { x: p[0], y: p[1], z: p[2], vx: vx * fw + F.d[0] * push, vy: vy * fw + F.d[1] * push, vz: vz * fw + F.d[2] * push, lx: F.r[0] * dir * lat, ly: F.r[1] * dir * lat, lz: F.r[2] * dir * lat, up, e: sat(e * 1.15) * lerp(1, .5, ice), life: .45 + .55 * e, cut }); }
          // 雪粒：和雪幕从同一条线上出来，有快有慢，快的飞过帘子顶上
          const n = e * (ice > .5 ? 170 : 620 + v * 26) * dt, m = Math.min(46, Math.floor(n) + (R01() < n % 1 ? 1 : 0));
          for (let i = 0; i < m; i++) { const u = lerp(-.4, A + .15, Math.pow(R01(), .4)), r1 = R01(), q = add([s.x, s.y + .02, s.z], add(mul(F.d, u), mul(F.r, foot + dir * (.03 + R01() * .06)))), L = (.3 + r1 * 1.35) * (1 + 3.4 * e) * (1 - .3 * br), U = (.3 + R01() * 1.35) * (.7 + 2.1 * e + 3.0 * e * e) * gust, f = fw - R01() * .10, P = push * (.4 + R01()), big = r1 * r1 * r1;
            this.grain(q, [vx * f + F.r[0] * dir * L + F.d[0] * P + rn(.7), vy * f + F.r[1] * dir * L + F.d[1] * P + U, vz * f + F.r[2] * dir * L + F.d[2] * P + rn(.7)], .28 + R01() * .55 + .3 * e, ice > .5 ? .0035 + big * .009 : .0030 + big * .011, ice > .5 ? 1.7 : .55 + .75 * R01()); }
          // 雪雾：雪幕打散以后留下来的，挂在身后慢慢被风吹走
          const pn = soft * (.35 + .65 * Math.max(deep, .35)) * e * (9 + v * 1.1) * dt; if (R01() < pn) for (let j = 0; j < Math.max(1, pn); j++) { const q = add([s.x, s.y + .10 + R01() * .25, s.z], add(mul(F.d, -R01() * .9), mul(F.r, foot + dir * (.25 + R01() * .7)))), f = .50 + R01() * .30; this.puff(q, [vx * f + F.r[0] * dir * (.8 + 2.4 * e), vy * f + .5 + 1.5 * e, vz * f + F.r[2] * dir * (.8 + 2.4 * e)], .9 + R01() * 1.3, .14 + R01() * .10, .8 + 1.2 * e, .07 + .17 * e, null, 1); }
          if (R01() < pn * .30) { const q = add([s.x, s.y + .25, s.z], add(mul(F.d, -1 - R01()), mul(F.r, foot + dir * .5))); this.puff(q, [vx * .22 + F.r[0] * dir, .5, vz * .22 + F.r[2] * dir], 2.6 + R01() * 1.8, .4, 2.4 + e, .055 + .06 * e, null, 1); }
        }
        // 深粉雪里冲得快，雪会漫过膝盖扑到脸上
        const face = smooth(.62, .92, deep) * smooth(12, 24, v) * soft; if (face > .02 && R01() < face * dt * 26) { const q = add([s.x, s.y + .35, s.z], add(mul(F.d, .8 + R01() * 1.3), mul(F.r, rn(1.5)))); this.puff(q, [vx * .80 + rn(1.2), vy * .84 + .9 + R01() * 1.5, vz * .80 + rn(1.2)], .40, .26, 1.15, .055 * face, null, 1); for (let i = 0; i < 7; i++) this.grain(q, [vx * .88 + rn(1.6), vy * .88 + 1.8 + R01() * 2, vz * .88 + rn(1.6)], .4, .003 + R01() * .007, .9); if (R01() < .05) this.splash(.22 + .3 * R01()); }
        if (br > .6 && v > 11 && soft > .4 && R01() < dt * 2.2) this.splash(.25 + .35 * deep);
        // 碎石上刮出火星；风壳和碎冰崩出一粒粒硬碴
        if (gv > .3 && v > 5) { const n = gv * (6 + v * 2.2) * (.35 + Math.max(carve, br, skid)) * dt * 1.6; for (let i = 0; i < n || (!i && R01() < n); i++) { const k = R01() < .5 ? -1 : 1; this.spark([s.x + F.r[0] * k * w + rn(.1), s.y + .03, s.z + F.r[2] * k * w + rn(.1)], [vx * (.45 + R01() * .4) + rn(2.4), vy * .5 + .8 + R01() * 2.6, vz * (.45 + R01() * .4) + rn(2.4)]); } }
        const hd = Math.max(cr, rb); if (hd > .3 && v > 7) { const n = hd * (18 + 60 * Math.max(carve, br, skid)) * sat(v / 22) * dt; for (let i = 0; i < n || (!i && R01() < n); i++) { const k = turnSide(st, skid, side), r = R01(); this.grain([s.x + rn(.5), s.y + .03, s.z + rn(.5)], [vx * .8 + F.r[0] * k * (1 + r * 4) + rn(2), .9 + R01() * 3.0, vz * .8 + F.r[2] * k * (1 + r * 4) + rn(2)], .5 + R01() * .4, .006 + r * r * (.012 + .018 * rb), 1.5); } }
        // 硬冰：刃刮出来的是碎冰碴，尖、亮、散得快
        const ic = ice > .5 ? sat((v - 9) / 14) * Math.max(skid, br, carve * .6) : 0, cn = ic * 70 * dt; for (let i = 0; i < cn || (!i && R01() < cn); i++) this.grain([s.x + rn(.5), s.y + .03, s.z + rn(.5)], [vx * .85 + F.r[0] * side * (1 + R01() * 5) + rn(2), .8 + R01() * 3.4, vz * .85 + F.r[2] * side * (1 + R01() * 5) + rn(2)], .35 + R01() * .3, .0045 + R01() * .005, 3.2);
      } else { this.cutSheet('k-1'); this.cutSheet('k1'); }
      for (const S of this.sheets || []) { for (const q of S.L) q.t += dt; while (S.L.length && S.L[0].t > S.L[0].life) S.L.shift(); if (!S.L.length) S.end = 1; } if (this.sheets) this.sheets = this.sheets.filter(S => S.L.length || !S.end);
    },
    cutSheet(id) { for (const S of this.sheets || []) if (S.id === id) S.end = 1; if (this.sideOf) this.sideOf[id] = 0; },
    // 落地：脚下炸开一圈雪
    burst(hit) {
      const s = this.sim, k = sat(hit / 9), F = s.frame(), soft = 1 - s.ice * .7, id = 'b' + (this.bn = (this.bn || 0) + 1);
      for (let i = 0; i <= 26; i++) { const a = Math.PI + i / 26 * TAU, c = Math.cos(a), n = Math.sin(a), j = .75 + .5 * noise(i % 26 * .9 + this.bn, 3) + .25 * R01() * (i % 26 ? 1 : 0), L = (1.6 + 4.2 * k) * j, d = add(mul(F.d, c), mul(F.r, n)), p = add([s.x, s.y, s.z], add(mul(F.d, c * 1.1), mul(F.r, n * .30))); this.sheet(id, { x: p[0], y: this.w.height(p[0], p[2]) + .01, z: p[2], vx: s.vx * 1.02, vy: s.vy * .6, vz: s.vz * 1.02, lx: d[0] * L, ly: 0, lz: d[2] * L, up: (1.4 + 4.6 * k) * j, e: (.45 + .55 * k) * soft * smooth(0, 3, Math.min(i, 26 - i)), life: .60 + .45 * k, cut: false }); } this.cutSheet(id);
      for (let i = 0; i < 90 + 230 * k; i++) { const a = R01() * TAU, u = (.6 + R01() * 3.8) * (.4 + k), r = R01(); this.grain(add([s.x, s.y + .04, s.z], add(mul(F.r, rn(.8)), mul(F.d, rn(1.7)))), [s.vx * (.88 + .14 * R01()) + Math.cos(a) * u, s.vy * .6 + .6 + R01() * 5 * (.3 + k), s.vz * (.88 + .14 * R01()) + Math.sin(a) * u], .45 + R01() * .7, .0035 + r * r * r * .014, .6 + .7 * R01()); }
      for (let i = 0; i < 7 + 16 * k * soft; i++) this.puff([s.x + rn(1.8), s.y + .15, s.z + rn(1.8)], [s.vx * .55 + rn(4), .7 + R01() * 2, s.vz * .55 + rn(4)], 1.1 + R01() * 1.4, .28, 1.5 + k, .10 + .16 * k, null, 1);
    },
    drawSpray(warp) {
      const O = this.veil || (this.veil = new Float32Array(26000 * 8)), c = this.vw.cam, E = this.E, wx = E.wd[0] * E.wind * 5, wz = E.wd[1] * E.wind * 5, K = .85, GR = 9.2; let n = 0;
      const row = (q, S, out, ku, kl, ks) => { // 一片雪从下到上 ROWS+1 个点；同一片画两层，里层矮而密，外层高而稀，才有厚度
        const t = q.t, a = (1 - Math.exp(-K * t)) / K, dr = GR * (t - a) / K, u = t / q.life, al = q.e * smooth(0, .07, t) * (1 - u) * (1 - u * .35); for (let j = 0; j <= ROWS; j++) { const f = j / ROWS, h = Math.pow(f, .8), l = (.25 + 1.0 * h) * kl, x = q.x + (q.vx * (1 - .10 * h) + q.lx * l) * a + wx * (t - a) * h, z = q.z + (q.vz * (1 - .10 * h) + q.lz * l) * a + wz * (t - a) * h, y = Math.max(q.y + (q.vy + q.ly * l + q.up * ku * h * (1.16 - .16 * h)) * a - dr, q.y + (q.vy * .9 + q.ly * l) * a - .01), w = warp([x, y, z]), o = j * 8; out[o] = w[0] - c[0]; out[o + 1] = w[1] - c[1]; out[o + 2] = w[2] - c[2]; out[o + 3] = q.u; out[o + 4] = f; out[o + 5] = al; out[o + 6] = u; out[o + 7] = S.seed + ks; } };
      let A = this.rowA || (this.rowA = new Float32Array((ROWS + 1) * 8)), B = this.rowB || (this.rowB = new Float32Array((ROWS + 1) * 8)); const put = (r, j) => { O.set(r.subarray(j * 8, j * 8 + 8), n * 8); n++; };
      for (const [ku, kl, ks] of [[1, 1, 0], [.60, .72, 17.3]]) for (const S of this.sheets || []) { const L = S.L; if (L.length < 2) continue; row(L[0], S, A, ku, kl, ks); for (let i = 1; i < L.length && n < 25800; i++) { row(L[i], S, B, ku, kl, ks); for (let j = 0; j < ROWS; j++) { put(A, j); put(B, j); put(B, j + 1); put(A, j); put(B, j + 1); put(A, j + 1); } const q = A; A = B; B = q; } }
      this.R.veil = n ? O.subarray(0, n * 8) : null;
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
