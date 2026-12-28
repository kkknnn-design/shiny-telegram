"""data/ru.onnx 的来历：EasyOCR 的 cyrillic_g2.pth（Apache 2.0，JaidedAI）转成 Windows 自带 WinML 能跑的格式。
平时用不着；换模型时才跑：python -X utf8 zaina/tools/make_ru_model.py（要 torch、onnx、easyocr，和 ~/.EasyOCR/model/cyrillic_g2.pth）
输入 x：1×1×64×W 灰度，(v/255-0.5)/0.5。输出 k：每一步最可能的字的序号（0 是空），p：它的把握。权重存成半精度，用时转回单精度。"""
import os, sys, tempfile, torch, numpy as np, onnx
from pathlib import Path
from onnx import numpy_helper as nh, helper, TensorProto
from easyocr.config import recognition_models as rm
from easyocr.model.vgg_model import Model

DATA = Path(__file__).parent.parent / 'data'
chars = rm['gen2']['cyrillic_g2']['characters']
m = Model(1, 256, 256, len(chars) + 1)
sd = torch.load(os.path.expanduser('~/.EasyOCR/model/cyrillic_g2.pth'), map_location='cpu', weights_only=True)
m.load_state_dict({k.replace('module.', ''): v for k, v in sd.items()}); m.eval()

class Net(torch.nn.Module):
    def __init__(s, m): super().__init__(); s.m = m
    def forward(s, x):
        f = s.m.FeatureExtraction(x).mean(2).permute(0, 2, 1)
        y = torch.softmax(s.m.Prediction(s.m.SequenceModeling(f)), 2)[0]
        return y.argmax(1), y.amax(1)

f = os.path.join(tempfile.mkdtemp(), 'f32.onnx')
torch.onnx.export(Net(m), (torch.randn(1, 1, 64, 400),), f, input_names=['x'], output_names=['k', 'p'],
                  dynamic_axes={'x': {3: 'w'}, 'k': {0: 't'}, 'p': {0: 't'}}, opset_version=13, dynamo=False)
g = onnx.load(f); init, casts = [], []
for t in g.graph.initializer:
    a = nh.to_array(t)
    if a.dtype == np.float32 and a.size > 1000:
        init.append(nh.from_array(a.astype(np.float16), t.name + '_h')); casts.append(helper.make_node('Cast', [t.name + '_h'], [t.name], to=TensorProto.FLOAT))
    else: init.append(t)
nodes = casts + list(g.graph.node)
del g.graph.initializer[:]; g.graph.initializer.extend(init); del g.graph.node[:]; g.graph.node.extend(nodes); g.ir_version = 7
onnx.checker.check_model(g); onnx.save(g, DATA / 'ru.onnx'); (DATA / 'ru.chars.txt').write_text(chars, 'utf8')
print(DATA / 'ru.onnx', round(os.path.getsize(DATA / 'ru.onnx') / 1e6, 1), 'MB')
