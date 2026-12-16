// 物理口述课题的插图：口试时要边画边讲的图。每个函数返回内联 SVG，颜色用 currentColor 和 --accent，深浅主题自动适应。
// 课题文件里用 “% 图名 || 俄语讲图的话 || 中文” 引用。曲线按公式计算（范德瓦耳斯平台用麦克斯韦等面积法则求出）。
const N = v => +v.toFixed(1), ACC = 'var(--accent)';
const svg = (w, h, b) => `<svg viewBox="0 0 ${w} ${h}" width="${w}" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" font-family="Times New Roman,Times,serif" font-size="15">${b}</svg>`;
// 文字：_{下标} ^{上标}；拉丁和希腊字母斜体，俄语和数字正体
const run = s => s.replace(/[A-Za-zα-ωΑ-Ω]+|[^A-Za-zα-ωΑ-Ω]+/g, p => /[A-Za-zα-ωΑ-Ω]/.test(p) ? `<tspan font-style="italic">${p}</tspan>` : p.replace(/</g, '&lt;'));
const T = (x, y, s, a = 'middle', o = {}) => {
  let out = '', back = 0;
  for (const m of s.matchAll(/([_^])\{([^}]*)\}|([^_^]+)/g)) {
    if (m[3]) { out += back ? `<tspan dy="${back}">${run(m[3])}</tspan>` : run(m[3]); back = 0; }
    else { const d = m[1] === '_' ? 4 : -6; out += `<tspan dy="${d + back}" font-size="${(o.size || 15) * .72}">${run(m[2])}</tspan>`; back = -d; }
  }
  return `<text x="${N(x)}" y="${N(y)}" text-anchor="${a}" fill="${o.c || 'currentColor'}" stroke="none"${o.size ? ` font-size="${o.size}"` : ''}>${out}</text>`;
};
const S = (x, y, s, a, c) => T(x, y, s, a, {size: 12.5, c});   // 小字说明
const L = (x1, y1, x2, y2, e = '') => `<line x1="${N(x1)}" y1="${N(y1)}" x2="${N(x2)}" y2="${N(y2)}" ${e}/>`;
const D = (x1, y1, x2, y2, e = '') => L(x1, y1, x2, y2, 'stroke-dasharray="4 3" stroke-width="1" ' + e);
const head = (x1, y1, x2, y2, c = 'currentColor', z = 8) => {
  const a = Math.atan2(y2 - y1, x2 - x1), p = d => `${N(x2 - z * Math.cos(a + d))},${N(y2 - z * Math.sin(a + d))}`;
  return `<polygon points="${N(x2)},${N(y2)} ${p(.4)} ${p(-.4)}" fill="${c}" stroke="none"/>`;
};
const V = (x1, y1, x2, y2, c = 'currentColor', e = '') => L(x1, y1, x2, y2, `stroke="${c}" ${e}`) + head(x1, y1, x2, y2, c);
// 矢量名：字母上画小箭头
const VT = (x, y, s, c = 'currentColor', w = 9) => T(x, y, s, 'middle', {c}) + L(x - w / 2, y - 14, x + w / 2 + 1, y - 14, `stroke="${c}" stroke-width="1"`) + head(x - w / 2, y - 14, x + w / 2 + 2, y - 14, c, 4);
const path = (pts, e = '') => `<polyline points="${pts.map(p => p.map(N).join(',')).join(' ')}" ${e}/>`;
const fill = (pts, c = ACC, o = .18) => `<polygon points="${pts.map(p => p.map(N).join(',')).join(' ')}" fill="${c}" fill-opacity="${o}" stroke="none"/>`;
const dot = (x, y, c = 'currentColor', r = 3) => `<circle cx="${N(x)}" cy="${N(y)}" r="${r}" fill="${c}" stroke="none"/>`;
const C = (x, y, r, e = '') => `<circle cx="${N(x)}" cy="${N(y)}" r="${r}" ${e}/>`;
const seq = (a, b, n = 90) => Array.from({length: n + 1}, (_, i) => a + (b - a) * i / n);
const AX = `stroke="${ACC}" stroke-width="2"`, DSH = 'stroke-dasharray="5 4"';
// 坐标图：左下角 (ox,oy)，宽 w 高 h，数据范围 xm、ym
const plot = (ox, oy, w, h, xm, ym, xl, yl, x0 = 0, y0 = 0) => {
  const X = v => ox + (v - x0) / (xm - x0) * w, Y = v => oy - (v - y0) / (ym - y0) * h;
  return {X, Y, ax: V(ox, oy, ox + w + 14, oy) + V(ox, oy, ox, oy - h - 14) + T(ox + w + 10, oy + 17, xl) + T(ox - 7, oy - h - 6, yl, 'end') + S(ox - 6, oy + 14, '0'),
    f: (fn, a, b, e = AX, n) => path(seq(a, b, n).map(t => [X(t), Y(fn(t))]), e), pts: (fn, a, b, n) => seq(a, b, n).map(t => [X(t), Y(fn(t))])};
};
const mid = (p, fn, t, d, c = ACC) => { const x1 = p.X(t), y1 = p.Y(fn(t)), x2 = p.X(t + d), y2 = p.Y(fn(t + d)); return head(x1, y1, x2, y2, c, 10); };

// 范德瓦耳斯（约化单位）
const vdw = (t, v) => 8 * t / (3 * v - 1) - 3 / (v * v);
const roots = (t, p) => { const r = []; let a = .36, fa = vdw(t, a) - p; for (let v = .361; v < 30; v += v < 4 ? .001 : .01) { const f = vdw(t, v) - p; if (fa * f < 0) r.push(v); a = v; fa = f; } return r; };
const satur = t => {   // 等面积法则
  let vm = 0, vM = 0; for (let v = .45; v < 12; v += .002) { const d = vdw(t, v + .001) - vdw(t, v); if (!vm && d > 0) vm = v; else if (vm && !vM && d < 0) vM = v; }
  let lo = Math.max(1e-4, vdw(t, vm)), hi = vdw(t, vM);
  const F = v => 8 * t / 3 * Math.log(3 * v - 1) + 3 / v;
  for (let i = 0; i < 50; i++) { const p = (lo + hi) / 2, r = roots(t, p); (F(r.at(-1)) - F(r[0]) - p * (r.at(-1) - r[0]) > 0) ? lo = p : hi = p; }
  const p = (lo + hi) / 2, r = roots(t, p); return {p, l: r[0], g: r.at(-1), vm, vM};
};

export const FIGS = {
  vt() {
    const p = plot(40, 160, 220, 115, 10, 10, 't', 'v'), f = t => 8.2 - .9 * Math.sin(t * .9 - 1) - .28 * t;
    return svg(300, 185, fill([[p.X(2), 160], ...p.pts(f, 2, 8), [p.X(8), 160]]) + p.ax + p.f(f, .4, 9.6) + D(p.X(2), 160, p.X(2), p.Y(f(2))) + D(p.X(8), 160, p.X(8), p.Y(f(8))) + T(p.X(2), 177, 't_{1}') + T(p.X(8), 177, 't_{2}') + T(p.X(5), 115, 'S', 'middle', {size: 20}));
  },
  accel() {
    const A = [130, 70];
    return svg(300, 190, `<path d="M20 150 Q60 72 130 70 T285 130" ${AX}/>` + V(...A, 225, 70) + V(...A, 130, 150) + V(...A, 225, 150, ACC, 'stroke-width="2.2"') + D(225, 70, 225, 150) + D(130, 150, 225, 150) + dot(...A) + T(236, 66, 'w_{τ}', 'start') + T(122, 156, 'w_{n}', 'end') + VT(238, 158, 'w', ACC) + V(...A, 285, 70, 'currentColor', 'stroke-width="1"') + VT(284, 60, 'v'));
  },
  frames() {
    return svg(310, 178, V(40, 130, 150, 130) + V(40, 130, 40, 25) + T(28, 32, 'K') + T(146, 147, 'x') + T(52, 30, 'y', 'start') + `<g stroke="${ACC}">` + V(130, 110, 285, 110, ACC) + V(130, 110, 130, 20, ACC) + '</g>' + T(116, 28, 'K′', 'middle', {c: ACC}) + T(282, 127, 'x′', 'middle', {c: ACC}) + T(140, 28, 'y′', 'start', {c: ACC}) + V(185, 60, 245, 60, ACC, 'stroke-width="2.2"') + VT(216, 50, 'v_{0}', ACC, 12) + D(40, 152, 130, 152) + D(130, 110, 130, 158) + T(85, 167, 'v_{0}t'));
  },
  gr() {
    const p = plot(40, 150, 225, 100, 4, 1.05, 'r', 'g');
    return svg(305, 175, p.ax + p.f(r => r < 1 ? r : 1 / (r * r), 0, 4, AX, 200) + D(p.X(1), 150, p.X(1), p.Y(1)) + D(40, p.Y(1), p.X(1), p.Y(1)) + T(p.X(1), 168, 'R') + T(34, p.Y(1) + 5, 'g_{0}', 'end') + T(p.X(.42), p.Y(.14), 'g ~ r', 'start', {size: 13}) + T(p.X(1.75), p.Y(.5), 'g ~ 1/r^{2}', 'start', {size: 13}));
  },
  friction() {
    const p = plot(62, 140, 200, 90, 4, 1.1, 'F', 'F_{тр}');
    return svg(305, 170, p.ax + p.f(x => Math.min(x / 1.5, 1), 0, 4, AX, 80) + D(p.X(1.5), 140, p.X(1.5), p.Y(1)) + D(62, p.Y(1), p.X(1.5), p.Y(1)) + T(55, p.Y(1) + 5, 'kN', 'end') + S(p.X(.75), 158, 'покой') + S(p.X(2.8), 158, 'скольжение'));
  },
  coriolis() {
    const O = [110, 100], R = 82;
    return svg(290, 200, C(...O, R) + dot(...O) + D(...O, O[0] + R, O[1]) + dot(O[0] + R, O[1]) + T(O[0] + R + 10, O[1] + 2, 'B', 'start') + `<path d="M110 100 Q150 102 ${N(O[0] + R * Math.cos(.75))} ${N(O[1] + R * Math.sin(.75))}" ${AX}/>` + dot(O[0] + R * Math.cos(.75), O[1] + R * Math.sin(.75), ACC) + T(O[0] + R * Math.cos(.75) + 10, O[1] + R * Math.sin(.75) + 12, 'C', 'start', {c: ACC}) + V(140, 105, 137, 140, ACC) + T(118, 152, 'F_{кор}', 'middle', {c: ACC}) + `<path d="M${N(110 + 60 * Math.cos(-1.1))} ${N(100 + 60 * Math.sin(-1.1))} A60 60 0 0 0 ${N(110 + 60 * Math.cos(-2.1))} ${N(100 + 60 * Math.sin(-2.1))}"/>` + head(110 + 60 * Math.cos(-1.95), 100 + 60 * Math.sin(-1.95), 110 + 60 * Math.cos(-2.15), 100 + 60 * Math.sin(-2.15)) + T(110, 62, 'ω') + S(222, 40, 'вид сверху', 'start'));
  },
  cmass() {
    const O = [40, 160], a = [110, 30], b = [265, 100], c = [a[0] + (b[0] - a[0]) * .4, a[1] + (b[1] - a[1]) * .4];
    return svg(310, 180, V(...O, ...a) + V(...O, ...b) + V(...O, ...c, ACC, 'stroke-width="2"') + L(...a, ...b, 'stroke-dasharray="4 3"') + dot(...a, undefined, 6) + dot(...b, undefined, 5) + dot(...c, ACC, 4) + T(30, 172, 'O') + T(98, 24, 'm_{1}') + T(284, 98, 'm_{2}') + T(c[0] + 6, c[1] - 8, 'C', 'start', {c: ACC}) + VT(62, 92, 'r_{1}', undefined, 11) + VT(178, 142, 'r_{2}', undefined, 11) + VT(120, 112, 'r_{c}', ACC, 11));
  },
  work() {
    const p = plot(40, 150, 210, 100, 10, 10, 'r', 'F'), f = x => 7 + 1.4 * Math.sin(x * .8);
    return svg(300, 175, fill([[p.X(1.5), 150], ...p.pts(f, 1.5, 8.5), [p.X(8.5), 150]]) + fill([[p.X(4.6), 150], ...p.pts(f, 4.6, 5.1, 4), [p.X(5.1), 150]], ACC, .6) + p.ax + p.f(f, 1.5, 8.5) + D(p.X(1.5), 150, p.X(1.5), p.Y(f(1.5))) + D(p.X(8.5), 150, p.X(8.5), p.Y(f(8.5))) + T(p.X(1.5), 167, 'r_{1}') + T(p.X(8.5), 167, 'r_{2}') + T(p.X(4.85), 167, 'dr') + T(p.X(6.8), 115, 'A', 'middle', {size: 19}));
  },
  ugrav() {
    const p = plot(50, 50, 220, 20, 6, 1, 'r', 'U'), Y = u => 50 + 110 * u;
    return svg(310, 185, V(50, 170, 50, 14) + V(50, 50, 285, 50) + T(42, 24, 'U', 'end') + T(282, 42, 'r') + S(42, 55, '0', 'end') + path(seq(.95, 6).map(r => [p.X(r), Y(.95 / r)]), AX) + T(p.X(1.9), 140, 'U = −GmM/r', 'start') + V(p.X(3.4), Y(.95 / 3.4) + 22, p.X(2.3), Y(.95 / 3.4) + 22, ACC) + T(p.X(3.5), Y(.95 / 3.4) + 27, 'F', 'start', {c: ACC}));
  },
  equil() {
    const one = (x, g, nm, d2, b) => path(seq(-1, 1, 40).map(t => [x + 42 * t, g(t)]), AX) + C(x, b - 7, 7, 'fill="currentColor" fill-opacity=".25"') + S(x, 112, nm) + T(x, 136, d2, 'middle', {size: 14});
    return svg(330, 145, one(55, t => 75 - 45 * t * t, 'устойчивое', 'U″ > 0', 74) + one(165, t => 42 + 40 * t * t, 'неустойчивое', 'U″ < 0', 41) + one(275, () => 62, 'безразличное', 'U = const', 61));
  },
  loop() {
    const R = 42, cx = 225, b = 160, cy = b - R, h = 2.5 * R;
    return svg(310, 180, L(15, b, 300, b) + `<path d="M40 ${b - h} C75 ${b - h + 4} 110 ${b} 165 ${b} L${cx} ${b}" ${AX}/>` + C(cx, cy, R, AX) + C(44, b - h - 7, 6, 'fill="currentColor" fill-opacity=".3"') + D(22, b - h, 60, b - h) + V(26, b - h / 2, 26, b - h + 1) + V(26, b - h / 2, 26, b - 1) + T(34, b - h / 2 + 5, 'h', 'start') + dot(cx, cy - R) + dot(cx, b) + T(cx, cy - R - 8, 'B') + T(cx + 4, b + 16, 'A') + L(cx, cy, cx + R, cy, 'stroke-width="1"') + T(cx + R / 2, cy - 5, 'R') + V(cx, cy - R, cx, cy - R + 27, ACC) + T(cx - 16, cy - R + 24, 'mg', 'middle', {c: ACC}) + V(cx, cy - R, cx - 40, cy - R) + VT(cx - 52, cy - R + 5, 'v'));
  },
  moment() {
    const O = [60, 150], A = [190, 70], u = [.92, -.39], k = (O[0] - A[0]) * u[0] + (O[1] - A[1]) * u[1], H = [A[0] + k * u[0], A[1] + k * u[1]];
    return svg(300, 180, V(...O, ...A) + D(A[0] + (k - 25) * u[0], A[1] + (k - 25) * u[1], ...A) + V(...A, A[0] + 78 * u[0], A[1] + 78 * u[1], ACC, 'stroke-width="2.2"') + L(...O, ...H, `stroke="${ACC}"`) + path([[H[0] + 9 * u[0], H[1] + 9 * u[1]], [H[0] + 9 * u[0] + 9 * .39, H[1] + 9 * u[1] + 9 * .92], [H[0] + 9 * .39, H[1] + 9 * .92]], 'stroke-width="1"') + dot(...O) + dot(...A) + T(50, 168, 'O') + T(196, 88, 'A') + VT(140, 124, 'r') + VT(266, 62, 'F', ACC) + T((O[0] + H[0]) / 2 - 9, (O[1] + H[1]) / 2 + 4, 'l', 'end', {c: ACC}) + C(95, 162, 7) + L(90, 157, 100, 167) + L(100, 157, 90, 167) + T(0, 0, '') + VT(114, 168, 'M'));
  },
  kepler() {
    const a = 115, e = .6, b = a * .8, cx = 155, cy = 95, F = [cx + a * e, cy], at = M => { let E = M; for (let i = 0; i < 60; i++) E = M + e * Math.sin(E); return [cx + a * Math.cos(E), cy - b * .62 * Math.sin(E)]; };
    const sec = (m1, m2) => [F, ...seq(m1, m2, 30).map(at)];
    const P = at(Math.PI - .33), q = at(Math.PI - .36);
    return svg(310, 180, fill(sec(-.33, .33), ACC, .35) + fill(sec(Math.PI - .33, Math.PI + .33), ACC, .35) + `<ellipse cx="${cx}" cy="${cy}" rx="${a}" ry="${N(b * .62)}"/>` + dot(...F, ACC, 6) + S(F[0] - 4, cy - 14, 'Солнце', 'end') + T(cx + a + 8, cy + 5, 'S_{1}', 'start') + T(cx - a - 6, cy + 5, 'S_{2}', 'end') + T(cx, 172, 'S_{1} = S_{2}') );
  },
  steiner() {
    return svg(300, 185, '<ellipse cx="130" cy="100" rx="95" ry="42" fill="currentColor" fill-opacity=".08"/>' + L(130, 20, 130, 172, `stroke="${ACC}" stroke-dasharray="9 4 2 4"`) + L(200, 20, 200, 172, 'stroke-dasharray="9 4 2 4"') + dot(130, 100, ACC, 4) + T(120, 96, 'C', 'end', {c: ACC}) + T(130, 15, 'I_{C}', 'middle', {c: ACC}) + T(200, 15, 'I') + V(165, 112, 131, 112) + V(165, 112, 199, 112) + T(165, 128, 'a') + T(238, 60, 'I = I_{C} + ma^{2}', 'start', {size: 13}).replace('x="238"', 'x="212"'));
  },
  gyro() {
    const O = [110, 170], u = [.5, -.866], at = k => [O[0] + k * u[0], O[1] + k * u[1]], c = at(75), t = at(130);
    return svg(300, 200, D(110, 170, 110, 20) + L(...O, ...at(112), 'stroke-width="2.5"') + `<ellipse cx="${N(c[0])}" cy="${N(c[1])}" rx="34" ry="9" transform="rotate(30 ${N(c[0])} ${N(c[1])})" fill="currentColor" fill-opacity=".18"/>` + V(...c, ...t, ACC, 'stroke-width="2.4"') + VT(t[0] + 14, t[1] + 12, 'L', ACC) + V(...c, c[0], c[1] + 62) + T(c[0] + 8, c[1] + 60, 'mg', 'start') + dot(...O) + T(98, 182, 'O') + `<ellipse cx="110" cy="${N(t[1])}" rx="${N(t[0] - 110)}" ry="14" stroke-dasharray="4 3" stroke-width="1"/>` + head(100, t[1] + 14, 118, t[1] + 13.7) + T(72, t[1] + 32, 'ω_{пр}') + T(122, 140, 'b', 'end').replace('x="122"', 'x="140"') + C(218, 130, 8) + L(212.5, 124.5, 223.5, 135.5) + L(223.5, 124.5, 212.5, 135.5) + VT(240, 136, 'M') + S(212, 158, 'от нас', 'start'));
  },
  harm() {
    const p = plot(40, 70, 235, 45, 4.4 * Math.PI, 1, 't', 'x'), w = 2 * Math.PI;
    const q = plot(40, 222, 235, 65, 4.4 * Math.PI, 1, 't', 'W');
    return svg(315, 262, V(40, 122, 40, 10) + V(40, 70, 290, 70) + T(32, 18, 'x', 'end') + T(288, 86, 't') + p.f(Math.cos, 0, 4.3 * Math.PI, AX, 160) + D(40, 25, 275, 25) + D(40, 115, 275, 115) + T(34, 34, 'A', 'end').replace('y="34"', 'y="36"') + T(34, 120, '−A', 'end') + dot(p.X(w), 25) + T(p.X(w), 18, 'T') + q.ax + q.f(t => Math.cos(t) ** 2, 0, 4.3 * Math.PI, AX, 200) + q.f(t => Math.sin(t) ** 2, 0, 4.3 * Math.PI, 'stroke-dasharray="4 3"', 200) + L(40, 157, 275, 157, 'stroke-width="1"') + T(280, 161, 'E', 'start') + S(60, 254, 'W_{пот} — сплошная', 'start', ACC) + S(180, 254, 'W_{кин} — пунктир', 'start'));
  },
  damped() {
    const p = plot(40, 85, 235, 60, 26, 1, 't', 'x'), g = .11;
    return svg(310, 165, V(40, 150, 40, 12) + V(40, 85, 292, 85) + T(32, 20, 'x', 'end') + T(290, 101, 't') + p.f(t => Math.exp(-g * t), 0, 26, DSH + ' stroke-width="1"') + p.f(t => -Math.exp(-g * t), 0, 26, DSH + ' stroke-width="1"') + p.f(t => Math.exp(-g * t) * Math.cos(t), 0, 26, AX, 220) + T(34, 34, 'x_{0}', 'end') + T(112, 42, 'x_{0}e^{−γt}', 'start'));
  },
  reson() {
    const p = plot(48, 165, 215, 130, 2, 5.4, 'ω', 'x_{0}'), f = g => w => 1 / Math.sqrt((1 - w * w) ** 2 + 4 * g * g * w * w), g = .1, wr = Math.sqrt(1 - 2 * g * g), m = f(g)(wr), l = .707 * m;
    const ws = seq(.5, 1.5, 4000), a = ws.find(w => f(g)(w) >= l), b = ws.filter(w => f(g)(w) >= l).at(-1);
    return svg(310, 205, p.ax + p.f(f(.35), 0, 2, 'stroke-width="1.3"', 200) + p.f(f(.2), 0, 2, 'stroke-width="1.3"', 200) + p.f(f(g), 0, 2, AX, 300) + D(48, p.Y(m), p.X(wr), p.Y(m)) + D(48, p.Y(l), p.X(b), p.Y(l)) + D(p.X(a), p.Y(l), p.X(a), 178) + D(p.X(b), p.Y(l), p.X(b), 178) + S(43, p.Y(m) + 4, '1', 'end') + S(43, p.Y(l) + 4, '0,7', 'end') + V((p.X(a) + p.X(b)) / 2, 176, p.X(a), 176) + V((p.X(a) + p.X(b)) / 2, 176, p.X(b), 176) + T(p.X(wr), 194, 'Δω') + T(p.X(1.22), p.Y(4.2), 'γ_{1} < γ_{2} < γ_{3}', 'start', {size: 13}) + S(p.X(1.14), p.Y(3.4), 'γ_{1}', 'start', ACC) + L(p.X(1.06), p.Y(f(.2)(1.06)), p.X(1.42), p.Y(2.6), 'stroke-width=".8"') + S(p.X(1.44), p.Y(2.5), 'γ_{2}', 'start') + L(p.X(1.12), p.Y(f(.35)(1.12)), p.X(1.42), p.Y(1.85), 'stroke-width=".8"') + S(p.X(1.44), p.Y(1.75), 'γ_{3}', 'start'));
  },
  michel() {
    return svg(310, 215, V(20, 110, 70, 110, ACC) + L(20, 110, 235, 110, `stroke="${ACC}"`) + L(140, 110, 140, 35, `stroke="${ACC}" stroke-dasharray="5 3"`) + V(140, 110, 140, 178, ACC) + L(120, 130, 160, 90, 'stroke-width="3"') + L(110, 33, 170, 33, 'stroke-width="3"') + L(237, 82, 237, 138, 'stroke-width="3"') + dot(18, 110, ACC, 5) + T(18, 98, 'S') + V(200, 110, 228, 110, ACC) + V(140, 80, 140, 42, ACC) + T(190, 103, 'l') + T(150, 72, 'l') + S(140, 24, 'зеркало') + S(244, 114, 'зеркало', 'start') + S(166, 96, '', 'start') + S(52, 152, 'полупрозрачное') + S(52, 167, 'зеркало') + D(95, 145, 122, 130) + '<rect x="118" y="180" width="44" height="16" rx="3"/>' + S(140, 211, 'интерференция') + V(225, 40, 285, 40) + S(250, 30, 'скорость Земли'));
  },
  bertozzi() {
    const p = plot(55, 155, 210, 110, 3, 1.35, 'T', 'v^{2}');
    return svg(310, 180, p.ax + D(55, p.Y(1), 270, p.Y(1)) + T(49, p.Y(1) + 5, 'c^{2}', 'end') + p.f(t => 2 * t, 0, .66, DSH) + p.f(t => 1 - 1 / (1 + t) ** 2, 0, 3) + S(p.X(.74), p.Y(1.24), 'классическая теория', 'start') + S(p.X(1.5), p.Y(.68), 'опыт', 'start', ACC));
  },
  clock() {
    const m = (x, y) => L(x - 20, y, x + 20, y, 'stroke-width="3"');
    return svg(320, 175, m(45, 35) + m(45, 135) + V(42, 135, 42, 39, ACC) + V(48, 35, 48, 131, ACC) + T(60, 90, 'L', 'start') + m(130, 135) + m(205, 35) + m(280, 135) + V(130, 135, 205, 38, ACC) + V(205, 38, 280, 132, ACC) + D(205, 35, 205, 135) + D(130, 135, 280, 135) + T(212, 100, 'L', 'start') + T(158, 78, 'cΔt/2', 'end', {size: 14, c: ACC}) + T(170, 153, 'vΔt/2', 'middle', {size: 14}) + V(245, 20, 292, 20) + T(268, 14, 'v') + S(45, 168, 'часы покоятся') + S(205, 170, 'часы движутся'));
  },
  massv() {
    const p = plot(40, 140, 95, 100, 1.12, 5, 'v', 'm'), q = plot(200, 140, 95, 100, 1.12, 5, 'v', 'p');
    return svg(330, 165, p.ax + D(p.X(1), 140, p.X(1), 34) + T(p.X(1), 157, 'c') + p.f(b => 1 / Math.sqrt(1 - b * b), 0, .9797, AX, 200) + D(40, p.Y(1), p.X(1), p.Y(1)) + T(34, p.Y(1) + 5, 'm_{0}', 'end') + q.ax + D(q.X(1), 140, q.X(1), 34) + T(q.X(1), 157, 'c') + q.f(b => b / Math.sqrt(1 - b * b), 0, .98, AX, 200) + q.f(b => b, 0, 1.1, DSH) + S(q.X(1.1) + 3, q.Y(1.1) + 4, 'm_{0}v', 'start'));
  },
  process() {
    const p = plot(40, 150, 215, 105, 10, 10, 'V', 'p'), f = v => 14 / v;
    return svg(300, 175, p.ax + p.f(f, 1.8, 8.5) + mid(p, f, 4.2, .2) + `<path d="M${N(p.X(8.5))} ${N(p.Y(f(8.5)))} C230 60 200 130 170 75 S110 40 ${N(p.X(1.8))} ${N(p.Y(f(1.8)))}" ${DSH}/>` + dot(p.X(1.8), p.Y(f(1.8))) + dot(p.X(8.5), p.Y(f(8.5))) + T(p.X(1.8) - 10, p.Y(f(1.8)) + 2, 'A', 'end') + T(p.X(8.5) + 10, p.Y(f(8.5)) + 4, 'B', 'start') + S(p.X(3), 140, 'обратимый', 'middle', ACC) + S(p.X(6.6), 48, 'необратимый', 'start').replace('x="181.9"', 'x="186"'));
  },
  iso3() {
    const h = 80, b = 115, a = plot(28, b, 72, h, 4, 4, 'V', 'p'), c = plot(140, b, 72, h, 4, 4, 'T', 'p'), d = plot(252, b, 72, h, 4, 4, 'T', 'V');
    const ray = (p, k, e) => L(p.X(0), p.Y(0), p.X(.8), p.Y(.8 * k), 'stroke-dasharray="3 3" stroke-width="1"') + L(p.X(.8), p.Y(.8 * k), p.X(Math.min(3.8, 3.8 / k)), p.Y(Math.min(3.8, 3.8 / k) * k), e);
    return svg(345, 165, a.ax + a.f(v => 1.4 / v, .38, 3.8, 'stroke-width="1.5"') + a.f(v => 3.6 / v, .95, 3.8, AX) + S(a.X(3.3), a.Y(1.75), 'T_{2}', 'middle', ACC) + S(a.X(1.1), a.Y(.45), 'T_{1}') + c.ax + ray(c, 1.35, AX) + ray(c, .55, 'stroke-width="1.5"') + S(c.X(1.9), c.Y(3.5), 'V_{1}', 'middle', ACC) + S(c.X(3.5), c.Y(1.1), 'V_{2}') + d.ax + ray(d, 1.35, AX) + ray(d, .55, 'stroke-width="1.5"') + S(d.X(1.9), d.Y(3.5), 'p_{1}', 'middle', ACC) + S(d.X(3.5), d.Y(1.1), 'p_{2}') + S(64, 158, 'T_{2} > T_{1}') + S(176, 158, 'V_{2} > V_{1}') + S(288, 158, 'p_{2} > p_{1}'));
  },
  pvwork() {
    const p = plot(40, 150, 215, 105, 10, 10, 'V', 'p'), f = v => 8.6 - .05 * v * v - .12 * v;
    return svg(300, 175, fill([[p.X(2), 150], ...p.pts(f, 2, 8), [p.X(8), 150]]) + fill([[p.X(4.8), 150], ...p.pts(f, 4.8, 5.3, 4), [p.X(5.3), 150]], ACC, .6) + p.ax + p.f(f, 2, 8) + mid(p, f, 6.2, .2) + D(p.X(2), 150, p.X(2), p.Y(f(2))) + D(p.X(8), 150, p.X(8), p.Y(f(8))) + dot(p.X(2), p.Y(f(2))) + dot(p.X(8), p.Y(f(8))) + T(p.X(2), p.Y(f(2)) - 8, '1') + T(p.X(8) + 8, p.Y(f(8)) - 4, '2') + T(p.X(2), 167, 'V_{1}') + T(p.X(8), 167, 'V_{2}') + T(p.X(5.05), 167, 'dV') + T(p.X(3.4), 115, 'A', 'middle', {size: 19}));
  },
  adiab() {
    const p = plot(40, 155, 215, 115, 5, 5, 'V', 'p'), k = 1.67;
    return svg(310, 180, p.ax + p.f(v => 4 / v, .83, 4.8, 'stroke-width="1.6"') + p.f(v => 2 * (2 / v) ** k, 1.17, 4.8) + dot(p.X(2), p.Y(2)) + S(p.X(3.2), p.Y(1.55), 'изотерма, pV = const', 'start').replace('x="177.6"', 'x="172"') + S(p.X(2.5), p.Y(.35), 'адиабата, pV^{γ} = const', 'start', ACC).replace(/y="[\d.]+"/, 'y="146"').replace(/x="[\d.]+"/, 'x="62"'));
  },
  cycle() {
    return svg(300, 185, V(40, 155, 270, 155) + V(40, 155, 40, 20) + T(266, 172, 'V') + T(32, 28, 'p', 'end') + `<path d="M75 115 C85 45 170 25 225 70 C205 120 130 140 75 115Z" fill="${ACC}" fill-opacity=".18" ${AX}/>` + head(130, 47, 144, 44, ACC, 11) + head(160, 125, 146, 127, ACC, 11) + dot(75, 115) + dot(225, 70) + T(64, 120, '1') + T(236, 70, '2') + T(145, 92, 'A') + V(120, 12, 128, 40) + T(112, 22, 'Q_{+}', 'end') + V(175, 122, 190, 146) + T(196, 144, 'Q_{−}', 'start') + D(75, 115, 75, 155) + D(225, 70, 225, 155) + T(75, 172, 'V_{1}') + T(225, 172, 'V_{2}'));
  },
  carnot() {
    const t1 = 1.5, t2 = 1, r = (t1 / t2) ** 1.5, v = [1, 2, 2 * r, r], p = plot(36, 165, 170, 130, 4.1, 1.6, 'V', 'p'), P = [t1, t1 / 2, t2 / v[2], t2 / v[3]];
    const is = t => x => t / x, ad = (p0, v0) => x => p0 * (v0 / x) ** (5 / 3);
    const a = is(t1), b = ad(P[1], v[1]), c = is(t2), d = ad(P[0], v[0]), q = plot(245, 165, 68, 100, 3, 2, 'S', 'T');
    return svg(335, 195, fill([...p.pts(a, v[0], v[1]), ...p.pts(b, v[1], v[2]), ...p.pts(c, v[2], v[3]), ...p.pts(d, v[3], v[0])]) + p.ax + p.f(a, v[0], v[1]) + p.f(b, v[1], v[2], 'stroke-width="1.6"') + p.f(c, v[3], v[2]) + p.f(d, v[0], v[3], 'stroke-width="1.6"') + mid(p, a, 1.4, .06) + mid(p, b, 2.7, .06, 'currentColor') + head(p.X(2.7), p.Y(c(2.7)), p.X(2.6), p.Y(c(2.6)), ACC, 10) + head(p.X(1.35), p.Y(d(1.35)), p.X(1.3), p.Y(d(1.3)), 'currentColor', 10)
      + [0, 1, 2, 3].map(i => dot(p.X(v[i]), p.Y(P[i]))).join('') + T(p.X(1) - 8, p.Y(1.5), '1') + T(p.X(2) + 9, p.Y(.75) - 3, '2') + T(p.X(v[2]) + 6, p.Y(P[2]) - 7, '3') + T(p.X(v[3]) - 6, p.Y(P[3]) + 15, '4') + S(p.X(1.42), p.Y(1.2), 'T_{1}, Q_{+}', 'start', ACC) + S(p.X(2.35), p.Y(.2), 'T_{2}, Q_{−}', 'start', ACC) + q.ax + `<rect x="262" y="90" width="40" height="38" fill="${ACC}" fill-opacity=".18" ${AX}/>` + head(276, 90, 288, 90, ACC, 9) + head(288, 128, 276, 128, ACC, 9) + D(245, 90, 262, 90) + D(245, 128, 262, 128) + T(239, 95, 'T_{1}', 'end', {size: 13}) + T(239, 132, 'T_{2}', 'end', {size: 13}) + S(261, 85, '1') + S(305, 85, '2') + S(309, 140, '3') + S(259, 141, '4'));
  },
  irrev() {
    const p = plot(40, 145, 205, 100, 10, 10, 'V', 'p');
    return svg(300, 170, p.ax + `<path d="M75 60 C120 20 190 55 225 115" ${DSH}/><path d="M225 115 C165 118 100 105 75 60" ${AX}/>` + head(150, 49, 166, 55, 'currentColor', 10) + head(140, 104, 126, 98, ACC, 10) + dot(75, 60) + dot(225, 115) + T(64, 60, '1') + T(236, 118, '2') + S(172, 44, 'необратимый', 'start') + S(80, 124, 'обратимый', 'start', ACC));
  },
  cvh2() {
    const p = plot(48, 140, 225, 100, 4.1, 4, 'T', 'C_{V}', 1, 0), s = (x, c, w) => 1 / (1 + Math.exp(-(x - c) / w)), f = x => 1.5 + s(x, 2, .12) + s(x, 3.42, .13), g = k => Math.log10(k);
    return svg(315, 175, p.ax + p.f(f, 1.05, 4.05, AX, 160) + [[1.5, '3R/2'], [2.5, '5R/2'], [3.5, '7R/2']].map(([y, t]) => D(48, p.Y(y), 273, p.Y(y)) + T(43, p.Y(y) + 5, t, 'end', {size: 13})).join('') + [[50, '50'], [300, '300'], [6000, '6000 К']].map(([k, t]) => L(p.X(g(k)), 140, p.X(g(k)), 144) + S(p.X(g(k)), 157, t)).join('') + S(p.X(1.5), 130, 'поступ.') + S(p.X(2.72), 130, '+ вращение') + S(p.X(3.85), 130, '+ колеб.') + S(160, 172, '(шкала T логарифмическая)'));
  },
  cryst() {
    const p = plot(48, 135, 215, 90, 3, 3.4, 'T', 'C'), f = t => { if (t < .02) return 0; const u = 1.15 / t, e = Math.exp(-u); return 3 * u * u * e / (1 - e) ** 2; };
    return svg(305, 160, p.ax + L(48, p.Y(3), 268, p.Y(3)) + T(42, p.Y(3) + 5, '3R', 'end') + p.f(f, 0, 2.95, AX, 120) + S(100, p.Y(3) - 6, 'теория') + S(p.X(1.1), p.Y(1.7), 'эксперимент', 'start', ACC));
  },
  hist() {
    const h = [.4, 1, 2, 3, 2, 1, .6], p = plot(50, 145, 200, 100, 7.4, 3.3, 'x', ''), g = t => 2.75 * Math.exp(-((t - 3.5) ** 2) / 3.6);
    return svg(310, 175, V(50, 145, 50, 25) + V(50, 145, 290, 145) + T(286, 162, 'x') + T(58, 24, 'N_{i}/(NΔx)', 'start', {size: 13}) + h.map((y, i) => `<rect x="${N(p.X(i + .2))}" y="${N(p.Y(y))}" width="${N(200 / 7.4)}" height="${N(145 - p.Y(y))}" fill="currentColor" fill-opacity=".1" stroke-width="1"/>`).join('') + path(seq(-.2, 7.3).map(t => [p.X(t + .2), p.Y(g(t))]), AX) + V(p.X(3.7), 155, p.X(3.2), 155, undefined, 'stroke-width="1"') + V(p.X(3.7), 155, p.X(4.2), 155, undefined, 'stroke-width="1"') + T(p.X(3.7), 171, 'Δx', 'middle', {size: 13}) + T(p.X(5.2), p.Y(2.2), 'f(x)', 'start', {c: ACC}));
  },
  gauss() {
    const p = plot(160, 145, 120, 100, 3.2, 1, 'x', ''), f = t => Math.exp(-t * t / 2), X = t => 155 + 40 * t, Y = t => 145 - 100 * f(t);
    const pt = (a, b) => seq(a, b).map(t => [X(t), Y(t)]);
    return svg(315, 180, fill([[X(-1), 145], ...pt(-1, 1), [X(1), 145]], ACC, .25) + V(20, 145, 300, 145) + D(155, 92, 155, 28) + path(pt(-3.2, 3.2), AX) + D(X(-1), 145, X(-1), Y(1)) + D(X(1), 145, X(1), Y(1)) + D(X(-2), 145, X(-2), Y(2)) + D(X(2), 145, X(2), Y(2)) + T(296, 162, 'x') + T(155, 162, '⟨x⟩', 'middle', {size: 13}) + S(X(-1), 162, '−σ') + S(X(1), 162, '+σ') + S(X(-2), 162, '−2σ') + S(X(2), 162, '+2σ') + T(155, 122, '68 %') + T(162, 32, '1/(σ√2π)', 'start', {size: 12.5}) + S(262, 70, 'f(x)', 'middle', ACC));
  },
  maxw() {
    const p = plot(40, 160, 225, 120, 4.6, .9, 'v', 'F'), F = a => v => 4 / Math.sqrt(Math.PI) * v * v / a ** 3 * Math.exp(-v * v / (a * a)), a = F(1), b = F(1.6);
    return svg(310, 205, p.ax + p.f(a, 0, 4.5, AX, 140) + p.f(b, 0, 4.5, 'stroke-width="1.6"', 140) + S(p.X(1.28), p.Y(.82), 'T_{1}', 'start', ACC) + S(p.X(2.5), p.Y(.4), 'T_{2} > T_{1}', 'start') + [[1, 176, 'v_{вер}'], [1.128, 190, '⟨v⟩'], [1.2247, 176, 'v_{кв}']].map(([v, y, t], i) => D(p.X(v), 160, p.X(v), p.Y(a(v))) + S(p.X(v) + (i ? i === 2 ? 14 : 2 : -12), y, t)).join(''));
  },
  stern() {
    const O = [125, 105], R = 80, r = 32, q = -.5, e = [O[0] + R * Math.cos(q), O[1] + R * Math.sin(q)];
    return svg(300, 215, C(...O, R) + `<path d="M${O[0] + r * .985} ${O[1] - 6} A${r} ${r} 0 1 0 ${O[0] + r * .985} ${O[1] + 6}"/>` + dot(...O, ACC, 4) + V(O[0] + 6, O[1], O[0] + R - 2, O[1], ACC) + dot(O[0] + R, O[1], ACC, 4) + dot(...e) + T(O[0] + R + 9, O[1] + 10, 'D′', 'start', {c: ACC}) + T(e[0] + 9, e[1], 'D', 'start') + `<path d="M${O[0] + R + 4} ${O[1]} A${R + 4} ${R + 4} 0 0 0 ${N(O[0] + (R + 4) * Math.cos(q))} ${N(O[1] + (R + 4) * Math.sin(q))}" stroke="${ACC}" stroke-width="3"/>` + T(O[0] + R + 12, O[1] - 18, 's', 'start', {c: ACC}) + L(...O, O[0] - R * .8, O[1] + R * .6, 'stroke-width="1"') + T(O[0] - 52, O[1] + 30, 'R') + S(O[0], O[1] - 10, 'Ag') + S(O[0] + 22, O[1] + 46, 'щель') + D(O[0] + 26, O[1] + 36, O[0] + r, O[1] + 7) + `<path d="M${N(O[0] + 94 * Math.cos(-2.2))} ${N(O[1] + 94 * Math.sin(-2.2))} A94 94 0 0 0 ${N(O[0] + 94 * Math.cos(-2.9))} ${N(O[1] + 94 * Math.sin(-2.9))}"/>` + head(O[0] + 94 * Math.cos(-2.8), O[1] + 94 * Math.sin(-2.8), O[0] + 94 * Math.cos(-2.93), O[1] + 94 * Math.sin(-2.93)) + T(48, 30, 'ω') + S(125, 207, 'вакуум'));
  },
  baro() {
    const p = plot(48, 150, 215, 110, 30, 1.05, 'h', 'p'), f = H => h => Math.exp(-h / H);
    return svg(310, 178, p.ax + p.f(f(8), 0, 29) + p.f(f(13), 0, 29, 'stroke-width="1.6"') + T(42, p.Y(1) + 5, 'p_{0}', 'end') + D(48, p.Y(1 / Math.E), p.X(8), p.Y(1 / Math.E)) + D(p.X(8), p.Y(1 / Math.E), p.X(8), 150) + T(42, p.Y(1 / Math.E) + 5, 'p_{0}/e', 'end', {size: 13}) + T(p.X(8), 168, 'h′') + S(p.X(16), p.Y(.4), 'T_{2} > T_{1}', 'start') + S(p.X(11.5), p.Y(.1), 'T_{1}', 'middle', ACC));
  },
  binom() {
    const w = [1, 4, 6, 4, 1], p = plot(45, 140, 210, 100, 5, 6.4, 'n', 'Ω');
    return svg(300, 170, p.ax + w.map((y, i) => `<rect x="${N(p.X(i + .25))}" y="${N(p.Y(y))}" width="26" height="${N(140 - p.Y(y))}" fill="${i === 2 ? ACC : 'currentColor'}" fill-opacity="${i === 2 ? .45 : .14}" stroke-width="1"/>` + S(p.X(i + .25) + 13, 156, String(i)) + S(p.X(i + .25) + 13, p.Y(y) - 5, y + '/16')).join(''));
  },
  lj() {
    const U = r => 4 * (r ** -12 - r ** -6), Y = u => 85 - 55 * u, X = r => 40 + (r - .75) * 130, r0 = 2 ** (1 / 6);
    return svg(310, 175, V(40, 165, 40, 10) + V(40, 85, 292, 85) + T(32, 18, 'U', 'end') + T(290, 101, 'r') + S(34, 90, '0', 'end') + path(seq(.957, 2.65, 160).map(r => [X(r), Y(U(r))]), AX) + D(X(r0), 85, X(r0), Y(-1)) + T(X(r0), 79, 'r_{0}') + S(X(1.04), 30, 'отталкивание', 'start') + S(X(1.45), 128, 'притяжение', 'start'));
  },
  vdw() {
    const p = plot(42, 185, 225, 150, 3.4, 1.7, 'V', 'p', 0, .3), ts = seq(.74, .995, 34).map(t => satur(t)), c = t => v => vdw(t, v);
    const bin = [...ts.map(s => [s.l, s.p]), [1, 1], ...ts.slice().reverse().map(s => [s.g, s.p])].filter(q => q[0] < 3.4).map(q => [p.X(q[0]), p.Y(q[1])]);
    const iso = (t, e) => { const s = satur(t), st = seq(.4, s.l, 400).find(v => vdw(t, v) < 1.68); return p.f(c(t), st, s.l, e, 60) + L(p.X(s.l), p.Y(s.p), p.X(s.g), p.Y(s.p), e) + p.f(c(t), s.g, 3.35, e, 60); };
    const up = (t, e) => p.f(c(t), seq(.4, 2, 2000).find(v => vdw(t, v) < 1.68), 3.35, e, 160);
    return svg(315, 212, fill(bin, 'currentColor', .07) + p.ax.replace('>0<', '><') + path(bin, DSH + ' stroke-width="1.2"') + iso(.86, 'stroke-width="1.5"') + iso(.94, 'stroke-width="1.5"') + up(1, AX) + up(1.15, 'stroke-width="1.5"') + dot(p.X(1), p.Y(1), ACC, 4) + T(p.X(1) + 3, p.Y(1) - 9, 'K', 'start', {c: ACC}) + S(p.X(2.75), p.Y(1.03), 'T > T_{кр}', 'start') + S(p.X(2.9), p.Y(.5) + 2, '', 'start') + S(p.X(1.08), p.Y(.4), 'жидкость + пар', 'start') + S(46, p.Y(.78), 'Ж', 'start') + S(p.X(2), p.Y(1.5), 'газ') + S(p.X(3.35) + 5, p.Y(.6), 'пар', 'start') + D(p.X(1), p.Y(1), p.X(1), 185) + D(42, p.Y(1), p.X(1), p.Y(1)) + T(p.X(1), 203, 'V_{кр}') + T(37, p.Y(1) + 5, 'p_{кр}', 'end', {size: 13}));
  },
  isot() {
    const t = .88, s = satur(t), p = plot(42, 175, 235, 140, 3.5, 1.15, 'V', 'p', .3, .1), c = v => vdw(t, v), st = seq(.4, 1, 2000).find(v => c(v) < 1.12);
    return svg(325, 200, p.ax.replace('>0<', '><') + p.f(c, st, s.l) + p.f(c, s.l, s.g, DSH) + L(p.X(s.l), p.Y(s.p), p.X(s.g), p.Y(s.p), AX) + p.f(c, s.g, 3.4) + [[s.l, s.p, 'E', -9, 14], [s.g, s.p, 'D', 0, 17], [s.vm, c(s.vm), 'A', 0, 15], [s.vM, c(s.vM), 'C', 0, -7]].map(([v, y, n, dx, dy]) => dot(p.X(v), p.Y(y)) + T(p.X(v) + dx, p.Y(y) + dy, n)).join('') + T(p.X(st) + 10, 46, 'F') + T(37, p.Y(s.p) + 5, 'p_{н}', 'end') + D(42, p.Y(s.p), p.X(s.l), p.Y(s.p)) + S(p.X(s.vm) + 14, p.Y(c(s.vm)) + 12, 'перегретая жидкость', 'start') + S(p.X(s.vM) + 12, p.Y(c(s.vM)) - 12, 'переохлаждённый пар', 'start'));
  },
  jt() {
    return svg(310, 130, L(20, 35, 290, 35, 'stroke-width="2.5"') + L(20, 90, 290, 90, 'stroke-width="2.5"') + `<rect x="140" y="36" width="30" height="53" fill="${ACC}" fill-opacity=".35" stroke="${ACC}"/>` + L(35, 36, 35, 89, 'stroke-width="5"') + L(268, 36, 268, 89, 'stroke-width="5"') + V(55, 78, 95, 78, ACC) + V(205, 78, 245, 78, ACC) + T(85, 62, 'p_{1}, T_{1}') + T(218, 62, 'p_{2}, T_{2}') + S(155, 24, 'дроссель') + T(155, 118, 'p_{1} > p_{2},  H = const'));
  },
  phase() {
    const O = [40, 180], t = [112, 140], K = [255, 45];
    return svg(330, 210, V(...O, 300, 180) + V(...O, 40, 18) + T(296, 197, 'T') + T(32, 26, 'p', 'end') + `<path d="M${O[0] + 4} 178 Q85 172 ${t[0]} ${t[1]}"/><path d="M${t[0]} ${t[1]} Q190 125 ${K[0]} ${K[1]}" ${AX}/>` + L(...t, 92, 24) + dot(...t) + dot(...K, ACC, 4) + T(K[0] + 8, K[1] - 4, 'K', 'start', {c: ACC}) + D(40, 78, 290, 78) + S(292, 74, '1 атм', 'end') + S(66, 108, 'лёд') + S(150, 60, 'вода') + S(215, 145, 'пар') + D(t[0], t[1], t[0], 180) + S(t[0], 196, '273,16 К') + D(K[0], K[1], K[0], 180) + S(K[0], 196, '647 К') + S(t[0] + 8, t[1] + 14, 'тройная точка', 'start'));
  },
  phaseco2() {
    const t = [135, 95];
    return svg(310, 195, V(40, 165, 290, 165) + V(40, 165, 40, 18) + T(286, 182, 'T') + T(32, 26, 'p', 'end') + `<path d="M50 162 Q105 150 ${t[0]} ${t[1]}"/><path d="M${t[0]} ${t[1]} Q205 85 260 40" ${AX}/>` + L(...t, 160, 24) + dot(...t) + dot(260, 40, ACC, 4) + T(268, 38, 'K', 'start', {c: ACC}) + D(40, 95, 135, 95) + S(48, 89, '5 атм', 'start') + D(40, 143, 285, 143) + S(284, 138, '1 атм', 'end') + S(85, 60, 'твёрдое') + S(195, 52, 'жидкое') + S(215, 112, 'газ'));
  },
  vapor() {
    return svg(250, 170, L(50, 20, 50, 150, 'stroke-width="2"') + L(200, 20, 200, 150, 'stroke-width="2"') + L(50, 150, 200, 150, 'stroke-width="2"') + L(42, 22, 208, 22, 'stroke-width="5"') + fill([[51, 100], [199, 100], [199, 149], [51, 149]], 'currentColor', .13) + L(50, 100, 200, 100) + [80, 100, 120].map(x => V(x, 112, x, 66, ACC)).join('') + [145, 162, 179].map(x => V(x, 66, x, 112)).join('') + S(100, 52, 'испарение', 'middle', ACC) + S(160, 52, 'конденсация').replace('y="52"', 'y="40"') + S(125, 138, 'жидкость'));
  },
};
