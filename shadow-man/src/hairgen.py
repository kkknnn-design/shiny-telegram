"""逐根毛发：头发、眉毛、睫毛、胡茬。每根发丝沿梳向场生长，受重力、碰撞、发束聚拢影响。"""
import os
import sys
import time
import numpy as np
import locks
from groom import groom
from headlib import Head, EYE, UM, UL, ss, ga, noise, beard_density, brow_mask, brow_line, scalp_mask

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


def brows(hd, v, q, seed=8, n=2700):
    rng = np.random.default_rng(seed)
    A = hd.attr(v)
    m = brow_mask(v, A)
    m = m * (0.80 + 0.20 * noise(v / 2.1, 5))
    m = m * (0.35 + 0.65 * ss(12, 22, np.abs(v[:, 0]))) * (1 + 0.7 * ga((np.abs(v[:, 0]) - 23) / 4))      # 眉头淡淡起头，竖毛与横毛交接处补密，免得断开
    root, _ = sample(v, q, np.clip(m, 0, 1), n, rng)
    a = hd.attr(root)
    x = np.abs(a["x"])
    sg = np.sign(a["x"])
    cy = brow_line(x)
    rel = a["y"] - cy
    # 眉头向上竖，眉身向外，上缘下压、下缘上扬，汇成眉脊
    ang = np.interp(x, [11, 16, 22, 28, 34, 44, 56], [42, 32, 21, 13, 6, -9, -34]) - rel * 4.0 + rng.normal(0, 14, n)
    an = np.radians(ang)
    dv = np.column_stack([np.cos(an) * sg, np.sin(an), np.full(n, -0.1)])
    L = np.interp(x, [13, 20, 34, 48, 54], [4.2, 5.8, 6.8, 6.4, 4.6]) * rng.uniform(0.65, 1.12, n)
    P = short_hair(hd, root, dv, L, 8, np.clip(rng.normal(0.20, 0.06, n) + 0.16 * ga((x - 20) / 6), 0.08, 0.5), rng.normal(0, 0.12, n), rng, 0.06)
    R = rng.uniform(0.031, 0.047, (n, 1)) * np.interp(np.linspace(0, 1, 8), [0, 0.5, 1], [0.9, 1, 0.12])[None]
    return P, R.astype(np.float32), rng.random(n).astype(np.float32)


def lashes(hd, seed=12):
    rng = np.random.default_rng(seed)
    PP, RR = [], []
    for side in (1, -1):
        for upper in (True, False):
            n = 380 if upper else 70
            u = np.sort(rng.uniform(-12.2 if upper else -10.5, UL - 1.0 if upper else UL - 1.8, n))
            up, lo = hd.lids(u)
            y = up + rng.uniform(0.35, 1.0, n) if upper else lo - rng.uniform(0.35, 0.9, n)
            o = np.column_stack([EYE[0] + u, y, np.full(n, 112.0)])
            o[:, 0] *= side
            root, hit = hd.ray(o, (0, 0, -1), 60, 160, 0.02)
            root, u, n = root[hit], u[hit], int(hit.sum())
            s = (u - UM) / (UL - UM)
            fan = (s - 0.42) * 62 + rng.normal(0, 7, n)
            L = (np.interp(s, [0.1, 0.3, 0.6, 0.85, 1], [4.0, 5.6, 6.6, 6.8, 5.0]) if upper else np.interp(s, [0.1, 0.4, 0.8, 1], [2.6, 3.8, 5.0, 3.8])) * rng.uniform(0.7, 1.08, n)
            k = 10
            t = np.linspace(0, 1, k)[None, :, None]
            # 亚洲男性的睫毛：直、略下压，末端轻翘
            el0, el1 = (-14, 34) if upper else (-34, -52)
            e0, e1 = np.radians(el0 + rng.normal(0, 6, n)), np.radians(el1 + rng.normal(0, 9, n))
            f = np.radians(fan) * side
            def dirn(e):
                return np.column_stack([np.sin(f) * np.cos(e), np.sin(e), np.cos(f) * np.cos(e)])
            d0, d1 = dirn(e0)[:, None], dirn(e1)[:, None]
            sL = L[:, None, None]
            P = root[:, None] - d0 * 0.5 + sL * (d0 * (t - t**2 / 2) + d1 * t**2 / 2)
            PP.append(P)
            RR.append(np.repeat((rng.uniform(0.046, 0.062, n) if upper else rng.uniform(0.022, 0.032, n))[:, None], k, 1) * np.interp(np.linspace(0, 1, k), [0, 0.4, 1], [1, 0.85, 0.08])[None])
    P = np.concatenate(PP).astype(np.float32)
    # 几根相邻睫毛聚成一簇
    return P, np.concatenate(RR).astype(np.float32), rng.random(len(P)).astype(np.float32)


def stubble(hd, v, q, seed=21, n=78000):
    """整片胡茬同一个密度；只有靠近上唇边的一部分留长，垂下来略微盖住唇缘"""
    rng = np.random.default_rng(seed)
    A = hd.attr(v)
    m = beard_density(v, A) * (0.84 + 0.16 * noise(v / 3.5, 6))
    root, _ = sample(v, q, np.clip(m, 0, 1), n, rng)
    a = hd.attr(root)
    x, y, ax = a["x"], a["y"], np.abs(a["x"])
    up = ss(-49, -56, y) * ss(-70, -62, y) * (ax < 30)                 # 上唇：向下向外
    dv = np.column_stack([np.sign(x) * (0.35 * up + 0.10 * (1 - up)) - x / 60 * 0.25 * (1 - up), np.full(n, -1.0), 0.15 - 0.35 * ss(-105, -122, y)])
    dv = dv + rng.normal(0, 0.24, (n, 3))
    dens = np.interp(ax, [0, 25, 45, 70], [1.0, 1.0, 0.88, 0.72])
    L = rng.lognormal(np.log(2.5), 0.32, n) * dens
    lie = np.clip(rng.normal(0.50, 0.13, n), 0.2, 0.9)
    # 盖住唇缘的长须
    d0 = a["lipy"] - np.interp(ax, [0, 2.4, 5.5, 9, 13, 17, 21, 24.2, 30], [5.6, 6.0, 6.9, 6.2, 4.5, 2.8, 1.2, 0.1, -3.5])
    ov = (root[:, 2] > 70) & (d0 > 0) & (d0 < 6.0) & (ax < 28) & (rng.random(n) < 0.42 * ss(6.5, 2.5, d0))
    over = rng.gamma(2.6, 0.62, n) * np.interp(ax, [0, 8, 18, 25], [1.0, 1.1, 0.85, 0.4])
    L = np.where(ov, np.maximum(L, (np.maximum(d0, 0.3) + over) * 1.06), L)
    lie = np.where(ov, np.clip(lie * 0.7, 0.12, 0.6), lie)
    P = short_hair(hd, root, dv, L, 5, lie, rng.normal(0, 0.25, n), rng, 0.05)
    # 每根都浮在皮肤上面：下唇与下巴之间是凹沟，直着长会扎进肉里，看上去就空了一块
    hmin = np.where(ov[:, None], 0.16, np.array([0.05, 0.22, 0.36, 0.44]) * (lie / 0.5)[:, None]).reshape(-1)
    X = P[:, 1:].reshape(-1, 3)
    for _ in range(5):
        X = X + hd.grad(X, 0.15) * np.clip(hmin - hd.eval(X), 0, 1.2)[:, None]
    P[:, 1:] = X.reshape(n, 4, 3)
    R = rng.uniform(0.034, 0.054, (n, 1)) * np.interp(np.linspace(0, 1, 5), [0, 0.6, 1], [1, 0.95, 0.5])[None]
    return P, R.astype(np.float32), np.where(ov, 0.5, rng.random(n)).astype(np.float32)


def shadow(hd, v, q, seed=21, n=19000):
    """一两天没刮的青茬：很短、很细、稀，疏密不匀；只在上唇、下巴、下颌线"""
    rng = np.random.default_rng(seed)
    A = hd.attr(v)
    ax, y = np.abs(A["x"]), A["y"]
    zone = np.maximum(np.maximum(ss(20, 8, ax) * ss(-84, -92, y), 0.72 * ss(30, 20, ax) * ss(-66, -61, y)), 0.36 * ss(24, 34, ax) * ss(-58, -80, y))
    m = beard_density(v, A) * zone * np.clip(0.62 + 0.75 * noise(v / 5.5, 6) + 0.35 * noise(v / 2.0, 7), 0.08, 1)
    root, _ = sample(v, q, np.clip(m, 0, 1), n, rng)
    x = hd.attr(root)["x"]
    dv = np.column_stack([np.sign(x) * 0.15 - x / 240, np.full(n, -1.0), np.full(n, 0.1)]) + rng.normal(0, 0.30, (n, 3))
    P = short_hair(hd, root, dv, rng.lognormal(np.log(0.92), 0.36, n), 4, np.clip(rng.normal(0.55, 0.14, n), 0.25, 0.9), rng.normal(0, 0.2, n), rng, 0.0)
    R = rng.uniform(0.023, 0.037, (n, 1)) * np.array([[1, 1, 0.9, 0.55]])
    return P, R.astype(np.float32), np.full(n, 0.5, np.float32)


def vellus(hd, v, q, seed=41, n=90000):
    """脸上的细绒毛：一两毫米、几乎透明，迎光面看不见，侧光和轮廓上像一层雾，皮肤才像活的"""
    rng = np.random.default_rng(seed)
    A = hd.attr(v)
    x, y = np.abs(A["x"]), A["y"]
    eye = np.minimum(np.abs(A["up"]), np.abs(A["lo"]))
    m = ss(6, 30, v[:, 2]) * ss(-150, -120, y) * (1 - A["lip"]) * (1 - np.clip(A["nostril"], 0, 1)) * (1 - scalp_mask(v, A)) * ss(1.5, 5, eye)
    m = m * (0.45 + 0.55 * ss(18, 45, x)) * (1 - 0.7 * ga(x / 12) * ga((y + 25) / 22))
    root, _ = sample(v, q, np.clip(m, 0, 1), n, rng)
    a = hd.attr(root)
    sg = np.sign(a["x"])
    ang = np.radians(np.interp(a["y"], [-110, -60, -10, 30], [-70, -62, -48, 20]) + rng.normal(0, 16, n))
    dv = np.column_stack([np.cos(ang) * sg, np.sin(ang), np.full(n, -0.15)])
    P = short_hair(hd, root, dv, rng.lognormal(np.log(1.25), 0.38, n), 4, np.clip(rng.normal(0.42, 0.12, n), 0.15, 0.8), rng.normal(0, 0.2, n), rng, 0.05)
    R = rng.uniform(0.0055, 0.0095, (n, 1)) * np.array([[1, 1, 0.8, 0.3]])
    return P, R.astype(np.float32)


def main(n=90000, what="all"):
    t = time.time()
    hd = Head()
    d = np.load(f"{OUT}/head.npz")
    v, q = d["v"], d["q"]
    old = dict(np.load(f"{OUT}/hair.npz")) if os.path.exists(f"{OUT}/hair.npz") else {}
    if what in ("all", "scalp"):
        old["hP"], old["hR"], old["hr"], m = locks.build(hd, v, q, sample, n)
        old["hP"] = groom(hd, old["hP"])
        old["yP"], old["yR"] = locks.baby(hd, v, q, sample)
        print("scalp", old["hP"].shape, m, "locks", round(time.time() - t, 1))
    if what in ("all", "face"):
        old["bP"], old["bR"], old["br"] = brows(hd, v, q)
        old["lP"], old["lR"], old["lr"] = lashes(hd)
        old["sP"], old["sR"], old["sr"] = shadow(hd, v, q)
        old["vP"], old["vR"] = vellus(hd, v, q)
        print("face hair", old["bP"].shape, old["lP"].shape, old["sP"].shape, round(time.time() - t, 1))
    np.savez(f"{OUT}/hair.npz", **old)


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 90000, sys.argv[2] if len(sys.argv) > 2 else "all")
