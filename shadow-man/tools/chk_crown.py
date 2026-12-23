"""发旋附近的头发离头皮多高、弯得多厉害"""
import numpy as np,os
from headlib import Head
import locks
d=np.load(os.environ['OUT']+'/hair.npz'); P=d['hP']; hd=Head(); r=np.linalg.norm(P[:,0]-locks.WH,axis=1); s=r<30; Q=P[s]
h=hd.peval(Q.reshape(-1,3)).reshape(len(Q),-1); t=np.diff(Q,axis=1); t/=np.linalg.norm(t,axis=2,keepdims=True)
b=np.degrees(np.arccos(np.clip((t[:,1:]*t[:,:-1]).sum(2),-1,1))).sum(1)
print('发旋30mm内',s.sum(),'根 离头皮最高 中位/95%',np.percentile(h.max(1),[50,95]).round(1),' 总弯曲角 中位/95%',np.percentile(b,[50,95]).round(0),' 全头最高点 y',P[...,1].max().round(1))
