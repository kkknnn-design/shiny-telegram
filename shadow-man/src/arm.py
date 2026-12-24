"""腕部共边拆分、指甲弧面及手臂皮肤属性。"""
from tailor import *

def world(v):
    x,y,z=v.T
    d=unit(np.array([-52.,-224,128]))
    a=unit(np.cross([-.85,0,.54],d))
    b=unit(np.cross(d,a))
    # 腕部略向掌侧屈，手掌比前臂更接近铅垂
    bend=ss(-26,53,y)
    f=unit(d+np.array([.24,-.08,-.32]))
    u=unit(np.cross(b,f)); w=unit(np.cross(f,u))
    c=np.array([-318,-746,46])+mul(d,y)+mul(f-d,bend*y)
    return c+mul(a,x)+mul(b,z)+mul(u-a,bend*x)+mul(w-b,bend*z)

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
    return dict(col=c,rough=.492+.057*n,pore=.72+.22*t,lip=0*n,oil=.075+.04*n,
                sss=1+n*.16,uvd=uv/36,wuv=uv/27,wamt=.04+.11*k)
def arm():
    s=sculpt.load('hand')
    v,n,q=s.mesh((-60,-255,-85),(80,199,61),.76,1)
    ishand=v[q,1].mean(1)>-1
    for name,mask in [('hand',ishand),('forearm',~ishand)]:
        i,f=np.unique(q[mask].ravel(),return_inverse=True)
        np.savez(f'{OUT}/{name}.npz',v=world(v[i]).astype('f'),q=f.reshape(-1,4)[:,::-1].astype('i'),
                 **{k:a.astype('f') for k,a in skin(v[i]).items()})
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
        grid('nail',world(q.reshape(-1,3)).reshape(q.shape),flip=True)
        tube('nail',world(q[-1]),.33)
