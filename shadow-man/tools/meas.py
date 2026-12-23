import numpy as np,os
v=np.load(os.environ['OUT']+'/head.npz')['v']
f=lambda y:round(float(v[(np.abs(v[:,1]-y)<0.7)&(np.abs(v[:,0])<1.2),2].max()),1)
ys=(17,8,4,-5,-10,-18,-26,-32,-36,-44,-48,-55,-60,-65,-69,-74,-78,-82,-85,-90,-95,-100,-104,-108)
P={y:f(y) for y in ys}; print('中线',P)
m=(np.abs(v[:,0])<1.5)&(v[:,2]>74); bot=v[m,1].min(); print('下巴最低',round(float(bot),1))
tip=max((P[y],y) for y in P if -46<y<-30); chin=max((P[y],y) for y in P if y<-88)
for n,y in (('上唇',-65),('下唇',-74)): print(n,'在鼻尖-下巴连线后',round(tip[0]+(chin[0]-tip[0])*((tip[1]-y)/(tip[1]-chin[1]))-P[y],1),'mm')
print('下巴相对下唇',round(chin[0]-P[-74],1),'mm；相对眉间垂线',round(chin[0]-P[17],1))
print('半宽',{y:round(float(np.abs(v[(np.abs(v[:,1]-y)<0.6)&(np.abs(v[:,0])<72)&(v[:,2]>12),0]).max()),1) for y in (17,-12,-25,-40,-55,-69,-80,-90,-100,-108)})
