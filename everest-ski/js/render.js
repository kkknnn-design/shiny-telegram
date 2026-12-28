// WebGL2 渲染器：嵌套网格地形、月影、天空、云海、实例物件、雪痕、粒子和后期。
(function (g) {
  'use strict'; const $t = (s, o) => SKI.t(s, o);
  const SKI = g.SKI, { clamp, lerp, sat, smooth, rng, noiseTable: NT } = SKI, SH = SKI.SH;

  // ---------- 列主序 4×4 ----------
  const M = SKI.M = {
    mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
    persp(ty, asp, n, f) { return [1 / (ty * asp), 0, 0, 0, 0, 1 / ty, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; },
    inv(m) {
      const [a, b, c, d, e, f, g, h, i, j, k, l, n, o, p, q] = m, A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g, G = i * o - j * n, H = i * p - k * n, I = i * q - l * n, J = j * p - k * o, K = j * q - l * o, L = k * q - l * p, t = 1 / (A * L - B * K + C * J + D * I - E * H + F * G);
      return [(f * L - g * K + h * J) * t, (c * K - b * L - d * J) * t, (o * F - p * E + q * D) * t, (k * E - j * F - l * D) * t, (g * I - e * L - h * H) * t, (a * L - c * I + d * H) * t, (p * C - n * F - q * B) * t, (i * F - k * C + l * B) * t, (e * K - f * I + h * G) * t, (b * I - a * K - d * G) * t, (n * E - o * C + q * A) * t, (j * C - i * E - l * A) * t, (f * H - e * J - g * G) * t, (a * J - b * H + c * G) * t, (o * B - n * D - p * A) * t, (i * D - j * B + k * A) * t];
    },
    // 由三根轴 + 位置 + 缩放拼成实例数据；w 分量带染色和亮度
    basis(x, y, z, p, s) { s = s || [1, 1, 1]; return [x[0] * s[0], x[1] * s[0], x[2] * s[0], 0, y[0] * s[1], y[1] * s[1], y[2] * s[1], 0, z[0] * s[2], z[1] * s[2], z[2] * s[2], 0, p[0], p[1], p[2], 1]; },
    yaw(a, p, s) { const c = Math.cos(a), n = Math.sin(a); s = s === undefined ? 1 : s; const q = s.length ? s : [s, s, s]; return [c * q[0], 0, n * q[0], 0, 0, q[1], 0, 0, -n * q[2], 0, c * q[2], 0, p[0], p[1], p[2], 1]; },
    tr(x, y, z) { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]; },
    rx(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; },
    ry(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; },
    rz(a) { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
    sc(x, y, z) { return [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]; },
    at(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; },
    dir(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]]; },
    // 从 a 指向 b 的一段肢体：网格沿 +Z 从 0 到 1
    limb(a, b, up, r) {
      const V = SKI.V, z = V.sub(b, a), l = V.len(z) || 1e-4, Z = V.mul(z, 1 / l); let x = V.cross(up, Z); if (V.len(x) < .05) x = V.cross([1, 0, 0], Z); x = V.norm(x); const y = V.cross(Z, x); r = r || 1; return M.basis(x, y, Z, a, [r, r, l]);
    },
  };

  // 真实亮星：赤经(时) 赤纬(度) 星等，c 是颜色（b 蓝 w 白 y 黄 o 橙 r 红）
  const BRIGHT = '6.752,-16.72,-1.46b;6.399,-52.7,-.74w;14.261,19.18,-.05o;14.66,-60.83,-.27y;18.616,38.78,.03b;5.278,46,.08y;5.242,-8.2,.13b;7.655,5.22,.34w;5.919,7.41,.5r;1.629,-57.24,.46b;14.064,-60.37,.61b;19.846,8.87,.76w;12.443,-63.1,.76b;4.599,16.51,.86o;16.49,-26.43,.96r;13.42,-11.16,.97b;7.755,28.03,1.14o;22.961,-29.62,1.16w;20.69,45.28,1.25w;12.795,-59.69,1.25b;10.139,11.97,1.35b;6.977,-28.97,1.5b;7.577,31.89,1.58w;12.519,-57.11,1.63r;17.56,-37.1,1.63b;5.419,6.35,1.64b;5.438,28.61,1.65b;5.604,-1.2,1.69b;5.679,-1.94,1.77b;5.533,-.3,2.23b;22.137,-46.96,1.74b;12.9,55.96,1.77w;11.062,61.75,1.79y;3.405,49.86,1.79w;7.14,-26.39,1.84w;18.403,-34.38,1.85b;13.792,49.31,1.86b;17.622,-43,1.87w;5.992,44.95,1.9w;16.811,-69.03,1.92o;6.629,16.4,1.92w;20.427,-56.74,1.94b;2.53,89.26,1.98w;6.378,-17.96,1.98b;9.46,-8.66,1.98o;2.12,23.46,2o;.727,-17.99,2.02y;18.921,-26.3,2.05b;14.111,-36.37,2.06o;1.162,35.62,2.06r;.14,29.09,2.06b;17.582,12.56,2.07w;14.845,74.16,2.08o;5.796,-9.67,2.09b;11.818,14.57,2.13w;3.136,40.96,2.12b;.945,60.72,2.47b;.675,56.54,2.23o;.153,59.15,2.27w;1.43,60.24,2.68w;1.907,63.67,3.37b;13.399,54.93,2.04w;11.031,56.38,2.37w;11.897,53.69,2.44w;12.257,57.03,3.31w;20.37,40.26,2.23w;20.77,33.97,2.46o;19.512,27.96,3.1o;19.75,45.13,2.87b;17.943,51.49,2.23o;17.507,52.3,2.79y;21.736,9.88,2.39o;23.063,28.08,2.42r;23.079,15.21,2.48b;.22,15.18,2.84b;15.578,26.71,2.23w;14.75,27.07,2.37o;16.005,-22.62,2.32b;16.091,-19.81,2.62b;15.981,-26.11,2.89b;16.836,-34.29,2.29o;16.598,-28.22,2.82b;16.353,-25.59,2.88b;16.864,-38.05,3b;16.91,-42.36,3.6o;17.203,-43.24,3.3w;17.793,-40.13,3w;17.708,-39.03,2.4b;17.513,-37.3,2.7b;18.35,-29.83,2.7o;18.466,-25.42,2.8o;19.043,-29.88,2.6w;18.761,-26.99,3.2b;19.116,-27.67,3.3o;18.097,-30.42,3o;19.771,10.61,2.72o;19.922,6.41,3.7y;18.983,32.69,3.25b;18.835,33.36,3.5b;17.173,-15.72,2.43w;16.619,-10.57,2.54b;15.738,6.43,2.6o;14.848,-16.04,2.75w;15.283,-9.38,2.61b;12.263,-17.54,2.58b;12.498,-16.52,2.94w;12.573,-23.4,2.65y;12.169,-22.62,3o;13.036,10.96,2.85y;12.694,-1.45,2.74w;12.934,38.32,2.9w;16.504,21.49,2.78y;16.688,31.6,2.8y;10.333,19.84,2o;11.235,20.52,2.56w;13.911,18.4,2.68y;14.535,38.31,3w;15.032,40.39,3.5y'.split(';').map(q => { const a = q.split(','); return [+a[0], +a[1], parseFloat(a[2]), a[2].slice(-1)]; });
  const STARC = { b: [.72, .83, 1.15], w: [.95, .97, 1.05], y: [1.1, .98, .78], o: [1.15, .84, .56], r: [1.2, .68, .42] };
  const LAT = 27.99 * Math.PI / 180;
  // 赤道坐标 -> 当地天空方向
  const skyDir = SKI.skyDir = (raH, decD, lst) => { const H = (lst - raH) * Math.PI / 12, d = decD * Math.PI / 180, cd = Math.cos(d), sd = Math.sin(d); return [-cd * Math.sin(H), sd * Math.sin(LAT) + cd * Math.cos(LAT) * Math.cos(H), -(sd * Math.cos(LAT) - cd * Math.sin(LAT) * Math.cos(H))]; };
  SKI.azel = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };

  const UNIT = { uH: 0, uN: 1, uNearA: 2, uNearB: 3, uFarA: 4, uFarB: 5, uNoise: 6, uSky: 7, uShad: 8, uAtlas: 9, uTrk: 10, uTrkF: 11, uT: 12, uB: 13, uZ: 13, uD: 14, uPrev: 14, uHn: 12, uHf: 13, uRI: 14, uRlf: 15, uV: 15, uS: 16 };
  const QUALITY = { low: { ms: 0, sh: 1024, blur: 0, snow: .35, puff: .5, lite: 1 }, mid: { ms: 2, sh: 1536, blur: 6, snow: .65, puff: .8 }, high: { ms: 4, sh: 2048, blur: 10, snow: 1, puff: 1 } };
  // 画质档：[料子档, 画多少百万像素, 画布最多多少百万像素]。按像素算而不是按屏幕的几成算，
  // 不然 2560×1600 的笔记本在同一档要画的是 1080p 的两倍。画布比屏幕小的部分由浏览器放大，文字是网页的，不受影响
  const STEPS = [['high', 4, 4.2], ['high', 2.7, 4.2], ['mid', 2.1, 3.2], ['mid', 1.45, 2.4], ['low', 1.15, 2], ['low', .8, 1.6], ['low', .55, 1.3], ['low', .36, 1]], FIXED = { high: 0, mid: 2, low: 5 };
  // 从哪一档起步：看显卡的名字。集成显卡从低档起，免得一开局先卡上十几秒
  const startStep = n => { n = String(n || ''); if (/RTX|GTX|Radeon(\(TM\))? (RX|Pro)|Arc\(TM\) [AB]\d|Apple M\d/i.test(n)) return 0; if (/Intel|UHD|Iris|Radeon|Vega|Mali|Adreno|PowerVR|SwiftShader|llvmpipe|Basic Render/i.test(n)) return 5; return 3; };
  // 太慢时该跳到第几档：按超了几倍直接跳，一档一档试要卡上十几秒。px：屏幕一共多少百万像素，画不到那么多的档等于没变，跳过
  const slower = (lv, ms, px, goal = 11.5) => { const now = Math.min(STEPS[lv][1], px), want = now * Math.max(.3, Math.min(.86, goal / ms)); let i = lv + 1; while (i < STEPS.length - 1 && Math.min(STEPS[i][1], px) > want * 1.12) i++; return Math.min(i, STEPS.length - 1); };
  // 有余量时该升到第几档：显卡热过一阵会降频，凉下来以后一次升回去，不用一局升一档。按像素和料子估算升上去要多久，留足余量
  const quicker = (lv, ms, px, goal = 8) => { const mat = q => ({ low: 1, mid: 1.35, high: 1.8 })[STEPS[q][0]], cost = q => Math.min(STEPS[q][1], px) * mat(q); for (let i = 0; i < lv - 1; i++) if (ms * cost(i) / cost(lv) < goal) return i; return Math.max(0, lv - 1); };
  const LV = 12, SP0 = .5, STR = 16;

  class Renderer {
    constructor(canvas) {
      const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error($t('这台设备的浏览器不支持 WebGL2'));
      if (!gl.getExtension('EXT_color_buffer_float')) throw new Error($t('显卡不支持浮点渲染'));
      this.canvas = canvas; gl.getExtension('OES_texture_float_linear'); this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      const dbg = gl.getExtension('WEBGL_debug_renderer_info'); this.gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : ''; this.tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.par = gl.getExtension('KHR_parallel_shader_compile');
      this.P = {}; this.mesh = {}; this.mp = 4; this.cmp = 4.2; this.gpuMs = 0; this.q = null; this.quality = 'high'; this.stampsN = []; this.stampsF = []; this.puffs = new Float32Array(1400 * 12); this.nPuff = 0; this.grains = new Float32Array(5600 * 8); this.nGrain = 0; this.moonV = 0;
      this.empty = gl.createVertexArray();
    }
    // ---------- 着色器 ----------
    compile() {
      const gl = this.gl, mk = (v, f) => { const p = gl.createProgram(), a = gl.createShader(gl.VERTEX_SHADER), b = gl.createShader(gl.FRAGMENT_SHADER); gl.shaderSource(a, v); gl.shaderSource(b, f); gl.compileShader(a); gl.compileShader(b); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); return { p, a, b, v, f }; };
      const L = { terrain: [SH.terrainVS, SH.terrainFS], tdepth: [SH.terrainVS, SH.depthFS], obj: [SH.objVS, SH.objFS], vel: [SH.velVS, SH.velFS], odepth: [SH.objVS, SH.depthFS], stat: [SH.fullVS, SH.statFS], relief: [SH.fullVS, SH.reliefFS], track: [SH.trackVS, SH.trackFS], bake: [SH.fullVS, SH.bakeFS], sky: [SH.fullVS, SH.skyFS], star: [SH.starVS, SH.starFS], cloud: [SH.cloudVS, SH.cloudFS], snow: [SH.snowVS, SH.snowFS], haze: [SH.hazeVS, SH.hazeFS], grain: [SH.grainVS, SH.grainFS], part: [SH.partVS, SH.partFS], veil: [SH.veilVS, SH.veilFS], rib: [SH.ribVS, SH.ribFS], copy: [SH.fullVS, SH.copyFS], acc: [SH.fullVS, SH.accFS], taa: [SH.fullVS, SH.taaFS], down: [SH.fullVS, SH.downFS], up: [SH.fullVS, SH.upFS], final: [SH.fullVS, SH.finalFS] };
      const lite = f => f.replace('precision', '#define LITE\nprecision'); L.terrainL = [SH.terrainVS, lite(SH.terrainFS)]; L.objL = [SH.objVS, lite(SH.objFS)];   // 集成显卡用的轻量版
      for (const k in L) this.P[k] = mk(...L[k]);
    }
    ready() { return !this.par || Object.values(this.P).every(q => q.u || this.gl.getProgramParameter(q.p, this.par.COMPLETION_STATUS_KHR)); }
    link() {
      const gl = this.gl;
      for (const k in this.P) {
        const q = this.P[k]; if (q.u) continue;
        if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) { const e = gl.getShaderInfoLog(q.a) || gl.getShaderInfoLog(q.b) || gl.getProgramInfoLog(q.p); throw new Error(`shader ${k}: ${e}`); }
        q.u = {}; gl.useProgram(q.p);
        for (let i = 0, n = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS); i < n; i++) {
          const a = gl.getActiveUniform(q.p, i), nm = a.name.replace('[0]', ''), l = gl.getUniformLocation(q.p, a.name); q.u[nm] = { l, t: a.type };
          if (nm in UNIT) gl.uniform1i(l, UNIT[nm]);
        }
      }
    }
    use(name, vals) { const q = (this.Q && this.Q.lite && this.P[name + 'L']) || this.P[name]; this.gl.useProgram(q.p); this.cur = q; if (vals) this.set(vals); return q; }
    set(vals) {
      const gl = this.gl, u = this.cur.u;
      for (const k in vals) {
        const e = u[k], v = vals[k]; if (!e) continue;
        switch (e.t) {
          case gl.FLOAT: v.length ? gl.uniform1fv(e.l, v) : gl.uniform1f(e.l, v); break; case gl.INT: gl.uniform1i(e.l, v); break; case gl.INT_VEC2: gl.uniform2iv(e.l, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(e.l, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(e.l, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(e.l, v); break; case gl.FLOAT_MAT3: gl.uniformMatrix3fv(e.l, false, v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(e.l, false, v); break;
        }
      }
    }
    tex(unit, target, t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, t); }
    mk2D(fmt, w, h, o) { // 建一张不可变贴图
      const gl = this.gl, t = gl.createTexture(); o = o || {}; this.tex(15, gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, o.mips || 1, fmt, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.near ? gl.NEAREST : o.mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, o.near ? gl.NEAREST : gl.LINEAR);
      const w_ = o.rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w_); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w_); if (o.an && this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, o.an);
      return t;
    }
    fbo(color, depth) { const gl = this.gl, f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (color) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0); if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); return f; }
    full() { const gl = this.gl; gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }

    // ---------- 一次性资源 ----------
    async init(world, step, busy) {   // busy：显卡那边编译着色器的时候，处理器先去干别的活
      const gl = this.gl; this.w = world; this.compile(); await step(.05, $t('编译着色器'));
      this.initNoise(); await step(.12, $t('生成雪面纹理')); this.initGrid(); this.initMisc();
      if (busy) await busy(); while (!this.ready()) await step(.16, $t('编译着色器'), 30); this.link(); await step(.3, $t('读取珠峰高程')); this.initRelief();
      await this.initStatic(step);
      this.lv = []; for (let n = 0; n < LV; n++) this.lv.push({ n, sp: SP0 * 2 ** n, gx: null, gz: 0, ok: 0, row: null, skip: false, H: new Float32Array(65536), N: new Float32Array(65536 * 4), S: new Uint8Array(65536 * 4) });
      const arr = (f, lin) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, f, 256, 256, LV); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, lin ? gl.LINEAR : gl.NEAREST); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null); return t; };
      this.tH = arr(gl.R32F, false); this.tN = arr(gl.RGBA16F, true); this.tS = arr(gl.RGBA8, true);
      this.setQuality(this.quality);
    }
    initNoise() {
      const gl = this.gl, N = 512, out = new Float32Array(N * N * 4), f = (x, y, P, s) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); const k = (a, b) => NT[(((b % P + P) % P) * 157 + ((a % P + P) % P) * 31 + s) & 65535]; const a = k(i, j), b = k(i + 1, j), c = k(i, j + 1), d = k(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
      const A = new Float32Array(N * N), B = new Float32Array(N * N);
      for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) { let a = 0, b = 0, w = .5; for (let o = 0, P = 4; o < 6; o++, P *= 2) { a += w * f(x * P / N, y * P / N, P, o * 977 + 11); b += w * f(x * P * 2 / N, y * P * 2 / N, P * 2, o * 641 + 4001); w *= .54; } A[k] = a; B[k] = b; }
      const norm = a => { let m = 0, v = 0; for (const q of a) m += q; m /= a.length; for (const q of a) v += (q - m) * (q - m); v = Math.sqrt(v / a.length); for (let i = 0; i < a.length; i++) a[i] = .5 + (a[i] - m) / v * .16; }; norm(A); norm(B);
      let rms = 0; for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) { const dx = A[y * N + (x + 1) % N] - A[y * N + (x + N - 1) % N], dy = A[((y + 1) % N) * N + x] - A[((y + N - 1) % N) * N + x]; out[k * 4] = -dx; out[k * 4 + 1] = -dy; out[k * 4 + 2] = sat(A[k]); out[k * 4 + 3] = sat(B[k]); rms += dx * dx + dy * dy; }
      rms = .42 / Math.sqrt(rms / (N * N)); for (let k = 0; k < N * N; k++) { out[k * 4] *= rms; out[k * 4 + 1] *= rms; }
      this.tNoise = this.mk2D(gl.RGBA16F, N, N, { mips: 10, rep: 1, an: 8 }); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RGBA, gl.FLOAT, out); gl.generateMipmap(gl.TEXTURE_2D);
    }
    initRelief() { // 四层可平铺的高度图：0 硬雪壳 1 软雪 2 碎冰 3 碎石
      const gl = this.gl, A = gl.TEXTURE_2D_ARRAY, t = this.tRlf = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(A, t); gl.texStorage3D(A, 11, gl.RGBA16F, 1024, 1024, 4); gl.texParameteri(A, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(A, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (this.aniso) gl.texParameterf(A, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); gl.bindTexture(A, null);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); this.use('relief'); this.tex(6, gl.TEXTURE_2D, this.tNoise); gl.viewport(0, 0, 1024, 1024); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); for (let k = 0; k < 4; k++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, k); this.set({ uMode: k }); this.full(); } gl.deleteFramebuffer(f); this.tex(15, A, t); gl.generateMipmap(A);
    }
    initGrid() { // 249×249 顶点；8×8 个块；内圈挖空有四种错位
      const gl = this.gl, W = 249, v = new Uint8Array(W * W * 2); for (let j = 0, k = 0; j < W; j++) for (let i = 0; i < W; i++) { v[k++] = i; v[k++] = j; }
      this.gridV = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.gridV); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); this.gridVar = {};
      for (const key of ['full', '62,62', '63,62', '62,63', '63,63']) {
        const h = key === 'full' ? null : key.split(',').map(Number), idx = [], rng_ = [];
        for (let bj = 0; bj < 8; bj++) for (let bi = 0; bi < 8; bi++) { const s = idx.length; for (let j = bj * 31; j < bj * 31 + 31; j++) for (let i = bi * 31; i < bi * 31 + 31; i++) { if (h && i >= h[0] && i < h[0] + 124 && j >= h[1] && j < h[1] + 124) continue; const a = j * W + i; (i + j) & 1 ? idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1) : idx.push(a, a + W, a + W + 1, a, a + W + 1, a + 1); } rng_.push([s, idx.length - s]); }
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.gridV); gl.enableVertexAttribArray(0); gl.vertexAttribIPointer(0, 2, gl.UNSIGNED_BYTE, 0, 0); const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW); this.gridVar[key] = { vao, r: rng_ };
      }
      gl.bindVertexArray(null);
    }
    initMisc() {
      const gl = this.gl, vao = (buf, sets, idx) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (const [l, n, st, off, div] of sets) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, st * 4, off * 4); if (div) gl.vertexAttribDivisor(l, 1); } if (idx) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx); gl.bindVertexArray(null); return a; };
      { // 云海：由近到远加密的圆盘
        const v = [], ix = [], A = 220, R = 116; for (let j = 0; j <= R; j++) { const r = j === 0 ? 0 : 60 * Math.pow(430000 / 60, (j - 1) / (R - 1)); for (let i = 0; i <= A; i++) v.push(i / A * Math.PI * 2, r); } for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; ix.push(a, a + 1, a + A + 1, a + 1, a + A + 2, a + A + 1); }
        const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.bindVertexArray(null); const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); this.cloud = { vao: vao(b, [[0, 2, 2, 0]], e), n: ix.length };
      }
      this.bStar = gl.createBuffer(); this.vStar = vao(this.bStar, [[0, 4, 7, 0], [1, 3, 7, 4]]); this.nStar = 0;
      this.bPuff = gl.createBuffer(); this.vPuff = vao(this.bPuff, [[0, 4, 12, 0, 1], [1, 4, 12, 4, 1], [2, 4, 12, 8, 1]]);
      this.bGrain = gl.createBuffer(); this.vGrain = vao(this.bGrain, [[0, 4, 8, 0, 1], [1, 4, 8, 4, 1]]);
      this.bVeil = gl.createBuffer(); this.vVeil = vao(this.bVeil, [[0, 3, 8, 0], [1, 4, 8, 3], [2, 1, 8, 7]]);
      this.bTrk = gl.createBuffer(); this.vTrk = vao(this.bTrk, [[0, 2, 8, 0], [1, 2, 8, 2], [2, 4, 8, 4]]);
      this.trk = [[2048, 64, 4], [1024, 256, 16]].map(([px, size, tile]) => { const t = this.mk2D(gl.RG8, px, px, { mips: Math.log2(px) + 1, rep: 1, an: 8 }); return { t, f: this.fbo(t), px, size, tile, cx: null, cz: null, dirty: true }; });
      const at = this.atlas = SKI.drawAtlas(); SKI.drawDecks(at, 0, 0); this.deckKey = '0,0'; this.tAtlas = this.mk2D(gl.SRGB8_ALPHA8, 4096, 1536, { mips: 12, an: 16 }); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, at); gl.generateMipmap(gl.TEXTURE_2D);
      this.tSky = gl.createTexture(); this.tex(7, gl.TEXTURE_CUBE_MAP, this.tSky); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 11, gl.R11F_G11F_B10F, 1024, 1024); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      this.fSky = []; for (let k = 0; k < 6; k++) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + k, this.tSky, 0); this.fSky.push(f); }
    }
    async initStatic(step) { // 整片区域的高度、岩石、遮挡
      const gl = this.gl, w = this.w, o = {}, keep = w.routes; w.routes = []; this.st = {};
      for (const [k, G, sp] of [['Near', w.near, 25], ['Far', w.far, 150]]) {
        const n = G.n, H = new Float32Array(n * n), R = new Uint8Array(n * n * 2);
        for (let j = 0, q = 0; j < n; j++) { for (let i = 0; i < n; i++, q++) { w.sample(G.x0 + i * G.step, G.z0 + j * G.step, sp, o); H[q] = o.h; R[q * 2] = o.rock * 255; R[q * 2 + 1] = o.ice * 255; } if (j % 160 === 159) await step((k === 'Near' ? .32 : .5) + j / n * .17, $t('读取珠峰高程')); }
        const tH = this.mk2D(gl.R32F, n, n, { near: 1 }); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RED, gl.FLOAT, H); const tR = this.mk2D(gl.RG8, n, n); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RG, gl.UNSIGNED_BYTE, R);
        const A = this.mk2D(gl.RGBA16F, n, n), B = this.mk2D(gl.RGBA8, n, n); this.st[k] = { n, H, tH, tR, A, B, fA: this.fbo(A), fB: this.fbo(B), R: [G.x0, G.z0, G.step * n, .5 / n] };
      }
      w.routes = keep; this.common = { uNearR: this.st.Near.R, uFarR: this.st.Far.R };
      this.bakeStat(1, [0, 1, 0]);
    }
    bakeStat(mode, moon) {
      const gl = this.gl, s = this.st; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); this.use('stat', { uNearR: s.Near.R, uFarR: s.Far.R, uMoonDir: moon, uMode: mode });
      this.tex(12, gl.TEXTURE_2D, s.Near.tH); this.tex(13, gl.TEXTURE_2D, s.Far.tH);
      for (const k of ['Near', 'Far']) { this.tex(14, gl.TEXTURE_2D, s[k].tR); this.set({ uFar: k === 'Far' ? 1 : 0 }); gl.bindFramebuffer(gl.FRAMEBUFFER, mode ? s[k].fB : s[k].fA); gl.viewport(0, 0, s[k].n, s[k].n); this.full(); }
    }

    // ---------- 每关一次：天空、星星、月影 ----------
    setSky(E) {
      const gl = this.gl; this.E = E; this.bakeStat(0, E.moonDir);
      const gn = skyDir(192.86 / 15, 27.13, E.lst), gc = skyDir(266.4 / 15, -28.94, E.lst); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); this.use('bake', Object.assign({ uGalN: gn, uGalC: gc, uNeb: [[18.06, -24.4], [18.31, -13.8], [20.98, 44.3], [16.45, -24.5]].flatMap(([a, b]) => skyDir(a, b, E.lst)) })); this.tex(6, gl.TEXTURE_2D, this.tNoise);
      const F = [[0, 0, -1, 0, -1, 0, 1, 0, 0], [0, 0, 1, 0, -1, 0, -1, 0, 0], [1, 0, 0, 0, 0, 1, 0, 1, 0], [1, 0, 0, 0, 0, -1, 0, -1, 0], [1, 0, 0, 0, -1, 0, 0, 0, 1], [-1, 0, 0, 0, -1, 0, 0, 0, -1]];
      gl.viewport(0, 0, 1024, 1024); this.tex(7, gl.TEXTURE_CUBE_MAP, null); for (let k = 0; k < 6; k++) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.fSky[k]); this.set({ uFace: F[k] }); this.full(); } this.tex(7, gl.TEXTURE_CUBE_MAP, this.tSky); gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
      const v = [], r = rng(77), V = SKI.V; for (const [ra, de, m, c] of BRIGHT) { const d = skyDir(ra, de, E.lst); if (d[1] > -.05) v.push(...d, Math.pow(2.512, -m) * 3.1 + .12, ...STARC[c]); }
      for (let i = 0; i < 24000; i++) { let d; do { const z = r() * 2 - 1, a = r() * 6.283, h = Math.sqrt(1 - z * z); d = [h * Math.cos(a), z, h * Math.sin(a)]; } while (r() > .16 + .9 * Math.exp(-Math.abs(V.dot(d, gn)) / .16) * (.55 + .45 * V.dot(d, gc))); const c = STARC['bbwwwyyor'[r() * 9 | 0]]; if (d[1] > -.05) v.push(...d, .035 + .55 * Math.pow(r(), 14) + .12 * Math.pow(r(), 3), ...c); }
      for (const p of E.planets || []) v.push(...p.d, p.b, ...(p.c || [1.05, 1, .9]));
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bStar); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); this.nStar = v.length / 7;
    }
    envU(E, t) { return { uFace: this.faceT || (this.faceT = SKI.faceTable()), uSuit: this.suitT || (this.suitT = SKI.suitTable()), uRoom: E.room || [0, 0, 0, 0], uTime: t, uDawn: E.dawn || 0, uDay: E.day || 0, uWind: E.wind || 0, uFlap: E.flap === undefined ? t * (5 + (E.wind || 0) * 5) : E.flap, uGlow: E.glow === undefined ? 1 : E.glow, uBolt: E.bolt || 0, uSunY: E.sunY === undefined ? 9999 : E.sunY, uCover: E.cover || 0, uWd: E.wd || [.96, .28], uMoonDir: E.moonDir, uMoonCol: E.moonCol, uZen: E.zen || [.00035, .00085, .0027], uHor: E.hor || [.0030, .0056, .0108], uAmb: E.amb || [1, 1, 1], uMilk: E.milk === undefined ? 1 : E.milk, uFog: E.fog || [1 / 30000, 3500], uMist: E.mist || [0, 1, 0, 0] }; }

    // ---------- 地形网格 ----------
    resetTerrain() { for (const l of this.lv) l.gx = null; }
    fillLevel(l, x0, x1, z0, z1) {
      const gl8 = this.gl.UNSIGNED_BYTE, w = this.w, o = this._o || (this._o = {}), { sp, H, N } = l, E = this._e || (this._e = new Float32Array(65536 * 2));
      const t = this._t || (this._t = this.lv.map(() => new Float32Array(65536 * 2)));
      const X = t[l.n];
      for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) { const k = (j & 255) << 8 | (i & 255); H[k] = w.sample(i * sp, j * sp, sp, o); X[k * 2] = o.rock > .02 ? o.rock : -o.on; X[k * 2 + 1] = o.deep > .02 ? 1 + o.deep : o.ice; const q = k * 4, Z = l.S; Z[q] = o.pow * 255; Z[q + 1] = o.crust * 255; Z[q + 2] = o.rub * 255; Z[q + 3] = o.grav * 255; }
      const a0 = Math.max(x0 - 1, l.gx - 2), a1 = Math.min(x1 + 1, l.gx + 252), b0 = Math.max(z0 - 1, l.gz - 2), b1 = Math.min(z1 + 1, l.gz + 252), q = .5 / sp;
      for (let j = b0; j < b1; j++) for (let i = a0; i < a1; i++) {
        const J = (j & 255) << 8, k = J | (i & 255), gx = (H[J | ((i - 1) & 255)] - H[J | ((i + 1) & 255)]) * q, gz = (H[((j - 1) & 255) << 8 | (i & 255)] - H[((j + 1) & 255) << 8 | (i & 255)]) * q, s = 1 / Math.sqrt(1 + gx * gx + gz * gz);
        N[k * 4] = gx * s; N[k * 4 + 1] = gz * s; N[k * 4 + 2] = X[k * 2]; N[k * 4 + 3] = X[k * 2 + 1];
      }
      this.upload(this.tH, l.n, H, x0, x1, z0, z1, 'RED'); this.upload(this.tN, l.n, N, a0, a1, b0, b1, 'RGBA'); this.upload(this.tS, l.n, l.S, x0, x1, z0, z1, 'RGBA', gl8);
    }
    upload(t, layer, data, x0, x1, z0, z1, fmt, type) {
      const gl = this.gl, seg = (a, b) => { if (b - a >= 256) return [[0, 256]]; const s = a & 255, n = b - a; return s + n <= 256 ? [[s, n]] : [[s, 256 - s], [0, s + n - 256]]; };
      gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 256); gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, 256);
      for (const [z, h] of seg(z0, z1)) for (const [x, w] of seg(x0, x1)) { gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, z); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, x, z, layer, w, h, 1, gl[fmt], type || gl.FLOAT, data); }
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    }
    updateTerrain(cam) {
      this.fine = [2, 1].map(f => { const sp = SP0 / (1 << f); return { f, sp, gx: 2 * Math.floor(cam[0] / (2 * sp)) - 124, gz: 2 * Math.floor(cam[2] / (2 * sp)) - 124 }; });
      // 镜头一下子跳远（按 R 回去、结算回放）时整片都要重算，一口气算完会停两三百毫秒：
      // 从远到近分几帧补，近处没补好之前先用远一级的网格顶着。镜头飞得高时，最细的几级根本看不出来，不算也不画
      const high = Math.max(0, cam[1] - this.w.height(cam[0], cam[2])), all = this.lv.every(l => l.gx === null);
      for (const l of this.lv) {
        const gx = 2 * Math.floor(cam[0] / (2 * l.sp)) - 124, gz = 2 * Math.floor(cam[2] / (2 * l.sp)) - 124, r = 124 * l.sp; l.skip = l.n < 6 && r < high * (l.skip ? .75 : .6);
        if (l.skip) { l.gx = gx; l.gz = gz; l.ok = 0; l.row = null; continue; }
        if (all || l.gx === null) { l.gx = gx; l.gz = gz; l.ok = 2; l.row = null; this.fillLevel(l, gx - 3, gx + 253, gz - 3, gz + 253); continue; }
        const dx = gx - l.gx, dz = gz - l.gz, far = Math.max(Math.abs(dx), Math.abs(dz));
        if (l.ok === 0 ? l.row === null || far > 40 : far > 100) { l.gx = gx; l.gz = gz; l.ok = 0; l.row = gz - 3; continue; }
        if (l.ok === 0) continue; l.ok = 2; if (!far) continue; const ox = l.gx, oz = l.gz; l.gx = gx; l.gz = gz;
        if (dx) this.fillLevel(l, dx > 0 ? ox + 253 : gx - 3, dx > 0 ? gx + 253 : ox - 3, gz - 3, gz + 253); if (dz) this.fillLevel(l, gx - 3, gx + 253, dz > 0 ? oz + 253 : gz - 3, dz > 0 ? gz + 253 : oz - 3);
      }
      const t0 = performance.now(); fill: for (let n = LV - 1; n >= 0; n--) { const l = this.lv[n]; if (l.ok !== 0 || l.row === null) continue; while (l.row < l.gz + 253) { const b = Math.min(l.row + 24, l.gz + 253); this.fillLevel(l, l.gx - 3, l.gx + 253, l.row, b); l.row = b; if (performance.now() - t0 > 5) break fill; } l.row = null; l.ok = 1; }
      let k = LV; while (k > 0 && this.lv[k - 1].ok === 2) k--; this.low = k;   // 从第几级开始是补好了的
    }
    drawTerrain(vp, planes, from, to, cam) { // from 为负数时先画两级细分网格
      const gl = this.gl; this.tris = 0; if (this.low > 0) from = Math.max(from, this.low); for (let n = from; n < to; n++) {
        const F = n < 0 ? this.fine[n + 2] : null, l = F || this.lv[n], base = this.lv[F ? 0 : n], f = F ? F.f : 0, sp = l.sp, rx = l.gx * sp - cam[0], rz = l.gz * sp - cam[2]; let G;
        if (n === from) G = this.gridVar.full; else { const a = n <= 0 ? this.fine[n + 1] : this.lv[n - 1]; G = this.gridVar[`${a.gx / 2 - l.gx},${a.gz / 2 - l.gz}`]; if (!G) continue; }
        const q = 1 << f; this.set({ uLv: Math.max(n, 0), uFine: f, uSp: sp, uYRel: -cam[1], uTop: n === LV - 1 ? 1 : 0, uORel: [rx, rz], uG: [l.gx, l.gz], uUV0: F ? [((l.gx >> f) & 255) + (l.gx & (q - 1)) / q, ((l.gz >> f) & 255) + (l.gz & (q - 1)) / q] : [l.gx & 255, l.gz & 255], uUV1: [(l.gx >> 1) & 255, (l.gz >> 1) & 255] }); gl.bindVertexArray(G.vao);
        let s = -1, c = 0; const flush = () => { if (c) { gl.drawElements(gl.TRIANGLES, c, gl.UNSIGNED_SHORT, s * 2); this.tris += c / 3; } s = -1; c = 0; };
        for (let b = 0; b < 64; b++) {
          const [st, ct] = G.r[b]; if (!ct) continue; const bi = b & 7, bj = b >> 3; let lo = 1e9, hi = -1e9; const H = base.H;
          for (let j = 0; j <= 31; j += 6) { const J = (((l.gz + bj * 31 + Math.min(31, j)) >> f) & 255) << 8; for (let i = 0; i <= 31; i += 6) { const h = H[J | (((l.gx + bi * 31 + Math.min(31, i)) >> f) & 255)]; if (h < lo) lo = h; if (h > hi) hi = h; } }
          const m = Math.max(sp, F ? .5 : 0) * 5 + 3 + (sp > 60 ? 190 : 0) + (sp > 400 ? 1100 : 0); if (box(planes, rx + bi * 31 * sp, lo - m - cam[1], rz + bj * 31 * sp, rx + (bi + 1) * 31 * sp, hi + m - cam[1], rz + (bj + 1) * 31 * sp)) { if (s < 0) { s = st; c = ct; } else if (s + c === st) c += ct; else { flush(); s = st; c = ct; } } else flush();
        }
        flush();
      }
    }

    // ---------- 物件 ----------
    // 每帧改形状的网格（会弯的手）：只换顶点
    setVerts(name, v) { const gl = this.gl, m = this.mesh[name]; if (m) { gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, v); } }
    addMesh(name, m) {
      if (m.low) this.addMesh(name + '~', m.low);
      const gl = this.gl, old = this.mesh[name]; if (old) { gl.deleteBuffer(old.vb); gl.deleteBuffer(old.ib); if (old.wb) gl.deleteBuffer(old.wb); gl.deleteVertexArray(old.va); gl.deleteVertexArray(old.vs); }
      const vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.v, m.live ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW); const wb = m.sk ? gl.createBuffer() : null; if (wb) { gl.bindBuffer(gl.ARRAY_BUFFER, wb); gl.bufferData(gl.ARRAY_BUFFER, m.b, gl.STATIC_DRAW); }
      const mk = () => { const va = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, vb); [[0, 3, 0], [1, 3, 3], [2, 2, 6], [3, 4, 8], [4, 4, 12]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, STR * 4, o * 4); }); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let k = 0; k < 4; k++) { gl.enableVertexAttribArray(5 + k); gl.vertexAttribPointer(5 + k, 4, gl.FLOAT, false, 64, k * 16); gl.vertexAttribDivisor(5 + k, 1); } if (wb) { gl.bindBuffer(gl.ARRAY_BUFFER, wb); gl.enableVertexAttribArray(9); gl.vertexAttribPointer(9, 4, gl.UNSIGNED_BYTE, false, 8, 0); gl.enableVertexAttribArray(10); gl.vertexAttribPointer(10, 4, gl.UNSIGNED_BYTE, true, 8, 4); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bindVertexArray(null); return [va, b]; };
      let r = 0; for (let k = 0; k < m.v.length; k += STR) r = Math.max(r, Math.hypot(m.v[k], m.v[k + 1], m.v[k + 2]));
      const [va, b] = mk(), [vs, bs] = mk(); this.mesh[name] = { vb, ib, wb, sk: m.sk ? 1 : 0, B: null, va, b, vs, bs, n: m.n, low: m.low ? name + '~' : null, lk: m.lk, t: m.i instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, r, A: { d: new Float32Array(64), n: 0 }, S: { d: new Float32Array(64), n: 0 } };
    }
    decks(ski, board, suit) { const k = `${ski},${board},${suit}`; if (k === this.deckKey || !this.atlas) return; this.deckKey = k; SKI.drawDecks(this.atlas, ski, board, suit); const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + 9); gl.bindTexture(gl.TEXTURE_2D, this.tAtlas); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.atlas); gl.generateMipmap(gl.TEXTURE_2D); }
    begin() { for (const k in this.mesh) this.mesh[k].A.n = this.mesh[k].S.n = 0; this.gear = []; this.nPuff = this.nGrain = 0; this.veil = null; }
    // rec：16 个数。shadow: 0 不投影 1 投影 2 只投影不画
    // bones：蒙皮网格这一帧的骨头（一个名字一帧只摆一个人）
    add(name, rec, shadow, bones) {
      let m = this.mesh[name]; if (!m) return; if (m.sk) { if (!bones) return; for (let q = m; q; q = q.low ? this.mesh[q.low] : null) q.B = bones; } const c = this.cam, x = rec[12] - c[0], y = rec[13] - c[1], z = rec[14] - c[2], s = m.r * Math.max(Math.hypot(rec[0], rec[1], rec[2]), Math.hypot(rec[4], rec[5], rec[6]), Math.hypot(rec[8], rec[9], rec[10])), d2 = x * x + y * y + z * z;
      const push = L => { if (L.n * 16 + 16 > L.d.length) { const q = new Float32Array(L.d.length * 2); q.set(L.d); L.d = q; } L.d.set(rec, L.n++ * 16); };
      while (m.low && d2 > Math.pow((m.lk || 13) * s, 2)) m = this.mesh[m.low];
      if (shadow && d2 < 210 * 210) push(m.S); if (shadow !== 2 && d2 < Math.pow(120 + s * 700, 2) && (m.sk || sphere(this.planes, x, y, z, s))) push(m.A);   // 蒙皮的不剔除：骨头会把它带离原点
    }
    addGear(name, rec, near, bones) { this.gear.push([name, rec, near, bones]); }
    bones(B) { const e = this.cur.u; if (!e.uSkin) return; const v = B ? 1 : 0; this.gl.uniform1f(e.uSkin.l, v); if (B) this.gl.uniform4fv(e.uBn.l, B); }
    drawObjs(L) { const gl = this.gl; let on = 1; for (const k in this.mesh) { const m = this.mesh[k], q = m[L]; if (!q.n) continue; if (m.sk || on) { this.bones(m.sk ? m.B : null); on = m.sk; } gl.bindVertexArray(L === 'A' ? m.va : m.vs); gl.bindBuffer(gl.ARRAY_BUFFER, L === 'A' ? m.b : m.bs); gl.bufferData(gl.ARRAY_BUFFER, q.d.subarray(0, q.n * 16), gl.STREAM_DRAW); gl.drawElementsInstanced(gl.TRIANGLES, m.n, m.t, 0, q.n); } }

    // ---------- 雪痕 ----------
    // 在 (x,z) 压一个印子：方向 (dx,dz)，半宽 半长，沟深 堆雪 0..1，类型 0 板痕 1 脚印 2 爪印
    stamp(x, z, dx, dz, hw, hl, depth, pile, kind, frac, farToo) {
      const go = (T, L, w, l, d, p) => { const S = T.size, u = x / S, v = z / S, cu = u - Math.floor(u), cv = v - Math.floor(v), m = (l + w) / S; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const X = cu + a, Z = cv + b; if (X < -m || X > 1 + m || Z < -m || Z > 1 + m) continue; const ax = dx * l / S, az = dz * l / S, bx = -dz * w / S, bz = dx * w / S, P = (i, j) => L.push(X + bx * i + ax * j, Z + bz * i + az * j, i, j, d, p, kind || 0, frac || .6); P(-1, -1); P(1, -1); P(1, 1); P(-1, -1); P(1, 1); P(-1, 1); } };
      if (Math.abs(x - this.cam[0]) < 32 && Math.abs(z - this.cam[2]) < 32) go(this.trk[0], this.stampsN, hw, hl, depth, pile);
      if (farToo !== 0) { const w = Math.max(hw, .34); go(this.trk[1], this.stampsF, w, Math.max(hl, .3), depth * Math.min(1, hw / w * 1.5), pile * hw / w); }
    }
    updateTracks(cam, decals) { // 镜头移动时，把新露出来的格子清空，再补上本来就有的脚印
      const gl = this.gl; this.trk.forEach((T, k) => {
        const cx = Math.floor(cam[0] / T.tile), cz = Math.floor(cam[2] / T.tile), n = T.size / T.tile, h = n / 2, px = T.px / n, S = k ? this.stampsF : this.stampsN;
        if (cx !== T.cx || cz !== T.cz || T.reset) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, T.f); gl.clearColor(0, 0, 0, 0); gl.enable(gl.SCISSOR_TEST);
          for (let j = cz - h; j < cz + h; j++) for (let i = cx - h; i < cx + h; i++) { if (!T.reset && T.cx !== null && i >= T.cx - h && i < T.cx + h && j >= T.cz - h && j < T.cz + h) continue; gl.scissor(((i % n) + n) % n * px, ((j % n) + n) % n * px, px, px); gl.clear(gl.COLOR_BUFFER_BIT); if (decals) decals(i * T.tile, j * T.tile, T.tile, k); }
          gl.disable(gl.SCISSOR_TEST); T.cx = cx; T.cz = cz; T.reset = false; T.dirty = true;
        }
      });
      this.trk.forEach((T, k) => {
        const S = k ? this.stampsF : this.stampsN; if (S.length) { gl.bindFramebuffer(gl.FRAMEBUFFER, T.f); gl.viewport(0, 0, T.px, T.px); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); this.use('track'); gl.bindVertexArray(this.vTrk); gl.bindBuffer(gl.ARRAY_BUFFER, this.bTrk); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(S), gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, S.length / 8); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); S.length = 0; T.dirty = true; }
        if (T.dirty) { this.tex(10 + k, gl.TEXTURE_2D, T.t); gl.generateMipmap(gl.TEXTURE_2D); T.dirty = false; }
      });
    }
    resetTracks() { for (const T of this.trk) { T.cx = null; T.reset = true; } this.stampsN.length = this.stampsF.length = 0; }

    // 把轨迹的几条带子传给显卡；上一回的先扔掉
    ribbonSets(L) {
      const gl = this.gl; for (const q of this._rib || []) { gl.deleteBuffer(q.b); gl.deleteVertexArray(q.vao); }
      return (this._rib = L.map(A => { const b = gl.createBuffer(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(A), gl.STATIC_DRAW); [[0, 4, 0], [1, 4, 4], [2, 2, 8]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o * 4); }); gl.bindVertexArray(null); return { b, vao, n: A.length / 10 }; }));
    }
    // ---------- 粒子 ----------
    puff(x, y, z, size, r, g_, b, a, type, rot, shade, minPx) { if (this.nPuff * 12 >= this.puffs.length) return; const c = this.cam; this.puffs.set([x - c[0], y - c[1], z - c[2], size, r, g_, b, a, type || 0, rot || 0, shade === undefined ? 1 : shade, minPx || 0], this.nPuff++ * 12); }
    grain(x, y, z, size, sx, sy, sz, a) { if (this.nGrain * 8 >= this.grains.length) return; const c = this.cam; this.grains.set([x - c[0], y - c[1], z - c[2], size, sx, sy, sz, a], this.nGrain++ * 8); }

    // ---------- 画布与画质 ----------
    setQuality(q) {
      const gl = this.gl; this.quality = q; this.Q = QUALITY[q] || QUALITY.high; const n = this.Q.sh; if (this.tShad) { gl.deleteTexture(this.tShad); this.fShad.forEach(f => gl.deleteFramebuffer(f)); }
      this.tShad = gl.createTexture(); this.tex(8, gl.TEXTURE_2D_ARRAY, this.tShad); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, n, n, 2); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      this.fShad = [0, 1].map(k => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.tShad, 0, k); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return f; }); this.sw = 0;
    }
    resize() {
      const gl = this.gl, c = this.canvas, dpr = Math.min(this.maxDpr || 2, g.devicePixelRatio || 1), W0 = Math.max(2, c.clientWidth * dpr), H0 = Math.max(2, c.clientHeight * dpr), cs = Math.min(1, Math.sqrt(this.cmp * 1e6 / (W0 * H0))), W = Math.max(2, Math.round(W0 * cs)), H = Math.max(2, Math.round(H0 * cs)); this.px = W0 * H0 / 1e6; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const k = Math.min(1, Math.sqrt(this.mp * 1e6 / (W * H))), w = Math.max(2, Math.round(W * k / 8) * 8), h = Math.max(2, Math.round(H * k / 8) * 8); if (w === this.sw && h === this.sh && this.msOf === this.Q.ms) return; this.sw = w; this.sh = h; this.msOf = this.Q.ms;
      if (this.RT) { const r = this.RT; [r.cT, r.dT, r.vT, ...r.bl.map(b => b.t), ...r.ac.map(b => b.t), ...r.ta.map(b => b.t)].forEach(t => gl.deleteTexture(t)); [r.f, r.vf, r.ms, ...r.bl.map(b => b.f), ...r.ac.map(b => b.f), ...r.ta.map(b => b.f)].forEach(f => f && gl.deleteFramebuffer(f)); [r.rc, r.rd].forEach(b => b && gl.deleteRenderbuffer(b)); }
      const r = this.RT = {}; r.cT = this.mk2D(gl.RGBA16F, w, h); r.dT = this.mk2D(gl.DEPTH_COMPONENT24, w, h, { near: 1 }); r.f = this.fbo(r.cT, r.dT); r.vT = this.mk2D(gl.RG16F, w, h, { near: 1 }); r.vf = this.fbo(r.vT, r.dT); r.ms = null;
      if (this.Q.ms) { const s = Math.min(this.Q.ms, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)[0] || 0); if (s) { r.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, r.ms); r.rc = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r.rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.RGBA16F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, r.rc); r.rd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r.rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r.rd); } }
      r.bl = []; let bw = w, bh = h; for (let i = 0; i < 6; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); const t = this.mk2D(gl.R11F_G11F_B10F, bw, bh); r.bl.push({ t, f: this.fbo(t), w: bw, h: bh }); }
      const ow = this.ow = Math.max(w, W), oh = this.oh = Math.max(h, H); [r.ac, r.ta] = [0, 1].map(() => [0, 1].map(() => { const t = this.mk2D(gl.RGBA16F, ow, oh); return { t, f: this.fbo(t) }; })); this.accI = 0; this.accOn = false; this.taI = 0; this.taOn = false;
    }

    // ---------- 一帧 ----------
    // 先调 view() 定镜头，再 add 物件，最后 frame()
    view(v) {
      const V = SKI.V; this.v = v; this.cam = v.cam; const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch), f = [sy * cp, sp, -cy * cp], r0 = [cy, 0, sy], u0 = V.cross(r0, f), cr = Math.cos(v.roll || 0), sr = Math.sin(v.roll || 0);
      const r = V.sub(V.mul(r0, cr), V.mul(u0, sr)), u = V.add(V.mul(u0, cr), V.mul(r0, sr)); this.ax = { f, r, u }; this.resize(); const asp = this.sw / this.sh; this.asp = asp; this.view_ = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, 0, 0, 0, 1];
      this.vp = M.mul(M.persp(v.tan, asp, v.near || .2, 500000), this.view_); this.vpN = M.mul(M.persp(v.tan, asp, .035, 500000), this.view_); this.planes = planes(this.vp);
    }
    frame(dt) {
      const gl = this.gl, v = this.v, E = v.env, cam = this.cam, { f, r, u } = this.ax, t = v.time, Q = this.Q, RT = this.RT, T2 = gl.TEXTURE_2D; const env = this.envU(E, t);
      if (this.tq && !this.q && (this.qn = (this.qn || 0) + 1) % 4 === 0) { this.q = gl.createQuery(); gl.beginQuery(this.tq.TIME_ELAPSED_EXT, this.q); this.qOpen = true; }
      this.updateTerrain(cam); this.updateTracks(cam, v.decals);
      this.tex(0, gl.TEXTURE_2D_ARRAY, this.tH); this.tex(1, gl.TEXTURE_2D_ARRAY, this.tN); this.tex(16, gl.TEXTURE_2D_ARRAY, this.tS); this.tex(2, T2, this.st.Near.A); this.tex(3, T2, this.st.Near.B); this.tex(4, T2, this.st.Far.A); this.tex(5, T2, this.st.Far.B); this.tex(6, T2, this.tNoise); this.tex(7, gl.TEXTURE_CUBE_MAP, this.tSky); this.tex(8, gl.TEXTURE_2D_ARRAY, null); this.tex(9, T2, this.tAtlas); this.tex(10, T2, this.trk[0].t); this.tex(11, T2, this.trk[1].t); this.tex(15, gl.TEXTURE_2D_ARRAY, this.tRlf);
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
      // 月影
      const on = Math.max(...E.moonCol) > .02 && E.moonDir[1] > .02 && (E.cover || 0) < .95; const SM = []; if (on) {
        const L = E.moonDir, V = SKI.V, X = V.norm(V.cross([0, 1, 0], L)), Y = V.cross(L, X); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
        [[40, 26], [170, 90]].forEach(([h, ahead], k) => {
          const c = [cam[0] + f[0] * ahead, cam[1] + f[1] * ahead * .5 - (k ? 20 : 4), cam[2] + f[2] * ahead], tx = 2 * h / Q.sh, a = Math.round(V.dot(c, X) / tx) * tx - V.dot(cam, X), b = Math.round(V.dot(c, Y) / tx) * tx - V.dot(cam, Y), d = V.dot(c, L) - V.dot(cam, L), D = k ? 700 : 260;
          const m = [X[0] / h, Y[0] / h, -L[0] / D, 0, X[1] / h, Y[1] / h, -L[1] / D, 0, X[2] / h, Y[2] / h, -L[2] / D, 0, -a / h, -b / h, d / D, 1]; SM.push(...m); const pl = planes(m);
          gl.bindFramebuffer(gl.FRAMEBUFFER, this.fShad[k]); gl.viewport(0, 0, Q.sh, Q.sh); gl.clear(gl.DEPTH_BUFFER_BIT); this.use('tdepth', { uVP: m, uLog: 0, uCam: cam }); this.drawTerrain(m, pl, k ? 1 : 0, k ? 4 : 3, cam);
          this.use('odepth', Object.assign({ uVP: m, uRel: 0, uLog: 0 }, env, { uCam: cam })); gl.disable(gl.CULL_FACE); this.drawObjs('S');
        }); gl.disable(gl.POLYGON_OFFSET_FILL);
      } else for (let k = 0; k < 32; k++) SM.push(0);
      this.tex(8, gl.TEXTURE_2D_ARRAY, this.tShad);
      // 错开不到一个像素
      const hal = (i, b) => { let q = 0, k = 1 / b; for (; i; i = i / b | 0, k /= b) q += (i % b) * k; return q; }, ji = (this.jn = ((this.jn || 0) + 1) % 16) + 1, J = [hal(ji, 2) - .5, hal(ji, 3) - .5], jx = J[0] * 2 / this.sw, jy = J[1] * 2 / this.sh, jit = m => { const o = m.slice(); for (let c = 0; c < 16; c += 4) { o[c] += jx * m[c + 3]; o[c + 1] += jy * m[c + 3]; } return o; }, vpJ = jit(this.vp), vpNJ = jit(this.vpN);
      const lit = v.lits || [], LP = new Float32Array(32), LC = new Float32Array(24); lit.slice(0, 8).forEach((l, i) => { LP.set([l.p[0] - cam[0], l.p[1] - cam[1], l.p[2] - cam[2], l.r], i * 4); LC.set(l.c, i * 3); });
      const SK = [0, 0, 0, 0, 0, 0, 0, 0], SB = SK.slice(); { const b = this.gear.find(q => q[0] === 'me_board'); if (b) for (const i of [0, 1]) { const m = b[1], at = (x, y, z, w) => [0, 1, 2].map(k => m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]).concat(w); at(i ? .062 : -.062, .004, .62, 1).forEach((q, k) => SK[i * 4 + k] = q); at(i ? .062 : -.062, .004, -.61, 1).forEach((q, k) => SB[i * 4 + k] = q); } } this.gear.filter(q => q[0] === 'me_ski').slice(0, 2).forEach(([, m], i) => { const at = (y, z, w) => [0, 1, 2].map(k => m[4 + k] * y + m[8 + k] * z + m[12 + k]).concat(w); at(.004, .80, 1).forEach((q, k) => SK[i * 4 + k] = q); at(.02, -.88, 1).forEach((q, k) => SB[i * 4 + k] = q); });
      const C = Object.assign({ uSkA: SK, uSkB: SB, uSkN: (SK[3] && this.skiN) || [0, 1, 0, 0], uCalm: v.calm || 0, uLog: 1, uCam: cam, uVP: vpJ, uSM: SM, uShadOn: on ? 1 : 0, uShRes: Q.sh, uCamW: [((cam[0] % 64) + 64) % 64, ((cam[2] % 64) + 64) % 64], uLampPos: v.lamp.p, uLampDir: v.lamp.d, uLamp: [v.lamp.k, v.lamp.r], uLit: LP, uLitC: LC, uLitN: Math.min(8, lit.length), uRight: r, uUp: u, uFwd: f, uPy: v.tan * 2 / this.sh }, this.common, env);
      gl.bindFramebuffer(gl.FRAMEBUFFER, RT.ms || RT.f); gl.viewport(0, 0, this.sw, this.sh); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // 自己的雪板、雪靴、手
      gl.disable(gl.CULL_FACE); if (this.gear.length) {
        this.use('obj', Object.assign({ uRel: 1, uBody: 1, uGhost: 0, uSnowG: v.snowOn || 0 }, C)); for (const nr of [1, 0]) { gl.depthRange(0, nr ? .012 : 1); this.set({ uVP: nr ? vpNJ : vpJ }); for (const [nm, rec, near, bn] of this.gear) { if (!!near !== !!nr) continue; const m = this.mesh[nm]; if (!m || (m.sk && !bn)) continue; this.bones(m.sk ? bn : null); gl.bindVertexArray(m.va); gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rec), gl.STREAM_DRAW); gl.drawElementsInstanced(gl.TRIANGLES, m.n, m.t, 0, 1); } } gl.depthRange(0, 1);
      }
      this.use('obj', Object.assign({ uRel: 0, uBody: 0, uGhost: 0, uSnowG: 0 }, C)); this.drawObjs('A');
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); this.use('terrain', C); this.drawTerrain(this.vp, this.planes, v.fast ? 0 : -2, LV, cam); gl.disable(gl.CULL_FACE);
      gl.depthMask(false); this.use('sky', Object.assign({ uRay: [...r, ...u, -f[0], -f[1], -f[2]], uTan: [v.tan * this.asp, v.tan], uJT: [jx * v.tan * this.asp, jy * v.tan], uMoonSize: E.moonSize || .0155, uHalo: E.halo || 0, uEcl: E.ecl || [0, 0, 1, 0], uMoonT: (() => { const V = SKI.V, z = V.dot(E.moonDir, f); return z > .05 ? [V.dot(E.moonDir, r) / z, V.dot(E.moonDir, u) / z, z] : [9, 9, 0]; })() }, C)); this.full();
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.use('star', Object.assign({ uPx: this.sh / 900 * (.95 + .35 / (v.tan * 2)) }, C)); gl.bindVertexArray(this.vStar); gl.drawArrays(gl.POINTS, 0, this.nStar);
      if (E.cloud) { this.use('cloud', Object.assign({ uCloud: E.cloud, uFlash: E.flash || [0, 0, 0, 1] }, C)); gl.bindVertexArray(this.cloud.vao); gl.drawElements(gl.TRIANGLES, this.cloud.n, gl.UNSIGNED_SHORT, 0); }
      if (v.ghost) { // 以前的自己：雪上的光痕，和半透明的人
        const G = v.ghost; if (G.trail.length >= 80) { if (!this.tr) { const q = this.tr = { b: gl.createBuffer(), vao: gl.createVertexArray() }; gl.bindVertexArray(q.vao); gl.bindBuffer(gl.ARRAY_BUFFER, q.b); [[0, 4, 0], [1, 4, 4], [2, 2, 8]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o * 4); }); }
          this.use('rib', Object.assign({ uO: [G.o[0] - cam[0], G.o[1] - cam[1], G.o[2] - cam[2]], uRes2: [this.sw, this.sh], uHead: 0, uWide: 1, uMine: G.c }, C)); gl.bindVertexArray(this.tr.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.tr.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(G.trail), gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLE_STRIP, 0, G.trail.length / 10); }
        if (G.a > .004) { this.use('obj', Object.assign({ uRel: 0, uBody: 0, uGhost: G.a, uPose: G.pose, uSkin: 0 }, C)); const m = this.mesh[G.mesh || 'phan']; gl.bindVertexArray(m.va); gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(G.m), gl.STREAM_DRAW); const go = () => gl.drawElementsInstanced(gl.TRIANGLES, m.n, m.t, 0, 1); gl.enable(gl.DEPTH_TEST); gl.colorMask(false, false, false, false); gl.depthMask(true); go(); gl.colorMask(true, true, true, true); gl.depthMask(false); gl.depthFunc(gl.LEQUAL); go(); }   // 先只写深度，再上色：只看见最外面一层，衣服里面的零件不会叠成一团白
      }
      if (this.ribbon) { // 滑行轨迹
        const B = this.ribbon; gl.enable(gl.DEPTH_TEST); this.use('rib', Object.assign({ uO: [B.o[0] - cam[0], B.o[1] - cam[1], B.o[2] - cam[2]], uRes2: [this.sw, this.sh], uHead: B.head, uWide: (B.wide || 1) * this.sh / 900 }, C)); for (const q of B.sets) if (q.n > 3) { gl.bindVertexArray(q.vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, q.n); }
      }
      if (this.nPuff) { // 由远到近
        const n = this.nPuff, P = this.puffs, id = Array.from({ length: n }, (_, i) => i), d = i => P[i * 12] * f[0] + P[i * 12 + 1] * f[1] + P[i * 12 + 2] * f[2]; id.sort((a, b) => d(b) - d(a)); const o = this._p && this._p.length >= n * 12 ? this._p : (this._p = new Float32Array(this.puffs.length)); id.forEach((i, k) => { for (let e = 0; e < 12; e++) o[k * 12 + e] = P[i * 12 + e]; });
        this.use('part', Object.assign({ uGP: this.gp || [0, 1, 0, -9] }, C)); gl.bindVertexArray(this.vPuff); gl.bindBuffer(gl.ARRAY_BUFFER, this.bPuff); gl.bufferData(gl.ARRAY_BUFFER, o.subarray(0, n * 12), gl.STREAM_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      }
      gl.blendColor(0, 0, 0, .6); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.CONSTANT_ALPHA);   // 雪粒在透明度里做个记号，重建时不拿旧画面去抹它
      if (this.veil) { this.use('veil', C); gl.bindVertexArray(this.vVeil); gl.bindBuffer(gl.ARRAY_BUFFER, this.bVeil); gl.bufferData(gl.ARRAY_BUFFER, this.veil, gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, this.veil.length / 8); }
      if (this.nGrain) { this.use('grain', C); gl.bindVertexArray(this.vGrain); gl.bindBuffer(gl.ARRAY_BUFFER, this.bGrain); gl.bufferData(gl.ARRAY_BUFFER, this.grains.subarray(0, this.nGrain * 8), gl.STREAM_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.nGrain); }
if (E.snow > 0) { // 空中的雪：先画翻卷的雪雾，再由远到近画雪片
        const N = E.snow * Q.snow, W = E.snowW || [4.7, -1.1, 1.4], th = E.snowVis === undefined ? 1 : E.snowVis, U = Object.assign({ uVel: v.vel || [0, 0, 0], uShut: v.still ? .005 : .0078, uStat: th, uSnowW: W, uSnowP: E.snowP || [W[0] * (v.t || t || 0), W[1] * (v.t || t || 0), W[2] * (v.t || t || 0)], uFlake: E.flake || 1, uAsp: this.asp, uTan: v.tan }, C), hz = Math.min(1, E.snow / 5200); gl.bindVertexArray(this.empty);
        if (hz > .12) { this.use('haze', Object.assign({}, U, { uPop: [44, 4.8, 7e3, .040 * hz + .085 * (E.whiteK || 0)] })); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round((56 + 44 * (E.whiteK || 0)) * Math.min(1, .3 + hz) * (.4 + .6 * Q.snow))); }
        const near = lerp(.05, .13, hz); [[46, .0056, 0, .0012, 1.15], [20, .0030, 2e4, .0026, .70 - near], [7.5, .0021, 4e4, .0068, near]].forEach(([B, r, sd, df, k], i) => { this.use('snow', Object.assign({}, U, { uPop: [B, r, sd, df] })); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(N * k)); }); }
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      if (RT.ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, RT.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, RT.f); gl.blitFramebuffer(0, 0, this.sw, this.sh, 0, 0, this.sw, this.sh, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }
      // 后期
      const p = v.post || {}, prev = this.prev || { vp: this.vp, cam }, cd = SKI.V.sub(cam, prev.cam), jump = !this.prev || SKI.V.len(cd) > 12, cut = jump || SKI.V.dot(f, prev.f || f) < .8;
      // 雪板和手一直在画面里动：记下它们每一点从上一帧挪了多远，抗锯齿才对得上
      { gl.bindFramebuffer(gl.FRAMEBUFFER, RT.vf); gl.viewport(0, 0, this.sw, this.sh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); const was = this.gearWas || {}, now = {}, pv = this.prev || {}, cnt = {}; if (this.gear.length) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4); gl.disable(gl.CULL_FACE); this.use('vel', { uLog: 1 }); for (const [nm, rec, near, bn] of this.gear) { const m = this.mesh[nm]; if (!m || (m.sk && !bn)) continue; const id = nm + (cnt[nm] = (cnt[nm] || 0) + 1), M = Array.from(rec), an = rec[15]; M[3] = M[7] = M[11] = 0; M[15] = 1; M.an = an; if (m.sk) M.B = Float32Array.from(bn); now[id] = M; this.bones(M.B || null); if (M.B) this.gl.uniform4fv(this.cur.u.uBp.l, (was[id] && was[id].B) || M.B); gl.depthRange(0, near ? .012 : 1); this.set({ uVPJ: near ? vpNJ : vpJ, uVP: near ? this.vpN : this.vp, uPVP: (near ? pv.vpN : pv.vp) || (near ? this.vpN : this.vp), uM: M, uPM: was[id] || M, uAng: [an, was[id] ? was[id].an : an] }); gl.bindVertexArray(m.va); gl.drawElements(gl.TRIANGLES, m.n, m.t, 0); } gl.depthRange(0, 1); gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true); gl.disable(gl.DEPTH_TEST); } this.gearWas = now; }
      gl.viewport(0, 0, this.ow, this.oh); const ta = RT.ta[this.taI], tb = RT.ta[1 - this.taI]; gl.bindFramebuffer(gl.FRAMEBUFFER, ta.f); this.tex(12, T2, RT.cT); this.tex(13, T2, RT.dT); this.tex(14, T2, tb.t); this.tex(15, T2, RT.vT);
      this.use('taa', Object.assign({ uIn: [this.sw, this.sh], uOut: [this.ow, this.oh], uJ: J, uReset: cut || !this.taOn ? 1 : 0, uF: f, uR: SKI.V.mul(r, v.tan * this.asp), uU: SKI.V.mul(u, v.tan), uPrevVP: jump ? this.vp : prev.vp, uCamD: jump ? [0, 0, 0] : cd }, this.common)); this.full(); this.taI = 1 - this.taI; this.taOn = true; this.tex(15, T2, null); this.tex(13, T2, null); this.tex(14, T2, null);
      let src = ta.t; if (p.trail > .01) { const a = RT.ac[this.accI], b = RT.ac[1 - this.accI]; gl.bindFramebuffer(gl.FRAMEBUFFER, a.f); this.use('acc', { uMix: this.accOn ? p.trail : 0 }); this.tex(12, T2, src); this.tex(14, T2, b.t); this.full(); src = a.t; this.accI = 1 - this.accI; this.accOn = true; this.tex(14, T2, null); } else this.accOn = false;
      let s = RT.cT, sw = this.sw, sh = this.sh; this.use('down'); RT.bl.forEach((b, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this.tex(12, T2, s); this.set({ uPx: [1 / sw, 1 / sh], uFirst: i ? 0 : 1 }); this.full(); s = b.t; sw = b.w; sh = b.h; });
      this.use('up'); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = 5; i > 0; i--) { const a = RT.bl[i], b = RT.bl[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this.tex(12, T2, a.t); this.set({ uPx: [1 / a.w, 1 / a.h] }); this.full(); } gl.disable(gl.BLEND);
      const md = E.moonDir, mz = SKI.V.dot(md, f), mv = mz > .05 && on ? this.moonSeen(md) : 0; this.moonV = lerp(this.moonV, mv, .12); const ms = mz > .05 ? [SKI.V.dot(md, r) / mz / (v.tan * this.asp), SKI.V.dot(md, u) / mz / v.tan] : [9, 9], edge = smooth(1.6, .8, Math.max(Math.abs(ms[0]), Math.abs(ms[1])));
      const ld = v.lamp.d, lz = SKI.V.dot(ld, f);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); this.tex(12, T2, src); this.tex(13, T2, RT.bl[0].t); this.tex(14, T2, RT.dT);
      this.use('final', Object.assign({ uF: f, uR: SKI.V.mul(r, v.tan * this.asp), uU: SKI.V.mul(u, v.tan), uPrevVP: jump ? this.vp : prev.vp, uCamD: jump ? [0, 0, 0] : cd, uRes: [this.canvas.width, this.canvas.height], uBlurN: p.blur === 0 ? 0 : Q.blur, uBlur: clamp(.55 / 60 / Math.max(dt || .016, .004), .2, 1), uSpeed: 0, uHyp: 0, uFrost: 0, uFade: 0, uGog: 0, uLampH: v.lamp.k * (E.haze || .3) * sat(lz), uHit: 0, uExp: 1, uTired: 0, uLid: 0, uSplat: 0, uSplatS: 0, uWarm: 0, uGrey: 1, uSharp: .55 + .25 * (1 - this.sw / this.ow), uBlind: 0, uBloom: 1, uLampS: [SKI.V.dot(ld, r) / Math.max(lz, .2) / (v.tan * this.asp), SKI.V.dot(ld, u) / Math.max(lz, .2) / v.tan], uMoonS: ms, uMoonV: this.moonV * edge * (1 - (E.day || 0)) * (1 - (E.cover || 0)) }, C, p.u || {})); this.full();
      this.prev = { vp: this.vp, vpN: this.vpN, cam: cam.slice(), f }; this.tex(12, T2, null); this.tex(13, T2, null); this.tex(14, T2, null);
      if (this.qOpen) { gl.endQuery(this.tq.TIME_ELAPSED_EXT); this.qOpen = false; } else if (this.q && gl.getQueryParameter(this.q, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(this.tq.GPU_DISJOINT_EXT)) { const m = gl.getQueryParameter(this.q, gl.QUERY_RESULT) / 1e6; this.gpuMs = this.gpuMs ? lerp(this.gpuMs, m, .25) : m; } gl.deleteQuery(this.q); this.q = null; }
    }
    moonSeen(d) { const c = this.cam, w = this.w; for (let t = 40; t < 16000; t *= 1.35) if (w.base(c[0] + d[0] * t, c[2] + d[2] * t) > c[1] + d[1] * t) return 0; return 1; }
    // 世界坐标 -> 屏幕（-1..1），在背后返回 null
    project(p) { const c = this.cam, m = this.vp, x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], w = m[3] * x + m[7] * y + m[11] * z + m[15]; return w < .1 ? null : [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, w]; }
  }
  function planes(m) { const o = []; for (const [a, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const p = [m[3] + s * m[a], m[7] + s * m[4 + a], m[11] + s * m[8 + a], m[15] + s * m[12 + a]], l = Math.hypot(p[0], p[1], p[2]); o.push(p.map(q => q / l)); } return o; }
  function box(P, x0, y0, z0, x1, y1, z1) { for (const p of P) if (p[0] * (p[0] > 0 ? x1 : x0) + p[1] * (p[1] > 0 ? y1 : y0) + p[2] * (p[2] > 0 ? z1 : z0) + p[3] < 0) return false; return true; }
  function sphere(P, x, y, z, r) { for (const p of P) if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return false; return true; }
  SKI.Renderer = Renderer; SKI.QUALITY = QUALITY; SKI.STEPS = STEPS; SKI.FIXED = FIXED; SKI.startStep = startStep; SKI.slower = slower; SKI.quicker = quicker;
})(typeof window !== 'undefined' ? window : globalThis);
