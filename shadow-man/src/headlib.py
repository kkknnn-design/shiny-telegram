"""头部网格、解剖分区与皮肤颜色（全部程序生成）。"""
import ctypes
import numpy as np
import sculpt

EYE = np.array([30.3, 0.0, 73.6])
EK = 1.05
ER = 12.0 * EK
ND = 22.0                   # 头装到身体上时下沉的距离（脖子缩短，与 head.cpp 一致）
UM, UL = -16.9, 15.0        # 内、外眦（与 head.cpp 一致）


class Head(sculpt.Sculpt):
    def __init__(self):
        super().__init__(sculpt.load("head").lib)

    def attr(self, p):
        p = np.ascontiguousarray(p, np.float32).reshape(-1, 3)
        o = np.empty((len(p), 11), np.float32)
        self.lib.h_attr(self._fp(p), ctypes.c_long(len(p)), self._fp(o))
        return dict(lip=o[:, 0], lipy=o[:, 1], up=o[:, 2], lo=o[:, 3], s=o[:, 4], wet=o[:, 5], ear=o[:, 6], nostril=o[:, 7], x=o[:, 8], y=o[:, 9], nose=o[:, 10])

    def peval(self, p):
        """头发用的替身曲面（耳朵换成平滑鼓包）"""
        p = np.ascontiguousarray(p, np.float32).reshape(-1, 3)
        o = np.empty(len(p), np.float32)
        self.lib.h_peval(self._fp(p), ctypes.c_long(len(p)), self._fp(o))
        return o

    def pgrad(self, p, e=2.0):
        p = np.ascontiguousarray(p, np.float32).reshape(-1, 3)
        o = np.empty_like(p)
        self.lib.h_pgrad(self._fp(p), ctypes.c_long(len(p)), ctypes.c_float(e), self._fp(o))
        return o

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


def uv_even(v, n, e=0.2):
    """贴图在表面上是否均匀（1 均匀，0 被拉成长条）：雅可比的最小/最大奇异值之比"""
    a = np.cross(n, np.where(np.abs(n[:, 1:2]) < 0.8, np.float32([[0, 1, 0]]), np.float32([[1, 0, 0]])))
    a /= np.linalg.norm(a, axis=1, keepdims=True) + 1e-9
    b = np.cross(n, a)
    u0 = face_uv(v)
    J = np.stack([(face_uv(v + e * a) - u0) / e, (face_uv(v + e * b) - u0) / e], -1).astype(np.float64)
    det, fro = np.abs(J[:, 0, 0] * J[:, 1, 1] - J[:, 0, 1] * J[:, 1, 0]), (J**2).sum((1, 2))
    s = np.sqrt(np.maximum(fro**2 - 4 * det**2, 0))
    return np.sqrt(np.maximum(fro - s, 0) / (fro + s + 1e-9))


def wrinkle_field(v, A):
    """细褶坐标：(横穿皱纹, 沿皱纹) mm 与强度。"""
    x, y, z = A["x"], A["y"], v[:, 2]
    ax, up, lo, s = np.abs(x), A["up"], A["lo"], A["s"]
    f = z > 40
    cx, cy = ax - 47.2, y + 0.8
    ang, rad = np.arctan2(cy, np.maximum(cx, 1e-3)), np.hypot(cx, cy)
    th = np.arctan2(x, z + 25)
    along = np.sign(x) * 60 + s * 30
    R = [
        (A["lip"] * 2.6, x * 1.15 + 0.5 * np.sin(A["lipy"] * 0.7), A["lipy"] * 0.8),
        (1.7 * f * ss(0.6, 2.5, lo) * ss(15, 8, lo) * ss(-0.05, 0.15, s) * ss(1.05, 0.9, s), lo * 1.15 + 0.6 * np.sin(s * 5), along),
        (0.60 * f * ss(0.8, 2.0, up) * ss(13, 8, up) * ss(-0.05, 0.15, s) * ss(1.05, 0.9, s) * (lo < 0), up * 1.1, along + 11),
        (1.3 * f * ss(1.5, 5, rad) * ss(19, 10, rad) * ss(1.0, 0.6, np.abs(ang)) * (cx > 0), ang * 15 * np.sign(x) + 40, rad + 9 * np.sign(x)),
        (0.85 * f * ss(27, 34, y) * ss(66, 56, y) * ss(52, 42, ax), y * 0.9 + 1.4 * np.sin(x / 17), x * 0.9),
        (0.14 * ss(-122, -134, y), y * 0.75 + 2 * np.sin(th * 2.2), th * 52),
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
    top = np.interp(x, [0, 16, 26, 36, 46, 56, 64, 72], [-49, -50, -58, -61, -57, -46, -29, -8])
    chk = ss(20, 34, x)                                                  # 脸颊上缘淡出得更宽、更散，不是一条线
    e = y - top + 4.0 * noise(v / 6, 61) + 1.5 * noise(v / 2.6, 63)
    d = ss(7, -9, e) * (1 - chk) + ss(13, -9, e) ** 1.3 * chk
    # 下界：只到下颌线，往下几毫米内淡出；脖子上一根不留
    jaw = np.interp(z, [6, 20, 33.5, 47, 60, 71.5, 79.8, 84.4], [-73, -78.5, -84.5, -91, -97.8, -104.4, -110.4, -114.7])
    d *= ss(-7.5, 0.5, y - jaw + 1.8 * noise(v / 5, 62)) ** 1.4
    d *= ss(-8, 6, z)
    d *= ss(1.8, 5.0, A["nose"] + 0.8 * noise(v / 3, 64))                 # 鼻底、鼻翼上不长，离开鼻子才逐渐变密
    # 唇周：只在紧贴唇缘处稍浅，往外几毫米就和整片胡子同一个密度
    hu = np.interp(x, [0, 2.4, 5.5, 9, 13, 17, 21, 24.2], [5.6, 6.0, 6.9, 6.2, 4.5, 2.8, 1.2, 0.1])
    hl = np.interp(x, [0, 4, 8, 12, 16, 20, 22.5, 24.2], [9.2, 9.3, 8.7, 7.3, 5.2, 2.7, 1.1, 0.1])
    ld = np.where(x < 24.2, np.maximum(ly - hu, -ly - hl), np.hypot(x - 24.2, ly))
    ring = np.where(ly < 0, 0.52 + 0.30 * ss(0.8, 3.5, ld) + 0.18 * ss(-92, -102, y), 0.78 + 0.22 * ss(1.0, 4.0, ld))
    d *= ss(0.3, 2.2, ld + 0.6 * noise(v / 2.2, 65)) * ring
    # 人中略淡；其余地方密度一致
    d *= 1 - 0.22 * ga(x / 2.6) * ss(-64, -56, y)
    d *= 1 - A["lip"]
    d *= 1 - ss(0.0, 1.0, A["nostril"])
    return np.clip(d * (1 - A["ear"]), 0, 1)


def brow_line(ax):
    """压眼的剑眉：眉头低、往外斜着扬起，到眉尾才收下来"""
    return np.interp(ax, [9, 15, 23, 33, 42, 50, 59], [10.2, 10.9, 12.3, 14.2, 15.5, 15.0, 11.6])


def brow_mask(v, A):
    """眉毛密度。"""
    x, y = np.abs(A["x"]), A["y"]
    cy = brow_line(x)
    hw = np.interp(x, [9, 13, 19, 29, 40, 50, 60], [0.8, 1.7, 2.7, 3.1, 2.7, 1.9, 0.6])
    m = ss(1.35, 0.35, np.abs(y - cy) / hw) * ss(8.0, 23.0, x) * ss(62, 54.0, x)
    return np.where(v[:, 2] > 55, m, 0)


def canal(v, r=1.0):
    """耳道口（耳窝底部露出的一小块颅面）：1 在里面"""
    return ss(1.25, 0.95, np.hypot((v[:, 1] + 4) / (8.5 * r), (v[:, 2] + 4) / (7.5 * r))) * (np.abs(v[:, 0]) > 56)


def scalp_mask(v, A):
    """头发生长区。"""
    x, y, z = np.abs(A["x"]), A["y"], v[:, 2]
    # 发际线：额中央略低的美人尖，两侧额角后退；鬓角到耳前
    hl = np.interp(x, [0, 10, 22, 34, 43, 50, 55, 60, 66, 71, 74], [69, 70, 71.5, 69, 60, 47, 34, 20, 4, -10, -16]) + 1.6 * noise(v / 6, 31)
    front = ss(-3.5, 5.0, y - hl)
    back = ss(-6, -14, z) * ss(-88, -76, y + 0.06 * x * 0)
    side = ss(4, -4, z) * ss(-20, -8, y)
    m = np.maximum(front * (z > -30), np.maximum(back, side))
    return m * (1 - ss(0.1, 0.6, A["ear"])) * (1 - canal(v))


def skin(v, n, A, seed=3):
    """年轻、干净的皮肤：底色是偏暖的自然肤色（和手臂一致），血色在颊、鼻尖、耳；细毛孔和极轻的斑驳留着，免得像塑料。返回线性 RGB、粗糙度等。"""
    x, y, z = A["x"], A["y"], v[:, 2]
    ax = np.abs(x)
    c = np.repeat(np.array([[0.532, 0.336, 0.246]], np.float32), len(v), 0)

    def tint(mask, rgb, k=1.0):
        nonlocal c
        m = np.clip(mask * k, 0, 1)[:, None]
        c = c * (1 - m) + c * np.array(rgb, np.float32)[None] * m

    face = ss(20, 60, z)
    n1, n2, n3 = fbm(v / 22, 3, seed), fbm(v / 7, 3, seed + 50), fbm(v / 2.2, 3, seed + 90)
    tint(ss(22, 40, y) * face, (1.02, 1.02, 0.99))
    tint(ga((y + 27) / 15) * ga((ax - 34) / 16) * face, (1.0, 0.92, 0.905), 0.7 + 0.6 * n1)          # 颊上的血色
    tint(ga(ax / 11) * ga((y + 36) / 11) * ss(96, 107, z), (1.0, 0.90, 0.88), 0.7)                     # 鼻尖
    tint(ga((ax - 14.5) / 4) * ga((y + 42) / 7) * (z > 91), (0.98, 0.84, 0.81), 0.5)                    # 鼻翼
    tint(A["ear"], (1.00, 0.86, 0.83), 0.6)
    tint(canal(v, 0.55), (0.30, 0.17, 0.15), 0.9)                                                        # 耳道：暗红
    tint(ga(ax / 13) * ga((y + 102) / 9) * face, (1.0, 0.92, 0.91), 0.6)
    up, lo, s = A["up"], A["lo"], A["s"]
    es = ss(-0.25, 0.1, s) * ss(1.35, 0.95, s)
    tint(ss(11, 1, up) * (up > -1) * es, (0.84, 0.76, 0.76), 0.7)
    tint(ga((up - 0.3) / 0.95) * (lo < 3) * ss(-0.02, 0.16, s) * ss(1.16, 1.0, s), (0.07, 0.055, 0.05), 0.95)   # 睫毛线
    tint(ga((lo - 0.5) / 0.7) * (up < 3) * ss(0.25, 0.6, s) * ss(1.1, 0.96, s), (0.42, 0.33, 0.31), 0.5)
    tint(ga((lo - 6.0) / 5.0) * (lo > -1) * es * ss(1.15, 0.5, s), (0.84, 0.72, 0.76), 0.7)      # 冻龄：皮肤没老，眼下一层洗不掉的倦色
    tint(ga((lo - 1.0) / 1.6) * (lo > -1) * es, (0.95, 0.87, 0.85), 0.6)
    tint(ga((ax - 17) / 5.0) * ga((y - 2) / 8.5) * (z > 70), (0.90, 0.80, 0.79), 0.6)
    # 青茬的底色：很淡的青灰，只在上唇、下巴、下颌
    zone = np.maximum(np.maximum(ss(20, 8, ax) * ss(-84, -92, y), 0.72 * ss(30, 20, ax) * ss(-66, -61, y)), 0.36 * ss(24, 34, ax) * ss(-58, -80, y))
    bd = beard_density(v, A) * zone * np.clip(0.75 + 0.6 * n2, 0.2, 1)
    tint(bd, (0.70, 0.76, 0.80), 0.50)
    sc = scalp_mask(v, A)
    tint(sc**1.6, (0.035, 0.035, 0.037), 0.97)
    tint(brow_mask(v, A), (0.62, 0.60, 0.62), 0.6)
    # 斑驳很轻，只让皮肤不死板
    n4, n5, n6 = fbm(v / 0.95, 2, seed + 130), fbm(v / 4.2, 3, seed + 150), noise(v / 1.7, seed + 170)
    n7 = noise(v / 0.42, seed + 131)
    c *= np.clip(1 + 0.05 * n1 + 0.05 * n2 + 0.07 * n3 + 0.12 * n4 + 0.05 * n7, 0.75, 1.2)[:, None]
    blood = 0.06 * n2 + 0.06 * n5 + 0.04 * n6 + 0.08 * n4
    c[:, 1] *= 1 - blood
    c[:, 2] *= 1 - 1.15 * blood
    rng = np.random.default_rng(11)
    for _ in range(26):
        sx, sy, r = rng.uniform(-58, 58), rng.uniform(-55, 50), rng.lognormal(np.log(0.36), 0.3)
        tint((z > 30) * ga(np.hypot(x - sx, y - sy) / r), (0.66, 0.52, 0.46), rng.uniform(0.08, 0.28))
    # 唇：血色足，内侧更深
    lip = A["lip"]
    lipc = np.array([0.372, 0.186, 0.160], np.float32) * (1 + 0.07 * n2 + 0.06 * n3)[:, None]
    lipc = lipc * (1 - 0.40 * ga(A["lipy"] / 2.2))[:, None]
    lipc = np.where((A["lipy"] > 0)[:, None], lipc * np.array([0.88, 0.84, 0.86]), lipc)
    c = c * (1 - lip[:, None] * 0.82) + lipc * lip[:, None] * 0.82
    wet = A["wet"][:, None]
    wc = np.where((s > 0.5)[:, None], np.array([0.68, 0.50, 0.46]), np.array([0.62, 0.42, 0.38])).astype(np.float32)
    c = c * (1 - wet) + wc * wet
    c *= 1 - 0.90 * A["nostril"][:, None]
    rough = 0.455 + 0.10 * n2 + 0.09 * n3 + 0.06 * n4
    rough = rough - 0.05 * ga(ax / 15) * ss(-55, -10, y) * ss(75, 95, z)
    rough = rough * (1 - lip) + 0.31 * lip
    rough = rough * (1 - A["wet"]) + 0.08 * A["wet"]
    ob = 0.07 + 0.09 * ga(ax / 12) * ss(-50, -14, y) * ss(72, 92, z) + 0.05 * ga(ax / 32) * ss(16, 36, y) * face + 0.09 * ga((ax - 42) / 12) * ga((y + 15) / 10) * face + 0.05 * ga(ax / 12) * ga((y + 98) / 10) * face
    oil = np.clip(ob * (0.9 + 1.0 * n2 + 0.8 * n5), 0.0, 0.5) * (1 - lip) + 0.30 * lip * ss(21, 13, ax)
    sss = 1 - 0.90 * np.clip(np.maximum(ga(np.minimum(np.abs(up), np.abs(lo)) / 3.6) * es * (z > 60), np.maximum(A["nostril"], ga((ax - 8) / 8) * ga((y + 46) / 5) * (z > 91))), 0, 1)
    wuv, wamt = wrinkle_field(v, A)
    wamt = wamt * np.where(lip > 0.3, 0.55, 0.0)                              # 只留唇纹
    pore = np.clip(0.42 + 0.30 * ga(ax / 20) * ga((y + 35) / 22) + 0.22 * ga((ax - 30) / 16) * ga((y + 30) / 18), 0, 1) * (1 - lip) * (1 - A["wet"]) * (1 - 0.6 * ss(6, 0, np.minimum(np.abs(up), np.abs(lo))) * es)
    pore = pore * ss(0.28, 0.62, uv_even(v, n))
    return dict(col=np.clip(c, 0, 1).astype(np.float32), rough=rough.astype(np.float32), pore=pore.astype(np.float32), lip=lip.astype(np.float32), beard=bd, scalp=sc.astype(np.float32), oil=oil.astype(np.float32), sss=sss.astype(np.float32), uvd=face_uv(v) / 36.0, wuv=wuv / 24.0, wamt=wamt.astype(np.float32))
