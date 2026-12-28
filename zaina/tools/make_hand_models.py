"""data/lines.onnx（找出每一行字在哪）和 data/zh.onnx（读中文、英文，手写也行）的来历：
PaddleOCR 的 PP-OCRv5 mobile det、PP-OCRv4 mobile rec（Apache 2.0），由 cnstd / rapidocr 两个包带来的 ONNX 版。
这里只做两件事：权重存成半精度（用时转回单精度），zh 的输出改成每一步最可能的字和把握。
平时用不着：python -X utf8 zaina/tools/make_hand_models.py <det.onnx> <rec.onnx>"""
import sys, onnx, numpy as np
from pathlib import Path
from onnx import numpy_helper as nh, helper, TensorProto as T
DATA = Path(__file__).parent.parent / 'data'

def half(m):
    init, casts = [], []
    for t in m.graph.initializer:
        a = nh.to_array(t)
        if a.dtype == np.float32 and a.size > 256: init.append(nh.from_array(a.astype(np.float16), t.name + '_h')); casts.append(helper.make_node('Cast', [t.name + '_h'], [t.name], to=T.FLOAT))
        else: init.append(t)
    for n in m.graph.node:   # Paddle 导出的权重有时放在 Constant 里
        if n.op_type == 'Constant' and n.attribute[0].name == 'value':
            a = nh.to_array(n.attribute[0].t)
            if a.dtype == np.float32 and a.size > 256: init.append(nh.from_array(a.astype(np.float16), n.output[0] + '_h')); casts.append(helper.make_node('Cast', [n.output[0] + '_h'], [n.output[0]], to=T.FLOAT)); continue
        casts.append(n)
    del m.graph.initializer[:]; m.graph.initializer.extend(init); del m.graph.node[:]; m.graph.node.extend(casts)
    names = {i.name for i in m.graph.initializer}; keep = [i for i in m.graph.input if i.name not in names]; del m.graph.input[:]; m.graph.input.extend(keep); m.ir_version = 7; return m
def rename(m, old, new):
    for n in m.graph.node:
        n.input[:] = [new if x == old else x for x in n.input]; n.output[:] = [new if x == old else x for x in n.output]
def shape(v, dims):
    v.type.tensor_type.shape.ClearField('dim')
    for d in dims: x = v.type.tensor_type.shape.dim.add(); (setattr(x, 'dim_param', d) if isinstance(d, str) else setattr(x, 'dim_value', d))

d = onnx.load(sys.argv[1]); i, o = d.graph.input[0], d.graph.output[0]; rename(d, i.name, 'x'); i.name = 'x'; shape(i, [1, 3, 'h', 'w']); rename(d, o.name, 'y'); o.name = 'y'; shape(o, [1, 1, 'h', 'w'])
del d.graph.value_info[:]; onnx.save(half(d), DATA / 'lines.onnx')
r = onnx.load(sys.argv[2]); keys = next(p.value for p in r.metadata_props if p.key == 'character').split('\n'); i, o = r.graph.input[0], r.graph.output[0]; rename(r, i.name, 'x'); i.name = 'x'; shape(i, [1, 3, 48, 'w'])
r.graph.node.extend([helper.make_node('ArgMax', [o.name], ['k'], axis=2, keepdims=0), helper.make_node('ReduceMax', [o.name], ['p'], axes=[2], keepdims=0)])
del r.graph.output[:]; r.graph.output.extend([helper.make_tensor_value_info('k', T.INT64, [1, 't']), helper.make_tensor_value_info('p', T.FLOAT, [1, 't'])]); del r.graph.value_info[:]; onnx.save(half(r), DATA / 'zh.onnx')
(DATA / 'zh.chars.txt').write_text(''.join(k if len(k) == 1 and ord(k) < 65536 else '□' for k in keys) + ' ', 'utf8')
for f in ('lines.onnx', 'zh.onnx', 'zh.chars.txt'): print(f, round((DATA / f).stat().st_size / 1e6, 2), 'MB')
