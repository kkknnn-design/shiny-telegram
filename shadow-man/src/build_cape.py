"""黑披风：扇形裁片沿两肩和后颈捏褶固定，三级由粗到细解算，自然垂落。盖住左肩左臂外侧，右臂敞着；下摆撕裂起毛。
用法：build_cape.py [最细一级列数] ；依赖 build_suit.py 的产物。"""
import sys, time, ctypes
from tailor import *
from scipy import ndimage as ni
from scipy.spatial import cKDTree

H=9.0                                                  # 体素边长
def body(under=None):
    # 全身网格 → 封闭体素 → 有向距离
    P=[]
    for f in ('coat','pants','boots','hardware'):
        d=np.load(f'{OUT}/{f}.npz')
        for k in d:
            if k.endswith('_v'):
                v,q=d[k],d[k[:-1]+'q']; P+= [v,v[q].mean(1),(v[q[:,0]]+v[q[:,1]])/2,(v[q[:,1]]+v[q[:,2]])/2]
    for f in ('hand','forearm','lefthand'):P.append(np.load(f'{OUT}/{f}.npz')['v'][::3])
    h=np.load(f'{OUT}/head.npz')['v']; P.append(h[h[:,1]<-60][::3])
    P=np.vstack(P); lo=np.array([-520.,-1760,-620]); n=((np.array([560.,20,420])-lo)/H).astype(int)
    occ=np.zeros(n,bool); i=((P-lo)/H).round().astype(int); i=i[((i>=0)&(i<n)).all(1)]; occ[tuple(i.T)]=True
    occ=ni.binary_closing(occ,iterations=3)|occ
    lab,_=ni.label(~occ); solid=lab!=lab[0,-1,0]
    sd=(ni.distance_transform_edt(~solid)-ni.distance_transform_edt(solid)+np.where(solid,.5,-.5))*H
    if under is not None:                              # 肩披压在大披风外面
        u=under.reshape(-1,3); q=np.stack(np.meshgrid(*[np.arange(k) for k in n],indexing='ij'),-1).reshape(-1,3)*H+lo
        m=(q[:,1]>-620)&(abs(sd.ravel())<260); sd.ravel()[m]=np.minimum(sd.ravel()[m],cKDTree(u[u[:,1]>-700]).query(q[m])[0]-5)
    return ni.gaussian_filter(sd,.7).astype('f'),lo

def lookup(sd,lo,p):
    return ni.map_coordinates(sd,((p-lo)/H).T,order=1,mode='nearest')

def lift(sd,lo,p,d):
    # 把点推到离身体 d 处
    G=np.gradient(sd,H)
    for _ in range(14):
        c=((p-lo)/H).T; g=unit(np.stack([ni.map_coordinates(a,c,order=1) for a in G],-1))
        p=p+mul(g,(d-lookup(sd,lo,p))*.7)
    return p,g

LEN,R0,FULL=1290.,470.,1.62
def pattern_top(R,C,path):
    # 肩披：短一截，边缘参差
    u=L(0,1,C); n1=lambda f,s:headlib.noise(np.c_[u*f+s,0*u,0*u],s)
    length=300*(1+.13*n1(3.3,13)+.06*n1(13,14)-.05*abs(n1(50,15))-.30*ss(.12,0,u)-.52*ss(.66,1,u))
    th=1.10*path/350*(u-.5); r=350+L(0,1,R)[:,None]*length[None]
    cut=np.zeros((R,C),bool); s=L(0,1,R)
    for x,a in [(.21,.25),(.44,.16),(.66,.32),(.83,.15)]:cut[s>1-a,int(x*C)]=True
    return vec(r*sin(th),r*cos(th)),cut
def pattern(R,C,path):
    """裁片平面坐标、撕口。扇形：领口窄下摆宽；每列长短不一，另有几道深撕口。"""
    u=L(0,1,C); rng=np.random.default_rng(5)
    n1=lambda f,s:headlib.noise(np.c_[u*f+s,0*u,0*u],s)
    length=LEN*(1-.05*n1(5,3)-.032*n1(17,4)-.018*abs(n1(60,5))-.13*ss(.10,0,u)-.06*ss(.93,1,u))
    th=FULL*path/R0*(u-.5)
    s=L(0,1,R)[:,None]; r=R0+s*length[None]
    rest=vec(r*sin(th),r*cos(th))
    cut=np.zeros((R,C),bool)
    for x,a in [(.13,.24),(.235,.10),(.36,.33),(.47,.13),(.585,.21),(.70,.38),(.81,.12),(.9,.2)]:
        cut[s[:,0]>1-a,int(x*C)]=True
    return rest,cut

def simulate(C=236,top=False,under=None):
    sd,lo=body(under); t0=time.monotonic()
    # 固定线：左锁骨外 → 左肩 → 后颈 → 右肩，落在肩带扣上
    way=np.array([[118,-172,22],[128,-160,-28],[116,-158,-78],[72,-155,-112],[0,-156,-124],[-72,-155,-112],[-118,-158,-80],[-132,-162,-40]],float)
    line,_=lift(sd,lo,curve(way,400),4 if top else 9); arc=np.r_[0,np.cumsum(norm(np.diff(line,axis=0)))]
    p=None
    for lev,(div,frames,sub) in enumerate([(4,260,10),(2,150,12),(1,70,14)] if top else [(4,330,10),(2,110,12),(1,56,16)]):
        c=(C-1)//div+1; r=int(c*(.32 if top else .60))
        rest,cut=(pattern_top if top else pattern)(r,c,arc[-1]); w=np.ones((r,c),'f'); w[0]=0
        u=L(0,1,c); q=np.stack([np.interp(u*arc[-1],arc,a) for a in line.T],-1)
        # 捏褶：宽窄不匀的活褶
        ph=2*pi*((6.5 if top else 11.5)*u+.35*headlib.noise(np.c_[u*7,0*u,0*u],9)); out=(5+3.2*(1-cos(ph))) if top else 7+7.5*(1-cos(ph))
        pin,_=lift(sd,lo,q.copy(),5 if top else 7); pin,n=lift(sd,lo,pin,out)
        if p is None:
            d=unit(q*[1,0,1]-np.array([0,0,-45])); s=L(0,1,r)[:,None,None]
            p=pin[None]+s*(300 if top else LEN)*(d*.80-Y*.60)[None]
        else:
            from scipy.interpolate import RegularGridInterpolator as RG
            g=np.stack(np.meshgrid(L(0,1,r),u,indexing='ij'),-1)
            p=RG((L(0,1,p.shape[0]),L(0,1,p.shape[1])),p)(g)
        p[0]=pin; p=np.ascontiguousarray(p,np.float32)
        S=sculpt.load('cape'); f=S._fp; space=np.median(norm(np.diff(rest[r//2],axis=0)))
        sdc=np.ascontiguousarray(sd); W=np.array([.42,.0,-.86],'f'); org=np.asarray(lo,'f')
        rr=np.ascontiguousarray(rest,np.float32); cc=np.ascontiguousarray(cut,np.uint8)
        S.lib.cape(r,c,f(rr),cc.ctypes.data_as(ctypes.c_void_p),f(w),f(p),f(sdc),*sd.shape,f(org),ctypes.c_float(H),frames,sub,
                   ctypes.c_float(5. if top else 7.),f(W),ctypes.c_float([2e-6,1e-6,5e-7][lev]*(6 if top else 1)),ctypes.c_float(min(13.,space*1.05)),ctypes.c_float(-1662.))
        print('披风',r,c,'间距',round(float(space),1),'下摆 y',p[-1,:,1].min().round(),p[-1,:,1].max().round(),round(time.monotonic()-t0,1),'s',flush=True)
    return p.astype(float),rest,cut

def finish(p,rest,cut):
    """成网：撕口断开、两面加厚、卷边；下摆和撕口抽出毛线头。"""
    R,C=cut.shape; n=normal(p); th=1.5
    keep=~(cut[:-1,:-1]|cut[1:,:-1]); i=np.arange(R*C).reshape(R,C)
    q=np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,1:]],-1)[keep]
    P=p.reshape(-1,3); N=n.reshape(-1,3); M=R*C
    e=np.sort(np.concatenate([q[:,[0,1]],q[:,[1,2]],q[:,[2,3]],q[:,[3,0]]]),1); E=np.concatenate([q[:,[0,1]],q[:,[1,2]],q[:,[2,3]],q[:,[3,0]]])
    _,idx,cnt=np.unique(e,axis=0,return_index=True,return_counts=True); b=E[idx[cnt==1]]     # 边界边
    V=np.concatenate([P+N*th,P-N*th]); Q=np.concatenate([q,q[:,::-1]+M,np.stack([b[:,1],b[:,0],b[:,0]+M,b[:,1]+M],-1)])
    uv=np.tile(rest.reshape(-1,2),(2,1))                    # 布面坐标（毫米），织纹跟着布走
    # 毛边
    rng=np.random.default_rng(3); b=b[(b//C).min(1)>R*.12]
    m=np.repeat(np.arange(len(b)),7); a=rng.random(len(m))[:,None]; o=P[b[m,0]]*(1-a)+P[b[m,1]]*a
    row=(b[m]//C).max(1); col=b[m,0]%C; dn=unit(P[row*C+col]-P[np.maximum(row-2,0)*C+col]); al=unit(P[b[m,1]]-P[b[m,0]])
    l=rng.lognormal(np.log(9),.62,len(m)).clip(2,46)
    dr=unit(dn*.8+al*rng.normal(0,.55,(len(m),1))+N[b[m,0]]*rng.normal(0,.5,(len(m),1)))
    t=L(0,1,7)[None,:,None]; sw=unit(rng.normal(size=(len(m),3)))
    H_=o[:,None]+l[:,None,None]*(dr[:,None]*t+(-Y*.55+sw*.42)[:,None]*t**2)
    return V,Q,H_,uv

def clasps(way):
    # 肩头两枚圆扣和一截皮襻：披风吊在背带上
    parts.clear(); import tailor; tailor.mode=None
    for (o,n,t) in way:
        n=unit(n); u=unit(np.cross(t,n)); t=np.cross(n,u); o=o+n*4
        oval('buckle',o,u,t,15.5,15.5,3.1,40); oval('steel',o+n*1.6,u,t,10.5,10.5,1.5,36)
        r=L(.001,14,9)[:,None]; a=rings(40); disc=o+r[...,None]*(cos(a)[...,None]*u+sin(a)[...,None]*t)+mul(n,(2.6*(1-(r/14)**2)+0*a))
        grid('buckle',disc,True)
        for k in (-1,1):box('leather',o+t*k*19-n*(3.2),u,t,(15,19,3.4),1.2)
    save('clasps'); tailor.mode='body'

if __name__=='__main__':
    C=int(sys.argv[1]) if len(sys.argv)>1 else 236
    a=simulate(C); b=simulate(C*2//3,True,a[0]); out={}
    for k,x in (('a',a),('b',b)):
        V,Q,F,U=finish(*x); out.update({k+'u':U.astype('f'),k+'v':V.astype('f'),k+'q':Q.astype('i'),k+'f':F.astype('f')})
    np.savez(f'{OUT}/cape.npz',r=np.linspace(.17,.07,7).astype('f'),**out)
    # 扣子贴着肩面压在披风两端
    sd,lo=body(b[0]); w=[]
    for o,t in (([110,-178,27],[.05,-.75,.66]),([-119,-160,-42],[.05,-.1,1.])):
        q,n=lift(sd,lo,np.array([o],float),1.5); w.append((q[0],n[0],np.array(t)))
    clasps(w)
