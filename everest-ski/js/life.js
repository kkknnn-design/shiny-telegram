// 山上的活物、天象和怪事，以及“见闻录”。每一条都是珠峰一带真有的。
(function (g) {
  'use strict';
  const hash = x => { const s = Math.sin(x * 127.1) * 43758.5453; return s - Math.floor(s); };
  const SKI = g.SKI, { clamp, lerp, sat, smooth, wrap, damp, rng, noise, toY } = SKI, V = SKI.V || null, TAU = Math.PI * 2;
  // [编号, 名字, 在哪儿, 说明]
  // 旗云：从峰顶一侧连着山撕出去，贴着山脊的一头最浓最薄，越往下风越散，底下还挂着几缕
  SKI.plume = (R, t, wind, dTop, dx = .96, dz = .28) => {
    const y0 = SKI.toY(8848), A = SKI.smooth(60, 500, dTop), len = 1500 + 1100 * Math.min(1.4, wind);
    for (let i = 0; i < 240; i++) {
      const h1 = hash(i * 1.71 + 2), h2 = hash(i * 5.13 + 4), h3 = hash(i * 9.7 + 1), h4 = hash(i * 2.9 + 7), u = (h1 + t * (.008 + .010 * wind)) % 1, sp = Math.pow(h4, 1.6) * 230, w = 16 + 150 * Math.pow(u, .7);
      const r = sp + u * len, side = (h3 - .5) * w * 1.6, wav = Math.sin(r * .0042 - t * .22) * 34 * u + Math.sin(r * .011 - t * .5 + h2) * 11 * u;
      R.puff(r * dx - side * dz, y0 - 10 - sp * .34 * (1 - u) + u * 26 + (h2 - .70) * w * 1.15 + wav, 4 + r * dz + side * dx, 22 + 110 * Math.pow(u, .55) * (.45 + .9 * h3), .98, 1.02, 1.08, .150 * A * Math.min(1, u * 20) * Math.pow(1 - u, 1.4) * (.5 + h2), .25, i * 1.3 + t * .03 * (h2 - .5), 1.7, .5);
    }
  };
  SKI.SIGHTS = [
    ['plume', '旗云', '峰顶的背风面', '高空急流扫过峰顶，水汽在背风面凝成一面旗，朝东飘出去好几公里。旗飘得越平，上面的风越大。'],
    ['valley', '谷底的灯', '南边的云海底下', '云下面那一小团暖光是昆布河谷里的村子，离峰顶二十多公里。有人还没睡，或者已经起了。'],
    ['station', '阳台气象站', '阳台，约 8430 米', '2019 年，一支科考队把自动气象站架到了这里，是当时世界上最高的一座。它测到的风，常常能把人吹倒。'],
    ['halo', '月晕和钻石尘', '死亡地带的夜空', '月光穿过六角形的冰晶，最少偏折约 22 度，所以那个圈总是一样大。空气里一闪一闪的，是水汽直接冻成的冰晶。'],
    ['chough', '黄嘴山鸦', '南坳的帐篷上空', '登山者在约 8200 米处见过它们。它们跟着人走，等人掉下一点吃的。'],
    ['meteor', '流星', '抬头', '大多只有沙粒那么大，在一百公里左右的高处烧光。你站在这里，比地上的人离它近了八公里。'],
    ['goose', '斑头雁过月', '洛子壁和冰斗上空', '给斑头雁装上追踪器以后，人们才知道它们大多在夜里和清晨翻越喜马拉雅：那时空气更冷更密，扇翅膀省力。记录到的最高高度约 7290 米。'],
    ['slide', '远处的雪崩', '努子峰的北壁', '先看见，过好几秒才听见。三十到四十五度的雪坡最容易塌，前面那团雪雾跑得比雪还快。'],
    ['creak', '冰在夜里响', '寂静冰斗', '2018 年发表的一项研究在尼泊尔的冰川上埋了地震仪，发现天黑降温之后，冰面会成片绷裂，整夜响个不停。'],
    ['serac', '倒塌的冰塔', '昆布冰瀑', '冰瀑每天大约往下挪一米，冰塔说倒就倒。所以人们都挑夜里过，那时候冰冻得最硬。'],
    ['pika', '大耳鼠兔', '大本营边上的石堆', '在约 6130 米处有过记录，是住得最高的哺乳动物之一。它不冬眠，靠夏天晒好的干草过冬。'],
    ['yak', '牦牛', '大本营', '煤气罐、帐篷和土豆，很多是它们驮上来的。脖子上的铃铛是为了让对面的人在窄路上早点让开。'],
    ['dog', '营地的狗', '大本营', '2018 年，一条叫 Mera 的流浪狗自己跟着登山队，爬上了 7129 米的巴伦策峰。没有人见过狗爬那么高。'],
    ['eclipse', '月全食', '西南壁上空', '地球的影子盖住了月亮，只有擦过大气层的红光能照过去。月面上的那点红，是此刻地球上所有日出和日落的颜色。'],
    ['storm', '脚下的雷暴', '云海深处', '平原上来的湿气在山脚堆成雷雨云。站在八千米往下看，闪电在脚底下，云从里面亮起来。'],
    ['elmo', '圣艾尔摩之火', '风暴里的北山脊', '雷暴靠近时电场太强，尖的东西会自己放电，冒出蓝紫色的光，嘶嘶地响。看见它，就该赶紧往下走。'],
    ['avalanche', '跑赢一场雪崩', '北壁', '干雪崩几秒钟就能冲到每小时一百多公里。你能活下来，多半是因为一直没有停。'],
    ['leopard', '雪豹的眼睛', '冰川边的乱石', '它眼底有一层会反光的膜，头灯一扫就亮。它多半早就看见你了，只是没打算让你看见它。'],
    ['bharal', '岩羊', '绒布冰川的侧碛', '受惊时先站着不动，毛色和石头一模一样；实在躲不过，才往峭壁上跑。雪豹主要靠吃它们活着。'],
    ['print', '希普顿的大脚印', '霍恩拜因下方的雪原', '1951 年 11 月，希普顿和沃德在门隆冰川拍到一串大脚印，“雪人”从此出了名。一般认为是动物的脚印被太阳晒化、变大了。今晚没有太阳。'],
    ['iss', '国际空间站', '北坡的夜空', '那颗不闪的亮点在四百公里高处，一天绕地球十六圈。上面住着人。'],
    ['venus', '启明星', '东边天际', '是金星。天快亮的时候它最亮，比所有星星都亮。看见它，就知道这一夜快过去了。'],
    ['tower', '绒布冰塔林', '北坡的冰川末端', '空气又干又冷，太阳又斜又毒，冰不化成水，直接变成气，一点点被削成几十米高的尖塔。'],
  ].map(([id, name, where, text]) => ({ id, name, where, text }));

  class Life {
    constructor(st) {
      this.st = st; this.t = 0; this.hold = {}; this.at = {}; this.vis = {}; this.got = new Set(); this.r = rng(st.level.seed * 7 + 3); this.beasts = []; const id = st.level.id, fam = st.level.route, free = st.level.free, c = st.course, R = c.route, has = (a, b) => c.s0 <= b && c.s1 >= a; this.id = id;
      const at = (s, d, Q) => { const p = (Q || R).point(s, d); return [p.x, st.w.height(p.x, p.z), p.z, p.yaw]; }, beast = (k, s, d, yaw, o) => { const p = at(s, d); this.beasts.push(Object.assign({ k, x: p[0], y: p[1], z: p[2], yaw: p[3] + yaw, ph: this.r() * 9, sp: 0, s0: s, d0: d, sc: 1, mood: 0 }, o)); };
      this.spots = {};
      if (fam === 'S') {
        if (has(850, 1020)) this.spots.station = at(884, -R.at(R.hw, 884) - 4); if (has(1750, 1960)) this.chough = at(1850, 12);
        if (has(10200, 10620)) { beast('yak', 10478, 25, 2.2); beast('yak', 10492, 30, -1.9, { sc: .94 }); beast('yak', 10528, -30, 1.1, { sc: 1.03 }); beast('dog', 10404, 9, -2.4, { dog: 1 }); beast('pika', 10350, -14, 1.2); this.spots.pika = at(10350, -14); }
        if (has(9000, 9700)) beast('leopard', 9560, 27, -1.9, { shy: 1 }); this.slideAt = has(4300, 6900) ? { s: 4700 } : null; this.creak = has(4300, 7300);
      }
      if (fam === 'N' || fam === 'H') { const a = fam === 'N' ? 2920 : 2960; for (let i = 0; i < 5; i++) beast('bharal', a + i * 9 + this.r() * 5, 24 + this.r() * 12, this.r() * 6, { sc: .9 + this.r() * .15, shy: 2 }); beast('leopard', a - 260, -30, 1.6, { shy: 1 }); }
      if (fam === 'E') { beast('leopard', 2380, 34, -1.7, { shy: 1 }); for (let i = 0; i < 4; i++) beast('bharal', 3130 + i * 10 + this.r() * 5, -27 - this.r() * 9, this.r() * 6, { sc: .9 + this.r() * .15, shy: 2 }); }
      if (fam === 'I') { beast('bharal', 60, 26, 2.0, { shy: 2 }); beast('bharal', 72, 31, 2.6, { sc: .92, shy: 2 }); }
      if (fam === 'P') { beast('pika', 2330, 15, -1.4); this.spots.pika = at(2330, 15); beast('yak', 2622, -31, 1.3); beast('yak', 2640, -36, 2.4, { sc: .94 }); beast('dog', 2660, 9, -2.2, { dog: 1 }); beast('leopard', 2180, -31, 1.7, { shy: 1 }); }
      if (fam === 'E') this.spots.tower = at(900, 30); if (fam === 'I') this.spots.tower = at(150, 30);
      if ('NHR'.includes(fam)) this.spots.tower = at(Math.min(R.length, c.s1) - 120, 30);
      if (fam === 'H') { const a = 2550, n = 34; let side = 1; for (let i = 0; i < n; i++) { const p = R.point(a + i * .55, -26 + i * 1.62 + side * .10), q = R.point(a + (i + 1) * .55, -26 + (i + 1) * 1.62); st.putPrint(p.x, p.z, Math.atan2(q.x - p.x, -(q.z - p.z)), 1, 1.9, 1); side = -side; } this.spots.print = at(a + 9, 0); st.R.resetTracks(); }
      const night = SKI.azel; this.sky = {}; st.E.planets = []; if (st.E.dawn >= .2 || id === 10) { const d = fam === 'S' ? night(102, 34) : night(75, 28); st.E.planets.push({ d, b: 3.2, c: [1, .96, .86] }); this.sky.venus = d; }
      this.planetsSet = false; this.meteorT = id === 3 || id === 12 ? 9 : 22 + this.r() * 40; this.issT = id === 10 ? 26 : free ? 60 : 1e9; this.gooseT = id === 3 ? 34 : id === 4 ? 46 : id === 13 ? 52 : id === 14 ? 70 : free && fam === 'S' ? 80 : 1e9; this.flashT = 4; this.elmo = 0; this.boltT = 14; this.creakT = 12; if (st.E.planets.length && st.R.setSky) st.R.setSky(st.E);
    }
    // 视线对准、距离够近、看上一小会儿，就算看见了
    see(id, p, far, cone, need, dt) {
      const C = this.st.cam, f = this.st.f0; if (!C || !f) return; const d = [p[0] - C[0], p[1] - C[1], p[2] - C[2]], l = Math.hypot(...d) || 1; if (l > far * 1.7 || (l > (this.st.visM || 1e12) * 1.2 && id !== 'storm' && id !== 'elmo')) return; const a = this.at[id] || (this.at[id] = {}); a.p = [p[0], p[1], p[2]]; a.t = this.t; a.l = l; a.far = far; if (l > far || this.got.has(id)) return; const k = (d[0] * f[0] + d[1] * f[1] + d[2] * f[2]) / l; if (k < cone) { this.hold[id] = 0; return; } this.hold[id] = (this.hold[id] || 0) + dt; if (this.hold[id] >= need) { if (this.clear(d, l)) this.mark(id); else this.hold[id] = 0; }
    }
    // 中间有没有山挡着
    clear(d, l) { const C = this.st.cam; for (let r = 25; r < Math.min(l * .96, 9000); r *= 1.28) if (this.st.w.height(C[0] + d[0] / l * r, C[2] + d[2] / l * r) > C[1] + d[1] / l * r + 1) return false; return true; }
    look(id, d, cone, need, dt) { const C = this.st.cam; if (id !== 'elmo' && ((this.st.E.cover || 0) > .5 && this.st.wx && this.st.wx.w)) return; if (C) this.see(id, [C[0] + d[0] * 1000, C[1] + d[1] * 1000, C[2] + d[2] * 1000], 1e9, cone, need, dt); }
    mark(id, p) { if (this.got.has(id)) return; this.got.add(id); if (p) this.at[id] = { p, t: this.t, l: 0, far: 1 }; this.st.out.push({ t: 'sight', id }); }
    // 附近有没见过的东西、而且没被山挡住：挑最近的一个，让雪镜边上的光点指过去
    hint(known) {
      let best = null; for (const id in this.at) { const a = this.at[id]; if (this.t - a.t > .25 || this.got.has(id) || known[id] || id === 'leopard' || id === 'meteor' || id === 'elmo' || id === 'storm') continue; const v = this.vis[id] || (this.vis[id] = { t: -9, ok: false }); if (this.t - v.t > .4) { const C = this.st.cam, d = [a.p[0] - C[0], a.p[1] - C[1], a.p[2] - C[2]]; v.t = this.t; v.ok = this.clear(d, Math.hypot(...d)); } if (!v.ok) continue; const k = a.l / a.far + (a.far > 500 ? 2 : 0);  // 近处的活物和东西先说，天上远处的往后排
      if (!best || k < best.k) best = { id, p: a.p, k }; } return best;
    }
    say(name, k, p) { const C = this.st.cam; if (C) this.st.out.push({ t: 'sound', name, k, rel: p ? [p[0] - C[0], p[1] - C[1], p[2] - C[2]] : null }); }

    update(dt) {
      this.t += dt; const st = this.st, s = st.sim, E = st.E, id = this.id, t = this.t; if (!st.cam) return; const P = [s.x, s.y, s.z];
      const top = [0, toY(8848), 0]; if (E.wind > .3 && (E.cover || 0) < .35 && Math.hypot(P[0], P[2]) > 260) this.see('plume', [500, top[1] + 60, 120], 9000, .90, .8, dt);
      if (id === 1 || (s.main > 0 && s.main < 700 && st.level.free)) this.look('valley', SKI.azel(208, -9), .93, .9, dt);
      if (E.halo > .6) this.look('halo', E.moonDir, .90, .7, dt); if (st.ecl > .75) this.look('eclipse', E.moonDir, .90, .8, dt); if (this.sky.venus) this.look('venus', this.sky.venus, .955, .8, dt);
      if (this.spots.station) this.see('station', this.spots.station, 46, .70, .3, dt); if (this.spots.print) this.see('print', this.spots.print, 26, .62, .12, dt); if (this.spots.tower) this.see('tower', [this.spots.tower[0], this.spots.tower[1] + 9, this.spots.tower[2]], 220, .5, .6, dt); if (this.spots.pika) this.see('pika', this.spots.pika, 24, .80, .4, dt);
      // 流星
      this.meteorT -= dt; if (this.meteorT < 0 && (E.cover || 0) < .35) { const a = st.cy + (Math.random() - .5) * 1.1, e = .38 + Math.random() * .4, a2 = a + (Math.random() < .5 ? 1 : -1) * (.25 + Math.random() * .3); this.met = { t: 0, a: SKI.azel(a * 57.3, e * 57.3), b: SKI.azel(a2 * 57.3, (e - .10 - Math.random() * .16) * 57.3), len: .5 + Math.random() * .4 }; this.meteorT = 35 + Math.random() * 70; } if (this.met) { this.met.t += dt; const k = sat(this.met.t / this.met.len); if (this.met.t > this.met.len * .5) this.look('meteor', V3(this.met.a, this.met.b, k), .80, .05, dt); if (this.met.t > this.met.len + .5) this.met = null; }
      if (t > this.issT) { const u = (t - this.issT) / 95; this.iss = u < 1 ? SKI.azel(lerp(262, 62, u), 12 + 50 * Math.sin(u * Math.PI)) : null; if (this.iss) this.look('iss', this.iss, .965, .8, dt); }
      // 雁阵从月亮前面过去
      if (t > this.gooseT) { if (!this.flock) { const m = E.moonDir, h = Math.hypot(m[0], m[2]); this.flock = { t: 0, c: [P[0] + m[0] * 82 / h, P[1] + 1.4 + 82 * m[1] / h, P[2] + m[2] * 82 / h], n: Array.from({ length: 21 }, (_, i) => ({ k: Math.ceil(i / 2), side: i & 1 ? 1 : -1, ph: this.r() * TAU, w: this.r() })) }; } const F = this.flock; F.t += dt; const v = [s.vx, s.vy, s.vz]; for (let i = 0; i < 3; i++) F.c[i] += v[i] * dt; F.p = [F.c[0] - 11 * (F.t - 11) * .5, F.c[1] + .5 * Math.sin(F.t * .5), F.c[2] - 11 * (F.t - 11) * .86]; if (F.t < 26) { this.see('goose', F.p, 420, .84, .8, dt); if ((this.honk = (this.honk || 1) - dt) < 0) { this.honk = .7 + Math.random() * 1.6; this.say('honk', .9, F.p); } } else { this.flock = null; this.gooseT = 1e9; } }
      if (this.chough) { const a = t * .5; this.chp = [this.chough[0] + Math.cos(a) * 11, this.chough[1] + 7 + Math.sin(t * .7) * 1.5, this.chough[2] + Math.sin(a) * 11]; const d = Math.hypot(this.chough[0] - P[0], this.chough[2] - P[2]); if (d < 90) { this.see('chough', this.chp, 70, .80, .35, dt); if (Math.random() < dt * .4) this.say('chough', 1, this.chp); } }
      // 云底的闪电；风暴关里就在头顶
      const stormy = id === 7 || id === 8 || id === 9; if (stormy) { this.flashT -= dt; if (this.flashT < 0) { const a = (id === 7 ? 2.4 : 4.2) + (Math.random() - .5) * 1.5, r = 14000 + Math.random() * 16000; this.fl = { x: P[0] + Math.sin(a) * r, z: P[2] - Math.cos(a) * r, t: 0, k: .6 + Math.random() * .7, r: 2600 + Math.random() * 2600, d: r }; this.flashT = 2.5 + Math.random() * 6; } }
      if (this.fl) { const f = this.fl; f.t += dt; const k = f.k * Math.exp(-f.t * 5) * (Math.sin(f.t * 53) > -.2 ? 1 : .25); E.flash = [f.x, f.z, k * 1.6, f.r]; if (f.t < .4) this.see('storm', [f.x, toY(5650), f.z], 6e4, .80, .06, dt); if (f.t > 1.2) { this.fl = null; E.flash = null; } }
      E.bolt = Math.max(0, (E.bolt || 0) - dt * 4.5); if (id === 8) { this.boltT -= dt; this.elmo = damp(this.elmo, this.boltT < 4.2 ? 1 : 0, 2, dt); if (this.elmo > .5) { this.look('elmo', st.f0, .5, .9, dt); if (Math.random() < dt * 2.4) this.say('zap', this.elmo); } if (this.boltT < 0) { E.bolt = 1.5; this.boltT = 13 + Math.random() * 17; this.th = .35 + Math.random() * .8; } if (E.bolt > .3 && Math.random() < dt * 8) E.bolt = Math.max(E.bolt, 1); if (this.th !== undefined && (this.th -= dt) < 0) { this.th = undefined; this.say('thunder', 1); } }
      if (this.creak && s.R.section(s.s).id === 'cwm' || (this.creak && s.main > 4300 && s.main < 7300)) { this.creakT -= dt; if (this.creakT < 0) { this.creakT = 9 + Math.random() * 16; const a = Math.random() * TAU, p = [P[0] + Math.cos(a) * 60, P[1] - 8, P[2] + Math.sin(a) * 60]; this.say('creak', 1, p); this.cn = (this.cn || 0) + 1; if (this.cn >= 2) this.mark('creak'); } }
      // 努子峰北壁上的雪崩
      const sl = this.slideAt; if (sl && !this.slide && s.main > sl.s) { const R = st.course.route, p = R.point(Math.min(R.length, s.main + 620), 0), n = R.point(s.main + 620, -760); this.slide = { t: 0, x: n.x, z: n.z, ux: (p.x - n.x) / 760, uz: (p.z - n.z) / 760, heard: 0 }; } if (this.slide) { const q = this.slide; q.t += dt; q.f = Math.min(520, q.t * 30); q.p = [q.x + q.ux * q.f, 0, q.z + q.uz * q.f]; q.p[1] = st.w.height(q.p[0], q.p[2]); if (q.t < 24) this.see('slide', q.p, 3000, .70, .7, dt); if (q.t > 2.4 && !q.heard) { q.heard = 1; this.say('boom', 1, q.p); } }
      this.herd(dt, P); this.lead(dt, P);
    }
    herd(dt, P) {
      const st = this.st, s = st.sim; for (const b of this.beasts) {
        const dx = P[0] - b.x, dz = P[2] - b.z, d = Math.hypot(dx, dz); b.d = d; if (d > 420) continue; const y = b.k === 'yak' ? 1 : .5; if (b.k !== 'pika') this.see(b.k, [b.x, b.y + y, b.z], b.k === 'leopard' ? 46 : 38, b.k === 'leopard' ? .86 : .74, .3, dt);
        let want = 0, yaw = b.yaw; if (b.dog && st.level.id === 11 && (s.phase === 'run' || s.phase === 'done')) { if (d < 60 || b.mood) { b.mood = 1; const F = Math.sin(s.yaw), G = -Math.cos(s.yaw), tx = P[0] + F * 7 - G * -2.6 * -1, tz = P[2] + G * 7 + F * 2.6, ex = tx - b.x, ez = tz - b.z, e = Math.hypot(ex, ez); yaw = Math.atan2(ex, -ez); want = clamp(e * 1.6, 0, 15); if (Math.random() < dt * .5) this.say('bark', .8, [b.x, b.y + .6, b.z]); } }
        else if (b.shy && d < (b.shy === 1 ? 24 : 30)) { b.mood = 1; } if (b.shy && b.mood) { yaw = Math.atan2(-dx, dz) + (b.shy === 1 ? .5 : .3 * Math.sin(b.ph)); want = b.shy === 1 ? 7 : 9.5; }
        if (b.k === 'yak' && d < 60 && Math.random() < dt * .35) this.say('bell', .8, [b.x, b.y + .7, b.z]);
        b.sp = damp(b.sp, want, 3, dt); if (b.sp > .1) { b.yaw += clamp(wrap(yaw - b.yaw), -3.2 * dt, 3.2 * dt); b.x += Math.sin(b.yaw) * b.sp * dt; b.z -= Math.cos(b.yaw) * b.sp * dt; b.ph += b.sp * dt * 3.0; b.y = st.w.height(b.x, b.z); } b.head = b.shy || b.dog ? clamp(wrap(Math.atan2(dx, -dz) - b.yaw), -.5, .5) : 0; }
    }
    // 带路的狗：步子跟着真实速度走，停下来就回头看你；脖子上的小灯是雾里唯一看得见的东西
    lead(dt, P) {
      const st = this.st, g = st.sim.pal; if (!g || g.x === undefined) return; const y = st.w.height(g.x, g.z), q = this.dg || (this.dg = { yaw: g.yaw, ph: 0, y, bark: 3, step: 0, side: 1 }), back = Math.atan2(P[0] - g.x, -(P[2] - g.z));
      const want = g.v < .7 ? back : g.yaw; q.yaw += clamp(wrap(want - q.yaw), -4 * dt, 4 * dt); q.ph += g.v * dt * 1.55; q.y = y; q.t = (q.t || 0) + dt; q.pitch = damp(q.pitch || 0, g.v < .7 ? 0 : clamp(Math.atan2(st.w.height(g.x + Math.sin(q.yaw) * .8, g.z - Math.cos(q.yaw) * .8) - st.w.height(g.x - Math.sin(q.yaw) * .8, g.z + Math.cos(q.yaw) * .8), 1.6), -.9, .6), 8, dt);
      const at = [g.x, y + .6, g.z]; this.see('dog', at, 38, .74, .3, dt);
      if ((q.bark -= dt) < 0) { const far = g.out || g.dist > 40; this.say('bark', far ? 1.5 : .7, at); q.bark = far ? 1.3 + Math.random() * .8 : 5 + Math.random() * 6; } if (g.v > 1 && (q.ring = (q.ring || 0) - dt) < 0) { this.say('bell', .34, at); q.ring = .42 + 3 / (4 + g.v); }
      q.step += g.v * dt; if (q.step > 1.5 && st.putPrint) { q.step = 0; q.side = -q.side; st.putPrint(g.x + Math.cos(q.yaw) * .11 * q.side, g.z + Math.sin(q.yaw) * .11 * q.side, q.yaw, 1, .55, 1); }
    }
    collar() { const g = this.st.sim.pal, q = this.dg; return g && q ? [g.x + Math.sin(q.yaw) * .34, q.y + .62, g.z - Math.cos(q.yaw) * .34] : null; }
    lights(put) { const p = this.collar(); if (p) put([p[0], p[1] + .5, p[2]], 9, [1.15, .62, .24], 2); }
    beast(b, t) { beastDraw(this.st.R, b.k, [b.x, b.y, b.z], b.yaw, b.sp, b.ph + (b.sp < .1 ? 0 : 0), b.sc, t); }
    draw(cam, t, dt) {
      const st = this.st, R = st.R, E = st.E, M = SKI.M;
      // 旗云
      const dTop = Math.hypot(cam[0], cam[2]); if (E.wind > .25 && dTop > 60 && (E.cover || 0) < .35) SKI.plume(R, t, E.wind, dTop);
      if (this.id === 1 || this.id === 2 || st.level.free) { const y = toY(5650) + 220; for (const [x, z, k] of [[-9000, 26000, 1], [-13500, 24000, .6], [-5200, 30500, .5]]) R.puff(cam[0] + x, y, cam[2] + z, 900 * k + 300, .9, .42, .14, .16 * k, 1, 0, 1, 2); }
      if (this.met) { const q = this.met, k = sat(q.t / q.len), a = 1 - smooth(q.len * .8, q.len + .5, q.t); for (let i = 0; i < 18; i++) { const u = k - i * .035 * k; if (u < 0) break; const d = V3(q.a, q.b, u); R.puff(cam[0] + d[0] * 9000, cam[1] + d[1] * 9000, cam[2] + d[2] * 9000, 8, 2.2, 2.5, 3, a * Math.pow(1 - i / 18, 1.6), 1, 0, 1, i ? 1.3 : 2.4); } }
      if (this.iss) R.puff(cam[0] + this.iss[0] * 9000, cam[1] + this.iss[1] * 9000, cam[2] + this.iss[2] * 9000, 6, 3, 2.9, 2.6, 1, 1, 0, 1, 2.6);
      if (this.flock && this.flock.t < 26) for (const q of this.flock.n) { const F = this.flock, dx = -.5, dz = -.86, bk = q.k * 1.7 + .4 * q.w, sd = q.side * q.k * 1.5, p = [F.p[0] - dx * bk - dz * sd, F.p[1] + .4 * Math.sin(t * .9 + q.ph), F.p[2] - dz * bk + dx * sd]; bird(R, 'goose', p, Math.atan2(dx, -dz), .10 + .62 * Math.sin(t * 9.4 + q.ph), 0, 1.35); }
      if (this.chp && Math.hypot(this.chp[0] - cam[0], this.chp[2] - cam[2]) < 260) for (let i = 0; i < 3; i++) { const a = t * .5 + i * 2.1, c = this.chough; bird(R, 'chough', [c[0] + Math.cos(a) * (11 + i * 2), c[1] + 7 + i + Math.sin(t * .7 + i) * 1.5, c[2] + Math.sin(a) * (11 + i * 2)], a + Math.PI, .16 + .18 * Math.sin(t * 5 + i) * smooth(.2, .8, Math.sin(t * .8 + i)), -.4, 1.3); }
      for (const b of this.beasts) if (b.d === undefined || b.d < 300) this.beast(b, t);
      { const g = st.sim.pal, q = this.dg, p = this.collar(); if (p) { beastDraw(R, 'dog', [g.x, q.y, g.z], q.yaw, g.v, q.ph, 1.12, t, q.pitch); const d = Math.hypot(p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]), k = (g.out && t % .5 < .25 ? .35 : 1) * smooth(.6, 3, d); R.puff(p[0], p[1], p[2], .07 + d * .0042, 3.4 * k, 1.7 * k, .46 * k, 1, 1, 0, 1, 2.2); const o = 1.1 / Math.max(d, .5); R.puff(p[0] + (p[0] - cam[0]) * o, p[1] + .05 + (p[1] - cam[1]) * o, p[2] + (p[2] - cam[2]) * o, .85 + d * .018, .55 * k, .28 * k, .09 * k, .24, 1, 0, 1, 1.2); } }   // 光晕放在狗的后面一点，不然会从身上切过去
      if (this.spots.station) { const p = this.spots.station; if (Math.hypot(p[0] - cam[0], p[2] - cam[2]) < 300) { R.add('mast', SKI.tintRec(M.yaw(.4, p, 1)), 1); if (t % 2 < .12) R.puff(p[0], p[1] + 2.1, p[2], .10, 2.6, .3, .2, 1, 1, 0, 1, 2); } }
      if (this.slide && this.slide.t < 34) { const q = this.slide, a = smooth(34, 18, q.t); for (let i = 0; i < 260; i++) { const h1 = hash(i * 1.37), h2 = hash(i * 7.91 + 3), h3 = hash(i * 3.17 + 9), u = i < 90 ? h1 * .16 : .1 + .9 * h1, w = (h2 * 2 - 1) * (22 + q.f * .22) * (1 - .35 * u), lobe = .80 + .20 * Math.sin(w * .045 + 1.3) + .10 * Math.sin(w * .13), f = q.f * lobe * (1 - u * .93), x = q.x + q.ux * f - q.uz * w, z = q.z + q.uz * f + q.ux * w, s0 = (i < 90 ? 7 + 15 * h3 : 16 + 34 * h3) * (.35 + .65 * Math.min(1, q.f / 220)); R.puff(x, st.w.height(x, z) + s0 * (i < 90 ? .45 : .7) + h3 * (i < 90 ? 6 : 24 * u + 6), z, s0, 1.15, 1.18, 1.24, (i < 90 ? .30 : .13 * (1 - .7 * u)) * a, 0, i * 1.7 + q.t * (.12 + .2 * h2) * (h2 > .5 ? 1 : -1), 2.4, .6); } }
      if (this.elmo > .05 && st.G) { const f = .6 + .4 * Math.sin(t * 31) * Math.sin(t * 17); for (const [n, m] of st.G) if (n === 'me_ski' || n === 'me_pole') { const q = n === 'me_ski' ? M.at(m, [0, .10, -.93]) : M.at(m, [0, .10, 0]); for (let i = 0; i < 3; i++) R.puff(cam[0] + q[0], cam[1] + q[1] + i * .02 * f, cam[2] + q[2], (.035 + i * .03) * f, .5, .55, 2.6, .5 * this.elmo, i ? 1 : 2, t * 3 + i, 1, 1); } }
    }
  }
  const V3 = (a, b, k) => { const d = [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], l = Math.hypot(...d); return [d[0] / l, d[1] / l, d[2] / l]; };
  const bird = SKI.drawBird = (R, k, p, yaw, flap, bank, sc) => { const M = SKI.M, B = M.mul(M.yaw(yaw, p, sc || 1), M.rz(bank || 0)), one = m => SKI.tintRec(m); const w = M.mul(B, M.rz(flap)), l = M.mul(M.mul(B, M.sc(-1, 1, 1)), M.rz(flap)); R.add(k, one(B.slice()), 0); R.add(k + 'W', one(w), 0); R.add(k + 'W', one(l), 0); };
  // 四条腿：对角步，快起来变成跑
  const beastDraw = SKI.drawBeast = (R, k, p, yaw, sp, ph, sc, t, pitch) => {
    const M = SKI.M, B = SKI.BEASTS[k], run = sat(sp / 7), bob = Math.abs(Math.sin(ph)) * .05 * run, m = M.yaw(yaw, [p[0], p[1] + bob - .02, p[2]], sc || 1); if (pitch) { const q = M.mul(m, M.rx(pitch)); for (let i = 0; i < 16; i++) m[i] = q[i]; } SKI.tintRec(m); m[5] *= 1 + .008 * Math.sin((t || 0) * 1.8 + p[0]); R.add(k, m, 1); if (!B) return; const base = m.slice(); base[3] = base[7] = base[11] = 0;
    if (B.tail) R.add(k + 'T', SKI.tintRec(M.mul(M.mul(base, M.tr(...B.tail)), M.mul(M.yaw(sp < .7 ? .17 * Math.sin((t || 0) * 7.5) : .09 * Math.sin(ph), [0, 0, 0], 1), M.rx(.07 * run * Math.sin(ph * 2 + .8))))), 1);   // 站着就摇，跑起来跟着步子颠
    B.hip.forEach((h, i) => { for (const s of [-1, 1]) { const hind = i === 0, a = ph + (s > 0 ? 0 : Math.PI) * (1 - run * .55) + (hind ? Math.PI * (1 - run * .3) : 0), sw = Math.sin(a) * lerp(.0, .62, sat(sp / 3)), U = M.mul(M.mul(base, M.tr(h[0] * s, h[1], h[2])), M.rx(sw + (hind ? .10 : -.04))), W = M.mul(M.mul(U, M.tr(0, -B.leg[0], 0)), M.rx((hind ? -.16 : .05) + (hind ? -1 : 1) * Math.max(0, Math.cos(a)) * .8 * sat(sp / 3) * (hind ? 1 : -1) * -1)); R.add(k + 'U', SKI.tintRec(U.slice()), 1); R.add(k + 'W', SKI.tintRec(W), 1); } });
  };
  SKI.Life = Life; void V; void noise;
})(typeof window !== 'undefined' ? window : globalThis);
