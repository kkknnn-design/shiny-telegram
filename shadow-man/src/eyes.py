"""眼球：巩膜/虹膜内层、角膜与泪膜外层、泪线。坐标为头部 mm。"""
import numpy as np
import mark
from headlib import EYE, EK, fbm, noise, ss, ga

IR = 5.85 * EK          # 虹膜半径
COR_R, COR_C = 7.8 * EK, 5.4 * EK  # 角膜曲率半径与球心（距眼球心）


def rot(yaw, pitch):
    y, p = np.radians([yaw, pitch])
    Ry = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
    Rx = np.array([[1, 0, 0], [0, np.cos(p), -np.sin(p)], [0, np.sin(p), np.cos(p)]])
    return Ry @ Rx.T


def polar(rad, zf, na):
    ph = np.linspace(0, 2 * np.pi, na, endpoint=False)
    R, P = np.meshgrid(rad, ph, indexing="ij")
    v = np.stack([R * np.cos(P), R * np.sin(P), np.repeat(zf[:, None], na, 1)], -1).reshape(-1, 3)
    i = np.arange(len(v)).reshape(len(rad), na)
    a, b = i[:-1], i[1:]
    q = np.stack([a, b, np.roll(b, -1, 1), np.roll(a, -1, 1)], -1).reshape(-1, 4)
    return v, q


def build(side, gaze=(0, 0), seed=5):
    """side=+1 角色左眼（带印记），-1 右眼"""
    na = 720
    # 内层：虹膜盘 + 巩膜
    r1 = np.concatenate([[0.001], np.linspace(0.3, IR, 150)])
    RI, RO = 11.9 * EK, 12.0 * EK
    z1 = 9.55 * EK + 0.55 * (r1 / IR) ** 1.6
    th = np.linspace(np.arcsin((IR + 0.12) / RI), np.pi * 0.62, 190)
    r2, z2 = RI * np.sin(th), RI * np.cos(th)
    v, q = polar(np.concatenate([r1, r2]), np.concatenate([z1, z2]), na)
    r = np.hypot(v[:, 0], v[:, 1])
    ph = np.arctan2(v[:, 1], v[:, 0])
    iris = np.repeat(np.arange(len(r1) + len(r2)) < len(r1), na)
    # 虹膜：近黑的深褐，放射状纤维
    rr = r / IR
    cs = np.stack([np.cos(ph), np.sin(ph)], 1)
    f1 = fbm(np.column_stack([cs * 9, rr * 1.6]), 4, seed)
    f2 = fbm(np.column_stack([cs * 26, rr * 2.4]), 3, seed + 9)
    f3 = 1 - np.abs(noise(np.column_stack([cs * 15, rr * 1.2]), seed + 21))
    fib = np.clip(0.45 + 0.55 * f1 + 0.55 * f2 + 0.35 * (f3 - 0.6), 0, 1.4)
    col_i = np.array([0.0050, 0.0040, 0.0034]) + np.array([0.0170, 0.0105, 0.0068]) * fib[:, None]
    col_i *= (1 + 0.55 * ga((rr - 0.46) / 0.10) * (0.6 + 0.6 * f1))[:, None]
    col_i *= (1 - 0.90 * ss(0.80, 0.985, rr))[:, None]
    col_i *= (1 + 1.6 * ss(0.25, -0.75, v[:, 1] / IR))[:, None]                 # 光从上方进来，在虹膜下半聚成一弯亮
    col_i *= ss(0.330, 0.365, rr + 0.012 * f2)[:, None]                       # 瞳孔
    # 巩膜
    u, w = v[:, 0] * side, v[:, 1]                                              # u>0 向外眦
    dl = np.sqrt(np.maximum((r / 11.9), 0))
    p3 = v / 1.0
    wa = np.column_stack([fbm(p3 / 3.0, 3, seed + 31), fbm(p3 / 3.0, 3, seed + 32), fbm(p3 / 3.0, 3, seed + 33)]) * 2.6
    vein = np.zeros(len(v))
    for k, (sc, wd, am) in enumerate([(2.7, 0.030, 0.9), (1.55, 0.040, 0.6), (0.9, 0.055, 0.35)]):
        # 沿水平走向拉长的脊状噪声
        rn = np.abs(noise((p3 + wa) * np.array([0.42, 1.0, 0.7]) / sc, seed + 40 + k))
        vein += am * ga(rn / wd)
    away = ss(6.3, 9.6, r) * (0.45 + 0.55 * ss(3.5, 8.5, np.abs(v[:, 0])))
    vein = np.clip(vein * away * (0.4 + 0.6 * ss(-0.35, 0.25, fbm(p3 / 5, 2, seed + 70))), 0, 1)
    col_s = np.repeat(np.array([[0.350, 0.325, 0.300]]), len(v), 0)
    col_s *= (1 + 0.03 * fbm(p3 / 1.7, 3, seed + 80))[:, None]
    pk = (ss(6.5, 11.5, np.abs(v[:, 0])) * 0.78 + 0.16)[:, None]
    col_s = col_s * (1 - pk) + col_s * np.array([1.0, 0.72, 0.68]) * pk
    col_s = col_s * (1 - 0.62 * vein[:, None]) + np.array([0.40, 0.075, 0.055]) * 0.62 * vein[:, None]
    lim = ss(IR + 1.05, IR + 0.05, r)[:, None]                                  # 角膜缘柔化
    col_s = col_s * (1 - 0.93 * lim) + np.array([0.030, 0.022, 0.019]) * 0.93 * lim
    col = np.where(iris[:, None], col_i, col_s)
    gold = np.full(len(v), -1.0, np.float32)
    if side > 0:
        gold[iris] = mark.sd(v[iris][:, :2] / IR, mark.IRIS) * IR
    # 外层：巩膜泪膜 + 角膜
    th = np.concatenate([np.linspace(0.0005, 0.62, 90), np.linspace(0.63, np.pi * 0.62, 90)])
    zc = COR_C + np.sqrt(np.maximum(COR_R**2 - (np.minimum(RO * np.sin(th), COR_R - 1e-3)) ** 2, 0))
    zs = RO * np.cos(th)
    rad = RO * np.sin(th)
    k = 0.5
    h = np.maximum(k - np.abs(zc - zs), 0) / k
    zz = np.where(rad < 7.4 * EK, np.maximum(zc, zs) + h**3 * k / 6, zs)
    vo, qo = polar(rad, zz, 256)
    R = rot(gaze[0], gaze[1])
    E = EYE * np.array([side, 1, 1])
    return dict(inner=(v @ R.T + E, q, col.astype(np.float32), gold, iris), outer=(vo @ R.T + E, qo))


def tearline(head, side, n=90):
    """上下睑缘与眼球接触处的细水线。返回曲线点与半径。"""
    from headlib import Head  # noqa: F401
    u = np.linspace(-14.4, 13.4, n)
    up, lo = head.lids(u)
    out = []
    for vv, rr in ((lo + 0.10, 0.30), (up - 0.05, 0.16)):
        z = np.sqrt(np.maximum((12.02 * EK)**2 - u**2 - vv**2, 0))
        zc = COR_C + np.sqrt(np.maximum(COR_R**2 - u**2 - vv**2, 0))
        r2 = np.hypot(u, vv)
        z = np.where(r2 < 6.0 * EK, np.maximum(z, zc), z)
        z = np.maximum(z, 4.6 - 0.12 * (u + 9) * (u > -9) * 0)
        ok = np.abs(u) < 12.0
        P = np.column_stack([u, vv, z])[ok] + EYE
        P[:, 0] *= side
        rad = rr * (0.35 + 0.65 * ss(0, 0.12, np.linspace(0, 1, ok.sum())) * ss(1, 0.88, np.linspace(0, 1, ok.sum())))
        out.append((P, rad))
    return out
