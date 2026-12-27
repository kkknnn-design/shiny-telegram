"""生成头部全部几何：皮肤网格+属性、眼球、泪线。输出 npz 到 $OUT。"""
import os, sys, time
import numpy as np
from headlib import Head, skin, EYE
import eyes

OUT = os.environ.get("OUT", "/tmp/shadow-man")
os.makedirs(OUT, exist_ok=True)


def build_eyes(hd, gaze):
    d = {}
    for s, nm in ((1, "L"), (-1, "R")):
        e = eyes.build(s, gaze=gaze)
        d[nm + "iv"], d[nm + "iq"], d[nm + "col"], d[nm + "gold"], _ = e["inner"]
        d[nm + "ov"], d[nm + "oq"] = e["outer"]
        for k, (P, r) in enumerate(eyes.tearline(hd, s)):
            d[f"{nm}t{k}"], d[f"{nm}r{k}"] = P, r
    np.savez(f"{OUT}/eyes.npz", **d)


def main(h=0.8, gaze=(0, 0)):
    t = time.time()
    hd = Head()
    v, n, q = hd.mesh((-100, -302, -110), (100, 122, 135), h, 3)
    m = v[q]                                                                  # 衣服盖住的后背、两侧不要
    q = q[~((m[..., 1].max(1) < -205) & ((m[..., 2].max(1) < -8) | (np.abs(m[..., 0]).min(1) > 76)))]
    i, f = np.unique(q, return_inverse=True)
    v, n, q = v[i], n[i], f.reshape(-1, 4).astype(np.int32)
    A = hd.attr(v)
    S = skin(v, n, A)
    np.savez(f"{OUT}/head.npz", v=v, n=n, q=q, **S)
    build_eyes(hd, gaze)
    print("head", len(v), "verts", round(time.time() - t, 1), "s")


def recolor():
    """几何不变，只重算皮肤颜色与各项属性"""
    t = time.time()
    d = dict(np.load(f"{OUT}/head.npz"))
    d.update(skin(d["v"], d["n"], Head().attr(d["v"])))
    np.savez(f"{OUT}/head.npz", **d)
    print("skin", len(d["v"]), "verts", round(time.time() - t, 1), "s")


if __name__ == "__main__":
    g = tuple(float(x) for x in sys.argv[2].split(",")) if len(sys.argv) > 2 else (0, 0)          # 视线：左右、上下（度）
    if sys.argv[1:2] == ["eyes"]:
        build_eyes(Head(), g)
    elif sys.argv[1:2] == ["skin"]:
        recolor()
    else:
        main(float(sys.argv[1]) if len(sys.argv) > 1 else 0.8, g)
