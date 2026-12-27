"""网页用的可平铺细节贴图：织纹、皮面、毛孔。R、G = 法线，B = 高低（缝里更暗）。用法: web_tex.py 目录"""
import sys, os, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom
from scipy.spatial import cKDTree
D = sys.argv[1]; N = 512; tau = 2 * np.pi
y, x = np.mgrid[0:N, 0:N] / N
def fbm(f, s, o=3):
    r = np.random.default_rng(s); out = 0
    for i in range(o):
        g = r.normal(size=(f * 2 ** i,) * 2); g = np.pad(g, 3, mode='wrap'); k = N / (f * 2 ** i); z = zoom(g, k, order=3, mode='grid-wrap', grid_mode=True); a = int(3 * k); out = out + z[a:a + N, a:a + N] * .5 ** i
    return out
rd = lambda p: np.sin(tau * p) * .5 + .5
def save(name, h, size, depth, n=N):
    """h 0..1，size = 平铺边长 mm，depth = 起伏 mm"""
    h = h.astype('f8'); gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * depth / (2 * size / h.shape[1]); gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * depth / (2 * size / h.shape[0])
    l = np.sqrt(gx ** 2 + gy ** 2 + 1); q = (h - h.min()) / np.ptp(h)
    Image.fromarray((np.stack([-gx / l * .5 + .5, -gy / l * .5 + .5, q], -1) * 255 + .5).astype('u1')).resize((n, n), Image.LANCZOS).save(f'{D}/{name}.webp', quality=90, method=6); print(name, os.path.getsize(f'{D}/{name}.webp') // 1024, 'KB')
w = fbm(4, 1) * .055; w2 = fbm(5, 2) * .05
save('twill', .62 * rd(10 * x + 17 * y + w * 5) + .38 * rd(20 * x - 20 * y + w2 * 5) + .10 * fbm(60, 3, 1), 14.5, .30)
u, v = x + w * .05, y + w2 * .05; rib = lambda p: rd(p) ** 14
save('rip', .45 * rd(14 * u) * rd(14 * v) + .55 * np.maximum(rib(2 * u), rib(2 * v)) + .05 * fbm(60, 4, 1), 14, .34)
a = np.sin(tau * 4 * u) * np.sin(tau * 4 * v) > 0; save('cordura', gaussian_filter(np.where(a, rd(16 * u), rd(16 * v)), 1.2, mode='wrap') + .05 * fbm(60, 5, 1), 13.6, .28)
save('web', rd(8 * v) * (.7 + .3 * rd(4 * u)) + .05 * fbm(60, 6, 1), 15.2, .42)
def cells(n, s, k=.35):
    r = np.random.default_rng(s); p = r.uniform(0, 1, (n, 2)); p = np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]); d, _ = cKDTree(p).query(np.stack([x + fbm(9, s) * .004, y + fbm(9, s + 1) * .004], -1).reshape(-1, 2), k=2); return np.clip((d[:, 1] - d[:, 0]) * np.sqrt(n), 0, k).reshape(N, N) / k
cr = np.abs(fbm(3, 9, 4) - .1); save('leather', gaussian_filter(cells(1100, 7) * .55 + cells(160, 8, .22) * .25, .7, mode='wrap') + .55 * np.clip(cr / .10, 0, 1), 40, .30)
p = np.load(os.environ['OUT'] + '/detail.npz')['pore'].astype('f8')
p = p.reshape(1024, 2, 1024, 2).mean((1, 3)); N = 1024; save('pore', p, 36., 1., 1024)
