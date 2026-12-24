from gear import *
from caps import cap
def meta(head,ht,face,hat,hand,shoe,yaw=.12,pitch=.02,**kw):
    d=dict(height=ht,rightHand='+x',headYaw=yaw,headPitch=pitch,previewHead=face,previewHat=hat,handFocus=list(hand),bootFocus=list(shoe))
    if head is not None:d.update(head=list(head))
    d.update(kw)
    return d
def neckseal(m,head):
    p=arr(head)
    m.tube([p+V(0,-.179,.033),p+V(0,-.129,.024),p+V(0,-.086,.014),p+V(0,-.055,.006)],[.083,.079,.065,.062],2,'272632',s=24)
def rope(m,hip):
    # diagonal coiled climbing line with offset laps over the shoulder and under the arm
    q=arr([[-.165,.556,-.096],[-.144,.486,-.137],[-.077,.401,-.16],[.056,.289,-.157],[.159,.223,-.115],[.19,.178,-.031],[.19,.19,.076],[.142,.245,.132],[-.064,.397,.186],[-.156,.506,.17],[-.173,.58,.063],[-.168,.602,-.032]])
    for i in range(5):
        d=(i-2)*.0118
        a=q.copy()
        a[:,0]+=d*clip((a[:,1]-.21)/.2,.10,1)
        a[:,1]+=d*.83*clip((.578-a[:,1])/.17,0,1)
        a[:,2]+=.002*i*np.sign(a[:,2])
        pp=path(a+hip,56,True)
        m.tube(pp,.0068,11,['a05126','c26b30','d09146','c16d34','a64e27'][i],s=7,loop=True,w=1.55,l=2 if i in (0,2,4) else 1,sh=1+.09*sin(np.arange(len(pp))[:,None]*2.8))
    o=arr(hip)+V(-.059,.386,-.169)
    for i in [-1,0,1]:
        m.ring(o+V(.008*i,-.008*i,0),.035,.013,.005,11,'225654',u=unit(X+Y),v=Z,n=14,s=6,l=1)
def guide():
    m=Model()
    hip=V(.029,.851,0)
    head=V(.037,1.56,-.052)
    m.group='jacket'
    at=jacket(m,.612,1.0,1.015,seed=2.2,hem=-.045,neck=.001,style="belt")
    m.move(0,hip)
    neckseal(m,head)
    m.loft([[.753,.115,.077,.025,.004],[.793,.162,.108,.024,.002],[.850,.170,.124,.028,0],[.905,.150,.112,.029,0]],1,'393d46',s=30,e=.86)
    legs={}
    for s,foot,knee,yaw in [(1,(.089,0,.043),(.128,.492,.025),-.077),(-1,(-.182,0,-.071),(-.143,.501,-.091),.255)]:
        m.group='boots'
        ank=boot(m,foot,yaw,0,s)
        m.group='pants'
        legs[s]=limb(m,hip+V(s*.085,.042,.001),knee,ank,(.104,.081,.079),'pants',3+s*2.7,'393d46',0,False,s)
    m.group='harness'
    harness(m,hip,legs,wide=1.01)
    m.group='rope'
    rope(m,hip)
    top=V(.049,.963,-.292)
    axe(m,top)
    for s,elbow,wrist in [(-1,(-.203,1.100,-.074),(-.037,1.016,-.245)),(1,(.283,1.113,-.060),(.116,1.073,-.282))]:
        m.group='sleeves'
        limb(m,hip+V(s*.180,.505,.004),elbow,wrist,(.077,.066,.056),'down',s*1.14+.59,side=s)
        m.group='hands'
        if s<0:
            targets=[]
            for j in range(4):
                x=.055-j*.022
                targets.append([V(x,1.002,-.31),V(x-.002,.983,-.323),V(x-.006,.962,-.317),V(x-.009,.949,-.294)])
            targets.append([(.05,.98,-.265),(.055,.963,-.269),(.051,.951,-.28)])
            hand(m,wrist,[.51,-.22,-.83],[-.83,0,-.51],-Y,sc=1.04,targets=targets)
        else:hand(m,wrist,[-.89,-.14,-.46],[-.46,0,.89],-Y,mode='rest',color='483a31',sc=1.06)
    return m,meta(head,1.676,2,1,top+Y*.07,(.0,.143,-.09),-.19,-.025,bootSpan=.613)


from outfit import *
def waver():
    m=Model()
    hip=V(-.022,.819,.013)
    head=hip+V(-.004,.69,-.039)
    h=.585
    for side,foot,knee,yaw in [(-1,(-.121,0,.02),(-.132,.453,-.018),.18),(1,(.175,0,-.076),(.125,.462,-.05),-.24)]:
        m.group='boots%d'%side
        ankle=boot(m,foot,yaw,1,side,scale=.938)
        m.group='legs'
        limb(m,hip+V(.076*side,.014,0),knee,ankle,(.084,.075,.075),'pants',1.8+side,'353740',0,False,side)
    m.group='coat'
    st=m.mark()
    jacket(m,h,.98,.955,'long',-.73,-.156,False,-.005)
    packs(m,h,.98,.955)
    scarf(m,h,'483540')
    # socket cap at +X. Shoulder pivot is inside the skin.
    mount=V(.192,h-.083,-.003)
    m.oval(mount-V(.021,0,0),(.068,.086,.093),0,.87,s=24,seg=15,k=1)
    m.move(st,hip)
    neckseal(m,head)
    wrist=V(-.27,.902,-.138)
    limb(m,hip+V(-.192,h-.077,0),[-.293,1.061,-.013],wrist,(.077,.067,.058),'down',.81,side=-1)
    hand(m,wrist,[.12,-.89,-.39],[0,-.35,.8],X,'rest','463740',2,.95)
    return m,meta(head,1.625,6,2,hip+mount+Y*.613,(.018,.146,-.107),-.17,.078,armMount=list(hip+mount),bootSpan=.626,handAngle=.14,handSpan=.296)
def wave_arm():
    m=Model()
    limb(m,V(0,0,0),[.013,.282,.015],[0,.512,0],(.08,.069,.056),'down',2.45,side=1)
    hand(m,V(0,.504,-.002),[0,1,0],X,-Z,'open','4a3641',2,1.044)
    m.band([(-.042,.504,-.012),(-.02,.512,-.032),(.021,.512,-.032),(.042,.504,-.012)],.014,.005,Y,2,'a38b67',smooth=13,l=1)
    return m,dict(rightHand='+x',height=.69,pivot=[0,0,0],axis='+y',handFocus=[0,.61,0],bootFocus=[0,0,0])

