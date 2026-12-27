"""头发：按发型设计的锚点场长出一绺绺发束，再在发束截面里填发丝。
每绺 = 主导线 + 若干次级尖绺 + 发丝。发根均匀铺满头皮，发丝在发束内保持相对位置，尖端收拢成尖。"""
import os
import numpy as np
from scipy.spatial import cKDTree
from headlib import ss, ga, noise, scalp_mask


def nz(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


WH = np.array([-9.2, 100.3, -66.9])            # 发旋（角色右后）

# 发型锚点：位置 | 走向 | 长度 | 蓬起 | 离头皮最大高度。x>0 是角色左侧。
# 两侧和颈后剪短贴头、露出耳朵；头顶留长、抓出蓬松的一绺一绺；分缝偏左额，刘海往两边拨开，额心和左眼（金色印记）露出
A_ = [
    # 前额：发根先往上抬，再往两侧落
    ((-55, 46, 58), (-0.30, -0.70, -0.45), 44, 0.35, 8),
    ((-43, 62, 72), (-0.80, 0.05, 0.50), 88, 0.95, 17),
    ((-27, 69, 80), (-0.80, 0.30, 0.55), 110, 1.25, 23),
    ((-12, 70, 85), (-0.72, 0.40, 0.60), 116, 1.45, 26),
    ((4, 70, 87), (-0.55, 0.50, 0.66), 104, 1.50, 27),
    ((15, 70, 85), (0.50, 0.50, 0.62), 90, 1.45, 25),
    ((27, 69, 80), (0.85, 0.32, 0.40), 88, 1.20, 21),
    ((41, 62, 72), (0.88, -0.05, 0.10), 66, 0.75, 14),
    ((55, 46, 58), (0.28, -0.62, -0.60), 36, 0.30, 7),
    # 头顶
    ((-52, 82, 26), (-0.70, -0.35, 0.35), 70, 0.55, 12),
    ((-26, 100, 28), (-0.66, 0.30, 0.55), 104, 1.25, 28),
    ((0, 104, 28), (-0.38, 0.35, 0.78), 108, 1.45, 33),
    ((22, 101, 28), (0.50, 0.32, 0.62), 98, 1.30, 29),
    ((50, 82, 26), (0.70, -0.35, 0.25), 62, 0.50, 11),
    ((-44, 96, -10), (-0.72, -0.05, 0.30), 76, 0.70, 16),
    ((44, 96, -10), (0.72, -0.05, 0.30), 70, 0.70, 15),
    # 两侧：短，往后下方梳，露出耳朵
    ((-66, 54, 12), (-0.12, -0.80, -0.50), 40, 0.30, 8),
    ((66, 54, 12), (0.12, -0.80, -0.50), 38, 0.30, 8),
    ((-72, 28, -4), (-0.05, -0.80, -0.60), 20, 0.18, 4),
    ((72, 28, -4), (0.05, -0.80, -0.60), 20, 0.18, 4),
    ((-70, 6, 14), (0.0, -0.95, -0.25), 9, 0.12, 2),
    ((70, 6, 14), (0.0, -0.95, -0.25), 9, 0.12, 2),
    ((-70, 6, -34), (-0.04, -0.90, -0.45), 20, 0.18, 4),
    ((70, 6, -34), (0.04, -0.90, -0.45), 20, 0.18, 4),
    # 后脑：上长下短，顺着头形收
    ((-46, 84, -66), (-0.50, -0.70, -0.45), 74, 0.60, 15),
    ((46, 84, -66), (0.50, -0.70, -0.45), 74, 0.60, 15),
    ((0, 82, -84), (0.05, -0.80, -0.52), 78, 0.60, 16),
    ((-40, 30, -80), (-0.12, -1.0, -0.12), 50, 0.38, 11),
    ((0, 30, -92), (0.0, -1.0, -0.12), 52, 0.38, 11),
    ((40, 30, -80), (0.12, -1.0, -0.12), 50, 0.38, 11),
    ((-38, -25, -62), (-0.10, -1.0, 0.0), 30, 0.22, 6),
    ((0, -25, -78), (0.0, -1.0, 0.02), 32, 0.22, 6),
    ((38, -25, -62), (0.10, -1.0, 0.0), 30, 0.22, 6),
    ((-30, -68, -50), (-0.15, -1.0, 0.05), 17, 0.16, 3),
    ((0, -68, -56), (0.0, -1.0, 0.05), 18, 0.16, 3),
    ((30, -68, -50), (0.15, -1.0, 0.05), 17, 0.16, 3),
]
AP = np.array([a[0] for a in A_], float)
AD = nz(np.array([a[1] for a in A_], float))
AV = np.array([a[2:] for a in A_], float)


def style(p):
    """锚点插值：走向、长度、蓬起、最大高度"""
    d2 = ((p[:, None] - AP[None]) ** 2).sum(-1)
    w = np.exp(-d2 / (2 * 15.0**2)) + 1e-9 / (1 + d2)
    w /= w.sum(1, keepdims=True)
    d = w @ AD
    r = p - WH
    rl = np.linalg.norm(r, axis=1)
    rad = nz(r * np.array([1, 0.5, 1]))
    a = 0.75 * ga(rl / 26)[:, None]
    rad = rad * np.cos(a) + np.column_stack([rad[:, 2], 0 * rl, -rad[:, 0]]) * np.sin(a)
    k = ga(rl / 40)[:, None]
    V = w @ AV
    V[:, 1] *= 1 - 0.85 * k[:, 0]                                      # 发旋附近贴着头皮倒伏，不翘
    V[:, 2] *= 1 - 0.62 * k[:, 0]
    return nz(d * (1 - k) + rad * k), V


def poisson(p, dmin, rng, nmax=4000):
    o = rng.permutation(len(p))
    p, dmin = p[o], np.broadcast_to(dmin, len(p))[o]
    keep = np.zeros((nmax, 3))
    m = 0
    idx = []
    for i in range(len(p)):
        if m and ((keep[:m] - p[i]) ** 2).sum(1).min() < dmin[i] ** 2:
            continue
        keep[m] = p[i]
        idx.append(o[i])
        m += 1
        if m == nmax:
            break
    return np.array(idx)


def guides(hd, root, lay, rng, k=30):
    """主导线：沿设计走向贴着头皮走，离根越远抬得越高（层叠），出发际线后靠重力垂落。"""
    n = len(root)
    D, V = style(root)
    L = V[:, 0] * (0.78 + 0.26 * lay) * rng.lognormal(0, 0.23, n)
    lift, hm = V[:, 1], V[:, 2] * (0.38 + 0.72 * lay)
    wk = ga(np.linalg.norm(root - WH, axis=1) / 34)
    cr = ga(np.linalg.norm((root - np.array([2.0, 110.0, -34.0])) / np.array([42.0, 60.0, 40.0]), axis=1))      # 头顶到发旋压平，不然发根竖起来被后面的灯照成灰白一撮
    lift, hm = lift * (1 - 0.80 * cr), hm * (1 - 0.34 * cr)
    tuft = ga(np.hypot((root[:, 0] + 2) / 20.0, (root[:, 2] + 6) / 20.0))                                     # 左右两股走向在头顶正中岔开的地方，压低，不鼓小包
    lift, hm, cr = lift * (1 - 0.8 * tuft), hm * (1 - 0.45 * tuft), np.maximum(cr, 0.7 * tuft)
    yaw = np.radians(rng.normal(0, 23 + 9 * ss(50, 80, root[:, 2]), n)) * (1 - 0.7 * wk)
    N = nz(hd.pgrad(root, 4.0))
    S = np.cross(N, D)
    D = nz(D * np.cos(yaw)[:, None] + S * np.sin(yaw)[:, None])
    T = nz(D - N * (D * N).sum(1, keepdims=True))
    d = nz(T + N * (lift * rng.uniform(0.75, 1.2, n))[:, None])
    ds = (L / (k - 1))[:, None]
    P = np.empty((n, k, 3))
    F = np.empty((n, k, 3))
    P[:, 0], F[:, 0] = root, N
    p = root.copy()
    g = np.array([0, -1.0, 0])
    wa, wl, ph = rng.uniform(0.35, 1.15, n) * (1 - 0.75 * wk), rng.uniform(44, 88, n), rng.uniform(0, 6.283, n)
    off = np.zeros(n)
    for i in range(1, k):
        s = (i / (k - 1)) * L
        sd = hd.peval(p)
        nn = nz(hd.pgrad(p, 2.5))
        cov = ss(0.15, 0.75, scalp_mask(p - nn * sd[:, None], hd.attr(p - nn * sd[:, None])))       # 仍在头皮上方
        off = np.maximum(off, 1 - cov)
        fl, _ = style(p)
        c2, s2 = np.cos(yaw)[:, None], np.sin(yaw)[:, None]
        fl = fl * c2 + np.cross(nn, fl) * s2
        h = 0.8 + hm * (1 - np.exp(-s / 20.0))
        ft = nz(fl - nn * (fl * nn).sum(1, keepdims=True))
        up = np.clip((h - sd) / 7.0, -0.65, 0.9)[:, None]
        steer = nz(ft + nn * up)
        kst = (0.17 * (1 - off) + 0.02)[:, None] * (ds / 3.0)
        gw = (0.010 + 0.034 * off + 0.010 * ss(0.4, 1.0, i / (k - 1)))[:, None]
        d = nz(d * (1 - kst) + steer * kst + ds * gw * g)
        # 发绺自身的 S 形弯
        side = nz(np.cross(d, nn))
        d = nz(d + side * (wa * np.cos(2 * np.pi * s / wl + ph) * 0.115)[:, None] * ds / 3.0)
        q = p + d * ds
        sd = hd.peval(q)
        nn = nz(hd.pgrad(q, 2.0))
        lo = 0.7 + hm * 0.30 * (1 - np.exp(-s / 16.0)) + 1.6 * off
        q = q + nn * np.clip(lo - sd, 0, 4.0)[:, None]
        top = (1.10 - 0.55 * cr) * hm + 3 + 40 * off                                                # 头顶不许翘出发型的高度，免得竖成小角
        q = q - nn * np.clip(sd - top, 0, 0.8 * ds[:, 0])[:, None]
        d = nz(q - p)
        p = p + d * ds
        P[:, i], F[:, i] = p, nn
    return P, F, L


ROOTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), os.environ.get("ROOTS", "lock_roots2.npz"))      # 选定发型：发绺根位和种子（lock_roots.npz 是上一款长发的）


def build(hd, v, q, sample, n=90000, k=30, spacing=8.6, seed=None):
    """根位存成数据：网格顶点顺序每次重建都不同，现撒根的话，同样的参数每次会长出不同的刘海"""
    fixed = np.load(ROOTS) if seed is None else None
    seed = int(fixed["seed"]) if fixed is not None else seed
    rng = np.random.default_rng(seed)
    A = hd.attr(v)
    dens = scalp_mask(v, A)
    root, _ = sample(v, q, dens, n, rng)
    pick = np.random.default_rng(seed + 1000)
    cand = sample(v, q, dens, 30000, pick)[0]
    li = poisson(cand, spacing * (0.86 + 0.30 * ss(60, 95, cand[:, 1])), pick)
    lr = cand[li].astype(float) if fixed is None else fixed["root"].astype(float)
    grow = np.random.default_rng(seed + 2000)
    m = len(lr)
    lay = grow.random(m)
    G, F, L = guides(hd, lr, lay, grow, k)
    T = nz(np.gradient(G, axis=1))
    N = nz(F - T * (F * T).sum(-1, keepdims=True))
    tw = np.radians(rng.normal(0, 30, m))[:, None] * np.linspace(0, 1, k)[None]
    B0 = np.cross(T, N)
    B = B0 * np.cos(tw)[..., None] + N * np.sin(tw)[..., None]
    H = np.cross(B, T)
    # 发丝归属
    own = cKDTree(lr).query(root + rng.normal(0, 1.1, root.shape))[1]
    rel = root - lr[own]
    u = (rel * B0[own, 0]).sum(1) / (spacing * 0.62)
    w = -(rel * T[own, 0]).sum(1) / (spacing * 0.62)
    r = np.hypot(u, w)
    sc = np.minimum(1, 1.15 / np.maximum(r, 1e-6))
    u, w = u * sc, w * sc
    # 次级尖绺
    K = 7
    cu, cw = rng.normal(0, 0.55, (m, K)), rng.normal(0, 0.45, (m, K))
    cl = np.sort(rng.uniform(0.70, 1.03, (m, K)), 1)[:, ::-1]
    d2 = (cu[own] - u[:, None]) ** 2 + (cw[own] - w[:, None]) ** 2 + rng.random((n, K)) * 0.10
    sub = d2.argmin(1)
    su, sw, sl = cu[own, sub], cw[own, sub], cl[own, sub]
    short = rng.random(n)
    Ls = sl * np.where(short < 0.16, rng.uniform(0.45, 0.95, n), rng.uniform(0.94, 1.0, n))
    t = np.linspace(0, 1, k)[None]
    ph = rng.uniform(0, 6.283, (m * K, 2))
    am0 = rng.uniform(1.0, 4.2, m * K)
    mn = rng.random(m)
    wj = rng.lognormal(0, 0.12, m)
    fly = rng.random(n) < 0.035

    def strands(Ls):
        tt = t * Ls[:, None]                                        # 在主导线上的参数
        x = tt * (k - 1)
        i0 = np.clip(x.astype(int), 0, k - 2)
        f = (x - i0)[..., None]
        o = own[:, None]

        def at(a):
            return a[o, i0] * (1 - f) + a[o, i0 + 1] * f

        Gp, Bp, Hp = at(G), at(B), at(H)
        W = spacing * (0.86 * wj)[own][:, None]
        th = W * 0.55
        main = 1.0 - (0.56 + 0.26 * mn[own][:, None]) * ss(0.25, 1.0, tt)     # 主绺收拢
        fine = 1.0 - 0.80 * ss(0.15, 1.0, t)                                                # 次级尖绺收成尖
        a = (su[:, None] * main + (u - su)[:, None] * fine) * W
        b = (sw[:, None] * main + (w - sw)[:, None] * fine) * th
        X = Gp + Bp * a[..., None] + Hp * b[..., None]
        R0 = root[:, None] + (Gp - G[own, 0][:, None])
        be = ss(0.0, 0.30, tt)[..., None]
        X = R0 * (1 - be) + X * be
        # 次级尖绺各自的小弧度 + 单丝微扰 + 少量飞发
        sid = own * K + sub
        p2 = ph[sid]
        am = am0[sid][:, None] * ss(0.25, 1.0, t)
        s = tt * L[own][:, None]
        X = X + Bp * (am * np.sin(s / 11.0 + p2[:, :1]))[..., None] + Hp * (0.6 * am * np.sin(s / 13.0 + p2[:, 1:]))[..., None]
        ns = np.stack([noise(np.column_stack([(s / 17).ravel(), np.repeat(np.arange(n) * 1.37, k), np.full(n * k, 3.1 * j)]), 5 + j).reshape(n, k) for j in range(3)], -1)
        X = X + ns * np.where(fly, 5.0, 0.72)[:, None, None] * ss(0.08, 0.9, t)[..., None]
        return X

    X = strands(Ls)
    # 左眼（金色印记）前不留头发：伸进眼裂范围的发丝剪短到眉上
    hit = (np.abs(X[..., 0] - 30.3) < 19) & (X[..., 1] < 13) & (X[..., 1] > -14) & (X[..., 2] > 60)
    te = np.where(hit.any(1), hit.argmax(1) / (k - 1), 1.0)
    Ls = np.where(te < 1, Ls * te * rng.uniform(0.80, 0.97, n), Ls)
    # 脸前的头发最长到鼻尖，不垂过嘴和下巴
    hit = ((np.abs(X[..., 0]) < 58) & (X[..., 1] < -34) & (X[..., 2] > 30)) | ((X[..., 1] < -36) & (X[..., 2] > 50))
    te = np.where(hit.any(1), hit.argmax(1) / (k - 1), 1.0)
    Ls = np.where(te < 1, np.minimum(Ls, Ls * te * rng.uniform(0.86, 1.02, n)), Ls)
    X = strands(Ls)
    X[:, 0] = root - nz(hd.grad(root, 1.0)) * 0.6
    for _ in range(2):
        Q = X[:, 1:].reshape(-1, 3)
        sd = hd.eval(Q)
        bad = sd < 0.4
        if bad.any():
            Q[bad] += nz(hd.grad(Q[bad], 0.8)) * (0.4 - sd[bad])[:, None]
            X[:, 1:] = Q.reshape(n, k - 1, 3)
    R = 0.044 * rng.lognormal(0, 0.12, (n, 1)) * np.interp(np.linspace(0, 1, k), [0, 0.7, 1], [1, 0.95, 0.30])[None]
    # 子发丝：在同一小绺相邻两根之间插值，加密到近 17 万根，走向和发型不变
    R = R * 0.84
    c = np.random.default_rng(seed + 3000)
    key = own * K + sub
    order = np.lexsort((c.random(n), key))
    a, b = order[:-1], order[1:]
    ok = (key[a] == key[b]) & ~fly[a] & ~fly[b]
    a, b = a[ok], b[ok]
    f = c.uniform(0.2, 0.8, (len(a), 1, 1))
    C = X[a] * (1 - f) + X[b] * f
    s = t[0] * 90.0
    for j in range(3):
        C[..., j] += c.normal(0, 0.55, (len(a), 1)) * ss(0.05, 0.6, t) + 0.55 * ss(0.1, 0.8, t) * np.sin(s[None] / c.uniform(5, 14, (len(a), 1)) + c.uniform(0, 6.283, (len(a), 1)))
    C[:, 0] = X[a, 0] * (1 - f[:, 0]) + X[b, 0] * f[:, 0]
    Q = C[:, 1:].reshape(-1, 3)
    sd = hd.eval(Q)
    bad = sd < 0.4
    Q[bad] += nz(hd.grad(Q[bad], 0.8)) * (0.4 - sd[bad])[:, None]
    C[:, 1:] = Q.reshape(len(a), k - 1, 3)
    # 眼裂前仍不留头发
    keep = ~((np.abs(C[..., 0] - 30.3) < 19) & (C[..., 1] < 12) & (C[..., 1] > -14) & (C[..., 2] > 60)).any(1)
    X, R = np.concatenate([X, C[keep]]), np.concatenate([R, R[a][keep]])
    build.root = lr
    return X.astype(np.float32), R.astype(np.float32), rng.random(len(X)).astype(np.float32), m


def baby(hd, v, q, sample, n=3200, k=8, seed=19):
    """发际线碎发：短、细、贴着皮肤，让发际线过渡自然"""
    rng = np.random.default_rng(seed)
    A = hd.attr(v)
    s = scalp_mask(v, A) * (np.hypot(v[:, 1] + 4, v[:, 2] + 4) > 16)                                   # 耳朵眼周围不长碎发
    root, _ = sample(v, q, np.where((s > 0.04) & (s < 0.75) & (v[:, 2] > -20), 1.0, 0.0), n, rng)
    D, V = style(root)
    N = nz(hd.grad(root, 2.0))
    D = nz(D + rng.normal(0, 0.35, D.shape))
    T = nz(D - N * (D * N).sum(1, keepdims=True))
    L = rng.uniform(5, 20, n)
    t = np.linspace(0, 1, k)[None, :, None]
    S = t * L[:, None, None]
    P = root[:, None] - N[:, None] * 0.3 + T[:, None] * S + N[:, None] * (S * (0.32 - 0.22 * t)) + np.array([0, -1.0, 0]) * S * t * 0.25 + np.cross(N, T)[:, None] * S * t * rng.normal(0, 0.25, (n, 1, 1))
    R = rng.uniform(0.022, 0.036, (n, 1)) * np.interp(np.linspace(0, 1, k), [0, 0.5, 1], [1, 0.9, 0.2])[None]
    return P.astype(np.float32), R.astype(np.float32)
