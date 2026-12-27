"""战斗服与马靴的材质：全黑，靠织法、厚薄、光泽和磨损区分。uvm = 布面坐标（毫米），织纹跟着布走。"""
import blib as B

def weave(t, uv, kind):
    """织纹高度 0..1 和它的凹凸深度（米）"""
    s = t.n('ShaderNodeSeparateXYZ'); t.link(uv, s.inputs[0]); u, v = s.outputs[0], s.outputs[1]
    M = t.math
    wob = M('ADD', M('MULTIPLY', t.noise(uv, .9, 2), .60), M('MULTIPLY', t.noise(uv, .11, 2), 1.1))                                   # 纱线粗细不匀
    tau = 6.2832
    def ridge(x, p): return M('ADD', M('MULTIPLY', M('SINE', M('MULTIPLY', M('ADD', x, wob), tau / p)), .5), .5)
    if kind == 'twill':                                                            # 粗斜纹：斜棱 + 棱上的纱节
        d = ridge(M('ADD', u, M('MULTIPLY', v, 1.7)), 1.45); k = ridge(M('SUBTRACT', u, v), .72)
        return M('ADD', M('MULTIPLY', d, .62), M('MULTIPLY', k, .38)), .00034
    if kind == 'rip':                                                              # 防撕裂格布：细平纹里每 7 mm 一道粗纱
        fine = M('MULTIPLY', ridge(u, 1.05), ridge(v, 1.05))
        def rib(x): return M('POWER', ridge(x, 7.0), 14)
        return M('ADD', M('MULTIPLY', fine, .45), M('MULTIPLY', M('MAXIMUM', rib(u), rib(v)), .55)), .00046
    if kind == 'cordura':                                                          # 方平组织的粗尼龙
        a = M('GREATER_THAN', M('MULTIPLY', M('SINE', M('MULTIPLY', u, tau / 3.4)), M('SINE', M('MULTIPLY', v, tau / 3.4))), 0)
        return M('ADD', M('MULTIPLY', a, ridge(u, .85)), M('MULTIPLY', M('SUBTRACT', 1., a), ridge(v, .85))), .00036
    if kind == 'web':                                                              # 织带横棱
        return M('MULTIPLY', ridge(v, 1.9), M('ADD', .7, M('MULTIPLY', ridge(u, 3.8), .3))), .00050
    return ridge(M('ADD', u, v), 1.), .0003

CLOTH = {   # 反照率、粗糙度、绒光、织法、磨白强度
    'shell': (.0078, .66, .07, 'twill', 1.0), 'pants': (.0070, .74, .06, 'rip', 1.15), 'panel': (.0052, .50, .04, 'cordura', .8),
    'lining': (.0045, .82, .05, 'twill', .3), 'trim': (.0050, .48, .04, 'cordura', .8), 'web': (.0085, .46, .05, 'web', .9)}
LEATHER = {  # 反照率、粗糙度、粒面尺度（每米）、皱纹强度
    'leather': (.0070, .34, 520, .8), 'hide': (.0088, .40, 430, 1.25), 'leather2': (.0060, .30, 480, 1.0), 'sole': (.0075, .46, 300, .5), 'heel': (.0085, .36, 260, .35)}
METAL = {'zip': (.079, .38, .72), 'steel': (.142, .31, .86), 'buckle': (.033, .40, .54), 'spur': (.105, .30, .92)}
MISC = {'thread': (.040, .56, .12, 2300), 'cord': (.018, .57, .08, 1850), 'rubber': (.008, .68, 0, 1020)}

def worn(t, o, amount, lo=.512, hi=.565, scale=26):
    """凸起处被磨：褶脊、缝口、棱边"""
    edge = t.n('ShaderNodeNewGeometry').outputs['Pointiness']
    return t.math('MULTIPLY', t.math('MULTIPLY', t.rng(edge, lo, hi), t.rng(t.noise(o, scale, 4, .65), .34, .66)), amount, clamp=True)

def dust(t, o, amount):
    """走远路沾的灰：离地越近越多，成片"""
    s = t.n('ShaderNodeSeparateXYZ'); t.link(o, s.inputs[0])
    return t.math('MULTIPLY', t.math('MULTIPLY', t.rng(s.outputs[2], -1.16, -1.64), t.rng(t.noise(o, 17, 5, .68), .40, .72)), amount, clamp=True)

def cloth(k):
    al, r, f, kind, w = CLOTH[k]
    t = B.NT(k); o = t.obj(); uv = t.attr('uvm', vec=True); h, depth = weave(t, uv, kind)
    big = t.noise(o, 9, 4, .6); nap = t.noise(o, 1500, 2, .6); we = worn(t, o, .75 * w)
    c = t.mix(t.rng(big, .3, .7), tuple(al * i for i in (.74, .76, .82)), tuple(al * i for i in (1.22, 1.24, 1.32)))
    c = t.mix(t.math('MULTIPLY', t.math('SUBTRACT', 1., h), .55), c, (al * .25, al * .25, al * .28))       # 纱缝里更黑
    c = t.mix(we, c, (.036, .0365, .039)); c = t.mix(dust(t, o, .5), c, (.040, .036, .031))
    b = t.principled(Base_Color=c, Roughness=t.math('ADD', t.rng(big, .25, .75, r + .07, r - .07), t.math('MULTIPLY', we, -.10)),
                     Sheen_Weight=f, Sheen_Roughness=.35, Sheen_Tint=(.50, .54, .62), Specular_IOR_Level=.46)
    # 穿出来的褶：两层尖棱（大褶 5 cm、碎褶 2 cm），只在一片一片的地方出现；再加布面细皱
    M = t.math
    def fold(sc, dist, w):
        a = t.n('ShaderNodeTexNoise'); t.link(t.obj((1, 1, .62)), a.inputs['Vector']); a.inputs['Scale'].default_value = sc; a.inputs['Detail'].default_value = 1.5; a.inputs['Roughness'].default_value = .5; a.inputs['Distortion'].default_value = dist
        return M('POWER', M('SUBTRACT', 1., M('MULTIPLY', M('ABSOLUTE', M('SUBTRACT', a.outputs[0], .5)), w), clamp=True), 2.2)
    where = t.rng(t.noise(o, 7, 2, .5), .36, .62)
    n = t.bump(M('MULTIPLY', fold(15, 1.1, 5.), where), .0060, .75)
    n = t.bump(M('MULTIPLY', fold(38, .8, 4.5), t.rng(t.noise(o, 11, 2, .5), .42, .62)), .0021, .7, n)
    n = t.bump(t.noise(o, 120, 4, .62), .0011, .6, n)
    t.link(t.bump(nap, .00012, .5, t.bump(h, depth, 1.0, n)), b.inputs['Normal'])
    return t.done(b.outputs[0])

def leather(k):
    """皮：圆鼓鼓的细粒面、折出来的长皱、划痕、发亮的老磨面和发灰的干面混在一起"""
    al, r, sc, wr = LEATHER[k]
    t = B.NT(k); o = t.obj(); M = t.math
    nz = t.n('ShaderNodeTexNoise'); t.link(o, nz.inputs['Vector']); nz.inputs['Scale'].default_value = 260; nz.inputs['Detail'].default_value = 2
    sv = t.n('ShaderNodeVectorMath', operation='SCALE'); t.link(nz.outputs[1], sv.inputs[0]); sv.inputs['Scale'].default_value = .0011
    wp = t.n('ShaderNodeVectorMath', operation='ADD'); t.link(o, wp.inputs[0]); t.link(sv.outputs[0], wp.inputs[1]); p = wp.outputs[0]
    cell = t.voro(p, sc * 2.7, 'SMOOTH_F1', 1., .35); cell2 = t.voro(p, sc * .8, 'SMOOTH_F1', 1., .5)
    big = t.noise(o, 13, 5, .65); mid = t.noise(o, 48, 4, .6); we = worn(t, o, .95, .512, .57, 40)
    cr = t.noise(t.obj((.5, .5, 3.2)), 24, 3, .6, .25); crease = M('SUBTRACT', 1., M('MULTIPLY', t.rng(M('ABSOLUTE', M('SUBTRACT', cr, .5)), .028, .0), t.rng(t.noise(o, 19, 2), .50, .66)))                # 折皱：细长的谷
    scr = t.rng(t.noise(t.obj((1, 1, .035)), 1100, 2, .55), .64, .74); scr = M('MULTIPLY', scr, t.rng(mid, .5, .62))
    c = t.mix(t.rng(big, .3, .7), (al * .6, al * .6, al * .64), (al * 1.45, al * 1.38, al * 1.36))
    c = t.mix(M('MULTIPLY', M('SUBTRACT', 1., crease), .5), c, (al * .35,) * 3)
    c = t.mix(we, c, (.050, .043, .037)); c = t.mix(M('MULTIPLY', scr, .5), c, (.045, .041, .038)); c = t.mix(dust(t, o, .75), c, (.055, .049, .042))
    rough = M('ADD', t.rng(M('ADD', M('MULTIPLY', big, .55), M('MULTIPLY', mid, .45)), .36, .62, r + .20, r - .03), M('ADD', M('MULTIPLY', we, .06), M('MULTIPLY', dust(t, o, .75), .3)), clamp=True)
    b = t.principled(Base_Color=c, Roughness=rough, Specular_IOR_Level=.48)
    n = t.bump(mid, .0016 * wr, .6)
    n = t.bump(crease, .0005 * wr, .8, n)
    n = t.bump(cell2, .00030, .5, n)
    t.link(t.bump(M('SUBTRACT', 1., cell), .00022, .62, t.bump(M('SUBTRACT', 1., scr), .00010, .6, n)), b.inputs['Normal'])
    return t.done(b.outputs[0])

def metal(k):
    al, r, m = METAL[k]
    t = B.NT(k); o = t.obj(); sm = t.obj((1, 1, .06)); a = t.noise(o, 60, 4, .62); scr = t.rng(t.noise(sm, 900, 2, .6), .56, .72)
    we = worn(t, o, .8, .52, .60, 60); tone = t.mix(t.rng(a, .3, .7), (al * .7,) * 3, (al * 1.15, al * 1.17, al * 1.22))
    c = t.mix(we, tone, (al * 2 + .08,) * 3)
    b = t.principled(Base_Color=c, Metallic=m, Roughness=t.math('ADD', t.rng(a, .25, .75, r + .13, r - .07), t.math('MULTIPLY', scr, .08)))
    t.link(t.bump(scr, .00004, .6, t.bump(a, .0003, .3)), b.inputs['Normal'])
    return t.done(b.outputs[0])

def misc(k):
    al, r, f, sc = MISC[k]
    t = B.NT(k); o = t.obj()
    b = t.principled(Base_Color=t.mix(t.rng(t.noise(o, 40, 3), .3, .7), (al * .7,) * 3, (al * 1.2, al * 1.22, al * 1.3)), Roughness=r, Sheen_Weight=f, Sheen_Tint=(.5, .54, .62))
    t.link(t.bump(t.noise(o, sc, 2, .58), .0004, .6), b.inputs['Normal'])
    return t.done(b.outputs[0])

def make(k):
    return (cloth if k in CLOTH else leather if k in LEATHER else metal if k in METAL else misc)(k)
