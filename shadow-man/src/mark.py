"""左眼虹膜里的黄金印记：三画。中间一刃贯穿瞳孔，两侧弯刃环抱。只在虹膜内，皮肤上没有印记。
sd>0 在笔画内，单位 = 虹膜半径。3D 与 2D 版共用。"""
import numpy as np

IRIS = [
    [(0.0, 0.93, 0.0), (0.0, 0.70, 0.055), (0.0, 0.50, 0.075), (0.0, 0.36, 0.03)],
    [(0.0, -0.36, 0.03), (0.0, -0.50, 0.075), (0.0, -0.70, 0.055), (0.0, -0.95, 0.0)],
    [(0.40, 0.66, 0.0), (0.60, 0.40, 0.055), (0.69, 0.08, 0.085), (0.61, -0.26, 0.075), (0.38, -0.55, 0.03), (0.16, -0.70, 0.0)],
    [(0.68, 0.04, 0.04), (0.84, -0.16, 0.05), (0.88, -0.40, 0.0)],
    [(-0.40, 0.66, 0.0), (-0.60, 0.40, 0.055), (-0.69, 0.08, 0.085), (-0.61, -0.26, 0.075), (-0.38, -0.55, 0.03), (-0.16, -0.70, 0.0)],
    [(-0.68, 0.04, 0.04), (-0.84, -0.16, 0.05), (-0.88, -0.40, 0.0)],
]


def resample(st, sub=14):
    c = np.array(st, float)
    c = np.vstack([2 * c[0] - c[1], c, 2 * c[-1] - c[-2]])
    out = []
    for i in range(1, len(c) - 2):
        t = np.linspace(0, 1, sub, endpoint=False)[:, None]
        p0, p1, p2, p3 = c[i - 1], c[i], c[i + 1], c[i + 2]
        out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t**2 + (3 * p1 - p0 - 3 * p2 + p3) * t**3))
    out.append(c[-2][None])
    o = np.vstack(out)
    o[:, 2] = np.maximum(o[:, 2], 0)
    return o


def sd(xy, strokes=IRIS):
    """到笔画的有符号距离（内部为正）。"""
    xy = np.asarray(xy, np.float32).reshape(-1, 2)
    best = np.full(len(xy), -1e9, np.float32)
    for st in strokes:
        c = resample(st).astype(np.float32)
        for a, b in zip(c[:-1], c[1:]):
            ab = b[:2] - a[:2]
            t = np.clip(((xy - a[:2]) @ ab) / max(float(ab @ ab), 1e-9), 0, 1)
            d = np.hypot(xy[:, 0] - a[0] - t * ab[0], xy[:, 1] - a[1] - t * ab[1])
            best = np.maximum(best, a[2] + (b[2] - a[2]) * t - d)
    return best
