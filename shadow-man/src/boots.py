"""高帮系带靴。沿水平楦截面成型，踝筒单独解算皮褶，沿条和齿块共用掌跟轮廓。"""
from tailor import *

def last(h,a):
    # 从底到筒口，前掌宽、腰窝收窄，脚背先陡后缓
    width,front,back,shape=interp(h,[
        (0,46,203,-75,1),(31,46,203,-75,1),(52,45,200,-74,1),
        (65,44,186,-72,.96),(73,43,158,-70,.86),(82,43,118,-68,.63),
        (100,44,78,-64,.26),(121,45,59,-62,.08),(153,46,53,-60,0),
        (188,47,54,-61,0),(245,52,58,-65,0),(297,56,62,-70,0),(323,58,64,-71,0)]).transpose(2,0,1)
    z=.5*(front+back+(front-back)*cos(a))
    arch=1-.21*g((z-33)/47)+.09*g((z-120)/47)
    u=sin(a); f=cos(a)
    x=width*u*(1+.17*f*f+shape*(.52*f**4+.09*f*f))*(1+shape*(arch-1))
    return vec(x,h,z)

def sole():
    a=rings(152)
    y=L(9,32,14)[:,None]
    v=last(y,a)
    n=unit(np.cross(np.gradient(v,axis=1),np.gradient(v,axis=0)))
    wall=v+mul(n,4.4+1.8*g((y-12)/2)-1.1*g((y-24)/1.4))
    grid('rubber',wall,True,True)
    for i in [0,-1]:
        grid('rubber',np.stack([wall[i],wall[i]*[.0001,1,.0001]]),True)
    for i in [2,8,12]:
        tube('rubber',np.vstack([wall[i],wall[i,0]]),1.28)
    stitch(np.vstack([wall[-2],wall[-2,0]]),.56,5,'cord')
    # 防滑齿断开跟、腰、掌
    for z in [-67,-51,-35,-19,47,65,83,101,119,137,155,173,190]:
        k=np.argsort(wall[0,:77,2])
        w=np.interp(z,wall[0,k,2],wall[0,k,0])
        for sg in (-1,1):
            u=unit(X+sg*.28*Z)
            box('rubber',sg*X*(w-9)+Z*z+Y*6,u,np.cross(u,Y),(22,13,12),1.55)
            if w>26:box('rubber',sg*X*(w-20)*.52+Z*z+Y*5.5,u,np.cross(u,Y),(w-22,10,11),1.2)

def boot(sg):
    sole()
    h=np.r_[L(26,65,13,endpoint=False),L(65,90,22,endpoint=False),L(90,323,68)]
    a=rings(104); y=h[:,None]
    p=Panel(last(y,a),h,-1)
    ankle=g((y-147+12*sin(a))/43)
    hold=np.maximum(ss(111,80,y),ss(264,306,y))
    p.solve(.22*ankle,.042*ankle,10,hold,.235,78,shear=sg*.31*cos(a+.73))
    p.show('hide')
    b=L(0,2*pi,160)[:,None]
    p.band('leather',L(298,323,10),b,th=4.3,edge=1.35,loop=True)
    v,n=p.at(323,b[:,0])
    grid('lining',np.stack([v+4*n,v-17*n,v-17*n-Y*16]))
    tube('leather',v,3)
    # 鞋头和护跟
    b=L(-1.29,1.29,85)
    y=32+L(0,1,29)[:,None]*(48*(1-(b/1.29)**2))
    v=p.band('leather',y,b,th=1.65,edge=.6,sew=False)
    tube('hide',v[-1],1.1)
    stitch(v[-3]+Y*.41,.42)
    b=L(1.67,2*pi-1.67,87)
    y=L(33,114,30)[:,None]-25*abs(b-pi)/1.55
    p.band('leather',np.maximum(30,y),b,th=2.5)
    p.seam(y[-1],b,1.25)
    p.band('web',L(92,323,79)[:,None],L(pi-.19,pi+.19,10),2.2,th=2.8)
    # 鞋舌、鞋耳和金属孔
    h=L(84,304,103)[:,None]
    p.band('panel',h,L(-.39,.39,21),1.2,th=2.7)
    for s in [-1,1]:
        a=L(.26,.84,18)*s
        v=p.band('leather',h+12*abs(a)*ss(112,83,h),a,1.5,th=4)
        p.seam(L(154,296,52),s*1.95,1.24)
    levels=[86,94,107,126,148,172,196,221,246,270,292]
    for i,h in enumerate(levels):
        for s in [-1,1]:
            o,n=p.at(h,s*.449,6.4)
            u=unit(np.cross(Y,n)); w=unit(np.cross(n,u))
            oval('steel',o,u,w,4.45,4.45,1.33,21)
            oval('lining',o,u,w,2.35,2.35,1.25,16)
            if i+1<len(levels):
                t=L(0,1,27)
                a=s*.449*(1-2*t)
                path=p.at(h+(levels[i+1]-h)*t,a,6+ss(0,.16,t)*ss(1,.84,t)*(4+s*2.45))[0]
                tube('cord',path,2.24,9)
    for s in [-1,1]:
        o=p.at(292,s*.449,7)[0]
        tube('cord',curve([o,o+Z*6,vec(3*s,286,75),vec(13*s,274,77),vec(34*s,269,64),vec(38*s,283,63),vec(19*s,286,75),vec(0,281,80),vec(11*s,251,74),vec(19*s,231,72)],48),2.17)
    # 足尖外展；筒随胫骨倾斜
    a=np.radians(13 if sg>0 else -30)
    def place(v):
        x,y,z=v.T
        t=np.maximum(0,y-94)/408
        return vec((97 if sg>0 else -176)+x*cos(a)+z*sin(a)+t*(4 if sg>0 else 42),
                   y-1668,(-66 if sg>0 else -42)+z*cos(a)-x*sin(a)+t*(26 if sg>0 else 39))
    for k,lst in parts.items():
        for i,(v,q) in enumerate(lst):
            if v[:,1].mean()>-100:lst[i]=(place(v),q)
