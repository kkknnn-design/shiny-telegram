"""上衣、敞领、拉链与肩背带。肩带沿前胸、肩峰和背部连续取样。"""
import tailor
from tailor import *
from scipy.interpolate import LinearNDInterpolator

ZIP=284   # 拉链拉到的位置（沿衣长，毫米）

def harness(x,y,z):
    s=z+46+np.sign(z+46)*np.maximum(y-242,0)
    ax=interp(s,[(-500,83),(-260,85),(-90,102),(0,112),(150,108),(270,103),(505,77)])[...,0]
    return s,ax

def shirt():
    h=L(150,648,110); t=h[:,None]; a=rings(192)
    f=cos(a); u=sin(a)
    # 上三圈从颈窝向外摊开，之后转入胸廓
    rx,rz,back,cz,cx,drop=interp(t,[
        (150,84,66,68,-40,0,53),(172,122,76,74,-41,0,56),(192,152,92,80,-43,0,52),(216,174,111,91,-46,0,39),
        (257,179,124,102,-48,0,20),(302,175,121,106,-48,0,0),(345,167,118,103,-46,1,0),
        (405,155,103,91,-45,3,0),(486,139,92,78,-44,6,0),(535,135,91,76,-45,8,0),
        (584,138,91,79,-46,9,0),(624,140,87,82,-47,9,0),(648,139,86,84,-48,9,0)]).transpose(2,0,1)
    y=t-11*g((t-194)/41)*u**4+drop*(np.maximum(f,0)**2-.07*np.minimum(f,0)**2)
    x=cx+rx*u*(1+.14*f*f)
    z=cz+np.where(f>0,rz,back)*f*(1+.13*u*u)
    z+=g((y-313)/63)*g((abs(x)-72)/56)*ss(0,.6,f)*14-7*g(x/15)*g((y-318)/62)*ss(.3,.8,f)
    z+=ss(-.5,-1,f)*g(x/28)*g((y-360)/156)*6
    p=Panel(vec(x,-y,z),h)
    s,ax=harness(x-cx,y,z)
    belts=np.maximum(ss(30,16,abs(abs(x-cx)-ax)),ss(25,13,abs(y-370))*ss(130,100,abs(x))*ss(.2,.7,f))
    waist=ss(595,616,y)
    hold=np.maximum.reduce([belts,waist,ss(207,161,y),ss(8,0,abs(x-cx))*ss(.1,.6,f)*.66])
    pit=g((y-367-abs(x)*.11)/67)*ss(74,152,abs(x))
    pull=g((y-553+.35*(x-135))/54)*ss(-15,145,x)
    puff=g((y-570)/45)
    ease=.022+.195*pit+.175*puff+.13*pull+.018*g((y-463)/60)
    p.solve(ease*(1-hold),(.028+.048*puff+.05*pit)*(1-hold),15+3*puff,hold,.212,shear=.48*u*g((y-376)/82)+.42*f*g((y-558)/75))
    p.show('shell')
    # 敞领：前片沿襟口剪开，里面不穿打底，直接是皮肤
    v,q,u=tailor.parts['shell'][-1]; C=p.v.shape[1]; h_=p.t[q//C]; a_=(q%C)*2*pi/C; a_=abs((a_+pi)%(2*pi)-pi)
    k=~((a_<.024+.466*ss(ZIP,150,h_)+.6*(.10+.15*ss(ZIP,ZIP-60,h_))).all(1)&(h_<=ZIP+2).all(1)); u=np.asarray(u); tailor.parts['shell'][-1]=(v,q[k],u.reshape(len(q),4,2)[k].reshape(-1,2) if u.ndim==2 else u[k])
    # 纵向分割线、侧片、后背覆肩
    for sg in [-1,1]:
        for a0 in [1.02,1.72,2.23]:
            l=L(222,614,120)
            p.seam(l,sg*(a0+.12*g((l-332)/81)-.075*g((l-519)/70)))
        b=L(0,1.15,60); b=b[b>.024+.466*ss(ZIP,150,223+40*b)+.10+.15*ss(ZIP,ZIP-60,223+40*b)]      # 前覆肩的缝到襟口为止
        p.seam(223+40*b,sg*b)
        p.seam(280+25*cos(b*2),pi+sg*b)
    collar(p)
    webbing(p,cx)
    return p

def collar(p):
    a=L(.49,2*pi-.49,145)[None]
    t=L(0,1,18)[:,None]
    base,_=p.at(150,a)
    # 软立领：贴着脖子，前端自己塌下来外翻，左边塌得多
    f=np.maximum(cos(a),0); s=np.sign(sin(a))
    top=vec(65*sin(a)*(1+.05*f),-117-37*f*f+3*s*f,-31+65*cos(a)*(1+.04*f))
    fold=ss(.50,.90,cos(a))*np.where(s>0,1.,.62)
    mid=.5*(base+top)+vec(4*s*f,3,3*f)
    tip=top+vec(19*s*fold,-13*fold,11*fold)
    rise=mid*.35+top*.65+vec(0,6*fold,0)
    v=mul(base,t**3)+mul(mid,3*t*t*(1-t))+mul(rise,3*t*(1-t)**2)+mul(tip,(1-t)**3)
    n=normal(v)
    v+=mul(n,3.4*headlib.noise(v.reshape(-1,3)/34).reshape(v.shape[:2])*(1-.6*t))
    grid('panel',v)
    grid('lining',v-4*n,flip=True)
    for i in (0,-1):grid('trim',np.stack([v[i],v[i]-4*n[i]]))
    tube('trim',v[0]-1.6*n[0],2.5)
    tube('trim',base[0],2.1)
    stitch(v[2]+n[2]*.35)
    stitch(v[-2]+n[-2]*.35)
    for i,sg in [(0,1),(-1,-1)]:
        # 翻开的三角襟口
        q=L(0,1,13)[None,:,None]
        h=L(150,ZIP,44)
        edge=p.at(h,sg*(.024+.466*ss(ZIP,150,h)))[0]
        flap=mul(v[-1,i],1-L(0,1,44))+mul(edge[-1],L(0,1,44))
        path=edge*.56+flap*.44+Z*2
        # 襟口贴边：等宽一条，顺着衣面走，外侧压一道明线
        a_=(.024+.466*ss(ZIP,150,h))[:,None]+(.10+.15*ss(ZIP,ZIP-60,h))[:,None]*L(0,1,13)[None]
        facing,fn=p.at(h[:,None],sg*a_,1.5); facing=facing+(path-edge)[:,None]*(1-q)**2
        grid('panel',facing)
        tube('trim',facing[:,-1]-.5*fn[:,-1],.9)
        stitch(facing[:,-2]+.4*fn[:,-2])
        tube('trim',v[:,i],2.1)
        line=np.concatenate([v[:,i],path,p.at(L(ZIP+1,621,112),sg*.022,1.4)[0]])
        tube('lining',line,3.3)
        stitch(line+Z*3.1,1.03,3.25,'zip')
        b=L(ZIP+1,615,98)
        p.band('trim',b[:,None],sg*L(.034,.095,6)[None],th=1.55,edge=.46,sew=False)
        stitch(p.at(b,sg*.079,1.8)[0])
    o=p.at(ZIP+3,0,6)[0]
    box('steel',o,X,Y,(12,15,6))
    frame(o-Y*15+Z*5,X,Y,8,24,1.45)
    tube('leather',curve([o-Y*24+Z*5,o-Y*38+Z*7,o-Y*50+Z*4],10),2.4)

def webbing(p,cx):
    x,y,z=p.v.transpose(2,0,1)
    s,ax=harness(x-cx,-y,z)
    sample=LinearNDInterpolator(np.stack([x-cx,s],-1).reshape(-1,2),np.concatenate([p.v,p.n],2).reshape(-1,6))
    # 锁定带下法向，圆顺过肩转弯
    for sg in [-1,1]:
        t=L(-459,462,302)[:,None]
        mid=interp(t,[(-500,83),(-260,85),(-90,102),(0,112),(150,108),(270,103),(505,77)])
        u=sg*(mid[...,0]+L(-17,17,13))
        r=sample(u,np.broadcast_to(t,u.shape))
        v=gaussian_filter(r[:,:,:3],(1.1,.65,0))
        n=unit(gaussian_filter(r[:,:,3:],(1.65,1,0)))
        v=patch('leather',v-.5*n,n,4.8,1.1)
        def slot(h):
            j=np.argmin(abs(v[155:,6,1]+h))+155
            a=unit(v[j,-1]-v[j,0])*sg
            b=unit(v[j-1,6]-v[j+1,6])
            return v[j,6],a,b,unit(np.cross(a,b))
        for h in (293,451):
            o,a,b,c=slot(h)
            frame(o+c*2,a,b,40,23,2.45)
            box('trim',o+c*4,a,b,(35,9,4))
        o,a,b,c=slot(330)
        box('leather',o+3*c,a,b,(37,21,6))
        # 扁底 D 环
        w=L(0,pi,24)
        arc=o-9*b+8*c+mul(a,13*cos(w))-mul(b,17*sin(w))
        tube('steel',[o+13*a+7*c,*arc,o-13*a+7*c,o+13*a+7*c],2.1)
        for h in (251,320,477,585):
            o,a,b,c=slot(h)
            oval('steel',o+c,a,b,2,2,1.18,14)
        # 横向胸带
        b=L(.045,.74,61)[:,None]
        l=L(357,383,9)[None,:]
        p.band('web',l,b*sg,1.6+3.2*ss(.44,.55,b),th=3.1)
        o,a,d,c=slot(371)
        box('trim',o+4*c,a,d,(24,32,7))
    o=p.at(370,0,9)[0]
    box('buckle',o,X,Y,(56,34,10),3)
    for sg in [-1,1]:
        box('steel',o+sg*X*19+Z*4,X,Y,(10,28,5),2)
    box('trim',o+Z*6,X,Y,(19,19,4))
    for j in range(3):box('buckle',o+Z*8+X*(j-1)*4,X,Y,(1.7,14,2),.5)

def sleeve(sg):
    right=sg<0
    tailor.mode='arm' if right else 'body'
    # 肘关节前弯，截面法线随前臂旋转
    # 袖山按袖窿走：截面从竖着的袖窿圈绕腋下扇形转到横着的上臂圈。外缘 (ox,oy)、内缘 (ix,iy)
    fan=np.array([(144,177,132,302,-50,50),(175,190,140,314,-51,58),(205,202,143,324,-52,65),(227,231,145,334,-53,67),
         (239,274,147,344,-54,66),(247,318,149,357,-56,64),(251,362,152,384,-60,61)],float)
    O,I=fan[:,:2],fan[:,2:4]; mid=(O+I)/2; k=np.r_[0,np.cumsum(norm(np.diff(mid,axis=0)))]
    table=[(k[i],*mid[i],fan[i,4],norm(O[i]-I[i])/2,fan[i,5]) for i in range(7)]
    if right:table.extend([(250,212,470,-68,53,59),(292,222,512,-76,54,59),(335,228,552,-61,54,57),(372,232,586,-45,52,52),(390,235,602,-38,51,51)])
    else:table.extend([(250,224,467,-92,52,57),(300,235,513,-108,50,53),(352,220,559,-82,50,54),(420,198,609,-49,46,50),(487,175,662,-16,40,43),(518,165,686,-1,39,41)])
    h=L(0,table[-1][0],104 if right else 138); t=h[:,None]
    x,y,z,rx,rz=interp(h,table).T
    c=vec(sg*x,-y,z)
    tangent=unit(gaussian_filter(np.gradient(c,axis=0),(8,0)))
    u=unit(np.cross(Z,tangent)); v=unit(np.cross(tangent,u))
    d=PchipInterpolator(k,(O-I)/norm(O-I)[:,None])(np.minimum(h,k[-1]))
    d=unit(vec(d[:,0],-sg*d[:,1],0*h)); w=ss(k[-1]-10,k[-1]+75,h)[:,None]          # d 恒指 +x 一侧
    u=unit(d*(1-w)+u*w); v=unit(Z*(1-w)+v*w)
    a=rings(76)
    w=c[:,None]+mul(u[:,None],rx[:,None]*sin(a))+mul(v[:,None],rz[:,None]*cos(a))
    p=Panel(w,h)
    end=h[-1]
    hold=np.maximum(ss(end-40,end-25,t),ss(112,48,t))
    inside=g((t-292-24*sg*sin(a))/66)*ss(-.6,.8,cos(a))
    under=g((t-128)/46)*ss(.05,1,-sg*sin(a))
    bunch=g((t-end+60)/50)
    ease= .061+.23*under+.275*inside+(.211 if right else .15)*bunch
    p.solve(ease*(1-hold),(.041+.046*inside+.04*bunch)*(1-hold),21+7*bunch,hold,.2,shear=sg*(.33*sin(a-.7)+.21)*g((t-270)/140),lean=.8,key=61 if right else 83)
    p.show('shell')
    l=L(66,end-24,126)
    for k in [2.27,4.86]:p.seam(l,k*sg+.13*g((l-300)/72),.86)
    b=L(0,2*pi,100)
    p.seam(105-13*cos(b),b,1.2)
    # 肩片与外侧贴袋
    r=L(122,206,30)[:,None]; a=sg*L(.98,2.1,22)
    v=p.band('panel',r+8*cos(a),a,th=3.5)
    p.band('trim',L(122,144,11)[:,None]+8*cos(a),a,3.45,th=2)
    for i in [0,-1]:stitch(v[i]+sg*X*.22)
    p.band('trim',L(end-27,end,10),b[:,None],-.7,th=4,loop=True)
    for k in [end-26,end-3,end]:
        tube('panel',p.at(k,b,2.7)[0],2.1)
    if not right:
        p.band('web',L(end-20,end-6,6),L(.5,2.8,44)[:,None],3.5,th=3,sew=False)
    tailor.mode='body'
    return p
