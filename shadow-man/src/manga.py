"""漫画版：细密排线（面部、布料的过渡）＋大块涂黑＋毛笔飞白（披风、头发、黑暗）。每一笔都由这里的代码画出，底稿只提供形体。
用法: manga.py 底稿目录 输出.png"""
import os, sys, json, math, numpy as np
from numba import njit, prange
from scipy.ndimage import gaussian_filter, gaussian_filter1d, distance_transform_edt, binary_dilation, binary_erosion, binary_closing, label, map_coordinates, zoom
from skimage.morphology import skeletonize, remove_small_objects
from PIL import Image

OUT = os.environ['OUT']; RNG = np.random.default_rng(5)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, 'f8') - a) / (b - a), 0, 1))

# ------------------------------------------------------------ 笔
@njit(cache=True)
def stroke(C, x, y, w, ink):
    """变宽笔画，抗锯齿；ink=1 黑、0 白。C 是墨量 0..1"""
    H, W = C.shape
    for i in range(len(x) - 1):
        x0, y0, x1, y1, r0, r1 = x[i], y[i], x[i + 1], y[i + 1], w[i] * .5, w[i + 1] * .5
        r = max(r0, r1) + 1.; a, b = max(int(min(y0, y1) - r), 0), min(int(max(y0, y1) + r) + 2, H); c, d = max(int(min(x0, x1) - r), 0), min(int(max(x0, x1) + r) + 2, W)
        dx, dy = x1 - x0, y1 - y0; L = dx * dx + dy * dy + 1e-9
        for py in range(a, b):
            for px in range(c, d):
                t = ((px - x0) * dx + (py - y0) * dy) / L; t = 0. if t < 0 else 1. if t > 1 else t
                q = math.sqrt((px - x0 - t * dx) ** 2 + (py - y0 - t * dy) ** 2); rr = r0 + (r1 - r0) * t; k = rr - q + .5
                if k <= 0: continue
                k = min(k, 1.) * min(1., rr * 2.)
                C[py, px] += (ink - C[py, px]) * k if ink < .5 else max(k - C[py, px], 0.)

@njit(cache=True)
def many(C, P, start, n, w, ink):
    for s, k, c in zip(start, n, ink): stroke(C, P[s:s + k, 0], P[s:s + k, 1], w[s:s + k], c)

@njit(cache=True)
def trace(D, T, t0, sep, step, minlen, seeds, wmin, wk, seed):
    """等距流线排线：沿方向场 D 走，墨调低于 t0 就收笔，离已有的线太近也收笔"""
    H, W = T.shape; np.random.seed(seed); occ = np.zeros((H, W), np.int32); cell = 1
    X = np.empty((len(seeds) * 8 + 400000, 2), np.float32); Wd = np.empty(len(X), np.float32); S = []; N = []; m = 0; buf = np.empty((4000, 2)); near = max(int(sep * .55), 1); lid = 0
    for q in range(len(seeds)):
        sx, sy = seeds[q]; ix, iy = int(sx), int(sy)
        if T[iy, ix] < t0 or occ[iy, ix]: continue
        lid += 1; lo = 2000; hi = 2000; buf[2000] = (sx, sy)
        for sg in (1, -1):
            x, y = sx, sy; px, py = 0., 0.; L = 0
            while L < 900:
                ix, iy = int(x), int(y); vx, vy = D[iy, ix]
                if vx == 0 and vy == 0: break
                if L == 0: vx *= sg; vy *= sg
                elif vx * px + vy * py < 0: vx = -vx; vy = -vy
                if L and vx * px + vy * py < .80: break
                px, py = vx, vy; x += vx * step; y += vy * step; ix, iy = int(x), int(y)
                if ix < 1 or iy < 1 or ix >= W - 1 or iy >= H - 1: break
                if T[iy, ix] < t0 or (occ[iy, ix] and occ[iy, ix] != lid): break
                L += 1
                if sg > 0: hi += 1; buf[hi] = (x, y)
                else: lo -= 1; buf[lo] = (x, y)
        k = hi - lo + 1
        if k * step < minlen or m + k > len(X): continue
        for i in range(k):
            x, y = buf[lo + i]; ix, iy = int(x), int(y); e = min(i, k - 1 - i) * step / (k * step * .30 + 4.); e = min(e, 1.); X[m + i] = (x, y); Wd[m + i] = (wmin + wk * max(T[iy, ix] - t0, 0.)) * (.25 + .75 * e)
            for a in range(-near, near + 1):
                for b in range(-near, near + 1):
                    if a * a + b * b <= near * near:
                        u, v = iy + a, ix + b
                        if 0 <= u < H and 0 <= v < W: occ[u, v] = lid
        S.append(m); N.append(k); m += k
    return X[:m], Wd[:m], np.array(S), np.array(N)

@njit(cache=True, parallel=True)
def lic(D, noise, L):
    """沿流向把噪声抹开：毛笔鬃毛的丝"""
    H, W = noise.shape; O = np.zeros((H, W), np.float32)
    for y in prange(H):
        for x in range(W):
            s = 0.; n = 0.
            for sg in (1., -1.):
                fx, fy = x + .5, y + .5; px, py = D[y, x, 0] * sg, D[y, x, 1] * sg
                for i in range(L):
                    ix, iy = int(fx), int(fy)
                    if ix < 0 or iy < 0 or ix >= W or iy >= H: break
                    vx, vy = D[iy, ix]
                    if vx * px + vy * py < 0: vx = -vx; vy = -vy
                    if vx == 0 and vy == 0: break
                    s += noise[iy, ix]; n += 1; fx += vx; fy += vy; px, py = vx, vy
            O[y, x] = s / max(n, 1.)
    return O

def polylines(mask, minlen):
    """骨架 → 折线"""
    sk = skeletonize(mask); H, W = sk.shape; pts = set(zip(*np.nonzero(sk))); nb = lambda p: [(p[0] + a, p[1] + b) for a in (-1, 0, 1) for b in (-1, 0, 1) if (a or b) and (p[0] + a, p[1] + b) in pts]
    out = []; ends = [p for p in pts if len(nb(p)) == 1]; used = set()
    def walk(p):
        line = [p]; used.add(p); d = None
        while True:
            c = [q for q in nb(line[-1]) if q not in used]
            if not c: break
            if len(line) > 4: v = (line[-1][0] - line[-5][0], line[-1][1] - line[-5][1]); c.sort(key=lambda q: -((q[0] - line[-1][0]) * v[0] + (q[1] - line[-1][1]) * v[1]))
            else: c.sort(key=lambda q: abs(q[0] - line[-1][0]) + abs(q[1] - line[-1][1]))
            line.append(c[0]); used.add(c[0])
        return line
    for p in ends + sorted(pts):
        if p in used: continue
        l = walk(p)
        if len(l) >= minlen: out.append(np.array(l, 'f8')[:, ::-1])
    return out

def ink_line(C, l, w, s=3., ink=1., wob=.25):
    l = np.column_stack([gaussian_filter1d(l[:, 0], s, mode='nearest'), gaussian_filter1d(l[:, 1], s, mode='nearest')])[::2]; n = len(l)
    if n < 3: return
    t = np.linspace(0, 1, n); taper = np.minimum(1, np.minimum(t, 1 - t) * max(n / 14, 4)) ** .7; nz = gaussian_filter1d(RNG.normal(size=n + 40), 9)[20:-20] * 6
    wd = np.broadcast_to(w, n) if np.ndim(w) == 0 else np.interp(t, np.linspace(0, 1, len(w)), w)
    stroke(C, l[:, 0].astype('f8'), l[:, 1].astype('f8'), (wd * (.18 + .82 * taper) * (1 + wob * nz)).clip(.3).astype('f8'), ink)

# ------------------------------------------------------------ 画面
class Page:
    def __init__(s, d):
        g = np.load(d + '/geo.npz'); s.cam = json.load(open(d + '/cam.json')); s.W, s.H = s.cam['W'], s.cam['H']; s.key, s.n, s.p, s.ao = g['key'], g['n'], g['p'], g['ao']; s.id = np.round(g['id']).astype(int); s.tone = np.load(d + '/tone.npy'); s.rim = np.load(d + '/rim.npy')
        s.M, s.P = np.array(s.cam['M']), np.array(s.cam['P']); s.k = s.W / 2480; s.C = np.zeros((s.H, s.W), 'f8'); nm = {int(k): v for k, v in s.cam['names'].items()}
        def cls(v):
            v = v.split('.')[0]; k = v.split()[-1]
            if v in ('头', 'forearm', 'lefthand'): return 1
            if v.startswith('眼'): return 2
            if v == 'hand' or v.startswith(('黑暗', '影子')) or k in ('nail', 'nailtip', 'cuticle'): return 8
            if v.startswith('披风'): return 5
            if v.startswith('枪'): return 7
            if k in ('leather', 'hide', 'leather2', 'sole', 'heel'): return 4
            if k in ('zip', 'steel', 'buckle', 'spur'): return 6
            if k in ('thread', 'cord'): return 9
            return 3
        lut = np.zeros(max(nm) + 2, int)
        for i, v in nm.items(): lut[i] = cls(v)
        s.nm = nm; s.cl = lut[np.clip(s.id, 0, len(lut) - 1)]; s.cl[s.id == 0] = 0
        s.view = np.array(s.cam['cam']) - s.p; s.dist = np.linalg.norm(s.view, axis=2); s.dist[s.cl == 0] = 99; s.view /= s.dist[..., None]
        s.R = s.M[:3, :3]
    def proj(s, q):
        c = np.column_stack([q, np.ones(len(q))]) @ s.M.T; z = -c[:, 2]; c = c @ s.P.T; return np.column_stack([(c[:, 0] / c[:, 3] * .5 + .5) * s.W, (.5 - c[:, 1] / c[:, 3] * .5) * s.H]), np.linalg.norm(q - np.array(s.cam['cam']), axis=1)
    def field(s, axis, tilt=0):
        """环绕形体的线：法线 × 轴，投到纸面"""
        t = np.cross(gaussian_filter(s.n, (2.5 * s.k * 2, 2.5 * s.k * 2, 0)), axis) @ s.R.T; d = np.stack([t[..., 0], -t[..., 1]], -1); l = np.linalg.norm(d, axis=2); d = d / np.maximum(l, 1e-6)[..., None]; d[l < .04] = (.94, .34)
        if tilt: c, z = math.cos(tilt), math.sin(tilt); d = np.stack([d[..., 0] * c - d[..., 1] * z, d[..., 0] * z + d[..., 1] * c], -1)
        d[s.cl == 0] = 0; return d.astype('f8')
    def hatch(s, D, T, t0, sep, wmin, wk, minlen=14, ink=1., seed=1):
        k = s.k; sep *= k; ys, xs = np.nonzero(T >= t0)
        if not len(ys): return
        i = np.random.default_rng(seed).permutation(len(ys))[:int(len(ys) / max(sep * sep * .35, 1))]; sd = np.column_stack([xs[i], ys[i]]).astype('f8') + .5
        X, w, S, N = trace(D, T.astype('f8'), t0, sep, 1.6 * k if k > .6 else 1., minlen * k, sd, wmin * k, wk * k, seed)
        if len(S): many(s.C, X.astype('f8'), S, N, w.astype('f8'), np.full(len(S), ink))

def curves(pg, P, R=None):
    n, k = P.shape[:2]; import blib as B; q, d = pg.proj(B.tb(P.reshape(-1, 3)).astype('f8')); return q.reshape(n, k, 2), d.reshape(n, k)

def draw(d, out):
    pg = Page(d); C, k, H, W, cl = pg.C, pg.k, pg.H, pg.W, pg.cl; skin, eye, cloth, leather, cape, metal, gun, dark, thread = [cl == i for i in range(1, 10)]
    lit = np.clip(pg.key / np.percentile(pg.key[skin], 92), 0, 1.5) if skin.any() else pg.key; lit = gaussian_filter(lit, 1.2 * k * 2); ao = gaussian_filter(pg.ao / max(np.percentile(pg.ao, 99), 1e-6), 1.5 * k * 2); lum = pg.tone @ [.3, .59, .11]; nv = np.abs((pg.n * pg.view).sum(2)); fig = cl > 0
    # ---- 涂黑与排线的墨调 ----
    T = np.zeros((H, W))
    st = .62 * ss(.50, .18, lit) + .16 * ss(.80, .50, lit) + .55 * ss(.62, .30, ao) + .18 * ss(.42, .16, nv); T[skin] = np.clip(st, 0, 1)[skin]
    lg = lambda m, a, b: ss(np.log(np.percentile(lum[m], a) + 1e-5), np.log(np.percentile(lum[m], b) + 1e-5), np.log(gaussian_filter(lum, 1.1 * k * 2) + 1e-5)) if m.any() else np.zeros_like(lum)
    hl = np.zeros((H, W))                                                      # 黑料子上的留白
    for m, a, b in ((cloth, 62, 99.3), (leather, 50, 97), (cape, 70, 99.6), (metal, 25, 85), (gun, 55, 97)): hl[m] = lg(m, a, b)[m]
    black = fig & ~skin & ~eye; C[black] = 1.
    # ---- 皮肤：一层细排线，暗部加交叉，最深处涂实 ----
    A = np.array([.30, -.10, 1.]); A /= np.linalg.norm(A); D1, D2 = pg.field(A, .62), pg.field(A, 1.12); s = lambda t: np.where(skin, t, 0)
    pg.hatch(D1, s(T), .20, 8.5, 1.3, 2.6, 26, seed=1); pg.hatch(D2, s(T), .52, 9.5, 1.2, 2.6, 22, seed=2); pg.hatch(pg.field(A, .05), s(T), .80, 7.5, 1.6, 3.5, 14, seed=3)
    C[skin & (gaussian_filter(T, 1.5 * k) > .985)] = 1.
    # ---- 布料：黑底上用白线刻出褶子的亮面 ----
    D = pg.field(np.array([0, 0, 1.]), .9); m = np.where(cloth, hl, 0); pg.hatch(D, m, .34, 9, .7, 3.6, 18, 0., 4); pg.hatch(pg.field(np.array([0, 0, 1.]), 1.5), m, .74, 9, .8, 3., 12, 0., 5)
    m = np.where(leather | gun, hl, 0); pg.hatch(pg.field(np.array([0, 0, 1.]), .25), m, .42, 6.5, .9, 6.5, 8, 0., 6); C[(leather | gun | metal) & (hl > .93)] = 0.
    m = np.where(metal, hl, 0); C[metal & (m > .60)] = 0.
    # ---- 披风：飞白。流向顺着布垂下的方向，墨干的地方露出鬃毛丝 ----
    F = pg.field(np.array([.15, .1, 1.]), math.pi / 2); F[~cape] = 0; nz = RNG.random((H, W)).astype('f4'); nz = gaussian_filter(nz, .8 * k * 2); nz = (nz - nz.mean()) / nz.std(); f = lic(F, nz, int(150 * k)); f = (f - f[cape].mean()) / (f[cape].std() + 1e-6) if cape.any() else f
    big = gaussian_filter(RNG.normal(size=(H, W)), 60 * k); big /= big.std(); dry = np.where(cape, 2.55 - 2.5 * hl - .35 * big, 9); C[cape] = np.where(f > dry, 0., 1.)[cape]
    C[thread & (lum > np.percentile(lum[thread], 45) if thread.any() else thread)] = 0.
    # ---- 边线 ----
    lines(pg, lit)
    # ---- 五官与毛发 ----
    eyes(pg); hair(pg); shadow(pg)
    page = finish(pg); Image.fromarray(page).save(out, dpi=(300, 300)); print(out, page.shape)

def lines(pg, lit):
    C, k, cl = pg.C, pg.k, pg.cl; p, n, H, W = pg.p, pg.n, pg.H, pg.W; e_sil = np.zeros((H, W), bool); e_in = e_sil.copy(); e_fold = e_sil.copy(); bw = np.isin(cl, (3, 4, 5, 6, 7, 8, 9)); r = max(int(round(1.6 * k)), 1)
    for ax in (0, 1):
        q = lambda a: np.roll(a, -r, ax); gap = np.abs(((q(p) - p) * n).sum(2)); g2 = np.abs(((q(p) - p) * q(n)).sum(2)); jump = (np.minimum(gap, g2) > .0045) | ((cl == 0) != (q(cl) == 0)); e_sil |= jump; e_in |= (pg.id != q(pg.id)) & ~jump & (cl > 0) & (q(cl) > 0) & (cl != 9) & (q(cl) != 9); e_fold |= (n * q(n)).sum(2) < (.90 if k > .6 else .86)
    for a in (e_sil, e_in, e_fold): a[:4] = a[-4:] = False; a[:, :4] = a[:, -4:] = False
    front = np.minimum(pg.dist, gaussian_filter(np.where(cl > 0, pg.dist, 9), 1)); near = lambda m: binary_dilation(m, iterations=max(int(2 * k), 1)); skin = np.isin(cl, (1, 2))
    # 皮肤一侧用黑线，黑料子之间用白线分开
    sk = near(skin); dark_side = ss(.9, .2, lit)
    for l in polylines(near(e_sil & (sk | (cl == 0) | (np.roll(cl, 2, 0) == 0))), int(14 * k)):
        i = np.clip(l.astype(int), 0, [W - 1, H - 1]); w = (4.2 + 3.6 * gaussian_filter1d(dark_side[i[:, 1], i[:, 0]], 9)) * k; ink_line(C, l, w[::6] if len(w) > 24 else 5 * k, 3)
    for l in polylines(near(e_fold & binary_erosion(skin, iterations=2) & ~near(e_sil)), int(12 * k)): ink_line(C, l, 2.6 * k, 3)
    for l in polylines(near((e_in | e_sil) & binary_erosion(binary_closing(bw, iterations=2), iterations=int(5 * k)) & ~sk), int(16 * k)): ink_line(C, l, 2.3 * k, 3, 0.)

def eyes(pg):
    import blib as B; C, k = pg.C, pg.k; e = np.load(OUT + '/eyes.npz'); from headlib import EYE
    lum = pg.tone @ [.3, .59, .11]
    for s, nm in ((1, 'L'), (-1, 'R')):
        v, gd, col = e[nm + 'iv'], e[nm + 'gold'], e[nm + 'col']; q, d = pg.proj(B.tb(v).astype('f8')); m = pg.cl == 2; ix = np.clip(q.astype(int), 0, [pg.W - 1, pg.H - 1]); see = m[ix[:, 1], ix[:, 0]] & (np.abs(pg.dist[ix[:, 1], ix[:, 0]] - d) < .004)
        if not see.any(): continue
        # 角膜顶点附近 = 虹膜；白底、黑虹膜、放射细线、白高光
        c0 = v.mean(0); axis = v[np.argmax(np.linalg.norm(v - c0, axis=1) * 0 + e[nm + 'ov'][0] @ (e[nm + 'ov'][0] - c0) * 0 + (v - c0) @ (e[nm + 'ov'][0] - c0))] * 0 + (e[nm + 'ov'][0] - c0); axis /= np.linalg.norm(axis); rad = np.linalg.norm((v - c0) - ((v - c0) @ axis)[:, None] * axis, axis=1); fr = (v - c0) @ axis > 0
        lay = np.zeros(C.shape); wt = lay.copy(); L = np.where(fr & (rad < 5.9), 1., .0); L = np.where(fr & (rad < 5.3) & (rad > 2.6), .80, L); g = np.clip((gd + .03) / .06, 0, 1)
        for a, b in ((lay, L), (wt, np.ones(len(v)))): np.add.at(a, (ix[see, 1], ix[see, 0]), b[see])
        w = gaussian_filter(wt, 1.1 * k); T = np.where(w > 1e-4, gaussian_filter(lay, 1.1 * k) / np.maximum(w, 1e-4), 0); box = m & (w > 1e-4); sh = binary_dilation(~m, iterations=int(5 * k)); C[box] = np.maximum(ss(.35, .65, T), np.where(np.roll(sh, int(4 * k), 0), .0, 0))[box]
        pg.gold = getattr(pg, 'gold', np.zeros(C.shape)); G = np.zeros(C.shape); np.add.at(G, (ix[see, 1], ix[see, 0]), g[see]); G = np.where(w > 1e-4, gaussian_filter(G, 1.0 * k) / np.maximum(w, 1e-4), 0) * box; pg.gold = np.maximum(pg.gold, ss(.35, .65, G)); C[:] = np.where(G > .5, 0, C)
        a = B.tb((c0 + axis * 12)[None]); 
        a, _ = pg.proj(a.astype('f8')); r = 5.2 * k * .9; x, y = a[0]; yy, xx = np.ogrid[:pg.H, :pg.W]; C[((xx - x + 9 * k) ** 2 + (yy - y + 5 * k) ** 2 < r * r) & m] = 0

def hair(pg):
    import blib as B; C, k = pg.C, pg.k; h = np.load(OUT + '/hair.npz')
    def vis(q, d, tol): i = np.clip(q.astype(int), 0, [pg.W - 1, pg.H - 1]); return d < pg.dist[i[..., 1], i[..., 0]] + tol
    # 眉、睫毛、胡茬：一根一笔
    for key, step, w0, tol in (('bP', 1, 3.0, .006), ('lP', 1, 3.6, .006), ('sP', 5, 1.7, .004)):
        q, d = curves(pg, h[key][::step]); v = vis(q, d, tol).all(1); q = q[v]; n, m = q.shape[:2]
        if n: w = np.broadcast_to(np.linspace(1, .25, m) * w0 * k, (n, m)); many(C, q.reshape(-1, 2).copy(), np.arange(n) * m, np.full(n, m), w.reshape(-1).copy().astype('f8'), np.ones(n))
    # 头发：从后往前一根根盖，受光的发绺用白线
    P = h['hP']; P = P[RNG.permutation(len(P))[:90000]]; q, d = curves(pg, P); v = vis(q, d, .012); T = np.gradient(P, axis=1); T /= np.linalg.norm(T, axis=2)[..., None] + 1e-9
    L = np.array([-.62, .52, .58]); L /= np.linalg.norm(L); c = np.array(pg.cam['cam']) * 1000; V = np.array([c[0], c[2], -c[1]]); V /= np.linalg.norm(V); Hh = (L + V) / np.linalg.norm(L + V); gl = np.exp(-((T @ Hh) / .17) ** 2) * np.clip(((P - [0, 10, -20]) @ L) / 95, 0, 1)
    from headlib import noise
    lock = noise(P[:, 0] / 5.5, 3); rnd = RNG.random(len(P)); on = (lock > .02) & (rnd < .30); order = np.argsort(-d[:, 12]); n, m = q.shape[:2]; tp = np.interp(np.linspace(0, 1, m), [0, .55, 1], [1, 1, .16])
    for i in order:
        a = v[i]
        if not a.any(): continue
        j = np.nonzero(a)[0]; j0, j1 = j[0], j[-1] + 1
        if j1 - j0 < 4: continue
        x, y = q[i, j0:j1, 0].copy(), q[i, j0:j1, 1].copy(); stroke(C, x, y, (2.7 * k * tp[j0:j1]).astype('f8'), 1.)
        if on[i]:
            g = np.clip((gl[i] - .34) * 2.2, 0, 1) * a; z = np.nonzero(g > .04)[0]
            if len(z) > 3: z0, z1 = z[0], z[-1] + 1; stroke(C, q[i, z0:z1, 0].copy(), q[i, z0:z1, 1].copy(), (np.maximum(g[z0:z1], .02) * 2.3 * k).astype('f8'), 0.)

def shadow(pg):
    """黑暗：枯笔。墨丝用一束束鬃毛画出，边上飞溅"""
    C, k = pg.C, pg.k; d = np.load(OUT + '/dark.npz')
    for key, w0, sp in (('P', 2.6, 1.6), ('tP', 5.0, 4.)):
        q, z = curves(pg, d[key]); i = np.clip(q.astype(int), 0, [pg.W - 1, pg.H - 1]); v = z < pg.dist[i[..., 1], i[..., 0]] + .03; m = q.shape[1]; tp = np.interp(np.linspace(0, 1, m), [0, .15, .6, 1], [.6, 1, .8, .1])
        for a, b in zip(q, v):
            if b.sum() < 4: continue
            for _ in range(2 if key == 'P' else 5):
                o = RNG.normal(size=2) * sp * k; w = tp * w0 * k * RNG.uniform(.5, 1.2); j = np.nonzero(b)[0]; j = np.arange(j[0], j[-1] + 1); br = RNG.random() < .4; e = int(len(j) * RNG.uniform(.5, 1)) if br else len(j)
                if e > 3: stroke(C, (a[j[:e], 0] + o[0]).copy(), (a[j[:e], 1] + o[1]).copy(), w[j[:e]].astype('f8'), 1.)
    a = q[:, -1]; n = 420; c = a[RNG.integers(0, len(a), n)] + RNG.normal(size=(n, 2)) * 60 * k
    for x, y in c: r = RNG.lognormal(.3, .8) * 1.6 * k; stroke(C, np.array([x, x + .1]), np.array([y, y + RNG.uniform(0, 6) * k]), np.array([r, r * .6]) * 2, 1.)

def finish(pg):
    c = np.clip(pg.C, 0, 1); a = 1 - c[..., None] * np.array([1, 1, 1.]); a = a * np.array([.985, .98, .965]) + (1 - a) * .035
    if hasattr(pg, 'gold'): g = pg.gold[..., None]; a = a * (1 - g) + g * np.array([.86, .62, .16])
    return (np.clip(a, 0, 1) * 255 + .5).astype('u1')

if __name__ == '__main__': draw(sys.argv[1], sys.argv[2])
