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
# 站姿：衣片在直立的人体上裁好，入网格前整体换成颓的站法。y 高处头颈不动，靴口以下不动
POSE = PchipInterpolator(*(lambda k:(k[:,0],k[:,1:]))(np.array([
    # 高度    左右倾  横移  前后（胸往后塌、胯往前送，重心压在左腿）
    (-1330,  0,      0,    0), (-1100, .022,  13,  5), (-900, .048, 23, 13), (-740, .062, 25, 17),
    (-620,  .040,   18,   12), (-480, -.008,   6, -7), (-330,-.024, -2,-18), (-230,-.020, -1,-11), (-150, 0, 0, 0)])))
mode = 'body'                                  # body 随身体，arm 整条手臂随肩走，None 不动
def pose(v,how='body'):
    x,y,z=v[...,0],v[...,1],v[...,2]
    k=np.clip(np.maximum(y,-300) if how=='arm' else y,-1330,-150)
    s,dx,dz=np.moveaxis(POSE(k),-1,0)
    r=ss(80,185,abs(x))*(g((k+225)/95) if how=='body' else np.where(y>-225,g((k+225)/95),1))   # 肩头前扣、下沉
    return vec(x+dx+8*r*np.sign(x),y+s*x-1*r,z+dz+13*r)
def add(mat,v,q,uv=None):
    v=v.reshape(-1,3); q=q.reshape(-1,4)
    parts.setdefault(mat,[]).append((pose(v,mode) if mode else v,q,np.zeros((len(q),4,2),'f') if uv is None else uv.reshape(-1,4,2)))
def grid(mat,v,loop=False,flip=False):
    i=np.arange(v.size//3).reshape(v.shape[:2])
    if loop:i=np.c_[i,i[:,0]]
    q=np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,1:]],-1)
    # 布面坐标（毫米）：按弧长量，存在面角上，绕圈的接缝处也连续
    w=np.concatenate([v,v[:,:1]],1) if loop else v
    U=np.zeros(w.shape[:2]); V=np.zeros(w.shape[:2])
    U[:,1:]=np.cumsum(norm(np.diff(w,axis=1)).mean(0))[None]; V[1:]=np.cumsum(norm(np.diff(w,axis=0)).mean(1))[:,None]
    T=vec(U,V); c=np.stack([T[:-1,:-1],T[1:,:-1],T[1:,1:],T[:-1,1:]],2)
    add(mat,v,q[...,::-1] if flip else q,(c[:,:,::-1] if flip else c).astype('f'))
    return v
def save(name):
    data={}
    for k,meshes in parts.items():
        v,q,u=zip(*meshes)
        data[k+'_u']=np.concatenate(u).astype('f')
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
    def solve(self,ease,bias,gap,hold=0,stiff=.48,frames=94,shear=0,lean=.55,key=47,amp=8):
        # 褶的走向：两组相反的斜褶按噪声交错，斜度沿肢体游走，宽窄不一；横向种子会塌成一圈圈
        v=self.v; sh=v.shape[:2]
        N=lambda p,s:headlib.noise(p.reshape(-1,3),s).reshape(sh)
        c=v.mean(1,keepdims=True); R=norm(v-c).mean(); a=rings(sh[1])
        y=np.broadcast_to(c[...,1],sh); ax=lambda f,s:N(vec(0*y+s,y/f,0*y),key+s)
        swing=2.6*ax(150,1); wide=.034*(1+.42*N(v/95,key+2))
        def slant(ph,s):
            q=(v[...,1]+lean*R*(1+.7*ax(90,3))*sin(a-ph))*wide
            return headlib.fbm(vec(v[...,0]*.010,q,v[...,2]*.010).reshape(-1,3),2,key+s).reshape(sh)
        m=ss(-.16,.16,N(v/88,key+5))
        seed=amp*(m*slant(swing,6)+(1-m)*slant(swing+pi*(.8+.5*ax(120,8)),7))
        warp=N(v/80,key+4)
        fields=vec(np.maximum(ease*(1+1.05*warp),0),bias*(1-.3*warp),gap*(1+.35*N(v/70,key+9)),hold,seed,shear+.3*warp)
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
