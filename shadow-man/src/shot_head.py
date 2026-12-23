"""头部试拍：python shot_head.py out.png 视角(az:el) 取景 宽 采样"""
import math, os, sys
import numpy as np
import bpy, mathutils
import blib as B

OUT = os.environ.get("OUT", "/tmp/shadow-man")


def load_head(gold=1.0):
    d = np.load(f"{OUT}/head.npz")
    B.mesh("头", d["v"], d["q"], B.mat_skin(np.load(f"{OUT}/detail.npz")), {k: d[k] for k in ("col", "rough", "pore", "lip", "uvd", "wuv", "wamt")})
    e = np.load(f"{OUT}/eyes.npz")
    me, mw, mt = B.mat_eye(2.0 * gold), B.mat_wet(), B.mat_wet("泪", 1.336)
    for s in "LR":
        B.mesh("眼" + s, e[s + "iv"], e[s + "iq"], me, {"col": e[s + "col"], "gold": e[s + "gold"]})
        B.mesh("角膜" + s, e[s + "ov"], e[s + "oq"], mw)
        for k in (0, 1):
            tube("泪线" + s, e[f"{s}t{k}"], e[f"{s}r{k}"], mt)


def tube(name, P, r, mat, m=10):
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    up = np.array([0, 0.3, 1.0])
    N = np.cross(T, up)
    N /= np.linalg.norm(N, axis=1)[:, None]
    Bn = np.cross(T, N)
    a = np.linspace(0, 2 * np.pi, m, endpoint=False)
    v = (P[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * N[:, None] + np.sin(a)[None, :, None] * Bn[:, None])).reshape(-1, 3)
    i = np.arange(len(v)).reshape(len(P), m)
    q = np.stack([i[:-1], i[1:], np.roll(i[1:], -1, 1), np.roll(i[:-1], -1, 1)], -1).reshape(-1, 4)
    return B.mesh(name, v, q, mat)


FR = {"full": ((0, 0, -0.02), 1.25, 85, 1.25), "face": ((0, -0.08, -0.022), 1.25, 135, 1.2), "eyes": ((0, -0.085, 0.002), 1.0, 230, 0.5), "eyeL": ((0.032, -0.085, 0.0), 1.0, 420, 0.75),
      "eyeR": ((-0.032, -0.085, 0.0), 1.0, 420, 0.75), "mouth": ((0, -0.1, -0.062), 1.0, 300, 0.9), "nose": ((0, -0.1, -0.03), 1.0, 300, 1.0), "ear": ((0.075, 0, 0), 1.0, 280, 1.1), "head": ((0, -0.02, 0.0), 1.25, 105, 1.25)}


def rig(kind="soft"):
    T = (0, -0.085, -0.015)
    if kind == "soft":
        B.world((0.05, 0.052, 0.056), 1.0)
        B.area((-0.55, -0.95, 0.45), T, 0.45, 15, (1, 0.965, 0.92))
        B.area((0.9, -0.7, 0.05), T, 0.7, 3.2, (0.86, 0.93, 1))
        B.area((0.55, 0.65, 0.40), T, 0.35, 14, (0.9, 0.95, 1))
        B.area((-0.6, 0.6, 0.3), T, 0.35, 8, (0.95, 0.97, 1))
    elif kind == "flat":                                               # 证件照式平光，查比例
        B.world((0.32, 0.33, 0.34), 1.0)
        B.area((-0.45, -1.3, 0.55), T, 0.8, 16)
        B.area((0.6, -1.2, 0.25), T, 0.8, 9)
        B.area((0.0, 0.8, 0.6), T, 0.5, 6)
    elif kind == "mood":
        B.world((0.012, 0.013, 0.015), 1.0)
        B.area((-0.75, -0.75, 0.55), T, 0.38, 15, (1, 0.955, 0.90))
        B.area((0.8, 0.45, 0.35), T, 0.30, 13, (0.85, 0.92, 1))
        B.area((-0.5, 0.75, 0.30), T, 0.30, 7, (0.9, 0.95, 1))
        B.area((0.9, -0.8, -0.1), T, 0.9, 0.9, (0.8, 0.9, 1))


def shoot(out, views, crop, res, spp, bounces=6):
    from PIL import Image
    tc, dist, lens, asp = FR[crop]
    tc = mathutils.Vector(tc)
    ims = []
    B.setup(res, int(res * asp), spp, bounces=bounces)
    bpy.context.scene.render.use_persistent_data = True
    for i, vw in enumerate(views):
        p = vw.split(":")
        az, el = math.radians(float(p[0])), math.radians(float(p[1]) if len(p) > 1 else 0)
        dr = mathutils.Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
        B.camera(tc + dr * dist, tc, lens)
        f = f"{OUT}/_v{i}.png"
        B.render(f)
        ims.append(Image.open(f).convert("RGB"))
    im = Image.new("RGB", (sum(i.width for i in ims), ims[0].height))
    x = 0
    for i in ims:
        im.paste(i, (x, 0))
        x += i.width
    im.save(out)


if __name__ == "__main__":
    a = sys.argv
    B.reset()
    load_head()
    if os.path.exists(f"{OUT}/hair.npz") and "nohair" not in a:
        import hairload
        hairload.load(scalp="bald" not in a)
    rig("mood" if "mood" in a else "flat" if "flat" in a else "soft")
    shoot(a[1], a[2].split(","), a[3], int(a[4]), int(a[5]))
