"""CPU barycentric scan converter, directional AO bake and turntable studio."""
from mesh import *
from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
from scipy.ndimage import gaussian_filter
import time
def spans(lo,hi):
    count=hi-lo
    i=np.repeat(np.arange(len(lo),dtype=np.int32),count)
    return i,np.arange(len(i),dtype=np.int32)+(hi-np.cumsum(count,dtype=np.int32))[i]
def raster(p,idx,W,H,depth=False):
    # integer pixel centres, z increases toward camera
    x,y,z=p.astype('f').T
    i,j,k=idx.T
    bbox=(np.maximum.reduce([x[i],x[j],x[k]])>=0)&(np.minimum.reduce([x[i],x[j],x[k]])<W)
    i,j,k=i[bbox],j[bbox],k[bbox]
    bx,by,cx,cy=x[j]-x[i],y[j]-y[i],x[k]-x[i],y[k]-y[i]
    det=bx*cy-cx*by
    low=clip(np.ceil(np.minimum.reduce([y[i],y[j],y[k]])),0,H).astype('i')
    hi=clip(np.ceil(np.maximum.reduce([y[i],y[j],y[k]])),0,H).astype('i')
    hi[abs(det)<1.e-7]=low[abs(det)<1.e-7]
    h,v=spans(low,hi)
    v1=v.astype('f')
    a,b,c=i[h],j[h],k[h]
    def edge(a,b):
        y1,y2=y[a],y[b]
        ok=(v1>=np.minimum(y1,y2))&(v1<np.maximum(y1,y2))
        return np.where(ok,x[a]+(v1-y1)*(x[b]-x[a])/np.where(ok,y2-y1,1.),np.nan)
    ab,bc,ca=edge(a,b),edge(b,c),edge(c,a)
    low=clip(np.ceil(np.fmin(np.fmin(ab,bc),ca)),0,W).astype('i')
    hi=clip(np.ceil(np.fmax(np.fmax(ab,bc),ca)),0,W).astype('i')
    r,u=spans(low,hi)
    h=h[r];v=v[r];a,b,c=i[h],j[h],k[h]
    dx=u.astype('f')-x[a];dy=v.astype('f')-y[a]
    m=(dx*cy[h]-dy*cx[h])/det[h];n=(dy*bx[h]-dx*by[h])/det[h]
    val=z[a]+m*(z[b]-z[a])+n*(z[c]-z[a])
    pix=u+v*W
    buf=np.full(W*H,-1.e6,dtype='f')
    np.maximum.at(buf,pix,val)
    if depth:return buf
    win=(buf[pix]==val)
    return pix[win],np.stack([a[win],b[win],c[win]],1),np.stack([1-m[win]-n[win],m[win],n[win]],1)
def visibility(P,N,I,d,res=500):
    u,v=basis(d)
    p=P@np.column_stack([u,v,d])
    p-=p.min(axis=0)
    scale=(res-5)/p.max(0)[:2].max()
    p=p*scale+2
    W,H=np.ceil(p.max(0)[:2]+3).astype(int)
    buf=raster(p,I,W,H,True)
    # offset sampled surface to avoid self-intersection
    q=p+1.12*(N@np.column_stack([u,v,d]))
    z=buf[np.rint(q[:,0]).astype(int)+np.rint(q[:,1]).astype(int)*W]
    return clip(.9+(q[:,2]-z)*.76,0,1)
def bake(a,rays=26,res=520):
    P,N,I=a['P'],a['N'],a['I']
    ao=np.zeros(len(P));mass=np.zeros_like(ao)
    for j in range(rays):
        y=(j+.5)*2/rays-1
        d=V(cos(j*2.39996)*sqrt(1-y*y),y,sin(j*2.39996)*sqrt(1-y*y))
        weight=np.maximum(0,N@d)
        mass+=weight
        ao+=weight*visibility(P,N,I,d,res)
    ao=ao/np.maximum(mass,.0001)
    x,y=I.ravel(),I[:,[1,2,0]].ravel()
    local=np.bincount(x,weights=ao[y],minlength=len(ao))/np.maximum(np.bincount(x,minlength=len(ao)),1)
    a['A']=(.16+.84*(ao*.72+local*.28)).astype('f')
    return a
def join(parts):
    d={k:np.concatenate([p[k] for p in parts]) for k in ('P','C','N','T','K','A')}
    d['I']=np.concatenate([p['I'].astype('i')+off for off,p in zip(np.cumsum([0]+[len(p['P']) for p in parts]),parts)])
    return d
def headref(d,hat):
    i=d['previewHead']
    ref=np.load('ref/head%d.npz'%i)
    p=ref['P']*1.06;f=ref['I'].astype(int)
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    nc,k=connected_components(coo_matrix((np.ones(f.size),(f.ravel(),np.roll(f,1,1).ravel())),(len(p),len(p))),directed=False)
    skin=['b07a57','c78d64','ac704d','ca936f','ce946d','b97c51','cc9069'][i]
    c=np.tile(rgb(skin),(len(p),1))
    for j in np.argsort(-np.bincount(k))[2:]:
        if (k==j).sum()<3:continue
        c[k==j]=rgb(['666263','251f20','302321','70422a','252123','2e2422','282024'][i])
        mask=k[f[:,0]]==j
        a,b,e=p[f[mask]].transpose(1,0,2)
        if dot(a,np.cross(b,e)).sum()<0:f[mask]=f[mask,::-1]
    n=normal(p.astype(float),f)
    a=join([dict(P=p,C=c,N=n,K=np.zeros(len(p),'B'),T=np.full(len(p),10,'B'),I=f,A=np.ones(len(p))*.93),hat])
    R=rot(Y,d['headYaw'])@rot(X,d['headPitch'])
    a['P']=a['P']@R.T+d['head'];a['N']=a['N']@R.T
    return a
colors=dict(guide='256061',waver='a23d2b',porter='57443b',photographer='927039',sitter_cup='984028',sitter_blanket='424e5b',climber='b8491f',wave_arm='a23d2b')
def render(scene,name,center,height,theta=0,pitch=0,W=620,H=1024,auto=False,ss=1):
    P,N,I,C,T,K,A=[scene[k] for k in ('P','N','I','C','T','K','A')]
    C=C.copy()
    if name in colors:C[K==1]*=rgb(colors[name])
    d=V(sin(theta)*cos(pitch),sin(pitch),-cos(theta)*cos(pitch))
    right=V(cos(theta),0,sin(theta))
    up=np.cross(right,d)
    R=np.column_stack([right,-up,d])
    W0,H0=W,H
    W,H=int(W*ss),int(H*ss)
    scale=H/height
    p=((P-center)@R)*scale
    if auto:p[:,:2]-=.5*(p.max(0)[:2]+p.min(0)[:2])
    p+=V(W*.5,H*.5,0)
    px,ij,w=raster(p,I,W,H)
    L=unit(-right*.88+up*.84+d*.84)
    Rm=unit(right*.94+up*.55-d*.53)
    sh=visibility(P,N,I,L,720)
    def interp(arr):return np.einsum('ij,ijk->ik',w,arr[ij])
    normalpix=unit(interp(N))
    albedo=interp(C)
    ao=np.sum(w*A[ij],1)
    shadow=np.sum(w*sh[ij],1)
    mat=T[ij[:,0]]
    metal=np.isin(mat,[5,12])
    key=clip(normalpix@L,0,1)*(.33+.67*shadow)
    rim=clip(normalpix@Rm,0,1)**1.5
    sky=.42+.36*clip(normalpix@up,-1,1)
    diffuse=key[:,None]*V(2.42,1.69,1.088)+rim[:,None]*V(.58,.93,1.52)+sky[:,None]*V(.50,.66,.97)+V(.115,.147,.175)
    spec=arr([.09,.025,.02,.055,.036,.55,.038,.034,.074,.015,.04,.027,.91,.023,.038])[mat]
    smooth=arr([28,20,12,24,18,55,17,26,38,12,11,15,84,8,17])[mat]
    shine=clip(normalpix@unit(L+d),0,1)**smooth*spec*shadow
    gloss=clip(normalpix@unit(Rm+d),0,1)**(smooth*.65)*spec
    fres=(1-clip(normalpix@d,0,1))**4
    light=diffuse*albedo+shine[:,None]*V(1.23,.87,.61)+gloss[:,None]*V(.78,.97,1.47)+((.016+.26*metal)*fres)[:,None]*V(.76,.87,1.1)
    # broad sky strip in polished materials
    light[metal]+=V(.46,.51,.63)*(np.maximum(0,(normalpix[metal]@up)*2*(normalpix[metal]@d))**2)[:,None]
    light*=ao[:,None]**1.26
    light=light*(1+light*.23)/(1+light*.84)
    u,v=np.meshgrid(np.linspace(-1,1,W,dtype='f'),np.linspace(-1,1,H,dtype='f'))
    bg=(.8+.25*np.exp(-1.6*(u*u+v*v))+.12*v)
    if auto:
        ground=(p[:,1].max()-H*.5)/(H*.5)
        bg-=.41*np.exp(-((v-ground)/.036)**2-u*u*3)
    img=(bg[...,None]*np.array([44,54,67],dtype='f')).astype('B')
    img.reshape(-1,3)[px]=(clip(light,0,1)**(1/2.2)*255).astype('B')
    im=Image.fromarray(img)
    if ss!=1:im=im.resize((W0,H0),Image.Resampling.LANCZOS)
    return im
views=('front','threequarter','side','back','hand','upper','boot')
def shoot(name,scene,d,part='final',ss=1):
    f=Path('preview')/part/name
    f.mkdir(parents=True,exist_ok=True)
    lo,hi=scene['P'].min(0),scene['P'].max(0)
    center=(lo+hi)*.5
    h=(hi[1]-lo[1])*1.085
    upper=arr(d.get('head',d.get('helmetCenter',center)))-Y*.228
    hand=arr(d['handFocus']);boot=arr(d['bootFocus'])
    configs=[(center,h,a,.018,620,True) for a in [0,.71,pi/2,pi]]
    configs+=[(hand,d.get('handSpan',.33),d.get('handAngle',.37),.42,1080,False),(upper,.9,.29,.098,920,False),(boot,d.get('bootSpan',.449),.51,.31,1110,False)]
    imgs=[]
    for j,((o,height,a,b,w,auto),tag) in enumerate(zip(configs,views)):
        if auto:
            proj=scene['P']@V(cos(a),0,sin(a))
            w=max(w,round(np.ptp(proj)*1.12*1000/height))
        im=render(scene,name,o,height,a,b,w,1000,auto,ss)
        im.save(f/(tag+'.jpg'),quality=94,subsampling=0)
        imgs.append(im)
    montage(imgs).save(f/'check.jpg',quality=93)
def montage(imgs):
    a=Image.new('RGB',(1496,1016),'#151c25')
    for j,im in enumerate(imgs):
        w,h=(370,565) if j<4 else (494,444)
        t=im.copy();t.thumbnail((w,h),Image.Resampling.LANCZOS)
        x,y=(j*374,0) if j<4 else ((j-4)*499,570)
        a.paste(t,(x+(w-t.width)//2,y+(h-t.height)//2))
    return a

