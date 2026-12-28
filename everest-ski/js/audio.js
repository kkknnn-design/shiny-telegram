// 全部声音都是现场合成的：双耳风声、雪板、呼吸、心跳、雪崩、远处的琴。没有音频文件，素材在 sound.js 里算。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, sat, smooth, wrap } = SKI, R = Math.random, SN = SKI.Snd;
  // 原创的小调子：D 大调五声音阶，慢。每拍一格，前 8 小节是主题，后 8 小节是副歌；数字是 D3 往上数的半音
  const CH = [[0, 7, 12, 16], [-3, 4, 9, 12], [-7, 0, 5, 9], [-5, 2, 7, 11], [0, 7, 12, 16], [-3, 4, 9, 16], [-7, 5, 9, 12], [-5, 2, 7, 14],
    [-7, 0, 5, 9], [-5, 2, 7, 11], [-8, -1, 4, 7], [-3, 4, 9, 12], [-7, 0, 5, 12], [-5, 2, 7, 11], [0, 7, 12, 16], [-5, 2, 7, 11]];
  const LEAD = [[0, 24, 1.5], [1.5, 26, .5], [2, 28, 2], [4, 24, 1], [5, 21, 3], [8, 19, 1.5], [9.5, 21, .5], [10, 24, 2], [12, 26, 3.5], [16, 28, 1.5], [17.5, 31, .5], [18, 28, 1], [19, 26, 1], [20, 24, 1.5], [21.5, 21, 2.5], [24, 19, 1], [25, 21, 1], [26, 24, 1.5], [27.5, 23, .5], [28, 21, 3.5],
    [32, 29, 2], [34, 28, 1], [35, 26, 1], [36, 28, 3], [40, 28, 1.5], [41.5, 26, .5], [42, 23, 2], [44, 21, 3.5], [48, 24, 1], [49, 21, 1], [50, 29, 2], [52, 28, 1.5], [53.5, 26, 2.5], [56, 28, 1], [57, 26, 1], [58, 24, 2], [60, 26, 3.5]];
  const HUM = [[0, 12, 4], [4, 16, 4], [8, 12, 4], [12, 14, 4], [16, 16, 4], [20, 19, 4], [24, 17, 4], [28, 14, 4], [32, 17, 4], [36, 19, 4], [40, 16, 4], [44, 12, 4], [48, 17, 4], [52, 14, 4], [56, 16, 4], [60, 14, 4]];
  SN.str = n => [hz(n), n + 40];
  const hz = n => 146.83 * Math.pow(2, n / 12);

  class Audio {
    constructor() { this.on = false; this.vol = .8; this.mus = .7; this.layers = { pluck: 0, lead: 0, pad: 0, hum: 0 }; this.beat = 0; this.duck = 1; this.sources = []; }
    // ctx 只在测试时给：离线渲染一段来量响度和频谱
    start(ctx) {
      if (this.on) { if (this.c.state === 'suspended') this.c.resume(); return; } const AC = g.AudioContext || g.webkitAudioContext; if (!AC && !ctx) return; let c; try { c = this.c = ctx || new AC({ latencyHint: .03 }); } catch (e) { return; } this.on = true; this.test = !!ctx; this.jobs = []; this.wait = new Map(); this.wn = 0; this.wk = ctx ? null : SN.worker(); if (this.wk) { this.wk.onmessage = e => { const [i, q] = e.data, o = this.wait.get(i); this.wait.delete(i); if (o) o.f(q); }; this.wk.onerror = () => { this.wk = null; for (const o of this.wait.values()) this.job(() => o.f(SN.calc(o.k, o.a, c.sampleRate))); this.wait.clear(); this.work(); }; } const G = (v, to) => { const n = c.createGain(); n.gain.value = v; if (to) n.connect(to); return n; }, F = (type, f, q, to) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; }; this.G = G; this.F = F; const sr = c.sampleRate;
      // 总线：切掉听不见的超低频 → 轻轻压一下 → 限幅，永远不破音 → 音量
      this.master = G(this.vol, c.destination); const lim = c.createDynamicsCompressor(), cp = c.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 3; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .09; cp.threshold.value = -22; cp.knee.value = 20; cp.ratio.value = 2.2; cp.attack.value = .014; cp.release.value = .30; const bus = F('highpass', 30, .7, cp); cp.connect(lim); lim.connect(this.master);
      this.world = G(1, bus); this.worldLP = F('lowpass', 20000, .5, this.world); this.sfx = G(1, this.worldLP); this.music = G(this.mus, bus); this.ui = G(.7, bus);
      const verb = (len, t60, dark, taps, pre, to) => { const n = c.createConvolver(); this.calc('space', [len, t60, dark, taps, pre], q => { const b = c.createBuffer(2, q[0].length, sr); b.copyToChannel(q[0], 0); b.copyToChannel(q[1], 1); n.buffer = b; }); n.connect(to); return n; };
      const ready = {}, nb = (name, sec, f) => { const n = sr * sec | 0, b = c.createBuffer(1, n, sr); f(b.getChannelData(0), n); return (this[name] = b); };
      nb('white', 3, (d, n) => { for (let i = 0; i < n; i++) d[i] = R() * 2 - 1; }); nb('pink', 4, (d, n) => { let a = 0, b = 0, e = 0; for (let i = 0; i < n; i++) { const w = R() * 2 - 1; a = .997 * a + .03 * w; b = .963 * b + .08 * w; e = .57 * e + .3 * w; d[i] = (a + b + e) * .8; } }); nb('brown', 4, (d, n) => { let a = 0; for (let i = 0; i < n; i++) { a = (a + (R() * 2 - 1) * .05) * .996; d[i] = a * 2.4; } });
      // 一条循环的素材：先接好滤波和音量，素材算完再放上去
      const tex = (name, to, f, type) => { const o = {}, v = G(0, to), b = F(type || 'lowpass', f || 20000, .5, v); o.g = v.gain; o.f = b.frequency; o.rate = 1; o.to = b; this.calc('tex', [name], d => { let q = ready[name]; if (!q) { q = ready[name] = c.createBuffer(2, d[0].length, sr); q.copyToChannel(d[0], 0); q.copyToChannel(d[1], 1); } const s = o.s = c.createBufferSource(); s.buffer = q; s.loop = true; s.playbackRate.value = o.rate; s.connect(b); s.start(0, this.test ? 0 : R() * q.duration); }); return o; }; this.tex = tex;
      const noise = (buf, type, f, q, to) => { const s = c.createBufferSource(), v = G(0, to), b = F(type, f, q, v); s.buffer = buf; s.loop = true; s.connect(b); s.start(0, R() * 2); return { s, g: v.gain, f: b.frequency }; };
      // 脚下的声音走一条总线：旁边有冰壁或岩壁时带回声，山谷里也有一点点余响
      this.wall = verb(.55, .42, .30, [[.046, .9], [.083, .65], [.13, .45], [.21, .25]], .03, this.worldLP); this.foot = G(1, this.sfx); this.wallG = G(0, this.wall); this.foot.connect(this.wallG); const sk = this.skiPan = c.createStereoPanner(); sk.connect(this.foot);
      // 双耳的风：左右各一路，各有各的开合
      const ear = p => { const n = c.createStereoPanner(); n.pan.value = p; n.connect(this.sfx); return n; }, sides = name => { const sp = c.createChannelSplitter(2), o = [-1, 1].map((e, i) => { const v = G(0, ear(e * .88)), b = F('lowpass', 900, .5, v); sp.connect(b, i); return { g: v.gain, f: b.frequency }; }), t = tex(name, sp); this.job(() => { t.g.value = 1; }); o.t = t; return o; };
      const wd = sides('wind'), wh = sides('whis');
      this.n = { wl: wd[0], wr: wd[1], wt: wd.t, wl2: wh[0], wr2: wh[1], howl: noise(this.pink, 'bandpass', 620, 11, this.sfx), howl2: noise(this.pink, 'bandpass', 930, 14, this.sfx),
        glide: tex('glide', sk, 5000), chat: tex('chat', sk, 2400), powder: tex('powder', sk, 2600), crust: tex('crust', sk, 9000), rip: tex('rip', sk, 5000), ice: tex('ice', sk, 9000), rub: tex('rub', sk, 9000), grav: tex('grav', sk, 9000), cloth: tex('cloth', this.sfx, 2600), roar: tex('roar', this.sfx, 400), drift: tex('drift', this.sfx, 12000), fire: tex('fire', this.sfx, 9000), hiss: noise(this.pink, 'bandpass', 900, .4, this.sfx), ring: this.osc(3140, 'sine', this.sfx), ring2: this.osc(4710, 'sine', this.sfx), static: noise(this.white, 'bandpass', 1700, .8, this.ui) };
      this.valley = verb(3.8, 3.0, .10, [[.62, .5], [1.15, .34], [1.9, .22]], .09, this.worldLP); this.foot.connect(G(.014, this.valley));   // 脚下的声音几乎不进山谷的余响，否则糊成一片
      this.room = verb(.9, .7, .25, [[.012, .6], [.023, .5]], .006, this.worldLP); this.musVerb = verb(3.2, 2.7, .13, [[.019, .5], [.034, .4], [.057, .3]], .022, G(.26, this.music));   // 火堆边是空旷的雪地，没有洞里那种回声
      this.strings = {}; this.hits = {}; this.nextT = c.currentTime + .2; this.beat = 0; this.lastNoteT = 0; this.sf = [0, 0, 0, 0, 0]; this.wallK = 0; this.wallT = 0;
      for (const n of new Set([].concat(...CH, ...LEAD.map(q => q[1])))) if (n < 13) this.calc('pluck', SN.str(n), q => this.string(n, q));
      if (this.wk) for (const n of Object.keys(SN.HIT)) for (let i = 0; i < 3; i++) this.calc('hit', [n, i], q => { const b = c.createBuffer(1, q[0].length, sr); b.copyToChannel(q[0], 0); this.hits[n + i] = b; }); this.work();
    }
    // 素材都交给后台线程算，算好了再接上；开不了后台线程时才排队在这里慢慢算，每次占十来毫秒
    calc(k, a, f) { if (this.wk) { const i = ++this.wn; this.wait.set(i, { k, a, f }); this.wk.postMessage([i, k, a, this.c.sampleRate]); } else this.job(() => f(SN.calc(k, a, this.c.sampleRate))); }
    // 配乐要提前多久排好：画面越卡，隔越久才轮到这里一次，就得排得越早，不然会断
    ahead() { const n = this.c.currentTime, d = n - (this.aT === undefined ? n : this.aT); this.aT = n; if (d < 5) this.gap = Math.max((this.gap || 0) * .985, d); return clamp(.2 + (this.gap || 0) * 1.7, .35, 1.3); }
    job(f) { this.jobs.push(f); }
    work() { if (this.test) { while (this.jobs.length) this.jobs.shift()(); return; } const go = () => { const t = performance.now(); while (this.jobs.length && performance.now() - t < 9) this.jobs.shift()(); if (this.jobs.length) setTimeout(go, 16); }; setTimeout(go, 0); }
    hit(name, v, to, t, rate, lp) { const c = this.c, k = name + (R() * 3 | 0), T = t || c.currentTime; let b = this.hits[k]; if (!b) { const d = SN.HIT[name](c.sampleRate, k.charCodeAt(k.length - 1) - 48); b = this.hits[k] = c.createBuffer(1, d.length, c.sampleRate); b.copyToChannel(d, 0); } const s = c.createBufferSource(), a = this.G(v, to || this.sfx); s.buffer = b; s.playbackRate.value = (rate || 1) * (.95 + R() * .10); s.connect(lp ? this.F('lowpass', lp, .5, a) : a); s.start(T); }
    osc(f, type, to) { const c = this.c, o = c.createOscillator(), v = this.G(0, to); o.type = type; o.frequency.value = f; o.connect(v); o.start(); return { s: o, g: v.gain, f: o.frequency }; }
    volume(v, m) { this.vol = v; this.mus = m; if (!this.on) return; const t = this.c.currentTime; this.master.gain.setTargetAtTime(v, t, .05); this.music.gain.setTargetAtTime(m, t, .05); }
    to(p, v, k) { p.setTargetAtTime(Number.isFinite(v) ? v : 0, this.c.currentTime, k || .06); }
    // ---------- 单发音效 ----------
    env(v, a, d, to, t) { const c = this.c, n = this.G(0, to), T = t || c.currentTime; n.gain.setValueAtTime(0, T); n.gain.linearRampToValueAtTime(v, T + a); n.gain.exponentialRampToValueAtTime(.0004, T + a + d); return n; }
    noise(buf, type, f, q, v, a, d, to, t, f1) { const c = this.c, T = t || c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(); s.buffer = buf; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, T); if (f1) b.frequency.exponentialRampToValueAtTime(f1, T + a + d); b.Q.value = q; s.connect(b); b.connect(this.env(v, a, d, to || this.sfx, T)); s.start(T, R() * 2); s.stop(T + a + d + .05); }
    tone(f, type, v, a, d, to, t, f1) { const c = this.c, T = t || c.currentTime, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, T); if (f1) o.frequency.exponentialRampToValueAtTime(f1, T + a + d); o.connect(this.env(v, a, d, to || this.sfx, T)); o.start(T); o.stop(T + a + d + .05); }
    // 头部听感定位：rel 是相对镜头的向量
    place(rel, ref, wet) { const c = this.c, p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref || 6; p.rolloffFactor = 1; p.maxDistance = 20000; p.positionX ? (p.positionX.value = rel[0], p.positionY.value = rel[1], p.positionZ.value = rel[2]) : p.setPosition(...rel); p.connect(this.sfx); if (wet) p.connect(this.G(wet, this.valley)); setTimeout(() => { try { p.disconnect(); } catch (e) { /* 已断开 */ } }, 9000); return p; }
    ears(yaw, pitch) { if (!this.on) return; const l = this.c.listener, f = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], u = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)]; if (l.forwardX) { l.forwardX.value = f[0]; l.forwardY.value = f[1]; l.forwardZ.value = f[2]; l.upX.value = u[0]; l.upY.value = u[1]; l.upZ.value = u[2]; } else l.setOrientation(...f, ...u); }
    play(name, k, rel) {
      if (!this.on) return; const c = this.c, t = c.currentTime, W = this.white, P = this.pink, B = this.brown; k = k === undefined ? 1 : k; const to = rel ? this.place(rel, 8, .5) : this.sfx;
      switch (name) {
        case 'breath': { const m = this.F('lowpass', 2600 + 1800 * k, .6, to); this.hit('inhale', .045 + .075 * k, m, t, 1 + .30 * k); this.hit('exhale', .06 + .095 * k, m, t + .80 - .26 * k, 1 + .22 * k); break; }
        case 'heart': for (const [d, v] of [[0, .62], [.20, .42]]) { this.hit('thud', v * k, to, t + d, .62, 150); this.tone(52, 'sine', v * .20 * k, .014, .13, to, t + d, 40); } break;
        case 'plant': { const f = rel ? to : this.foot, ic = this.sf[4]; this.hit('pole', .16 + .10 * ic, f, t, 1 + .15 * ic); this.hit('crunch', .10, f, t + .012, 1.3); break; }
        case 'push': this.hit('crunch', .22, this.foot, t, .8, 3600); this.hit('scuff', .13, this.foot, t + .02, .8 + R() * .3); break;
        case 'scoot': this.hit('crunch', .16, this.foot, t, .7 + R() * .2, 3200); this.hit('scuff', .18, this.foot, t + .01, .62 + R() * .2); break;   // 单板起步：屁股一送，板往前蹭
        case 'switch': this.hit('scuff', .24, this.foot, t, .8); this.hit('crunch', .18, this.foot, t + .03, .9); break;
        case 'airbag': this.hit('thud', .9, to, t, 1.4); this.noise(W, 'highpass', 1800, .6, .42, .002, .09, to, t); this.noise(P, 'bandpass', 900, .6, .55, .02, 1.5, to, t + .02, 2600); this.noise(W, 'bandpass', 3800, .8, .20, .05, 1.7, to, t + .05, 1500); for (let i = 0; i < 5; i++) this.hit('whump', .22 * (1 - i * .15), to, t + .10 + i * .13, 1.5 + i * .12); break;
        case 'land': { const [pw, cr, rb, gv, ic] = this.sf, F = this.foot, hard = sat(cr + rb + gv + ic * 1.2); this.hit('thud', .30 + .70 * k, F, t, lerp(1.05, .82, k)); this.hit('whump', (.14 + .50 * k) * (1 - .45 * hard), F, t + .004, lerp(1.15, .85, k), lerp(5200, 1900, pw)); if (cr > .1) this.hit('crunch', .55 * k * cr, F, t + .006, .9); if (ic + rb > .1) { this.hit('shard', .34 * k * sat(ic + rb), F, t + .02); this.hit('knock', .30 * k * ic, F, t, 1.4); } if (gv > .1) for (let i = 0; i < 4; i++) this.hit('knock', .30 * k * gv * R(), F, t + R() * .12, 1.5 + R()); this.hit('clack', .10 + .16 * k, F, t + .010 + R() * .012); this.hit('clack', .10 * k, F, t + .07 + R() * .05, 1.15); this.hit('scuff', .26 * k, F, t + .03, .75 + R() * .2); break; }
        case 'bump': this.hit('thud', .22 * k, this.foot, t, 1.3); this.hit('clack', .07 * k, this.foot, t + .006); this.hit('crunch', .14 * k, this.foot, t, 1.1); break;
        case 'pop': this.hit('whump', .20, this.foot, t, 1.5); this.hit('scuff', .16, this.foot, t, 1.1); break;
        case 'rope': this.hit('metal', .22 * k, to, t, .8); this.hit('clack', .20 * k, to, t + .02); this.hit('thud', .5 * k, to, t + .05, 1.1); this.hit('scuff', .30 * k, this.foot, t + .08, .6); this.hit('crunch', .3 * k, this.foot, t + .2); break;   // 安全绳一紧
        case 'crash': for (let i = 0, T = t; i < 7; i++) { const e = Math.exp(-i * .30); this.hit('thud', .70 * e, this.foot, T, .8 + R() * .3); this.hit('whump', .50 * e, this.foot, T, .8 + R() * .4); if (i < 5) this.hit('clack', .26 * e, this.foot, T + .02 + R() * .05, .8 + R() * .5); if (i === 1) this.hit('pole', .20, this.foot, T + .06, .7); T += .13 + R() * .14; } for (let i = 0; i < 5; i++) this.hit('scuff', .30 * (1 - i * .15), this.foot, t + .05 + i * (.16 + R() * .08), .5 + R() * .4); break;
        case 'fall': this.noise(P, 'bandpass', 700, .7, .4, .2, 1.8, to, t, 160); break;
        case 'crack': this.hit('shard', .55 * k, to, t, .8); this.hit('knock', .8 * k, to, t, .8); this.noise(W, 'highpass', 1500, .6, .40 * k, .001, .05, to, t); for (let i = 0; i < 3; i++) this.noise(P, 'bandpass', 900 - i * 180, 1.2, .5 * k * Math.exp(-i * .6), .002, .09, to, t + .03 + i * (.05 + R() * .07), 240); this.noise(B, 'lowpass', 300, .5, 1.1 * k, .02, 1.6, to, t + .03, 60); break;
        case 'boom': this.noise(B, 'lowpass', 170, .5, 1.5 * k, .10, 3.6, to, t, 45); this.noise(P, 'lowpass', 620, .5, .22 * k, .20, 2.6, to, t + .1, 130); for (let i = 0; i < 9; i++) this.hit('thud', .55 * k * R(), to, t + .1 + R() * 2.4, .45 + R() * .3); break;
        case 'creak': this.noise(P, 'bandpass', 360, 9, .42 * k, .05, .8, to, t, 190); for (let i = 0; i < 9; i++) this.hit('knock', .12 * k * R(), to, t + i * .06 + R() * .04, 2.2 + R() * 1.2); this.tone(1300 + R() * 900, 'sine', .012 * k, .002, .8, to, t + .1, 340); break;
        case 'thump': this.hit('thud', .95 * k, to, t, .7); this.hit('whump', .55 * k, to, t, .7); this.hit('shard', .14 * k, to, t + .03); break;
        case 'thud': this.noise(B, 'lowpass', 260, .5, 1.5 * k, .03, 2.4, to, t, 50); this.noise(P, 'bandpass', 620, .5, .30 * k, .08, 1.7, to, t, 220); for (let i = 0; i < 8; i++) this.hit('thud', .5 * k * R(), to, t + R() * 1.5, .5 + R() * .4); break;
        case 'thunder': this.noise(B, 'lowpass', 220, .4, 1.6 * k, .12, 4.4, to, t, 45); for (let i = 0; i < 5; i++) this.noise(B, 'lowpass', 420, .4, .8 * k * R(), .03, .9, to, t + .2 + i * .42 + R() * .3, 80); break;
        case 'chime': [12, 19, 24].forEach((n, i) => this.pluck(n, .17 * k, t + i * .06, to)); break;
        case 'gate': this.pluck(12 + [0, 2, 4, 7, 9][(this.gateN = (this.gateN || 0) + 1) % 5], .13, t, this.sfx); this.noise(P, 'bandpass', 1400, .8, .07, .03, .12, this.sfx, t, 500); break;
        case 'pick': this.hit('scuff', .14, to, t, 1.5); this.hit('clack', .10, to, t + .05); this.pluck(12, .10, t + .07, this.sfx); break;
        case 'o2': this.noise(W, 'bandpass', 4200, .8, .16, .02, .7, to, t, 2600); this.hit('clack', .06, to, t + .01, 1.3); break;
        case 'metal': this.hit('metal', .30 * k, to, t); this.hit('clack', .10 * k, to, t); break;
        case 'relic': [0, 7, 14, 19].forEach((n, i) => this.pluck(n + 12, .22, t + i * .16, this.sfx)); break;
        case 'sight': [12, 19, 24, 31].forEach((n, i) => { this.pluck(n, .20 - i * .02, t + i * .13, i ? this.sfx : to); }); break;
        case 'look': this.pluck(19, .15, t, to); this.pluck(24, .12, t + .16, to); break;
        case 'medal': [0, 4, 7, 12, 16].slice(0, 2 + k).forEach((n, i) => this.pluck(n + 12, .26, t + i * .14, this.sfx)); break;
        case 'tick': this.noise(P, 'bandpass', 2300, .6, .075, .001, .016, this.ui, t); break;   // 短促的纯音就是一滴水，提示音一律用弦或噪声
        case 'ok': this.pluck(12, .14, t, this.ui); this.pluck(19, .10, t + .07, this.ui); break;
        case 'no': this.pluck(-5, .12, t, this.ui); break;
        case 'honk': for (let i = 0; i < 2 + (R() * 2 | 0); i++) { const T = t + i * .34 + R() * .1, f = 330 + R() * 70; this.tone(f, 'sawtooth', .10 * k, .02, .13, to, T, f * 1.5); this.tone(f * 2.02, 'square', .02 * k, .02, .12, to, T, f * 2.8); } break;
        case 'chough': for (let i = 0; i < 2; i++) this.tone(2900 + R() * 400, 'triangle', .06 * k, .01, .22, to, t + i * .3, 1500); break;
        case 'bark': for (let i = 0, T = t; i < 1 + (R() * 2 | 0); i++) { const lp = this.F('peaking', 820, 1.6, to); lp.gain.value = 9; const l2 = this.F('lowpass', 2600, .7, lp); this.tone(250, 'sawtooth', .13 * k, .010, .09, l2, T, 400); this.tone(395, 'sawtooth', .16 * k, .006, .12, l2, T + .03, 190); this.noise(P, 'bandpass', 1050, 1.1, .26 * k, .006, .11, to, T + .01, 560); T += .24 + R() * .08; } break;
        case 'bell': this.hit('bell', .16 * k, to, t, 1 + R() * .02); break;
        case 'whistle': this.tone(3600, 'sine', .05 * k, .02, .16, to, t, 2900); break;
        case 'growl': this.noise(B, 'bandpass', 95, 2.5, 2.2 * k, .25, 1.3, to, t, 70); break;
        case 'zap': for (let i = 0; i < 5; i++) this.noise(W, 'highpass', 5000, .6, .05 * k, .001, .02, to, t + R() * .35); break;
        case 'spoon': this.hit('tin', .10, to, t, .92 + R() * .2); this.hit('bowl', .07, to, t + .01, 1.1); break;
        case 'slurp': this.hit('lap', .17, to, t, .92 + R() * .16); this.noise(P, 'bandpass', 420, 2, .05, .02, .12, to, t + .42, 260); break;
        case 'bite': this.hit('crunch', .24, to, t, 1.5, 4200); for (let i = 0; i < 4; i++) this.hit('crunch', .10 * R(), to, t + .05 + i * .035, 2.1, 5200); this.noise(P, 'lowpass', 600, .6, .10, .01, .12, to, t); break;
        case 'bowl': this.hit('bowl', .24 * k, to, t); this.noise(P, 'lowpass', 480, .8, .10 * k, .002, .07, to, t); break;
        case 'blow': this.noise(P, 'bandpass', 760, .8, .30 * k, .10, .9, to, t, 1250); this.noise(W, 'bandpass', 2600, .7, .05 * k, .12, .8, to, t); break;
        case 'chew': this.noise(P, 'lowpass', 520 + R() * 260, .9, .15 * k, .018, .10, to, t, 260); this.noise(W, 'bandpass', 1500 + R() * 700, 2.2, .035 * k, .006, .05, to, t + .03); this.noise(P, 'bandpass', 420, 2, .10 * k, .02, .07, to, t + .19, 700); break;
        case 'gulp': this.tone(150, 'sine', .11 * k, .018, .10, to, t, 82); this.tone(96, 'sine', .09 * k, .012, .13, to, t + .10, 170); this.noise(P, 'lowpass', 420, 1, .07 * k, .01, .08, to, t + .08); break;
        case 'ahh': this.noise(P, 'bandpass', 900, 1.1, .20 * k, .12, 1.1, to, t, 430); this.noise(P, 'bandpass', 1900, 1.4, .05 * k, .10, .8, to, t, 900); this.vox(118, .030 * k, t + .02, .7, to, 900); break;
        case 'hot': this.noise(W, 'bandpass', 3400, 1.2, .20 * k, .02, .30, to, t, 2300); for (let i = 0; i < 3; i++) this.noise(P, 'bandpass', 1300, 1, .16 * k, .03, .13, to, t + .42 + i * .24, 800); break;
        case 'tear': for (let i = 0; i < 9; i++) this.noise(W, 'bandpass', 1300 + R() * 1500, 1.6, .06 * k * (.5 + R()), .003, .035, to, t + i * .055 + R() * .03); this.noise(P, 'lowpass', 600, .6, .10 * k, .05, .4, to, t, 300); break;
        case 'pour': this.noise(P, 'bandpass', 700, 2.2, .20, .1, 1.3, to, t, 1500); break;
        case 'zip': this.noise(W, 'bandpass', 2300, 3, .10, .02, .35, to, t, 5200); break;
        case 'step': this.hit('crunch', .20 * k, to, t, .85 + R() * .2, 4200); this.hit('whump', .10 * k, to, t, 1.3); break;
        default:
      }
    }
    // 听不清的人声：声带的锯齿波加一点气声，过三个共鸣峰，元音说着说着就变
    vox(f, v, t, d, to, band) { const c = this.c, o = c.createOscillator(), n = this.env(v * 1.25, .025, d, to, t), V = [[300, 870, 2240], [530, 1840, 2480], [660, 1100, 2600], [440, 1020, 2240], [390, 1990, 2550]], a = V[R() * 5 | 0], b = V[R() * 5 | 0]; o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * (.90 + R() * .22), t + d * .45); o.frequency.linearRampToValueAtTime(f * (.80 + R() * .16), t + d); const src = this.F('lowpass', 1500, .4), br = c.createBufferSource(), bg = this.G(.10, src); o.connect(src); br.buffer = this.pink; br.loop = true; br.connect(bg); a.forEach((x, i) => { const p = this.F('bandpass', i === 1 && band ? band : x, 5 + i * 2, this.G([1, .6, .22][i], n)); p.frequency.setValueAtTime(i === 1 && band ? band : x, t); p.frequency.linearRampToValueAtTime(i === 1 && band ? band * .9 : b[i], t + d * .7); src.connect(p); }); br.start(t, R() * 2); br.stop(t + d + .1); o.start(t); o.stop(t + d + .1); }
    // ---------- 琴：双弦，每个音只算一次 ----------
    string(n, d) { if (this.strings[n]) return this.strings[n]; const c = this.c, q = d || SN.pluck(c.sampleRate, ...SN.str(n)), b = c.createBuffer(2, q[0].length, c.sampleRate); b.copyToChannel(q[0], 0); b.copyToChannel(q[1], 1); return (this.strings[n] = b); }
    // 弹得重就亮一些，轻就闷；高音直接用低八度的弦快放
    pluck(n, v, t, to, bright) { const c = this.c, s = c.createBufferSource(), a = this.G(v * 1.15, to || this.mBus), k = n > 12 ? Math.ceil((n - 12) / 12) : 0; s.buffer = this.string(n - 12 * k); s.playbackRate.value = Math.pow(2, k) * (1 + (R() - .5) * .002); s.connect(this.F('lowpass', (bright || 3400) * (.55 + 2.2 * Math.min(.4, v)), .5, a)); s.start(t || c.currentTime); }
    // 音乐总线：远处的琴用 HRTF 定位并闷掉高频，火边的直接放
    setMusic(mode, rel) {
      if (!this.on) return; const c = this.c; if (!this.mBus) { this.mBus = this.G(1); this.mLP = c.createBiquadFilter(); this.mLP.type = 'lowpass'; this.mPan = c.createPanner(); this.mPan.panningModel = 'HRTF'; this.mPan.distanceModel = 'linear'; this.mPan.rolloffFactor = 0; this.mBus.connect(this.mLP); this.mLP.connect(this.mPan); this.mPan.connect(this.music); this.mLP.connect(this.musVerb); }
      const far = mode === 'far'; this.to(this.mLP.frequency, far ? 900 : 9000, .6); this.mFar = far; if (far && rel) { const l = Math.hypot(...rel) || 1, k = this.mPan; if (k.positionX) { k.positionX.value = rel[0] / l * 4; k.positionY.value = rel[1] / l * 4; k.positionZ.value = rel[2] / l * 4; } } else if (this.mPan.positionX) { this.mPan.positionX.value = 0; this.mPan.positionY.value = 0; this.mPan.positionZ.value = -.01; }
    }
    tune(want, bpm) { // want: 各层音量 0..1；全 0 就不排音符
      if (!this.on || !this.mBus) return; const c = this.c, L = this.layers; for (const k in L) L[k] += ((want[k] || 0) - L[k]) * .02; const loud = Math.max(L.pluck, L.lead, L.pad, L.hum), sp = 60 / (bpm || 66); if (this.nextT < c.currentTime - .5) this.nextT = c.currentTime + .1;
      const ahead = this.ahead(); while (this.nextT < c.currentTime + ahead) { const t = this.nextT, b = this.beat % 128, bar = Math.floor(b / 8), h = b % 8; if (loud > .015) { const ch = CH[bar], half = b;
          if (L.pluck > .02) { const n = [ch[0], ch[2], ch[1], ch[3], ch[2], ch[1], ch[3], ch[2]][h]; if (h === 0 || R() > .16) this.pluck(n, (h === 0 ? .30 : .17 + R() * .05) * L.pluck, t + R() * .014, this.mBus, 4600 + R() * 1200); if (h === 0) { this.pluck(ch[1], .12 * L.pluck, t + .022, this.mBus, 4200); this.pluck(ch[2], .10 * L.pluck, t + .041, this.mBus, 4200); } this.hit('scuff', .020 * L.pluck, this.mBus, t, 2.1); }
          if (L.lead > .02) for (const [q, n, d] of LEAD) if (Math.abs(q * 2 - half) < .01) this.blow(n, .11 * L.lead, t + R() * .02, d * sp * .95);
          if (L.pad > .02 && h === 0) for (const n of ch.slice(0, 3)) this.pad(n, .030 * L.pad, t, sp * 4.3);
          if (L.hum > .02) for (const [q, n, d] of HUM) if (Math.abs(q * 2 - half) < .01) this.hum(n, .05 * L.hum, t, d * sp); }
        this.beat++; this.nextT += sp / 2 * (h % 2 ? .96 : 1.04); }
    }
    // 竹笛：滑进音里，先有一口气，长音后半才慢慢颤
    blow(n, v, t, d) { const c = this.c, f = hz(n), a = this.G(0, (this.out || this.mBus)), vb = c.createOscillator(), vg = this.G(0), T1 = t + d + .12; vb.frequency.value = 4.7 + R() * .6; vg.gain.setValueAtTime(0, t + Math.min(.3, d * .4)); vg.gain.linearRampToValueAtTime(14, t + Math.min(1.1, d)); vb.connect(vg); for (const [h, w] of [[1, .84], [2, .44], [3, .27], [4, .13], [5, .07], [6, .035]]) { const o = c.createOscillator(); o.frequency.value = f * h; o.detune.setValueAtTime(-18, t); o.detune.setTargetAtTime(0, t, .05); vg.connect(o.detune); o.connect(this.G(w, a)); o.start(t); o.stop(T1); } a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v * .85, t + .07); a.gain.linearRampToValueAtTime(v, t + d * .55); a.gain.linearRampToValueAtTime(v * .7, t + d * .9); a.gain.linearRampToValueAtTime(0, T1 - .01); vb.start(t); vb.stop(T1); this.noise(this.white, 'bandpass', f * 1.5, 1.1, v * .75, .02, .16, (this.out || this.mBus), t); this.noise(this.white, 'bandpass', f * 2.4, .9, v * .42, .10, d, (this.out || this.mBus), t); }
    // 垫底的和弦：左右各一把，亮度像呼吸一样开合
    pad(n, v, t, d) { const c = this.c, f = hz(n), T1 = t + d * 1.3; [-1, 1].forEach(e => { const pn = c.createStereoPanner(), a = this.G(0, pn), lp = this.F('lowpass', 320, .7, a); pn.pan.value = e * .55; pn.connect((this.out || this.mBus)); lp.frequency.setValueAtTime(320, t); lp.frequency.linearRampToValueAtTime(860, t + d * .55); lp.frequency.linearRampToValueAtTime(340, T1); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + d * .45); a.gain.linearRampToValueAtTime(0, T1); for (const [ty, dt, w] of [['sawtooth', e * 5 + 1, .55], ['triangle', -e * 7, .8]]) { const o = c.createOscillator(); o.type = ty; o.frequency.value = f; o.detune.value = dt; o.connect(this.G(w, lp)); o.start(t); o.stop(T1); } }); }
    // 哼唱：两个人闭着嘴一起哼，音不完全齐，从上一个音滑过来
    hum(n, v, t, d) { const c = this.c, f = hz(n - 12), from = this.humF || f; this.humF = f; [-1, 1].forEach(e => { const pn = c.createStereoPanner(), a = this.G(0, pn), o = c.createOscillator(), vb = c.createOscillator(), vg = this.G(0), s = t + (e > 0 ? .03 + R() * .05 : 0), T1 = s + d * 1.1; pn.pan.value = e * .28; pn.connect((this.out || this.mBus)); o.type = 'sawtooth'; o.frequency.setValueAtTime(lerp(f, from, .7), s); o.frequency.setTargetAtTime(f, s, .07); o.detune.value = e * 6; vb.frequency.value = 4.5 + R() * .7; vg.gain.setValueAtTime(0, s); vg.gain.linearRampToValueAtTime(16, s + d * .6); vb.connect(vg); vg.connect(o.detune); const lp = this.F('lowpass', 1150, .5), br = c.createBufferSource(), bg = this.G(.05, lp); br.buffer = this.pink; br.loop = true; br.connect(bg); o.connect(lp); for (const [fr, q, w] of [[285, 3, 1.5], [690, 5, .32], [e > 0 ? 1080 : 940, 6, .14]]) lp.connect(this.F('bandpass', fr, q, this.G(w, a))); a.gain.setValueAtTime(0, s); a.gain.linearRampToValueAtTime(v * .8, s + d * .22); a.gain.linearRampToValueAtTime(v * .62, s + d * .8); a.gain.linearRampToValueAtTime(0, T1); o.start(s); vb.start(s); br.start(s, R() * 2); o.stop(T1 + .02); vb.stop(T1 + .02); br.stop(T1 + .02); }); }
    // ---------- 每帧：滑行中的连续声音 ----------
    // 一条素材的音量、快慢、亮度
    lay(o, v, rate, f) { this.to(o.g, v); if (rate && o.s) this.to(o.s.playbackRate, rate, .10); else if (rate) o.rate = rate; if (f) this.to(o.f, f, .08); }
    ski(dt, st) {
      if (!this.on) return; const s = st.sim, n = this.n, v = s.v, t = this.c.currentTime, on = s.grounded && s.phase === 'run', yaw = st.cy, E = st.E; this.ears(yaw, st.cp);
      // 迎着哪边吹，哪边耳朵就响；越快越低沉有力，镜框边上开始嘶叫
      const gust = 1 + .55 * SKI.noise(t * .5, 3) + .3 * SKI.noise(t * 1.9, 7), w = E.wind * 7 * gust, side = s.wind || 0, ax = s.vx - E.wd[0] * w - Math.cos(s.yaw) * side * 9, az = s.vz - E.wd[1] * w - Math.sin(s.yaw) * side * 9, sp = Math.hypot(ax, az, s.vy), rel = sp > .1 ? (ax * Math.cos(yaw) + az * Math.sin(yaw)) / sp : 0, k = sat(sp / 42), q = Math.pow(k, 1.35), lG = sat(.66 - rel * .60), rG = sat(.66 + rel * .60), air = s.grounded ? 1 : 1.06, tk = 1 - .25 * (s.tuck || 0);
      this.to(n.wl.g, (.05 + 1.05 * q) * lG * air * tk); this.to(n.wr.g, (.05 + 1.05 * q) * rG * air * tk); this.to(n.wl.f, 260 + 2300 * k * (.6 + .8 * lG)); this.to(n.wr.f, 260 + 2300 * k * (.6 + .8 * rG)); if (n.wt.s) this.to(n.wt.s.playbackRate, .78 + .55 * k, .3);
      this.to(n.wl2.g, .62 * q * k * lG * lG * air); this.to(n.wr2.g, .62 * q * k * rG * rG * air); this.to(n.wl2.f, 2200 + 5200 * k); this.to(n.wr2.f, 2200 + 5200 * k);
      const h = sat(E.wind * .55 * gust - .12) * (1 - k * .6); this.to(n.howl.g, h * .9); this.to(n.howl.f, 430 + 260 * SKI.noise(t * .22, 11) + 90 * E.wind); this.to(n.howl2.g, h * .45); this.to(n.howl2.f, 760 + 330 * SKI.noise(t * .31, 15)); this.lay(n.drift, sat(E.wind - .25) * .55 * gust + (s.white || 0) * .8, .9 + .2 * gust);
      // 雪板：五种路面各有各的声音。没踩到的那种不响，混着踩就混着响
      const ice = sat(s.ice), pw = s.pow || 0, cr = s.crust || 0, rb = s.rub || 0, gv = Math.max(s.grav || 0, s.rockHere || 0), F = this.sf; F[0] = pw; F[1] = cr; F[2] = rb; F[3] = gv; F[4] = ice;
      const st1 = sat(Math.abs(s.steer * v) / 11), sl = sat(s.slip * 2.4), pl = s.plow || 0, sn = on ? 1 : 0, sq = Math.pow(sat(v / 30), .75), mv = sn * sat(v / 5), low = sat(v / 24), edge = st1 * .55 + sl * .45 + pl * .9; this.to(this.skiPan.pan, clamp((s.steer >= 0 ? -1 : 1) * st1 * .45, -.6, .6), .1);
      this.lay(n.glide, sn * sq * .38 * (1 - .25 * edge) * (1 - ice * .75) * (1 - pw * .55), .78 + .50 * sq, 3000 + 5200 * sq); this.lay(n.chat, mv * low * (.10 + .30 * low) * (1 - pw * .8) * (.7 + .3 * ice + .5 * edge), .72 + .60 * low, 900 + 1800 * low); this.lay(n.powder, mv * pw * (.05 + .50 * sq) * (1 + 1.1 * edge), .80 + .34 * sq, 1700 + 2300 * sq); this.lay(n.crust, mv * cr * (.07 + .46 * sq) * (1 + .9 * edge), .66 + .62 * low, 4000 + 5200 * sq);
      this.lay(n.rip, sn * sq * edge * .98 * (1 - ice * .8) * (1 - pw * .55), .74 + .50 * sq - .16 * pl, 3600 + 5600 * sq); this.lay(n.ice, sn * ice * sq * (.10 + 1.05 * edge), .70 + .52 * sq + .10 * SKI.noise(t * 5, 2), 5200 + 6000 * sq); this.lay(n.rub, mv * rb * (.10 + .56 * sq) * (1 + .5 * edge), .68 + .50 * low, 4600 + 5400 * sq); this.lay(n.grav, mv * gv * (.16 + .64 * sq) * (1 + .5 * edge), .68 + .50 * low, 4400 + 5000 * sq);
      // 贴着冰壁、岩壁滑，脚下的声音会弹回来
      if ((this.wallT -= dt) < 0 && st.w) { this.wallT = .22; let m = 0; for (const e of [-1, 1]) for (const d of [9, 20]) { const X = s.x + Math.cos(s.yaw) * e * d, Z = s.z + Math.sin(s.yaw) * e * d; m = Math.max(m, sat(((st.w.height(X, Z) - s.y) / d - .45) / 1.1)); } this.wallK = m; } this.to(this.wallG.gain, this.wallK * .55, .25);
      const cl = sat((v - 12) / 26) * (1 - .6 * (s.tuck || 0)); this.lay(n.cloth, cl * .42 * air, .70 + .75 * sat(v / 40), 900 + 2200 * sat(v / 40));
      const a = s.ava ? sat(1.15 - s.lead / 210) : 0; this.to(n.roar.g, a * (.35 + .75 * a) + st.quake * .3, .2); this.to(n.roar.f, 140 + 2600 * a * a, .2); this.to(n.hiss.f, 420 + 700 * a, .2); this.to(n.hiss.g, a * a * a * .55, .2);
      const hy = sat(s.hypoxia); this.to(n.ring.g, hy * .008); this.to(this.worldLP.frequency, s.phase === 'crash' && s.crashT < 1.4 ? 700 : lerp(20000, 2600, hy), .15); this.hb = (this.hb || 0) - dt * (1.0 + .5 * st.effort + .5 * hy); const hk = Math.max(hy, sat(.45 - s.warm) * 1.6, sat((v - 33) / 12) * .5); if (this.hb <= 0) { this.hb = 1; if (hk > .1) this.play('heart', hk); }
      this.to(n.fire.g, 0); this.to(n.static.g, 0);
    }
    calm(wind, fire) { if (!this.on) return; const n = this.n, t = this.c.currentTime, g1 = 1 + .5 * SKI.noise(t * .4, 3); for (const k of ['wl2', 'wr2', 'glide', 'chat', 'powder', 'crust', 'rip', 'ice', 'rub', 'grav', 'cloth', 'roar', 'hiss', 'drift', 'ring', 'ring2', 'static']) this.to(n[k].g, 0, .15); this.to(this.wallG.gain, 0); this.to(n.wl.g, wind * .34 * g1); this.to(n.wr.g, wind * .34 * (2 - g1)); this.to(n.wl.f, 420 + 160 * g1); this.to(n.wr.f, 460 + 120 * g1); if (n.wt.s) this.to(n.wt.s.playbackRate, .74, .4); this.to(n.howl.g, wind * .05 * g1); this.to(n.howl.f, 420 + 160 * SKI.noise(t * .2, 11)); this.to(n.howl2.g, wind * .02); this.lay(n.fire, fire * .62 * (1 + .18 * SKI.noise(t * 2.3, 5))); this.to(this.worldLP.frequency, 20000, .3); }
    hush(k) { if (this.on) this.to(this.world.gain, 1 - k, .12); }
    fade(k) { if (this.on) this.to(this.master.gain, this.vol * k, .25); }
  }
  SKI.Audio = Audio;
})(typeof window !== 'undefined' ? window : globalThis);
