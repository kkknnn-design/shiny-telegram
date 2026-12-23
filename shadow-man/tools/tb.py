import sculpt,time,os,numpy as np,sys
t=time.time()
for part,h in ((0,6.0),):
    s=sculpt.load('body',(f'PART={part}',)); v,n,q=s.mesh((-420,-1672,-260),(420,-110,300),h,2); np.savez(os.environ['OUT']+f'/b{part}.npz',v=v,q=q); print(part,len(v),round(time.time()-t,1))
