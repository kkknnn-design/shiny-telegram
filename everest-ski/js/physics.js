// 滑行物理与一局的规则。纯逻辑，浏览器和 Node 共用。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, sat, smooth, wrap, damp, noise, rng, toAlt } = SKI;
  const G = 9.78, STEP = 1 / 120, POSE = ['x', 'y', 'z', 'yaw', 'look', 'lean', 'nx', 'ny', 'nz', 'steer', 'flip'];
  // 夜里冷空气顺着冰川谷往下灌，背后一直有风推着走（米/秒）
  const CARVE = 1.8;   // 雪板立刃时能吃住的侧向力，约一个半 G：高山滑雪选手在弯里就是这个量级
  const DRAIN = { cwm: 11, nuptse: 11, shoulder: 10, rongbuk: 8, glacier: 7, alley: 4, icefall: 3, seracs: 15, melt: 24 };

  // 空中动作：[名字, 满分]。safety 单手抓板外侧，truck 双手抓两只板尖，eagle 腿和手臂都张开，cross 两只板交叉
  const $t = (s, o) => SKI.t(s, o);
  const STYLE = { safety: ['抓板', 300], truck: ['双手抓板尖', 460], eagle: ['大字', 260], cross: ['交叉板', 360] };
  const FLIP = [['后空翻', '两周后空翻', '三周后空翻'], ['前空翻', '两周前空翻', '三周前空翻']];
  // 单板的四个动作：后手抓前刃、前手抓后刃、后手抓板尾、上下身反着拧
  const STYLE_B = { safety: ['Indy 抓前刃', 320], truck: ['Nose 抓板头', 420], eagle: ['Method 抓后刃', 460], cross: ['Shifty 拧板', 280] };
  SKI.STYLE_B = STYLE_B; SKI.STYLE = STYLE; SKI.FLIP = FLIP; SKI.t0 = e => e[0].replace(/\{n\}/, e[1] ? e[1].n : '');
  class Sim {
    constructor(world, course, gear) {
      this.w = world; this.c = course; this.g = SKI.gearStats(gear); this.R = course.route; this.hard = course.level.hard || 0; this.free = !!course.level.free; world.routes = course.routes;
      this.board = this.g.board; this.sw = 1;   // sw：单板哪头在前，-1 是反脚
      this.o = {}; this.loc = { i: 0, s: 0, d: 0 };
      this.events = []; this.ghost = []; this.acc = 0;
      this.phase = 'ready';
      Object.assign(this, {
        time: 0, score: 0, falls: 0, crevasse: 0, tricks: 0, trickLog: [], maxSpeed: 0, maxAir: 0, dist: 0, chain: null, bestChain: 0, carves: 0, carveT: 0, carveS: 0, fastT: 0, drops: 0, gaps: 0, arches: 0, gates: 0, miss: 0, relic: null, lines: new Set(), prog: {}, camps: new Set(),
        junk: 0, bottles: 0, ladders: 0, near: 0, o2: this.g.o2Cap, next: 0, minLead: 999, lead: 999, ava: null, brakeTime: 0, main: 0, safes: [], flips: 0, maxSpin: 0, did: {}, kinds: new Set(), style: null, held: {}, open: 0, left: 0,
        bags: this.g.bags, bagT: 0, dim: 0, numb: 0, balance: 1, warm: 1, hypoxia: 0, lean: 0, skid: 0, slip: 0, spray: 0, pushT: 0, bump: 0, wind: 0, rough: 0, ice: 0, offT: 0, tuck: 0, plow: 0, gone: new Set(), nearSet: new Set(), rode: new Set(), fell: new Map(),
      });
      // 沿线会动的东西：雪檐、落冰、气浪。只放这一关里会经过的
      this.batt = course.level.batt ? 1 : null;   // 头灯的电：只有“省电”的关才会没电
      this.pal = course.level.guide ? { s: course.s0 + 15, d: 0, v: 0, t: 0, lost: 0, out: false, dist: 15 } : null;   // 带路的狗
      this.acts = []; this.blocks = []; this.white = 0; this.push = 0; this.leanT = 0;
      for (const R of course.routes) for (const a of R.def.acts || []) if (R.main || this.free || (a.s > course.s0 + 25 && a.s < course.s1 - 60)) this.acts.push(Object.assign({ R, t: -1 }, a));
      const at = course.level.at; if (at) { this.spot(at.x, at.z, at.yaw, 0); this.safes = [{ x: at.x, z: at.z, yaw: at.yaw }]; }
      else { this.place(course.route, course.s0 + (course.s0 === 0 ? 3 : 0), 0, 0); this.safes = [{ R: this.R, s: this.s }]; }
    }
    hurt(k) { this.balance -= k * this.g.tough * lerp(.85, 1.3, this.hard); }
    // 路面颠的：背包背得稳就晃得少；车速超过头灯照得清的范围，坎来了才看见，晃得更厉害
    jolt(k) { this.hurt(k * this.g.carry * (1 + .7 * this.dim)); }
    mark(k, name, p) { p = p || this; (this.marks = this.marks || []).push({ k, name, t: p.t || this.time, x: p.x, y: p.y, z: p.z, v: this.v }); }
    emit(t, e) { this.events.push(Object.assign({ t }, e)); }
    place(R, s, d, v) {
      this.p0 = this.real = this.soft = null;
      this.R = R; this.main = R.toMain(s); this.loc.i = clamp(Math.round(s / 2), 0, R.n - 1);
      const p = R.point(s, d);
      this.x = p.x; this.z = p.z; this.yaw = this.look = p.yaw;
      this.y = this.w.height(p.x, p.z);
      this.ground(this.x, this.z);
      const f = this.frame();
      this.vx = f.d[0] * v; this.vy = f.d[1] * v; this.vz = f.d[2] * v;
      this.s = s; this.d = d; this.v = v; this.steer = 0; this.spin = 0; this.spun = 0; this.flip = 0; this.flipV = 0; this.held = {}; this.style = null; this.open = 0; this.airT = 0; this.charge = 0; this.airJunk = 0;
      this.grounded = true; this.balance = 1; this.jumpHeld = false; this.coyote = 0; if (this.lampN === undefined) this.lampN = 1;
    }
    // 山上任意一点落脚；不给朝向就面向下坡
    spot(x, z, yaw, v) {
      const w = this.w; if (yaw === undefined) { const e = 6, gx = w.height(x + e, z) - w.height(x - e, z), gz = w.height(x, z + e) - w.height(x, z - e); yaw = Math.atan2(-gx, gz); }
      const t = {}; let R = null; for (const Q of this.c.routes) if (Q.locate(x, z, t) && Math.abs(t.d) < 60) { R = Q; this.R = Q; this.s = t.s; this.d = t.d; this.main = Q.toMain(t.s); break; } if (!R) { this.s = 0; this.d = 0; }
      const s = this.s, d = this.d; this.place(this.R, s, d, 0); this.s = s; this.d = d; this.x = x; this.z = z; this.yaw = this.look = yaw; this.y = w.height(x, z); this.ground(x, z); this.y = this.gy; const f = this.frame(); this.vx = f.d[0] * v; this.vy = f.d[1] * v; this.vz = f.d[2] * v; this.v = v;
    }
    // 雪板撑住的高度：窄缝和小坑由板长跨过去，铝梯也算地面
    ground(x, z) {
      const w = this.w, dx = Math.sin(this.yaw), dz = -Math.cos(this.yaw), o = this.o;
      const h0 = w.sample(x, z, 0, o);
      this.ice = o.ice; this.on = o.on; this.rockHere = o.rock; this.pow = o.pow; this.crust = o.crust; this.rub = o.rub; this.grav = o.grav;
      let hf = w.sample(x + dx * .8, z + dz * .8, 0, o), hb = w.sample(x - dx * .8, z - dz * .8, 0, o);
      const hr = w.sample(x - dz * .5, z + dx * .5, 0, o), hl = w.sample(x + dz * .5, z - dx * .5, 0, o);
      if (h0 * 2 - hf - hb > .45) { if (hf < hb) hf = h0 * 2 - hb; else hb = h0 * 2 - hf; }   // 雪坎唇口、岩坎边：板头已经悬空，坡度还按身后的算
      let h = Math.max(h0, (hf + hb) / 2 - .06), sf = (hf - hb) / 1.6, sr = clamp((hr - hl), -1.6, 1.6);
      if (Math.abs(sf) > 2.2) sf = clamp(sf, -2.2, 2.2);
      this.ladder = null;
      if (!this.around || this.aroundT !== this.time) { this.aroundT = this.time; this.around = this.c.near(x, z); }
      for (const q of this.around) if (q.type === 'ladder') {
        const ax = Math.sin(q.yaw), az = -Math.cos(q.yaw), ox = x - q.x, oz = z - q.z, u = ox * ax + oz * az, v = -ox * az + oz * ax;
        if (Math.abs(u) < q.len / 2 && Math.abs(v) < 1.0) {
          const hh = lerp(q.ya, q.yb, u / q.len + .5);
          if (hh > h && this.y > hh - .7) { h = hh; sf = (q.yb - q.ya) / q.len; sr = 0; this.ladder = q; this.ice = 0; }
        }
      }
      const nx = -dx * sf + dz * sr, nz = -dz * sf - dx * sr, l = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
      this.nx = nx * l; this.ny = l; this.nz = nz * l;
      return this.gy = h;
    }
    frame() {
      const { nx, ny, nz } = this, hx = Math.sin(this.yaw), hz = -Math.cos(this.yaw), k = (hx * nx + hz * nz) / ny;
      // 水平方位保持等于板头朝向，侧坡上不会自己漂
      let x = hx, y = -k, z = hz; const l = 1 / Math.hypot(x, y, z); x *= l; y *= l; z *= l;
      return { d: [x, y, z], r: [y * nz - z * ny, z * nx - x * nz, x * ny - y * nx] };
    }
    // 影子每秒记 5 个点：位置、朝向、翻转，加一个数记着是不是摔着（1）、蜷着（2）
    shade(k) { if (this.ghost.length < 6000 && this.time * 5 >= this.ghost.length) this.ghost.push([this.x, this.y, this.z, this.yaw, this.flip, k]); }
    start() { if (this.phase === 'ready') { this.phase = 'run'; this.went = false; this.goT = 0; this.ease = 0; this.emit('start'); } }
    advance(dt, inp) {
      this.acc = Math.min(this.acc + dt, .1);
      while (this.acc >= STEP) { this.pose(this.p0 = this.p0 || []); this.step(STEP, inp); this.pose(this.p1 = this.p1 || []); this.acc -= STEP; }
      this.watch(dt, inp);
    }
    pose(a) { for (let i = 0; i < POSE.length; i++) a[i] = this[POSE[i]]; }
    // 按着往前走，三秒多还在原地：陷在坑里或者顶着崖壁了，提醒一声
    watch(dt, inp) {
      const w = this.wt || (this.wt = { t: 0, x: this.x, z: this.z, q: 0 }); w.q = Math.max(0, w.q - dt); if (this.phase !== 'run' || !inp.go || inp.brake || !this.went) { w.t = 0; w.x = this.x; w.z = this.z; return; }
      if (Math.hypot(this.x - w.x, this.z - w.z) > 2.2) { w.t = 0; w.x = this.x; w.z = this.z; } else if ((w.t += dt) > 3.4 && !w.q) { w.t = 0; w.q = 14; this.emit('stuck'); }
    }
    // ---------- 给画面看的姿势 ----------
    // 物理每秒固定算 120 步，屏幕可能是 60、144、240 赫兹：画面取两步之间的位置，每一帧走的距离才一样长。
    // 雪面上几米一个的小起伏，人是用腿吸收掉的，身体不会跟着一秒抖二十下，所以高低和坡向再缓一缓。
    // 画之前 show()，下一次推进之前 hide() 换回真的；中间被别处改过的量不动它
    show(dt) {
      const A = this.p0, B = this.p1; this.hide(); if (!A || !B || this.phase === 'crash' || this.phase === 'fail' || Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) > 2.5) { this.soft = null; return; }
      const R = this.real = {}, W = this.seen = {}, set = (k, v) => { R[k] = this[k]; W[k] = this[k] = v; }, a = clamp(this.acc / STEP, 0, 1), P = POSE.map((k, i) => (Math.abs(B[i] - A[i]) > 2 && i > 2 ? B[i] : lerp(A[i], B[i], a)) + (this[k] - B[i]));
      const V = this.soft || (this.soft = { y: P[1], v: this.vy, d: 0, n: [P[6], P[7], P[8]], t: 0, off: false }), hop = !this.grounded && (this.hop || this.airT > .15 || P[1] - this.gy > .34), k = q => 1 - Math.exp(-dt * q);
      V.v += (this.vy - V.v) * k(hop ? 40 : 9); V.d = clamp((V.d - (P[1] - V.y - V.v * dt)) * Math.exp(-dt * (hop ? 5 : 8)), -.24, .24); V.y = P[1]; P[1] += V.d;
      for (let i = 0; i < 3; i++) V.n[i] += (P[6 + i] - V.n[i]) * k(lerp(26, 13, sat(this.v / 24))); const l = Math.hypot(...V.n) || 1; for (let i = 0; i < 3; i++) P[6 + i] = V.n[i] / l;
      POSE.forEach((q, i) => set(q, P[i])); if (!this.grounded) { if (hop && !V.off) { V.off = true; V.t = this.airT; } set('airT', V.off ? Math.max(1e-3, this.airT - V.t) : 0); if (!V.off) set('grounded', true); } else V.off = false;
    }
    hide() { const R = this.real; if (!R) return; for (const k in R) if (this[k] === this.seen[k]) this[k] = R[k]; this.real = null; }
    // 只是被小包颠了一下：照现在的速度飞出去，六分之一秒里就又落回雪面，那就用腿压住，不算腾空
    skim() { const f = T => this.y + this.vy * T - G * T * T / 2 - this.w.height(this.x + this.vx * T, this.z + this.vz * T); return f(.17) < .10 && f(.085) < .34; }
    step(dt, inp) {
      if (this.phase === 'ready' || this.phase === 'fail') return;
      if (this.phase === 'done') inp = { brake: this.free || this.s > this.c.s1 + 25, go: true, turn: 0 };
      // W 是油门：按住才往前滑，直着滑一会儿自己蜷身；松开就一直收速度，坡再陡也停得下来
      this.going = !!inp.go && !inp.brake; this.goT = this.going && !inp.turn && (this.ask || 0) < .5 ? Math.min(1, this.goT + dt) : Math.max(0, Math.min(this.goT, .5) - dt * 3); inp.tuck = this.going && this.goT > .3;
      if (this.phase === 'run') {
        if (inp.go || this.v > 1.5) this.went = true;
        if (this.went) this.time += dt;   // 还没迈出第一步，不计时
        this.shade(inp.tuck ? 2 : 0); this.air(dt, inp); this.trace();
      }
      if (this.phase === 'crash') { this.tumble(dt); return; }
      if (this.grounded) this.slide(dt, inp); else this.fly(dt, inp);
      if (this.phase === 'run' || this.phase === 'done') this.track(dt);
      if (this.pal) this.lead2(dt);
      this.bump = damp(this.bump, 0, 7, dt); this.bagT = Math.max(0, this.bagT - dt);
    }
    // 狗在前面跑：你快它也快，你停它就停下来回头等。离它太远超过两秒半，就算跟丢了一回
    lead2(dt) {
      const g = this.pal, R = this.c.route, run = this.phase === 'run' || this.phase === 'crash', gap = g.s - this.main, want = clamp(9 + this.v * .4, 10, 21), far = gap > 46 || this.phase === 'crash';
      const to = !run || this.phase === 'crash' || far ? 0 : clamp(Math.min(this.v * 1.02, 27) + (want - gap) * 1.1, this.v > 1.5 ? 1.5 : 0, 29); g.v = damp(g.v, to, to > g.v ? 3.4 : 2.2, dt);
      g.s = Math.min(g.s + g.v * dt, this.c.s1 + 9); g.d = damp(g.d, R.line(g.s), 2.6, dt); const p = R.point(g.s, g.d); g.x = p.x; g.z = p.z; g.yaw = p.yaw; g.dist = Math.hypot(p.x - this.x, p.z - this.z);
      if (this.phase !== 'run' || !this.went || this.main > this.c.s1 - 60) return; if (g.dist > 50) { g.t += dt; if (g.t > 2.5 && !g.out) { g.out = true; g.lost++; this.emit('dogfar'); } } else { g.t = 0; if (g.out && g.dist < 34) { g.out = false; this.emit('dogback'); } }
    }
    // 滑过的每一点：20 分之一秒记一次。最后一个数 1 腾空 2 从这里断开（摔倒后换了地方）4 刹车
    trace(end) {
      const P = this.path || (this.path = []), n = P.length; if (!end && (this.time * 20 < (this.pathN || 0) || !this.went || n > 180000)) return; this.pathN = Math.floor(this.time * 20) + 1;
      const jump = n && Math.hypot(P[n - 6] - this.x, P[n - 5] - this.y, P[n - 4] - this.z) > 9; P.push(this.x, this.y, this.z, this.time, this.v || 0, (this.grounded ? 0 : 1) | (jump ? 2 : 0) | (this.plow > .6 ? 4 : 0));
    }
    // 供氧与平衡
    air(dt, inp) {
      const g = this.g, alt = smooth(5100, 8600, toAlt(this.y));
      // 体温：海拔、风和速度都在带走热量，摔进雪里掉得更快；掉光了就只能放弃
      this.warm = Math.max(0, this.warm - g.cold * (.0011 + .0009 * alt + .0007 * (this.wxNow ? this.wxNow.st : this.c.level.storm || 0) + .00003 * this.v) * dt);
      // 手先冻僵：越高、风越大、身上越冷，僵得越厉害
      this.numb = damp(this.numb || 0, sat(.62 * smooth(.85, .15, this.warm) + .30 * alt + .10 * (this.wxNow ? this.wxNow.st : this.c.level.storm || 0)) * this.g.numb, .4, dt); { const L = this.batt === null || (this.batt > 0 && !this.lampOff); if (this.batt !== null && !this.lampOff && this.went !== false) { const b = this.batt; this.batt = Math.max(0, b - dt / this.c.level.batt * (1 - .25 * smooth(1, 1.6, g.lampPower))); if (b > .2 && this.batt <= .2) this.emit('low'); if (b > 0 && !this.batt) this.emit('dark'); } this.dim = sat((this.v - g.see * (L ? 1 : .5)) / 24); }
      if (this.free) this.warm = Math.max(.4, this.warm);
      if (this.warm < .3 && !this.chill) { this.chill = true; this.emit('cold'); } else if (this.warm > .5) this.chill = false;
      if (this.warm <= 0 && this.phase === 'run') { this.phase = 'fail'; this.why = 'cold'; this.emit('frozen'); return; }
      const effort = lerp(.45, 1, sat(this.v / 6)) - .2 * this.ease + (inp.tuck ? .3 : 0) + (inp.edge ? .9 : 0) + (inp.brake ? .35 : 0);
      this.o2 = Math.max(0, this.o2 - lerp(.28, 1.02, alt) * effort * g.o2Use * lerp(.95, 1.3, this.hard) * dt); if (this.free) this.o2 = Math.max(this.o2, g.o2Cap * .3);
      if (this.o2 <= 0 && !this.dry) { this.dry = true; this.emit('dry'); }
      if (this.o2 > 8) this.dry = false;
      this.hypoxia = damp(this.hypoxia, this.o2 <= 0 ? lerp(.35, 1, alt) : this.o2 / g.o2Cap < .12 ? .25 : 0, .7, dt);
      const cap = 1 - this.hypoxia * .45;
      if (this.grounded && this.balance < cap) this.balance = Math.min(cap, this.balance + g.recover * (1 - this.hypoxia * .6) * dt);
      else if (this.balance > cap) this.balance = damp(this.balance, cap, .5, dt);
      this.tail = damp(this.tail || 0, this.loc.ok === false ? 0 : DRAIN[this.R.section(this.s).id] || 0, .5, dt);
      const lv = this.c.level, n = noise(this.time * .33 + lv.seed, 3.7), W = this.wx ? this.wxNow = SKI.weatherAt(this.wx, this.wxU()) : lv, gusts = W.gusts;
      this.gust = gusts ? Math.sign(noise(this.time * .07, lv.seed)) * smooth(.12, .75, n) * gusts * smooth(6200, 7800, toAlt(this.y)) : 0; this.wind = this.gust + this.push;
      // 侧风里压住板刃、不被吹偏，也是本事
      if (this.grounded && Math.abs(this.wind) > .55 && this.v > 12 && this.steer * this.wind < 0 && Math.abs(this.steer) > .05) { this.leanT += dt; if (this.leanT > 1.1) { this.leanT = -1.6; this.add(SKI.t('顶住侧风'), 150); } } else if (this.leanT > 0) this.leanT = Math.max(0, this.leanT - dt * 2); else this.leanT = Math.min(0, this.leanT + dt);
    }
    slide(dt, inp) {
      const g = this.g, { nx, ny, nz } = this, ice = this.ice;
      // 路面手感：新雪拖板、转得圆；风壳又快又颠；碎冰发抖；碎石猛地拽住人
      const pw = this.pow || 0, cr = this.crust || 0, rb = this.rub || 0, gv = this.grav || 0, bd = this.board, toe = bd ? Math.sign(this.steer) === this.sw : 0;   // 单板：前刃咬得紧，后刃在硬冰上会抖
      let F = this.frame(), v = Math.hypot(this.vx, this.vy, this.vz);
      const hold = lerp(g.grip, g.iceGrip * lerp(1.06, .9, this.hard), ice) * G * ny * (inp.edge ? 1.3 : 1) * (.72 + .28 * this.balance) * (this.ladder ? .7 : 1) * (bd ? (toe ? 1.05 : 1.01 - .08 * ice) : 1) * (1 + pw * .06 - cr * .07 - rb * .13 - gv * .24) * lerp(CARVE, CARVE * 1.12, ice);
      // 转向：视线指向哪里，雪板就往哪里走，快慢受抓地限制
      const slipK = 1 - smooth(.45, 1.0, this.slip);
      const top = Math.min(2.9, hold * 1.2 * g.turn / Math.max(v, 3.4)) * (1 - .26 * this.tuck) * (.35 + .65 * slipK) * (1 - pw * .10 * g.sink);
      // 按键只有按和不按：轻点是微调，按住四分之一秒就压到底；Shift 压刃转得更急。鼠标和按键可以一起用，谁要转得多听谁的
      const kt = Math.sign(inp.turn || 0), ks = inp.keys || 1; let off = wrap(this.look - this.yaw); if (kt && kt !== this.keyD) { this.keyD = kt; this.keyT = 0; }
      if (kt) { this.keyT = Math.min(1, this.keyT + dt / .26); const u = this.keyT, bite = lerp(.30, 1, u * u * (3 - 2 * u)) * (inp.edge ? 1.3 : 1), full = Math.min(top, inp.edge ? 2.0 : 1.45) * Math.min(1.02, bite * ks) * (kt * this.steer < 0 ? Math.max(1.25, g.flick) : 1), to = kt * full / 5.2; off = kt * off > kt * to ? damp(off, to, 3, dt) : damp(off, to, 18, dt); }
      else if (this.keyD) { if (Math.abs(off) < .45) off = damp(off, clamp(off, -.02, .02), 16, dt); if ((this.keyT -= dt * 7) <= 0) this.keyD = 0; }
      // 车越快，视线能领先雪板的角度越小：鼠标甩过了头也不会欠下一大段，回手马上就回来
      const lead = lerp(1.25, .85, smooth(9, 30, v)); this.look = this.yaw + clamp(off, -lead, lead);
      const want = clamp(wrap(this.look - this.yaw) * 5.2, -top, top);
      this.ask = Math.abs(want) / Math.max(top, .05); this.steer = damp(this.steer, want, g.response * 1.25 * (want * this.steer < 0 && bd ? .75 : Math.abs(want - this.steer) > .3 * Math.abs(want) + .02 ? g.flick : 1) * (1 - this.hypoxia * .25) * (1 - this.numb * .22) * (1 - .10 * this.dim) * (1 - pw * .38 * g.sink + cr * .12 - ice * .15), dt);
      this.yaw += this.steer * dt;
      F = this.frame();
      let [dx, dy, dz] = F.d; const [rx, ry, rz] = F.r;
      // 重力沿坡面的分量 + 侧风
      const gn = -G * ny;
      this.vx += -nx * gn * dt; this.vy += (-G - ny * gn) * dt; this.vz += -nz * gn * dt;
      if (this.wind) { const a = this.wind * 1.5 * dt, l = this.R; const i = this.loc.i; this.vx += -l.tz[i] * a; this.vz += l.tx[i] * a; }
      let vf = this.vx * dx + this.vy * dy + this.vz * dz, vr = this.vx * rx + this.vy * ry + this.vz * rz;
      const pull = Math.max(0, -nx * gn * dx + (-G - ny * gn) * dy - nz * gn * dz);   // 坡在往下拽多大力
      const cut = clamp(-vr, -hold * dt, hold * dt);
      vr += cut;
      this.slip = damp(this.slip, v > 3 ? Math.abs(Math.atan2(vr, Math.max(vf, .1))) : 0, 14, dt);
      const load = G * ny + Math.abs(this.steer * v) * .36, air = lerp(1, .86, smooth(5500, 8500, toAlt(this.y)));
      this.tuck = damp(this.tuck, inp.tuck && !inp.brake ? 1 : 0, 6, dt);
      const tail = this.tail * Math.cos(wrap(this.yaw - Math.atan2(this.R.tx[this.loc.i], -this.R.tz[this.loc.i]))), rel = v - tail;
      let a = g.glide * load * (1 + ice * -.35 - cr * .28 + pw * .35 * g.sink) + pw * (.10 + v * .012) * g.sink * g.wax + (rb * (.35 + v * .024) + gv * (1.1 + v * .085)) * (.6 + .4 * g.wax) + g.drag * air * (rel > 0 ? lerp(1, g.tuck, this.tuck) : 1) * rel * Math.abs(rel);
      if (this.on < .5) a += (1 - this.on * 2) * (.7 + v * .055) + this.rockHere * (1.2 + v * .11);   // 雪道外：雪深一些，压到石头会涩
      a += Math.sin(Math.min(this.slip, 1.2)) * hold * .34 + Math.abs(this.steer * v) * .045;   // 压弯会蹭掉一点速度
      this.ease = damp(this.ease, this.going || inp.brake ? 0 : 1, this.going ? 9 : 2.6, dt);
      if (this.ease > .01) a += this.ease * (pull + (3 + .09 * v) * (1 - ice * .6));
      this.plow = damp(this.plow, inp.brake ? 1 : this.going ? 0 : .42 * smooth(.5, 5, v), inp.brake || this.going ? 9 : 3, dt);
      if (inp.brake) { a += pull * .8 * this.plow + lerp(1.02, .5, ice) * G * Math.max(ny, .82) * lerp(.92, 1.12, (g.grip - 1) / .3) * (bd ? 1.08 - .16 * ice : 1) * this.plow; this.brakeTime += dt; if (ice > .5 && v > 20) this.hurt(.24 * dt); }
      v = Math.hypot(vf, vr);
      if (v > 1e-4) { const k = Math.max(0, 1 - a * dt / v); vf *= k; vr *= k; }
      // 撑杖起步
      if (this.going && v < g.pushTop - 1) { vf += g.push * (1 - v / g.pushTop) * (bd ? 1 - .45 * smooth(3, 6, v) : 1) * dt * (1 - this.hypoxia * .4) * (1 - .25 * this.numb); this.pushT += dt; if (v < 1.5) { vf = Math.max(vf, 1.25); vr *= .5; } } else this.pushT = 0;   // 上坡就一步一步蹬上去，不会困在坑里
      this.vx = dx * vf + rx * vr; this.vy = dy * vf + ry * vr; this.vz = dz * vf + rz * vr;
      if (this.slip > .32 && v > 13) this.jolt((this.slip - .32) * 1.15 * dt);
      if (v > 13) this.jolt((cr * .008 * smooth(20, 34, v) + rb * (.018 + Math.abs(this.steer) * .062) + gv * .085) * dt);
      if (this.on < .3 && v > 12) this.jolt((.035 + .34 * this.rockHere) * dt);
      this.lean = damp(this.lean, clamp(Math.atan(this.steer * v / (G * 1.55)), -.95, .95), 9, dt);
      this.spray = damp(this.spray, sat((Math.abs(this.steer * v) / 16 + this.slip * 2.2 + (inp.brake ? 1.1 : .42 * this.ease)) * smooth(2, 11, v)), 10, dt);
      // 起跳
      if (inp.jump) { this.charge = Math.min(1, this.charge + dt / .55); this.jumpHeld = true; }
      else if (this.jumpHeld) { this.pop(); }
      this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
      const py = this.y, h = this.ground(this.x, this.z), gap = py - h, vn = this.vx * this.nx + this.vy * this.ny + this.vz * this.nz;
      if (gap < -.9) return this.crash(this.inCrevasse() ? 'crevasse' : 'wall');
      if (gap <= 0 || (!this.popped && (gap < .2 && vn < 1.15 || gap < .36 && this.v > 8 && this.skim()))) {
        const s0 = Math.hypot(this.vx, this.vy, this.vz); this.y = h;
        this.vx -= this.nx * vn; this.vy -= this.ny * vn; this.vz -= this.nz * vn; if (vn >= 1.15) { const q = Math.min(1.03, s0 / Math.max(1, Math.hypot(this.vx, this.vy, this.vz))); this.vx *= q; this.vy *= q; this.vz *= q; }   // 腿收一下就过去了，不白丢速度
        if (vn < -1.6) { const q = -vn - 1.6; this.bump = Math.max(this.bump, sat(q / 5)); this.jolt(Math.max(0, q - g.landing * .35) * .05); if (q > 1.2) this.emit('bump', { v: q }); }
      } else { this.grounded = false; this.hop = this.popped; this.airT = 0; this.spun = 0; this.flip = 0; this.flipV = 0; this.held = {}; this.style = null; this.open = 0; this.spin = this.steer * .35; this.lockT = Math.sign(inp.turn || 0); this.lockB = !!inp.brake; this.lockF = !!inp.go; this.lockE = !!inp.edge; this.coyote = .12; }
      this.popped = false;
      this.skill(dt, v);
      if (this.balance <= 0) this.crash(this.slip > .4 ? 'slip' : 'balance');
    }
    // 连段：一个动作接一个动作，倍数往上叠；断了就结算，摔了就清零
    add(name, pts, soft) {
      const c = this.chain || (this.chain = { pts: 0, n: 0, t: 0 });
      c.pts += pts; if (!soft || !c.n) c.n++; c.t = soft ? Math.max(c.t, 2.4) : 4.2; c.mul = Math.min(6, 1 + (c.n - 1) * .25);
      this.emit('skill', { name, pts: Math.round(pts), mul: c.mul, sum: Math.round(c.pts * c.mul) });
    }
    skill(dt, v) {
      const lat = Math.abs(this.steer * v);
      if (lat > 7.2 && this.slip < .5 && v > 11) { this.carveT += dt; this.carveS += lat * dt / 1.35; } else { if (this.carveT > .85) { this.carves++; this.add($t('压弯'), 60 + this.carveS * 9); } this.carveT = this.carveS = 0; }
      if (v > 28) { this.fastT += dt; if (this.fastT > 1.5) { this.fastT = 0; this.add(v > 36 ? $t('极速') : $t('高速'), (v - 22) * 3, true); } } else this.fastT = Math.max(0, this.fastT - dt);
    }
    pop() {
      const p = this.g.pop * (.42 + .58 * this.charge) * (1 - this.hypoxia * .3);
      this.vx += this.nx * p * .55; this.vy += p; this.vz += this.nz * p * .55;
      this.charge = 0; this.jumpHeld = false; this.popped = true; this.emit('pop');
    }
    fly(dt, inp) {
      this.airT += dt; this.coyote -= dt;
      if (this.jumpHeld && !inp.jump) { if (this.coyote > 0) this.pop(); this.jumpHeld = false; this.charge = 0; }
      if (!inp.turn || Math.sign(inp.turn) !== this.lockT) this.lockT = 0;
      if (!inp.brake) this.lockB = false; if (!inp.go) this.lockF = false; if (!inp.edge) this.lockE = false;
      // 照现在的速度，还有多久碰到雪面
      { const hg = Math.max(0, this.y - this.gy), up = this.vy + (this.nx * this.vx + this.nz * this.vz) / Math.max(this.ny, .3), Gk = G * (1 - (this.c.level.lift || 0) * .8); this.left = (up + Math.sqrt(up * up + 2 * Gk * hg)) / Gk; }
      const v = Math.hypot(this.vx, this.vy, this.vz), k = this.g.drag * .55 * v;
      this.vx -= this.vx * k * dt; this.vz -= this.vz * k * dt; this.vy -= (G * (1 - (this.c.level.lift || 0) * smooth(0, .4, this.airT)) + this.vy * k) * dt; if (this.y - this.gy > (this.apex && this.airT > dt * 1.5 ? this.apex.h : -9)) this.apex = { x: this.x, y: this.y, z: this.z, t: this.time, h: this.y - this.gy };
      if (this.wind) { const i = this.loc.i, a = this.wind * 1.7 * dt; this.vx += -this.R.tz[i] * a; this.vz += this.R.tx[i] * a; }
      const vyaw = Math.atan2(this.vx, -this.vz), turn = this.lockT ? 0 : inp.turn || 0;
      if (turn) this.spin = damp(this.spin, turn * 5.1 * this.g.spin, 6, dt);
      else {
        let mis = wrap(vyaw - this.yaw); if (this.board && Math.abs(mis) > Math.PI / 2) mis = wrap(mis + Math.PI);   // 单板哪头朝前都能落
        this.spin = damp(this.spin, Math.abs(mis) < 1 ? mis * 3.2 : 0, 6.5, dt);
      }
      // 翻转：只有来得及翻完才会起翻；松手就收势，差得不多时自己转正
      const fl = inp.brake && !this.lockB ? 1 : inp.go && !this.lockF ? -1 : 0, on = Math.abs(this.flipV) > 2 && Math.sign(this.flipV) === fl;
      if (fl && this.airT > .16 && (on || this.left > .85)) { const T = 2 * Math.PI, rest = T - Math.abs(this.flip) % T; this.flipV = damp(this.flipV, fl * clamp(rest / Math.max(this.left - .16, .15), 5.4, 8.4), 8, dt); }
      else { const e = wrap(this.flip); this.flipV = damp(this.flipV, Math.abs(e) < 1.25 ? -e * 5 : this.flipV * .94, 7, dt); }
      this.flip += this.flipV * dt;
      this.yaw += this.spin * dt; this.look += this.spin * dt; this.spun += this.spin * dt;
      this.look = this.yaw + clamp(wrap(this.look - this.yaw), -1.25, 1.25);
      const st = this.airT < .14 ? null : inp.grab ? 'safety' : inp.truck ? 'truck' : inp.eagle ? 'eagle' : inp.edge && !this.lockE ? 'cross' : null;
      if (st) this.held[st] = (this.held[st] || 0) + dt; this.style = st; this.open = damp(this.open, st ? 1 : 0, st ? 9 : 7, dt);
      this.lean = damp(this.lean, 0, 5, dt); this.spray = 0; this.skid = 0; this.plow = damp(this.plow, 0, 6, dt); this.slip = 0; this.steer = damp(this.steer, 0, 5, dt); this.tuck = damp(this.tuck, inp.go ? .7 : 0, 5, dt); this.ease = damp(this.ease, 0, 5, dt);
      this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
      const h = this.ground(this.x, this.z);
      if (this.y <= h) this.land(h);
      else if (this.loc.ok && this.y < this.R.at(this.R.y, this.s) - 9 && Math.abs(this.d) < this.R.at(this.R.hw, this.s)) this.crash(this.inCrevasse() ? 'crevasse' : 'cliff');
    }
    inCrevasse() {
      return this.R.shapes.some(f => f.kind === 'crevasse' && Math.abs(this.s - f.s - f.k * (this.d - f.d)) < f.w / 2 + 3 && Math.abs(this.d - f.d) < f.hl);
    }
    land(h) {
      const deep = h - this.y, g = this.g, vn = -(this.vx * this.nx + this.vy * this.ny + this.vz * this.nz), hv = Math.hypot(this.vx, this.vz);
      if (deep > .9 + hv * STEP * 2) return this.crash(this.inCrevasse() ? 'crevasse' : 'wall');
      let mis = hv > 3 ? Math.abs(wrap(Math.atan2(this.vx, -this.vz) - this.yaw)) : 0; const back = this.board && mis > Math.PI / 2; if (back) { mis = Math.PI - mis; this.yaw += Math.PI; this.look = this.yaw; this.sw = -this.sw; this.emit('switch'); } const fe = Math.abs(wrap(this.flip)), t = this.airT;
      this.y = h; this.grounded = true; this.style = null;
      this.vx += this.nx * vn; this.vy += this.ny * vn; this.vz += this.nz * vn;
      this.maxAir = Math.max(this.maxAir, t);
      this.bump = Math.max(this.bump, sat(vn / 9));
      if (vn > g.landing + 15 || mis > 1.15 || fe > .85) { this.flip = 0; return this.crash(mis > 1.15 ? 'twist' : fe > .85 ? 'flip' : 'impact'); }
      this.hurt(Math.min(.62, Math.max(0, vn - g.landing) / 20) + (mis > .6 ? .2 : 0) + (fe > .5 ? .2 : 0) + (t > .5 && this.open > .45 ? .4 * this.open : 0));   // 从高处落下只会晃，不会一下子摔垮：敢跳才有意思
      if (t > .3) this.emit('land', { air: t, hit: vn });
      const deg = this.board ? Math.round(Math.abs(this.spun) / Math.PI) * 180 : Math.round(Math.abs(this.spun) / (2 * Math.PI)) * 360, turns = deg / 360, fr = Math.round(this.flip / (2 * Math.PI)), flips = Math.abs(fr);
      const el = []; let pts = 0;
      if (flips) { el.push([FLIP[fr > 0 ? 0 : 1][Math.min(flips, 3) - 1]]); pts += (fr > 0 ? 520 : 600) * flips * flips; }
      if (turns) { el.push([$t('转体 {n}'), { n: deg }]); pts += 300 * turns * turns + (this.board ? 40 : 0); if (back) pts += 90; }
      const ST = this.board ? STYLE_B : STYLE; for (const k in this.held) if (this.held[k] > .26 && t > .5) { el.push([ST[k][0]]); pts += Math.min(ST[k][1], this.held[k] * ST[k][1] * 1.1); }
      if (el.length) {
        // 花样越多越值钱；同一套动作做第二遍就没那么新鲜了；落得干净再加两成
        const key = el.map(e => SKI.t0(e)).sort().join('+'), n = this.did[key] = (this.did[key] || 0) + 1, clean = mis < .28 && fe < .22 && vn < g.landing * .7 && this.open < .3; el.forEach(e => this.kinds.add(e[0]));
        this.tricks++; this.flips += flips; this.maxSpin = Math.max(this.maxSpin, deg);
        pts = Math.round(pts * (1 + t * .35) * (1 + .3 * (el.length - 1)) * [1, .75, .55, .4][Math.min(n, 4) - 1] * (clean ? 1.2 : 1)); this.trickLog.push(key);
        const name = el.map(e => SKI.t(e[0], e[1])).join(' + '); this.mark('air', { t, trick: name }, this.apex); this.emit('trick', { name: name + (clean ? '　' + SKI.t('落得干净') : ''), pts, air: t, clean }); this.add(name, pts);
      } else if (t > .75) { if (t > 1) this.mark('air', { t }, this.apex); this.add(SKI.t('滞空 {n} 秒', { n: t.toFixed(1) }), t * 90); }
      this.flip = 0; this.flipV = 0; this.spin = 0; this.held = {};
      if (this.balance <= 0) this.crash('impact');
    }
    // 按 R：在关卡里一定回到路线上，不回到迷路的地方。自由滑回到上一处站得稳的地方，箭头指一条真能滑到路上的走法；往下接不上路就明说，一分钟内再按一次，直接送到最近的路上
    recall(q) {
      if (this.phase !== 'run') return; if (this.chain) { this.emit('chainlost', { sum: 0 }); this.chain = null; }
      const lv = this.c.level, road = !lv.free || lv.R; const own = !!q, off = this.offT > 0; if (!q) { q = this.safes[0]; if (road ? off || !q.R : off && this.askT > this.time) q = this.rejoin(!road); }
      if (q.R) { this.place(q.R, q.s, q.R.line(q.s), 0); this.safes = [{ R: q.R, s: q.s }]; } else this.spot(q.x, q.z, q.yaw, 0);
      this.offT = 0; const G = this.lead0 = { t: 0, go: 0, at: 0, last: 3.6 };
      if (q.R) { G.R = q.R; G.s = q.s; } else { G.path = q.path || this.trail(q.x, q.z); if (G.path.onto) G.last = 5 + G.path.length * 1.5; else if (!own && !road) { this.askT = this.time + 60; this.emit('noroad'); } const a = G.path[0], b = G.path[Math.min(G.path.length - 1, 4)]; if (b && Math.hypot(b[0] - a[0], b[1] - a[1]) > 2) this.yaw = this.look = Math.atan2(b[0] - a[0], a[1] - b[1]); }   // 人也面朝箭头，不用自己找方向
      this.emit('respawn');
    }
    // 回到路线的哪儿：离人最近、又不比人低的地方；最多只往前算到离开路线以后滑过的那么远，抄不了近道。雪崩在追就放到它前面
    rejoin(any) {
      const c = this.c, A = this.ava, most = any ? 1e9 : (this.onM === undefined ? this.main : this.onM) + Math.max(0, this.dist - (this.onD || 0)) * .7, lo = A ? A.s + 45 : c.s0 + 3, hi = Math.min(c.s1 - 40, Math.max(most, lo + 10)); let best = null, bq = 1e18;
      for (const R of c.routes) for (let s = 6; s < R.length - 12; s += 8) {
        const m = R.toMain(s); if (m < lo || m > hi) continue; if (R.shapes.some(f => f.kind !== 'roll' && f.kind !== 'bumps' && f.s > s - 8 && f.s < s + 36)) continue;
        const x = R.at(R.x, s) - this.x, z = R.at(R.z, s) - this.z, h = R.at(R.y, s) - this.y, q = Math.hypot(x, z) + (any ? Math.abs(h) * .5 : h < -6 ? 4000 - h * 8 : h * 1.2) + (R.main ? 25 : 0); if (q < bq) { bq = q; best = { R, s }; }
      }
      return best || this.safes.find(q => q.R) || { R: c.route, s: Math.max(c.s0 + 3, Math.min(c.s1 - 60, this.onM || 0)) };
    }
    // 从路外的一点到最近那条路，找一条能滑的走法：尽量往下，绕开峭壁，少爬坡。附近没有路，就指向周围最好下去的地方
    trail(x0, z0) {
      const w = this.w, N = 81, C = 15, half = N >> 1, H = new Float32Array(N * N).fill(NaN), D = new Float64Array(N * N).fill(1e9), P = new Int32Array(N * N).fill(-1), X = i => x0 + (i % N - half) * C, Z = i => z0 + ((i / N | 0) - half) * C, h = i => (H[i] === H[i] ? H[i] : (H[i] = w.height(X(i), Z(i)))), L = {};
      const onRoad = i => { for (const R of this.c.routes) if (R.locate(X(i), Z(i), L) && L.s > 8 && L.s < R.length - 30 && Math.abs(L.d) < R.at(R.hw, L.s) * .7) return { R, s: L.s }; return null; };
      const heap = [], up = v => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], v = heap.pop(); if (heap.length) { heap[0] = v; let i = 0; for (;;) { let a = i * 2 + 1; if (a >= heap.length) break; if (a + 1 < heap.length && heap[a + 1][0] < heap[a][0]) a++; if (heap[i][0] <= heap[a][0]) break; [heap[a], heap[i]] = [heap[i], heap[a]]; i = a; } } return t; };
      const o = half * N + half; D[o] = 0; up([0, o]); let end = -1, join = null, low = o, lq = 0;
      while (heap.length) {
        const [d, i] = pop(); if (d > 3e4) break; if (d > D[i]) continue; if (i !== o && (join = onRoad(i))) { end = i; break; } const q = (h(o) - h(i)) - d * .12; if (q > lq) { lq = q; low = i; }
        const a = i % N, b = i / N | 0; for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) { if (!u && !v || a + u < 0 || b + v < 0 || a + u >= N || b + v >= N) continue; const k = (b + v) * N + a + u, l = C * Math.hypot(u, v), g = (h(i) - h(k)) / l; if (d + l > D[k]) continue; const hump = g > -.05 && g < 1.35 ? w.height((X(i) + X(k)) / 2, (Z(i) + Z(k)) / 2) - h(i) : 0, e = d + (hump > .5 ? 3e4 : 0) + l * (g < -.05 ? 4000 : g < .04 ? 3 : g > 1.35 ? 4000 : g > 1.05 ? 12 : g > .9 ? 3 : 1); if (e < D[k]) { D[k] = e; P[k] = i; up([e, k]); } }
      }
      const path = []; for (let i = end < 0 ? low : end; i >= 0; i = P[i]) path.push([X(i), Z(i)]); path.reverse();
      if (path.length < 2) { const g = w.height(x0 + 8, z0) - w.height(x0 - 8, z0), k = w.height(x0, z0 + 8) - w.height(x0, z0 - 8), l = Math.hypot(g, k) || 1; path.push([x0 - g / l * 60, z0 - k / l * 60]); }
      if (join) for (let i = 1; i < 14; i++) { const p = join.R.point(Math.min(join.R.length - 4, join.s + 12 + i * 10), 0); path.push([p.x, p.z]); }   // 上了路就顺着路走
      for (let r = 0; r < 3; r++) for (let i = 1; i < path.length - 1; i++) path[i] = [(path[i - 1][0] + path[i][0] * 2 + path[i + 1][0]) / 4, (path[i - 1][1] + path[i][1] * 2 + path[i + 1][1]) / 4];
      path.onto = !!join; return path;
    }
    rope() {
      const R = this.R; let q = Math.max(20, this.s - 14); const clear = x => !R.shapes.some(f => f.kind !== 'roll' && f.s > x - 6 && f.s < x + 30); while (q > 24 && !clear(q)) q -= 8;
      if (this.chain) { this.emit('chainlost', { sum: Math.round(this.chain.pts * this.chain.mul) }); this.chain = null; }
      this.ropes = (this.ropes || 0) + 1; this.warm = Math.max(.001, this.warm - .02); this.time += .8; this.balance = Math.min(this.balance, .7); this.place(R, q, R.line(q), 9); this.offT = 0; this.emit('rope');
    }
    // 按 R 重新出发后的指路箭头：铺在雪上，指着接下来该走的方向。滑起来三秒多就收，不会一直挂着
    wxU() { return this.c.level.free ? (this.wx0 || 0) + this.dist : this.main; }
    guide(dt) {
      const G = this.lead0; if (!G || this.phase !== 'run') return null; G.t += dt; if (this.v > 2.5) G.go += dt; if (G.path && G.path.onto && this.loc.ok && this.offT === 0 && Math.abs(this.d) < this.R.at(this.R.hw, this.s) * .6) G.go = Math.max(G.go, G.last - .7);   // 自由滑里离路远，箭头陪久一点，滑到路上就收
      const k = Math.min(1, G.t / .35, (G.last - G.go) / .7, (G.last * 2 + 7 - G.t) / .7); if (k <= 0) { this.lead0 = null; return null; }
      const pts = [], Q = i => 9.5 + i * 7.5 + i * i * .9;
      if (G.R) {   // 顺着路线铺；岔线快到头了，就接着铺到主线上
        if (this.R !== G.R && this.loc.ok && this.offT === 0) { G.R = this.R; G.s = this.s; } const base = Math.max(G.s, this.R === G.R ? this.s : G.s);
        for (let i = 0; i < 5; i++) { let R = G.R, s = base + Q(i); if (R.main && s > R.length - 6) { s = R.to + s - R.length; R = R.main; } s = Math.min(R.length - 4 + i * .5, s); pts.push(R.point(s, R.line(s))); }
      } else {
        const P = G.path, seg = i => Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); while (G.at < P.length - 2 && Math.hypot(P[G.at + 1][0] - this.x, P[G.at + 1][1] - this.z) < Math.hypot(P[G.at][0] - this.x, P[G.at][1] - this.z)) G.at++;
        for (let k = 0, i = G.at, a = 0; k < 5; k++) { const q = Q(k); while (i < P.length - 2 && a + seg(i) < q) a += seg(i++); const l = seg(i) || 1, u = (q - a) / l, A = P[i], B = P[i + 1]; pts.push({ x: A[0] + (B[0] - A[0]) * u, z: A[1] + (B[1] - A[1]) * u, yaw: Math.atan2(B[0] - A[0], A[1] - B[1]) }); }
      }
      return { k, t: G.t, pts };
    }
    crash(why) {
      if (this.phase !== 'run') { this.grounded = true; this.y = Math.max(this.y, this.gy); this.flip = 0; return; }
      this.phase = 'crash'; this.why = why; this.falls++; this.mark('crash', why); { const T = this.stuck; if (T && Math.abs(T.m - this.main) < 90) T.n++; else this.stuck = { m: this.main, n: 1 }; } if (this.chain) { this.emit('chainlost', { sum: Math.round(this.chain.pts * this.chain.mul) }); this.chain = null; } this.crashT = 0; const drop = why === 'impact' || why === 'cliff' || why === 'cornice' || why === 'twist' || why === 'flip'; this.crashLen = this.g.getUp * (drop ? .72 : 1) + (why === 'crevasse' ? .5 : 0);
      if (why === 'crevasse') this.crevasse++;
      this.warm = Math.max(.001, this.warm - (why === 'crevasse' ? .16 : drop ? .06 : .12) * lerp(1, .7, 1 - this.g.tough) * this.g.cold * this.g.dig);
      this.emit('crash', { why, v: this.v });
    }
    tumble(dt) {
      this.time += dt; this.crashT += dt; this.shade(1);
      const fall = this.why === 'crevasse' || this.why === 'cliff' || this.why === 'cornice';
      const k = Math.exp(-(fall ? .6 : 2.6) * dt); this.vx *= k; this.vz *= k; this.vy = (fall ? this.vy : this.vy * k) - G * dt;
      this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
      const h = this.w.height(this.x, this.z) + .25;
      if (this.y < h) { this.y = h; this.vy = Math.max(0, this.vy); }
      if (this.ava) this.avalanche(dt);
      if (this.phase === 'crash' && this.crashT > this.crashLen) {
        const far = this.safes.length > 1, v = far ? (this.ava ? 15 : 10) : 0, q = this.safes[this.ava && far ? 1 : 0]; this.safes = [q];
        // 同一个地方连摔三次：从那道坎的下面接着滑，不把人困在这里
        const T = this.stuck, R = this.R; let past = 0;
        if (T && T.n >= 3 && (!this.c.level.free || this.c.level.R) && this.loc.ok) { past = this.s + 26; const bad = x => R.shapes.some(f => f.kind !== 'roll' && f.kind !== 'bumps' && f.s > x - 14 && f.s < x + 46); while (past < R.length - 60 && past < this.s + 260 && bad(past)) past += 6; if (R.toMain(past) > this.c.s1 - 40) past = 0; }
        if (past) { this.stuck = null; this.safes = [{ R, s: past }]; this.place(R, past, R.line(past), 8); this.emit('past'); }
        else if (q.R) this.place(q.R, q.s, q.R.line(q.s), v); else this.spot(q.x, q.z, q.yaw, Math.min(v, 5));
        this.phase = 'run'; this.offT = 0; this.emit('respawn');
      }
    }
    // 雪檐的断口离中线多远：弯弯曲曲，不是一刀切；side 为 0 时整条都会断
    brink(a, s) { return a.side ? a.R.at(a.R.hw, s) * .30 + 1.5 * noise(s * .085, 4.2) + .7 * noise(s * .31, 9) : -99; }
    rel(x, y, z) { return [x - this.x, y - this.y, z - this.z]; }
    act(dt) {
      for (const a of this.acts) {
        const R = a.R;
        if (a.t < 0) {
          if (this.R === R && this.loc.ok && this.s > a.s && this.s < a.s + 50) { a.t = 0; this.emit('act', { k: a.k }); if (a.k === 'cornice') { a.c = a.c0 = this.s - 6; a.f = this.s - 26; a.on = 0; } else if (a.k === 'ice') this.drop3(a); }
          continue;
        }
        if (a.over) continue; a.t += dt;
        if (a.k === 'cornice') { // 裂缝先跑到前面去，断口在后面追；滑得快就追不上
          const gap = this.s - a.f, base = lerp(16.5, 22, this.hard); a.c = Math.min(a.end, a.c + (Math.max(this.v, 14) + (a.c - this.s < 46 ? 24 : -3)) * dt);
          a.f += (gap > 34 ? Math.max(base, this.v + 3) : gap < 0 ? base * 1.4 : base) * clamp(a.t / 1.2, .3, 1) * dt; a.lead = gap;
          const on = this.R === R && this.s > a.s - 4 && this.s < a.end && (!a.side || this.d * a.side > this.brink(a, this.s));
          if (on && this.phase === 'run') {
            a.on += dt; if (this.s < a.f - .5 && this.y < this.gy + 2.5) { a.over = true; this.crash('cornice'); continue; }
            if (a.side && this.grounded && this.v > 9 && (a.tick = (a.tick || 0) + dt) > .8) { a.tick = 0; this.add(SKI.t('踩着雪檐'), 90, true); }
          }
          if (this.s >= a.end || a.f >= a.end || (a.t > 4 && this.R !== R)) { a.over = true; if (this.s >= a.end && this.R === R && a.on > (a.side ? 3 : 1)) { this.outran = (this.outran || 0) + 1; this.add(SKI.t('跑赢雪檐'), 520); } }
        } else if (a.k === 'blast') { // 对面山壁上雪崩，几秒后气浪横扫过来：跑出它的边，或者顶着它过去
          const past = this.R === R && this.s > a.s + a.len;
          if (!a.hit && a.t > a.wait) { if (past) { a.over = true; this.add(SKI.t('跑赢气浪'), 600); } else a.hit = a.t; }
          if (a.hit) { const u = a.t - a.hit; this.white = smooth(0, .5, u) * smooth(4.6, 1.8, u); this.push = -a.side * 1.9 * smooth(0, .3, u) * smooth(3.6, .8, u); if (u > .2 && !a.shook) { a.shook = 1; this.emit('blast'); if (this.grounded) this.hurt(.18); } if (u > 4.7) { a.over = true; this.white = this.push = 0; } }
        } else a.over = true;
      }
      for (const b of this.blocks) {
        b.t += dt; b.vy -= G * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y += b.vy * dt; b.a += b.w * dt; const h = this.w.height(b.x, b.z) + b.r * .72;
        if (b.y < h) { // 弹起来，顺着坡接着滚
          b.y = h; const run = Math.hypot(b.vx, b.vz) || 1, g1 = (this.w.height(b.x + b.vx / run * 2, b.z + b.vz / run * 2) + b.r * .72 - h) / 2 * run; b.vy = Math.min(g1, 2.5) + .5 + b.hop * 3; b.w = (b.hop + .4) * run / b.r * .5; b.hop *= .92; b.land = 1;
          if (b.t - (b.said || -1) > .3) { b.said = b.t; this.emit('sound', { name: 'thump', k: sat(b.r * .5), rel: this.rel(b.x, b.y, b.z) }); }
        }
        const e = Math.hypot(this.x - b.x, this.y + .7 - b.y, this.z - b.z);
        if (this.phase === 'run') { if (e < b.r * .92 + .45) { this.crash('ice'); b.near = 2; } else if (e < b.r + 4.2 && !b.near && this.v > 8) b.near = 1; else if (b.near === 1 && e > b.r + 6) { b.near = 2; this.add(SKI.t('躲开落冰'), 170); } }
      }
      if (this.blocks.length && this.blocks.every(b => b.t > 9)) this.blocks.length = 0;
    }
    // 上方掉下来的冰：算好大约在你到的时候横穿雪道，看准了再过
    drop3(a) {
      const R = a.R, v = Math.max(this.v, 15), q = rng((a.s | 0) * 77 + this.falls), hi = m => { const p = R.point(Math.min(R.length - 2, this.s + 40), m * 44); return this.w.height(p.x, p.z); }, side = a.m || (hi(1) > hi(-1) ? 1 : -1), top = a.m ? 11 : 0, P0 = R.point(Math.min(R.length - 2, this.s + 60), side * 50); this.emit('sound', { name: 'crack', k: 1, rel: this.rel(P0.x, this.y + 24, P0.z) });   // 从高的那边掉下来
      for (let i = 0; i < a.n; i++) {
        const tc = 2.5 + i * .62 + q() * .4, st = Math.min(R.length - 6, this.s + v * 1.05 * tc), td = (q() - .5) * R.at(R.hw, st) * .8, m = side, A = R.point(Math.max(1, st - 20 - q() * 16), m * (38 + q() * (a.m ? 4 : 10))), B = R.point(st, td), r = .95 + q() * q() * 1.5;
        this.blocks.push({ x: A.x, z: A.z, y: this.w.height(A.x, A.z) + r + 1.5 + top * (.45 + .55 * q()), vx: (B.x - A.x) / tc, vz: (B.z - A.z) / tc, vy: 0, r, t: 0, a: q() * 6, w: 6, hop: .7 + q() * .9, k: q() * 5 | 0, ax: q() * 6.3 });
      }
    }
    avalanche(dt) {
      const A = this.ava, gap = this.main - A.s;   // 用主线的里程算，走岔线也追得上
      A.t += dt;
      A.v = damp(A.v, (this.phase === 'crash' ? .35 : 1) * clamp(14.5 + A.t * .03 + (gap - 55) * .15, 9, 46) * smooth(this.c.s1 - 50, this.c.s1 - 550, A.s), 1.2, dt);
      A.s += A.v * dt;
      this.lead = this.main - A.s;
      if (A.t > 3) this.minLead = Math.min(this.minLead, this.lead);
      // 气囊背包：雪追上来的一瞬间拉开，人浮在雪面上，被推着往前冲出去
      if (this.lead < 3 && this.bags > 0 && this.phase === 'run') { this.bags--; this.bagT = 9; this.saved = (this.saved || 0) + 1; A.s = this.main - 80; A.v = 11; this.lead = 80; this.balance = Math.max(.35, this.balance - .25); const k = Math.max(1, 19 / Math.max(this.v, 4)); this.vx *= k; this.vz *= k; this.emit('airbag', { n: this.bags }); return; }
      if (this.lead < 1.5 && (this.phase === 'run' || this.phase === 'crash')) { this.phase = 'fail'; this.emit('buried'); }
    }
    track(dt) {
      const c = this.c, L = this.loc, ps = this.s, was = this.R, t = this.tmp || (this.tmp = { i: 0, s: 0, d: 0 });
      // 现在在哪条线上：取离雪道中线相对最近的那条，留一点惯性避免来回跳
      let best = null, bq = 1e9;
      for (const R of c.routes) if (R.locate(this.x, this.z, t) && (!R.main || (t.s > 4 && t.s < R.length - 4))) { const q = Math.abs(t.d) / R.at(R.hw, t.s) - (R === was ? .25 : 0) + (R.main ? .05 : 0); if (q < bq) { bq = q; best = R; L.i = t.i; L.s = t.s; L.d = t.d; } }
      L.ok = !!best;
      if (best) { this.R = best; this.s = L.s; this.d = L.d; this.main = best.toMain(L.s); if (best !== was) this.emit('line', { R: best }); }
      this.v = Math.hypot(this.vx, this.vy, this.vz);
      this.dist += this.v * dt;
      if (this.phase === 'done') return;
      if (this.v > this.maxSpeed) this.maxSpeed = this.v;
      const R = this.R, s = this.s, hw = R.at(R.hw, s);
      // 离开路线不算错，想去哪儿都行；只记一笔，好提示怎么回来
      const out = !L.ok || Math.abs(this.d) > hw * 1.8 + 45; if (out) { if (this.offT === 0) this.emit('off'); this.offT += dt; } else { if (this.offT > 1) this.emit('back'); this.offT = 0; this.onM = this.main; this.onD = this.dist; }
      // 刀背两边是空的：掉下去十几米，安全绳就把人拉回脊上，不会困在找不着路的山沟里
      if (!this.free && L.ok && this.phase === 'run' && R.def.lit && R.section(s).id === 'blade' && Math.abs(this.d) > hw + 4 && this.y < R.at(R.y, s) - 15) return this.rope();
      // 走过哪些线：在岔线上滑过大半，或者在主线上滑过岔线对应的那一段
      if (L.ok && Math.abs(this.d) < hw * 1.4) {
        const mark = (id, a) => { const p = this.prog[id] || (this.prog[id] = 0); this.prog[id] = p + this.v * dt; if (!this.lines.has(id) && this.prog[id] > a) { this.lines.add(id); this.emit('lined', { id }); } };
        if (R.main) mark(R.key, R.length * .55); else for (const Q of c.routes) if (Q.main && s > Q.from && s < Q.to) { mark(R.key, (c.routes[1].to - c.routes[1].from) * .5); break; }
      }
      // 摔倒后从哪里重来：最近一处平稳、前方没有裂缝的地方
      const lastS = this.safes[this.safes.length - 1];
      if (out) { if (this.grounded && this.rockHere < .3 && this.ny > .62 && this.balance > .5 && Math.hypot(this.x - (lastS.x === undefined ? 1e6 : lastS.x), this.z - (lastS.z || 0)) > 45) { this.safes.push({ x: this.x, z: this.z, yaw: this.yaw }); if (this.safes.length > 2) this.safes.shift(); } }
      else if (this.grounded && Math.abs(this.d) < hw && (lastS.R !== R || s - lastS.s > (c.level.avalanche ? 14 : 40)) && !R.shapes.some(f => f.kind === 'crevasse' && f.s - s < 34 && f.s - s > -8)) { this.safes.push({ R, s }); if (this.safes.length > 2) this.safes.shift(); }
      // 地物
      if (L.ok && R === was) for (const f of R.shapes) if (ps < f.s && s >= f.s && this.v > 6) {
        if (f.kind === 'crevasse' && !this.grounded && Math.abs(this.d - f.d) < f.hl - 4 && (f.bridge === undefined || Math.abs(this.d - f.bridge) > 3)) { this.gaps++; this.add($t('飞越冰裂缝'), 220 + f.w * 40); }
        else if (f.kind === 'drop' && Math.abs(this.d) < f.hl - 3 && this.d * f.side < hw * .6) { this.drops++; this.add($t('飞下 {n} 米岩坎', { n: f.h.toFixed(0) }), 120 + f.h * 50); }
        else if (f.kind === 'arch' && Math.abs(this.d - f.d) < 4) { this.arches++; if (s - (this.lastArch || -999) > 60 || s < this.lastArch) this.add($t('穿过冰拱'), 260); else this.score += 20; this.lastArch = s; }   // 连成一条冰洞的，只算第一道
      }
      // 竹竿门：从两根竹竿中间过去
      if (L.ok && R === was && R.def.gates) for (const [q, gd] of R.def.gates) if (ps < q && s >= q && q > c.s0 && q < c.s1) { const ok = Math.abs(this.d - gd) < 3.5; if (ok) { this.gates++; this.add($t('穿过竹竿门'), 180); } else this.miss++; this.emit('gate', { ok, s: q, n: this.gates }); }
      if (this.chain) { if (this.grounded) this.chain.t -= dt; if (this.chain.t <= 0) { const k = Math.round(this.chain.pts * this.chain.mul); this.score += k; this.bestChain = Math.max(this.bestChain, k); this.emit('bank', { sum: k, n: this.chain.n }); this.chain = null; } }
      const lv = c.level, places = lv.R ? [] : SKI.PLACES[lv.route];
      if (!R.main && L.ok) for (const q of places) if (ps < q.s && s >= q.s && q.s > c.s0 + 30) { this.emit('place', { name: q.name, alt: q.alt, camp: q.camp }); if (q.camp) { this.o2 = this.g.o2Cap; this.warm = Math.min(1, this.warm + .5); } }
      this.around = c.near(this.x, this.z); this.aroundT = this.time;
      for (const q of this.around) this.touch(q, dt);
      if (lv.avalanche && !this.ava && this.main > lv.avalanche) { this.ava = { s: this.main - 120, v: 22, t: 0 }; this.emit('avalanche'); }
      if (this.ava && this.phase === 'run') this.avalanche(dt);
      if (this.acts.length || this.blocks.length) this.act(dt);
      if (!this.free && L.ok && this.phase === 'run' && this.main >= c.s1 && !R.main) {
        this.finish(); this.emit('finish');
      }
    }
    touch(q, dt) {
      if (this.phase !== 'run') return;
      const dx = this.x - q.x, dz = this.z - q.z; let e = Math.hypot(dx, dz);
      if (q.pick) {
        if (e < (q.relic ? 4.5 : 2.6) && !this.gone.has(q.id) && this.y < q.y + 4) {
          this.gone.add(q.id);
          if (q.type === 'o2') { this.o2 = Math.min(this.g.o2Cap, this.o2 + 28); this.bottles++; this.emit('o2'); }
          else if (q.type === 'batt') { this.batt = Math.min(1, (this.batt || 0) + .5); this.emit('batt'); }
          else if (q.relic) { this.relic = q.relic; this.emit('relic', { id: q.relic }); }
          else { this.junk++; this.score += 60; this.emit('junk'); }
        }
        return;
      }
      if (q.type === 'ladder') { if (this.ladder === q && !this.rode.has(q.id)) { this.rode.add(q.id); this.ladders++; this.add($t('过铝梯'), 250); } return; }
      if (q.type === 'arch') { // 只有两条腿挡路
        const r = q.R.locate(this.x, this.z, this.tmp) ? this.tmp.d - q.d : 9, ds = Math.abs(this.tmp.s - q.rs); if (ds < 1.6 && Math.abs(Math.abs(r) - 5.6) < 1.5 && this.v > 6 && q.R.at(q.R.wall, q.rs) < 3) this.crash('serac'); return;
      }
      if (q.type === 'lantern') { if (q.den > this.lampN) return; if (e < .34 && this.y < q.y + 2 && !this.nearSet.has(q.id)) { this.nearSet.add(q.id); this.hurt(.12); q.wob = 1; this.emit('pole', { id: q.id }); } return; }
      if (!q.r) return;
      if (q.fall) { // 倒塌的冰塔：a 是倾角 0..1
        const f = this.fell.get(q.id), ds = q.rs - this.s;
        if (f === undefined) { if (q.R === this.R && ds > 0 && ds < q.fall.trig * clamp(this.v / 20, .7, 1.5)) { this.fell.set(q.id, 0); this.emit('serac', { id: q.id }); } }
        else {
          const a = Math.min(1, f + dt * (.25 + f * 2.6)); this.fell.set(q.id, a); if (f < 1 && a >= 1) this.emit('thud', { id: q.id, near: e });
          if (a > .62 && q.R === this.R) { const along = (this.d - q.d) * -q.fall.m; if (Math.abs(ds) < q.scale * .62 && along > -1 && along < q.fall.len * .96 && this.y < q.y + q.scale * .95) { if (this.v > 6.5) return this.crash('serac'); } else if (f < 1 && Math.abs(ds) < 5 && along < q.fall.len + 2 && !this.nearSet.has(q.id)) { this.nearSet.add(q.id); this.near++; this.add($t('冰塔擦身'), 320); } }
        }
      }
      const R = q.r * .82 + .3, top = q.y + (q.type === 'serac' ? q.scale * (q.spire ? 4 : 2.6) : (q.sc3 ? q.sc3[1] : q.scale) * .95);
      if (this.y > top) return;
      if (q.spire && q.sc3 && !q.solo) { const c = Math.cos(q.yaw), s = Math.sin(q.yaw), X = dx * c + dz * s, Z = dz * c - dx * s, az = q.sc3[2] * 1.05, k = Math.hypot(X / (q.sc3[0] * 2.75), Z / az); e = R + (k - 1) * az; }   // 冰帆是长的，不能按圆算
      if (e < R) {
        if (this.v > 6.5) return this.crash({ serac: 'serac', icewall: 'serac', rock: 'rock', climber: 'climber', stander: 'climber', sitter: 'climber' }[q.type] || 'tent');
        const k = (R - e) / Math.max(e, .01); this.x += dx * k; this.z += dz * k; this.vx *= .6; this.vz *= .6;
      } else if (e < R + 1.3 && this.v > 14 && !this.nearSet.has(q.id) && this.grounded) { this.nearSet.add(q.id); this.near++; this.add(q.type === 'rock' ? $t('擦石而过') : $t('擦身而过'), 70 + this.v * 2); }
    }
    finish() { this.trace(true); this.phase = 'done'; this.ghost.push([this.x, this.y, this.z, this.yaw, 0, 0]); if (this.chain) { const k = Math.round(this.chain.pts * this.chain.mul); this.score += k; this.bestChain = Math.max(this.bestChain, k); this.chain = null; } }
    result() {
      const c = this.c, lv = c.level, m = lv.medal, main = c.route;
      const pt = lv.points, medal = this.phase !== 'done' ? 0 : pt ? (this.score >= pt[0] ? 3 : this.score >= pt[1] ? 2 : this.score >= pt[2] ? 1 : 0) : this.time <= m[0] ? 3 : this.time <= m[1] ? 2 : this.time <= m[2] ? 1 : 0;
      const r = {
        ride: this.board ? 1 : 0, saved: this.saved || 0, level: lv.id, finished: this.phase === 'done', time: this.time, medal, falls: this.falls, crevasse: this.crevasse,
        maxSpeed: this.maxSpeed * 3.6, maxAir: this.maxAir, tricks: this.tricks, flips: this.flips, maxSpin: this.maxSpin, kinds: this.kinds.size, chain: this.bestChain, carves: this.carves, drops: this.drops, gaps: this.gaps, arches: this.arches, gates: this.gates, miss: this.miss, batt: this.batt, lost: this.pal ? this.pal.lost : 0, relic: this.relic, lines: [...this.lines], junk: this.junk, bottles: this.bottles, ladders: this.ladders, near: this.near,
        o2: this.o2 / this.g.o2Cap, warm: this.warm, dist: this.dist, brakeTime: this.brakeTime, minLead: this.minLead, drop: 1 / SKI.VX * Math.max(0, main.at(main.y, c.s0) - main.at(main.y, Math.min(this.main, c.s1))),
      };
      r.score0 = Math.round(this.score); r.score = this.score + (r.finished ? [300, 800, 1600, 2800][medal] : 0);
      const had = (this.had || {}), lines = new Set([...r.lines, ...(had.lines || [])]);
      r.goals = lv.goals.map(q => r.finished && ({
        finish: () => true, nofall: () => !r.falls, o2: () => r.o2 >= q.v, speed: () => r.maxSpeed >= q.v, tricks: () => r.tricks >= q.v, kinds: () => r.kinds >= q.v, nocrevasse: () => !r.crevasse, lead: () => r.minLead >= q.v, falls: () => r.falls <= q.v,
        relic: () => !!r.relic || !!had.relic, lines: () => lines.size >= q.v, chain: () => r.chain >= q.v, carve: () => r.carves >= q.v, drops: () => r.drops >= q.v, gates: () => r.gates >= q.v, air: () => r.maxAir >= q.v, dog: () => r.lost === 0, batt: () => r.batt * 100 >= q.v, near: () => r.near >= q.v,
      })[q.t]());
      return r;
    }
  }
  SKI.Sim = Sim;
  SKI.STEP = STEP;

  // 自动滑行：测试每条线能不能滑完、估算奖牌时间。plan = 要走的岔线
  SKI.bot = function (sim, plan, skill) {
    const k = skill || 1, v = sim.v, c = sim.c, inp = { turn: 0, go: true, brake: false, edge: false, jump: false };
    const alt = c.routes.find(R => R.main && (plan || []).includes(R.key) && sim.main > R.from - 40 && sim.main < R.to - 6);
    let R = alt || c.route, s = sim.s;
    if (R !== sim.R) { const L = {}; s = R.locate(sim.x, sim.z, L) ? L.s : 0; }
    const at = q => { if (R.main && q > R.length) return R.main.point(R.to + q - R.length, R.main.line(R.to + q - R.length)); return R.point(q, R.line(q)); };
    const p = at(s + 6 + v * .72), want = Math.atan2(p.x - sim.x, -(p.z - sim.z)), off = wrap(want - sim.yaw);
    sim.look = sim.yaw + clamp(off, -1.2, 1.2);
    let need = 0;
    for (let q = 6; q < 16 + v * 2.1; q += 8) { const a = at(s + q - 8), b = at(s + q), d = at(s + q + 8); need = Math.max(need, Math.abs(wrap(Math.atan2(d.x - b.x, -(d.z - b.z)) - Math.atan2(b.x - a.x, -(b.z - a.z)))) / 8); }
    const sec = R.section(s), hold = lerp(sim.g.grip, sim.g.iceGrip, sec.ice !== undefined ? .7 : 0) * G * (sec.id === 'melt' ? 1.35 : .8);   // 冰道的弯是斜的，外侧的冰墙会托住人
    let cap = sec.id === 'melt' ? 32 : sec.blocks || sec.wall ? 19 : 36;
    for (const f of R.shapes) if ((f.kind === 'kicker' || f.kind === 'drop') && f.s > s && f.s - s < v * 2.4) cap = Math.min(cap, 24 + sim.g.landing * .6 - f.h * .9);
    const safe = Math.min(cap, Math.sqrt(hold * .8 / Math.max(need, .0035))) * k;
    inp.brake = sim.grounded && v > safe * 1.14; inp.go = sim.grounded ? v < safe * 1.02 : false; inp.edge = Math.abs(off) > .3 && v > 12;
    for (const b of sim.blocks) if (b.t < 9) { const rx = b.x - sim.x, rz = b.z - sim.z, ux = b.vx - sim.vx, uz = b.vz - sim.vz, t = -(rx * ux + rz * uz) / (ux * ux + uz * uz + .01); if (t > 0 && t < 1.7 && Math.hypot(rx + ux * t, rz + uz * t) < b.r + 2.4) { inp.brake = sim.grounded; inp.go = false; } }
    for (const f of R.shapes) if (f.kind === 'crevasse' && f.jump) { const q = f.s - f.w / 2 - s; if (q < v * .55 + 2 && q > v * .05) inp.jump = true; }
    for (const q of sim.around || []) if (q.fall) { const a = sim.fell.get(q.id); if (a !== undefined && q.rs > s && q.rs - s < 45 && a < 1) inp.brake = true; }
    if (sim.showoff && !sim.grounded) { inp.turn = 0; inp.brake = Math.abs(sim.flip) > .5 ? Math.abs(sim.flip) < 5.2 : sim.left > 1.05 && sim.airT > .16; inp.edge = false; inp.truck = !inp.brake && sim.left > .5; }   // 测试用：能翻就翻，翻不了就抓板
    return inp;
  };
  if (typeof module !== 'undefined') module.exports = SKI;
})(typeof window !== 'undefined' ? window : globalThis);
