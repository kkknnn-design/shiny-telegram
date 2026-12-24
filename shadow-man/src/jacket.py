"""上衣、敞领、拉链与肩背带。肩带沿前胸、肩峰和背部连续取样。"""
from tailor import *
from scipy.interpolate import LinearNDInterpolator

def harness(x,y,z):
    s=z+46+np.sign(z+46)*np.maximum(y-242,0)
    ax=interp(s,[(-500,83),(-260,85),(-90,102),(0,112),(150,108),(270,103),(505,77)])[...,0]
    return s,ax

def shirt():
    h=L(150,648,110); t=h[:,None]; a=rings(192)
    f=cos(a); u=sin(a)
    # 上三圈从颈窝向外摊开，之后转入胸廓
    rx,rz,back,cz,cx,drop=interp(t,[
        (150,88,68,68,-40,0,53),(180,145,76,78,-42,0,56),(220,181,90,87,-46,0,37),
        (257,178,102,96,-48,0,20),(302,176,113,99,-48,0,0),(345,169,111,96,-46,1,0),
        (405,155,100,86,-45,3,0),(486,141,93,78,-44,6,0),(535,137,91,76,-45,8,0),
        (584,140,91,79,-46,9,0),(624,140,87,82,-47,9,0),(648,139,86,84,-48,9,0)]).transpose(2,0,1)
    y=t-11*g((t-194)/41)*u**4+drop*(np.maximum(f,0)**2-.07*np.minimum(f,0)**2)+5*(-u)*ss(315,170,t)
    x=cx+rx*u*(1+.14*f*f)
    z=cz+np.where(f>0,rz,back)*f*(1+.13*u*u)
    z+=g((y-313)/63)*g((abs(x)-72)/56)*ss(0,.6,f)*9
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
    # 纵向分割线、侧片、后背覆肩
    for sg in [-1,1]:
        for a0 in [1.02,1.72,2.23]:
            l=L(222,614,120)
            p.seam(l,sg*(a0+.12*g((l-332)/81)-.075*g((l-519)/70)))
        b=L(0,1.15,60)
        p.seam(223+40*b,sg*b)
        p.seam(280+25*cos(b*2),pi+sg*b)
    collar(p)
    webbing(p,cx)
    return p

def collar(p):
    a=L(.49,2*pi-.49,145)[None]
    t=L(0,1,18)[:,None]
    base,_=p.at(150,a)
    top=vec(72*sin(a),-103-39*np.maximum(cos(a),0)**2,-27+72*cos(a))
    top[...,0]+=np.sign(sin(a))*13*ss(.68,.89,cos(a))
    top[...,2]+=9*ss(.68,.89,cos(a))
    v=mul(base,t)+mul(top,1-t)
    n=normal(v)
    v+=mul(n,3*t*(1-t)+1.3*headlib.noise(v.reshape(-1,3)/42).reshape(v.shape[:2]))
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
        h=L(150,229,28)
        edge=p.at(h,sg*(.024+.466*ss(229,150,h)))[0]
        outer=p.at(h,sg*(.075+.50*ss(229,150,h)))[0]
        flap=mul(v[-1,i],1-L(0,1,28))+mul(edge[-1],L(0,1,28))
        path=edge*.56+flap*.44+Z*2
        grid('panel',path[:,None]*(1-q)+outer[:,None]*q)
        tube('trim',v[:,i],2.1)
        line=np.concatenate([v[:,i],path,p.at(L(230,621,125),sg*.022,1.4)[0]])
        tube('lining',line,3.3)
        stitch(line+Z*3.1,1.03,3.25,'zip')
        b=L(230,615,111)
        p.band('trim',b[:,None],sg*L(.034,.095,6)[None],th=1.55,edge=.46,sew=False)
        stitch(p.at(b,sg*.079,1.8)[0])
    o=p.at(232,0,6)[0]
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
    # 肘关节前弯，截面法线随前臂旋转
    table=[(0,143,178,-52,5,6),(24,158,192,-51,36,43),(65,174,221,-51,57,66),
           (107,188,258,-52,60,66),(164,201,314,-58,55,62),
           (250,227 if right else 219,398,-72 if right else -82,49,55),
           (320,250 if right else 234,467,-84 if right else -103,43,49),
           (375,265 if right else 240,518,-82 if right else -110,43,46)]
    if right:table.extend([(412,273,548,-65,47,48),(451,280,582,-46,45,46),(468,284,597,-38,42,44)])
    else:table.extend([(420,236,559,-94,47,50),(485,222,615,-61,46,49),(565,192,679,-16,38,41),(625,164,722,19,32,34),(649,153,740,29,31,33)])
    h=L(0,table[-1][0],118 if right else 159); t=h[:,None]
    x,y,z,rx,rz=interp(h,table).T
    c=vec(sg*x,-y,z)
    tangent=unit(gaussian_filter(np.gradient(c,axis=0),(8,0)))
    u=unit(np.cross(Z,tangent)); v=unit(np.cross(tangent,u))
    a=rings(76)
    w=c[:,None]+mul(u[:,None],rx[:,None]*sin(a))+mul(v[:,None],rz[:,None]*cos(a))
    p=Panel(w,h)
    end=h[-1]
    hold=np.maximum(ss(end-40,end-25,t),ss(74,21,t))
    inside=g((t-367)/86)*ss(-.6,.8,cos(a))
    under=g((t-183)/63)*ss(.05,1,-sg*sin(a))
    bunch=g((t-end+60)/50)
    ease= .061+.23*under+.275*inside+(.211 if right else .15)*bunch
    p.solve(ease*(1-hold),(.041+.046*inside+.04*bunch)*(1-hold),15+6*bunch,hold,.22,shear=sg*(.33*sin(a-.7)+.21)*g((t-334)/158))
    p.show('shell')
    l=L(34,end-24,126)
    for k in [1,2.27,4.86]:p.seam(l,k*sg+.13*g((l-385)/72),.86)
    b=L(0,2*pi,100)
    p.seam(109-19*cos(b),b,1.48)
    # 肩片与外侧贴袋
    r=L(129,233,32)[:,None]; a=sg*L(.89,2.25,22)
    v=p.band('panel',r+8*cos(a),a,th=3.5)
    p.band('trim',L(129,155,11)[:,None]+8*cos(a),a,3.45,th=2)
    for i in [0,-1]:stitch(v[i]+sg*X*.22)
    p.band('trim',L(end-27,end,10),b[:,None],-.7,th=4,loop=True)
    for k in [end-26,end-3,end]:
        tube('panel',p.at(k,b,2.7)[0],2.1)
    if not right:
        a=rings(64)
        c=curve([[173,-710,9],[152,-738,29],[134,-758,38],[111,-784,26],[93,-815,0]],32)
        d=unit(np.gradient(c,axis=0)); u=unit(np.cross(Z,d)); f=unit(np.cross(d,u))
        v=c[:,None]+mul(u[:,None],26*sin(a))+mul(f[:,None],23*cos(a))
        grid('leather',v,True)
        for i in [13,16,19]:tube('trim',np.vstack([v[i],v[i,0]]),1.4)
        p.band('web',L(end-20,end-6,6),L(.5,2.8,44)[:,None],3.5,th=3,sew=False)
    return p
