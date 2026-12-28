// 两台电脑直接相连：Link 管连线（没有服务器，双方各发一段代码），Live 把对方每秒二十次的位置变成一个会动的影子。
(function (g) {
  'use strict';
  const SKI = g.SKI, { sat, lerp, clamp, smooth, wrap } = SKI, num = v => typeof v === 'number' && isFinite(v);
  // 公共 STUN 服务器：只回答“从外面看，你的网络地址是什么”，不同网络的两台电脑才找得到对方。比赛内容不经过它们。
  // 用户同意接上的（2026-12-28）。没有中转服务器，所以两边都是严格路由器（公司、校园、部分手机网络）时仍然连不上
  SKI.ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302', 'stun:stun.miwifi.com:3478'] }];
  const NF = 11;   // 一个位置包：[第几局, 秒, x, y, z, 朝向, 翻转, 状态, 速度, 倾斜, 走了多远]

  // 只把连线用得上的几样抄出来，收到以后按固定格式重新拼，对方写不进别的东西
  const slim = d => { const s = d.sdp, m = re => (s.match(re) || [])[1] || '', c = []; for (const q of s.matchAll(/a=candidate:\S+ 1 udp (\d+) (\S+) (\d+) typ (host|srflx)/gi)) c.push([+q[1], q[2], +q[3], q[4] === 'srflx' ? 1 : 0]); return { y: d.type === 'offer' ? 0 : 1, u: m(/a=ice-ufrag:(\S+)/), p: m(/a=ice-pwd:(\S+)/), f: m(/a=fingerprint:sha-256 (\S+)/i).replace(/:/g, ''), c: c.slice(0, 12) }; };
  const full = (o, y) => {
    const er = () => { throw new Error('这段代码读不出来，可能没复制全。'); }; if (!o || typeof o !== 'object') er(); if (o.y !== y) throw new Error(y ? '这是开局的代码，要贴的是朋友回给你的那段。' : '这是回信，要贴的是朋友开局的那段。');
    if (!/^[\w+/]{4,256}$/.test(o.u) || !/^[\w+/]{22,256}$/.test(o.p) || !/^[0-9A-Fa-f]{64}$/.test(o.f) || !Array.isArray(o.c) || o.c.length > 12) er();
    const L = ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', 'a=ice-ufrag:' + o.u, 'a=ice-pwd:' + o.p, 'a=fingerprint:sha-256 ' + o.f.toUpperCase().match(/../g).join(':'), 'a=setup:' + (y ? 'active' : 'actpass'), 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:65536'];
    o.c.forEach((q, i) => { if (!Array.isArray(q) || !num(q[0]) || !/^[\w.:-]{2,80}$/.test(q[1]) || !Number.isInteger(q[2]) || q[2] < 1 || q[2] > 65535) er(); L.push(`a=candidate:${i + 1} 1 udp ${q[0] >>> 0} ${q[1]} ${q[2]} typ ${q[3] ? 'srflx raddr 0.0.0.0 rport 0' : 'host'}`); });
    return { type: y ? 'answer' : 'offer', sdp: L.join('\r\n') + '\r\n' };
  };
  class Link {
    constructor(on) { this.on = on; this.open = false; this.dead = false; if (!g.RTCPeerConnection) throw new Error('这个浏览器不能直接连线，换新版 Edge 或 Chrome。'); const p = this.pc = new g.RTCPeerConnection({ iceServers: SKI.ICE }); p.onconnectionstatechange = () => { if (p.connectionState === 'closed' || (p.connectionState === 'failed' && (this.was || !this.knock))) this.drop(); }; }
    // 代码是手工传的，对方贴回信可能要一两分钟；浏览器自己只等十几秒就放弃。所以没连上之前，每隔几秒重新敲一次对方的门：
    // 换个编号把对方的地址再交给浏览器一遍，它就会接着试，自己路由器上开的口子也不会关掉
    keep(d, min) {
      const C = d.sdp.split('\r\n').filter(l => l.startsWith('a=candidate:')); let n = 0; clearInterval(this.knock); this.knock = setInterval(() => {
        if (this.open || this.dead || ++n > min * 10) { clearInterval(this.knock); this.knock = 0; if (!this.open && !this.dead) this.drop(); return; }
        if (this.pc.iceConnectionState === 'connected' || this.pc.iceConnectionState === 'completed') return;
        for (const c of C) this.pc.addIceCandidate({ candidate: c.slice(2).replace(/^candidate:(\d+) 1 udp (\d+)/, (m, a, b) => `candidate:${+a + n * 16} 1 udp ${Math.max(1, b - n)}`), sdpMid: '0', sdpMLineIndex: 0 }).catch(() => { /* 这一个不行就算了 */ });
      }, 6000); if (this.knock.unref) this.knock.unref();
    }
    wire(c) { if (c.label === 'p') { c.binaryType = 'arraybuffer'; this.p = c; c.onmessage = e => { const q = this.pose(e.data); if (q) this.on.pose(q); }; } else { this.c = c; c.onmessage = e => { if (typeof e.data !== 'string' || e.data.length > 4000) return; let o = null; try { o = JSON.parse(e.data); } catch (x) { return; } if (o && typeof o === 'object' && typeof o.k === 'string') this.on.msg(o); }; c.onclose = () => this.drop(); } const up = () => { if (!this.open && this.c && this.p && this.c.readyState === 'open' && this.p.readyState === 'open') { this.open = this.was = true; clearInterval(this.knock); this.knock = 0; this.on.open(); } }; c.onopen = up; up(); }
    ready() { const p = this.pc; return new Promise(r => { const end = () => { clearTimeout(t); r(); }, t = setTimeout(end, 3000); if (p.iceGatheringState === 'complete') end(); else p.onicegatheringstatechange = () => { if (p.iceGatheringState === 'complete') end(); }; }); }
    async host() { this.wire(this.pc.createDataChannel('c')); this.wire(this.pc.createDataChannel('p', { ordered: false, maxRetransmits: 0 })); await this.pc.setLocalDescription(await this.pc.createOffer()); await this.ready(); return 'EBL1.' + await SKI.wrapText(slim(this.pc.localDescription)); }
    async join(t) { const d = full(await this.read(t), 0); this.pc.ondatachannel = e => { if (e.channel.label === 'c' || e.channel.label === 'p') this.wire(e.channel); }; await this.pc.setRemoteDescription(d); await this.pc.setLocalDescription(await this.pc.createAnswer()); this.keep(d, 10); await this.ready(); return 'EBL1.' + await SKI.wrapText(slim(this.pc.localDescription)); }
    async accept(t) { const d = full(await this.read(t), 1); await this.pc.setRemoteDescription(d); this.keep(d, 1); }
    async read(t) { const m = String(t).slice(0, 20000).replace(/\s+/g, '').match(/EBL1\.([\w-]+)/); if (!m) throw new Error('这不是连线代码。它应该以 EBL1 开头。'); return SKI.openText(m[1], 8000); }
    send(o) { if (this.open && this.c.readyState === 'open') try { this.c.send(JSON.stringify(o)); } catch (e) { /* 断了会另外通知 */ } }
    put(a) { if (this.open && this.p.readyState === 'open' && this.p.bufferedAmount < 4000) try { this.p.send(Float32Array.from(a).buffer); } catch (e) { /* 丢一个包没关系 */ } }
    pose(b) { if (!(b instanceof ArrayBuffer) || b.byteLength !== NF * 4) return null; const a = Array.from(new Float32Array(b)); if (!a.every(num) || Math.abs(a[2]) > 14000 || Math.abs(a[4]) > 14000 || a[3] < 0 || a[3] > 14000 || Math.abs(a[5]) > 1e4 || Math.abs(a[6]) > 1e3 || a[8] < 0 || a[8] > 120 || Math.abs(a[9]) > 1.6) return null; return a; }
    drop() { if (this.dead) return; this.dead = true; clearInterval(this.knock); this.knock = 0; this.open = false; try { this.pc.close(); } catch (e) { /* 已经关了 */ } this.on.drop(); }
    close() { this.on = { msg() { }, pose() { }, open() { }, drop() { } }; this.drop(); }
  }

  // 对方。和 Rival 一样能问“现在在哪儿、什么姿势”，所以画法完全相同
  class Live {
    constructor(w, at, now) { this.w = w; this.now = now; this.B = [{ t: -1, x: at.x, y: w.height(at.x, at.z), z: at.z, h: at.yaw, f: 0, s: 0, v: 0, l: 0, m: 0 }]; this.A = 'a'; this.H = 'h'; this.lag = .12; this.board = false; this.k = 0; this.seen = 0; }
    push(a) { const b = this.B, e = b[b.length - 1], t = a[1]; if (t <= e.t || b.length > 60000) return; b.push({ t, x: a[2], y: a[3], z: a[4], h: e.h + wrap(a[5] - e.h), f: a[6], s: a[7] | 0, v: a[8], l: a[9], m: a[10], a: a[7] & 4 ? 1 : 0 }); this.seen = t; }
    find(t) { const b = this.B; let i = Math.min(this.k, b.length - 2); if (i < 0) return 0; if (b[i].t > t || (b[i + 40] && b[i + 40].t < t)) { let a = 0, c = b.length - 1; while (c - a > 1) { const m = (a + c) >> 1; if (b[m].t <= t) a = m; else c = m; } return a; } while (i < b.length - 2 && b[i + 1].t <= t) i++; return i; }
    // u 和 Rival 一样以五分之一秒为单位
    val(A, u) { const b = this.B, i = this.find(u / 5), p = b[i], q = b[i + 1] || p, k = q === p ? 0 : sat((u / 5 - p.t) / Math.max(1e-3, q.t - p.t)); return lerp(p[A] || 0, q[A] || 0, k); }
    pos(u) {
      const b = this.B, t = u / 5, i = this.find(t), p = b[i], q = b[i + 1] || p, d = Math.max(1e-3, q.t - p.t), k = q === p ? 0 : (t - p.t) / d, e = q === p ? 0 : clamp(k, 0, 1 + .3 / d); let x, z;
      if (Math.hypot(q.x - p.x, q.z - p.z) > 12 + d * 45) { const n = k < .5 ? p : q; x = n.x; z = n.z; } else { const f = Math.min(d, .25) * .5; const c = (a0, a1, h0, h1, s0, s1) => { const K = sat(e), K2 = K * K, K3 = K2 * K; return a0 * (2 * K3 - 3 * K2 + 1) + a1 * (3 * K2 - 2 * K3) + (h0 * (K3 - 2 * K2 + K) + h1 * (K3 - K2)) + (e > 1 ? (e - 1) * d * s1 : 0); }, vx = n => n.vx || 0, vz = n => n.vz || 0; this.slope(i); this.slope(i + 1); x = c(p.x, q.x, vx(p) * f * 2, vx(q) * f * 2, 0, vx(q)); z = c(p.z, q.z, vz(p) * f * 2, vz(q) * f * 2, 0, vz(q)); }
      const h = this.w.height(x, z), air = lerp(p.a || 0, q.a || 0, sat(k)); return [x, air > .02 ? lerp(h, Math.max(h, lerp(p.y, q.y, e)), smooth(0, .5, air)) : h, z];
    }
    slope(i) { const b = this.B, n = b[i]; if (!n || (n.vx !== undefined && n.end !== 1)) return; const p = b[Math.max(0, i - 1)], q = b[Math.min(b.length - 1, i + 1)], d = q.t - p.t; if (d <= 0 || d > .8 || Math.hypot(q.x - p.x, q.z - p.z) > 12 + d * 45) { n.vx = n.vz = 0; } else { n.vx = (q.x - p.x) / d; n.vz = (q.z - p.z) / d; } n.end = i === b.length - 1 ? 1 : 0; }
    get last() { return this.B[this.B.length - 1]; }
    progress() { return this.val('m', (this.now() - this.lag) * 5); }
    at() {
      const t = this.now() - this.lag, u = Math.max(-5, t * 5), k = this.k = this.find(t), V = n => this.val(n, u), st = this.B[k].s, e = this.last, late = t - e.t, v = late > .4 ? 0 : V('v'), lean = V('l'), air = smooth(.15, .8, V('a')), go = smooth(0, .9, t), h0 = this.B[k].f, n = this.B[k + 1], kk = n ? sat((t - this.B[k].t) / Math.max(1e-3, n.t - this.B[k].t)) : 0;
      return { p: this.pos(u), yaw: V('h'), v, lean, crouch: lerp(.12, st & 2 || (v > 15 && Math.abs(lean) < .22) ? 1 : clamp(.30 + Math.abs(lean) * .5, 0, .6) * (v > 1 ? 1 : .25), go), air, flip: air > .2 ? h0 + wrap((n ? n.f : h0) - h0) * kk : 0, fall: st & 1 ? 1 : 0, look: st & 8 ? 1 : (1 - smooth(.1, .8, t)) * .6, over: 0, a: this.seen > 0 || t < 3 ? 1 - .6 * smooth(1, 3, late * (this.seen > 0 ? 1 : 0)) : .4, tau: t, u };
    }
    // 整理成和影子一样的五分之一秒一个点，结算页拿去画对方的轨迹
    track() { const o = [], e = this.last.t; for (let t = 0; t <= e && o.length < 9000; t += .2) { const p = this.pos(t * 5), i = this.find(t); o.push([p[0], p[1], p[2], this.B[i].h, 0, this.B[i].s & 3]); } return o; }
  }
  SKI.Link = Link; SKI.Live = Live; SKI.LIVE_NF = NF;
})(typeof window !== 'undefined' ? window : globalThis);
