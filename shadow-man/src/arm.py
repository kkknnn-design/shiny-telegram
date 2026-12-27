"""腕部共边拆分、指甲弧面及手臂皮肤属性；左手只留插袋露出的腕部。"""
import tailor
from scipy.spatial import cKDTree
from tailor import *

LIP,PN=np.array([143.,-716,11]),unit([.78,.05,.62])        # 左袋口中点和朝外的法向
ELBOW,WRIST=np.array([-222.,-511,-79]),np.array([-256.,-752,28])
def world(v):
    x,y,z=v.T
    d=unit(WRIST-ELBOW)
    a=unit(np.cross([-.85,0,.54],d))
    b=unit(np.cross(d,a))
    # 腕部略向掌侧屈，手掌比前臂更接近铅垂
    bend=ss(-26,53,y)
    f=unit(d+np.array([.24,-.08,-.32]))
    u=unit(np.cross(b,f)); w=unit(np.cross(f,u))
    c=WRIST+mul(d,y)+mul(f-d,bend*y)
    return pose(c+mul(a,x)+mul(b,z)+mul(u-a,bend*x)+mul(w-b,bend*z),'arm')

def world_left(v):
    # 镜像的手：手背朝外，虎口朝前，从肘后斜着插进前袋
    x,y,z=v.T
    w=LIP+PN*12; d=unit(w-np.array([236.,-517,-108]))
    f=unit([.02,-.98,.13]); k=ss(-34,26,y)
    def axes(d):
        b=unit(PN-d*(PN@d)); a=np.cross(d,b)
        return a*np.sign(a[2]),b
    (a,b),(A,B)=axes(d),axes(f)
    p=w+mul(d,y)+mul(f-d,k*y)+mul(a,x)+mul(b,z)+mul(A-a,k*x)+mul(B-b,k*z)
    e=np.cross(unit([23.,-34,-10]),PN); e*=-np.sign(e[1])
    below=(p-LIP)@e; p=pose(p)
    # 袋口线以下的部分收到解算后的裤面里侧
    t=np.load(f'{OUT}/pants.npz'); c,q=t['pants_v'].astype(float),t['pants_q']
    n=np.zeros_like(c); fn=np.cross(c[q[:,2]]-c[q[:,0]],c[q[:,3]]-c[q[:,1]])
    for j in range(4):np.add.at(n,q[:,j],fn)
    n=unit(n); near=(c[:,0]>40)&(abs(c[:,1]+780)<140); c,n=c[near],n[near]
    if (n@PN).mean()<0:n=-n
    dist,i=cKDTree(c).query(p,k=6); w=1/(dist+.5); w/=w.sum(1,keepdims=True)
    N=unit((n[i]*w[...,None]).sum(1)); sd=((p-(c[i]*w[...,None]).sum(1))*N).sum(1)
    return p-mul(N,np.maximum(sd+4.5+6*ss(8,30,below),0)*ss(-2,7,below))

def skin(v):
    x,y,z=v.T
    n=headlib.fbm(v/17,4,17)
    t=headlib.fbm(v/3.2,3,8)
    k=(g((y-92)/12)+g((y-131)/10)+g((y-154)/9))*ss(0,9,z+25)
    c=np.array([.499,.304,.226])*(1+.185*n+.24*t)[:,None]
    c-=mul(np.array([.005,.052,.037]),k+.4*g(y/11))
    c-=mul(np.array([.12,.047,.004]),ss(.24,.53,n)*ss(20,-120,y))
    spots=ss(.31,.58,headlib.fbm(v/1.75,2,4))
    c*=1-.48*spots[:,None]
    uv=vec(x+.54*z,y+.31*z)
    k0=1-inked(v) if tailor.mode!='left' else 1+0*x; c*=k0[:,None]
    return dict(col=c,rough=.492+.057*n-.12*(1-k0),pore=(.72+.22*t)*k0,lip=0*n,oil=(.075+.04*n)*k0,
                sss=(1+n*.16)*k0,uvd=uv/36,wuv=uv/27,wamt=.04+.11*k)
def inked(v):
    # 黑暗爬上小臂：腕部以下全黑，往肘的方向分成细丝，沿着筋脉走
    x,y,z=v.T; n=lambda p,k:headlib.noise(p,k)
    front=ss(-96,-48,y+24*n(v/24,71)+11*n(v/8,72))
    q=np.c_[x/7.5,y/64,z/7.5]+.8*np.c_[n(v/30,73),0*x,n(v/30,74)]
    ridge=1-2*abs(n(q,75)); T=np.interp(y,[-235,-170,-80],[.95,.74,.30])
    return np.maximum(front,ss(T,T+.10,ridge))

def arm():
    tailor.mode=None
    s=sculpt.load('hand')
    v,n,q=s.mesh((-60,-255,-85),(80,199,61),.76,1)
    k=1+.085*ss(-25,-130,v[:,1])*ss(-262,-200,v[:,1]); v=v*np.stack([k,0*k+1,k],-1).astype('f')      # 小臂筋肉加厚
    ishand=v[q,1].mean(1)>-1
    for name,mask in [('hand',ishand),('forearm',~ishand)]:
        i,f=np.unique(q[mask].ravel(),return_inverse=True)
        np.savez(f'{OUT}/{name}.npz',v=world(v[i]).astype('f'),q=f.reshape(-1,4)[:,::-1].astype('i'),
                 **{k:a.astype('f') for k,a in skin(v[i]).items()})
    m=(v[q,1].min(1)>-95)&(v[q,1].max(1)<62)
    i,f=np.unique(q[m].ravel(),return_inverse=True)
    tailor.mode='left'
    np.savez(f'{OUT}/lefthand.npz',v=world_left(v[i]).astype('f'),q=f.reshape(-1,4).astype('i'),
             **{k:a.astype('f') for k,a in skin(v[i]).items()})
    tailor.mode=None
    # 手臂细毛从表面切线长出，靠近腕部变短
    rng=np.random.default_rng(715)
    x,y,z=v.T
    keep=(y<-4)&(y>-211)&(rng.random(len(v))<.016*ss(-30,12,z))
    base=v[keep]; normal=n[keep]
    tangent=unit(Y+rng.normal(size=base.shape)*.31-.23*X)
    tangent=unit(tangent-mul(normal,(tangent*normal).sum(1)))
    length=rng.uniform(3,9,len(base))*(.4+.6*ss(0,-67,base[:,1]))
    t=L(0,1,6)[None]
    P=base[:,None]+mul(tangent[:,None],length[:,None]*t)+mul(normal[:,None],-.08+3*t-2.1*t*t)
    np.savez(f'{OUT}/armhair.npz',P=world(P.reshape(-1,3)).reshape(P.shape).astype('f'),R=L(.046,.005,6))
    tips=np.empty((5,2,3),'f')
    s.lib.tips(s._fp(tips))
    for i,(a,b) in enumerate(tips):
        l=unit(b-a)
        n=unit([.85,0,.53] if i==4 else [(.9-i)*.09,0,1])
        u=unit(np.cross(l,n)); n=unit(np.cross(u,l))
        x=L(-1,1,17)[None]
        t=L(0,1,21)[:,None]
        r=[5.56,5.94,5.48,4.45,7.15][i]
        center=b+mul(l,r*((t-.70)*2.38-.29*x*x))
        p=center+mul(u,x*r*(.86+.14*ss(0,.21,t)))
        p=p+mul(n,15+0*t)
        hit,ok=s.ray(p.reshape(-1,3),-n,tmax=21,steps=39)
        h=.55*ss(1,.83,abs(x))*ss(0,.14,t)-.14+.48*ss(.82,1,t)
        q=hit.reshape(p.shape)+mul(n,h)
        # 甲床、泛白的游离缘、暗红的甲沟
        W=world(q.reshape(-1,3)).reshape(q.shape)
        grid('nail',W[:18],flip=True); grid('nailtip',W[17:],flip=True)
        tube('nailtip',W[-1],.3)
        tube('cuticle',np.concatenate([W[17::-1,0],W[0,1:],W[1:18,-1]]),.3)
    tailor.mode='body'
