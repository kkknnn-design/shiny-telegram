// 自己造关卡：把画的线顺成一条滑得过去的坡，按摆好的地形生成雪坎、岩坎、裂缝、冰塔、落冰、雪崩；
// 摆的全是山里本来就有的东西，而且只能摆在说得通的地方。
// 还有随机出线、今天的线、先滑一遍定奖牌的试滑员、三个目标。只算数，不碰界面。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, smooth, sat, rng, toAlt, VX } = SKI, DS = SKI.LINE_DS, $t = (s, o) => SKI.t(s, o);
  // 地形。room = [往上要空出多少米, 往下要空出多少米]
  const ITEMS = SKI.ITEMS = [
    { k: 'j1', name: '小雪坎', text: '风吹出来的雪唇，一米八高，练动作用。', room: [30, 44] }, { k: 'j2', name: '大雪坎', text: '迎风面堆得老长，背风面一刀断下去三米多，能翻两圈。', room: [40, 66] }, { k: 'dr', name: '岩坎', text: '四米多直落，断面露着石头，一侧留着能绕的斜坡。', room: [66, 50] },
    { k: 'rl', name: '雪浪', text: '三道连着的雪包，压得住就不会飞。', room: [34, 160] }, { k: 'bp', name: '风蚀雪脊', text: '一百四十米被风啃出来的硬雪棱，高高低低，颠。', room: [16, 156] }, { k: 'bi', name: '蓝冰面', text: '一百二十米的硬冰，刃抓不住就横着滑。', room: [10, 134] },
    { k: 'cr', name: '冰裂缝', text: '整条横断，得飞过去。', room: [44, 50] }, { k: 'br', name: '雪桥', text: '裂缝上只剩一道没塌的雪桥。', room: [34, 40] }, { k: 'ar', name: '冰拱', text: '碎冰塔中间塌出来的一个洞，从底下穿过去。', room: [20, 20] },
    { k: 'rk', name: '乱石坡', text: '大石头从雪里支出来，左一块右一块，绕着走。', room: [26, 128] }, { k: 'sl', name: '冰塔林', text: '高高低低的冰塔挡在路上，自己找缝钻。', room: [26, 128] }, { k: 'fs', name: '会倒的冰塔', text: '你一靠近它就往路中间倒。', room: [66, 24] },
    { k: 'ic', name: '落冰', text: '高处的冰崖断了，掉下来几块冰，看准了再过。', room: [16, 130] }, { k: 'av', name: '雪崩', text: '从这里开始，整面坡追着你下来。一条线只能放一处。', room: [90, 40] },
  ];
  const KIND = SKI.ITEM = Object.fromEntries(ITEMS.map(q => [q.k, q]));
  SKI.SNOWS = ['自然', '粉雪', '硬雪', '蓝冰']; SKI.RULES = ['计时', '花样', '省电'];
  SKI.RULE_TEXT = ['越快越好。', '不看时间，看得分。跳起来做动作，连着做分更高。', '头灯的电只够撑半分钟多一点，路上有电池。没电就只剩月光。'];
  // 一条线的规格：it 地形 [[种类, 位置]]，g 压没压雪，s 雪况，r 规则。位置是“第几个控制点之后”，挪点时它跟着走
  SKI.specOf = q => ({ it: q.it || [], g: q.g ? 1 : 0, s: q.s | 0, r: q.r | 0 });
  SKI.cleanItems = a => (Array.isArray(a) ? a : []).filter(q => Array.isArray(q) && KIND[q[0]] && typeof q[1] === 'number' && isFinite(q[1]) && q[1] >= 0 && q[1] <= 200).slice(0, 60).map(q => [q[0], Math.round(q[1] * 1000) / 1000]);
  const idx = SKI.itemAt = (L, t) => { let a = 0, b = L.n - 1; while (a < b) { const m = a + b >> 1; if (L.k[m] < t) a = m + 1; else b = m; } return a; };
  // 山里的东西不能凭空出现。说不通就返回为什么
  const mean = (a, i, j) => { let s = 0, n = 0; for (let k = Math.max(0, i); k <= Math.min(a.length - 1, j); k++) { s += a[k]; n++; } return n ? s / n : 0; };
  SKI.stands = (L, k, s) => {
    const i = clamp(Math.round(s / DS), 0, L.n - 1), al = L.alt[i]; if (!L.hi) return '';
    if ((k === 'ar' || k === 'sl' || k === 'fs' || k === 'ic') && al > 7900) return '这么高的地方没有冰塔，换成乱石坡试试。';
    if ((k === 'cr' || k === 'br') && al > 8300) return '山脊上没有冰川，裂不出缝来。';
    if (k === 'ic' && Math.abs(mean(L.hi, i + 5, i + 26)) < 5) return '两边都没有高坡，冰没地方掉下来。';
    if (k === 'av' && mean(L.slope, i - 10, i + 26) < 19 && Math.abs(mean(L.hi, i - 6, i + 20)) < 16) return '这里的坡攒不住那么多雪，挪到陡一点的地方。';
    if (k === 'dr' && mean(L.slope, i - 6, i + 6) < 9) return '坡太缓，断不出岩坎。'; return '';
  };
  // 挨得太近、伸到线外面、山势说不通的都不生效；先放的优先。返回按位置排好的 { i, k, s, ok, why }
  SKI.layout = (L, items) => {
    const len = (L.n - 1) * DS, use = [], o = items.map((q, i) => ({ i, k: q[0], s: idx(L, q[1]) * DS, ok: false })); let av = 0;
    for (const q of o) { const [a, b] = KIND[q.k].room; q.a = q.s - a * (q.k === 'av' ? 0 : 1); q.b = q.s + b; if (q.s < Math.min(a, 70) + 14 || q.b > len - 24 || (q.k === 'av' && av)) continue; if ((q.why = SKI.stands(L, q.k, q.s))) continue; if (q.k !== 'av' && use.some(p => q.a < p.s + KIND[p.k].room[1] * .86 && q.b > p.s - KIND[p.k].room[0] * .86 && (q.s < p.s ? q.b > p.s - KIND[p.k].room[0] * .5 : p.b > q.s - KIND[q.k].room[0] * .5))) continue; q.ok = true; if (q.k === 'av') av = 1; else use.push(q); }
    return o.sort((x, y) => x.s - y.s);
  };
  // 线和自己交叉就压不成雪道
  SKI.crosses = L => { for (let i = 0; i < L.n; i += 3) for (let j = i + 45; j < L.n; j += 3) if ((L.x[i] - L.x[j]) ** 2 + (L.z[i] - L.z[j]) ** 2 < 2100) return true; return false; };

  // 画的线 → 一条压好的雪道
  function groom(world, L, spec) {
    const key = 'Q' + L.key(), C = world.crafts || (world.crafts = []), had = C.find(c => c.key === key); if (had) return had;
    const e = L.n - 1, P = [], ya = L.yaw(0), yb = L.yaw(e), push = (i, y, d) => P.push([L.x[i] + Math.sin(y) * d, L.z[i] - Math.cos(y) * d]);
    push(0, ya, -48); push(0, ya, -24); for (let i = 0; i < e - 3; i += 6) P.push([L.x[i], L.z[i]]); P.push([L.x[e], L.z[e]]); for (const d of [26, 52, 78, 104]) push(e, yb, d);
    const lay = SKI.layout(L, spec.it), S0 = 48, K = q => S0 + q, shapes = [], falls = [], acts = [], mix = [], pil = [], ice = [], q0 = rng((Math.abs(L.key()) % 9973) + 3); let av = 0;
    for (const q of lay) if (q.ok) {
      const s = K(q.s), m = (q.i + Math.round(q.s / 10)) % 2 ? 1 : -1;
      if (q.k === 'j1') shapes.push(['kicker', s, 0, 1.8, 12, 5]); else if (q.k === 'j2') shapes.push(['kicker', s, 0, 3.4, 17, 6.5]); else if (q.k === 'dr') shapes.push(['drop', s, 4.6, 30]);
      else if (q.k === 'rl') for (let j = 0; j < 3; j++) shapes.push(['roll', s + 26 + j * 56, 2, 24]); else if (q.k === 'bp') shapes.push(['bumps', s, s + 140, .6]); else if (q.k === 'bi') ice.push([s, s + 120]);
      else if (q.k === 'cr') shapes.push(['gap', s, 5.4, 1.5]); else if (q.k === 'br') shapes.push(['bridge', s, m * 4.5, 5]); else if (q.k === 'ar') shapes.push(['arch', s, 0]);
      else if (q.k === 'sl' || q.k === 'rk') for (let j = 0, u = s + 6, n = m; u < s + 124; j++, u += 17 + q0() * 11, n = -n) { const c = (q.k === 'rk' ? 2.0 : 1.5) + q0() * q0() * 1.6, d = n * (1.6 + q0() * 2.4); pil.push([u, d, q.k === 'rk' ? 'rock' : 'serac', c]); mix.push([u, d - n * (c + 3.3)]); }
      else if (q.k === 'fs') falls.push(s); else if (q.k === 'ic') acts.push({ k: 'ice', s, n: 4, side: m }); else if (q.k === 'av') av = s;
    }
    // 雪面：自然的按海拔来，别的整条都是那一种
    const LOOK = [null, ['kang', {}], ['cwm', { sf: [.05, .90, 0, 0] }], ['blueice', { ice: .40 }]][spec.s] || null, sec = [], at = s => { const i = clamp(Math.round((s - S0) / DS), 0, e), a = L.alt[i]; return LOOK || [a > 7600 ? 'nface' : a > 5560 ? 'cwm' : 'glacier', {}]; }, n = e * DS + 160;
    const cut = [0]; for (let s = 200; s < n; s += 200) cut.push(s); for (const [a, b] of ice) cut.push(a, b); cut.sort((a, b) => a - b);
    for (const s of cut) { const i = clamp(Math.round((s - S0) / DS), 0, e), w = lerp(18, 12.5, smooth(24, 42, L.slope[i])), on = ice.some(([a, b]) => s >= a && s < b), [id, x] = on ? ['blueice', { ice: .62 }] : at(s); sec.push(Object.assign({ id, name: '', from: s, hw: w, bowl: .005 }, x)); }
    const def = { name: '', seed: Math.abs(L.key()) % 9000 + 11, points: P, sections: sec, shapes, mix, falls, acts, pil }, R = SKI.buildRoute(world, def, null, key), t = {};
    // 平滑过弯会短一点：按真正的起点、终点把前后对上
    R.locate(L.x[0], L.z[0], t); R.s0 = clamp(t.s, 30, 70); R.locate(L.x[e], L.z[e], t); R.s1 = t.s > R.length - 220 ? t.s : R.length - 100; R.av = av;
    let dig = 0; for (let i = 0; i < R.n; i += 4) dig = Math.max(dig, Math.abs(R.y[i] - world.base(R.x[i], R.z[i]))); R.dig = dig;
    C.push(R); if (C.length > 4) C.shift(); return R;
  }
  SKI.groom = groom;

  // ---------- 关卡：奖牌、目标 ----------
  const count = (it, ...k) => it.filter(q => k.includes(q.k) && q.ok).length;
  SKI.lineGoals = (L, spec, tr) => {
    const it = SKI.layout(L, spec.it), jumps = count(it, 'j1', 'j2', 'dr'), G = [{ t: 'nofall' }];
    if (jumps > 1) G.push({ t: 'tricks', v: Math.min(12, jumps) }); else G.push({ t: 'speed', v: Math.max(50, Math.round(((tr && tr.max || 24) * 3.6 * .96) / 5) * 5) });
    if (count(it, 'av')) G.push({ t: 'lead', v: 15 }); else if (count(it, 'cr', 'br')) G.push({ t: 'nocrevasse' }); else G.push({ t: 'chain', v: Math.round((400 + jumps * 160 + L.length * .12) / 100) * 100 });
    return G;
  };
  // 试滑员的成绩定奖牌：他滑得稳，但不抢；没滑完的线按坡度估
  const guess = L => { let t = 4; for (let i = 1; i < L.n; i++) t += DS / clamp(9 + L.slope[i] * .55, 5, 27); return t; };
  SKI.lineMedal = (L, tr) => { const t = tr && tr.ok ? tr.t : guess(L), r = v => Math.round(v * 2) / 2; return [r(t * 1.05), r(t * 1.22), r(t * 1.5)]; };
  SKI.linePoints = (L, spec, tr) => { const it = SKI.layout(L, spec.it), b = 500 + count(it, 'j1', 'dr') * 520 + count(it, 'j2') * 820 + count(it, 'cr', 'ar') * 260 + L.length * .35, r = v => Math.round(v / 50) * 50; return [r(b * 1.9), r(b * 1.15), r(b * .6)]; };
  SKI.lineLevel = (world, q, L, o) => {
    const spec = L.spec || SKI.specOf(q), R = groom(world, L, spec), tr = q.tr && q.tr.k === L.key() ? q.tr : null;
    return Object.assign({ R, s0: R.s0, s1: R.s1, line: q, L, rule: spec.r, medal: SKI.lineMedal(L, tr), points: spec.r === 1 ? SKI.linePoints(L, spec, tr) : null, goals: SKI.lineGoals(L, spec, tr), avalanche: R.av || 0, batt: spec.r === 2 ? 34 : 0, hard: clamp(.18 + L.mean / 90 + spec.it.length * .012, .2, .7), seed: Math.abs(L.key()) % 100000 + 1 }, o);
  };
  SKI.linePay = (L, spec) => Math.round(clamp(L.length / 1000 * 170 * (1 + Math.min(20, SKI.layout(L, spec.it).filter(q => q.ok).length) * .05), 60, 1100) / 10) * 10;

  // ---------- 试滑员：照着线先滑一遍 ----------
  const KIT = Object.assign({ ride: 0, cut: 0 }, Object.fromEntries(SKI.GEAR.map(q => [q.id, 3])));
  SKI.trial = function* (world, level, o) {
    o = o || {}; let best = null; const swap = f => { const k = world.routes; try { return f(); } finally { world.routes = k; } }, course = swap(() => SKI.buildCourse(world, level)), cap = (level.s1 - level.s0) / 5 + 50;
    for (const skill of o.skills || [1, .82, .66]) {
      const s = swap(() => new SKI.Sim(world, course, KIT)); s.lampN = 0; s.start(); const at = []; let inp = null, n = 0, F = 0, max = 0;
      while (s.phase === 'run' || s.phase === 'crash') {
        swap(() => { world.routes = course.routes; for (let i = 0; i < 240 && (s.phase === 'run' || s.phase === 'crash'); i++) { if (n++ % 3 === 0 || !inp) inp = SKI.bot(s, [], skill); s.step(SKI.STEP, inp); inp.dx = inp.dy = 0; max = Math.max(max, s.v); if (s.falls > F) { F = s.falls; at.push(Math.round(s.main - level.s0)); } if (s.main >= level.s1) s.phase = 'done'; s.events.length = 0; } });
        if (s.time > cap || F > 5) break; yield { p: sat((s.main - level.s0) / (level.s1 - level.s0)), try: skill };
      }
      const r = { ok: s.phase === 'done', t: s.time, falls: F, at, max, air: s.maxAir, far: Math.round(s.main - level.s0), score: s.score }; if (!best || r.ok > best.ok || (r.ok === best.ok && (r.ok ? r.falls < best.falls : r.far > best.far))) best = r; if (best.ok && !best.falls) break;
    }
    return best;
  };

  // ---------- 随机出线 ----------
  // 从高处挑一点，顺着真实的坡往下走：坡太陡就斜着切，切一段换一边；缓了就直下
  const TIER = SKI.TIERS = [{ name: '轻松', len: [1100, 2000], g: [13, 21], lo: 5000, gap: [120, 210] }, { name: '刺激', len: [1600, 3000], g: [19, 29], lo: 5000, gap: [92, 160] }, { name: '玩命', len: [2000, 3600], g: [26, 37], lo: 5200, gap: [70, 128] }];
  const MENU = [{ j1: 6, rl: 4, rk: 2.4, ar: 1.4, bp: 1.4, sl: 1.8 }, { j1: 3, j2: 4, dr: 2.4, rl: 3, rk: 2.6, cr: 2, br: 2, ar: 1.4, bp: 2, sl: 3, fs: 2, ic: 2, bi: 1 }, { j2: 5, dr: 4, rk: 2.4, cr: 4, br: 2, bp: 2, sl: 3, fs: 3, ic: 4, bi: 3, rl: 1 }];
  const DEG = 57.29578;
  function walk(world, r, T) {
    const B = SKI.LINE_BOX, h = (x, z) => world.base(x, z) / VX, st = 42, grad = (x, z) => { const e = 24; return [(h(x + e, z) - h(x - e, z)) / 48, (h(x, z + e) - h(x, z - e)) / 48]; };
    let x = lerp(B[0] + 700, B[1] - 700, r()), z = lerp(B[2] + 700, B[3] - 700, r()), G = grad(x, z), S = Math.hypot(...G); if (S < .22 || S > 1.5) return null; if (toAlt(world.base(x, z)) < T.lo + 500) return null;
    const goal = lerp(T.len[0], T.len[1], r()), P = [[x, z]], want = Math.tan(lerp(T.g[0], T.g[1], r()) / DEG); let yaw = Math.atan2(-G[0], G[1]), side = r() < .5 ? 1 : -1, run = 0, len = 0, y = h(x, z), y0 = y, flat = 0, legs = lerp(180, 420, r());
    while (len < goal) {
      G = grad(x, z); S = Math.hypot(...G); const down = Math.atan2(-G[0], G[1]), off = S > want ? Math.acos(want / S) : .32 * Math.sin(len / 130 + side); if (run > legs) { run = 0; side = -side; legs = lerp(180, 420, r()); }
      const to = down + (S > want ? side * off : off); yaw += clamp(SKI.wrap(to - yaw), -.40, .40); const nx = x + Math.sin(yaw) * st, nz = z - Math.cos(yaw) * st, ny = h(nx, nz), g1 = (y - ny) / st;
      if (nx < B[0] + 200 || nx > B[1] - 200 || nz < B[2] + 200 || nz > B[3] - 200) break; if (g1 > 1.05 || S > 1.75) return null; if (g1 < .05) { if (++flat > 2 || g1 < -.03) break; } else flat = 0;
      x = nx; z = nz; y = ny; len += st; run += st; P.push([Math.round(x), Math.round(z)]);
    }
    if (len < T.len[0] * .85) return null; const m = Math.atan2(y0 - y, len) * DEG; if (m < T.g[0] - 4 || m > T.g[1] + 5) return null;
    const o = P.filter((p, i) => i % 3 === 0); if (P.length % 3 !== 1) o.push(P[P.length - 1]); o[0] = o[0].map(Math.round); return o;
  }
  SKI.dice = function (world, seed, tier) { // 出一条线：{ pts, it, g, s, r }；同一个数永远是同一条
    const T = TIER[tier], keep = world.routes; world.routes = [];
    try {
      for (let q = 0; q < 900; q++) {
        const r = rng((seed * 7919 + q * 104729 + tier * 31 + 5) | 0); for (let i = 0; i < 3; i++) r(); const pts = walk(world, r, T); if (!pts) continue; const L = new SKI.Line(world, pts, []); if (L.steep > 52 || L.up > 14 || SKI.crosses(L)) continue;
        const it = [], len = L.length, tOf = s => Math.round(L.k[clamp(Math.round(s / DS), 0, L.n - 1)] * 1000) / 1000, M = MENU[tier], ks = Object.keys(M), rule = r() < .62 ? 0 : r() < .55 ? 1 : 2, W = k => M[k] * (rule === 1 && 'j1j2drrl'.includes(k) ? 3 : 1), sum = ks.reduce((n, k) => n + W(k), 0); let s = 110 + r() * 60, av = tier > 0 && rule !== 1 && r() < [0, .22, .45][tier] ? .16 + r() * .2 : 0, prev = '';
        while (s < len - 190) {
          let u = r() * sum, k = ks[0]; for (const n of ks) { u -= W(n); if (u <= 0) { k = n; break; } } const sl = L.slope[Math.round(s / DS)]; if (k === prev && k !== 'j2' && k !== 'j1') { s += 10; prev = ''; continue; } if ((k === 'cr' || k === 'dr') && (sl > 36 || sl < 9)) k = 'j1'; if ((k === 'j1' || k === 'j2') && sl < 9) k = 'rl'; if (k === 'bi' && sl > 30) k = 'rl'; prev = k;
          { const S = s + Math.max(0, KIND[k].room[0] - 20); if (SKI.stands(L, k, S)) k = L.alt[Math.round(Math.min(S, len) / DS)] > 7900 || r() < .5 ? 'rk' : 'bp'; }
          const a = KIND[k].room; s += Math.max(0, a[0] - 20); if (s + a[1] > len - 40) break;
          it.push([k, tOf(s)]); s += a[1] + lerp(T.gap[0], T.gap[1], r()) * .55;
        }
        if (av) for (let k = 0; k < 8; k++) { const S = len * (av + k * .03); if (S < len * .55 && !SKI.stands(L, 'av', S)) { it.push(['av', tOf(S)]); break; } } if (it.length < 4) continue; const w = r(); return { pts, it, g: 1, s: w < .5 ? 0 : w < .72 ? 1 : w < .9 ? 2 : tier ? 3 : 0, r: rule, hour: r() * 6 | 0, sky: r() * 4 | 0 };
      }
    } finally { world.routes = keep; } return null;
  };
  // 出线 + 试滑，试滑员摔在哪儿就拿掉哪儿的地形，实在滑不下来就换一条。每次 yield 让出一会儿
  SKI.roll = function* (world, seed, tier) {
    for (let q = 0; q < 6; q++) {
      const d = SKI.dice(world, seed + q * 1009, tier); if (!d) continue; yield { p: 0 };
      for (let k = 0; k < 4; k++) {
        const L = new SKI.Line(world, d.pts, [], SKI.specOf(d)); if (groom(world, L, L.spec).dig > 60) break; const lv = SKI.freeLevel(SKI.lineLevel(world, d, L, { route: 'S' })), it = SKI.trial(world, lv, { skills: [1, .8] }); let r; while (!(r = it.next()).done) yield { p: r.value.p, n: q, k };
        const v = r.value; if (v.ok && v.falls === 0 && L.length / v.t > 12.5) { d.tr = Object.assign({ k: L.key() }, pickTr(v)); return d; }
        const lay = SKI.layout(L, d.it), bad = new Set(); for (const s of v.at.length ? v.at : [v.far]) { let b = null; for (const p of lay) if (p.ok && p.s < s + 60 && p.s > s - 190 && (!b || Math.abs(p.s - s) < Math.abs(b.s - s))) b = p; if (b) bad.add(b.i); } if (!bad.size) break; d.it = d.it.filter((p, i) => !bad.has(i)); if (d.it.length < 3) break;
      }
    } return null;
  };
  const pickTr = SKI.pickTr = v => ({ ok: v.ok ? 1 : 0, t: Math.round(v.t * 100) / 100, falls: v.falls, at: v.at.slice(0, 6), max: Math.round(v.max * 10) / 10, far: v.far });
  // 今天的线：一天一条，谁打开都是同一条；难度按星期几轮着来
  SKI.dayOf = t => { const d = t || new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  SKI.dayGap = (a, b) => Math.round((Date.UTC(...b.split('-').map((v, i) => i === 1 ? v - 1 : +v)) - Date.UTC(...a.split('-').map((v, i) => i === 1 ? v - 1 : +v))) / 864e5);
  SKI.daySeed = day => { const n = SKI.dayGap('2026-01-01', day); return { seed: 50000 + n * 37, tier: [1, 0, 1, 2, 1, 2, 1][((n % 7) + 7) % 7] }; };
  if (typeof module !== 'undefined') module.exports = SKI;
})(typeof window !== 'undefined' ? window : globalThis);
