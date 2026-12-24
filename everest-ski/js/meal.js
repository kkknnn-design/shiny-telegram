// 吃早饭的动作。只算位置，不画：给出这一刻身体、两只手、碗勺杯饼各在哪儿，穿没穿模可以拿程序逐帧查。
// 屋子的坐标：我坐在原点附近朝 -z，桌子在面前，地面 y=0。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, sat, smooth, noise } = SKI, V = SKI.V, { add, sub, mul, dot, cross, norm, len, mix } = V, H = SKI.Hands, PI = Math.PI;
  const TOP = .62, Y0 = TOP + .004, BOWL = [0, Y0, -.47], PLATE = [-.305, Y0, -.525], CUP = [.318, Y0, -.485], CHILI = [.158, Y0, -.590], SNACK = [-.365, Y0, -.345], DOG = { from: [-1.70, .30], to: [-1.215, .115], a: 1.22 };
  const ARMU = .315, ARML = .285, LEGU = .425, LEGL = .262, SC = .94, io = u => { u = sat(u); return u * u * (3 - 2 * u); }, part = (u, a, b) => sat((u - a) / (b - a));
  // 吃一口要做的事，一步一步，单位秒
  const STEPS = {
    stew: [['scoop', .95], ['lift', .75], ['blow', 1.5], ['in', .62], ['chew', 2.1], ['gulp', .55]],
    drink: [['lay', .70], ['grab', .55], ['lift', .85], ['sip', 2.7], ['down', .85], ['wipe', 1.15], ['take', .95]],
    tea: [['grab', .75], ['lift', .85], ['blow', 1.35], ['sip', 1.25], ['warm', 1.7], ['down', 1.15]],
    cake: [['grab', 1.15], ['tear', 1.15], ['dip', 1.35], ['lift', .85], ['bite', .45], ['chew', 1.7], ['bite2', .45], ['chew2', 1.8], ['gulp', .5]],
    dog: [['grab', .85], ['reach', 1.05], ['give', 1.1], ['pat', 2.3], ['back', .9]] };

  // ---------- 朝向：矩阵、四元数 ----------
  const mb = (x, y, z, p) => [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, p[0], p[1], p[2], 1];
  const at = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]], dirm = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]];
  const mm = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  const yaw = (a, p) => { const c = Math.cos(a), n = Math.sin(a); return [c, 0, n, 0, 0, 1, 0, 0, -n, 0, c, 0, p[0], p[1], p[2], 1]; }, rx = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; }, rz = a => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }, tr = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  const toQ = m => { const t = m[0] + m[5] + m[10]; let q; if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[6] - m[9]) / s, (m[8] - m[2]) / s, (m[1] - m[4]) / s, s / 4]; } else if (m[0] > m[5] && m[0] > m[10]) { const s = Math.sqrt(1 + m[0] - m[5] - m[10]) * 2; q = [s / 4, (m[4] + m[1]) / s, (m[8] + m[2]) / s, (m[6] - m[9]) / s]; } else if (m[5] > m[10]) { const s = Math.sqrt(1 + m[5] - m[0] - m[10]) * 2; q = [(m[4] + m[1]) / s, s / 4, (m[9] + m[6]) / s, (m[8] - m[2]) / s]; } else { const s = Math.sqrt(1 + m[10] - m[0] - m[5]) * 2; q = [(m[8] + m[2]) / s, (m[9] + m[6]) / s, s / 4, (m[1] - m[4]) / s]; } return q; };
  const fromQ = (q, p) => { const l = Math.hypot(...q), [x, y, z, w] = q.map(v => v / l); return [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, p[0], p[1], p[2], 1]; };
  const slerp = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } if (d > .9995) return a.map((v, i) => lerp(v, b[i] * s, t)); const o = Math.acos(d), n = Math.sin(o), x = Math.sin((1 - t) * o) / n, y = Math.sin(t * o) / n * s; return a.map((v, i) => v * x + b[i] * y); };
  // 两个摆法之间：t 走多远，arc 中途抬多高
  const tween = (a, b, t, arc) => { const p = mix([a[12], a[13], a[14]], [b[12], b[13], b[14]], t); if (arc) { const k = Math.sin(PI * t); if (arc.length) { p[0] += arc[0] * k; p[1] += arc[1] * k; p[2] += arc[2] * k; } else p[1] += arc * k; } return fromQ(slerp(toQ(a), toQ(b), t), p); };
  // 让手坐标里的两根轴对上屋里的两根轴，再让手上的一点落在指定的地方
  const fit = (h1, h2, w1, w2, hp, wp) => { const o = (a, b) => { const x = norm(a), y = norm(sub(b, mul(x, dot(x, b)))); return [x, y, cross(x, y)]; }, A = o(h1, h2), B = o(w1, w2), R = [0, 1, 2].map(c => add(add(mul(B[0], A[0][c]), mul(B[1], A[1][c])), mul(B[2], A[2][c]))), q = add(add(mul(R[0], hp[0]), mul(R[1], hp[1])), mul(R[2], hp[2])); return mb(R[0], R[1], R[2], sub(wp, q)); };
  const mir = v => [-v[0], v[1], v[2]];

  // ---------- 碗和杯子的外形，手指合上去要用 ----------
  const poly = P => (r, y) => { let d = 1e9, s = 1; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ay, ax] = P[i], [by, bx] = P[j], ex = bx - ax, ey = by - ay, wx = r - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1), 0, 1), dx = wx - ex * t, dy = wy - ey * t; d = Math.min(d, dx * dx + dy * dy); const a = y >= ay, b = y < by, c = ex * wy > ey * wx; if ((a && b && c) || (!a && !b && !c)) s = -s; } return s * Math.sqrt(d); };
  const bowlP = poly([[0, 0], [0, .036], [.003, .0405], [.012, .0445], [.018, .0545], [.030, .0705], [.046, .0835], [.062, .0915], [.076, .0955], [.0815, .0950], [.0805, .0926], [.074, .0905], [.066, .0880], [.066, 0]]), mugP = poly([[0, 0], [0, .030], [.005, .036], [.074, .0395], [.079, .0402], [.079, 0]]);
  const HND = [[.036, .062, 0], [.056, .062, 0], [.0655, .045, 0], [.056, .024, 0], [.036, .019, 0]], MUGA = 3.75, sd = { bowl: p => bowlP(Math.hypot(p[0], p[2]), p[1]), mug: p => { let d = mugP(Math.hypot(p[0], p[2]), p[1]); const c = Math.cos(MUGA), s = Math.sin(MUGA), q = [c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]]; for (let i = 0; i < 4; i++) d = Math.min(d, H.cap(q[0], q[1], q[2], [HND[i], HND[i + 1], .0052, .0052])); return d; } };
  // 侧面握：手从右边贴上来，拇指朝上。al 绕着碗转多少，ti 手掌往下托多少
  const wrapGrip = (sdf, R, y, zc, al, ti, open, full) => {
    const c = Math.cos(ti), s = Math.sin(ti), Yh = [c, -s, 0], Xh = [-s, -c, 0], Zh = [0, 0, 1]; let m = mb(Xh, Yh, Zh, [0, y, 0]); m = mm(yaw(-al, [0, 0, 0]), m); const rad = dirm(yaw(-al, [0, 0, 0]), [1, 0, 0]), bk = dirm(yaw(-al, [0, 0, 0]), [0, 0, 1]);
    // 从外往里推，直到手掌碰上
    const place = x => { m[12] = rad[0] * x + bk[0] * zc; m[13] = y; m[14] = rad[2] * x + bk[2] * zc; }, gap = () => { let d = 9; for (const c0 of [...H.PALM, [H.PALM[0][0], [-.0300, -.016, -.055], .0150, .0125]]) for (let t = 0; t <= 1.01; t += .2) d = Math.min(d, sdf(at(m, mix(c0[0], c0[1], t))) - lerp(c0[2], c0[3], t) - .0021); return d; };
    let lo = R - .02, hi = R + .09; for (let i = 0; i < 22; i++) { const x = (lo + hi) / 2; place(x); if (gap() > .0006) hi = x; else lo = x; } place(hi); const A = H.close(open, full, p => sdf(at(m, p))); return { m, A }; };
  const GB = wrapGrip(sd.bowl, .09, .0500, .052, .30, .42, [[-.05, .02, .0, .02], [-.05, .02, 0, 0], [-.05, .02, 0, -.02], [-.02, .02, 0, -.05], [.42, .05, -1.0, -.05, .0]], [[1.2, 1.3, .7, .02], [1.2, 1.3, .7, 0], [1.2, 1.3, .7, -.02], [1.2, 1.3, .7, -.05], [.10, .62, -1.35, .5, .6]]);
  const GM = wrapGrip(sd.mug, .04, .0530, .052, .10, 0, [[-.05, .02, .0, .02], [-.05, .02, 0, 0], [-.05, .02, 0, -.02], [-.02, .02, 0, -.05], [.75, .35, -1.0, -.05, .0]], [[1.35, 1.5, .8, .02], [1.35, 1.5, .8, 0], [1.35, 1.5, .8, -.02], [1.35, 1.5, .8, -.05], [.10, 1.20, -1.5, .7, .7]]);
  // 左手托杯底：掌心朝上，杯子坐在手指根上
  const GU = (() => { const m = mb([-1, 0, 0], [0, -1, 0], [0, 0, 1], [0, 0, 0]), f = dirm(yaw(-.75, [0, 0, 0]), [0, 0, 1]); let R = mm(yaw(-.75, [0, 0, 0]), m); const pc = at(R, [.004, 0, -.088]); R[12] = -pc[0]; R[14] = -pc[2]; void f; let lo = -.06, hi = .0; for (let i = 0; i < 20; i++) { const y = (lo + hi) / 2; R[13] = y; let d = 9; for (const c of H.PALM) for (let t = 0; t <= 1.01; t += .2) d = Math.min(d, sd.mug(at(R, mix(c[0], c[1], t))) - lerp(c[2], c[3], t) - .0021); if (d > .0006) lo = y; else hi = y; } R[13] = lo; const A = [[.02, .10, .06, .06], [0, .10, .06, .01], [.02, .12, .06, -.04], [.06, .16, .08, -.10], [.95, .10, -.6, .10, .10]]; return { m: R, A }; })();
  // 攥住一根竖着的柄：柄沿着手的 X 轴穿过掌心
  const ROD = (() => { const p = [0, -.0275, -.0850]; return { p, A: H.close([[.2, .3, .1, 0], [.2, .3, .1, 0], [.2, .3, .1, 0], [.2, .3, .1, 0], [.45, .9, -1.0, 0, 0]], [[1.5, 1.7, 1.1, 0], [1.5, 1.7, 1.1, 0], [1.5, 1.7, 1.1, 0], [1.5, 1.7, 1.1, 0], [.25, 1.1, -1.0, .8, .9]], q => Math.hypot(q[1] - p[1], q[2] - p[2]) - .0088) }; })();
  // 右手的握法镜像成左手的
  const mirM = m => [m[0], -m[1], -m[2], 0, -m[4], m[5], m[6], 0, -m[8], m[9], m[10], 0, -m[12], m[13], m[14], 1];
  const P = Object.assign(H.P, { bowl: GB.A, mug: GM.A, under: GU.A,
    slab: [[.584, .051, .034, .07], [.642, .063, 0, .06], [.578, .106, 0, -.02], [.384, .209, .123, .0], [.005, .49, -1.54, .265, -.05]],
    slabO: [[.40, .05, .03, .07], [.45, .06, 0, .06], [.42, .10, 0, -.02], [.30, .20, .12, 0], [.35, .30, -1.2, .0, -.05]],
    pinchO: [[1.10, .12, .05, -.05], [1.15, .15, .05, -.05], [.95, .70, .25, 0], [.95, .70, .28, 0], [.20, .75, -1.2, -.05, 0]],
    penO: [[.45, .60, .25, .03], [.50, .60, .10, .05], [.80, .80, .35, 0], [.85, .80, .35, 0], [.65, .55, -.7, .15, .0]] });
  const PEN = { q: [-.0232, -.0535, -.1107], d: norm([-.247, .792, .558]), s: .150 }, SLAB = { p: [-.0213, -.0305, -.1134], n: [0, -.817, .577], s: [0, -.577, -.817] }, PIN = { p: [-.0172, -.0810, -.0871] };

  // ---------- 身体 ----------
  // lk = [偏航, 俯仰]；reach 往前够多少
  function body(lk, close, t, reach) {
    const k = smooth(-.30, -.90, lk[1]) * (1 - .7 * (close || 0)), th = .12 + .19 * k + (reach || 0) + .006 * Math.sin(t * 1.3), c = Math.cos(th), s = Math.sin(th), x = [1, 0, 0], y = [0, c, -s], z = [0, s, c], o = [0, .505, .125], on = q => add(o, add(add(mul(x, q[0] * SC), mul(y, q[1] * SC)), mul(z, q[2] * SC)));
    return { x, y, z, o, on, eye: add(add(o, mul(y, .575 * SC + .118)), mul(z, -.088)), sh: e => on([e * .170, .462, -.004]), hip: e => add(o, [e * .088, .005, 0]), cuff: e => [e * .165, .335, -.50], foot: e => [e * .165, .012, -.515] };
  }
  // 袖口套在手套腕口外面：小臂的末端比手腕靠后一截，手弯得多也不露空袖筒
  const wristOf = m => at(m, [0, -.002, .030]);
  // 手腕的朝向跟着小臂走：先猜一个方向，算出手肘，再回来改，几回就稳
  const settle = (S, side, hint, f) => { let d = norm([side * .45, -.45, .75]), m; for (let i = 0; i < 6; i++) { m = f(d); const w = wristOf(m), E = SKI.elbow(S, w, ARMU, ARML, hint); d = norm(mix(d, norm(sub(E, w)), i ? .75 : 1)); } return m; };

  // 手肘往手掌顺着的方向让，手腕就不折；要是压进桌面就抬起来
  const swing = (S, m, base, side, free, k) => { const w = wristOf(m), ax = norm(sub(w, S)), Z = [m[8], m[9], m[10]], q = sub(Z, mul(ax, dot(Z, ax))), b = norm(sub(base, mul(ax, dot(base, ax)))); let v = norm(add(mul(b, .75), mul(q, k || 1.15)));
      for (let i = 0; i < 14; i++) { const E = SKI.elbow(S, w, ARMU, ARML, v); let hit = 0; for (let j = 0; j <= 5; j++) { const c = mix(E, w, j / 5 * .9); if (!free && c[2] < -.255 && c[1] < TOP + .046) hit = 1; } if (!hit) break; v = norm(add(v, [side * .03, .13, 0])); } return v; };

  // ---------- 三张饼，每张撕五回 ----------
  // 角度从饼上某处量起，60 度一瓣。w 这回撕哪瓣，g 左手捏哪瓣；剩下的那几瓣是 sec4 … sec1
  const A6 = PI / 3, SERV = [null, { all: 1, g: 1.47, w: -.47 }, { w: 5, g: 1 }, { w: 2, g: 5 }, { w: 4, g: 1 }, { w: 3, g: 0 }], RG = .074, TH = .0085, TILT = -150 * PI / 180, STACK = [[.004, .0225, -.003, .3], [-.004, .0315, .002, -.5], [.002, .0405, .003, 0]];
  const onPan = (m, a, r, y) => at(m, [Math.sin(a) * r, y === undefined ? TH * .5 : y, -Math.cos(a) * r]);
  const stackM = i => { const q = STACK[i]; return mm(yaw(TILT, add(PLATE, [q[0], q[1], q[2]])), tr(0, 0, 0)); };

  const DIP = [[-.702, -.641, -.310], [-.196, -.885, .422]], EAT = [1.01, .858, -.142, .905, .556, -.303];
  // ---------- 这一刻 ----------
  // s：{ eat, pg(n), on(n), look, level, pans, treats, t, close, dogK, huffy }
  function pose(s) {
    const e = s.eat, k = e ? e.k : null, G = s.pg, on = s.on, t = s.t, lv = s.level, lk = [clamp(s.look[0], -.55, .55), clamp(s.look[1], k === 'tea' || k === 'drink' ? -.50 : -.72, .04)], out = { things: [], hands: {} }, th = out.things, put = (n, m) => th.push([n, m]);
    const hold2 = (a, b) => io(a) * (1 - io(b)), reach = k === 'cake' ? .15 * hold2(part(G('grab'), 0, .40), part(G('grab'), .55, 1)) + .11 * hold2(part(G('dip'), .05, .50), part(G('lift'), .0, .8)) : k === 'tea' ? .13 * hold2(part(G('grab'), 0, .7), part(G('lift'), .05, .6)) + .13 * hold2(part(G('down'), .15, .55), part(G('down'), .72, 1)) : k === 'dog' ? .10 * hold2(part(G('grab'), 0, .5), part(G('reach'), 0, .5)) : 0, B = out.body = body([s.look[0], s.look[1]], s.close, t, reach), eye = B.eye;
    const cy = Math.cos(lk[0]), sy = Math.sin(lk[0]), cp = Math.cos(lk[1]), sp = Math.sin(lk[1]), lf = [sy * cp, sp, -cy * cp], rr = [cy, 0, sy], uu = [-sy * sp, cp, cy * sp], O = (f, r, u) => add(eye, add(mul(lf, f), add(mul(rr, r), mul(uu, u)))), mouth = O(.108, 0, -.092); out.mouth = mouth; out.lf = lf; out.uu = uu; out.rr = rr;
    const SR = B.sh(1), SL = B.sh(-1), hintR = [.62, -.62, .30], hintL = [-.62, -.62, .30], bl = on('blow') ? Math.sin(sat(e.t / 1.2) * PI) : 0;
    // ---- 勺子 ----
    const y = lerp(.028, .0665, lv), spoonM = (tip, Zs, tilt) => { const Z = norm(Zs), X = norm(cross([0, 1, 0], Z)), Y = cross(Z, X), m = mb(X, Y, Z, tip); return tilt ? mm(m, rz(tilt)) : m; };
    const Zr = norm([.70, .60, .30]), restTip = [BOWL[0] + .030, BOWL[1] + Math.max(y + .020, .0605), BOWL[2] + .006], restS = spoonM(restTip, Zr), laidS = spoonM([.198, Y0 + .0125, -.452], [.45, .035, .89]), relS = spoonM([.198, Y0 + .0145, -.452], [.45, .32, .89]);   // 放勺子：勺头先挨桌，柄还斜着就松手，让它自己落下去，手才不会陷进桌面
    const penGrip = S => settle(SR, 1, hintR, d => { const Z = [S[8], S[9], S[10]]; return fit(PEN.d, [0, 0, 1], Z, d, PEN.q, at(S, [0, .0042, PEN.s])); });
    let spoon = restS, full = 0;
    if (k === 'stew') {
      const sc = G('scoop'), w = Math.sin(sc * PI), up = io(G('lift')), inn = G('in'), ip = io(part(inn, 0, .45)) * (1 - io(part(inn, .62, 1))), bk = io(part(G('chew'), 0, .52));
      let tip = add(restTip, [-.030 * Math.sin(sc * 6.6) * w, -.012 * smooth(.05, .3, sc) * (1 - smooth(.6, .95, sc)) * lv + .035 * smooth(.62, 1, sc), -.022 * w]), Z = norm(mix(Zr, [.88, .36, .22], smooth(.55, 1, sc)));
      const hov = O(.285, .030, -.105), Zh = norm(add(add(mul(rr, .93), mul(uu, .13)), mul(lf, .10))); tip = mix(tip, hov, up); Z = norm(mix(Z, Zh, up)); tip = add(tip, mul(uu, .0022 * Math.sin(t * 9) * bl)); const Zm = norm(add(add(mul(rr, .80), mul(lf, .56)), mul(uu, .06)));
      tip = mix(tip, add(mouth, mul(Zm, .034)), ip); Z = norm(mix(Z, Zm, ip)); const tl = -.30 * smooth(.35, .6, inn) * (1 - smooth(.7, 1, inn));
      if (bk > 0) { tip = mix(tip, restTip, bk); tip[1] += .035 * Math.sin(PI * bk); Z = norm(mix(Z, Zr, io(part(G('chew'), .05, .52)))); } spoon = spoonM(tip, Z, tl); full = sc > .55 && inn < .5 ? 1 : 0;
    }
    // ---- 碗 ----
    const dr = k === 'drink', upB = dr ? io(G('lift')) * (1 - io(G('down'))) : 0, sip = dr ? smooth(0, .22, G('sip')) * (1 - smooth(.88, 1, G('sip'))) : 0, tl = sip * lerp(.40, .92, G('sip'));
    const bAt = k0 => { const near = add(O(.30, 0, -.21), [0, 0, 0]), lip = [0, .0795, .0945], tilt = rx(tl), y1 = yaw(lk[0], [0, 0, 0]), R = mm(y1, tilt), l = dirm(R, lip), atM = sub(add(mouth, mul(uu, -.004)), l), p = mix(BOWL, mix(near, atM, sip), k0); return mm(mm(yaw(lk[0] * k0, p), tilt), tr(0, 0, 0)); }, bowl = bAt(upB); out.bowl = bowl; out.tilt = tl; out.sip = sip; out.soup = y; put('bowl', bowl);
    const bowlR = b => mm(b, GB.m), bowlL = b => mm(b, mirM(GB.m)), baseL = { m: bowlL(bowl), A: P.bowl };
    // ---- 茶 ----
    const tea = k === 'tea', upC = tea ? io(part(G('lift'), 0, .74)) * (1 - io(part(G('down'), .10, .60))) : 0, spC = tea ? smooth(0, .30, G('sip')) * (1 - smooth(.75, 1, G('sip'))) : 0, wm = tea ? io(G('warm')) : 0;
    const cupM = (() => { const R = mm(yaw(lk[0], [0, 0, 0]), rx(.78 * spC)), l = dirm(R, [0, .078, .0385]), atM = sub(add(mouth, mul(uu, -.003)), l), h0 = O(.275, 0, -.165), low = O(.275, 0, -.185), f = mix(mix(h0, atM, spC), low, wm); out.cupUp = mm(yaw(lk[0], f), rx(.78 * spC)); out.cupB = mm(yaw(lk[0] * upC, mix(CUP, f, upC)), rx(.78 * spC)); return mm(out.cupB, yaw(-.50 * upC, [0, 0, 0])); })(); out.cup = cupM; out.sipC = spC; put('cup', mm(cupM, yaw(-MUGA, [0, 0, 0]))); put('tea', mm(cupM, tr(0, 0, 0)));
    // ---- 饼 ----
    let pan = null, piece = null, rem = 0, srv = null; const busyC = k === 'cake', took = busyC && G('dip') >= .02; { // pans 在开始蘸酱那一刻减一
      const left = s.pans + (took ? 1 : 0), fl = left > 0 ? Math.floor((left - 1) / 5) : 0, r = left > 0 ? (left - 1) % 5 + 1 : 0; for (let i = 0; i < fl; i++) put('sec5', stackM(i));
      if (r) { const M0 = stackM(fl), name = 'sec' + r; if (!busyC) { put(name, M0); if (r === 5 && fl === 2) put('butter', M0); else if (fl === 2 && r > 1) put('butterS', M0); } else {
        srv = SERV[r]; rem = r; const gA = srv.g * A6, wA = srv.w * A6, sep = ((gA - wA) % (2 * PI) + 2 * PI) % (2 * PI), de = (PI - sep) / 2, rho = PI / 2 + de - wA, n = norm(add(mul(lf, -.60), mul(uu, .80))), aw = norm(cross(n, rr)), c0 = O(.375, -.01, -.150), front = mm(mb(rr, n, mul(aw, -1), sub(c0, mul(n, TH * .5))), yaw(rho, [0, 0, 0]));
        const gr = G('grab'), up = io(part(gr, .46, 1)), te = G('tear'), di = G('dip'), rip = io(part(te, .30, 1)), back = io(part(di, .02, .50)), pull = Math.sin(part(te, .10, .34) * PI) * .006;
        let m = tween(M0, front, up, .05); const off = add(mul(rr, -.040 * rip - pull), mul(uu, .006 * rip)); if (te > 0) { m = m.slice(); const w = .10 * Math.sin(te * PI); m = mm(m, rz(0 * w)); m[12] += off[0]; m[13] += off[1]; m[14] += off[2]; } if (back > 0) { if (srv.all) m = m; else m = tween(m, M0, back, .05); }
        const gone = srv.all; pan = { m, g: gA, on: gr >= .46 && !(back >= 1) && !(gone && te > .55) }; const rest = te > .30 ? 'sec' + (r - 1) : name; if (!gone) { put(rest, m); if (fl === 2) put(r === 5 && te <= .30 ? 'butter' : 'butterS', m); } else if (te <= .30) put(name, m);
        // 撕下来的那一瓣（最后剩两瓣时整块递过去）：捏在右手里
        const cA = gone ? A6 * .5 : wA, pA = wA, PW = onPan(front, pA, RG), n0 = [front[4], front[5], front[6]], w0 = norm(sub(onPan(front, cA, 0), onPan(front, cA, RG))); let p = add(PW, mul(rr, pull)), nn = n0, ww = w0; if (te > 0) { p = add(p, add(mul(rr, .055 * rip), mul(uu, .012 * rip))); nn = norm(add(n0, mul(rr, .35 * rip))); }
        const loc = (a, r) => [Math.sin(a) * r, TH * .5, -Math.cos(a) * r], turn = (n1, w1, n2, w2, t1) => { const B = (n, w) => { const y1 = norm(sub(n, mul(w, dot(n, w)))); return toQ(mb(cross(y1, w), y1, w, [0, 0, 0])); }, q = fromQ(slerp(B(n1, w1), B(n2, w2), t1), [0, 0, 0]); nn = [q[4], q[5], q[6]]; ww = [q[8], q[9], q[10]]; }, ori = (n1, w1) => { const y1 = norm(sub(n1, mul(w1, dot(n1, w1)))); return mm(mb(cross(y1, w1), y1, w1, [0, 0, 0]), yaw(-(gone ? cA : 0), [0, 0, 0])); }, gp = loc(gone ? pA : 0, RG), tipTo = (q, r, n1, w1) => sub(q, dirm(ori(n1, w1), sub(loc(gone ? cA : 0, r), gp)));
        if (di > 0) { const tipD = add(CHILI, [.004, .0215, .002]), wd = norm(DIP[0]), nd = norm(DIP[1]), a = io(part(di, 0, .52)), dab = Math.sin(part(di, .52, .92) * PI), pd = add(tipTo(tipD, .004, nd, wd), [.012 * Math.sin(di * 26) * dab, .030 * (1 - io(part(di, .40, .62))) + .05 * io(part(di, .86, 1)), .006 * Math.cos(di * 26) * dab]); p = mix(p, pd, a); p[1] += .045 * Math.sin(PI * a); turn(nn, ww, nd, wd, a); }
        if (G('lift') > 0) { const u = io(G('lift')), b1 = Math.sin(G('bite') * PI), b2 = Math.sin(G('bite2') * PI), wm2 = norm(add(add(mul(lf, -EAT[0]), mul(rr, -EAT[1])), mul(uu, EAT[2]))), nm = norm(add(add(mul(uu, EAT[3]), mul(rr, EAT[4])), mul(lf, EAT[5]))), hold = O(.300, .055, -.150), bt = G('bite') > .5, atM = tipTo(mouth, (bt ? .036 : 0) + .016, nm, wm2), cd = on('chew') ? -.045 * Math.sin(sat(e.t / 1.7) * PI) : 0; p = mix(p, add(hold, mul(uu, cd)), u); p[1] += .035 * Math.sin(PI * u); p = mix(p, atM, Math.max(b1, b2)); turn(nn, ww, nm, wm2, u); }
        nn = norm(sub(nn, mul(ww, dot(nn, ww)))); const eaten = G('bite2') > .5, pm = ori(nn, ww), org = sub(p, dirm(pm, gp)); pm[12] = org[0]; pm[13] = org[1]; pm[14] = org[2]; if (!eaten && te > .30) { const bt = G('bite') > .5; put(gone ? (bt ? 'sec1b' : 'sec1') : bt ? 'tornB' : 'tornS', pm); if (di > .62 && !bt) put('dab', mm(pm, mm(yaw(gone ? cA : 0, [0, 0, 0]), tr(0, .0085, -.012)))); }
        piece = { p, n: nn, w: ww, on: te >= .10 && !eaten, m: pm }; } } }
    const slabGrip = (side, P0, n, into, S, hint, pr) => settle(S, side, hint, d => { const f = norm(add(mul(sub(d, mul(n, dot(d, n))), -(1 - pr)), mul(into, pr))), a = side > 0 ? v => v : mir; return fit(a(SLAB.n), a(SLAB.s), n, f, a(SLAB.p), P0); });
    // ---- 右手 ----
    const go = (a, b, u, arc, open) => { const w = io(u), o = open ? Math.sin(PI * sat(u)) : 0, A = H.mixP(a.A, b.A, w); return { m: tween(a.m, b.m, w, arc), A: o ? H.mixP(A, open, o * .8) : A }; }; const offB = { m: baseL.m.slice(), A: P.open }; offB.m[12] -= .045; offB.m[13] += .020; const home = (c, u, arc) => u < .72 ? go(c, offB, u / .72, arc || [-.02, .05, .03]) : go(offB, baseL, (u - .72) / .28), leave = (c, u, arc) => u < .24 ? go(baseL, offB, u / .24) : go(offB, c, (u - .24) / .76, arc); let R = null, L = null;
    if (busyC) { // 先放开勺子，去撕，蘸，吃，再回来拿勺子
      const te = G('tear'), hold = { m: penGrip(restS), A: P.pen }, q = slabGrip(1, piece.p, piece.n, piece.w, SR, hintR, srv.all && te < 1 ? .35 * io(part(te, .4, 1)) : .35), gr = G('grab'), eat = G('bite2') > .5 ? io(part(G('chew2'), .02, .55)) : 0;
      if (te === 0) { const wait = { m: q.slice(), A: P.slabO }, o = add(mul(rr, .050), mul(uu, -.012)); wait.m[12] += o[0]; wait.m[13] += o[1]; wait.m[14] += o[2]; R = go(hold, wait, part(gr, .10, 1), [.055, .035, .03], P.penO); }
      else { const c = io(part(te, 0, .12)), o = mul(add(mul(rr, .050), mul(uu, -.012)), 1 - c), m = q.slice(); m[12] += o[0]; m[13] += o[1]; m[14] += o[2]; R = { m, A: H.mixP(P.slabO, P.slab, c) }; if (eat > 0 || G('bite2') > .5) R = go({ m, A: P.slab }, hold, eat, [.05, .02, .02], P.penO); }
      R.spoon = 0;
    } else if (tea) {
      const hold = { m: penGrip(restS), A: P.pen }, mug = { m: mm(cupM, GM.m), A: P.mug }, u = part(G('grab'), 0, 1), d = part(G('down'), .62, 1), off = c => { const m = c.m.slice(), r = dirm(m, [0, 1, 0]); m[12] += r[0] * .030; m[13] += r[1] * .030; m[14] += r[2] * .030; return { m, A: P.open }; };
      if (d > 0) { R = d < .25 ? go(mug, off(mug), d / .25) : go(off(mug), hold, (d - .25) / .75, [.02, .055, .04], P.penO); } else if (u < 1) R = u < .75 ? go(hold, off(mug), u / .75, [.02, .055, .04], P.penO) : go(off(mug), mug, (u - .75) / .25); else R = mug;
    } else if (dr) {
      const upS = restS.slice(), S1 = (upS[13] += .062, G('lay') < .34 ? tween(restS, upS, io(G('lay') / .34)) : tween(upS, relS, io((G('lay') - .34) / .66), .045)), tq = part(G('take'), .46, 1), S2 = tq < .66 ? tween(relS, upS, io(tq / .66), .03) : tween(upS, restS, io((tq - .66) / .34)), hand = { m: bowlR(bowl), A: P.bowl }, gr = G('grab'), wp = G('wipe'), tk = G('take'), laid = { m: penGrip(relS), A: P.pen }; const off = c => { const m = c.m.slice(), r = dirm(m, [0, 1, 0]); m[12] += r[0] * .030; m[13] += r[1] * .030 + .01; m[14] += r[2] * .030; return { m, A: P.open }; };
      spoon = tk > .46 ? S2 : tk > 0 ? tween(laidS, relS, io(part(tk, .31, .45))) : gr > 0 ? tween(relS, laidS, Math.pow(sat(gr / .17), 2)) : S1; const wipeAt = v => { const f = mul(rr, -1), Yh = norm(add(mul(lf, -1), mul(uu, -.10))), c = O(.133, lerp(.135, -.005, v), lerp(-.098, -.088, v)), Z = norm(add(mul(rr, .93), add(mul(uu, -.36), mul(lf, .10)))); void f; return { m: fit([0, 1, 0], [0, 0, 1], Yh, Z, [0, .012, -.075], c), A: H.mixP(P.rest, P.fist, .45) }; };
      const ready = { m: laid.m.slice(), A: P.penO }; ready.m[13] += .075; ready.m[12] += .02;
      if (tk > 0) R = tk < .46 ? go(ready, laid, part(tk, 0, .44), 0) : { m: penGrip(S2), A: P.pen }; else if (wp > 0) { const m1 = wipeAt(io(part(wp, .26, .66))), a = part(wp, 0, .28), b = part(wp, .68, 1); R = a < 1 ? (a < .2 ? go(hand, off(hand), a / .2) : go(off(hand), wipeAt(0), (a - .2) / .8, [.05, .02, .02])) : b > 0 ? go(m1, ready, b, [.06, 0, .04]) : m1; }
      else if (gr >= 1) R = hand; else if (gr > 0) R = gr < .7 ? go(laid, off(hand), gr / .7, [.04, .05, .02], P.penO) : go(off(hand), hand, (gr - .7) / .3); else R = { m: penGrip(S1), A: P.pen };
    }
    if (!R) R = { m: penGrip(spoon), A: P.pen };
    put('spoon', spoon); out.spoon = spoon; out.full = full;
    // ---- 左手 ----
    if (busyC) {
      const PG = onPan(pan.m, pan.g, RG), n = [pan.m[4], pan.m[5], pan.m[6]], inn = norm(sub(onPan(pan.m, pan.g, 0), onPan(pan.m, pan.g, RG))), gr = G('grab'), q = slabGrip(-1, PG, n, inn, SL, hintL, srv.all ? .35 * (1 - io(gr)) : .35), te = G('tear'), di = G('dip'), li = G('lift'), pull = v => { const m = q.slice(), f = dirm(q, [0, 0, 1]); m[12] += f[0] * v; m[13] += f[1] * v + v * .10; m[14] += f[2] * v; return m; };
      if (gr < .46) R.w = 0; if (gr < .34) L = go(baseL, { m: pull(.045), A: P.slabO }, gr / .34, [-.03, .045, .05], P.open); else if (gr < .46) { const u = io(part(gr, .34, .44)); L = { m: pull(.045 * (1 - u)), A: H.mixP(P.slabO, P.slab, u) }; }
      else if (srv.all) { const u = part(te, .03, .16), v = part(te, .16, .9); L = u <= 0 ? { m: q, A: P.slab } : v <= 0 ? { m: pull(.045 * io(u)), A: H.mixP(P.slab, P.slabO, io(u)) } : home({ m: pull(.045), A: P.slabO }, v, [-.05, .05, .03]); if (di > 0) L = baseL; }
      else if (di < .50) L = { m: q, A: P.slab }; else { const u = part(di, .50, .62), v = sat((part(di, .62, 1) * .55 + part(li, 0, 1) * .45)); L = v <= 0 ? { m: pull(.045 * io(u)), A: H.mixP(P.slab, P.slabO, io(u)) } : v >= 1 ? baseL : home({ m: pull(.045), A: P.slabO }, v, [-.02, .06, .05]); }
    } else if (tea) { const u = part(G('lift'), .30, 1), d = part(G('down'), 0, .55), und = { m: mm(d > 0 || u < .75 ? out.cupUp : out.cupB, mirM(GU.m)), A: P.under }, low = c => { const m = c.m.slice(); m[13] -= .035; m[12] -= .02; return { m, A: P.flat }; }, a = [-.05, .095, .05]; if (d > 0) L = d < .20 ? go(und, low(und), d / .20) : home(low(und), (d - .20) / .80, a); else if (u > 0) L = u < .75 ? leave(low(und), u / .75, [-.03, .07, .07]) : go(low(und), und, (u - .75) / .25); }
    else if (k === 'dog') {
      const n = s.treats, pick = add(SNACK, [.004 * Math.sin(n * 2.4), .020, .006 * Math.cos(n * 1.9)]), gr = G('grab'), re = G('reach'), gi = G('give'), pt = G('pat'), ba = G('back'), D = dogAt(1), pin = (P0, w) => settle(SL, -1, hintL, d => { const z = norm(add(mul(d, 1 - w), mul([0, 1, 0], w))); return fit([0, 0, 1], [0, 1, 0], z, norm([.25, .5, -.8]), mir(PIN.p), P0); });
      const mz = add(D.mouth, [.052, .010, -.012]), A1 = { m: pin(pick, .62), A: P.pinch }, over = { m: pin(add(pick, [0, .06, .01]), .5), A: P.pinchO }, of = { m: pin(mz, 0), A: P.pinch }, palm = (P0, up) => settle(SL, -1, hintL, d => { const z = norm(sub(d, mul(up, dot(d, up)))); return fit([0, 1, 0], [0, 0, 1], up, z, [0, -.0125, -.075], P0); });
      const patAt = u => { const a = Math.sin(u * 2 * PI * 1.5 - PI / 2) * .5 + .5, h = add(D.head, add(mul(D.f, lerp(-.085, .010, a)), [0, D.top + .010 * Math.sin(a * PI) - .004, 0])); return { m: palm(h, norm([.10, .97, .18])), A: H.mixP(P.flat, P.rest, .35) }; };
      const hang = add(pick, [0, .075, .03]); let hold = null; if (gr < .55) L = go(baseL, over, gr / .55, [-.04, .05, .06], P.open); else if (gr < .78) L = go(over, A1, part(gr, .55, .78)); else if (re <= 0) { const u = io(part(gr, .78, 1)); hold = mix(pick, hang, u); L = { m: pin(hold, lerp(.62, .3, u)), A: P.pinch }; } else if (re < 1) { const u = io(re), p = mix(hang, mz, u); p[1] += .035 * Math.sin(PI * u); p[2] += .05 * Math.sin(PI * u); hold = p; L = { m: pin(p, .3 * (1 - u)), A: P.pinch }; } else if (gi < 1) { hold = gi < .46 ? mz : null; L = gi < .46 ? of : go(of, patAt(0), part(gi, .50, 1), [.05, .09, 0], P.open); } else if (pt < 1) L = patAt(pt); else L = home(patAt(1), ba, [-.02, .07, .06]); if (hold) { const y1 = yaw(n * 1.3, hold); put('treat', mm(y1, rz(.3))); } out.taken = gr >= .78 ? 1 : 0; void gi;
    }
    if (!L) L = baseL;
    out.hands = { R, L }; out.hint = { R: swing(SR, R.m, hintR, 1), L: swing(SL, L.m, hintL, -1) }; out.sh = { R: SR, L: SL }; out.eye = eye; out.O = O;
    { // 狗零食那一小碟
      const n = Math.max(0, s.treats - (out.taken || 0)); for (let i = 0; i < n; i++) put('treat', mm(yaw(i * 1.7 + .4, add(SNACK, [.0125 * Math.cos(i * 2.2), .0135 + (i > 2 ? .012 : 0), .0125 * Math.sin(i * 2.2)])), rz(.2 * (i % 2)))); }
    return out;
  }
  // 狗：k=0 在一旁，k=1 把头凑到我左手边
  function dogAt(k) { const p = [lerp(DOG.from[0], DOG.to[0], k), 0, lerp(DOG.from[1], DOG.to[1], k)], a = DOG.a, f = [Math.sin(a), 0, -Math.cos(a)], S = 1.12, q = (y, z) => [p[0] + f[0] * z * S, y * S - .02, p[2] + f[2] * z * S]; return { p, a, f, mouth: q(.652, .690), head: q(.735, .455), top: .098 * S }; }
  SKI.Meal = { swing, wristOf, DIP, EAT, SERV, TOP, Y0, BOWL, PLATE, CUP, CHILI, SNACK, DOG, STEPS, ARMU, ARML, LEGU, LEGL, SC, SERVES: 15, body, pose, dogAt, sd, GB, GM, GU, ROD, MUGA, mm, yaw, tr, rx, rz, at, dirm, fit, mirM, mb, PEN, SLAB, PIN, settle, tween };
})(typeof window !== 'undefined' ? window : globalThis);
