"""把 Blender 的 AgX（中高对比）色调做成 48^3 查找表，网页里直接用，颜色和成片一致。用法: web_lut.py 目录"""
import sys, bpy, numpy as np
from PIL import Image
N = 48; D = sys.argv[1]
e = 2. ** (np.linspace(0, 1, N) * 18 - 14); b, g, r = np.meshgrid(e, e, e, indexing='ij')
px = np.stack([r, g, b, np.ones_like(r)], -1).transpose(1, 0, 2, 3).reshape(N, N * N, 4)[::-1]      # 横排 N 块：块号=蓝，块内横=红、竖=绿
im = bpy.data.images.new('lut', N * N, N, float_buffer=True, is_data=False); im.colorspace_settings.name = 'Linear Rec.709'; im.pixels.foreach_set(px.astype('f').ravel()); im.update()
s = bpy.context.scene; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGB'
im.save_render(D + '/lut.png', scene=s); a = np.asarray(Image.open(D + '/lut.png').convert('RGB')); print(a.shape, a[0, 0], a[-1, -1], a[24, 24 * N + 24])
