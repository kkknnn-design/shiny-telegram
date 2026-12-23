import numpy as np,os
d=np.load(os.environ['OUT']+'/hair.npz'); P=d['hP'].astype(float)
T=np.diff(P,axis=1); L=np.linalg.norm(T,axis=2); T/=np.maximum(L,1e-9)[...,None]
turn=np.degrees(np.arccos(np.clip((T[:,:-4]*T[:,4:]).sum(-1),-1,1))); mx=turn.max(1)
print('长度中位',np.median(L.sum(1)).round(1),'转角>90° 的发丝',(mx>90).mean().round(4),'>60°',(mx>60).mean().round(4))
r=P[:,0]; b=mx>90
H,ex,ez=np.histogram2d(r[b,0],r[b,2],bins=[np.arange(-80,81,20),np.arange(-100,101,25)]); print('急弯发丝根部分布 (行 x, 列 z)'); print(H.astype(int))
top=P[...,1].max(1); m=top>np.percentile(top,99.0); print('最高 1% 的根部 x,z 中位',np.median(r[m,0]).round(1),np.median(r[m,2]).round(1),'高度',np.percentile(P[...,1],[99.9,100]).round(1))
i=P[...,1].reshape(len(P),-1).argmax(1); print('最高点出现在发丝的哪一段(中位)',np.median(i[m]))
e=P[m,-1]; print('这些发丝末端 y 中位',np.median(e[:,1]).round(1), '末端 z',np.median(e[:,2]).round(1))
