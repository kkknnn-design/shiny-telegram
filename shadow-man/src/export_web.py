"""把整个人物导出给网页查看器：Cycles 把光影（含皮肤透光）烘到顶点，再存成中间文件，由 web/pack.mjs 减面、压缩。
用法: export_web.py 输出目录 [采样数]"""
import os, sys, json, time, math
import numpy as np, bpy, mathutils
from mathutils.bvhtree import BVHTree
import blib as B, shot_body, shot_head

OUT = os.environ['OUT']
# 名字 -> (着色类, 保留面数比例)；类对应网页里的材质
KIND = {'头': ('skin', .34), 'forearm': ('skin', .22), 'hand': ('skin', .30), 'lefthand': ('skin', .30), '眼L': ('eye', .10), '眼R': ('eye', .10), '角膜L': ('cornea', .06), '角膜R': ('cornea', .06),
        '泪线L': ('wet', .5), '泪线R': ('wet', .5)}
CLOTH = {'shell': 'twill', 'pants': 'rip', 'panel': 'cordura', 'trim': 'cordura', 'lining': 'cordura', 'web': 'web', 'leather': 'leather', 'hide': 'leather', 'leather2': 'leather', 'sole': 'leather',
         'heel': 'leather', 'zip': 'metal', 'steel': 'metal', 'buckle': 'metal', 'spur': 'metal', 'thread': 'thread', 'cord': 'thread', 'nail': 'dark', 'nailtip': 'dark', 'cuticle': 'dark'}
KEEP = {'thread': .30, 'cord': .5, 'trim': .55, 'hide': .55, 'leather': .6, 'leather2': .6, 'zip': .6}

def arrays(o):
    """带修改器求值后的三角网：每个（顶点, uv）组合一个顶点"""
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    o.modifiers.clear(); o.data = me
    n = len(me.vertices); v = np.empty(n * 3, 'f'); me.vertices.foreach_get('co', v); nr = np.empty(n * 3, 'f'); me.vertices.foreach_get('normal', nr)
    me.calc_loop_triangles(); T = len(me.loop_triangles); lt = np.empty(T * 3, 'i'); me.loop_triangles.foreach_get('loops', lt)
    lv = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', lv)
    A = {}
    for a in me.attributes:
        if a.name in ('uvm', 'uvd', 'rough', 'oil', 'pore', 'k', 'gold'):
            w = {'FLOAT': 1, 'FLOAT2': 2, 'FLOAT_VECTOR': 3}.get(a.data_type)
            if w: x = np.empty(len(a.data) * w, 'f'); a.data.foreach_get('value' if w == 1 else 'vector', x); A[a.name] = (a.domain, x.reshape(-1, w))
    return v.reshape(-1, 3), nr.reshape(-1, 3), lt, lv, A

def bake(o, spp):
    me = o.data; c = me.color_attributes.new('烘', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = c; me.color_attributes.render_color_index = me.color_attributes.find(c.name)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    sc = bpy.context.scene; sc.cycles.samples = spp; sc.cycles.use_adaptive_sampling = False; sc.cycles.use_denoising = False
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT', 'COLOR'}, target='VERTEX_COLORS')
    x = np.empty(len(me.vertices) * 4, 'f'); me.color_attributes['烘'].data.foreach_get('color', x); return x.reshape(-1, 4)[:, :3].copy()

def macro_normals(o):
    """把材质里的大褶、碎褶（织纹除外）连同法线一起烘下来"""
    off = []
    for m in o.data.materials:
        for x in m.node_tree.nodes:
            if x.bl_idname == 'ShaderNodeBump' and x.inputs['Distance'].default_value < .0010: off.append((x, x.inputs['Strength'].default_value)); x.inputs['Strength'].default_value = 0
    sc = bpy.context.scene; sc.cycles.samples = 4
    bpy.ops.object.bake(type='NORMAL', normal_space='OBJECT', target='VERTEX_COLORS')
    for x, v in off: x.inputs['Strength'].default_value = v
    me = o.data; x = np.empty(len(me.vertices) * 4, 'f'); me.color_attributes['烘'].data.foreach_get('color', x); n = x.reshape(-1, 4)[:, :3] * 2 - 1
    return n

def smooth(c, e, n, k):
    d = np.bincount(e.ravel(), minlength=n)[:, None] + 1.
    for _ in range(k):
        s = c.copy()
        for j in range(3): s[:, j] += np.bincount(e[:, 0], c[e[:, 1], j], n) + np.bincount(e[:, 1], c[e[:, 0], j], n)
        c = s / d
    return c

def main(dst, spp=48):
    os.makedirs(dst, exist_ok=True); t0 = time.time(); os.environ['SMOOTH'] = '1'
    B.reset(); head = shot_body.load('full'); shot_body.rig(head, [o for o in bpy.context.scene.objects if o not in head and o.type != 'LIGHT'], 1.)
    B.setup(64, 64, spp, bounces=5)
    # 眼神光、发光灯跟着镜头走，网页里另算，烘焙时关掉
    lights = [o for o in bpy.context.scene.objects if o.type == 'LIGHT']; small = [o for o in lights if o.data.size < .36 and o.data.energy < 10]
    for o in small: o.hide_render = True
    # 地面：只要人脚下的影子
    fl = bpy.data.objects.get('台面'); fl.hide_render = True
    r = np.concatenate([np.linspace(0, .9, 70), np.linspace(.93, 3.2, 26)]) * 1000; a = np.linspace(0, 2 * np.pi, 120, endpoint=False); P = np.stack([(r[:, None] * np.cos(a)), np.full((96, 120), -1668.), (r[:, None] * np.sin(a))], -1).reshape(-1, 3)
    i = np.arange(96 * 120).reshape(96, 120); q = np.stack([i[:-1], np.roll(i[:-1], -1, 1), np.roll(i[1:], -1, 1), i[1:]], -1).reshape(-1, 4)
    t = B.NT('网页地面'); g = B.mesh('网页地面', P, q, t.done(t.principled(Base_Color=(.058, .065, .079), Roughness=.9).outputs[0])); bpy.data.collections['身'].objects.link(g)
    meta = {'mesh': [], 'hair': []}; tris = []; raw = open(dst + '/raw.bin', 'wb')
    def put(x):
        x = np.ascontiguousarray(x); p = raw.tell(); raw.write(x.tobytes()); return [p, x.nbytes]
    M = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name not in ('背景', '台面') and not o.hide_render]
    for o in M:
        nm = o.name.split('.')[0]; k = nm.split()[-1]
        if nm in KIND: kind, keep = KIND[nm]
        elif nm.startswith('枪'): kind, keep = 'gun', .45
        elif nm in ('黑暗核', '影子池', '黑雾'): kind, keep = 'void', .5
        elif nm.startswith('披风'): kind, keep = 'cape', .8
        elif nm == '网页地面': kind, keep = 'floor', 1
        elif k in CLOTH: kind, keep = CLOTH[k], KEEP.get(k, .75)
        else: print('跳过', o.name); continue
        v, n, lt, lv, A = arrays(o); c = np.zeros((len(v), 3), 'f')
        if kind not in ('void', 'cornea', 'wet', 'metal', 'dark'): c = bake(o, spp * (2 if kind in ('skin', 'eye', 'floor') else 1))
        e = np.stack([lv[lt].reshape(-1, 3)[:, [0, 1, 2]].ravel(), lv[lt].reshape(-1, 3)[:, [1, 2, 0]].ravel()], 1)
        c = np.nan_to_num(smooth(c, e, len(v), {'skin': 1, 'eye': 0, 'floor': 2}.get(kind, 3)))
        f = lv[lt].reshape(-1, 3)
        if kind != 'floor': tris.append((v, f))
        if kind in ('twill', 'rip', 'cordura', 'leather', 'cape'):
            b = macro_normals(o); g = (b * n).sum(1) > .2; b[~g] = n[~g]; b = smooth(b, e, len(v), 1); n = b / np.maximum(np.linalg.norm(b, axis=1), 1e-6)[:, None]
        # uv：织物按角点，皮肤按顶点
        u = A.get('uvm') or A.get('uvd'); w = np.zeros((len(lv), 2), 'f')
        if u is not None: w = u[1][:, :2] if u[0] == 'CORNER' else u[1][lv][:, :2]
        key = np.column_stack([lv.astype('f8'), np.round(w * 64)]); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); vi = lv[first]
        s = lambda name, d: (A[name][1][:, 0] if name in A and A[name][0] == 'POINT' else np.full(len(v), d, 'f'))
        ex = np.column_stack([s('rough', .5), s('oil', 0) if kind != 'gun' else s('k', 0), s('pore', 0) if kind != 'eye' else np.clip((s('gold', -1.1) + 1.1) / 1.3, 0, 1.9)]).astype('f')
        meta['mesh'].append(dict(name=o.name, mat=k, kind=kind, keep=keep, nv=len(vi), nt=len(f), v=put(v[vi].astype('f')), n=put(n[vi].astype('f')), c=put(c[vi].astype('f')), u=put(w[first].astype('f')), x=put(ex[vi]), i=put(inv.ravel()[lt].astype('I'))))
        print(o.name, kind, len(vi), len(f), 'c', c.mean(0).round(4), round(time.time() - t0, 1), flush=True)
    # 主要灯光对每个顶点的可见度在减面后算；这里存灯和遮挡体
    def lamp(o): m = o.matrix_world; return dict(p=list(m.translation), d=list(m.to_quaternion() @ mathutils.Vector((0, 0, -1))), e=o.data.energy, s=o.data.size, c=list(o.data.color))
    big = [o for o in lights if o not in small]
    meta['body'] = [lamp(o) for o in big if o.light_linking.receiver_collection.name.startswith('身')]; meta['head'] = [lamp(o) for o in big if o.light_linking.receiver_collection.name.startswith('头')]
    from eyes import COR_R, COR_C
    from headlib import EYE
    meta['eyes'] = {}
    for x in 'LR':
        o = bpy.data.objects['角膜' + x]; E = np.array([EYE[0] * (1 if x == 'L' else -1), -EYE[2], EYE[1] + o['lift']]) * .001; a = np.array(o.data.vertices[0].co) - E; a /= np.linalg.norm(a); meta['eyes'][x] = dict(c=(E + a * COR_C * .001).tolist(), a=a.tolist(), r=float(COR_R))
    off = np.cumsum([0] + [len(v) for v, _ in tris]); np.savez(dst + '/occ.npz', v=np.concatenate([v for v, _ in tris]), f=np.concatenate([f + o for (_, f), o in zip(tris, off)]))
    raw.close(); json.dump(meta, open(dst + '/raw.json', 'w'), ensure_ascii=False); print('完成', round(time.time() - t0, 1))

if __name__ == '__main__':
    main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 48)
