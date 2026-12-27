"""头部试拍：python shot_head.py out.png 视角(az:el) 取景 宽 采样"""
import math, os, sys
import numpy as np
import bpy, mathutils
import blib as B

OUT = os.environ.get("OUT", "/tmp/shadow-man")


def load_head(gold=1.0):
    from headlib import EYE
    d = np.load(f"{OUT}/head.npz")
    B.mesh("头", d["v"], d["q"], B.mat_skin(np.load(f"{OUT}/detail.npz")), {k: d[k] for k in ("col", "rough", "pore", "lip", "sss", "oil", "uvd", "wuv", "wamt")})
    e = np.load(f"{OUT}/eyes.npz")
    me, mw, mt = B.mat_eye(1.05 * gold), B.mat_wet(), B.mat_wet("泪", 1.336)
    for s in "LR":
        B.mesh("眼" + s, e[s + "iv"], e[s + "iq"], me, {"col": e[s + "col"], "gold": e[s + "gold"]})
        B.mesh("角膜" + s, e[s + "ov"], e[s + "oq"], mw)["eye"] = B.tb(np.array([[EYE[0] * (1 if s == "L" else -1), EYE[1], EYE[2]]]))[0].tolist()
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


# 取景：目标点(m)、画面宽(m)、高宽比。相机固定在 2.6 m 外，避免近距离把脸拍宽
FR = {"skin": ((0.016, -0.1, -0.040), 0.075, 1.0), "hero": ((0, -0.085, -0.038), 0.285, 1.25), "mid": ((0, -0.085, -0.036), 0.19, 1.12), "face": ((0, -0.08, -0.03), 0.34, 1.2), "bust": ((0, -0.05, -0.055), 0.46, 1.25), "eyes": ((0, -0.085, 0.002), 0.16, 0.5), "eyeL": ((0.032, -0.085, 0.0), 0.085, 0.75), "eyeR": ((-0.032, -0.085, 0.0), 0.085, 0.75),
      "mouth": ((0, -0.1, -0.062), 0.12, 0.9), "nose": ((0, -0.1, -0.028), 0.115, 0.9), "ear": ((0.075, 0, 0), 0.13, 1.1), "head": ((0, -0.01, 0.005), 0.36, 1.2)}
DIST = 2.6


def backdrop(c0=(0.115, 0.12, 0.128), c1=(0.020, 0.022, 0.025), at=(0.10, 0.02), r=0.62):
    """只给相机看的灰雾背景，不参与照明"""
    t = B.NT("雾")
    tc = t.n("ShaderNodeTexCoord")
    mp = t.n("ShaderNodeMapping")
    mp.inputs["Location"].default_value = (-0.5 - at[0], -0.5 - at[1], 0)
    t.link(tc.outputs["Window"], mp.inputs["Vector"])
    ln = t.n("ShaderNodeVectorMath", operation="LENGTH")
    t.link(mp.outputs[0], ln.inputs[0])
    e = t.n("ShaderNodeEmission")
    t.link(t.mix(t.rng(ln.outputs["Value"], 0.02, r), c0, c1), e.inputs["Color"])
    m = t.done(e.outputs[0])
    m.cycles.emission_sampling = "NONE"
    bpy.ops.mesh.primitive_uv_sphere_add(radius=6, segments=48, ring_count=24)
    o = bpy.context.object
    o.data.materials.append(m)
    o.visible_diffuse = o.visible_glossy = o.visible_transmission = o.visible_shadow = o.visible_volume_scatter = False


def load_cowl():
    d = np.load(f"{OUT}/cowl.npz")
    t = B.NT("黑呢")
    o = t.obj((1, 1, 1))
    h = t.math("ADD", t.noise(o, 900, 3, 0.65), t.math("MULTIPLY", t.noise(o, 160, 3, 0.6), 1.5))
    b = t.principled(Base_Color=(0.011, 0.011, 0.012), Roughness=0.82, Specular_IOR_Level=0.30, Sheen_Weight=0.22, Sheen_Roughness=0.45, Sheen_Tint=(0.55, 0.57, 0.60))
    t.link(t.bump(h, 0.0009, 0.55), b.inputs["Normal"])
    B.mesh("围领", d["v"], d["q"], t.done(b.outputs[0]))


def eyelight(dr=None):
    """眼神光：每只眼一小块，按角膜曲面反算位置，亮点总落在瞳孔左上方。
    灯贴在眼前 9 mm，反射光线不会先撞上刘海和眉弓；只照角膜，镜头看不见灯本身"""
    import bpy
    from eyes import COR_R, COR_C
    from headlib import EYE
    V = mathutils.Vector
    dr = (V((0.34, -0.93, 0.12)) if dr is None else dr).normalized()
    r = V((0, 0, 1)).cross(dr).normalized()
    u = dr.cross(r)
    for s in "LR":
        eye = bpy.data.objects["角膜" + s]
        E = V(eye["eye"])
        ax = (eye.matrix_world @ eye.data.vertices[0].co - E).normalized()       # 顶点 0 是角膜顶
        a = (ax.dot(r) * COR_R - 1.7) / COR_R                              # 亮点相对瞳孔：左 1.7、上 1.35 mm，再高会被上眼皮压住
        b = (ax.dot(u) * COR_R + 1.35) / COR_R
        n = r * a + u * b + dr * max(1 - a * a - b * b, 0.05) ** 0.5
        p = E + ax * COR_C * 0.001 + n * COR_R * 0.001
        o = bpy.data.objects.get("眼神光" + s)
        if o is None:
            o = B.area((0, -2, 1), p, 0.0056, 0.020)
            o.name = "眼神光" + s
            o.visible_diffuse = o.visible_camera = o.visible_transmission = False
            o.data.use_shadow = False
            k = bpy.data.collections.new("只照眼睛" + s)
            k.objects.link(eye)
            o.light_linking.receiver_collection = k
        o.location = p + (n * (2 * n.dot(dr)) - dr) * 0.009
        B.look(o, p)


def hairlight():
    """头发专用的一道柔光：前上方，只照头发，勾出发绺弧面上的光泽"""
    import bpy
    o = B.area((-0.42, -0.72, 1.05), (0, -0.02, 0.05), 0.34, 9, (0.93, 0.96, 1))
    k = bpy.data.collections.new("只照头发")
    for e in bpy.context.scene.objects:
        if e.name.startswith(("头发", "碎发")):
            k.objects.link(e)
    o.light_linking.receiver_collection = k


def rig(kind="soft"):
    T = (0, -0.085, -0.015)
    if kind == "hero":                                                 # 成片用光：左前高位主光、右后冷轮廓光、极弱补光
        B.world((0.022, 0.024, 0.027), 1.0)
        B.area((-1.10, -1.08, 0.50), T, 0.70, 27, (1, 0.972, 0.94))
        B.area((1.18, 0.78, 0.02), T, 0.40, 14, (0.86, 0.93, 1))                        # 轮廓光放平：再高会把头顶照成灰白
        B.area((-0.98, 0.98, 0.04), T, 0.40, 9, (0.9, 0.95, 1))
        B.area((0.75, -1.5, -0.10), T, 1.3, 6.5, (0.88, 0.94, 1))
        eyelight()
        hairlight()
        return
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
    elif kind == "port":                                               # 仿人像照：正前上方大柔光 + 弱补光 + 轮廓光
        B.world((0.075, 0.08, 0.088), 1.0)
        B.area((-0.42, -1.25, 0.72), T, 0.55, 20, (1, 0.97, 0.94))
        B.area((0.95, -0.95, 0.0), T, 0.9, 2.2, (0.9, 0.95, 1))
        B.area((0.7, 0.75, 0.45), T, 0.4, 9, (0.92, 0.96, 1))
    elif kind == "mood":
        B.world((0.012, 0.013, 0.015), 1.0)
        B.area((-0.75, -0.75, 0.55), T, 0.38, 15, (1, 0.955, 0.90))
        B.area((0.8, 0.45, 0.35), T, 0.30, 13, (0.85, 0.92, 1))
        B.area((-0.5, 0.75, 0.30), T, 0.30, 7, (0.9, 0.95, 1))
        B.area((0.9, -0.8, -0.1), T, 0.9, 0.9, (0.8, 0.9, 1))


def shoot(out, views, crop, res, spp, bounces=6, tag="过程图 · 不是成品"):
    from PIL import Image, ImageDraw, ImageFont
    tc, wid, asp = FR[crop]
    dist, lens = DIST, 36 * DIST / wid / max(asp, 1)
    tc = mathutils.Vector(tc)
    ims = []
    B.setup(res, int(res * asp), spp, bounces=bounces)
    bpy.context.scene.render.use_persistent_data = True
    for i, vw in enumerate(views):
        p = vw.split(":")
        az, el = math.radians(float(p[0])), math.radians(float(p[1]) if len(p) > 1 else 0)
        dr = mathutils.Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
        B.camera(tc + dr * dist, tc, lens, roll=float(p[2]) if len(p) > 2 else 0)
        if bpy.data.objects.get("眼神光"):
            eyelight(dr)
        f = f"{OUT}/_v{i}.png"
        B.render(f)
        ims.append(Image.open(f).convert("RGB"))
    im = Image.new("RGB", (sum(i.width for i in ims), ims[0].height))
    x = 0
    for i in ims:
        im.paste(i, (x, 0))
        x += i.width
    if tag:
        fp = [f for f in ("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc") if os.path.exists(f)]
        ImageDraw.Draw(im).text((10, 8), tag if fp else "work in progress", fill=(150, 150, 150), font=ImageFont.truetype(fp[0], 16) if fp else None)
    im.save(out)


if __name__ == "__main__":
    a = sys.argv
    B.reset()
    load_head()
    if os.path.exists(f"{OUT}/hair.npz") and "nohair" not in a:
        import hairload
        hairload.load(scalp="bald" not in a)
    rig(next((k for k in ("mood", "flat", "port", "hero") if k in a), "soft"))
    if os.path.exists(f"{OUT}/cowl.npz") and "nocowl" not in a:
        load_cowl()
    if "nobg" not in a:
        backdrop()
    shoot(a[1], a[2].split(","), a[3], int(a[4]), int(a[5]))
