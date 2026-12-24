// 地形图：滚轮以鼠标为中心放大，按住拖动。放大后先把旧图拉伸顶着，停手再按当前比例重画一张清楚的，等高线也跟着变密。
(function (g) {
  'use strict';
  const SKI = g.SKI, { clamp, lerp, sat, smooth, toAlt } = SKI, $t = (s, o) => SKI.t(s, o), ZMAX = 9;
  const PEAKS = SKI.PEAKS = [['珠穆朗玛峰', 8849, 0, 0], ['洛子峰', 8516, 776, 2926], ['努子峰', 7861, -3470, 2405], ['普莫里峰', 7161, -9544, -2948], ['章子峰', 7543, -1189, -4023], ['卡拉帕塔', 5545, -9505, -831], ['大本营', 5364, -6860, -1700]];
  // 一行一行地画，画多少由调用的人定，所以能切成小段，不卡
  function* relief(world, v, w, h, img) {
    const D = img.data, q = v.q, [C1, C2] = q > 4.6 ? [500, 100] : q > 1.6 ? [100, 20] : [50, 10], n = w + 1, row = j => { const y = new Float32Array(n), R = world.routes; world.routes = []; if (q > 4.6) for (let i = 0; i < n; i++) y[i] = toAlt(world.base(v.x0 + i * q, v.z0 + j * q)); else for (let i = 0; i < n; i++) y[i] = toAlt(world.height(v.x0 + i * q, v.z0 + j * q)); world.routes = R; return y; };
    let A = row(0), o = 0; for (let j = 0; j < h; j++) {
      const B = row(j + 1); for (let i = 0; i < w; i++, o += 4) {
        const a = A[i], gx = (A[i + 1] - a) / q, gz = (B[i] - a) / q, l = Math.hypot(gx, gz, 1), li = sat((gx * .62 + gz * .50 + .60) / l * .92 + .06), st = Math.hypot(gx, gz), rk = smooth(.95, 1.5, st) * .55 + smooth(5500, 5100, a) * .5, sh = Math.pow(li, 1.25), e = smooth(4800, 8600, a); let r = lerp(9, 196, sh) * lerp(.72, 1.06, e), gg = lerp(17, 212, sh) * lerp(.74, 1.05, e), b = lerp(38, 240, sh) * lerp(.80, 1.02, e); r = lerp(r, r * .50 + 10, rk); gg = lerp(gg, gg * .47 + 10, rk); b = lerp(b, b * .46 + 13, rk);
        const c = s => { const t = a / s, u = Math.abs(t - Math.round(t)) * s / Math.max(st * q, .001); return Math.max(0, 1 - u * 1.15); }, k = Math.max(c(C1) * .50, c(C2) * .20 * smooth(3.2, 1.2, st)); r = lerp(r, 92, k); gg = lerp(gg, 142, k); b = lerp(b, 176, k); D[o] = r * .80; D[o + 1] = gg * .80; D[o + 2] = b * .82; D[o + 3] = 255;
      } A = B; yield j;
    }
  }
  class ReliefMap {
    constructor(box) {
      this.box = box; box.innerHTML = '<canvas class="wide"></canvas><canvas class="fine"></canvas><svg><g class="rt"></g><g class="me"></g><g class="lb"></g><g class="hd"></g><circle class="pin" r="6" style="display:none"/><g class="it"></g></svg>'; this.wide = box.children[0]; this.fine = box.children[1]; this.svg = box.children[2]; this.gR = this.svg.children[0]; this.gM = this.svg.children[1]; this.gL = this.svg.children[2]; this.gH = this.svg.children[3]; this.gP = this.svg.children[4]; this.gI = this.svg.children[5]; this.its = null; this.pts = null; this.edit = null; this.lab = []; this.job = 0;
      box.addEventListener('wheel', e => { e.preventDefault(); const d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1); this.zoom(Math.exp(clamp(-d, -240, 240) * (e.ctrlKey ? .010 : .0024)), e.clientX, e.clientY); }, { passive: false });
      let dr = null, hp = null; box.addEventListener('pointerdown', e => { if (e.button && e.button !== 1) return; const it = e.target.closest && e.target.closest('.it > g'), hd = it || (e.target.closest && e.target.closest('.hd g')); if (hd && this.edit && !e.button) { hp = { i: +hd.dataset.i, it: !!it, x: e.clientX, y: e.clientY, on: false }; this.moved = true; e.preventDefault(); return; } dr = { x: e.clientX, y: e.clientY, on: false }; this.moved = false; if (e.button === 1) e.preventDefault(); });
      addEventListener('pointermove', e => { if (hp) { if (!e.buttons) { up(); return; } if (!hp.on && Math.hypot(e.clientX - hp.x, e.clientY - hp.y) < 3) return; if (!hp.on) { hp.on = true; this.edit.begin(); } this.edit[hp.it ? 'slide' : 'move'](hp.i, ...this.toWorld(e)); return; } if (!dr) return; if (!e.buttons) { up(); return; } if (!dr.on && Math.hypot(e.clientX - dr.x, e.clientY - dr.y) > 5) { dr.on = this.moved = true; box.classList.add('grab'); } if (!dr.on) return; const G = this.goal; G.x0 -= (e.clientX - dr.x) * G.m; G.z0 -= (e.clientY - dr.y) * G.m; dr.x = e.clientX; dr.y = e.clientY; this.hold(G); Object.assign(this.view, { m: G.m, x0: G.x0, z0: G.z0 }); this.place(); this.later(); });
      const up = () => { if (hp && hp.on) this.edit.end(); hp = null; dr = null; box.classList.remove('grab'); }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
      box.addEventListener('click', e => { if (this.moved) { this.moved = false; e.stopImmediatePropagation(); } }, true);
    }
    // 自己画的那条：分段上色，点可以拖
    setLine(L, pts, edit, lay) {
      this.edit = edit || null; this.pts = pts || null; this.its = null; if (!L || !this.base) { this.gM.innerHTML = this.gH.innerHTML = this.gI.innerHTML = ''; return; }
      this.its = lay && L.n > 1 ? lay.map(q => { const i = Math.min(L.n - 1, Math.round(q.s / SKI.LINE_DS)); return [L.x[i], L.z[i]]; }) : []; this.gI.innerHTML = (lay && L.n > 1 ? lay : []).map(q => `<g data-i="${q.i}" class="${q.ok ? '' : 'no'}${q.k === 'av' ? ' av' : ''}"><circle class="ht" r="13"/><circle r="10.5"/><g transform="translate(-8 -8) scale(.8)">${SKI.ITEM_ICON[q.k]}</g></g>`).join(''); const B = this.base, at = i => `${((L.x[i] - B.x0) / B.m).toFixed(2)} ${((L.z[i] - B.z0) / B.m).toFixed(2)}`, path = (a, b) => { let s = 'M' + at(a); for (let i = a + 1; i <= b; i++) s += 'L' + at(i); return s; };
      this.gM.innerHTML = L.n > 1 ? `<path class="cs" vector-effect="non-scaling-stroke" d="${path(0, L.n - 1)}"/>` + L.runs().map(r => `<path class="g${r.k}" vector-effect="non-scaling-stroke" d="${path(r.a, r.b)}"/>`).join('') : '';
      this.gH.innerHTML = pts.map((p, i) => `<g data-i="${i}" class="${i === 0 ? 'a' : i === pts.length - 1 ? 'b' : ''}"><circle class="ht" r="13"/><circle r="${i === 0 || i === pts.length - 1 ? 6 : 4.5}"/></g>`).join('') + '<g class="hv" style="display:none"><circle r="5"/></g>'; this.place();
    }
    hover(x, z) { const h = this.gH.querySelector('.hv'); if (!h) return; this.hv = x === undefined ? null : [x, z]; h.style.display = this.hv ? '' : 'none'; if (this.hv) this.place(); }
    get z() { return this.base ? this.base.m / this.view.m : 1; }
    fit(world, force) {
      const W = innerWidth, H = innerHeight, key = W + 'x' + H + SKI.lang; this.world = world; if (this.key === key && !force) return; const keep = this.base && this.view.m < this.base.m * .99 ? { z: this.z, x: this.view.x0 + this.W / 2 * this.view.m, y: this.view.z0 + this.H / 2 * this.view.m } : null; this.key = key; this.W = W; this.H = H;
      const m = Math.max(9000 / (W * .42), 7300 / (H * .84)); this.base = { m, x0: -2750 - W / 2 * m, z0: -290 - H * .52 * m }; this.view = Object.assign({}, this.base); if (keep) { this.view.m = m / keep.z; this.view.x0 = keep.x - W / 2 * this.view.m; this.view.z0 = keep.y - H / 2 * this.view.m; } this.goal = Object.assign({}, this.view);
      this.svg.setAttribute('width', W); this.svg.setAttribute('height', H); const B = this.base, path = k => { const Q = SKI.getRoute(world, k); let s = ''; for (let i = 0; i < Q.n; i += 3) s += (i ? 'L' : 'M') + ((Q.x[i] - B.x0) / m).toFixed(2) + ' ' + ((Q.z[i] - B.z0) / m).toFixed(2); return s; };
      this.gR.innerHTML = Object.keys(SKI.ROUTES).sort((a, b) => b.length - a.length).map(r => `<path class="r ${r.length > 1 ? 'alt' : ''}" vector-effect="non-scaling-stroke" data-r="${r}" d="${path(r)}"/>`).join('');
      const L = PEAKS.map(([n, a, x, z]) => ({ c: 'pk', n: $t(n), a, x, z })), far = (p, d) => L.every(q => Math.hypot(q.x - p.x, q.z - p.z) > d); for (const k in SKI.PLACES) for (const q of SKI.PLACES[k]) { const p = SKI.getRoute(world, k).point(q.s, 0); if (far(p, 420) && !L.some(o => o.n === q.name)) L.push({ c: 'pl', n: q.name, a: Math.round(q.alt), x: p.x, z: p.z }); } for (const k in SKI.ROUTES) if (k.length > 1) { const Q = SKI.getRoute(world, k), p = Q.point(Q.length * .5, 0); L.push({ c: 'ln', n: SKI.ROUTES[k].name, x: p.x, z: p.z }); }
      this.gL.innerHTML = L.map(q => `<g class="${q.c}">${q.c === 'ln' ? '' : '<circle r="2.4" fill="#e6edf7"/>'}<text x="9" y="${q.a ? -5 : 4}">${q.n}</text>${q.a ? `<text class="a" x="9" y="9">${q.a}</text>` : ''}</g>`).join(''); this.lab = L.map((q, i) => ({ x: q.x, z: q.z, el: this.gL.children[i] }));
      this.wideV = null; this.fine.style.opacity = 1; this.paint(this.fine, this.view, W, H, Math.min(1, 1500 / W), 1); this.place(); this.paint(this.wide, { m, x0: B.x0 - W * .6 * m, z0: B.z0 - H * .6 * m }, W * 2.2, H * 2.2, Math.min(1, 1500 / (W * 2.2)));
    }
    // now=1 当场画完，否则切成每段几毫秒，画完再换上去
    paint(cv, v, W, H, k, now) {
      const w = Math.round(W * k), h = Math.round(H * k), id = cv === this.fine ? ++this.job : 0, img = new ImageData(w, h), at = { m: v.m, x0: v.x0, z0: v.z0, q: v.m / k }, it = relief(this.world, at, w, h, img), done = () => { cv.width = w; cv.height = h; cv.getContext('2d').putImageData(img, 0, 0); cv.style.width = W + 'px'; cv.style.height = H + 'px'; cv._at = at; this.place(); };
      if (now) { while (!it.next().done); done(); return; } const key = this.key, step = () => { if ((id && id !== this.job) || key !== this.key) return; if (!this.box.offsetParent) { setTimeout(step, 200); return; } const t = performance.now(); let r; do r = it.next(); while (!r.done && performance.now() - t < 9); if (r.done) done(); else setTimeout(step, 0); }; setTimeout(step, 0);
    }
    later() { clearTimeout(this.tm); this.job++; this.tm = setTimeout(() => this.paint(this.fine, this.goal, this.W, this.H, Math.min(1, 1500 / this.W)), 110); }
    // 中心不能跑出这一带
    hold(v) { const B = this.base, cx = clamp(v.x0 + this.W / 2 * v.m, B.x0 + this.W * .10 * B.m, B.x0 + this.W * .90 * B.m), X = SKI.LINE_BOX, cz = clamp(v.z0 + this.H / 2 * v.m, Math.min(B.z0 + this.H * .06 * B.m, X[2] + 400), Math.max(B.z0 + this.H * .94 * B.m, X[3] - 400)); v.x0 = cx - this.W / 2 * v.m; v.z0 = cz - this.H / 2 * v.m; }
    zoom(f, x, y) { const G = this.goal, B = this.base, X = G.x0 + x * G.m, Z = G.z0 + y * G.m; G.m = clamp(G.m / f, B.m / ZMAX, B.m); G.x0 = X - x * G.m; G.z0 = Z - y * G.m; if (G.m > B.m * .999) Object.assign(G, B); this.hold(G); this.run(); }
    // 把整条线放到两边面板中间
    frame(L) { const B = this.base, G = this.goal; if (!B || !L || L.n < 2) return; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < L.n; i += 4) { a = Math.min(a, L.x[i]); b = Math.max(b, L.x[i]); c = Math.min(c, L.z[i]); d = Math.max(d, L.z[i]); } G.m = clamp(Math.max((b - a) / (this.W * .30), (d - c) / (this.H * .62)), B.m / ZMAX, B.m); G.x0 = (a + b) / 2 - this.W * .485 * G.m; G.z0 = (c + d) / 2 - this.H * .52 * G.m; this.hold(G); this.run(); }
    reset() { Object.assign(this.goal, this.base); this.run(); }
    // 放大以后点了左边的地名：那个地方不在中间就移过去
    focus(x, z) { const G = this.goal; if (!G || G.m > this.base.m * .99) return; const u = (x - G.x0) / G.m / this.W, v = (z - G.z0) / G.m / this.H; if (u > .34 && u < .68 && v > .14 && v < .86) return; G.x0 = x - this.W * .5 * G.m; G.z0 = z - this.H * .5 * G.m; this.hold(G); this.run(); }
    // 选了一关：线路跑到图外或被两边的字挡住，就把图移过去；看别的关时再移回来
    reveal(keys) {
      const B = this.base, G = this.goal; if (!B) return; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const k of keys) { const Q = SKI.getRoute(this.world, k); for (let i = 0; i < Q.n; i += 8) { a = Math.min(a, Q.x[i]); b = Math.max(b, Q.x[i]); c = Math.min(c, Q.z[i]); d = Math.max(d, Q.z[i]); } }
      const x = (a + b) / 2, z = (c + d) / 2; if (G.m < B.m * .99) { this.focus(x, z); return; } const u = v => (v - B.x0) / B.m / this.W, v = q => (q - B.z0) / B.m / this.H, ok = v(c) > .06 && v(d) < .94 && u(a) > .22 && u(b) < .70; if (ok && !this.moved0) return; this.moved0 = !ok; Object.assign(G, B); if (!ok) { G.x0 = u(a) > .22 && u(b) < .70 ? B.x0 : x - this.W * .47 * G.m; G.z0 = z - this.H * .5 * G.m; this.hold(G); } this.run();
    }
    run() { this.later(); if (this.an) return; let last = performance.now(); const f = t => { const V = this.view, G = this.goal, k = 1 - Math.exp(-Math.min(.05, Math.max(.001, (t - last) / 1000)) * 13); last = t; const m = V.m * Math.pow(G.m / V.m, k), u = Math.abs(G.m - V.m) > 1e-9 ? (m - V.m) / (G.m - V.m) : k; V.x0 += (G.x0 - V.x0) * u; V.z0 += (G.z0 - V.z0) * u; V.m = m; const far = Math.abs(Math.log(G.m / V.m)) > .0015 || Math.hypot(G.x0 - V.x0, G.z0 - V.z0) / V.m > .4; if (!far) Object.assign(V, G); this.place(); this.an = far ? requestAnimationFrame(f) : 0; }; this.an = requestAnimationFrame(f); }
    place() {
      const V = this.view, B = this.base, on = c => { const a = c._at; if (a) c.style.transform = `translate(${((a.x0 - V.x0) / V.m).toFixed(2)}px,${((a.z0 - V.z0) / V.m).toFixed(2)}px) scale(${(a.m / V.m).toFixed(5)})`; }; on(this.wide); on(this.fine); const z = B.m / V.m;
      { const at = (e, x, z2) => e.setAttribute('transform', `translate(${((x - V.x0) / V.m).toFixed(1)} ${((z2 - V.z0) / V.m).toFixed(1)})`), H = this.gH.children; if (this.pts && H.length) { for (let i = 0; i < this.pts.length && H[i]; i++) at(H[i], this.pts[i][0], this.pts[i][1]); if (this.hv) at(H[H.length - 1], this.hv[0], this.hv[1]); } const I = this.gI.children; if (this.its) for (let i = 0; i < this.its.length && I[i]; i++) at(I[i], this.its[i][0], this.its[i][1]); } const tf = `translate(${((B.x0 - V.x0) / V.m).toFixed(2)} ${((B.z0 - V.z0) / V.m).toFixed(2)}) scale(${z.toFixed(5)})`; this.gR.setAttribute('transform', tf); this.gM.setAttribute('transform', tf); this.svg.style.setProperty('--z', z.toFixed(3)); this.svg.setAttribute('class', (z > 1.6 ? 'z1 ' : '') + (z > 2.4 ? 'z2' : '')); const L0 = Math.max(this.W * .26, this.W * .05 + 250) + 6, L1 = this.W * .665; for (const q of this.lab) { const x = (q.x - V.x0) / V.m; q.el.setAttribute('transform', `translate(${x.toFixed(1)} ${((q.z - V.z0) / V.m).toFixed(1)})`); q.el.style.display = x < L0 || x > L1 ? 'none' : ''; } if (this.pinAt) { this.gP.setAttribute('cx', (this.pinAt[0] - V.x0) / V.m); this.gP.setAttribute('cy', (this.pinAt[1] - V.z0) / V.m); } if (this.onview) this.onview(z);
    }
    pin(x, z) { this.pinAt = x === undefined ? null : [x, z]; this.gP.style.display = this.pinAt ? '' : 'none'; if (this.pinAt && this.view) this.place(); }
    toWorld(e) { return [this.view.x0 + e.clientX * this.view.m, this.view.z0 + e.clientY * this.view.m]; }
  }
  SKI.ReliefMap = ReliefMap;
})(typeof window !== 'undefined' ? window : globalThis);
