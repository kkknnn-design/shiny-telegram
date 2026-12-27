"""牛仔马靴：尖头、斜跟、高筒 V 口，全黑旧皮，同色明线绣纹，配铁马刺。
沿水平楦截面成型，再按足弓把后跟整体抬起；踝部皮褶单独解算。"""
from tailor import *

TOP=307
LIFT=PchipInterpolator([-90,-66,-12,18,52,86,112,165,226],[40,40,38,28,11,1,0,2,11])      # 跟高 40，前掌着地，鞋尖微翘

def last(h,a):
    width,front,back,shape=interp(h,[
        (0,41,226,-66,1),(9,41,226,-66,1),(22,42,223,-67,1),(33,42,212,-67,.98),
        (43,42,188,-66,.92),(53,42,158,-65,.82),(65,42,120,-64,.58),(83,42,80,-61,.26),
        (104,43,60,-60,.08),(135,44,54,-61,0),(175,48,57,-64,0),(235,56,65,-71,0),(280,63,72,-77,0),(TOP,67,76,-80,0)]).transpose(2,0,1)
    z=.5*(front+back+(front-back)*cos(a))
    arch=1-.24*g((z-30)/45)+.10*g((z-104)/42)
    u=sin(a); f=cos(a)
    x=width*u*(1+.17*f*f+shape*(.40*f**4+.07*f*f))*(1+shape*(arch-1))
    return vec(x*(1-.55*ss(88,224,z)),h,z)
def brim(a):
    # 筒口：前后 V 形下凹，两侧高
    d=np.arctan2(sin(a),cos(a)); e=np.arctan2(sin(a-pi),cos(a-pi))
    return TOP-34*g(d/.40)-24*g(e/.42)

def sole():
    a=rings(200); y=L(0,9,9)[:,None]
    v=last(y,a); n=unit(np.cross(np.gradient(v,axis=1),np.gradient(v,axis=0)))
    out=1.4+3.6*ss(38,92,v[...,2])                                                          # 沿条只走前掌一圈，腰窝收细
    wall=v+mul(n,out-1.3*g((y-5.4)/1.1))
    grid('sole',wall,True,True)
    for i in (0,-1):grid('sole',np.stack([wall[i]*[k,1,1] for k in (1,.7,.35,0)]),True,i==-1)
    k=np.arange(200); w=wall[-1]; w=np.vstack([w[130:],w[:71]]); w=w[w[:,2]>30]
    stitch(w-unit(w*[1,0,0]+[0,0,1e-6])*2.0+Y*.5,.55,5.2,'cord')
    # 斜跟：一层层皮叠起来，后缘往前收
    t=L(0,1,34)[:,None]; b=L(-pi/2,pi/2,60)[None]
    W=35-5.5*t; D=56-13*t; zf=-9-4*t-3*sin(pi*t); lay=.55*(abs((t*6)%1-.5)>.42)*(t<.86)
    x=(W-lay)*np.sign(sin(b))*abs(sin(b))**.86; z=zf-(D-lay)*cos(b)**.8
    s=L(1,-1,24)[None,1:-1]; x=np.c_[x,W*s]; z=np.c_[z,zf+2.4*(1-s*s)]
    top=LIFT(z)+1.2; v=vec(x,top*(1-t),z)
    heel=[v]
    return v

def stitches(p,b0,r=.62):
    # 筒面绣纹：层层套着的火焰线，前后片各一组
    t=L(0,1,150)
    for k in range(5):
        w=.98-.155*k; lo,hi=132+11*k,262-13*k
        a=w*np.sin(pi*t)**.72*(1+.26*np.sin(3*pi*t+.4))/1.22; h=lo+(hi-lo)*t+13*np.sin(2*pi*t)*(1-.12*k)
        for s in (-1,1):
            q=p.at(h,b0+s*a,.35)[0]; tube('thread',q,r*(1 if k%2 else .72),6)
    for s in (-1,1):
        h=L(150,214,60); tube('thread',p.at(h,b0+s*.115*np.sin((h-150)/64*pi),.35)[0],r*.8,6)

def spur(p,sg):
    b=L(pi-1.42,pi+1.42,60)[:,None]
    p.band('spur',L(39,52,8)[None]+0*b,b,1.4,th=3.6,edge=1.2,sew=False)
    o,n=p.at(46,pi,5); o=np.asarray(o).reshape(3); c=o-Z*34-Y*3
    tube('spur',curve([o+Z*2,o-Z*10+Y*2,o-Z*24+Y*1,c+Z*4],24),L(4.6,3.0,24),14)
    for s in (-1,1):box('spur',c+X*s*3.6+Z*3,Z,Y,(20,7,2.4),.8)
    # 星轮
    m=10; q=L(0,2*pi,m*4+1); r=np.where(np.arange(m*4+1)%4==0,17.5,np.where(np.arange(m*4+1)%2==0,8.2,10.6)); c=c-Z*7
    ring=lambda e,k:c+X*e+mul(Z,k*r*cos(q))+mul(Y,k*r*sin(q))
    grid('spur',np.stack([ring(-.2,.001),ring(-1.3,.55),ring(-.7,1),ring(.7,1),ring(1.3,.55),ring(.2,.001)]))
    oval('spur',c,Z,Y,3,3,2.2,16)
    # 脚背上的宽皮带和扣
    b=L(-1.75,1.75,90)[:,None]; h=lambda b:93-47*ss(.25,1.75,abs(b))
    p.band('leather',h(b)+L(-9,9,12)[None]*(1+.45*g(b/.5)),b,2.6,th=3.4,edge=.9)
    o,n=p.at(h(np.array(.86)),sg*.86,8); o,n=[np.asarray(i).reshape(3) for i in (o,n)]; u=unit(np.cross(Y,n)); w=np.cross(n,u)
    frame(o,u,w,25,23,2.0,'spur'); box('spur',o+u*1,u,w,(3,20,2.6),1)
    for s in (-1,1):
        o,n=p.at(47,s*1.72,7); o,n=[np.asarray(i).reshape(3) for i in (o,n)]; u=unit(np.cross(Y,n)); oval('spur',o,u,np.cross(n,u),4.6,4.6,2.0,20)

def boot(sg):
    first={k:len(x) for k,x in parts.items()}
    heel=sole()
    h=np.r_[L(8,60,30,endpoint=False),L(60,84,18,endpoint=False),L(84,TOP,84)]
    a=rings(132); y=h[:,None]
    p=Panel(last(y,a),h,-1)
    ankle=g((y-112+13*sin(a)+10*cos(a))/36); slouch=g((y-190+22*sin(a+1.1*sg))/52)
    hold=np.maximum(ss(70,46,y),ss(262,298,y))
    p.solve((.17*ankle+.055*slouch)*(1-hold),(.040*ankle+.022*slouch)*(1-hold),10,hold,.25,78,shear=sg*.31*cos(a+.73),amp=7)
    s=L(0,1,150)[:,None]; b=L(0,2*pi,161)[None]
    top=brim(b)
    v,n=p.at(8+(top-8)*s,b)
    grid('hide',v[:,:-1],True,True)
    # 筒口滚边、里皮、两侧提环
    e,m=p.at(top[0],b[0]); tube('leather',e,2.3,10); stitch(p.at(top[0]-6,b[0],.4)[0],.5,4.6)
    grid('lining',np.stack([e+0*m,e-4*m,e-5*m-Y*46]))
    for c in (pi/2,3*pi/2):
        p.band('leather',L(243,TOP+1,30)[:,None],c+L(-.17,.17,12)[None],.6,th=2.4)
        o,q=p.at(TOP,c); o,q=[np.asarray(i).reshape(3) for i in (o,q)]; u=unit(np.cross(Y,q))
        t=L(0,pi,22)[:,None]; loop=o+q*(1-3.5*(1-cos(t)))+Y*17*sin(t)**.8
        grid('leather',loop[:,None,0,:]+mul(np.broadcast_to(u,(22,9,3)),L(-11,11,9)[None])) if False else grid('leather',(loop[:,None]+u*L(-11,11,9)[None,:,None]))
        for d in (-.028,.028):tube('leather',p.at(L(96,TOP-2,90),c+d,.4)[0],1.35,8)              # 侧缝滚条
        stitch(p.at(L(96,240,60),c+.075,.4)[0],.42)
        stitch(p.at(L(96,240,60),c-.075,.4)[0],.42)
    # 鞋面片：前面一道舌形尖峰；后跟护片
    b=L(-1.5,1.5,120); up=74+46*g(b/.33)+9*g((abs(b)-.95)/.3); low=9+0*b
    v=p.band('leather2',(low+(up-low)*L(0,1,46)[:,None]),b[None],.3,th=1.7,edge=.7,sew=False)
    for d in (4,7.5):stitch(p.at(up-d,b,2.4)[0],.46)
    b=L(pi-1.55,pi+1.55,100); up=88+34*g((b-pi)/.36)-14*g((abs(b-pi)-1.2)/.5); low=9+0*b
    p.band('leather2',(low+(up-low)*L(0,1,40)[:,None]),b[None],.6,th=1.9,edge=.7,sew=False)
    for d in (4,7.5):stitch(p.at(up-d,b,2.9)[0],.46)
    # 鞋头绣花
    for k in range(4):
        t=L(-1,1,80); c=(.62-.13*k)*t; q=p.at(48+7.5*k+(20-3*k)*(1-abs(t)**1.3)-5*np.cos(3*pi*t)*(1-abs(t)),c,2.4)[0]
        tube('thread',q,.5,6)
    stitches(p,0); stitches(p,pi)
    spur(p,sg)
    # 抬跟 → 足尖外展 → 筒随胫骨倾斜
    a=np.radians(13 if sg>0 else -30)
    def place(v,lift=True):
        x,y,z=v.T
        if lift:
            k=ss(26,112,y); y=y+(1-k)*LIFT(np.clip(z,-90,226))+k*40
        t=np.maximum(0,y-94)/408
        return vec((97 if sg>0 else -176)+x*cos(a)+z*sin(a)+t*(4 if sg>0 else 42),
                   y-1668,(-66 if sg>0 else -42)+z*cos(a)-x*sin(a)+t*(26 if sg>0 else 39))
    for k,lst in parts.items():
        for i in range(first.get(k,0),len(lst)):lst[i]=(place(lst[i][0]),*lst[i][1:])
    n=len(parts.get('heel',[])); grid('heel',heel,True); grid('heel',np.stack([heel[-1],heel[-1]*[.001,1,1]]),True)
    for i in range(n,len(parts['heel'])):parts['heel'][i]=(place(parts['heel'][i][0],False),*parts['heel'][i][1:])
