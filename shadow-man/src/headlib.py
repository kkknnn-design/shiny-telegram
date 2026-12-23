"""头部网格、解剖分区与皮肤颜色（全部程序生成）。"""
import ctypes
import numpy as np
import sculpt

EYE = np.array([33.0, 0.0, 75.8])
ER = 12.0


class Head(sculpt.Sculpt):
    def __init__(self):
        super().__init__(sculpt.load("head").lib)

    def attr(self, p):
        p = np.ascontiguousarray(p, np.float32).reshape(-1, 3)
        o = np.empty((len(p), 10), np.float32)
        self.lib.h_attr(self._fp(p), ctypes.c_long(len(p)), self._fp(o))
        return dict(lip=o[:, 0], lipy=o[:, 1], up=o[:, 2], lo=o[:, 3], s=o[:, 4], wet=o[:, 5], ear=o[:, 6], nostril=o[:, 7], x=o[:, 8], y=o[:, 9])

    def lids(self, u):
        u = np.ascontiguousarray(u, np.float32)
        a, b = np.empty_like(u), np.empty_like(u)
        self.lib.h_lids(self._fp(u), ctypes.c_long(len(u)), self._fp(a), self._fp(b))
        return a, b

    def unasym(self, p):
        p = np.array(p, np.float32).reshape(-1, 3)
        self.lib.h_unasym(self._fp(p), ctypes.c_long(len(p)))
        return p


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ga(x):
    return np.exp(-x * x)


# ---- 平滑噪声（值噪声 fbm，向量化） ----
def _h(ix, iy, iz, seed):
    h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFF) / 16777215.0


def noise(p, seed=0):
    p = np.asarray(p, np.float64)
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
                o = o + w * _h(i[:, 0] + a, i[:, 1] + b, i[:, 2] + c, seed)
    return (o * 2 - 1).astype(np.float32)


def fbm(p, octv=4, seed=0):
    p = np.asarray(p, np.float64)
    a, s = 0.5, 0
    for k in range(octv):
        s = s + a * noise(p, seed + k * 13)
        p = p * 2.03 + 11.3
        a *= 0.5
    return s


def face_uv(v):
    """以脸正前方为中心的方位投影，输出近似毫米的 (u, v)；接缝在后脑，藏在头发里。"""
    x, y, z = v[:, 0], v[:, 1], v[:, 2]
    cz = 10 - 48 * ss(-70, -190, y)
    r = np.hypot(x, z - cz)
    th = np.arctan2(x, z - cz)
    ph = np.arctan2(y + 15, r) - 0.006 * np.maximum(0, -95 - y)
    ca = np.clip(np.cos(ph) * np.cos(th), -1, 1)
    al = np.arccos(ca)
    ps = np.arctan2(np.sin(ph), np.cos(ph) * np.sin(th))
    return np.column_stack([al * np.cos(ps), al * np.sin(ps)]).astype(np.float32) * 100


def wrinkle_field(v, A):
    """细褶坐标：(横穿皱纹, 沿皱纹) mm 与强度。"""
    x, y, z = A["x"], A["y"], v[:, 2]
    ax, up, lo, s = np.abs(x), A["up"], A["lo"], A["s"]
    f = z > 40
    cx, cy = ax - 47.2, y + 0.6
    ang, rad = np.arctan2(cy, np.maximum(cx, 1e-3)), np.hypot(cx, cy)
    th = np.arctan2(x, z + 25)
    along = np.sign(x) * 60 + s * 30
    R = [
        (A["lip"] * 1.15, x * 1.25, A["lipy"] * 0.8),
        (0.62 * f * ss(0.6, 2.5, lo) * ss(15, 8, lo) * ss(-0.05, 0.15, s) * ss(1.05, 0.9, s), lo * 1.15 + 0.6 * np.sin(s * 5), along),
        (0.40 * f * ss(0.8, 2.0, up) * ss(13, 8, up) * ss(-0.05, 0.15, s) * ss(1.05, 0.9, s) * (lo < 0), up * 1.1, along + 11),
        (0.40 * f * ss(1.5, 5, rad) * ss(19, 10, rad) * ss(1.0, 0.6, np.abs(ang)) * (cx > 0), ang * 15 * np.sign(x) + 40, rad + 9 * np.sign(x)),
        (0.30 * f * ss(27, 34, y) * ss(66, 56, y) * ss(52, 42, ax), y * 0.9 + 1.4 * np.sin(x / 17), x * 0.9),
        (0.45 * ss(-122, -134, y), y * 0.75 + 2 * np.sin(th * 2.2), th * 52),
    ]
    M = np.stack([r[0] for r in R])
    k = M.argmax(0)
    c = np.stack([np.broadcast_to(r[1], len(v)) for r in R])
    d = np.stack([np.broadcast_to(r[2], len(v)) for r in R])
    i = np.arange(len(v))
    return np.column_stack([c[k, i], d[k, i]]).astype(np.float32), M[k, i].astype(np.float32)


def beard_density(v, A):
    """胡须密度 0..1：上唇、下巴、下颌线、咽喉上部；避开唇红。"""
    x, y, z = np.abs(A["x"]), A["y"], v[:, 2]
    ly = A["lipy"]
    # 颊部上缘：从鬓角斜向嘴角
    top = np.interp(x, [0, 16, 26, 36, 46, 56, 64, 72], [-49.5, -50, -58, -62, -58, -46, -26, -8])
    d = ss(3.5, -4.5, y - top)
    # 咽喉下界
    d *= ss(-140, -122, y)
    d *= ss(-8, 6, z)
    # 人中较淡、唇下两侧无毛区
    d *= 1 - 0.55 * ga(x / 3.2) * ss(-64, -56, y)
    d *= 1 - 0.75 * ga((x - 15) / 6.5) * ga((y + 87) / 5.0)
    d *= 1 - A["lip"]
    d *= 1 - ss(0.0, 1.0, A["nostril"])
    d *= 1 - 0.35 * ga((x - 44) / 9) * ga((y + 66) / 9)
    return np.clip(d * (1 - A["ear"]), 0, 1)


def brow_line(ax):
    """放松的眉：眉头略抬、眉身平缓、眉尾自然下落"""
    return np.interp(ax, [10, 16, 24, 34, 44, 54], [15.6, 16.8, 18.0, 18.6, 16.6, 12.0])


def brow_mask(v, A):
    """眉毛密度。"""
    x, y = np.abs(A["x"]), A["y"]
    cy = brow_line(x)
    hw = np.interp(x, [11, 14, 20, 30, 40, 48, 54], [2.4, 4.2, 5.2, 4.9, 4.0, 2.8, 1.0])
    m = ss(1.35, 0.35, np.abs(y - cy) / hw) * ss(10.0, 16.5, x) * ss(56, 49.0, x)
    return np.where(v[:, 2] > 55, m, 0)


def scalp_mask(v, A):
    """头发生长区。"""
    x, y, z = np.abs(A["x"]), A["y"], v[:, 2]
    # 发际线：额中央略低的美人尖，两侧额角后退；鬓角到耳前
    hl = np.interp(x, [0, 10, 22, 34, 43, 50, 55, 60, 66, 71, 74], [69, 70, 71.5, 69, 60, 47, 34, 20, 4, -10, -16]) + 1.6 * noise(v / 6, 31)
    front = ss(-3.5, 5.0, y - hl)
    back = ss(-6, -14, z) * ss(-88, -76, y + 0.06 * x * 0)
    side = ss(4, -4, z) * ss(-20, -8, y)
    m = np.maximum(front * (z > -30), np.maximum(back, side))
    return m * (1 - ss(0.1, 0.6, A["ear"]))


def skin(v, n, A, seed=3):
    """返回线性 RGB、粗糙度、凹凸强度、唇掩码等。"""
    x, y, z = A["x"], A["y"], v[:, 2]
    ax = np.abs(x)
    base = np.array([0.610, 0.408, 0.306], np.float32)
    c = np.repeat(base[None], len(v), 0)

    def tint(mask, rgb, k=1.0):
        nonlocal c
        m = np.clip(mask * k, 0, 1)[:, None]
        c = c * (1 - m) + c * np.array(rgb, np.float32)[None] * m

    face = ss(20, 60, z)
    n1, n2, n3 = fbm(v / 22, 3, seed), fbm(v / 7, 3, seed + 50), fbm(v / 2.2, 3, seed + 90)
    # 额头偏黄、偏亮；中脸偏红；下脸偏青（三色带）
    tint(ss(22, 40, y) * face, (1.04, 1.03, 0.98))
    mid = ga((y + 24) / 24) * face
    tint(mid * (0.55 + 0.45 * ga((ax - 36) / 16)), (1.02, 0.93, 0.91), 0.7 + 0.5 * n1)
    tint(ga((ax) / 13) * ga((y + 38) / 13) * ss(100, 112, z), (1.01, 0.91, 0.89), 0.8)             # 鼻头
    tint(ga((ax - 15.5) / 4) * ga((y + 44) / 7) * (z > 95), (0.93, 0.66, 0.60), 0.8)                # 鼻翼
    tint(ga((ax - 18.5) / 3.0) * ga((y + 45) / 9) * (z > 85), (0.88, 0.66, 0.62), 0.55)             # 鼻翼沟
    tint(A["ear"], (1.00, 0.84, 0.80), 0.7)
    tint(ga(ax / 16) * ga((y + 103) / 9) * face, (1.01, 0.88, 0.86), 0.6)
    # 眼周：上睑褐、下睑青紫，久睡不好的黑眼圈
    up, lo, s = A["up"], A["lo"], A["s"]
    es = ss(-0.25, 0.1, s) * ss(1.35, 0.95, s)
    tint(ss(13, 1, up) * (up > -1) * es, (0.88, 0.79, 0.77), 0.7)
    tint(ga((lo - 7.5) / 6.8) * (lo > -1) * es * ss(1.2, 0.5, s), (0.76, 0.64, 0.70), 0.85)
    tint(ga((lo - 1.0) / 1.6) * (lo > -1) * es, (0.96, 0.80, 0.77), 0.5)
    tint(ga((ax - 17) / 4.5) * ga((y + 3) / 6.5) * (z > 70), (0.86, 0.72, 0.73), 0.6)
    # 胡茬底色（毛囊透出的青灰）
    bd = beard_density(v, A)
    tint(bd, (0.70, 0.76, 0.84), 0.62 * (0.85 + 0.3 * n2))
    # 头皮
    sc = scalp_mask(v, A)
    tint(sc, (0.20, 0.17, 0.16), 0.9)
    tint(brow_mask(v, A), (0.70, 0.70, 0.74), 0.5)
    # 斑驳
    c *= (1 + 0.055 * n1 + 0.06 * n2 + 0.055 * n3)[:, None]
    c[:, 1] *= 1 - 0.035 * n2
    c[:, 2] *= 1 - 0.05 * n2
    # 痣与晒斑
    rng = np.random.default_rng(11)
    spots = [(-22, -31, 1.0, 0.45), (41, -36, 0.8, 0.55), (-9, 33, 0.7, 0.4), (30, 40, 0.8, 0.3), (-39, -62, 0.9, 0.45), (13, -84, 0.6, 0.5), (-47, 3, 1.0, 0.3)]
    for _ in range(46):
        spots.append((rng.uniform(-62, 62), rng.uniform(-55, 55), rng.uniform(0.35, 0.9), rng.uniform(0.10, 0.24)))
    for sx, sy, r, k in spots:
        m = (z > 30) * ga(np.hypot(x - sx, y - sy) / r)
        tint(m, (0.55, 0.42, 0.36), k)
    # 唇
    lip = A["lip"]
    lipc = np.array([0.430, 0.243, 0.208], np.float32) * (1 + 0.10 * n2 + 0.08 * n3)[:, None]
    lipc = lipc * (1 - 0.25 * ga(A["lipy"] / 1.4))[:, None]
    upper = (A["lipy"] > 0)[:, None]
    lipc = np.where(upper, lipc * np.array([0.90, 0.88, 0.90]), lipc)
    c = c * (1 - lip[:, None] * 0.86) + lipc * lip[:, None] * 0.86
    # 结膜、泪阜、鼻孔内
    wet = A["wet"][:, None]
    wc = np.where((s > 0.5)[:, None], np.array([0.66, 0.50, 0.46]), np.array([0.64, 0.33, 0.29])).astype(np.float32)
    c = c * (1 - wet) + wc * wet
    c *= 1 - 0.75 * A["nostril"][:, None]
    rough = 0.47 + 0.05 * n2
    rough = rough - 0.10 * ga(ax / 15) * ss(-55, -10, y) * ss(75, 95, z)       # T 区出油
    rough = rough - 0.05 * ga(ax / 34) * ss(18, 40, y) * face
    rough = rough + 0.05 * bd
    rough = rough * (1 - lip) + 0.36 * lip
    rough = rough * (1 - A["wet"]) + 0.08 * A["wet"]
    wuv, wamt = wrinkle_field(v, A)
    pore = np.clip(0.55 + 0.6 * ga(ax / 20) * ga((y + 35) / 22) + 0.45 * ga((ax - 30) / 16) * ga((y + 30) / 18) + 0.15 * ss(20, 40, y), 0, 1.3) * (1 - lip) * (1 - A["wet"]) * (1 - 0.5 * ss(6, 0, np.minimum(np.abs(up), np.abs(lo))) * es)
    return dict(col=np.clip(c, 0, 1).astype(np.float32), rough=rough.astype(np.float32), pore=pore.astype(np.float32), lip=lip.astype(np.float32), beard=bd.astype(np.float32), scalp=sc.astype(np.float32), uvd=face_uv(v) / 36.0, wuv=wuv / 24.0, wamt=wamt)
