"""逐根毛发：头发、眉毛、睫毛、胡茬。每根发丝沿梳向场生长，受重力、碰撞、发束聚拢影响。"""
import os
import sys
import time
import numpy as np
from scipy.spatial import cKDTree
from headlib import Head, EYE, ss, ga, fbm, noise, scalp_mask, beard_density, brow_mask, brow_line

OUT = os.environ.get("OUT", "/tmp/shadow-man")


def nz(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


def sample(v, q, dens, n, rng):
    """按顶点密度在四边形网格上撒根"""
    a, b, c, d = (v[q[:, i]] for i in range(4))
    ar = 0.5 * np.linalg.norm(np.cross(c - a, d - b), axis=1) * dens[q].mean(1)
    cs = np.cumsum(ar)
    f = np.searchsorted(cs, rng.random(n) * cs[-1])
    s, t = rng.random((2, n, 1))
    p = (a[f] * (1 - s) + b[f] * s) * (1 - t) + (d[f] * (1 - s) + c[f] * s) * t
    return p.astype(np.float32), f


def normals(hd, p, e=0.8):
    return nz(hd.grad(p, e))


def smooth_nrm(hd, p):
    """大尺度法线（忽略皱纹）"""
    return nz(hd.grad(p, 4.0))


# ------------------------------------------------------------------ 头发
WH = np.array([10.0, 103.0, -44.0])     # 发旋


def lock_params(p, rng):
    """由发束根部位置决定这束头发的长度、梳向、蓬起、贴合层次、波浪"""
    x, y, z = p.T
    n = len(p)
    part = 15 + 3 * np.sin(z / 30)                                   # 分缝（角色左侧）
    side = np.tanh((x - part) / 7.0)                                 # +1 左，-1 右
    top = ss(48, 88, y)
    front = ss(5, 55, z) * ss(40, 66, y)
    back = ss(-20, -60, z)
    r = p - WH
    rl = np.hypot(r[:, 0], r[:, 2])
    radial = nz(r * np.array([1, 0.4, 1]))
    sw = (1.15 * ga(rl / 34))[:, None]                               # 发旋：近处以螺旋方向为主，盖住头皮
    radial = radial * np.cos(sw) + np.column_stack([radial[:, 2], 0 * x, -radial[:, 0]]) * np.sin(sw)
    crown = ga(rl / 30)
    comb = np.zeros((n, 3))
    # 顶部：从发旋向外、按分缝倒向两侧、整体向前
    ct = radial * 0.75 + np.column_stack([side * 0.70, -0.25 + 0 * x, 0.55 + 0 * x]) * (0.15 + 0.85 * ss(-50, 10, z))[:, None]
    # 前额：右侧刘海往前往右下垂；左侧往左掠开，露出左眼
    cf = np.column_stack([np.where(side > 0, 0.95, -0.42), np.full(n, -0.35), np.where(side > 0, 0.45, 0.95)])
    cs = np.column_stack([0.12 * np.sign(x), np.full(n, -1.0), np.full(n, -0.30)])
    cb = np.column_stack([0.10 * np.sign(x), np.full(n, -1.0), np.full(n, -0.12)])
    comb = ct * top[:, None] + (cs * (1 - back[:, None]) + cb * back[:, None]) * (1 - top[:, None])
    comb = comb * (1 - front[:, None]) + cf * front[:, None]
    comb += rng.normal(0, 0.30, (n, 3)) * (1 - 0.6 * crown)[:, None]
    # 长度
    L = 50 + 46 * top
    L = L * (1 - front) + (np.where(side > 0, 96, 100)) * front
    L = np.where(z < -30, np.interp(y, [-92, -70, -40, 0, 50, 100], [16, 28, 50, 70, 88, 98]), L)
    sb = ss(-2, 14, z) * ss(26, 4, y)                                  # 鬓角短
    L = L * (1 - sb) + (18 + 14 * ss(-12, 20, y)) * sb
    L *= rng.lognormal(0, 0.17, n)
    lift = 0.20 + 0.55 * top + 0.55 * front - 0.35 * crown + 0.10 * rng.normal(size=n)
    layer = 1.4 + 3.0 * ss(10, 55, y) + 9.5 * ss(58, 100, y) + 3.0 * front
    layer = layer * rng.uniform(0.25, 1.65, n) + 0.4
    grav = 1.0 + 0.25 * rng.normal(size=n)
    wave = rng.uniform(1.2, 5.2, n) * (0.4 + 0.6 * ss(40, 90, L)) * (1 - 0.65 * crown)
    wl = rng.uniform(42, 78, n)
    ph = rng.uniform(0, 2 * np.pi, (n, 2))
    return dict(comb=nz(comb), L=L, lift=np.clip(lift, 0.15, 1.5), layer=layer, grav=grav, wave=wave, wl=wl, ph=ph, seed=rng.uniform(0, 100, (n, 3)))


def grow(hd, root, P, k=26):
    """沿场积分生长。P: 每根参数"""
    n = len(root)
    N0 = smooth_nrm(hd, root)
    comb = P["comb"] - N0 * (P["comb"] * N0).sum(1, keepdims=True)
    comb = nz(comb)
    d = nz(N0 * P["lift"][:, None] + comb)
    ds = (P["L"] / (k - 1))[:, None]
    pts = np.empty((n, k, 3), np.float32)
    pts[:, 0] = root - N0 * 0.6
    p = root + N0 * 0.1
    g = np.array([0, -1.0, 0])
    for i in range(1, k):
        t = i / (k - 1)
        s = (P["L"] * t)[:, None]
        gw = 0.046 * ss(0.02, 0.40, t) * P["grav"][:, None]
        cw = 0.030 * (1 - ss(0.10, 0.75, t))
        nv = np.column_stack([noise(p / 34 + P["seed"], 1), noise(p / 34 + P["seed"], 2), noise(p / 34 + P["seed"], 3)])
        d = nz(d + ds * (gw * g + cw * comb + 0.0125 * nv))
        q = p + d * ds
        sd = hd.eval(q)
        nn = nz(hd.grad(q, 1.5))
        clear = P["layer"] * ss(0.0, 0.26, t) * (1 - 0.35 * ss(0.6, 1.0, t)) + 0.25
        pen = np.maximum(clear - sd, 0)[:, None]
        q = q + nn * np.minimum(pen, 5.0) * 0.85
        d2 = nz(q - p)
        inw = np.minimum((d2 * nn).sum(1, keepdims=True), 0) * (sd < clear + 1.5)[:, None]
        d = nz(d2 - nn * inw * 0.9)
        p = p + d * ds
        pts[:, i] = p
    # 波浪
    T = nz(np.gradient(pts, axis=1))
    a = nz(np.cross(T, np.array([0.3, 0.2, 1.0])))
    b = np.cross(T, a)
    t = np.linspace(0, 1, k)[None]
    s = t * P["L"][:, None]
    am = P["wave"][:, None] * ss(0.05, 0.7, t)
    pts += (a * (am * np.sin(2 * np.pi * s / P["wl"][:, None] + P["ph"][:, :1]))[..., None] + b * (0.7 * am * np.sin(2 * np.pi * s / (P["wl"][:, None] * 1.23) + P["ph"][:, 1:]))[..., None]).astype(np.float32)
    return pts


def scalp_hair(hd, v, q, n=90000, k=26, nlock=300, nsub=3200, seed=4):
    rng = np.random.default_rng(seed)
    A = hd.attr(v)
    dens = scalp_mask(v, A) * (1 + 0.8 * ga(np.linalg.norm(v - WH, axis=1) / 30))
    root, f = sample(v, q, dens, n, rng)
    # 发束中心
    lc = root[rng.permutation(n)[: nlock * 12]]
    keep = [0]
    dmin = 7.2
    for i in range(1, len(lc)):
        if len(keep) >= nlock:
            break
        if ((lc[keep] - lc[i]) ** 2).sum(1).min() > dmin**2:
            keep.append(i)
    lc = lc[keep]
    LP = lock_params(lc, rng)
    # 次级发束
    si = rng.permutation(n)[:nsub]
    sc = root[si]
    jit = noise(sc / 9, 77)[:, None] * 5.0
    sl = cKDTree(lc).query(sc + jit)[1]
    # 每根头发 -> 次级发束 -> 发束
    hs = cKDTree(sc).query(root + rng.normal(0, 0.5, root.shape))[1]

    def inherit(ids, pos, amt):
        own = lock_params(pos, rng)
        P = {}
        for a in LP:
            x = LP[a][ids]
            o = own[a]
            w = amt.get(a, amt["_"])
            P[a] = x * (1 - w) + o * w
        P["seed"] = LP["seed"][ids] + rng.normal(0, amt["_"] * 0.35, (len(ids), 3))
        P["ph"] = LP["ph"][ids] + rng.normal(0, amt["_"] * 1.2, (len(ids), 2))
        P["comb"] = nz(P["comb"])
        return P

    G1 = grow(hd, lc, LP, k)
    P2 = inherit(sl, sc, {"_": 0.18, "L": 0.25, "layer": 0.22})
    G2 = grow(hd, sc, P2, k)
    P3 = {a: P2[a][hs] for a in P2}
    m = len(root)
    P3["L"] = P3["L"] * rng.triangular(0.55, 1.0, 1.06, m) * np.where(rng.random(m) < 0.12, rng.uniform(0.35, 0.8, m), 1)
    P3["layer"] = np.maximum(P3["layer"] + rng.normal(0, 0.9, m), 0.4)
    P3["comb"] = nz(P3["comb"] + rng.normal(0, 0.06, (m, 3)))
    P3["lift"] = P3["lift"] + rng.normal(0, 0.05, m)
    H = grow(hd, root, P3, k)
    # 聚拢：发丝 -> 次级发束 -> 发束
    t = np.linspace(0, 1, k)[None, :, None]
    fly = (rng.random(m) < 0.035)
    c2 = (0.90 * ss(0.02, 0.70, t) * rng.uniform(0.60, 1.0, (m, 1, 1))) * np.where(fly, 0.15, 1)[:, None, None]
    c1 = (0.86 * ss(0.10, 1.0, t) * rng.uniform(0.35, 1.0, (nsub, 1, 1)))
    # 次级发束向主发束聚
    d1 = G1[sl] - G2
    far = ss(34, 14, np.linalg.norm(d1, axis=2, keepdims=True))
    G2c = G2 + d1 * c1 * far
    d2 = G2c[hs] - H
    far = ss(20, 7, np.linalg.norm(d2, axis=2, keepdims=True))
    H = H + d2 * c2 * far
    # 飞发与微扰
    s = (P3["L"][:, None] * t[..., 0])
    nn = np.stack([noise(np.column_stack([(s / 16).ravel(), np.repeat(np.arange(m) * 1.37, k), np.full(m * k, 3.1 * j)]), 5 + j).reshape(m, k) for j in range(3)], -1)
    H = H + nn * (np.where(fly, 5.5, 0.55)[:, None, None]) * ss(0.1, 1.0, t)
    # 不穿头皮
    for _ in range(2):
        Q = H[:, 1:].reshape(-1, 3)
        sd = hd.eval(Q)
        bad = sd < 0.35
        if bad.any():
            Q[bad] += nz(hd.grad(Q[bad], 0.8)) * (0.35 - sd[bad])[:, None]
            H[:, 1:] = Q.reshape(m, k - 1, 3)
    R = 0.042 * rng.lognormal(0, 0.13, (m, 1)) * np.interp(np.linspace(0, 1, k), [0, 0.75, 1], [1, 0.95, 0.35])[None]
    return H.astype(np.float32), R.astype(np.float32), rng.random(m).astype(np.float32)


def short_hair(hd, root, dirv, L, k, lie, curl, rng, bend=0.0):
    """短毛：眉、胡茬。lie=与皮肤夹角的正弦"""
    N = normals(hd, root)
    T = nz(dirv - N * (dirv * N).sum(1, keepdims=True))
    d = nz(T * np.sqrt(1 - lie**2)[:, None] + N * lie[:, None])
    t = np.linspace(0, 1, k)[None, :, None]
    s = t * L[:, None, None]
    B = np.cross(N, T)
    P = root[:, None] - N[:, None] * 0.35 + d[:, None] * s - N[:, None] * (s * t * lie[:, None, None] * 0.55) + B[:, None] * (curl[:, None, None] * s * t) + np.array([0, -1.0, 0]) * bend * s * t
    return P.astype(np.float32)


def brows(hd, v, q, seed=8, n=1350):
    rng = np.random.default_rng(seed)
    A = hd.attr(v)
    m = brow_mask(v, A)
    m = m * (0.62 + 0.38 * noise(v / 2.1, 5))
    root, _ = sample(v, q, np.clip(m, 0, 1), n, rng)
    a = hd.attr(root)
    x = np.abs(a["x"])
    sg = np.sign(a["x"])
    cy = brow_line(x)
    rel = a["y"] - cy
    # 眉头向上竖，眉身向外，上缘下压、下缘上扬，汇成眉脊
    ang = np.interp(x, [13, 17, 22, 30, 42, 54], [74, 58, 34, 16, -8, -30]) - rel * 6.0 + rng.normal(0, 14, n)
    an = np.radians(ang)
    dv = np.column_stack([np.cos(an) * sg, np.sin(an), np.full(n, -0.1)])
    L = np.interp(x, [13, 20, 34, 48, 54], [6.5, 9.0, 9.5, 8.0, 5.5]) * rng.uniform(0.65, 1.12, n)
    P = short_hair(hd, root, dv, L, 8, np.clip(rng.normal(0.30, 0.07, n), 0.12, 0.5), rng.normal(0, 0.12, n), rng, 0.06)
    R = rng.uniform(0.030, 0.046, (n, 1)) * np.interp(np.linspace(0, 1, 8), [0, 0.5, 1], [0.9, 1, 0.12])[None]
    return P, R.astype(np.float32), rng.random(n).astype(np.float32)


def lashes(hd, seed=12):
    rng = np.random.default_rng(seed)
    PP, RR = [], []
    for side in (1, -1):
        for upper in (True, False):
            n = 150 if upper else 78
            u = np.sort(rng.uniform(-12.0 if upper else -10.5, 12.9 if upper else 12.0, n))
            up, lo = hd.lids(u)
            y = up + rng.uniform(0.35, 1.0, n) if upper else lo - rng.uniform(0.35, 0.9, n)
            o = np.column_stack([EYE[0] + u, y, np.full(n, 112.0)])
            o[:, 0] *= side
            root, hit = hd.ray(o, (0, 0, -1), 60, 160, 0.02)
            root, u, n = root[hit], u[hit], int(hit.sum())
            s = (u + 16.6) / 30.5
            fan = (s - 0.42) * 62 + rng.normal(0, 7, n)
            L = (np.interp(s, [0.1, 0.3, 0.6, 0.85, 1], [4.5, 7.0, 8.6, 9.0, 6.0]) if upper else np.interp(s, [0.1, 0.4, 0.8, 1], [2.6, 3.8, 5.0, 3.8])) * rng.uniform(0.7, 1.08, n)
            k = 10
            t = np.linspace(0, 1, k)[None, :, None]
            # 亚洲男性的睫毛：直、略下压，末端轻翘
            el0, el1 = (-26, 16) if upper else (-34, -52)
            e0, e1 = np.radians(el0 + rng.normal(0, 6, n)), np.radians(el1 + rng.normal(0, 9, n))
            f = np.radians(fan) * side
            def dirn(e):
                return np.column_stack([np.sin(f) * np.cos(e), np.sin(e), np.cos(f) * np.cos(e)])
            d0, d1 = dirn(e0)[:, None], dirn(e1)[:, None]
            sL = L[:, None, None]
            P = root[:, None] - d0 * 0.5 + sL * (d0 * (t - t**2 / 2) + d1 * t**2 / 2)
            PP.append(P)
            RR.append(np.repeat((rng.uniform(0.034, 0.048, n) if upper else rng.uniform(0.022, 0.032, n))[:, None], k, 1) * np.interp(np.linspace(0, 1, k), [0, 0.4, 1], [1, 0.85, 0.08])[None])
    P = np.concatenate(PP).astype(np.float32)
    # 几根相邻睫毛聚成一簇
    return P, np.concatenate(RR).astype(np.float32), rng.random(len(P)).astype(np.float32)


def stubble(hd, v, q, seed=21, n=24000):
    rng = np.random.default_rng(seed)
    A = hd.attr(v)
    b = beard_density(v, A)
    m = b * (0.70 + 0.30 * noise(v / 3.5, 6))
    root, _ = sample(v, q, np.clip(m, 0, 1), n, rng)
    a = hd.attr(root)
    x, y = a["x"], a["y"]
    up = ss(-49, -56, y) * ss(-70, -62, y) * (np.abs(x) < 30)          # 上唇：向下向外
    dv = np.column_stack([np.sign(x) * (0.35 * up + 0.10 * (1 - up)) - x / 60 * 0.25 * (1 - up), np.full(n, -1.0), 0.15 - 0.35 * ss(-105, -122, y)]) + rng.normal(0, 0.22, (n, 3))
    dens = np.clip(np.interp(np.abs(x), [0, 25, 45, 70], [1.0, 0.95, 0.75, 0.6]), 0, 1)
    L = rng.lognormal(np.log(2.3), 0.34, n) * dens * (0.9 + 0.5 * ga(x / 24) * ga((y + 101) / 16))
    P = short_hair(hd, root, dv, L, 5, np.clip(rng.normal(0.62, 0.13, n), 0.25, 0.95), rng.normal(0, 0.25, n), rng, 0.05)
    R = rng.uniform(0.038, 0.060, (n, 1)) * np.interp(np.linspace(0, 1, 5), [0, 0.6, 1], [1, 0.95, 0.45])[None]
    return P, R.astype(np.float32), rng.random(n).astype(np.float32)


def main(n=90000, what="all"):
    t = time.time()
    hd = Head()
    d = np.load(f"{OUT}/head.npz")
    v, q = d["v"], d["q"]
    old = dict(np.load(f"{OUT}/hair.npz")) if os.path.exists(f"{OUT}/hair.npz") else {}
    if what in ("all", "scalp"):
        old["hP"], old["hR"], old["hr"] = scalp_hair(hd, v, q, n)
        print("scalp", old["hP"].shape, round(time.time() - t, 1))
    if what in ("all", "face"):
        old["bP"], old["bR"], old["br"] = brows(hd, v, q)
        old["lP"], old["lR"], old["lr"] = lashes(hd)
        old["sP"], old["sR"], old["sr"] = stubble(hd, v, q)
        print("face hair", old["bP"].shape, old["lP"].shape, old["sP"].shape, round(time.time() - t, 1))
    np.savez(f"{OUT}/hair.npz", **old)


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 90000, sys.argv[2] if len(sys.argv) > 2 else "all")
