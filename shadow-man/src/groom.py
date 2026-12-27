"""发型修剪：长好的头发再过一遍手。原来的发型像锅盖（两侧鼓、刘海齐、盖住眼睛），看着呆；
这里收掉两侧的鼓包，把刘海从偏左处拨开露出额头和两只眼睛，鬓角剪短打碎。只动已有发丝的走向和长短。"""
import numpy as np
from headlib import noise, ss, ga


def cut(P, te):
    """每根发丝剪到自身长度的 te 处，重新等分"""
    n, k = P.shape[:2]; x = np.linspace(0, 1, k)[None] * te[:, None] * (k - 1); i = np.clip(x.astype(int), 0, k - 2); f = (x - i)[..., None]; r = np.arange(n)[:, None]
    return P[r, i] * (1 - f) + P[r, i + 1] * f


def first(hit, te):
    k = hit.shape[1]; return np.where(hit.any(1), hit.argmax(1) / (k - 1), te)


def groom(hd, P, part=9.0, open_=15.0):
    n, k = P.shape[:2]; P = P.astype("f8").copy(); root = P[:, 0].copy(); t = np.linspace(0, 1, k)[None]; g = lambda f, s, m=1.: noise(root * m / f, s)
    # 1 收体积：离头皮越远收得越多，两侧最多，头顶留一点蓬
    Q = P.reshape(-1, 3); d = hd.peval(Q); N = hd.pgrad(Q); N /= np.linalg.norm(N, axis=1)[:, None] + 1e-6; ax = np.abs(Q[:, 0]); side = np.maximum(ss(38, 66, ax) * ss(95, 55, Q[:, 1]), ss(30, 58, ax) * ss(30, 70, Q[:, 1])); c = .96 - .40 * side; base = 9 - 4.0 * side      # 头顶留蓬，斜上方的方角和两侧收紧
    P = (Q - N * (np.maximum(d - base, 0) * (1 - c))[:, None]).reshape(n, k, 3)
    # 2 拨刘海：绕头的竖轴转，靠近分缝的转得多；每一绺拨的程度略有不同
    x0 = root[:, 0] - part; front = ss(8, 48, root[:, 2] + .35 * root[:, 1]) * ss(20, 50, root[:, 1]); sg = np.where(x0 + 7 * g(9, 91) > 0, 1., -1.); a = sg * front * (open_ * np.exp(-(np.abs(x0) / 30) ** 1.6) + 7 * ss(70, 20, np.abs(x0))) * (1 + .45 * g(8, 92)); drop = ss(74, 18, P[..., 1]) * ss(.12, .75, t)
    th = np.radians(a)[:, None] * drop; cx, s = np.cos(th), np.sin(th); X, Z = P[..., 0], P[..., 2] - 8.; P[..., 0], P[..., 2] = X * cx + Z * s, -X * s + Z * cx + 8.
    # 3 剪：两只眼睛前面都空出来，只留个别细绺；鬓角到耳垂，长短打碎
    lock = g(6.5, 93); u = np.random.default_rng(5).random(n); te = np.ones(n)
    eye = (np.abs(np.abs(P[..., 0]) - 30) < 17) & (P[..., 1] < 11) & (P[..., 1] > -40) & (P[..., 2] > 55); keep = (lock > .55) & (P[:, -1, 0] < 0); te = np.where(keep, te, np.minimum(te, first(eye, te) * (.80 + .20 * u)))
    lim = -56 + 34 * lock; sidecut = (P[..., 2] > -8) & (P[..., 1] < lim[:, None]); te = np.minimum(te, first(sidecut, te) * (.90 + .10 * u))
    nape = (P[..., 2] <= -8) & (P[..., 1] < (-88 + 30 * lock + 10 * g(3., 94) - .16 * np.minimum(np.abs(root[:, 0]), 60))[:, None]); te = np.minimum(te, first(nape, te) * (.70 + .30 * u))      # 颈后剪短，不留长尾
    P = cut(P, te * np.where(front > .4, .90 + .10 * ss(-.5, .6, lock), 1.))
    # 4 别扎进皮肤
    Q = P[:, 2:].reshape(-1, 3)
    for _ in range(2):
        d = hd.eval(Q); b = d < .5
        if b.any(): G = hd.grad(Q[b].astype("f"), .8); Q[b] += G / (np.linalg.norm(G, axis=1)[:, None] + 1e-6) * (.5 - d[b])[:, None]
    P[:, 2:] = Q.reshape(n, k - 2, 3); return P.astype("f4")
