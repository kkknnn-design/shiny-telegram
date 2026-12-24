// 把一次滑行变成一小段代码发给朋友，再把朋友的代码变回一个幻影。只算数，不碰界面、不联网。
// 代码 = 前缀 + base64url(标志 1 字节 + 校验 4 字节 + 正文)；正文 = 头的长度 + 头(JSON) + 轨迹(每个量自成一列，存二次差)
(function (g) {
  'use strict';
  const SKI = g.SKI, TAG = 'EBN1.', MAXC = 400000, MAXB = 1200000, num = v => typeof v === 'number' && isFinite(v);
  const enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: true }), bad = t => { throw new Error(t); };
  const BAD = '这段代码读不出来，可能没复制全。';
  // 朋友起的名字：去掉看不见的和能打乱排版的字符，最多十六个字
  SKI.cleanName = s => Array.from(String(s === undefined || s === null ? '' : s).normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff]/g, '')).slice(0, 16).join('').trim();
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  const fnv = u => { let h = 2166136261; for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619); return h >>> 0; };
  // 压缩：浏览器自带的就用，没有就原样发；解压时设上限，免得一小段代码胀成几个 G
  async function pipe(u, T, cap) { const st = new Blob([u]).stream().pipeThrough(new T('deflate-raw')).getReader(), L = []; let n = 0; for (;;) { const { done, value } = await st.read(); if (done) break; n += value.length; if (n > cap) { st.cancel().catch(() => 0); bad(BAD); } L.push(value); } const o = new Uint8Array(n); let k = 0; for (const a of L) { o.set(a, k); k += a.length; } return o; }
  const wrapText = async u => { let f = 0, z = u; if (g.CompressionStream) { try { const c = await pipe(u, g.CompressionStream, MAXB); if (c.length < u.length) { z = c; f = 1; } } catch (e) { /* 原样发 */ } } const o = new Uint8Array(5 + z.length); o[0] = f; new DataView(o.buffer).setUint32(1, fnv(u)); o.set(z, 5); return b64(o); };
  const openText = async (s, max) => { s = String(s).replace(/\s+/g, ''); if (!s || s.length > max || !/^[\w-]+$/.test(s)) bad(BAD); let u; try { u = unb(s); } catch (e) { bad(BAD); } if (u.length < 6 || u[0] > 1) bad(BAD); let z = u.subarray(5); if (u[0]) { if (!g.DecompressionStream) bad('这个浏览器太旧，解不开这段代码。'); try { z = await pipe(z, g.DecompressionStream, MAXB); } catch (e) { bad(BAD); } } if (fnv(z) !== new DataView(u.buffer, u.byteOffset).getUint32(1)) bad(BAD); return z; };
  SKI.wrapText = async o => wrapText(enc.encode(JSON.stringify(o)));
  SKI.openText = async (s, max) => { const u = await openText(s, max || 20000); try { return JSON.parse(dec.decode(u)); } catch (e) { bad(BAD); } };

  // 轨迹：先还原成每个点的整数，再按列存二次差（匀速滑的时候几乎都是 0），用变长整数写
  const cols = d => { const n = d.length / 6 | 0, C = []; for (let k = 0; k < 6; k++) { const a = new Array(n); let v = 0; for (let i = 0; i < n; i++) { v += d[i * 6 + k]; a[i] = v; } C.push(a); } return C; };
  function put(d) { const C = cols(d), o = []; for (const a of C) { let p = 0, q = 0; for (const v of a) { const e = v - 2 * p + q; q = p; p = v; let z = e < 0 ? -e * 2 - 1 : e * 2; while (z > 127) { o.push(z % 128 | 128); z = Math.floor(z / 128); } o.push(z); } } return Uint8Array.from(o); }
  function get(u, n) { let i = 0; const C = []; for (let k = 0; k < 6; k++) { const a = []; let p = 0, q = 0; for (let j = 0; j < n; j++) { let z = 0, m = 1, b; do { if (i >= u.length || m > 1e11) bad(BAD); b = u[i++]; z += (b & 127) * m; m *= 128; } while (b & 128); const e = z % 2 ? -(z + 1) / 2 : z / 2, v = e + 2 * p - q; q = p; p = v; a.push(v); } C.push(a); } if (i !== u.length) bad(BAD); const d = []; let pr = [0, 0, 0, 0, 0, 0]; for (let j = 0; j < n; j++) for (let k = 0; k < 6; k++) { d.push(C[k][j] - pr[k]); pr[k] = C[k][j]; } return d; }

  // run：{ lv: 关号 } 或 { pts, ln: 线名 }，再加 n 名字、t 用时、g 影子、land
  SKI.packRun = async run => { const G = run.g, d = Array.isArray(G) ? null : G.d; if (!d || G.v !== 2) throw new Error('这次滑行太旧，重新滑一次再发。'); const h = { k: 1, n: SKI.cleanName(run.n), t: Math.round(run.t * 1000) / 1000, c: d.length / 6 | 0, b: G.b ? 1 : 0, l: run.land || 1 }; if (SKI.okWeather(G.w)) h.x = G.w; if (run.pts) { h.p = run.pts.map(p => [+p[0].toFixed(3), +p[1].toFixed(3)]); h.w = String(run.ln || '').slice(0, 28); if (run.sp && run.sp.g) h.q = [run.sp.it, run.sp.s, run.sp.r]; } else h.lv = run.lv; const a = enc.encode(JSON.stringify(h)), b = put(d), u = new Uint8Array(4 + a.length + b.length); new DataView(u.buffer).setUint32(0, a.length); u.set(a, 4); u.set(b, 4 + a.length); return TAG + await wrapText(u); };
  // 朋友发来的东西一样都不信：长度、数值、关号、坐标逐个查过才收
  SKI.openRun = async text => {
    text = String(text); if (text.length > MAXC) bad(BAD); const m = text.replace(/\s+/g, '').match(/EBN1\.([\w-]+)/); if (!m) bad('这不是滑行代码。它应该以 EBN1 开头。');
    const u = await openText(m[1], MAXC), H = new DataView(u.buffer, u.byteOffset).getUint32(0); if (H > 30000 || H + 4 > u.length) bad(BAD); let h; try { h = JSON.parse(dec.decode(u.subarray(4, 4 + H))); } catch (e) { bad(BAD); }
    if (!h || h.k !== 1 || !num(h.t) || h.t < 3 || h.t > 7200 || !Number.isInteger(h.c) || h.c < 10 || h.c > 36060 || Math.abs(h.c / 5 - h.t) > 8 + h.t * .05) bad(BAD);
    const d = get(u.subarray(4 + H), h.c), P = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < d.length; i++) { const k = i % 6; P[k] += d[i]; const v = P[k]; if (!Number.isSafeInteger(v) || (k < 3 && Math.abs(v) > 280000) || (k > 2 && k < 5 && Math.abs(v) > 100000) || (k === 5 && (v < 0 || v > 63))) bad(BAD); }
    const r = { n: SKI.cleanName(h.n), t: h.t, land: h.l > 2 && h.l <= SKI.LAND ? h.l : 1, g: h.b ? { v: 2, d, b: 1 } : { v: 2, d } }; if (SKI.okWeather(h.x)) r.g.w = h.x;
    if (Array.isArray(h.p)) { const B = SKI.LINE_BOX; if (h.p.length < 2 || h.p.length > 160 || h.p.some(p => !Array.isArray(p) || p.length !== 2 || !num(p[0]) || !num(p[1]) || p[0] < B[0] || p[0] > B[1] || p[1] < B[2] || p[1] > B[3])) bad(BAD); r.pts = h.p; r.ln = Array.from(String(h.w || '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '')).slice(0, 28).join('').trim(); r.sp = { it: [], g: 0, s: 0, r: 0 }; if (h.q !== undefined) { const q = h.q, int = (v, m) => Number.isInteger(v) && v >= 0 && v <= m; if (!Array.isArray(q) || !Array.isArray(q[0]) || q[0].length > 60 || !int(q[1], 3) || !int(q[2], 2)) bad(BAD); const it = SKI.cleanItems(q[0]); if (it.length !== q[0].length) bad('这条线用了你的游戏里还没有的东西，先更新一下。'); r.sp = { it, g: 1, s: q[1], r: q[2] }; } }
    else { if (!SKI.LEVELS.some(l => l.id === h.lv)) bad('这一关你的游戏里还没有，先更新一下。'); r.lv = h.lv; }
    return r;
  };
  // 起点对不对得上：地形或关卡改过的旧版本滑出来的，放到这座山上会悬空乱飞
  SKI.fits = (r, x, z) => { const Q = [20, 20, 20]; return Math.hypot(r.g.d[0] / Q[0] - x, r.g.d[2] / Q[2] - z) < 60; };
})(typeof window !== 'undefined' ? window : globalThis);
