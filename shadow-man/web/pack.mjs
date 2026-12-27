// 减面与压缩。node pack.mjs simplify 目录 | node pack.mjs encode 目录 输出.bin
import fs from 'fs'; import zlib from 'zlib'
import { MeshoptSimplifier as Sm, MeshoptEncoder as En } from 'meshoptimizer'
await Sm.ready; await En.ready
const [, , step, D, dst] = process.argv, J = JSON.parse(fs.readFileSync(D + '/raw.json')), raw = fs.readFileSync(D + '/raw.bin')
const F = r => new Float32Array(raw.buffer.slice(raw.byteOffset + r[0], raw.byteOffset + r[0] + r[1])), U = r => new Uint32Array(raw.buffer.slice(raw.byteOffset + r[0], raw.byteOffset + r[0] + r[1]))
if (step === 'simplify') {
  const out = [], chunks = []; let at = 0
  const push = a => { const r = [at, a.length]; chunks.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); at += a.length; return r }
  let tv = 0, tt = 0
  for (const m of J.mesh) {
    const v = F(m.v), n = F(m.n), c = F(m.c), idx = U(m.i); let ix = idx
    if (m.keep < 1) {
      const at = new Float32Array(m.nv * 6), g = m.kind === 'skin' || m.kind === 'eye' ? 2.2 : 6
      for (let i = 0; i < m.nv; i++) for (let j = 0; j < 3; j++) { at[i * 6 + j] = n[i * 3 + j]; at[i * 6 + 3 + j] = Math.sqrt(Math.max(c[i * 3 + j], 0)) }
      ix = Sm.simplifyWithAttributes(idx, v, 3, at, 6, [.5, .5, .5, g, g, g], null, Math.floor(m.nt * m.keep) * 3, .02, [])[0]
    }
    ix = new Uint32Array(ix); const [remap, unique] = En.reorderMesh(ix, true, false), ids = new Uint32Array(unique)
    for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) ids[remap[i]] = i
    tv += unique; tt += ix.length / 3; console.log(m.name, m.nv, '->', unique, '三角', ix.length / 3); out.push({ ids: push(ids), ix: push(ix) })
  }
  fs.writeFileSync(D + '/simp.bin', Buffer.concat(chunks)); fs.writeFileSync(D + '/simp.json', JSON.stringify(out)); console.log('合计顶点', tv, '三角', tt)
} else {
  const S = JSON.parse(fs.readFileSync(D + '/simp.json')), sb = fs.readFileSync(D + '/simp.bin'), su = new Uint32Array(sb.buffer.slice(sb.byteOffset, sb.byteOffset + sb.length)), V = JSON.parse(fs.readFileSync(D + '/vis.json')), vb = fs.readFileSync(D + '/vis.bin')
  const chunks = [], head = { mesh: [], hair: [], body: J.body, head: J.head, eyes: J.eyes }; let at = 0
  const put = b => { b = Buffer.from(b.buffer ?? b, b.byteOffset ?? 0, b.byteLength); const r = [at, b.length]; chunks.push(b); at += b.length; const p = (4 - at % 4) % 4; if (p) { chunks.push(Buffer.alloc(p)); at += p } return r }
  const cl = (x, a, b) => Math.min(b, Math.max(a, Math.round(x)))
  J.mesh.forEach((m, k) => {
    const ids = su.subarray(S[k].ids[0], S[k].ids[0] + S[k].ids[1]), ix = su.subarray(S[k].ix[0], S[k].ix[0] + S[k].ix[1]), v = F(m.v), n = F(m.n), c = F(m.c), u = F(m.u), x = F(m.x), vis = vb.subarray(V.mesh[k][0], V.mesh[k][0] + V.mesh[k][1])
    const N = ids.length, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let cm = 1e-5, um = 1e-3
    const cs = []
    for (const i of ids) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], v[i * 3 + j]); hi[j] = Math.max(hi[j], v[i * 3 + j]); cs.push(c[i * 3 + j]); if (j < 2) um = Math.max(um, Math.abs(u[i * 2 + j])) }
    cs.sort((a, b) => a - b); cm = Math.max(cm, cs[Math.floor(cs.length * .9995)])
    const sc = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, b = new ArrayBuffer(N * 28), d = new DataView(b)
    ids.forEach((i, o) => {
      const q = o * 28; for (let j = 0; j < 3; j++) d.setUint16(q + j * 2, cl((v[i * 3 + j] - lo[j]) / sc * 65535, 0, 65535), true); d.setUint16(q + 6, cl(x[i * 3 + 2] * 32768, 0, 65535), true)
      let [a, e, f] = [n[i * 3], n[i * 3 + 1], n[i * 3 + 2]]; const s = Math.abs(a) + Math.abs(e) + Math.abs(f) || 1; a /= s; e /= s; if (f < 0) [a, e] = [(1 - Math.abs(e)) * (a < 0 ? -1 : 1), (1 - Math.abs(a)) * (e < 0 ? -1 : 1)]
      d.setInt16(q + 8, cl(a * 32767, -32767, 32767), true); d.setInt16(q + 10, cl(e * 32767, -32767, 32767), true)
      for (let j = 0; j < 3; j++) d.setUint8(q + 12 + j, cl(Math.sqrt(Math.max(c[i * 3 + j], 0) / cm) * 255, 0, 255)); d.setUint8(q + 15, cl(x[i * 3] * 255, 0, 255))
      for (let j = 0; j < 4; j++) d.setUint8(q + 16 + j, vis[o * 4 + j])
      d.setInt16(q + 20, cl(u[i * 2] / um * 32767, -32767, 32767), true); d.setInt16(q + 22, cl(u[i * 2 + 1] / um * 32767, -32767, 32767), true); d.setUint8(q + 24, cl(x[i * 3 + 1] * 255, 0, 255))
    })
    head.mesh.push({ name: m.name, mat: m.mat, kind: m.kind, n: N, t: ix.length, lo, sc, cm, um, v: put(En.encodeVertexBuffer(new Uint8Array(b), N, 28)), i: put(En.encodeIndexBuffer(new Uint8Array(ix.slice().buffer), ix.length, 4)) })
  })
  for (const h of V.hair) {
    const f = r => new Float32Array(vb.buffer.slice(vb.byteOffset + r[0], vb.byteOffset + r[0] + r[1])), p = f(h.p), r = f(h.r), vis = vb.subarray(h.v[0], h.v[0] + h.v[1]), a = vb.subarray(h.a[0], h.a[0] + h.a[1]), N = h.n * h.k
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i++) { lo[i % 3] = Math.min(lo[i % 3], p[i]); hi[i % 3] = Math.max(hi[i % 3], p[i]) }
    const sc = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), rm = r.reduce((x, y) => Math.max(x, y), 0), b = new ArrayBuffer(N * 12), d = new DataView(b)
    for (let i = 0; i < N; i++) { for (let j = 0; j < 3; j++) d.setUint16(i * 12 + j * 2, cl((p[i * 3 + j] - lo[j]) / sc * 65535, 0, 65535), true); d.setUint8(i * 12 + 6, cl(r[i] / rm * 255, 0, 255)); d.setUint8(i * 12 + 7, a[i]); for (let j = 0; j < 4; j++) d.setUint8(i * 12 + 8 + j, vis[i * 4 + j]) }
    head.hair.push({ name: h.name, kind: h.kind, n: h.n, k: h.k, lo, sc, rm, v: put(En.encodeVertexBuffer(new Uint8Array(b), N, 12)) })
  }
  const js = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - js.length % 4) % 4, 32), len = Buffer.alloc(4); len.writeUInt32LE(js.length + pad.length)
  const all = zlib.gzipSync(Buffer.concat([len, js, pad, ...chunks]), { level: 9 }); fs.writeFileSync(dst, all); console.log('未压', at, '成品', all.length)
}
