"""生成头部全部几何：皮肤网格+属性、眼球、泪线。输出 npz 到 $OUT。"""
import os, sys, time
import numpy as np
from headlib import Head, skin, EYE
import eyes

OUT = os.environ.get("OUT", "/tmp/shadow-man")
os.makedirs(OUT, exist_ok=True)


def main(h=0.8):
    t = time.time()
    hd = Head()
    v, n, q = hd.mesh((-100, -215, -110), (100, 122, 135), h, 3)
    A = hd.attr(v)
    S = skin(v, n, A)
    np.savez(f"{OUT}/head.npz", v=v, n=n, q=q, **S)
    d = {}
    for s, nm in ((1, "L"), (-1, "R")):
        e = eyes.build(s, gaze=(0, 0))
        d[nm + "iv"], d[nm + "iq"], d[nm + "col"], d[nm + "gold"], _ = e["inner"]
        d[nm + "ov"], d[nm + "oq"] = e["outer"]
        for k, (P, r) in enumerate(eyes.tearline(hd, s)):
            d[f"{nm}t{k}"], d[f"{nm}r{k}"] = P, r
    np.savez(f"{OUT}/eyes.npz", **d)
    print("head", len(v), "verts", round(time.time() - t, 1), "s")


if __name__ == "__main__":
    main(float(sys.argv[1]) if len(sys.argv) > 1 else 0.8)
