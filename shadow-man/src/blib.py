"""Blender 侧：网格/毛发载入、材质、灯光、相机。模型坐标 (x 左, y 上, z 前; mm) -> Blender (x, -z, y; m)。"""
import math
import bpy
import mathutils
import numpy as np

MM = 0.001


LIFT = 0.0     # 载入头部时整体上下移动（mm）


POSE = None                                                                    # 头的姿态（左右转、低头、歪头，度）；只在载入头部时打开


def posed(v):
    """绕颈椎转头：领口处不动，往上渐渐转满"""
    v = np.asarray(v, np.float32)
    if POSE is None:
        return v
    s = v.shape; v = v.reshape(-1, 3); w = np.clip((v[:, 1] + 176) / 78, 0, 1); w = w * w * (3 - 2 * w)
    y, p, r = (np.radians(a) * w for a in POSE); q = v - (0, -128, -12); x, h, z = q.T
    x, h = x * np.cos(r) - h * np.sin(r), x * np.sin(r) + h * np.cos(r)
    h, z = h * np.cos(p) - z * np.sin(p), h * np.sin(p) + z * np.cos(p)
    x, z = x * np.cos(y) + z * np.sin(y), -x * np.sin(y) + z * np.cos(y)
    return (np.stack([x, h, z], 1) + (0, -128, -12)).astype(np.float32).reshape(s)


def tb(v):
    v = posed(v) + np.array([0, LIFT, 0], np.float32)
    return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1) * MM


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def mesh(name, v, q, mats, attrs=None, matidx=None, normals=None, smooth=True, uv=None):
    me = bpy.data.meshes.new(name)
    w = tb(v)
    q = np.asarray(q, np.int32)
    k = q.shape[1]
    me.vertices.add(len(w))
    me.vertices.foreach_set("co", w.ravel())
    me.loops.add(q.size)
    me.loops.foreach_set("vertex_index", q.ravel())
    me.polygons.add(len(q))
    me.polygons.foreach_set("loop_start", np.arange(len(q), dtype=np.int32) * k)
    me.update(calc_edges=True)
    if smooth:
        me.polygons.foreach_set("use_smooth", np.ones(len(q), bool))
    for m in mats if isinstance(mats, (list, tuple)) else [mats]:
        me.materials.append(m)
    if matidx is not None:
        me.polygons.foreach_set("material_index", np.asarray(matidx, np.int32))
    for a, x in (attrs or {}).items():
        x = np.asarray(x, np.float32)
        if x.ndim == 2 and x.shape[1] == 2:
            at = me.attributes.new(a, "FLOAT2", "POINT")
            at.data.foreach_set("vector", x.ravel())
        elif x.ndim == 2:
            at = me.attributes.new(a, "FLOAT_COLOR", "POINT")
            at.data.foreach_set("color", np.column_stack([x, np.ones(len(x), np.float32)]).astype(np.float32).ravel())
        else:
            at = me.attributes.new(a, "FLOAT", "POINT")
            at.data.foreach_set("value", x)
    if uv is not None:
        at = me.attributes.new("uvm", "FLOAT2", "CORNER")
        at.data.foreach_set("vector", np.asarray(uv, np.float32).ravel())
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def hair(name, P, R, mat, attrs=None):
    """P: (n,k,3) 发丝点；R: (n,k) 或 (k,) 半径 mm"""
    n, k = P.shape[:2]
    c = bpy.data.hair_curves.new(name)
    c.add_curves([k] * n)
    c.position_data.foreach_set("vector", tb(P.reshape(-1, 3)).ravel())
    r = c.attributes.new("radius", "FLOAT", "POINT")
    r.data.foreach_set("value", (np.broadcast_to(R, (n, k)) * MM).astype(np.float32).ravel())
    for a, x in (attrs or {}).items():
        at = c.attributes.new(a, "FLOAT", "CURVE")
        at.data.foreach_set("value", np.asarray(x, np.float32))
    c.materials.append(mat)
    o = bpy.data.objects.new(name, c)
    bpy.context.scene.collection.objects.link(o)
    return o


class NT:
    """节点小工具"""

    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()
        self.out = self.n("ShaderNodeOutputMaterial")

    def n(self, kind, **k):
        x = self.t.nodes.new(kind)
        for a, b in k.items():
            setattr(x, a, b)
        return x

    def link(self, a, b):
        self.t.links.new(a, b)

    def attr(self, name, color=False, vec=False):
        x = self.n("ShaderNodeAttribute", attribute_name=name)
        return x.outputs["Vector" if vec else "Color" if color else "Fac"]

    def tex(self, img, vec, interp="Cubic"):
        x = self.n("ShaderNodeTexImage", image=img, interpolation=interp, extension="REPEAT")
        self.link(vec, x.inputs[0])
        return x.outputs[0]

    def math(self, op, a, b=None, c=None, clamp=False):
        x = self.n("ShaderNodeMath", operation=op, use_clamp=clamp)
        for i, s in enumerate((a, b, c)):
            if s is None:
                continue
            if isinstance(s, (int, float)):
                x.inputs[i].default_value = s
            else:
                self.link(s, x.inputs[i])
        return x.outputs[0]

    def rng(self, v, a, b, c=0.0, d=1.0, smooth=True):
        x = self.n("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP" if smooth else "LINEAR")
        self.link(v, x.inputs[0])
        for i, s in zip((1, 2, 3, 4), (a, b, c, d)):
            x.inputs[i].default_value = s
        return x.outputs[0]

    def mix(self, f, a, b):
        x = self.n("ShaderNodeMix", data_type="RGBA")
        for s, i in ((f, 0), (a, 6), (b, 7)):
            if isinstance(s, (int, float)):
                x.inputs[i].default_value = s
            elif isinstance(s, tuple):
                x.inputs[i].default_value = (*s, 1)
            else:
                self.link(s, x.inputs[i])
        return x.outputs[2]

    def obj(self, scale=(1, 1, 1)):
        tc = self.n("ShaderNodeTexCoord")
        mp = self.n("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = scale
        self.link(tc.outputs["Object"], mp.inputs["Vector"])
        return mp.outputs[0]

    def noise(self, vec, scale, detail=2, rough=0.5, dist=0.0):
        x = self.n("ShaderNodeTexNoise")
        self.link(vec, x.inputs["Vector"])
        x.inputs["Scale"].default_value = scale
        x.inputs["Detail"].default_value = detail
        x.inputs["Roughness"].default_value = rough
        x.inputs["Distortion"].default_value = dist
        return x.outputs[0]

    def voro(self, vec, scale, feature="F1", rnd=1.0, smooth=0.3):
        x = self.n("ShaderNodeTexVoronoi", feature=feature)
        self.link(vec, x.inputs["Vector"])
        x.inputs["Scale"].default_value = scale
        x.inputs["Randomness"].default_value = rnd
        if feature == "SMOOTH_F1":
            x.inputs["Smoothness"].default_value = smooth
        return x.outputs["Distance"]

    def bump(self, h, dist, strength=1.0, normal=None):
        x = self.n("ShaderNodeBump")
        self.link(h, x.inputs["Height"])
        x.inputs["Distance"].default_value = dist
        if isinstance(strength, (int, float)):
            x.inputs["Strength"].default_value = strength
        else:
            self.link(strength, x.inputs["Strength"])
        if normal is not None:
            self.link(normal, x.inputs["Normal"])
        return x.outputs[0]

    def principled(self, **k):
        b = self.n("ShaderNodeBsdfPrincipled")
        for a, x in k.items():
            i = b.inputs[a.replace("_", " ")]
            if isinstance(x, (int, float)):
                i.default_value = x
            elif isinstance(x, tuple):
                i.default_value = (*x, 1) if len(i.default_value) == 4 and len(x) == 3 else x
            else:
                self.link(x, i)
        return b

    def done(self, shader):
        self.link(shader, self.out.inputs["Surface"])
        return self.m


# ------------------------------------------------------------------ 材质
def image(name, a, color=False):
    """numpy -> Blender 浮点图。a: (h,w) 或 (h,w,3)"""
    a = np.asarray(a, np.float32)
    if a.ndim == 2:
        a = np.repeat(a[..., None], 3, 2)
    im = bpy.data.images.new(name, a.shape[1], a.shape[0], float_buffer=True, alpha=False)
    im.colorspace_settings.name = "Non-Color" if not color else "Linear Rec.709"
    im.pixels.foreach_set(np.concatenate([a, np.ones((*a.shape[:2], 1), np.float32)], 2).ravel())
    im.update()
    im.pack()
    return im


def mat_skin(detail, bump=1.9):
    """detail: detail.npz（毛孔/皱纹高度，mm）。两层高光：宽的皮肤反光 + 窄的油光，都被毛孔打碎"""
    t = NT("皮肤")
    col, rough, pore, lip, oil = t.attr("col", True), t.attr("rough"), t.attr("pore"), t.attr("lip"), t.attr("oil")
    ip, iw, idk = image("毛孔高度", detail["pore"]), image("皱纹高度", detail["wr"]), image("毛孔色", detail["dark"])
    uv, wuv = t.attr("uvd", vec=True), t.attr("wuv", vec=True)
    ph, dk = t.tex(ip, uv), t.tex(idk, uv, "Linear")
    h = t.math("ADD", t.math("MULTIPLY", ph, pore), t.math("MULTIPLY", t.tex(iw, wuv), t.attr("wamt")))
    nrm = t.bump(h, 0.001 * bump)                                      # 强度上限是 1，要更深就加距离
    c2 = t.mix(t.math("MULTIPLY", dk, t.math("MULTIPLY", pore, 0.46), clamp=True), col, (0.20, 0.085, 0.06))
    r2 = t.math("ADD", rough, t.math("MULTIPLY", dk, t.math("MULTIPLY", pore, 0.24)), clamp=True)
    cw = t.math("MULTIPLY", oil, t.math("SUBTRACT", 1.0, t.math("MULTIPLY", dk, 0.8, clamp=True)), clamp=True)
    dry = t.math("POWER", t.math("SUBTRACT", 1.0, t.attr("ink"), clamp=True), 1.6)      # 被影子吃掉的皮肤一点不反光
    sk = t.principled(Base_Color=c2, Roughness=r2, IOR=1.42, Subsurface_Weight=t.math("MULTIPLY", dry, 0.76), Subsurface_Scale=t.math("MULTIPLY", t.attr("sss"), 0.0011), Subsurface_Radius=(1.0, 0.40, 0.22),
                      Specular_IOR_Level=t.math("MULTIPLY", dry, 0.5), Coat_Weight=t.math("MULTIPLY", cw, dry), Coat_Roughness=0.27, Coat_IOR=1.42, Sheen_Weight=t.math("MULTIPLY", dry, 0.05), Sheen_Roughness=0.35, Sheen_Tint=(1.0, 0.88, 0.80))
    t.link(nrm, sk.inputs["Normal"])
    t.link(nrm, sk.inputs["Coat Normal"])
    return t.done(sk.outputs[0])


def mat_eye(gold=6.0):
    t = NT("眼球内层")
    t.m.cycles.emission_sampling = "NONE"
    col, gsd = t.attr("col", True), t.attr("gold")
    m = t.rng(gsd, -0.03, 0.07)
    halo = t.math("POWER", t.rng(gsd, -1.1, 0.0), 2.0)
    es = t.math("ADD", t.math("MULTIPLY", m, gold), t.math("MULTIPLY", halo, gold * 0.05))
    b = t.principled(Base_Color=t.mix(m, col, (0.9, 0.5, 0.12)), Roughness=0.55, Subsurface_Weight=0.35, Subsurface_Scale=0.0012, Subsurface_Radius=(1.0, 0.45, 0.3), Specular_IOR_Level=0.0,
                     Emission_Color=(1.0, 0.50, 0.09), Emission_Strength=es)
    return t.done(b.outputs[0])


def mat_wet(name="角膜", ior=1.376, rough=0.0):
    """折射外层；阴影光线直接穿过，避免虹膜发黑"""
    t = NT(name)
    g = t.n("ShaderNodeBsdfGlass")
    g.inputs["IOR"].default_value = ior
    g.inputs["Roughness"].default_value = rough
    tr = t.n("ShaderNodeBsdfTransparent")
    lp = t.n("ShaderNodeLightPath")
    f = t.math("MAXIMUM", lp.outputs["Is Shadow Ray"], lp.outputs["Is Diffuse Ray"])
    mx = t.n("ShaderNodeMixShader")
    t.link(f, mx.inputs[0])
    t.link(g.outputs[0], mx.inputs[1])
    t.link(tr.outputs[0], mx.inputs[2])
    return t.done(mx.outputs[0])


def mat_scalp_hair(name="黑发"):
    """头上的黑发：每根的反光角度、粗细糙度、深浅都不同，才看得出一根一根；不加油亮的涂层"""
    t = NT(name)
    r = t.n("ShaderNodeHairInfo").outputs["Random"]
    r2 = t.math("FRACT", t.math("MULTIPLY", r, 97.31))
    r3 = t.math("FRACT", t.math("MULTIPLY", r, 911.7))
    h = t.n("ShaderNodeBsdfHairPrincipled", model="CHIANG", parametrization="ABSORPTION")
    t.link(t.mix(r2, (3.4, 3.7, 4.3), (7.0, 7.3, 8.0)), h.inputs["Absorption Coefficient"])
    t.link(t.rng(r3, 0, 1, 0.14, 0.32, False), h.inputs["Roughness"])
    h.inputs["Radial Roughness"].default_value = 0.42
    t.link(t.rng(r, 0, 1, -0.055, 0.125, False), h.inputs["Offset"])
    return t.done(h.outputs[0])


def mat_black_hair(name="黑发", sigma=(4.4, 4.7, 5.2), rough=0.36, radial=0.56, rnd=0.3):
    """中性纯黑：直接给吸收系数，避免透光泛棕"""
    t = NT(name)
    h = t.n("ShaderNodeBsdfHairPrincipled", model="CHIANG", parametrization="ABSORPTION")
    h.inputs["Absorption Coefficient"].default_value = sigma
    h.inputs["Roughness"].default_value = rough
    h.inputs["Radial Roughness"].default_value = radial
    h.inputs["Random Roughness"].default_value = rnd
    return t.done(h.outputs[0])


def mat_hair(name="黑发", melanin=0.97, red=0.12, rough=0.26, radial=0.36, coat=0.0, rnd=0.35):
    t = NT(name)
    h = t.n("ShaderNodeBsdfHairPrincipled", model="CHIANG", parametrization="MELANIN")
    h.inputs["Melanin"].default_value = melanin
    h.inputs["Melanin Redness"].default_value = red
    h.inputs["Roughness"].default_value = rough
    h.inputs["Radial Roughness"].default_value = radial
    h.inputs["Coat"].default_value = coat
    h.inputs["Random Color"].default_value = rnd * 0.3
    h.inputs["Random Roughness"].default_value = rnd
    return t.done(h.outputs[0])


def simple(name, **k):
    t = NT(name)
    return t.done(t.principled(**k).outputs[0])


# ------------------------------------------------------------------ 灯光/相机
def look(o, tgt):
    o.rotation_euler = (mathutils.Vector(tgt) - o.location).to_track_quat("-Z", "Y").to_euler()


def area(loc, tgt, size, energy, col=(1, 1, 1), size_y=None, spread=180, cam_vis=False):
    l = bpy.data.lights.new("灯", "AREA")
    l.energy = energy
    l.size = size
    if size_y:
        l.shape = "RECTANGLE"
        l.size_y = size_y
    l.color = col
    l.spread = math.radians(spread)
    o = bpy.data.objects.new("灯", l)
    o.location = loc
    bpy.context.scene.collection.objects.link(o)
    look(o, tgt)
    o.visible_camera = cam_vis
    return o


def world(col, strength=1.0):
    w = bpy.data.worlds.new("环境")
    bpy.context.scene.world = w
    w.use_nodes = True
    b = w.node_tree.nodes["Background"]
    b.inputs[0].default_value = (*col, 1)
    b.inputs[1].default_value = strength


def camera(loc, tgt, lens, fstop=None, focus=None, roll=0, sensor=36):
    c = bpy.data.cameras.new("相机")
    c.lens = lens
    c.sensor_width = sensor
    c.sensor_fit = "AUTO"
    c.clip_start = 0.01
    o = bpy.data.objects.new("相机", c)
    o.location = loc
    bpy.context.scene.collection.objects.link(o)
    look(o, tgt)
    if roll:
        o.rotation_euler.rotate_axis("Z", math.radians(roll))
    if fstop:
        c.dof.use_dof = True
        c.dof.aperture_fstop = fstop
        c.dof.focus_distance = (mathutils.Vector(focus if focus is not None else tgt) - o.location).length if not isinstance(focus, float) else focus
    bpy.context.scene.camera = o
    return o


def setup(w, h, spp, exposure=0.0, look_name="AgX - Medium High Contrast", bounces=8, denoise=True):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    c = sc.cycles
    c.device = "CPU"
    c.samples = spp
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.008
    c.use_denoising = denoise
    c.denoiser, c.denoising_input_passes, c.denoising_prefilter, c.denoising_quality = "OPENIMAGEDENOISE", "RGB_ALBEDO_NORMAL", "ACCURATE", "HIGH"
    c.max_bounces = bounces
    c.transparent_max_bounces = 24
    c.caustics_reflective = False
    c.caustics_refractive = False
    c.sample_clamp_indirect = 4.0
    c.sample_clamp_direct = 3.0                                                 # 压掉发丝上的白噪点
    c.use_light_tree = False
    sc.cycles_curves.shape = "RIBBONS"
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.film_transparent = False
    sc.view_settings.view_transform = "AgX"
    try:
        sc.view_settings.look = look_name
    except TypeError:
        pass
    sc.view_settings.exposure = exposure
    return sc


def keep_detail(hair=0.46, rest=0.22):
    """降噪会把发丝、毛孔抹糊：把降噪前的画面按比例混回去，头发多混、其余少混"""
    sc = bpy.context.scene
    vl = sc.view_layers[0]
    vl.cycles.denoising_store_passes = True
    vl.use_pass_object_index = True
    for o in sc.objects:
        o.pass_index = 1 if o.name.startswith(("头发", "碎发", "眉", "睫毛", "毛边")) else 0
    g = bpy.data.node_groups.new("留细节", "CompositorNodeTree")
    g.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    rl = g.nodes.new("CompositorNodeRLayers")
    idm = g.nodes.new("CompositorNodeIDMask")
    idm.inputs["Index"].default_value = 1
    idm.inputs["Anti-Alias"].default_value = True
    mr = g.nodes.new("ShaderNodeMapRange")
    mr.inputs[3].default_value, mr.inputs[4].default_value = rest, hair
    mx = g.nodes.new("ShaderNodeMix")
    mx.data_type = "RGBA"
    o = g.nodes.new("NodeGroupOutput")
    out = {s.identifier: s for s in rl.outputs} | {s.name: s for s in rl.outputs}
    g.links.new(out["Object Index"], idm.inputs[0])
    g.links.new(idm.outputs[0], mr.inputs[0])
    g.links.new(mr.outputs[0], mx.inputs[0])
    g.links.new(out["Image"], mx.inputs[6])
    g.links.new(out["Noisy Image"], mx.inputs[7])
    g.links.new(mx.outputs[2], o.inputs[0])
    sc.compositing_node_group = g
    sc.render.use_compositing = True
    sc.render.compositor_device = "CPU"                                        # 默认的 GPU 合成在没有显卡的机器上会直接崩


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
