"""左右裤片在裆缝合拢，袋口、膝补片和腿挂沿布面落位。"""
from tailor import *

def belt():
    t=L(611,660,13)
    a=rings(192)
    v=vec(9+143*sin(a)*(1+.13*cos(a)**2),-t[:,None]+3*sin(a),-47+90*cos(a)*(1+.13*sin(a)**2))
    p=Panel(v,t)
    b=L(0,2*pi,191)[:,None]
    p.band('leather',t,b,th=6,edge=1.65,loop=True)
    for k in [611,660]:
        v,n=p.at(k,b[:,0])
        grid('leather',np.stack([v+6*n,v-5*n,v-7*n+Y*(-7 if k==611 else 7)]))
    for i in [-2.7,-2.1,-1.46,-.66,.69,1.53,2,2.7]:
        p.band('web',t[:,None],L(i-.077,i+.077,8),4.65,th=4.8,edge=1)
    for i in [-1.05,-.91,.44,.55,.94,1.08,1.24]:
        o,n=p.at(635,i,5.2)
        oval('buckle',o,np.cross(Y,n),Y,3.2,3.2,1.1)
    o=np.array([9,-635,53])
    box('buckle',o,X,Y,(86,49,13),5)
    frame(o+Z*6,X,Y,80,45,2.4)
    for sg in [-1,1]:
        box('steel',o+sg*X*29+Z*7,X,Y,(12,30,5),2)
        for k in [-1,1]:box('trim',o+sg*X*29+Y*10*k+Z*10,X,Y,(8,4,2))
    box('leather',o+Z*8,X,Y,(36,34,6),3)
    box('buckle',o+Z*12,X,Y,(22,17,3),1.4)

def leg(sg):
    right=sg<0
    h=L(632,1386,186)
    t=h[:,None]; a=rings(112)
    x,z,rx,rz=interp(t,[
        (632,74,-48,74,88),(730,80,-50,81,98),(812,85,-46,84,99),
        (882,94,-32 if right else -39,83,93),(984,110 if right else 94,-14 if right else -38,77,84),
        (1108,128 if right else 100,20 if right else -32,63,69),(1165,134 if right else 101,27 if right else -31,59,65),
        (1218,141 if right else 102,12 if right else -46,59,64),(1284,148 if right else 101,-9 if right else -55,62,69),
        (1322,152 if right else 100,-20 if right else -56,66,75),(1344,153 if right else 100,-21 if right else -55,72,82),
        (1357,153 if right else 99,-21 if right else -55,71,81),(1367,153 if right else 99,-21 if right else -55,65,75),(1386,153 if right else 99,-21 if right else -55,58,68)]).transpose(2,0,1)
    # 裤脚：罩过靴口，再往里折回靴筒；罩得深浅不一
    sag=6*g((a-2.4-sg*.7)/1.0)-4*g((a-(.3 if right else 5.9))/.7)
    fall=interp(h,[(632,632),(1322,1322),(1344,1345),(1357,1357),(1367,1358),(1386,1343)])+ss(1300,1345,t)*ss(1386,1367,t)*sag
    # 上段把环的内侧收成前后共用的一条裆缝
    u=(a+pi/2)%(2*pi)-pi/2
    b=np.clip((u+pi/4)*2/3,0,pi)
    j=ss(752,871,t)
    cx=9-7*ss(650,865,t)
    wide=141+26*ss(637,769,t)
    px=cx+sg*(wide*sin(b)*(1+.115*cos(b)**2)*(1-j)+(x+rx*sin(a))*j)
    depth=np.where(cos(b)>0,88+7*ss(655,782,t),86+26*ss(650,788,t))
    mid=-46-4*ss(662,762,t)+depth*cos(b)*(1+.14*sin(b)**2)
    mid=np.where(u<-.7854,-49+depth*ss(-pi/2,-pi/4,u),mid)
    mid=np.where(u>pi*1.25,-49-depth*ss(1.5*pi,pi*1.25,u),mid)
    pz=mid*(1-j)+(z+rz*cos(a))*j
    # 袋内拳掌撑开面料
    if not right:
        # 袋口斜线以下的布被手撑起，指节处再鼓一排；袋口上方贴着胯
        lip=(t-668)/119-(u-.37)/.87
        fist=g((t-806-26*(u-.7))/62)*g((u-.62)/.45)
        knuckle=sum(g((t-846-9*i)/10)*g((u-.93+.17*i)/.075) for i in range(4))
        push=(31*fist+4.5*knuckle)*ss(-.03,.05,lip)-5*g((lip+.12)/.1)*g((t-735)/50)
        px+=.62*push; pz+=.80*push
    v=vec(px,-fall,pz)
    p=Panel(v,h,sg)
    inseam=ss(.11,-.024,np.minimum(b,pi-b))*ss(876,805,t)
    pin=np.maximum.reduce([np.broadcast_to(ss(678,654,t),v.shape[:2]),np.broadcast_to(ss(1346,1362,t),v.shape[:2]),inseam])
    if not right:pin=np.maximum(pin,g(lip/.05)*g((t-735)/60)*.9)
    if right:
        for l in (894,1000):
            pin=np.maximum(pin,ss(29,15,abs(t-l)))
    crotch=g((t-817-53*sin(a))/69)*ss(1,-.22,sin(a))
    knee=g((t-1172-24*sin(a+.6*sg))/62)*ss(.68,-.9,cos(a))
    ankle=g((t-1296-20*sin(a-1.1*sg))/52)
    # 承重的左腿绷得平一些，松着的右腿堆得多
    loose=1.12 if right else .78
    ease=loose*(.026+.17*crotch+.19*knee+.20*ankle+.05*g((t-1080)/50))
    p.solve(ease*(1-pin),(.036+.049*knee+.055*ankle+.043*crotch)*(1-pin),19+11*ankle,pin,.19,
            shear=.27*sg*g((t-1120)/103)-.38*sg*cos(a)*g((t-1286)/64)+.43*cos(a)*g((t-815)/78),lean=1.0,key=113 if right else 29,amp=9)
    p.show('pants')
    u=L(650,1349,162)
    for i in [1.58,1.67,4.71]:p.seam(u,i,1.04)
    # 斜插袋嵌条
    d=L(0,1,48)[:,None]; w=L(-.061,.061,8)
    if right:
        for k,mat in [(-.061,'lining'),(.046,'panel')]:
            p.band(mat,663+119*d-62*w,.37+.87*d+w+k,1,th=4 if mat=='panel' else 2,edge=.92)
    else:
        d=L(0,1,70)
        q,n=p.at(676+119*d,.37+.87*d,1.4)          # 撑开的袋口滚边
        tube('panel',q,2.6); stitch(q+unit(np.cross(n,np.gradient(q,axis=0)))*6+n*.4)
    # 加固膝片，棱线沿髌骨两侧走
    a=L(-.84,.84,28)
    t=L(1092,1224,40)[:,None]+19*abs(a)
    v=p.band('panel',t,a,th=1.9,edge=.67)
    for i in [1,-2]:stitch(v[i]+.2*Z)
    for k in [1104,1207]:p.seam(k+20*abs(a),a,.86)
    p.band('panel',L(701,724,8),L(2.05,3.14,46)[:,None],th=2.6)
    if right:holster(p)
    else:
        # 左腿扁平工装袋
        a=L(.96,2.18,28)
        r=L(858,1014,47)[:,None]
        p.band('panel',r,a,th=6)
        p.band('trim',L(854,893,12)[:,None]+6*g((a-1.55)/.39),a,5.5,th=3.5)
        for b in [1.16,1.97]:
            o,n=p.at(880,b,9)
            oval('buckle',o,np.cross(Y,n),Y,3,3,1.48)
    return p

def holster(p):
    for k in [894,1000]:
        b=L(0,2*pi,130)[:,None]
        p.band('web',L(k-16,k+16,9),b,th=4.8,edge=.88,loop=True)
        o,n=p.at(k,.35,8)
        a=unit(np.cross(Y,n))
        box('buckle',o,a,Y,(39,36,10),3)
        frame(o+n*4,a,Y,33,30,1.9)
        for i in [-1,1]:box('steel',o+a*(10*i)+n*6,a,Y,(5,21,4),1)
    p.band('leather',L(642,932,84)[:,None],L(1.25,1.64,12),2,th=5)
    a=L(.82,1.98,27)
    p.band('leather',L(852,1023,55)[:,None],a,4,th=7)
    p.band('buckle',L(880,1010,38)[:,None],L(.91,1.87,20),10,th=14)
    p.band('leather',L(866,907,14)[:,None],a,3,th=23)
    for h in [878,987]:
        p.band('web',L(h,h+10,5)[:,None],L(.85,1.93,22),24,th=3,edge=.45,sew=False)
    for i in [1.07,1.7]:
        o,n=p.at(887,i,27)
        oval('steel',o,unit(np.cross(Y,n)),Y,4,4,1.6)
    o,n=p.at(802,1.44,8)
    frame(o,np.cross(Y,n),Y,43,25)
def trousers():
    belt()
    for sg in [-1,1]:leg(sg)
