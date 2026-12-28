// 写实的人：把 people-data.js 解成网格。人站在脚底的原点上，脸朝 -z；头另外画（五官在着色器里），按 meta.head 装上去。
(function (g) {
  'use strict';
  const SKI = g.SKI, STR = 16, HEAD = 1.06, FAR = { 0: 4.2, 1: 17 };   // 多远换下一级：乘上模型半径，人大约是 7 米和 29 米
  const P = SKI.People = { meta: {}, ready: false, HEAD, 
    // 左右脚踩在哪，给雪窝用
    FEET: { guide: [[-.195, -.121], [.095, -.083]], waver: [[-.130, -.029], [.186, -.123]], porter: [[-.123, .071], [.128, -.129]], photographer: [[-.135, -.098], [.165, -.020]], sitter_cup: [[-.141, -.302], [.178, -.551]], sitter_blanket: [[-.107, -.319], [.099, -.349]], climber: [[-.129, .194], [.159, -.326]] },
    who: q => q.type === 'climber' ? 'climber' : q.type === 'sitter' ? ['sitter_cup', 'sitter_blanket'][q.id % 2] : q.wave ? 'waver' : ['guide', 'porter', 'guide', 'photographer', 'guide'][q.id % 5] };
  function decode(u8, head) {
    let o = 0; const out = {};
    const d16 = (n, w) => { const N = n * w, a = new Uint16Array(N), hi = o + N; for (let c = 0; c < w; c++) { let v = 0; for (let i = 0; i < n; i++) { const k = c * n + i, z = u8[o + k] | u8[hi + k] << 8; v = (v + ((z >>> 1) ^ -(z & 1))) & 65535; a[i * w + c] = v; } } o += N * 2; return a; };
    const d8 = (n, w) => { const a = new Uint8Array(n * w); for (let c = 0; c < w; c++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + u8[o + c * n + i]) & 255; a[i * w + c] = v; } } o += n * w; return a; };
    const G = new Float32Array(256); for (let i = 0; i < 256; i++) G[i] = Math.pow(i / 255, 2.2);
    for (const [name, lods] of head) {
      const L = lods.map(([nv, nt, x0, y0, z0, sx, sy, sz]) => {
        const p = d16(nv, 3), n = d8(nv, 2), c = d8(nv, 3), a = d8(nv, 1), t = d8(nv, 1), i = d16(nt, 3), v = new Float32Array(nv * STR);
        for (let k = 0, q = 0; k < nv; k++, q += STR) {
          v[q] = x0 + p[k * 3] / 65535 * sx; v[q + 1] = y0 + p[k * 3 + 1] / 65535 * sy; v[q + 2] = z0 + p[k * 3 + 2] / 65535 * sz;
          let x = n[k * 2] / 127 - 1, y = n[k * 2 + 1] / 127 - 1; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const X = x; x = (1 - Math.abs(y)) * (X >= 0 ? 1 : -1); y = (1 - Math.abs(X)) * (y >= 0 ? 1 : -1); } const l = Math.hypot(x, y, z) || 1;
          v[q + 3] = x / l; v[q + 4] = y / l; v[q + 5] = z / l; v[q + 6] = t[k] >> 1; v[q + 7] = t[k] & 1;       // uv 的位置放材质号和“能不能换色”
          v[q + 8] = G[c[k * 3]]; v[q + 9] = G[c[k * 3 + 1]]; v[q + 10] = G[c[k * 3 + 2]]; v[q + 11] = a[k] / 255; v[q + 12] = .6; v[q + 15] = 18;
        }
        return { v, i, n: nt * 3 };
      });
      for (let k = L.length - 2; k >= 0; k--) { L[k].low = L[k + 1]; L[k].lk = FAR[k]; } if (/^hat/.test(name)) { L[0].lk = 26; if (L[1]) L[1].lk = 110; for (const m of L) for (let q = 0; q < m.v.length; q += STR) for (let k = 0; k < 3; k++) m.v[q + k] /= HEAD; } out[name] = L[0];
    }
    if (o !== u8.length) throw new Error('people-data 长度不对'); return out;
  }
  P.decode = decode;
  // 解开并放进模型表：帽子直接换掉原来的，人叫 p_名字
  P.load = async function (M) {
    const D = g.PEOPLE; if (!D || !SKI.inflate) return M; const out = decode(await SKI.inflate(D.data), D.head); P.meta = D.meta;
    for (const k in out) M[/^(hat|bk_)/.test(k) ? k : 'p_' + k] = out[k]; P.ready = true; return M;
  };
  if (typeof module !== 'undefined') module.exports = SKI;
})(typeof window !== 'undefined' ? window : globalThis);
