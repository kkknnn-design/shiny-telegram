"""全身粗看：rb.py out.png 网格npz... 视角"""
import sys,os,numpy as np,bpy
import blib as B
out,views,files=sys.argv[1],sys.argv[2],sys.argv[3:]
B.reset(); m=B.simple('灰',Base_Color=(.32,.32,.33),Roughness=.62)
for f in files:
    d=np.load(f); B.mesh(os.path.basename(f),d['v'],d['q'],m)
B.world((.16,.17,.18),1.0); B.area((-2.2,-3,1.2),(0,0,-.8),1.6,260); B.area((2.4,2.0,.8),(0,0,-.8),1.2,200,(.85,.92,1)); B.area((2.5,-2.2,0),(0,0,-.8),2,60)
bpy.ops.mesh.primitive_plane_add(size=14,location=(0,0,-1.668)); bpy.context.object.data.materials.append(m)
from PIL import Image; ims=[]
for i,w in enumerate(views.split(',')):
    az,el=[np.radians(float(x)) for x in w.split(':')]; c=np.array([0,0,-.78]); D=7.5
    dr=np.array([np.sin(az)*np.cos(el),-np.cos(az)*np.cos(el),np.sin(el)]); B.camera(tuple(c+dr*D),tuple(c),36*D/2.05); B.setup(330,700,8); p=f'{out}.{i}.png'; B.render(p); ims.append(np.array(Image.open(p).convert('RGB'))); os.remove(p)
Image.fromarray(np.concatenate(ims,1)).save(out)
