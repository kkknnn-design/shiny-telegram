"""把 out/ 里的人物网格压成 js/people-data.js。用法：python pack.py out目录 js/people-data.js
每个顶点：位置 3×16 位、法线八面体 2×8 位、颜色 3×8 位（按伽马存）、遮蔽 8 位、材质号|可染色 8 位；相邻顶点只存差值，再 deflate。"""
import sys, json, zlib, base64
from pathlib import Path
import numpy as np
src, dst = Path(sys.argv[1]), Path(sys.argv[2])
NAMES = ['guide', 'waver', 'wave_arm', 'porter', 'photographer', 'sitter_cup', 'sitter_blanket', 'climber', 'hat0', 'hat1', 'hat2', 'hat3', 'hat4']
NAMES += sorted(p.name[:-9] for p in src.glob('bk_*_lod0.npz'))
buf = bytearray(); head = []; meta = {}
def d16(a):   # 差值 → 之字形 → 高低字节分开放
    a = a.astype(np.int64); d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64)); d = ((d + 32768) & 65535) - 32768
    z = ((d << 1) ^ (d >> 63)) & 65535; z = z.T.reshape(-1); return (z & 255).astype('B').tobytes() + (z >> 8).astype('B').tobytes()
def d8(a):
    a = a.astype(np.int64); d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64)) & 255; return d.T.reshape(-1).astype('B').tobytes()
def octa(n):
    n = n / np.abs(n).sum(1, keepdims=True); x, y = n[:, 0], n[:, 1]; m = n[:, 2] < 0
    u = np.where(m, (1 - np.abs(y)) * np.where(x >= 0, 1, -1), x); v = np.where(m, (1 - np.abs(x)) * np.where(y >= 0, 1, -1), y)
    return np.stack([np.round((u * .5 + .5) * 254), np.round((v * .5 + .5) * 254)], 1)
def order(I, n):   # 顶点按第一次被用到的顺序排，下标的差值就很小
    f = I.ravel(); _, first = np.unique(f, return_index=True); seq = f[np.sort(first)]; new = np.empty(n, np.int64); new[seq] = np.arange(len(seq)); return seq, new[I]
for name in NAMES:
    lods = []
    for l in range(3):
        f = src / f'{name}_lod{l}.npz'
        if not f.exists(): continue
        z = np.load(f); I = z['I'].astype(np.int64); I = I[np.argsort(I.min(1), kind='stable')]; seq, I = order(I, len(z['P'])); P = z['P'][seq]
        lo, hi = P.min(0), P.max(0); size = np.maximum(hi - lo, 1e-6)
        assert len(P) < 65536, name
        buf += d16(np.round((P - lo) / size * 65535)); buf += d8(octa(z['N'][seq])); buf += d8(np.round(np.clip(z['C'][seq], 0, 1) ** (1 / 2.2) * 255)); buf += d8(np.round(np.clip(z['A'][seq], 0, 1)[:, None] * 255)); buf += d8((z['T'][seq].astype(int) * 2 + z['K'][seq])[:, None])
        buf += d16(I)
        lods.append([len(P), len(I)] + [round(float(v), 5) for v in (*lo, *size)])
    head.append([name, lods]); m = src / f'{name}.json'
    if m.exists():
        d = json.loads(m.read_text('utf8')); r = lambda v: [round(float(x), 4) for x in v] if isinstance(v, list) else round(float(v), 4) if isinstance(v, float) else v
        meta[name] = {k: r(d[k]) for k in ('head', 'headYaw', 'headPitch', 'height', 'armMount', 'helmetCenter') if k in d}
z = base64.b64encode(zlib.compress(bytes(buf), 9)).decode()
dst.write_text('// 由 tools/people/pack.py 生成，不要手改。写实人物和帽子的网格，做法见 tools/people/README.md。\n(typeof window !== "undefined" ? window : globalThis).PEOPLE = ' + json.dumps(dict(head=head, meta=meta), separators=(',', ':'))[:-1] + ',"data":"' + z + '"};\n', encoding='utf8', newline='\n')
print('原始', len(buf) // 1024, 'KB，文件', dst.stat().st_size // 1024, 'KB', [h[0] for h in head])
