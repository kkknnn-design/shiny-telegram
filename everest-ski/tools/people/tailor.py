"""Parametric fabric patterns. Axial stations follow the cut and grain of a panel."""
from mesh import *
black='191e27'; coal='282b32';web='303039';nickel='adb2b8';steel='626872';gold='dd8d35'
tan='875538';ember='c55a2c';ice='b2c5c6'; bone='c6b99b'; wine='7e2734'
def periodic(x):return (x+pi)%(2*pi)-pi
def curve(a,x):return PchipInterpolator(*arr(a).T)(x)
def sample(q,h,a):
    # bilinear lookup on a periodic grid
    h,a=np.broadcast_arrays(h,a)
    i=clip(h,0,1)*(q.shape[0]-1);j=a*q.shape[1]/(2*pi)
    b,d=np.floor(i).astype(int),np.floor(j).astype(int)
    f=(i-b)[...,None];g=(j-d)[...,None];d%=q.shape[1]
    c=np.minimum(b+1,q.shape[0]-1);e=(d+1)%q.shape[1]
    return mix(mix(q[b,d],q[b,e],g),mix(q[c,d],q[c,e],g),f)
def wrinkles(h,t,seed,r,focus,down):
    # creases narrow at the fold, wider with opposite sign on the slack side
    a=t+seed
    rip=sin(9*a+2*sin(17*h+4*t))+sin(13*t-4*h+seed)+.5*sin(25*t-35*h)
    long=sin(6*a+4*h+sin(11*h+2*t))+.7*sin(11*t+sin(13*h)+seed)
    pinch=np.zeros_like(t+h)
    for j,(center,width,amp) in enumerate(focus):
        for k in range(4):
            phi=seed*1.7+j*3+k*2.35
            line=(h-center+width*((k-1.6)*.57+(.26+.19*k)*sin(t*2+phi)+.12*sin(5*t+j*2)))/(.14*width)
            pinch+=amp*(.48*ga((line-1.44)/1.8)-ga(line))*(.63+.37*cos(t-phi))
    return r*((.009*rip+.017*long)*(1 if down else 1.5)+pinch)
def quilt(h,t,breaks,seed,amp,wr=1):
    # seams meander less than the centre of a baffle. Keep a placket flat.
    tt=t+seed
    b=np.interp(h,breaks,np.arange(len(breaks)))
    u=b+wr*(.102*sin(2*t+b*.41+seed)+.056*sin(3*tt-b*.7)+.027*sin(6*t+b)+.012*sin(14*t-2*b))
    edge=sin(pi*u)**2
    tuck=exp(-edge*8)
    gather=(.068*sin(25*t+sin(17*h+3*t)+6*b)+.064*cos(32*t-3*b+sin(15*t))+.1*sin(17*tt-2*b))*exp(-edge*2.6)
    return amp*(.55*edge**.55-.23-.50*tuck+gather),1-.233*tuck+.16*gather+.026*sin(2*pi*u-.9)
def line(m,p,rad=.002,col=coal,mat=1,l=1,w=1,s=5):
    m.tube(p,rad,mat,col,s=s,l=l,w=w)
def lock(m,p,d=Y,size=1):
    m.box(p,(.012*size,.019*size,.01*size),5,steel,w=2,l=1)
    m.ring(p-d*.014*size-Z*.006*size,.005*size,.014*size,.0018*size,5,nickel,n=10,s=5,e=.55,v=d,w=2,l=0)
def jacket(m,height=.61,width=1,depth=1,kind='down',seed=1,hem=0,hood=True,neck=.02,style=0):
    """Origin is the pelvic pivot. shoulder centres at height - .064."""
    down=kind in ('down','vest','suit','long','thick')
    taper=kind=='vest'; shell=kind=='shell'
    r,s=94 if down else 65,76
    t=np.arange(s)[None,:]*2*pi/s
    h=np.linspace(0,1,r)[:,None]
    y=h*(height-hem)+hem
    z=(y/height).clip(0,1)
    # chest, underarm, sloping trapezius, collar seat
    a=curve([(-.4,.183),(-.12,.191),(0,.184),(.059,.19),(.30,.17),(.51,.179),(.7,.186),(.81,.187),(.862,.186),(.90,.173),(.935,.149),(.972,.112),(1,.086)],y/height)*width
    b=curve([(-.4,.147),(-.08,.146),(0,.142),(.07,.145),(.31,.129),(.54,.137),(.72,.149),(.82,.14),(.914,.116),(.98,.089),(1,.08)],y/height)*depth
    center=.014*sin(z*pi*1.12)-.011*ga((z-.73)/.165)
    # the jacket gains room over the seat, curves into side panels at waist
    if hem<-.03 and kind!='long' and style!='belt':   # 下摆罩在胯和大腿外面
        out=clip((.055-y)/.12,0,1)
        a+=.026*out*width
        b+=.022*out*depth
    if hem<-.07:center+=.012*ga((y+.065)/.12)
    if kind=='long':
        skirt=clip((.153-y)/.235,0,1)
        a+=.048*skirt
        b+=.053*skirt
        center-=.036*skirt
    start=(1-(.035 if kind=='long' else .112)*ga(h/.023)-.027*ga((h-.056)/.039))
    a=a*start;b=b*start
    front=ga(periodic(t+pi/2)/.165)
    side=ga(sin(t)/.092)
    f=wrinkles(h,t,seed,.125,[(.12,.113,.063),(.31,.11,.050),(.725,.13,.048),(.91,.083,.061)],down)
    f+=.003*sin(4*t+seed+h*5)-.003*side
    sh=1+f*.79-.07*side+.015*sin(27*t+41*h)
    if down:
        br=np.r_[0,.127,.258,.38,.521,.69,.832,1] if not taper else [0,.14,.30,.475,.65,.81,1]
        if kind=='long':br=[0,.117,.235,.35,.47,.59,.731,.864,1]
        q,shade=quilt(h,t,br,seed, .012 if taper else (.029 if kind=='thick' else .022))
        f+=q*(1-front*.93)*(1-.35*side)
        sh*=shade
    else:
        f+=.005*sin(7*t+2*sin(4*h+seed))+.003*sin(15*t-10*h)*ga((h-.31)/.36)
    f=f*(1-.63*front)*(1-ga((h-1)/.034))-.002*front
    y=y+.009*sin(t+.8+seed)*sin(h*pi)+.012*cos(2*t+seed)*ga((h-.065)/.22)+.014*np.cos(t)*ga((h-.9)/.22)*sin(seed)
    y+=.033*ga((h-.94)/.13)*(-sin(t)*-.24-abs(cos(t))*.50)
    # flatten zipper valley
    x=(a+f)*power(cos(t),.89)
    if kind=='long':x+=.019*skirt
    z=center+(b+f)*power(sin(t),.92)
    if style=='belt':
        press=1-ga(((y-.099)/.068)**2)
        x*=.904+.096*press
        z*=.88+.12*press
        if hem>0:
            x*=1-.10*ga((y/.055)**2)
            z*=1-.115*ga((y/.063)**2)
        else:   # 腰带勒住，下摆在带子底下松开，盖住胯
            x*=1+.145*ga((y+.012)/.062)+.03*ga((y-.185)/.05)
            z*=1+.17*ga((y+.012)/.062)+.04*ga((y-.185)/.05)
    p=np.stack([x,y,z],-1)
    mat=0 if down else 1
    m.skin(p,mat,.945,1,1.85,sh=sh)
    def at(h,theta):return sample(p,h,theta)
    def rim(h,width,col,k,level):
        a=np.arange(48)*pi/24
        q=at(h,a)+np.stack([cos(a),a*0,sin(a)],1)*.0016
        m.band(q,width,.007,Y,mat,col,k=k,loop=True,l=level)
    if style!="belt":rim(.014,.017,.795,1,1)
    # main covered zip and weatherproof retaining lip
    hh=np.linspace(.096 if style=="belt" else .009,.995,46)
    pp=at(hh,-pi/2)-Z*.0035
    m.band(pp,.029,.008,X,1,.777,k=1,l=2,w=1.5)
    m.band(pp-Z*.004,.009,.005,X,8,black,w=2)
    line(m,pp-Z*.007,.0017,steel,5,l=1)
    lock(m,pp[-2]-Z*.008)
    lock(m,pp[2]-Z*.009)
    for sign in [-1,1]:
        hh=np.linspace(.184 if style=="belt" else .135,.43,17)
        theta=-pi/2+sign*np.linspace(.84,.512,len(hh))
        pos=at(hh,theta)
        out=unit(sign*X*.57-Z*.96)
        m.band(pos+out*.003,.019,.008,unit(X+sign*.57*Z),1,.771,k=1,l=1,w=1.6)
        line(m,pos+out*.007,.0031,black,8,l=2,w=2)
        lock(m,pos[-1]+out*.01,size=.85)
        if shell or kind=='suit':
            hh=np.linspace(.58,.78,11)
            pos=at(hh,-pi/2+sign*(.38+.17*hh))
            line(m,pos-Z*.004,.004,coal,8)
            lock(m,pos[-1]-Z*.007,size=.8)
        line(m,at(np.linspace(.03,.81,27),0 if sign>0 else pi)+X*sign*.002,.002,coal,1,l=0)
    # high storm collar, shaped opening and piping
    h=height
    def collar(q,t):
        q[:,:,1]+=.008*sin(3*t+.23)+.006*sin(7*t+seed)-.035*ga(periodic(t+pi/2)/.51)
        q[:,:,2]+=.01*sin(t)*sin(q[:,:,1]*91+sin(4*t))
        return q
    v=neck
    m.loft([[h-.062,.116,.112],[h-.034,.129,.124],[h+.008,.128,.116],[h+.048+v,.114,.11],[h+.057+v,.105,.099],[h+.048+v,.077,.077],[h-.01,.071,.074]],mat,.855,48,k=1,w=2,warp=collar)
    if hood:
        # slumped hood: gathered back below the neck, shorter pleats over shoulders
        for j in range(3):
            t=np.linspace(-1.28,1.28,35)
            x=(.163-j*.017)*sin(t)
            y=h-.165+.044*j+(.103-.014*j)*sin(t)**2+.013*sin(4*t+seed+j*.6)
            z=(.174-.016*j)*cos(t)+.008*sin(3*t+j)-.034*ga((abs(t)-1.28)/.21)
            q=np.stack([x,y,z],1)
            m.tube(q,(.049-.005*j)*(.39+.61*cos(t)),mat,.866+j*.034,s=13,k=1,flat=.87,w=1.3)
            if j==2:line(m,q[3:-3]+Y*.024,.0032,coal,1)
    return at
def limb(m,st,jt,en,radii,kind,seed,col=.93,k=1,shoulder=True,side=1,style=0):
    """Continuous sleeves/trousers with a rolled allowance at the joint."""
    st,jt,en=arr(st),arr(jt),arr(en)
    a=unit(jt-st);b=unit(en-jt)
    len1,len2=np.linalg.norm(jt-st),np.linalg.norm(en-jt)
    leg=kind in ('pants','suitpants')
    down=kind in ('down','suitpants','suit')
    wool=kind=='wool'
    r,s=(76,40) if leg else (67,36)
    mat=0 if down else (2 if wool else 1)
    h=np.linspace(0,1,r)
    t=np.arange(s)[None,:]*2*pi/s
    # cap is biased inward into the shoulder socket
    ext=(radii[0]*.91 if shoulder else .03)
    length=len1+len2+ext
    u=h*length-ext-len1
    rad=curve([(0,.24*radii[0]),(.026,.72*radii[0]),(.084,1.01*radii[0]),(.176,radii[0]),(.32,radii[0]*.94),(.505,radii[1]),(.618,radii[1]*.997),(.81,mix(radii[1],radii[2],.56)),(.933,radii[2]*1.09),(.977,radii[2]*.94),(1,radii[2]*.80)],h)
    if leg:rad=curve([(0,.70*radii[0]),(.054,.99*radii[0]),(.16,radii[0]),(.345,mix(radii[0],radii[1],.58)),(.50,radii[1]),(.588,radii[1]*.97),(.721,radii[1]*.99),(.856,radii[2]*1.02),(.946,radii[2]*1.075),(1,radii[2]*.94)],h)
    # circular fillet with larger cloth curvature at the elbow
    blend=min(.168,len1*.69,len2*.76)
    x=clip((u+blend)/(blend*2),0,1)
    centers=jt+np.minimum(u,0)[:,None]*a+np.maximum(u,0)[:,None]*b
    centers+=((1-abs(2*x-1))**2*blend*.25)[:,None]*(b-a)
    d=unit(mix(a,b,x[:,None]))
    if shoulder and not leg:
        centers-=X*side*(.033*ga(h/.088))[:,None]
        centers+=Z*(.01*ga(h/.13))[:,None]
    ax=unit(X-d*d[:,0,None])
    other=np.cross(d,ax)
    joint=(len1+ext)/length
    t2=h[:,None]
    F=wrinkles(t2,t,seed,.092,[(.24,.13,.052),(joint,.114,.076),(.85,.098,.087),(.957,.059,.068)],down)
    F+=.0023*sin(4*t-8*t2+seed)+.0023*cos(7*t+13*t2+seed)
    if leg and not down:
        # 站直的裤腿：正面大致是平的，长褶从膝后斜着拉出来，裤脚堆两道
        front=.5-.5*sin(t)
        calm=.30+.70*np.maximum(np.maximum(ga((t2-joint)/.085),ga((t2-.93)/.07)),ga((t2-.10)/.10))
        F*=calm*(1-.35*front*(1-ga((t2-.93)/.08)))
        F+=.0042*sin(3*t+7.5*t2+seed)*ga((t2-.62)/.28)+.0030*sin(2*t-5*t2+1.7*seed)
        F+=.0060*sin(2*pi*(t2-.90)/.045+.9*sin(t+seed))*ga((t2-.925)/.045)
    # bias compressed folds to the inside of a bend
    dv=cos(t)[...,None]*ax[:,None,:]+sin(t)[...,None]*other[:,None,:]
    inner=dot(dv,unit(b-a)) if np.linalg.norm(b-a)>.02 else 0
    F*=1+ga((t2-joint)/.129)*inner*.48
    sh=1+F*3.1+.024*sin(15*t+21*t2)
    if down:
        br=[0,.212,.356,.495,.636,.758,.88,1] if not leg else [0,.151,.277,.405,.54,.67,.794,.899,1]
        puff,shade=quilt(t2,t,br,seed,.0098,.71)
        F+=puff
        sh*=shade
    if wool:
        sh*=.94+.098*cos(16*t+sin(5*t2))+.029*sin(87*t2)
        F+=.001*cos(16*t+sin(5*t2))
    F*=(1-.88*ga(t2/.086))*(1-.97*ga((1-t2)/.045))
    rr=rad[:,None]+F
    depth=(1.03+.09*ga((t2-.17)/.29)) if leg else .99
    p=centers[:,None,:]+(rr*cos(t))[...,None]*ax[:,None,:]+(rr*depth*sin(t))[...,None]*other[:,None,:]
    m.skin(p,mat,col,k,w=1.12 if leg else 1.37,sh=sh)
    def at(h,t):return sample(p,h,t)
    edge=0 if side>0 else pi
    sidepath=at(np.linspace(.13,.974,34),edge)
    line(m,sidepath+X*side*.0006,.0023,'3f4446' if leg else coal,1,l=0)
    if leg:
        hh=np.linspace(.132,.285,10)
        pos=at(hh,edge-side*np.linspace(.46,.29,len(hh)))
        line(m,pos+X*side*.002,.0031,black,8,l=1)
        m.box(pos[1]+X*side*.004,(.008,.021,.011),5,steel,l=1)
        for j in [.445,.61]:
            angle=np.linspace(-2.87,-.25,17)
            q=at(j+.026*sin(angle*1.9+seed),angle)
            line(m,q,.0024,'242834',1,l=0)
        ang=np.arange(26)*2*pi/26
        m.band(at(.987,ang),.015,.005,b,1,'22242c',loop=True,l=1)
    else:
        # separate knit cuff, shell binding & cinch
        m.tube([en-b*.032,en-b*.009,en+b*.011,en+b*.018],np.array([.86,.97,.864,.72])*radii[2],2,'252732',s=18,w=1.5)
        ang=np.arange(25)*2*pi/25
        m.band(at(.972,ang),.019,.005,b,1,coal,loop=True,l=1)
    return at

