"""黑暗：只吸光、不反光的黑雾。从右手小臂和机匣里渗出，被缓慢的气流拉成大而薄的影片，往上往后散开。
不用丝线、碎屑（像毛发、像虫，看着恶心），每一粒都沿自己的流场走，最后攒成密度场。用法：smoke.py"""
import os, time, numpy as np
from numba import njit, prange
from build_gun import noise, curl, hug, spine, dspine, unit, ss, O, G, OUT

LO = np.array([-640., -1330, -300]); HI = np.array([-60., -330, 330]); VX = 3.0
N = ((HI - LO) / VX).round().astype(int) + 1
C = 16.                                                    # 流场网格

def field(sd=0, turb=(.8, .2), wind=(-.5, .75, -.35), spin_=.7):
    """速度场：三个尺度的无散湍流 + 绕手臂和枪的旋转 + 贴近轴线时往里收"""
    n = (np.ceil((HI - LO) / C) + 3).astype(int); p = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1) * C + LO - C
    q = p.reshape(-1, 3); v = curl(q, 210, 301 + sd) * turb[0] + curl(q, 105, 311 + sd) * turb[1]
    s = np.linspace(-280, 560, 140); c = spine(np.minimum(s, 430)) + np.maximum(s - 430, 0)[:, None] * G
    from scipy.spatial import cKDTree
    d, i = cKDTree(c).query(q); r = q - c[i]; t = np.gradient(c, axis=0)[i]; t /= np.linalg.norm(t, axis=1)[:, None]; r -= (r * t).sum(1)[:, None] * t; d = np.linalg.norm(r, axis=1)[:, None]
    spin = np.cross(t, r / np.maximum(d, 1)); v += spin * spin_ * np.exp(-(d / 95) ** 2) - r / np.maximum(d, 1) * .45 * np.exp(-((d - 85) / 45) ** 2) - t * .30 * np.exp(-(d / 110) ** 2)
    v += np.array(wind); return v.reshape(*n, 3).astype('f')

@njit(cache=True, parallel=True)
def run(F, P, V0, L, W, steps, h, lo, C, n, vx, keep):
    """粒子随流场走；每条线程一份密度，最后相加"""
    T = 4; D = np.zeros((T, n[0], n[1], n[2]), np.float32); K = np.zeros((len(P), 3), np.float32); every = max(len(P) // keep, 1); H = np.zeros((len(P) // every + 1, steps, 3), np.float32); m = len(P)
    for th in prange(T):
        for a in range(th, m, T):
            x, y, z = P[a, 0], P[a, 1], P[a, 2]; hh = h * (.88 + .24 * ((a * 0.6180339887) % 1.))      # 步长错开，免得叠出条纹
            for s in range(steps):
                t = s / steps
                if a % every == 0: H[a // every, s, 0] = x; H[a // every, s, 1] = y; H[a // every, s, 2] = z
                if t > L[a]: continue
                u = (x - lo[0]) / C + 1, (y - lo[1]) / C + 1, (z - lo[2]) / C + 1
                i, j, k = int(u[0]), int(u[1]), int(u[2])
                if i < 0 or j < 0 or k < 0 or i + 1 >= F.shape[0] or j + 1 >= F.shape[1] or k + 1 >= F.shape[2]: break
                f, g, e = u[0] - i, u[1] - j, u[2] - k; v0 = v1 = v2 = 0.
                for q in range(8):
                    A, B, E = q & 1, (q >> 1) & 1, q >> 2; w = (f if A else 1 - f) * (g if B else 1 - g) * (e if E else 1 - e); r = F[i + A, j + B, k + E]; v0 += w * r[0]; v1 += w * r[1]; v2 += w * r[2]
                b = np.exp(-6 * t); g2 = .25 + .95 * t
                x += (v0 * g2 + V0[a, 0] * b) * hh; y += (v1 * g2 + V0[a, 1] * b) * hh; z += (v2 * g2 + V0[a, 2] * b) * hh
                if y < lo[1] + 1: y = lo[1] + 1
                r = t / L[a]; w = W[a] * (1 - r) ** 1.5 * min(r * 14 + .15, 1.)
                gx, gy, gz = (x - lo[0]) / vx, (y - lo[1]) / vx, (z - lo[2]) / vx; i, j, k = int(gx), int(gy), int(gz)
                if gx < 0 or gy < 0 or gz < 0 or i + 1 >= n[0] or j + 1 >= n[1] or k + 1 >= n[2]: continue
                f, g, e = gx - i, gy - j, gz - k
                for q in range(8):
                    A, B, E = q & 1, (q >> 1) & 1, q >> 2; D[th, i + A, j + B, k + E] += w * (f if A else 1 - f) * (g if B else 1 - g) * (e if E else 1 - e)
            K[a, 0] = x; K[a, 1] = y; K[a, 2] = z
    return D[0] + D[1] + D[2] + D[3], K, H

def sources(rng):
    """少而大的薄片：每片几千粒从一道长线上一起出发，走散前边缘是干净的"""
    P, V, L, W = [], [], [], []; n = 7000
    def sheet(p, v, life, w): P.append(p); V.append(v); L.append(np.clip(life * (1 - .10 * rng.random(len(p)) ** 2), .05, 1)); W.append(np.full(len(p), w))
    for j in range(48):                                                         # 小臂到机匣：朝后上方飘
        f = rng.random(n); s0 = rng.uniform(-105, 25) if j % 3 else rng.uniform(40, 230); th = rng.normal(np.pi, 1.0); s = s0 + rng.uniform(40, 95) * (f - .5); a = th + rng.normal(0, .5) * (f - .5); p = hug(s, a, -2.); c = spine(np.clip(s, -280, 430)); big = rng.random() ** 1.3; fade = ss(-135, -35, s0) if j % 3 else .7
        sheet(p + rng.normal(0, .25, p.shape), unit(p - c) * 1.3, .10 + .70 * big * (.35 + .65 * fade), .040 * (.25 + .75 * fade) * rng.uniform(.6, 1.4) * np.sin(np.pi * f) ** .5)
    return [np.concatenate(x).astype('f8') for x in (P, V, L, W)]

def main(sd=0, save=True, reach_=1.2, **kw):
    t = time.time(); rng = np.random.default_rng(77 + sd); F = field(sd, **kw); P, V, L, W = sources(rng); D, K, H = run(F, P, V, np.minimum(L * reach_, 1), W, 200, 3.0, LO, C, N, VX, 26000)
    D = D * 1.0; D = D / (1 + .12 * D)                      # 薄处更薄，厚处不糊成一块
    # 贴着手臂的一层：从手往肘渐淡，边缘用噪声撕开
    ax = [np.arange(k) * VX + l for k, l in zip(N, LO)]; b = [np.nonzero((a > l) & (a < h))[0] for a, l, h in zip(ax, (-360, -920, -130), (-150, -590, 150))]; sl = tuple(slice(i[0], i[-1] + 1) for i in b); q = np.stack(np.meshgrid(*[a[i] for a, i in zip(ax, b)], indexing='ij'), -1).reshape(-1, 3)
    s = np.linspace(-280, 200, 200); from scipy.spatial import cKDTree
    d, i = cKDTree(spine(s)).query(q); from build_gun import RU, RW
    r = .5 * (RU(s[i]) + RW(s[i])); w = noise(q * [1, .55, 1], 46, 401); reach = 4 + 9 * ss(-150, -10, s[i]) * ss(150, 40, s[i]); hug_ = np.clip(1 - (d - r) / np.maximum(reach * (1 + 1.5 * w), 2), 0, 1) ** 1.6 * ss(-165, -45, s[i] + 34 * w) * ss(190, 60, s[i]); D[sl] += (hug_ * .45).reshape(D[sl].shape)
    if not save: return D
    np.savez(f'{OUT}/smoke.npz', d=D.astype('f'), lo=LO, h=VX); print('黑雾', N, '粒子', len(P), '分位', np.percentile(D[D > .01], [50, 90, 99]).round(2), round(time.time() - t, 1), 's')

if __name__ == '__main__': main()
