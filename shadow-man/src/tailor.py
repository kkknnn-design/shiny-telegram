"""裁片、缝边和五金共用的参数曲面工具。长度用毫米，环向从正前往角色左侧。"""
import os, ctypes
import numpy as np
from numpy import sin, cos, pi, exp, linspace as L
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.ndimage import gaussian_filter, map_coordinates
import headlib, sculpt

OUT = os.environ['OUT']
parts = {}
X,Y,Z = np.eye(3)
def vec(*a): return np.stack(np.broadcast_arrays(*a),-1)
def norm(a): return np.linalg.norm(a,axis=-1)
def unit(a): return a / np.maximum(norm(a)[...,None],1.e-8)
def mul(a,b): return a*np.asarray(b)[...,None]
def g(a): return exp(-a*a)
def ss(a,b,x):
    t=np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)
def interp(t,table):
    x,*v=np.array(table).T
    return PchipInterpolator(x,np.array(v).T)(t)
def curve(p,n):
    return CubicSpline(L(0,1,len(p)),p)(L(0,1,n))
def normal(v,loop=False):
    u=np.roll(v,-1,1)-np.roll(v,1,1) if loop else np.gradient(v,axis=1)
    return unit(np.cross(np.gradient(v,axis=0),u))
def add(mat,v,q):
    parts.setdefault(mat,[]).append((v.reshape(-1,3),q.reshape(-1,4)))
def grid(mat,v,loop=False,flip=False):
    i=np.arange(v.size//3).reshape(v.shape[:2])
    if loop:i=np.c_[i,i[:,0]]
    q=np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,1:]],-1)
    add(mat,v,q[...,::-1] if flip else q)
    return v
def save(name):
    data={}
    for k,meshes in parts.items():
        v,q=zip(*meshes)
        data[k+'_v']=np.concatenate(v).astype('f')
        data[k+'_q']=np.concatenate([a+b for a,b in zip(q,np.cumsum([0]+list(map(len,v))))]).astype('i')
    np.savez(f'{OUT}/{name}.npz',**data)
    parts.clear()
def tube(mat,p,r,m=8):
    p=np.asarray(p); t=unit(np.gradient(p,axis=0))
    # 最小扭转标架
    a=unit(np.cross(t[0],np.eye(3)[np.argmin(abs(t[0]))]))
    c=np.cross(t[:-1],t[1:])
    K=np.stack([np.cross(c,e) for e in np.eye(3)],-1)
    R=np.eye(3)+K+K@K/np.maximum(.01,1+(t[1:]*t[:-1]).sum(1))[:,None,None]
    u=np.empty_like(t); u[0]=a
    for i,b in enumerate(R):u[i+1]=b@u[i]
    v=np.cross(t,u)
    w=L(0,2*pi,m,endpoint=False)[None,:,None]
    return grid(mat,p[:,None]+np.asarray(r).reshape(-1,1,1)*(u[:,None]*cos(w)+v[:,None]*sin(w)),True,True)
def stitch(p,r=.38,step=4.6,mat='thread'):
    d=np.r_[0,np.cumsum(norm(np.diff(p,axis=0)))]
    n=int(d[-1]/step)
    if not n:return
    t=(np.arange(n)[:,None]+[0,.14,.61,.77])*d[-1]/n
    c=np.array([np.interp(t,d,a) for a in p.T]).transpose(1,2,0)
    u=unit(c[:,3]-c[:,0])
    a=unit(np.cross(u,np.eye(3)[np.argmin(abs(u),axis=1)]))
    b=np.cross(u,a)
    w=L(0,2*pi,5,endpoint=False)[None,None,:,None]
    v=c[:,:,None]+r*np.array([.15,1,1,.15])[None,:,None,None]*(a[:,None,None]*cos(w)+b[:,None,None]*sin(w))
    i=np.arange(v.size//3).reshape(*v.shape[:-1])
    j=np.roll(i,-1,2)
    add(mat,v,np.stack([j[:,:-1],j[:,1:],i[:,1:],i[:,:-1]],-1))
def patch(mat,p,n,th=2.5,edge=.75,sew=True,loop=False):
    # 带材两侧卷圆；里层压进底布
    v=p+mul(n,th)
    w=np.concatenate([p[:,:1]-n[:,:1]*.55,p[:,:1]+n[:,:1]*(th*.62),v,p[:,-1:]+n[:,-1:]*(th*.62),p[:,-1:]-n[:,-1:]*.55],1)
    grid(mat,w)
    for i,j in [(0,1),(-1,-2)]:
        if edge:tube(mat,v[:,i]-.35*n[:,i],edge)
        if sew:stitch(v[:,i]+unit(v[:,j]-v[:,i])*2.6+.12*n[:,i])
    if not loop:
        for i in (0,-1):grid(mat,np.stack([p[i]-n[i],v[i]]))
    return v
def oval(mat,o,u,v,a,b,r,m=28):
    t=L(0,2*pi,m+1)
    tube(mat,o+mul(u,a*cos(t))+mul(v,b*sin(t)),r,10)
def box(mat,o,u,v,size,bevel=1):
    # 圆角矩形挤出
    a,b,h=np.asarray(size)*.5
    n=np.cross(u,v)
    k=min(a*.85,b*.85,h*.82,bevel); t=L(0,2*pi,25)
    x=cos(t); y=sin(t)
    rows=[]
    for z,r in [(-h,.001),(-h,.25),(-h+k,1),(h-k,1),(h,.25),(h,.001)]:
        rows.append(o+z*n+mul(u,(a-k)*np.sign(x+1.e-8)+k*r*x)+mul(v,(b-k)*np.sign(y+1.e-8)+k*r*y))
    rows=np.array(rows)
    rows[[0,-1]]=o+np.array([-h,h])[:,None,None]*n+.0001*(rows[[0,-1]]-o)
    grid(mat,rows,False,True)
def frame(o,u,v,a,b,r=2,mat='steel'):
    # 扣框
    p=[]
    for k in range(4):
        t=L(k*pi/2,(k+1)*pi/2,7)
        p.extend(o+mul(u,(a/2-r*1.6)*np.sign(cos(t.mean()))+1.6*r*cos(t))+mul(v,(b/2-r*1.6)*np.sign(sin(t.mean()))+1.6*r*sin(t)))
    tube(mat,p+[p[0]],r,10)

class Panel:
    def __init__(self,v,t,sign=1):
        self.t=t; self.sign=sign
        self.v=v; self.n=sign*normal(v,True)
    def solve(self,ease,bias,gap,hold=0,stiff=.48,frames=94,shear=0):
        v=self.v
        seed=headlib.fbm((v@np.array([[.012,.015,0],[0,.053,0],[0,.013,.013]])).reshape(-1,3),2,47).reshape(v.shape[:2])*8
        warp=headlib.noise(v.reshape(-1,3)/62,51).reshape(seed.shape)
        fields=vec(ease*(1+.54*warp),bias*(1-.27*warp),gap,hold,seed,shear+.21*warp)
        b=np.ascontiguousarray(np.concatenate([v,self.n,fields],2),np.float32)
        p=np.empty(v.shape,np.float32)
        s=sculpt.load('drape')
        s.lib.drape(*p.shape[:2],s._fp(b),s._fp(p),frames,ctypes.c_float(stiff))
        self.v=gaussian_filter(p,(.51,.51,0),mode=('nearest','wrap','nearest')).astype(float)
        self.n=self.sign*normal(self.v,True)
        return self
    def show(self,mat):
        grid(mat,self.v,True,self.sign<0)
    def at(self,t,a,d=0):
        t,a=np.broadcast_arrays(t,a)
        uv=np.stack([np.interp(t.ravel(),self.t,np.arange(len(self.t))),a.ravel()*self.v.shape[1]/(2*pi)])
        def sample(p):
            return np.stack([map_coordinates(x,uv,order=1,mode='grid-wrap') for x in p.transpose(2,0,1)],-1).reshape(t.shape+(3,))
        n=unit(sample(self.n))
        return sample(self.v)+mul(n,d),n
    def band(self,mat,t,a,d=0,**kw):return patch(mat,*self.at(t,a,d),**kw)
    def seam(self,t,a,r=1):
        p,n=self.at(t,a,.15)
        tube('trim',p,r)
        stitch(p+unit(np.cross(n,np.gradient(p,axis=0)))*2.6)
def rings(a):
    return L(0,2*pi,a,endpoint=False)[None,:]
