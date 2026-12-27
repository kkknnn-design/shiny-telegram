"""从黑暗里掏出一半的狙击枪，和缠住右手的黑暗。枪沿前臂方向从掌心长出：枪口清晰，越近手越被影子吃掉。
黑暗 = 一团不反光的核 + 成千上万根墨丝 + 地上的影子池和升起的影须。用法：build_gun.py"""
import tailor, headlib
from tailor import *
from skimage.measure import marching_cubes
tailor.mode=None

O=np.array([-263.,-800,33]); G=unit(np.array([-.165,-.885,.43]))       # 掌心、枪管方向
U=unit(Z-G*(Z@G)); W=np.cross(G,U)                                      # 枪的上方（朝前）、侧向
def at(s,u=0,v=0): return O+mul(G,s)+mul(U,u)+mul(W,v)
noise=lambda p,f,k:headlib.noise((np.asarray(p,float)/f).reshape(-1,3),k).reshape(np.shape(p)[:-1])

def sweep(mat,s,a,b,p=2.,u0=0,v0=0,m=96,hole=None,sub=None):
    """沿枪管扫掠超椭圆截面；hole(s,角) 为真处挖空"""
    s=np.asarray(s,float); A=rings(m); c,d=cos(A),sin(A); one=np.ones(len(s))
    k=(abs(c)**p+abs(d)**p)**(-1/p); a,b=[(x*one)[:,None] for x in (a,b)]
    if sub is not None:k=k-sub(s[:,None],A)/np.maximum(a,b)
    v=at(s[:,None]+0*A,u0+b*k*c,v0+a*k*d); i=np.arange(v.size//3).reshape(v.shape[:2]); i=np.c_[i,i[:,0]]
    q=np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,1:]],-1)
    if hole is not None:q=q[~hole((s[:-1]+s[1:])[:,None]/2,A+pi/m)]
    add(mat,v,q.reshape(-1,4)); return v
def lathe(mat,prof,o,ax,m=48,knurl=0):
    prof=np.array(prof,float); e=unit(np.cross(ax,[.3,.5,.81])); f=np.cross(ax,e); a=rings(m)
    r=prof[:,1:]+(knurl*(np.arange(m)%4<2) if knurl else 0)*(prof[:,1:]>4)
    grid(mat,o+mul(ax,prof[:,:1]+0*a)+mul(e,r*cos(a))+mul(f,r*sin(a)),True)

def rifle():
    win=lambda x,a,b,e:ss(a,a+e,x)*ss(b,b-e,x)
    # 枪管：重型、六道凹槽
    s=np.r_[L(120,350,60),L(352,742,240),L(744,780,14)]
    sweep('gun',s,interp(s,[(120,15.5),(350,14.8),(700,12.6),(780,12.6)])[:,0],interp(s,[(120,15.5),(350,14.8),(700,12.6),(780,12.6)])[:,0],m=120,
          sub=lambda s,a:3.0*np.maximum(0,cos(6*a))**1.5*win(s,392,716,26))
    for c in (384,724):sweep('gun',L(c-4,c+4,6),15.4,15.4,m=80)
    # 护木：八角壳，成排长孔透出枪管
    def slots(s,a):
        w=(a+pi/8)%(pi/4)-pi/8; k=np.round(a/(pi/4)).astype(int)%8; j=(s-96)%54
        r=np.sqrt((np.maximum(abs(j-20)-13,0))**2+(w*26)**2)
        return (r<5.6)&(s>92)&(s<336)&(k!=0)
    sweep('guard',L(24,352,220),25.5,25.5,p=2,m=160,hole=slots,sub=lambda s,a:25.5*(1-1/np.maximum(cos((a+pi/8)%(pi/4)-pi/8),.944)*.944)+0*s)
    sweep('gun',L(350,357,5),24.6,24.6,m=96)
    # 顶部导轨
    sweep('gun',L(-120,346,150),10.2,4.2,p=7,u0=28,m=48)
    for x in np.arange(-112,344,10.):box('gun',at(x,34),W,G,(21,5.4,4.6),.9)
    # 机匣与枪机
    sweep('gun',L(-150,60,90),21.5,30,p=5,u0=-3,m=96)
    sweep('gun',L(-96,6,40),22.6,8,p=6,u0=9,m=64)
    # 枪口制退器：四级斜切侧孔
    def ports(s,a):
        w=abs(((a%pi)-pi/2)); j=(s-786-6*w)%21
        return (w<.66)&(j<12.5)&(s>786)&(s<866)
    s=L(776,874,110); h=interp(s,[(776,14),(784,20.5),(866,20.5),(874,18)])[:,0]
    sweep('brake',s,h*1.13,h*.93,p=3.2,m=140,hole=ports)
    sweep('gun',L(776,872,30),7.4,7.4,m=48)
    a=rings(64); f=[]
    for x,k in ((874,18),(875.5,15.5),(875,7.5),(870,5.2),(800,4.6)):
        p=3.2 if k>10 else 2; c,d=cos(a[0]),sin(a[0]); q=(abs(c)**p+abs(d)**p)**(-1/p)
        f.append(at(x+0*c,(k*(.93 if k>10 else 1))*q*c,(k*(1.13 if k>10 else 1))*q*d))
    grid('gun',np.array(f[:4]),True); grid('void',np.array(f[3:]),True)
    # 瞄准镜：物镜从黑暗里探出来
    prof=[(-150,17),(-60,17),(-58,20),(-30,20),(-28,17),(74,17),(84,18.4),(112,29.5),(116,30.6),(150,30.6),(152,31.6),(158,31.6),(160,30.4),(204,30.4),(206,31.4),(212,31.4),(213,28.4),(196,27.6),(195,26.4)]
    lathe('scope',[(a+.0,b) for a,b in prof],at(0,70),G,72)
    r=L(.01,27,14); lathe('lens',[(197+3.2*(1-(x/27)**2),x) for x in r],at(0,70),G,64)
    lathe('scope',[(14,13),(17,14.5),(33,14.5),(35,13),(35.2,.01)],at(-44,70),U,64,.7)
    lathe('scope',[(14,12),(17,13.5),(30,13.5),(32,12),(32.2,.01)],at(-44,70),W,64,.7)
    for x in (38,-96):
        sweep('gun',L(x-11,x+11,12),21,21,p=2.6,u0=70,m=64); box('gun',at(x,44),W,G,(25,22,24),2)
        for k in (-1,1):lathe('steel',[(0,2.6),(1.6,2.6),(1.8,.01)],at(x+5*k,74,21),W,12)
    # 折叠两脚架贴在枪管下
    box('gun',at(322,-31),W,G,(52,26,17),3)
    for k in (-1,1):
        lathe('gun',[(0,8.5),(3,9.6),(9,9.6),(12,8.5),(12.1,.01)],at(322,-32,k*24),W*k,32)
        a,b=at(330,-35,k*21),at(500,-38,k*23); c=at(566,-39.5,k*24)
        tube('gun',np.linspace(a,b,24),6.6,24); tube('gun',np.linspace(b-(b-a)*.05,c,12),4.9,20)
        for j in range(5):tube('gun',np.linspace(b-(b-a)*(.06+.03*j),b-(b-a)*(.05+.03*j),3),7.3,24)
        lathe('rubber',[(0,5.5),(3,8.2),(18,9),(24,7),(24.2,.01)],c-unit(c-b)*3,unit(c-b),28)
    t=L(0,2*pi,30); tube('steel',at(372+9*sin(t),-31-7*cos(t),0*t),1.5,10)

def ink(p):
    """1 = 完全归于黑暗"""
    s=(p-O)@G
    return ss(150,34,s+42*noise(p,30,3)+20*noise(p,10,4)+9*noise(p,4,5))

def save_gun():
    out={}
    for k,ms in parts.items():
        v,q,_=zip(*ms); off=np.cumsum([0]+[len(x) for x in v]); v=np.concatenate(v); q=np.concatenate([a+b for a,b in zip(q,off)])
        s=(v-O)@G; gone=s+46*noise(v,26,7)+18*noise(v,8,8)<2             # 靠近手的部分碎掉、消失
        q=q[~gone[q].any(1)]; i,f=np.unique(q.ravel(),return_inverse=True)
        out[k+'_v'],out[k+'_q'],out[k+'_k']=v[i].astype('f'),f.reshape(-1,4).astype('i'),ink(v[i]).astype('f')
    parts.clear(); np.savez(f'{OUT}/gun.npz',**out); print('枪',sum(len(out[k]) for k in out if k.endswith('_v')),'点')

# ---------------- 黑暗 ----------------
AX=np.array([[-233.9,-521.1,-76.7],[-250.5,-638.5,-24.4],[-265.9,-747,23.9],O,at(120),at(260),at(420)])
kn=np.r_[0,np.cumsum(norm(np.diff(AX,axis=0)))]; kn-=kn[3]; spine=CubicSpline(kn,AX); dspine=spine.derivative()
RU=PchipInterpolator([-280,-170,-55,0,60,130,330,430],[45,41,31,43,38,31,27,15])       # 臂、掌、枪身的半宽（前后）
RW=PchipInterpolator([-280,-170,-55,0,60,130,330,430],[43,37,22,18,23,27,27,15])       # 半厚（左右）
def frame_at(s):
    t=unit(dspine(s)); a=unit(U-mul(t,t@U)); return spine(s),a,np.cross(t,a)
def swirl(p,f,k): return np.stack([noise(p,f,k+j) for j in range(3)],-1)
def hug(s,th,lift):
    """臂与枪表面上的点：沿轴 s、环角 th、离面 lift"""
    c,a,b=frame_at(np.clip(s,-280,430).ravel()); c,a,b=[x.reshape(*s.shape,3) for x in (c,a,b)]; k=np.clip(s,-280,430)
    return c+mul(a,(RU(k)+lift)*cos(th))+mul(b,(RW(k)+lift)*sin(th))

def roots(rng):
    """手的筋脉化成黑索，贴着机匣和护木长进枪里"""
    n=76; t=L(0,1,44)[None]; s0=rng.uniform(-95,25,n)[:,None]; s1=rng.uniform(95,265,n)[:,None]
    s=s0+(s1-s0)*t; th=rng.uniform(0,2*pi,n)[:,None]+rng.normal(.0,.95,n)[:,None]*t
    p=hug(s,th,-1.2+2.2*ss(.5,1,t)); p=p+swirl(p,52,81)*7+swirl(p,18,85)*2
    r=rng.lognormal(.95,.38,n).clip(1.2,5.2)[:,None]*(ss(0,.22,t)*.75+.25)*(1-.88*t**1.3)
    return p.astype('f'),r.astype('f')

def curl(p,f,k):
    """无散度的湍流：势场求旋。丝线跟着它走就像墨在水里化开"""
    e=.35*f; g=lambda d,j:(noise(p+d*e,f,k+j)-noise(p-d*e,f,k+j))
    x,y,z=np.eye(3)
    return np.stack([g(y,2)-g(z,1),g(z,0)-g(x,2),g(x,1)-g(y,0)],-1)/.7

def wisps(rng):
    """影子的烟：每一片从臂或枪面上的一道短线起，几十根细丝排成薄片，被湍流卷着往后上方散"""
    m=46; P0=[]; N0=[]; G0=[]; L0=[]; W0=[]
    for j in range(150):
        k=j%5; gun=k==0; n=int(rng.integers(34,80)); f=np.sort(rng.random(n))
        s0=rng.uniform(60,270) if gun else rng.normal(-22,50); th=rng.normal(pi*.98,.8) if k!=4 else rng.uniform(0,2*pi)
        ds,dt=rng.normal(0,44 if gun else 30),rng.normal(0,.55); s=s0+ds*f; a=th+dt*f
        p=hug(s,a,-1.5); c=frame_at(np.clip(s,-280,430))[0]
        P0.append(p); N0.append(unit(p-c)); size=rng.uniform(.45,1.2)*(.55 if gun else 1)*(1.25 if j%9==0 else 1)
        L0.append(np.full(n,size)*rng.uniform(.62,1,n)); W0.append(rng.lognormal(-.95,.45,n).clip(.10,1.0)*(1+1.6*(rng.random(n)<.05)))
    p=np.concatenate(P0); n0=np.concatenate(N0); l=np.concatenate(L0); w=np.concatenate(W0); out=[p]
    drift=np.array([-16.,58,-74]); step=4.6
    for i in range(m-1):
        t=i/(m-1); v=n0*np.exp(-t*7)*.8+unit(-G)*.42*(1-t)+drift/95*(.18+1.05*t)
        v=v+curl(p,92,91)*(.25+1.35*t)+curl(p,36,111)*(.05+.70*t)+curl(p,15,131)*.20*t
        p=p+v*step*l[:,None]; out.append(p)
    P=np.stack(out,1); t=L(0,1,m)[None]
    return P.astype('f'),(w[:,None]*np.clip(1-t,0,1)**.75*(.35+.65*ss(0,.06,t))*1.25+.025).astype('f')

def darkness():
    rng=np.random.default_rng(20); a=wisps(rng); b=roots(rng)
    np.savez(f'{OUT}/dark.npz',P=a[0],R=a[1],rP=b[0],rR=b[1],**core(),**pool(rng))
    print('墨丝',len(a[0]),'黑索',len(b[0]))

def core():
    h=3.; lo=np.array([-400.,-1000,-110]); n=((np.array([-120.,-620,190])-lo)/h).astype(int)
    p=np.stack(np.meshgrid(*[np.arange(k) for k in n],indexing='ij'),-1).reshape(-1,3)*h+lo
    s=np.arange(-26,84,6.); c=spine(s); r=np.interp(s,[-26,0,40,84],[4,15,19,6])
    from scipy.spatial import cKDTree
    d,i=cKDTree(c).query(p,k=3); f=(d-r[i]).min(1); near=abs(f)<60; q=p[near]
    along=(q-O)@G; e=q-mul(G,along)*.62                                   # 纹理沿枪管方向拉长
    f[near]+=-7*(1-2*abs(noise(e,34,11)))-4*(1-2*abs(noise(e,13,12)))+4
    v,t,_,_=marching_cubes(f.reshape(n),0.)
    return dict(cv=(v*h+lo).astype('f'),cq=t.astype('i'))

def pool(rng):
    """地上的影子池，和从影子里升到手上的影须"""
    y=-1666.6; c=np.array([-262.,y,96]); m=900; a=L(0,2*pi,m,endpoint=False); e=np.stack([cos(a),0*a,sin(a)],-1)
    r=150+70*noise(e*1.,.9,41)+38*noise(e*1.,.28,42)+90*np.maximum(noise(e*1.,.07,43)-.25,0)+60*np.maximum(noise(e*1.,.022,44)-.3,0)
    reach=1+.62*np.maximum(e@unit([.75,0,-.65]),0)**2+.35*np.maximum(e@unit([-.3,0,1.]),0)**3
    rr=(r*reach)[None]*L(0,1,24)[:,None]
    v=c+mul(e[None],rr); i=np.arange(24*m).reshape(24,m); i=np.c_[i,i[:,0]]
    q=np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,1:]],-1).reshape(-1,4)
    # 影须：从池里升起，被枪和手吸过去，一路卷着往上收细
    m=64; P0,L0,W0=[],[],[]
    for k in range(22):
        o=rng.uniform(.75*pi,1.9*pi); a=c+np.array([cos(o)*rng.uniform(30,185),0,sin(o)*rng.uniform(30,140)-20]); n=int(rng.integers(26,64))
        d=np.array([cos(o+1.6),0,sin(o+1.6)])*rng.uniform(6,34); f=rng.normal(0,.5,n)[:,None]
        P0.append(a+d*f+rng.normal(0,1.2,(n,3))*[1,0,1]); L0.append(np.full(n,rng.choice([.25,.42,.62,.95],p=[.34,.3,.22,.14]))*rng.uniform(.7,1,n))
        W0.append(rng.lognormal(-.75,.5,n).clip(.12,1.5)*(1+2.2*(rng.random(n)<.05)))
    p=np.concatenate(P0); l=np.concatenate(L0); w=np.concatenate(W0); out=[p]
    for i in range(m-1):
        t=i/(m-1); aim=spine(np.clip((p-O)@G,-40,560))+[-22,0,-34]; pull=aim-p; far=norm(pull)[:,None]
        vel=Y*.95+pull/np.maximum(far,60)*.42+curl(p,150,151)*(.35+.5*t)+curl(p,48,171)*(.08+.62*t)+curl(p,18,191)*.13*t
        vel[:,1]=np.maximum(vel[:,1],.12); p=p+vel*13.5*l[:,None]; out.append(p)
    P=np.stack(out,1); t=L(0,1,m)[None]; R=w[:,None]*(1-t)**.7*(.6+.4*ss(0,.1,t))*1.2+.025
    return dict(pv=v.reshape(-1,3).astype('f'),pq=q.astype('i'),tP=np.array(P,'f'),tR=np.array(R,'f'))

if __name__=='__main__':
    rifle(); save_gun(); darkness()
