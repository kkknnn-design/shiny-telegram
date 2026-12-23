"""胡须有多少埋在皮肤下面：按高度分段"""
import numpy as np,os
from headlib import Head
d=np.load(os.environ['OUT']+'/hair.npz'); P=d['sP']; hd=Head(); r=P[:,0]; e=hd.eval(P[:,1:].reshape(-1,3)).reshape(len(P),-1)
b=(e<0.0).mean(1); s=np.abs(r[:,0])<14
for y in range(-78,-112,-4):
    k=s&(r[:,1]<=y)&(r[:,1]>y-4)&(r[:,2]>60); print(f'y {y}..{y-4}  根数 {k.sum():5d}  埋在皮下的比例 {b[k].mean():.2f}')
print('整片胡子埋住比例',round(float(b.mean()),3))
