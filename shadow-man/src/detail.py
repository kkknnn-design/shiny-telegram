"""皮肤微观高度贴图（可无缝平铺）：毛孔、皮沟皮嵴、细皱纹。单位 mm。"""
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree


def _tile_noise(n, period, seed, beta=1.0, lo=1, hi=None):
    """频域合成的周期噪声，均值 0 方差 1"""
    rng = np.random.default_rng(seed)
    f = np.fft.fftfreq(n) * n
    fy, fx = np.meshgrid(f, f, indexing="ij")
    k = np.hypot(fx, fy)
    a = np.where((k >= lo) & (k <= (hi or n / 2)), 1 / np.maximum(k, 1e-6) ** beta, 0)
    x = np.fft.ifft2(a * np.exp(2j * np.pi * rng.random((n, n)))).real
    return (x - x.mean()) / x.std()


def _pts(period, spacing, seed, jitter=0.95):
    rng = np.random.default_rng(seed)
    m = max(4, int(round(period / spacing)))
    g = (np.stack(np.meshgrid(np.arange(m), np.arange(m), indexing="ij"), -1).reshape(-1, 2) + 0.5 + (rng.random((m * m, 2)) - 0.5) * jitter) * period / m
    return g % period, rng


def pores(n=2048, period=36.0, seed=1):
    s = period / n
    yy, xx = np.meshgrid(np.arange(n) * s, np.arange(n) * s, indexing="ij")
    # 域扭曲，避免规则感
    wx, wy = _tile_noise(n, period, seed + 1, 1.4, 1, 60) * 0.22, _tile_noise(n, period, seed + 2, 1.4, 1, 60) * 0.22
    P = np.stack([(xx + wx) % period, (yy + wy) % period], -1).reshape(-1, 2)
    h = np.zeros(n * n, np.float32)
    dark = np.zeros(n * n, np.float32)
    # 皮沟网络：两层细胞边界
    for sp, amp, w in ((1.05, 0.042, 0.12), (0.55, 0.022, 0.07)):
        pt, _ = _pts(period, sp, seed + int(sp * 100))
        d, _ = cKDTree(pt, boxsize=period).query(P, k=2, workers=-1)
        e = (d[:, 1] - d[:, 0])
        h -= (amp * np.exp(-((e / w) ** 2))).astype(np.float32)
    # 毛孔：大小、深浅不一
    for sp, amp, r0, frac in ((1.45, 0.120, 0.19, 0.60), (0.90, 0.055, 0.11, 0.7)):
        pt, rng = _pts(period, sp, seed + 7 + int(sp * 100), 1.0)
        keep = rng.random(len(pt)) < frac
        pt = pt[keep]
        rad = r0 * rng.lognormal(0, 0.28, len(pt))
        am = amp * rng.uniform(0.25, 1.0, len(pt))
        d, i = cKDTree(pt, boxsize=period).query(P, k=1, workers=-1)
        g = np.exp(-((d / rad[i]) ** 2)) * am[i]
        h -= g.astype(np.float32)
        dark += g.astype(np.float32)
    h = h.reshape(n, n) + 0.012 * _tile_noise(n, period, seed + 30, 1.0, 40, 700) + 0.030 * _tile_noise(n, period, seed + 31, 1.2, 3, 40) + 0.020 * _tile_noise(n, period, seed + 32, 0.2, 9, 22)
    h = gaussian_filter(h, 0.7, mode="wrap")
    return h.astype(np.float32), (dark.reshape(n, n) / 0.12).astype(np.float32)


def wrinkles(n=1024, period=24.0, seed=9):
    """u 方向为横穿皱纹；v 方向为皱纹走向（拉长）"""
    f = np.fft.fftfreq(n) * n
    fv, fu = np.meshgrid(f, f, indexing="ij")
    rng = np.random.default_rng(seed)
    out = 0
    for lo, hi, st, a in ((10, 26, 5.0, 1.0), (22, 60, 6.0, 0.55), (55, 120, 6.0, 0.25)):
        k = np.hypot(fu, fv * st)
        A = np.exp(-(((np.log(np.maximum(k, 1e-3)) - np.log(np.sqrt(lo * hi))) / (0.5 * np.log(hi / lo))) ** 2)) * (np.abs(fv) * st < np.abs(fu) * 1.6 + 1)
        x = np.fft.ifft2(A * np.exp(2j * np.pi * rng.random((n, n)))).real
        x /= x.std()
        out = out - a * np.maximum(0, 0.9 - np.abs(x)) ** 1.5      # 窄而深的沟、宽而缓的脊
    out = out - out.mean()
    return (out / out.std() * 0.05).astype(np.float32)


if __name__ == "__main__":
    import os
    OUT = os.environ.get("OUT", "/tmp/shadow-man")
    h, d = pores()
    w = wrinkles()
    np.savez(f"{OUT}/detail.npz", pore=h, dark=d, wr=w)
    print(h.min(), h.max(), h.std(), w.min(), w.max())
    from PIL import Image
    a = np.clip((h - h.min()) / (h.max() - h.min()), 0, 1)[:700, :700]
    b = np.clip((w - w.min()) / (w.max() - w.min()), 0, 1)[:700, :700]
    Image.fromarray((np.hstack([a, b]) * 255).astype(np.uint8)).save(f"{OUT}/detail.png")
