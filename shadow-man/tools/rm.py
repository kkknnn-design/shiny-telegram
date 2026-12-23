"""快速看形：直接光线步进 SDF，不走 Blender。rm.py out.png cx,cy half(mm) az:el,... size"""
import sys,os,numpy as np,time
from PIL import Image,ImageDraw,ImageFont
from headlib import Head
t=time.time(); hd=Head(); c=[float(x) for x in sys.argv[2].split(',')]; h=float(sys.argv[3]); n=int(sys.argv[5]); ims=[]
def nz(a): return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
for w in sys.argv[4].split(','):
    az,el=[np.radians(float(x)) for x in w.split(':')]; f=-np.array([np.sin(az)*np.cos(el),np.sin(el),np.cos(az)*np.cos(el)]); r=nz(np.cross(f,[0,1,0])); u=np.cross(r,f)
    g=(np.arange(n)+.5)/n*2-1; X,Y=np.meshgrid(g,-g); C=np.array([c[0],c[1],c[2] if len(c)>2 else 95.]); o=C+h*(X[...,None]*r+Y[...,None]*u)-f*60
    P,hit=hd.ray(o.reshape(-1,3),f,160,140,0.02); N=nz(hd.grad(P,0.35)); V=-f
    key,fill=nz(np.array([-.55,.62,.75])),nz(np.array([.8,.1,.6])); occ=np.ones(len(P))
    for s in (1.5,3.5,7.): occ*=np.clip(0.35+0.65*hd.eval(P+N*s)/s,0,1)**0.6
    sh=hd.ray(P+N*0.6,key,45,60,0.02)[1]; dk=np.clip((N@key+.15)/1.15,0,1)*(1-0.85*sh); H=nz(key+V)
    I=np.array([.80,.60,.50])*(dk[:,None]*1.05+0.22*np.clip(N@fill,0,1)[:,None]+0.13*occ[:,None])*(0.45+0.55*occ[:,None])+0.16*(np.clip(N@H,0,1)**28*(1-sh))[:,None]
    I=np.where(hit[:,None],np.clip(I,0,1)**(1/2.2),0.12); ims.append((I.reshape(n,n,3)*255).astype(np.uint8))
im=Image.fromarray(np.concatenate(ims,1)); ImageDraw.Draw(im).text((8,6),'只看形状 · 不是成品',fill=(230,230,230),font=ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',14)); im.save(sys.argv[1]); print(round(time.time()-t,1),'s')
