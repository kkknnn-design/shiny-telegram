"""其余的人：背夫、摄影师、坐着喝茶的、裹毯子的、登山者。做法同 actors.py。"""
from actors import *
def hips(m,hip,w=.165,d=.122,col='393d46',mat=1,lo=-.10,hi=.06):
    x,y,z=hip
    m.loft([[y+lo,w*.70,d*.66,x,z+.004],[y+lo*.55,w*.97,d*.90,x,z+.002],[y,w*1.02,d,x,z],[y+hi,w*.90,d*.92,x,z]],mat,col,s=30,e=.86)
def seat_leg(m,hip,foot,knee,yaw,side,col,style,radii=(.092,.079,.074),seed=3.,scale=1,boot_pitch=0):
    m.group='boots%d'%side
    ank=boot(m,foot,yaw,style,side,scale=scale,pitch=boot_pitch)
    m.group='pants'
    return limb(m,arr(hip)+V(side*.082,.004,-.01),knee,ank,radii,'pants',seed+side*1.9,col,0,False,side)

# —— 背夫：竹背篓靠额带吊着，人往前倾，右手拄 T 形木杖
def weave(m,base,h,rb,rt,axis=Y,n=30,rows=15,sq=.80):
    """竹篾编的篓：横篾一圈圈上下穿，竖篾交错；口沿两道粗藤。"""
    base=arr(base)
    def rad(f):return rb+(rt-rb)*f**.86
    a=np.arange(96)*2*pi/96
    for j in range(rows):
        f=(j+.5)/rows; r=rad(f)+.0034*cos(n*.5*a+pi*(j%2))+.002*sin(3*a+j)
        q=base+np.stack([r*power(cos(a),sq),f*h+.0025*sin(5*a+j*2),r*.90*power(sin(a),sq)],1)
        m.tube(q,h/rows*.46,7,rgb('b08a4e')*(.80+.10*((j*7)%5)/2),s=6,u=Y,flat=.30,loop=True,w=1.1,l=2 if j%2==0 else 1,sh=(.86+.14*cos(n*.5*a+pi*(j%2)))[:,None])
    for i in range(n):
        b=2*pi*i/n; f=np.linspace(0,1,19)
        r=rad(f)-.0042*cos(pi*(f*rows-.5)+pi*i)
        q=base+np.stack([r*power(cos(b),sq),f*h,r*.90*power(sin(b),sq)],1)
        m.tube(q,.0095,7,rgb('9a763f')*(.86+.16*((i*5)%7)/6),s=5,u=unit(V(-sin(b),0,cos(b))),flat=.28,l=1,w=.9)
    for f,rr in [(0.,.011),(1.,.014),(.965,.010)]:
        r=rad(f)
        m.ring(base+Y*f*h,r,r*.90,rr,7,'7d5a2c',u=X,v=Z,n=40,s=7,e=sq,l=2 if rr>.0105 else 1)
    # 里层：挡住空隙，让篓子不透光
    m.loft([[.004,rb*.90,rb*.82],[h*.5,rad(.5)*.955,rad(.5)*.86],[h*.97,rad(.97)*.955,rad(.97)*.86]],7,'4d3719',s=26,e=sq,w=.6,warp=lambda p,t:p+base)
def bundle(m,cen,r,col,mat=2,seed=1.,tie=True):
    cen=arr(cen);r=arr(r)
    a,b=np.meshgrid(np.arange(34)*2*pi/34,np.linspace(-pi/2,pi/2,20)[1:-1])
    f=1+.045*sin(3*a+2*b+seed)+.030*sin(7*a-5*b+seed*2)+.022*sin(12*a+3*sin(4*b+seed))*cos(b)
    p=cen+np.stack([cos(a)*cos(b),sin(b),sin(a)*cos(b)],-1)*r*f[...,None]
    m.skin(p,mat,col,w=1.1,sh=.82+(f-1)*3.2+.18,caps=cen+np.array([[-1],[1]])*Y*r*.97)
    if tie:
        t=np.arange(30)*pi/15
        for u,v in [(X,Y),(Z,Y)]:
            m.tube(cen+(1.02*cos(t))[:,None]*u*r+(1.03*sin(t))[:,None]*v*r,.0055,11,'c8b48a',s=6,loop=True,l=1)
def porter():
    m=Model()
    hip=V(0,.818,.045); lean=.23
    legs={}
    for s,foot,knee,yaw in [(1,(.118,0,-.080),(.126,.470,-.085),-.20),(-1,(-.112,0,.120),(-.120,.474,.045),.22)]:
        m.group='boots%d'%s
        ank=boot(m,foot,yaw,2,s,scale=.965)
        m.group='pants'
        legs[s]=limb(m,hip+V(s*.080,.012,0),knee,ank,(.098,.086,.082),'pants',5+s*1.7,'4a4436',0,False,s)
    m.group='body'
    hips(m,hip,.158,.118,'4a4436')
    st=m.mark()
    h=.585
    # 毛衣在里，羽绒背心在外
    m.loft([[-.052,.176,.138],[-.030,.178,.139],[.01,.166,.128],[.06,.148,.108],[.16,.128,.096],[.33,.130,.098],[.45,.128,.090],[.52,.110,.080],[.565,.088,.074]],2,'7a4a34',s=40,e=.92,sh=.92+.09*cos(np.arange(40)[None,:]*2*pi/40*20)+0*np.arange(9)[:,None],warp=lambda p,t:p*(1+.012*sin(5*t+30*p[...,1])[...,None]*V(1,0,1)))
    at=jacket(m,h,.985,1.02,'vest',1.4,.012,False,-.004)
    scarf(m,h,'7a5a2e',False)
    # 额带的两根绳子从篓底绕上来，另一头在额头
    R=rot(X,-lean)   # 负角 = 往前（-z）倾
    bask=V(0,.080,.315)
    weave(m,bask,.56,.128,.222)
    bundle(m,bask+V(-.060,.60,-.015),(.128,.105,.120),'6b2f2a',2,1.3)
    bundle(m,bask+V(.085,.585,.045),(.105,.088,.105),'39505a',1,2.9)
    q=np.linspace(-.185,.185,21)
    roll=bask+V(0,.735,.01)
    for j in range(3):
        a=np.linspace(0,2*pi*.94,26)
    m.tube([roll+X*x for x in (-.205,-.200,-.10,0,.10,.200,.205)],[.050,.062,.066,.067,.066,.062,.050],9,'3f6a8c',s=26,u=Y,w=1.2,sh=arr([.7,.9,1,.98,1,.9,.7])[:,None])
    for x in (-.115,.115):
        a=np.arange(28)*pi/14
        m.band(roll+np.stack([0*a+x,.071*cos(a),.071*sin(a)],1),.020,.006,X,11,'22262b',loop=True)
    for x in (-.02,.0,.02):pass
    m.move(st,hip,R)
    # 头跟着往前探，脖子绷着
    head=hip+R@V(0,h+.108,.004)+V(0,.004,-.022)
    neckseal(m,head)
    # 额带：宽带压在额头上沿，两根绳拉到篓底
    m.group='strap'
    k=1.06
    a=np.linspace(-1.42,1.42,25)
    fr=head+np.stack([.104*k*sin(a),.072+0*a+.010*cos(a),-.112*k*cos(a)+.012],1)
    m.band(fr,.040,.0065,unit(Y+.12*Z),11,'b99b62',w=2.2)
    m.band(fr+np.stack([.003*sin(a),0*a,-.003*cos(a)],1),.012,.0045,Y,11,'7e3a2a',l=1)
    for s in (-1,1):
        end=hip+R@(bask+V(s*.150,.20,-.050)); mid=hip+R@V(s*.158,h-.02,.165)
        q=path([fr[0 if s<0 else -1],fr[0 if s<0 else -1]*.55+mid*.45+V(s*.010,.004,0),mid,end],22)
        for j in range(2):
            t=np.arange(22)*1.15+pi*j
            m.tube(q+.0042*np.stack([cos(t),0*t,sin(t)],1),.0052,11,['c2a873','a78b55'][j],s=6,l=2-j)
    # 右手拄杖，左手勾着绳子
    top=V(.235,.905,-.300)
    m.group='sticks'
    foot=V(.268,.0,-.335)
    m.tube([foot,foot+(top-foot)*.03,foot+(top-foot)*.33,foot+(top-foot)*.70,top],[.011,.015,.0175,.0165,.018],6,'6d4826',s=11,w=1.4,smooth=18,sh=.92+.09*sin(np.arange(18)*2.1)[:,None])
    m.tube([top+V(-.012,.018,.092),top+V(-.004,.026,.045),top+Y*.022,top+V(.003,.024,-.045),top+V(.008,.012,-.088)],[.012,.018,.021,.018,.012],6,'7d5630',s=11,w=1.8,smooth=15)
    m.tube([foot,foot+Y*.022],[.0165,.0165],5,'6b6a66',s=10,l=1)
    m.group='sleeves'
    sh={s:hip+R@V(s*.172,.488,.002) for s in (-1,1)}
    wr=top+V(.004,.050,.062)
    limb(m,sh[1],V(.262,1.066,-.028),wr,(.070,.058,.045),'wool',2.1,'7a4a34',0,side=1)
    m.group='hands'
    bar=[top+V(.004,.026,.036-.0235*i) for i in range(4)]
    tg=[[b+V(-.028,.012,0),b+V(-.031,-.012,0),b+V(-.013,-.026,0),b+V(.010,-.022,.002)] for b in bar]
    tg.append([top+V(-.020,.040,.052),top+V(-.034,.022,.040),top+V(-.030,-.004,.030)])
    hand(m,wr,[-.16,-.28,-.94],[.0,-.10,-.99],[-.45,-.88,0],color='8a5b3c',mat=10,sc=.98) if False else hand(m,wr+V(0,-.004,0),[-.35,-.42,-.55],[.10,-.10,-.98],-Y,mode='grip',color='3e4a3a',mat=2,sc=1.0,targets=tg)
    # 左手抓住额带绳
    ql=hip+R@V(-.150,h-.075,-.06)
    wl=ql+V(-.012,-.062,-.045)
    m.group='sleeves'
    limb(m,sh[-1],V(-.292,1.052,-.060),wl,(.070,.058,.045),'wool',-1.2,'7a4a34',0,side=-1)
    m.group='hands'
    hand(m,wl,[.12,.80,.35],[-.85,.10,.25],[.30,-.10,.95],mode='grip',color='3e4a3a',mat=2,sc=1.0)
    return m,meta(head,1.60,5,3,wr+V(-.01,0,-.05),(.0,.143,-.05),.05,-.06,bootSpan=.60,handAngle=.5)

# —— 摄影师
def camera(m,c,R):
    st=m.mark()
    m.box((0,0,0),(.148,.098,.052),8,'1d1e22',rad=.011,w=2.4)
    m.box((-.052,-.004,-.026),(.044,.092,.040),4,'17181b',rad=.012,w=2)           # 手柄
    m.loft([[.046,.031,.026],[.066,.030,.026],[.082,.020,.021],[.085,.010,.012]],8,'1d1e22',s=18,e=.72,w=2,warp=lambda p,t:p+V(.006,0,-.006))
    m.box((.006,.055,.026),(.036,.026,.018),4,black,rad=.006,l=1)
    m.box((0,-.002,.028),(.082,.058,.004),12,'2b3a4a',rad=.002,l=1)
    for x,r in [(-.056,.010),(.050,.013)]:m.tube([(x,.047,-.004),(x,.060,-.004)],r,5,'3a3b40',s=12,l=1)
    m.tube([(-.060,.040,-.044),(-.060,.050,-.046)],.006,5,'8d2f22',s=9,l=1)
    # 镜头：白色长焦，几段粗细，两道胶圈，外面套遮光罩
    seg=[(-.024,.034,'26272b',5),(-.034,.036,'26272b',5),(-.036,.040,'c9c6bd',8),(-.088,.041,'c9c6bd',8),(-.092,.046,'c9c6bd',8),(-.212,.048,'c9c6bd',8),(-.216,.049,'1f2023',4),(-.246,.049,'1f2023',4)]
    for a,b in [(0,2),(2,4),(4,6),(6,8)]:
        m.tube([(0,0,seg[a][0]),(0,0,seg[b-1][0])],[seg[a][1],seg[b-1][1]],seg[a][3],seg[a][2],s=24,w=2)
    for z in (-.108,-.176):
        for j in range(6):m.tube([(0,0,z-.0075*j+.018),(0,0,z-.0075*j+.0225)],.0505,4,'202124',s=22,l=1 if j%2 else 2)
    m.tube([(0,0,-.079),(0,0,-.0805)],.0445,5,'a5321f',s=24,l=1)
    r=arr([.052,.054,.059,.0605,.0565,.049,.046]);z=arr([-.236,-.246,-.330,-.331,-.330,-.250,-.249])
    m.tube([(0,0,v) for v in (-.234,-.246,-.290,-.332)],[.0515,.0535,.057,.060],8,'222327',s=26,w=2)
    m.tube([(0,0,-.3325),(0,0,-.3340)],.054,12,'1b2c40',s=24,w=2)
    m.box((0,-.060,-.118),(.030,.030,.070),5,'2c2d31',rad=.006,l=1)
    m.move(st,c,R)
def photographer():
    m=Model()
    hip=V(.012,.862,.018); h=.615
    legs={}
    for s,foot,knee,yaw in [(1,(.150,0,.030),(.138,.498,-.010),-.30),(-1,(-.128,0,-.045),(-.120,.500,-.055),.12)]:
        m.group='boots%d'%s
        ank=boot(m,foot,yaw,1,s,scale=1.0)
        m.group='pants'
        legs[s]=limb(m,hip+V(s*.084,.014,0),knee,ank,(.099,.081,.077),'pants',4+s*2.3,'33383d',0,False,s)
    m.group='body'
    hips(m,hip,.164,.122,'33383d')
    st=m.mark()
    jacket(m,h,1.02,1.02,'shell',.6,-.085,True,.010)
    packs(m,h,1.02,1.02,'photo')
    tripod(m,h)
    m.move(st,hip,rot(X,.035))
    head=hip+V(0,h+.103,-.054)
    neckseal(m,head)
    cam=V(.010,1.232,-.262); R=rot(Y,.10)@rot(X,-.20)
    m.group='camera'
    camera(m,cam,R)
    P=lambda *v:cam+R@V(*v)
    # 背带
    q=[P(-.080,.034,.0),hip+V(-.118,.470,-.150),hip+V(-.100,.585,-.045),hip+V(-.010,.625,.066),hip+V(.090,.590,-.045),hip+V(.108,.470,-.150),P(.080,.034,0)]
    m.band(q,.026,.005,Z,11,'2a2b2f',smooth=40,l=1)
    m.group='sleeves'
    # 右手握住手柄（+x 是右手），左手从底下托着镜头
    wr=P(.106,-.045,.026); wl=P(-.028,-.090,-.060)
    limb(m,hip+V(.186,.510,.004),V(.318,1.108,-.052),wr,(.076,.066,.052),'shell',1.3,side=1)
    limb(m,hip+V(-.186,.510,.004),V(-.226,1.062,-.086),wl,(.076,.066,.052),'shell',-2.2,side=-1)
    m.group='hands'
    return m,cam,R,P,wr,wl,head,hip
def photographer_full():
    m,cam,R,P,wr,wl,head,hip=photographer()
    r=R
    # 相机手柄原来在 -x，这里镜像到 +x：握在右手
    tg=[[P(.088,.012-.019*i,-.028),P(.078,.011-.019*i,-.050),P(.052,.010-.019*i,-.054),P(.036,.009-.019*i,-.046)] for i in range(4)]
    tg[0]=[P(.086,.040,-.018),P(.074,.052,-.036),P(.062,.054,-.048),P(.055,.050,-.054)]
    tg.append([P(.080,.012,.034),P(.058,.022,.040),P(.036,.024,.040)])
    hand(m,wr,r@V(-.25,.55,-.45),r@V(.05,-.98,0),r@V(-.92,.0,-.25),color='3b3f45',mat=1,sc=1.02,targets=tg)
    tl=[[P(-.034+.004*i,-.058,-.092-.022*i),P(-.012,-.0585,-.100-.022*i),P(.026,-.050,-.102-.022*i),P(.048,-.024,-.102-.022*i)] for i in range(4)]
    tl.append([P(-.052,-.050,-.072),P(-.060,-.020,-.078),P(-.056,.010,-.084)])
    hand(m,wl,r@V(.10,.22,-.80),r@V(.0,-.15,-.95),r@V(.10,.97,.1),color='3b3f45',mat=1,sc=1.02,targets=tl)
    return m,meta(head,1.725,4,0,cam+V(0,-.02,-.05),(0,.143,-.06),.06,-.08,bootSpan=.62,handAngle=.55,handSpan=.42)

# —— 坐在木箱上捧着杯子
def crate(m,cen,size,top=0):
    x,y,z=arr(size); c=arr(cen)
    n=5
    for i in range(n):
        d=x/n; px=-x/2+d*(i+.5)
        m.box(c+V(px,y-.011,0),(d-.006,.020,z),14,rgb('8a6338')*(.82+.10*((i*3)%4)),rad=.003,w=1.1)
    for s in (-1,1):
        for j in range(3):
            d=(y-.03)/3; py=.008+d*(j+.5)
            m.box(c+V(0,py,s*(z/2-.010)),(x,d-.007,.018),14,rgb('7d5830')*(.84+.09*((j*2+s)%3)),rad=.003)
            m.box(c+V(s*(x/2-.010),py,0),(.018,d-.007,z-.044),14,rgb('7d5830')*(.80+.1*((j+s)%3)),rad=.003)
        for r in (-1,1):
            m.box(c+V(s*(x/2-.030),(y-.022)/2,r*(z/2+.001)),(.040,y-.024,.016),6,'6b4a27',rad=.003,l=1)
            for yy in (.04,.13,.22):
                if yy<y-.05:m.tube([c+V(s*(x/2-.030),yy,r*(z/2+.007)),c+V(s*(x/2-.030),yy,r*(z/2+.0105))],.0042,5,'55524c',s=7,l=0)
def mug(m,c,r=.041,h=.092,R=np.eye(3)):
    st=m.mark()
    m.loft([[0,r*.93,r*.93],[.004,r,r],[h*.5,r,r],[h-.002,r,r],[h,r*.985,r*.985],[h-.004,r*.93,r*.93],[h*.72,r*.91,r*.91]],5,'aeb2b6',s=30,w=2.6)
    m.loft([[h*.70,r*.90,r*.90],[h*.755,r*.905,r*.905]],1,'5a3118',s=22,w=2)       # 奶茶
    m.ring((0,h-.001,0),r*.99,r*.99,.0026,5,'cfd2d4',u=X,v=Z,n=30,s=6,w=2)
    m.tube([(r,h*.80,0),(r+.022,h*.80,0),(r+.031,h*.58,0),(r+.026,h*.30,0),(r,h*.20,0)],.0048,5,'9fa3a7',s=8,smooth=18,u=Z)
    m.move(st,c,R)
def sitter_cup():
    m=Model()
    top=.395
    hip=V(0,top+.088,.055); h=.60; lean=.17; R=rot(X,-lean)   # 负角 = 往前（-z）倾
    m.group='box'
    crate(m,(0,0,.075),(.44,top,.36))
    legs={}
    for s,foot,knee,yaw in [(1,(.168,0,-.500),(.158,.512,-.352),-.20),(-1,(-.132,0,-.250),(-.150,.500,-.372),.16)]:
        legs[s]=seat_leg(m,hip,foot,knee,yaw,s,'3d3a35',0,(.095,.083,.077),2.4)
    m.group='body'
    hips(m,hip,.172,.140,'3d3a35',lo=-.085,hi=.07)
    st=m.mark()
    jacket(m,h,1.07,1.10,'thick',.9,-.045,True,.004)
    m.move(st,hip,R)
    head=hip+R@V(0,h+.100,-.026)+V(0,.002,-.004)
    neckseal(m,head)
    cup=hip+V(0,.232,-.330)
    m.group='cup'
    mug(m,cup,R=rot(Y,2.2)@rot(X,.06))
    m.group='sleeves'
    c=cup+Y*.045
    for s in (-1,1):
        sh=hip+R@V(s*.188,.492,.004)
        w=c+V(s*.088,-.052,.066)
        limb(m,sh,V(s*.285,hip[1]+.215,-.105),w,(.080,.071,.060),'down',s*1.6+.3,side=s)
        m.group='hands'
        rr=.0475
        tg=[]
        for i in range(4):
            y=.034-.0205*i; tw=.12*i
            an=[(1.08,1.30),(.52,1.22),(-.10,1.17),(-.62,1.16)]
            if s<0:an=[(a,b+.0) for a,b in an]
            tg.append([c+V(s*rr*b*cos(a-.05*i),y-.004*j,-rr*b*sin(a*-1+0)*-1 if False else rr*b*sin(a-.05*i)*-1*-1) for j,(a,b) in enumerate(an)])
            tg[-1]=[c+V(s*rr*b*cos(g),y-.003*j+(0 if s>0 else .009),-rr*b*sin(g)) for j,(g,b) in enumerate([(-.10,1.38),(.42,1.24),(1.00,1.20),(1.42+.05*s,1.22)])]
        tg.append([c+V(s*rr*1.18,.040,rr*.72),c+V(s*rr*.72,.050,rr*1.05),c+V(s*rr*.22,.052,rr*1.18)])
        hand(m,w,[-s*.30,.40,-.70],[0,-.97,-.20],[-s*.95,0,-.15],color='6d4a30' if False else '58606b',mat=2,sc=.98,targets=tg)
        m.group='sleeves'
    return m,meta(head,1.33,1,1,c,(0,.11,-.40),.10,-.14,bootSpan=.66,handAngle=.30,handSpan=.30)

# —— 裹着毯子抱膝坐在垫子上
def drape(m,hip,head,h):
    """毯子：从颈后披到两臂外侧，前襟敞开；越往下褶越深，落地的边摊在垫子上。"""
    n,r=140,84
    t=np.linspace(0,1,r)[:,None]
    # 越往下敞得越开：肩上裹到胸前，下面停在手肘旁边，小臂从前面伸出来
    am=curve([(0,2.30),(.10,2.34),(.22,2.18),(.40,1.86),(.62,1.74),(1,1.80)],t[:,0])[:,None]
    u=np.linspace(-1,1,n)[None,:]; a=u*am
    rx=curve([(0,.108),(.06,.150),(.14,.226),(.22,.272),(.36,.322),(.52,.352),(.74,.368),(.92,.392),(1,.436)],t[:,0])[:,None]
    rz=curve([(0,.104),(.06,.140),(.14,.186),(.22,.208),(.36,.226),(.52,.236),(.74,.250),(.92,.285),(1,.345)],t[:,0])[:,None]
    drop=clip((t-.12)/.88,0,1)
    fold=.5+.5*np.tanh(2.2*sin(9.5*a+1.7*sin(2.1*a+1)+1.0*t))
    fold2=sin(21*a+3*t+2*sin(5*a))
    amp=.003+.034*drop**1.2
    f=amp*(fold-.45)*1.5+.004*drop*fold2+.006*sin(6*t+4*a)*ga((t-.22)/.12)
    # 肩线：先贴着肩膀平着走，再垂下来
    y=curve([(0,h+.052),(.06,h+.018),(.14,h-.038),(.22,h-.092),(.36,h-.205),(.52,h-.330),(.74,h-.505),(.90,-.074),(.95,-.096),(1,-.104)],t[:,0])[:,None]+0*a
    y=y+.010*sin(3*a+.7)*drop*(1-t)+.007*fold*ga((t-1)/.10)-.030*ga((abs(u)-1)/.30)*ga(t/.10)
    X_=(rx+f)*sin(a); Z_=(rz+f)*cos(a)-.200*(y-.0)*1.0+.012
    p=np.stack([X_,y,Z_],-1)
    # 有厚度的一片布：外层 + 往里缩一点的内层，边缘自然封口
    du=np.gradient(p,axis=1);dv=np.gradient(p,axis=0)
    nn=unit(np.cross(du,dv)); 
    if np.mean(nn[...,0]*sin(a)+nn[...,2]*cos(a))<0:nn=-nn
    q=p-nn*.010
    ring=np.concatenate([p,q[:,::-1]],axis=1)
    shade=.86+.30*(fold-.5)*drop+.05*fold2*drop
    base=rgb('7c2f2b')
    C=np.broadcast_to(base,p.shape).copy()
    v=t*r
    for lo,hi,c in [(.50,.66,'2b4457'),(.78,.88,'c89f58')]:
        C[((t>lo)&(t<hi)).repeat(n,1)]=rgb(c)
    sh=np.concatenate([shade,shade[:,::-1]*.72],axis=1)
    P=ring.reshape(-1,3); s=ring.shape[1]
    F=grid(r,s,False,0)
    C2=np.concatenate([C,C[:,::-1]],axis=1)*sh[...,None]
    caps=ring[[0,-1]].mean(axis=1)
    # 上下两端不是一个圈，是一条缝：把内外两层的对应点缝上
    F=F[(F<r*s).all(1)]
    top=[];bot=[]
    for j in range(n-1):
        o0,o1=j,j+1; i0,i1=s-1-j,s-2-j
        top+=[[o0,o1,i0],[o1,i1,i0]]; b=(r-1)*s
        bot+=[[b+o0,b+i0,b+o1],[b+o1,b+i0,b+i1]]
    F=np.vstack([F,np.array(top),np.array(bot)]).astype(np.int32)
    m.parts.append((P+hip,F,normal(P,F),C2.reshape(-1,3),2,0,1.5,2,m.group))
    i=len(m.parts)-1
    pp,ff,_,cc,*rest=m.parts[i]
    if np.mean(dot(normal(pp,ff)[:n],nn[0]))<0:
        ff=ff[:,::-1]; m.parts[i]=(pp,ff,normal(pp,ff),cc,*rest)
    # 流苏
    e=p[-1]
    for j in range(2,n-2,3):
        d=unit(e[j]*V(1,0,1)); b=e[j]+hip
        m.tube([b-d*.004,b+d*.016+Y*.002,b+d*.036-Y*.003],[.0042,.0036,.0016],2,'c9a35c',s=5,l=0)
def sitter_blanket():
    m=Model()
    hip=V(0,.128,.115); h=.60; lean=.20; R=rot(X,-lean)   # 负角 = 往前（-z）倾
    m.group='pad'
    # 蛋巢泡沫垫
    gx,gz=np.meshgrid(np.linspace(-.41,.41,58),np.linspace(-.52,.40,62))
    y=.017+.0055*sin(gx*62)*sin(gz*62)
    edge=np.minimum(np.minimum(gx+.41,.41-gx),np.minimum(gz+.52,.40-gz)); y=y*clip(edge/.012+.35,0,1)
    top=np.stack([gx,y,gz],-1); bottom=np.stack([gx,0*y,gz],-1)
    r,s=top.shape[:2]
    ring=np.concatenate([top,bottom[:,::-1]],1); S=2*s; F=grid(r,S,False,0); F=F[(F<r*S).all(1)]
    add=[]
    for j in range(s-1):
        a,b,c,d=j,j+1,S-1-j,S-2-j; o=(r-1)*S
        add+=[[a,b,c],[b,d,c],[o+a,o+c,o+b],[o+b,o+c,o+d]]
    F=np.vstack([F,np.array(add)]).astype(np.int32); P=ring.reshape(-1,3); N=normal(P,F)
    if N[(r//2)*S+s//2][1]<0:F=F[:,::-1];N=normal(P,F)
    m.parts.append((P,F,N,np.broadcast_to(rgb('b9792c'),P.shape)*np.concatenate([.72+16*(top[...,1]-.008),0*y+.5],1).reshape(-1,1),9,0,.7,2,m.group))
    legs={}
    for s,foot,knee,yaw in [(1,(.092,.020,-.300),(.112,.500,-.190),-.12),(-1,(-.098,.020,-.270),(-.108,.492,-.178),.18)]:
        legs[s]=seat_leg(m,hip,foot,knee,yaw,s,'41454b',4,(.093,.082,.075),1.1,scale=.94)
    for p,*_ in m.parts:pass
    m.group='body'
    hips(m,hip,.170,.140,'41454b',lo=-.098,hi=.08)
    st=m.mark()
    jacket(m,h,.98,1.0,'down',2.7,-.03,False,.010)
    m.move(st,hip,R)
    head=hip+R@V(0,h+.103,-.024)+V(0,0,-.004)
    neckseal(m,head)
    # 双手在小腿前面交叠
    m.group='sleeves'
    c=V(0,.318,-.372)
    w={1:c+V(.092,.012,.020),-1:c+V(-.094,-.010,.026)}
    for s in (-1,1):
        limb(m,hip+R@V(s*.178,.488,.004),V(s*.262,.440,-.128),w[s],(.073,.063,.053),'down',s*2.2+.8,side=s)
    m.group='hands'
    hand(m,w[-1],[.90,.05,-.20],[.05,-.98,0],[.15,0,.95],mode='rest',color='6a5a48',mat=2,sc=.97)
    hand(m,w[1]+V(0,.004,-.014),[-.92,-.04,-.16],[.0,-.98,0],[-.12,0,.95],mode='rest',color='6a5a48',mat=2,sc=.97)
    m.group='blanket'
    drape(m,hip,head,h)
    return m,meta(head,.92,3,2,c+V(0,0,-.03),(0,.10,-.30),-.10,-.10,bootSpan=.56,handAngle=.3,handSpan=.34)

# —— 高海拔登山者：连体羽绒服，头脸全包住
def climber():
    m=Model()
    hip=V(0,.858,.030); h=.615; lean=.20; R=rot(X,-lean)   # 负角 = 往前（-z）倾
    legs={}
    for s,foot,knee,yaw,pitch in [(1,(.112,0,-.270),(.128,.548,-.255),-.10,0),(-1,(-.120,0,.250),(-.128,.500,.085),.16,0)]:
        m.group='boots%d'%s
        ank=boot(m,foot,yaw,6,s,scale=1.10,crampon=True,pitch=pitch)
        m.group='pants'
        legs[s]=limb(m,hip+V(s*.086,.018,0),knee,ank,(.110,.095,.090),'suitpants',4.2+s*2.6,.93,1,False,s)
    m.group='body'
    x,y,z=hip
    m.loft([[y-.10,.120,.090,x,z],[y-.055,.178,.128,x,z],[y,.188,.142,x,z],[y+.075,.176,.134,x,z]],0,.90,s=34,e=.88,k=1)
    st=m.mark()
    jacket(m,h,1.06,1.08,'suit',3.1,-.02,False,.0)
    packs(m,h,1.06,1.08,'summit')
    # 氧气瓶竖在包侧，调节阀在顶上，管子绕到面罩
    b=V(-.158,.120,.300)
    m.loft([[0,.030,.030],[.010,.049,.049],[.03,.053,.053],[.34,.053,.053],[.385,.046,.046],[.410,.026,.026],[.425,.019,.019]],5,'c4611f',s=24,w=1.6,warp=lambda p,t:p+b)
    m.loft([[.11,.0537,.0537],[.19,.0537,.0537]],8,'e3ddcf',s=24,warp=lambda p,t:p+b,l=1)
    m.tube([b+Y*.420,b+Y*.470],[.020,.016],5,nickel,s=10); m.tube([b+V(-.026,.452,0),b+V(.030,.452,0)],.010,5,nickel,s=8,l=1)
    m.move(st,hip,R)
    Q=lambda *v:hip+R@V(*v)
    harness(m,hip,legs,wide=1.12)
    # 头：头盔、兜帽、雪镜、面罩
    m.group='head'
    st=m.mark()
    k=1.06
    # 兜帽：贴着头盔外面一圈，下面接到衣领
    a=np.linspace(-2.25,2.25,60)
    def hood(p,t):
        p=p.copy(); f=ga((sin(t)-1)/.9)*0
        return p
    m.loft([[-.158,.088,.082,0,.030],[-.128,.094,.092,0,.024],[-.098,.103,.108,0,.016],[-.060,.114,.121,0,.012],[-.015,.121,.127,0,.013],[.022,.122,.127,0,.016],[.034,.116,.120,0,.018]],0,.88,s=48,e=.97,k=1,w=1.8,sh=.90+.07*sin(np.arange(48)*2*pi/48*8)[None,:]+0*np.arange(7)[:,None],warp=lambda p,t:p*(1+.022*sin(8*t+30*p[...,1])[...,None]*ga((p[...,1]+.08)/.07)[...,None]*V(1,0,1)))
    # 头盔
    def shell_(p,t):
        p=p.copy(); p[...,2]+=.010-.012*ga((sin(t)+1)/.4)*ga((p[...,1]-.045)/.03)
        return p
    m.loft([[.028,.122,.132],[.034,.129,.140],[.060,.130,.141],[.095,.121,.132],[.128,.099,.110],[.150,.066,.075],[.160,.030,.036]],8,'d8d6cf',s=40,w=2.4,warp=shell_)
    m.ring((0,.034,.010),.1295,.1405,.0055,4,'26282c',u=X,v=Z,n=44,s=6)
    for s in (-1,1):
        for zz in (-.030,.030,.085):
            m.oval((s*(.120-.012*abs(zz-.03)/.06),.092,zz),(.006,.007,.021),4,'1d2024',s=10,seg=6,l=1)
    # 头灯
    aa=np.arange(44)*pi/22
    m.band(np.stack([.1325*cos(aa),.060+.006*sin(aa),.010+.1435*sin(aa)],1),.022,.005,Y,11,'22252a',loop=True)
    m.box((0,.062,-.142),(.058,.040,.030),8,'2a2c31',rad=.007,w=2)
    m.tube([(0,.062,-.152),(0,.061,-.164)],[.015,.017],5,'9aa0a6',s=16); m.tube([(0,.061,-.1640),(0,.061,-.1665)],.0135,12,'dfe9ef',s=14)
    # 雪镜：鼓起的镜片 + 镜框 + 后面的带子
    yy=np.linspace(-1,1,13)[:,None]; tt=np.linspace(-1.12,1.12,34)[None,:]
    # 镜片做成一块封闭的弧形实体
    g=np.linspace(0,2*pi,56,endpoint=False)
    out=np.stack([.098*power(cos(g),.62),.0075+.037*power(sin(g),.70)-.006*ga(cos(g)/.24)*(sin(g)<0),0*g],1)
    rows=[]
    for f,d in [(1.,.0),(1.,.012),(.93,.022),(.70,.030),(.36,.0345),(.06,.036)]:
        q=out*f; q[:,1]+=.0075*(1-f); q[:,2]=-.104-d+ (q[:,0]/.105)**2*.052
        rows.append(q)
    m.skin(arr(rows),12,'8a4a26',w=2.6)
    fr=out*1.045; fr[:,2]=-.106+(fr[:,0]/.105)**2*.052
    m.tube(fr,.0085,4,'1b1d21',s=8,loop=True,w=2.2,u=Z)
    for s in (-1,1):m.band([(s*.096,.010,-.060),(s*.122,.012,-.010),(s*.130,.014,.050),(s*.092,.014,.132)],.034,.005,Y,11,'2b2e34',smooth=16)
    # 氧气面罩
    m.loft([[-.092,.024,.026,0,-.104],[-.080,.040,.036,0,-.104],[-.055,.047,.040,0,-.104],[-.032,.043,.034,0,-.106],[-.018,.026,.022,0,-.108]],4,'2f343a',s=26,e=.86,w=2.4)
    m.tube([(0,-.060,-.138),(0,-.066,-.158),(0,-.070,-.166)],[.024,.023,.018],8,'565c63',s=18,w=2)
    for s in (-1,1):
        m.tube([(s*.030,-.055,-.128),(s*.046,-.056,-.140)],[.013,.011],8,'8b2d20',s=12)
        m.band([(s*.040,-.045,-.112),(s*.085,-.040,-.085),(s*.118,-.036,-.030)],.016,.004,Y,11,'25272b',smooth=10,l=1)
    hc=Q(0,h+.112,-.018)+V(0,.004,-.006)
    HR=rot(X,-.05)
    m.move(st,hc,HR)
    H=lambda *v:hc+HR@V(*v)
    m.tube([H(-.010,-.084,-.150),H(-.050,-.150,-.140),Q(-.130,h-.055,-.120),Q(-.176,h-.030,.010),Q(-.176,h-.055,.180),Q(-.162,.560,.296)],.0105,4,'8d939a',s=9,smooth=44,w=1.8,sh=.88+.14*cos(np.arange(44)*pi)[:,None])
    # 右手冰镐当手杖，左手连指手套
    m.group='axe'
    top=V(.262,.885,-.315)
    axe(m,top)
    m.group='sleeves'
    wr=top+V(.012,.064,.052)
    limb(m,Q(.192,.500,.004),V(.338,1.108,-.090),wr,(.084,.075,.066),'down',1.9,side=1)
    m.group='hands'
    tg=[]
    for i in range(4):
        xx=.040-.0245*i
        tg.append([top+V(xx,.026,-.030),top+V(xx-.002,.006,-.036),top+V(xx-.004,-.018,-.026),top+V(xx-.005,-.026,-.004)])
    tg.append([top+V(.050,.022,.030),top+V(.042,-.004,.034),top+V(.024,-.022,.024)])
    hand(m,wr,[-.12,-.45,-.80],[-.97,0,.05],-Y,sc=1.10,targets=tg,color='26282d',mat=3)
    m.group='sleeves'
    wl=V(-.330,.955,-.105)
    limb(m,Q(-.192,.500,.004),V(-.335,1.130,.010),wl,(.084,.075,.066),'down',-.7,side=-1)
    m.group='hands'
    hand(m,wl,[.02,-.86,-.36],[.10,-.30,.90],X,mode='mitten',color='343a42',mat=1,sc=1.18)
    return m,meta(None,1.76,0,0,top+Y*.03,(0,.143,-.10),0,0,bootSpan=.86,handAngle=.35,helmetCenter=list(hc))
