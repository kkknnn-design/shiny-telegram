"""各区胡须的视觉密度：每平方毫米皮肤上的毛长×粗细，看是否均匀"""
import numpy as np,os
from headlib import Head
O=os.environ['OUT']; d=np.load(O+'/hair.npz'); m=np.load(O+'/head.npz'); P=d['sP']; R=d['sR']; v,q=m['v'],m['q']; hd=Head()
c=v[q].mean(1); ar=.5*np.linalg.norm(np.cross(v[q[:,2]]-v[q[:,0]],v[q[:,3]]-v[q[:,1]]),axis=1); ar=ar*(m['n'][q[:,0]][:,2]>0.3)
L=np.linalg.norm(np.diff(P,axis=1),axis=2).sum(1); ink=L*R.mean(1)*2; r=P[:,0]
Z={'上唇(离唇3-8)':(5,20,-58,-52),'嘴角外':(28,36,-76,-62),'下唇正下':(0,14,-90,-83),'唇下两侧':(14,24,-90,-80),'下巴':(0,16,-106,-96),'下颌':(34,44,-90,-78)}
for k,(x0,x1,y0,y1) in Z.items():
    f=lambda p:(np.abs(p[:,0])>=x0)&(np.abs(p[:,0])<x1)&(p[:,1]>=y0)&(p[:,1]<y1)&(p[:,2]>30); A=ar[f(c)].sum(); s=f(r); print(k,'根/mm²',round(s.sum()/A,2),' 平均长',round(float(L[s].mean()),2),' 覆盖率',round(float(ink[s].sum()/A),3))
