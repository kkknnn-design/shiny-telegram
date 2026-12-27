"""漫画版第一步：从定稿的三维人物取出几何底稿（法线、位置、物体号、受光、遮蔽、成片明暗），线条全部由 manga.py 自己画。
用法: manga_pass.py 输出目录 方位角 仰角 目标x,y,z 画面宽m 宽px 高px"""
import os, sys, math, json, numpy as np, bpy, mathutils
import blib as B, shot_body, shot_head
import OpenEXR

def read(p):
    return {k: v.pixels for q in OpenEXR.File(p, separate_channels=True).parts for k, v in q.channels.items()}

def main(dst, az, el, tgt, width, W, H):
    os.makedirs(dst, exist_ok=True); os.environ['SMOOTH'] = '1'
    B.reset(); head = shot_body.load('full'); objs = [o for o in bpy.context.scene.objects if o.type in ('MESH', 'CURVES')]
    names = {}
    for i, o in enumerate(objs, 1): o.pass_index = i; names[i] = o.name
    a, e = math.radians(az), math.radians(el); D = 5.2; dr = np.array([math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)]); t = np.array(tgt)
    sc = B.setup(W, H, 24, bounces=3); cam = B.camera(tuple(t + D * dr), tuple(t), 36 * D / (width * max(1, H / W)))
    c = sc.camera; bpy.context.view_layer.update(); M = np.array(c.matrix_world.inverted()); P = np.array(c.calc_matrix_camera(bpy.context.evaluated_depsgraph_get(), x=W, y=H)); json.dump(dict(M=M.tolist(), P=P.tolist(), W=W, H=H, cam=list(c.matrix_world.translation), names=names), open(dst + '/cam.json', 'w'), ensure_ascii=False)
    vl = bpy.context.view_layer; vl.use_pass_normal = vl.use_pass_position = vl.use_pass_object_index = vl.use_pass_ambient_occlusion = True
    sc.render.image_settings.media_type = 'MULTI_LAYER_IMAGE'; sc.render.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; sc.render.image_settings.color_depth = '32'
    def shot(name):
        sc.render.filepath = dst + '/' + name + '.exr'; bpy.ops.render.render(write_still=True); d = read(dst + '/' + name + '.exr'); os.remove(dst + '/' + name + '.exr'); return d
    hair = [o for o in objs if o.type == 'CURVES' or o.name.startswith(('角膜', '泪线'))]
    for o in objs:
        if o.name.startswith(('暗雾', '雾数据')): o.hide_render = True
    pick = lambda d, *k: np.stack([d[[q for q in d if q.endswith(x)][0]] for x in k], -1).astype('f')
    # 1) 白模单灯：只看受光与投影，决定黑白分界
    for o in hair: o.hide_render = True
    white = B.NT('白'); w = white.done(white.principled(Base_Color=(.8, .8, .8), Roughness=1., Specular_IOR_Level=0.).outputs[0]); vl.material_override = w
    B.world((0, 0, 0)); key = B.area((-1.6, -1.35, 1.25), (0, 0, -.35), .10, 120); sc.cycles.use_adaptive_sampling = False; sc.cycles.use_denoising = False; sc.cycles.samples = 16; sc.cycles.max_bounces = 0
    d = shot('a')
    np.savez(dst + '/geo.npz', key=pick(d, 'Combined.R')[..., 0], n=pick(d, 'Normal.X', 'Normal.Y', 'Normal.Z'), p=pick(d, 'Position.X', 'Position.Y', 'Position.Z'), id=pick(d, 'Object Index.X')[..., 0], ao=pick(d, 'Ambient Occlusion.R')[..., 0])
    # 轮廓光单独一张
    key.hide_render = True; r1 = B.area((1.5, 1.1, .5), (0, 0, -.4), .12, 90); r2 = B.area((-1.4, 1.3, .3), (0, 0, -.5), .12, 60); d = shot('b'); np.save(dst + '/rim.npy', pick(d, 'Combined.R')[..., 0]); r1.hide_render = r2.hide_render = True
    # 2) 真实材质与成片灯光：明暗参考（皮带、靴子的反光）
    vl.material_override = None
    for o in hair: o.hide_render = False
    shot_body.rig(head, [o for o in objs if o not in head], 1.); shot_head.eyelight(mathutils.Vector(dr)); sc.cycles.samples = 40; sc.cycles.max_bounces = 4; sc.cycles.use_denoising = True
    d = shot('c'); np.save(dst + '/tone.npy', pick(d, 'Combined.R', 'Combined.G', 'Combined.B')); print('完成')

if __name__ == '__main__':
    v = sys.argv; main(v[1], float(v[2]), float(v[3]), [float(x) for x in v[4].split(',')], float(v[5]), int(v[6]), int(v[7]))
