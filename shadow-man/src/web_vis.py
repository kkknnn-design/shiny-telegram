"""减面之后：给每个顶点算四盏主灯的可见度，并挑出网页用的头发丝。用法: web_vis.py 目录"""
import os, sys, json, math, multiprocessing as mp
import numpy as np
from mathutils.bvhtree import BVHTree
import blib as B
D = sys.argv[1]; OUT = os.environ['OUT']; J = json.load(open(D + '/raw.json')); S = json.load(open(D + '/simp.json')); raw = np.memmap(D + '/raw.bin', 'u1', 'r')
get = lambda r, t, w: np.frombuffer(raw[r[0]:r[0] + r[1]].tobytes(), t).reshape(-1, w)
occ = np.load(D + '/occ.npz'); TREE = BVHTree.FromPolygons(occ['v'].tolist(), occ['f'].tolist(), all_triangles=True); print('遮挡体', len(occ['f']), flush=True)
BODY, HEAD = [J['body'][i] for i in (0, 1, 2, 4)], J['head'][:3]
RNG = np.random.default_rng(1).uniform(-.42, .42, (6, 2))

def rays(a):
    p, n, L = a; out = np.zeros((len(p), len(L)), 'f')
    for j, l in enumerate(L):
        c = np.array(l['p']); d = np.array(l['d']); u = np.cross(d, [0, 0, 1]); u /= np.linalg.norm(u); w = np.cross(d, u); q = c + (RNG[:, :1] * u + RNG[:, 1:] * w) * l['s']
        for i in range(len(p)):
            o = p[i] + n[i] * .0012; h = 0; m = 0
            for t in q:
                v = t - o; r = math.sqrt(v @ v)
                if v @ n[i] <= 0 and n[i] @ n[i] > 0: continue
                m += 1; h += TREE.ray_cast(o, v / r, r)[0] is None
            out[i, j] = h / max(m, 1)
    return out

def vis(pool, p, n, L):
    k = max(1, len(p) // 1500); return np.concatenate(pool.map(rays, [(a, b, L) for a, b in zip(np.array_split(p.astype('f8'), k), np.array_split(n.astype('f8'), k))]))

def strands(P, R, n, k, rng):
    i = np.sort(rng.choice(len(P), min(n, len(P)), replace=False)); t = np.linspace(0, P.shape[1] - 1, k); a = t.astype(int).clip(0, P.shape[1] - 2); f = (t - a)[None, :, None]
    R = np.broadcast_to(R, P.shape[:2]); return B.tb((P[i][:, a] * (1 - f) + P[i][:, a + 1] * f).reshape(-1, 3)).reshape(-1, k, 3), R[i][:, np.round(t).astype(int)] * .001 * math.sqrt(len(P) / len(i)) ** .9

def main():
    meta, out = {'mesh': [], 'hair': []}, open(D + '/vis.bin', 'wb')
    def put(x): p = out.tell(); out.write(np.ascontiguousarray(x).tobytes()); return [p, x.nbytes]
    with mp.get_context('fork').Pool(4) as pool:
        ids = np.memmap(D + '/simp.bin', 'u4', 'r')
        for m, s in zip(J['mesh'], S):
            i = np.array(ids[s['ids'][0]:s['ids'][0] + s['ids'][1]]); L = HEAD if m['name'].startswith(('头', '眼', '角膜', '泪线')) else BODY
            if m['kind'] in ('void', 'floor'): V = np.ones((len(i), 4), 'f')
            else: V = vis(pool, get(m['v'], 'f', 3)[i], get(m['n'], 'f', 3)[i], L)
            if V.shape[1] < 4: V = np.column_stack([V, np.ones(len(V), 'f')])
            meta['mesh'].append(put((V * 255 + .5).astype('u1'))); print(m['name'], len(i), V.mean(0).round(2), flush=True)
        h = np.load(OUT + '/hair.npz'); rng = np.random.default_rng(7)
        # 头发自遮挡：3 mm 体素里的发丝密度，沿灯光方向积分
        P = B.tb(h['hP'][::3].reshape(-1, 3)); lo = P.min(0) - .02; g = np.zeros(np.ceil((P.max(0) + .02 - lo) / .003).astype(int) + 1, 'f'); np.add.at(g, tuple(((P - lo) / .003).astype(int).T), 1.)
        from scipy.ndimage import gaussian_filter, map_coordinates
        g = gaussian_filter(g, .8) / 40.
        def through(p, d):
            T = np.zeros(len(p), 'f')
            for s in np.arange(1.5, 40): T += map_coordinates(g, ((p + d * s * .003 - lo) / .003).T, order=1)
            return np.exp(-T * .55)
        HL = dict(p=[-.42, -.72, 1.05], d=[.35, .6, -.9], s=.34)
        def hair(name, kind, P, R, n, k):
            p, r = strands(P, R, n, k, rng); q = p.reshape(-1, 3); c = np.array([0, .02, -.02])
            if kind == 'hair':
                Ls = HEAD + [HL]; V = vis(pool, q + (q - c) / np.linalg.norm(q - c, axis=1)[:, None] * .004, np.zeros_like(q), Ls)
                for j, l in enumerate(Ls): d = np.array(l['p']) - c; V[:, j] *= through(q, d / np.linalg.norm(d))
                dirs = rng.normal(size=(10, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]; amb = np.mean([through(q, d) for d in dirs], 0)
            elif kind in ('void', 'fray'): V = np.ones((len(q), 4), 'f'); amb = V[:, 0]
            else:
                Ls = BODY if kind == 'rope' else HEAD; V = vis(pool, q, np.zeros_like(q), Ls)
                if V.shape[1] < 4: V = np.column_stack([V, V[:, 0]])
                amb = np.ones(len(q), 'f')
            meta['hair'].append(dict(name=name, kind=kind, n=len(p), k=k, p=put(p.astype('f')), r=put(r.astype('f')), v=put((np.clip(V, 0, 1) * 255).astype('u1')), a=put((np.clip(amb, 0, 1) * 255).astype('u1')))); print(name, p.shape, V.mean(0).round(2), amb.mean().round(2), flush=True)
        hair('头发', 'hair', h['hP'], h['hR'], 42000, 11); hair('碎发', 'hair', h['yP'], h['yR'], 2200, 6)
        hair('眉', 'fine', h['bP'], h['bR'], 2700, 5); hair('睫毛', 'fine', h['lP'], h['lR'], 580, 7); hair('胡茬', 'fine', h['sP'], h['sR'], 12000, 2)
        a = np.load(OUT + '/armhair.npz'); hair('臂毛', 'fine', a['P'], a['R'], 977, 4)
        d = np.load(OUT + '/dark.npz'); hair('墨丝', 'void', d['P'], d['R'], 5200, 18); hair('影须', 'void', d['tP'], d['tR'], 941, 26); hair('黑索', 'rope', d['rP'], d['rR'], 76, 40)
        c = np.load(OUT + '/cape.npz')
        for x in 'ab': f = c[x + 'f']; f = f[:, :1] + (f - f[:, :1]) * np.random.default_rng(3).uniform(.12, .42, (len(f), 1, 1)); hair('毛边' + x, 'fray', f, c['r'], 9999, 4)
    out.close(); json.dump(meta, open(D + '/vis.json', 'w'), ensure_ascii=False)
main()
