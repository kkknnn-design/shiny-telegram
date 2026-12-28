"""Indexed, individually closed tailoring panels. Units are metres."""
import os
for v in ('OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','OMP_NUM_THREADS','NUMEXPR_NUM_THREADS'):
    os.environ[v]='1'
import numpy as np
from numpy import sin,cos,pi,exp,sqrt,abs,arctan2,clip
from scipy.interpolate import PchipInterpolator, CubicSpline
from functools import lru_cache
X,Y,Z=np.eye(3)
V=lambda *args:np.array(args,float)
arr=lambda a: np.asarray(a,dtype=float)
def unit(v):
    v=arr(v)
    return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-20)
def dot(a,b):return np.sum(a*b,axis=-1)
def mix(a,b,x):return (1-x)*a+x*b
def ga(x):return exp(-np.square(x))
def power(x,s):return np.sign(x)*abs(x)**s
def rot(axis,angle):
    x,y,z=unit(axis)
    s,c=sin(angle),cos(angle)
    return np.eye(3)*c+(1-c)*np.outer([x,y,z],[x,y,z])+s*arr([[0,-z,y],[z,0,-x],[-y,x,0]])
def rgb(c):
    if isinstance(c,str):return (np.array(list(bytes.fromhex(c)))/255.)**2.2
    return arr(c)*np.ones(3)
def path(points,n,loop=False,mode='cubic'):
    p=arr(points)
    if loop:p=np.vstack([p,p[0]])
    t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=-1))]
    a=np.linspace(0,t[-1],n,endpoint=not loop)
    if mode=='pchip':return PchipInterpolator(t,p)(a)
    return CubicSpline(t,p,bc_type='periodic' if loop else 'natural')(a)
def basis(d,start=X):
    d=unit(d)
    if abs(dot(d,start))>.96:start=Z if abs(d[2])<.9 else Y
    b=unit(np.cross(d,start))
    return np.cross(b,d),b
def normal(P,I):
    a,b,c=P[I].transpose(1,0,2)
    nf=unit(np.cross(b-a,c-a))
    # corner weights remain well behaved where a fan meets a bevel
    n=np.zeros_like(P)
    for u,v,ids in [(b-a,c-a,I[:,0]),(c-b,a-b,I[:,1]),(a-c,b-c,I[:,2])]:
        theta=np.arccos(clip(dot(unit(u),unit(v)),-1,1))
        np.add.at(n,ids,nf*theta[:,None])
    return unit(n)
@lru_cache(None)
def grid(r,s,loop,diag):
    t=np.arange(r*s,dtype=np.int32).reshape(r,s)
    a=t if loop else t[:-1];b=np.roll(t,-1,axis=0)[:len(a)]
    c,d=np.roll(b,-1,axis=1),np.roll(a,-1,axis=1)
    f=np.stack([a,d,b,b,d,c],-1).reshape(-1,3)
    if not loop:
        f=np.vstack([f,np.stack([a[0],np.full(s,r*s),d[0]],1),
                    np.stack([b[-1],c[-1],np.full(s,r*s+1)],1)])
    return f.astype(np.int32)
class Model:
    def __init__(self):
        self.parts=[]
        self.group='base'
    def add(self,p,i,m,c,k=0,w=1,l=2,n=None):
        p=arr(p).reshape(-1,3);i=np.asarray(i,np.int32).reshape(-1,3)
        f=p[i]-p.mean(0)
        if dot(f[:,0],np.cross(f[:,1],f[:,2])).sum()<0:i=i[:,::-1]
        if n is None:n=normal(p,i)
        C=np.broadcast_to(rgb(c),p.shape).copy()
        if k:C[:]=clip(C[:,:1],.75,1)
        self.parts.append((p,i,n,C,m,k,w,l,self.group))
    def skin(self,p,m,c,k=0,w=1,l=2,loop=False,sh=1,caps=None,n=None):
        r,s,_=p.shape
        C=np.broadcast_to(rgb(c)*np.asarray(sh)[...,None],p.shape).copy()
        f=grid(r,s,loop,0)
        if not loop:
            ends=p[[0,-1]].mean(axis=1) if caps is None else caps
            p=np.vstack([p.reshape(-1,3),ends])
            C=np.vstack([C.reshape(-1,3),C[[0,-1]].mean(axis=1)])
        self.add(p,f,m,C.reshape(-1,3),k,w,l,n)
    def mark(self):return len(self.parts)
    def move(self,start,center,R=np.eye(3),pivot=(0,0,0)):
        for p,i,n,*_ in self.parts[start:]:
            p[:]=(p-pivot)@R.T+center
            n[:]=n@R.T
    def merge(self):
        vert=[];face=[];t=0
        for j,(p,i,n,c,m,k,w,l,group) in enumerate(self.parts):
            vert.append(np.column_stack((p,n,c,np.full(len(p),m),np.full(len(p),k),np.full(len(p),w),np.full(len(p),l),np.full(len(p),j))))
            face.append(i+t);t+=len(p)
        return np.vstack(vert),np.vstack(face)
    def loft(self,rows,m,c,s=20,e=1,axis=Y,u=X,k=0,w=1,l=2,sh=1,warp=None):
        """rows = axial position, two radii, optional two offsets. v is +z for vertical sections."""
        rows=arr(rows);t=np.arange(s)[None,:]*2*pi/s
        axis=unit(axis);u,v=basis(axis,u);v=-v
        def col(j):return rows[:,j,None] if j<rows.shape[1] else 0
        a,b=power(cos(t),e),power(sin(t),e)
        p=col(0)[...,None]*axis+(a*col(1)+col(3))[...,None]*u+(b*col(2)+col(4))[...,None]*v
        if warp is not None:p=warp(p,t)
        self.skin(p,m,c,k,w,l,sh=sh)
        return p
    def oval(self,cen,r,m,c,s=12,seg=8,e=1,k=0,w=1,l=2,R=None,sh=1):
        a,b=np.meshgrid(np.arange(s)*2*pi/s,np.linspace(-pi/2,pi/2,seg+1)[1:-1])
        p=arr(cen)+np.stack([power(cos(a)*cos(b),e),power(sin(b),e),power(sin(a)*cos(b),e)],-1)*r
        caps=arr(cen)+np.array([[-1],[1]])*Y*arr(r)
        if R is not None:p=(p-cen)@R.T+cen;caps=(caps-cen)@R.T+cen
        self.skin(p,m,c,k,w,l,sh=sh,caps=caps)
    def box(self,cen,size,m,c,rad=.002,w=1,l=2,R=None,k=0):
        x,y,z=arr(size)*.5
        a=min(x,y,z,rad)*.78
        # eight corners on a rounded rectangular profile
        p=[]
        for h,b in [(-y,.99*a),(-y+a,0),(y-a,0),(y,.99*a)]:
            p.append([(x-a,h,z-b),(-x+a,h,z-b),(-x+b,h,z-a),(-x+b,h,-z+a),
                      (-x+a,h,-z+b),(x-a,h,-z+b),(x-b,h,-z+a),(x-b,h,z-a)])
        p=arr(p)
        if R is not None:p=p@R.T
        self.skin(p+cen,m,c,k,w,l)
    def tube(self,pts,r,m,c,s=8,u=None,loop=False,k=0,w=1,l=2,flat=1,e=1,sh=1,smooth=0,phase=0):
        p=path(pts,smooth,loop) if smooth else arr(pts)
        if np.ndim(r)==0:r=np.full(len(p),r)
        r=arr(r).reshape(-1,1)
        if len(r)!=len(p):r=np.interp(np.linspace(0,1,len(p)),np.linspace(0,1,len(r)),r.ravel())[:,None]
        d=unit(np.roll(p,-1,0)-np.roll(p,1,0)) if loop else unit(np.gradient(p,axis=0))
        if u is None:
            # rotation minimizing frames, transported along the whole curve
            a=basis(d[0])[0]
            fs=[a]
            for j in range(1,len(d)):
                h=d[j-1]+d[j]
                a=a-h*(a@d[j])/max(1e-7,1+d[j-1]@d[j])
                fs.append(a)
            u=arr(fs)
        b=unit(np.cross(d,u));a=unit(np.cross(b,d))
        if np.any(dot(a,a)<.5):raise ValueError(('bad sweep frame',pts,u))
        t=(np.arange(s)[None,:]+phase)*(2*pi/s)
        q=p[:,None,:]+(r*power(cos(t),e))[...,None]*a[:,None,:]+(r*power(sin(t),e)*np.asarray(flat).reshape(-1,1))[...,None]*b[:,None,:]
        self.skin(q,m,c,k,w,l,loop=loop,sh=sh)
        return q
    def band(self,pts,width,thick,u,m,c,**kw):
        return self.tube(pts,width/2,m,c,s=8,u=u,flat=thick/width,e=.34,phase=.5,**kw)
    def ring(self,cen,rx,ry,r,m,c,u=X,v=Y,n=16,s=6,e=1,**kw):
        ang=np.arange(n)*2*pi/n
        p=arr(cen)+(rx*power(cos(ang),e))[:,None]*u+(ry*power(sin(ang),e))[:,None]*v
        return self.tube(p,r,m,c,s=s,u=unit(np.cross(u,v)),loop=True,**kw)

