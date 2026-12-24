from tailor import *
def boot(m,ank,angle=0,style=0,side=1,pitch=0,scale=1,crampon=False):
    start=m.mark()
    upper=['664730','443a37','765139','454849','544032','55382b','d37d27'][style%7]
    stitch=['aa9268','97968b','ab8560','86929b','b9a887','9d876f','eea731'][style%7]
    # last: wide, asymmetric ball of the foot and relieved instep
    def shape(p,t):
        p[:,:,0]*=1-.105*sin(t)-.13*ga((sin(t)-.32)/.37)
        p[:,:,0]+=-side*.009*ga((sin(t)+1)/.32)
        p[:,:,1]+=.016*ga((sin(t)+1.08)/.25)+.005*ga((sin(t)-1)/.22)
        return p
    def layer(rows,mat,col,l=2,w=1):
        m.loft([[y,wid,deep,0,z] for y,wid,deep,z in rows],mat,col,s=26,e=.76,w=w,l=l,warp=shape)
    layer([(.009,.058,.143,-.052),(.012,.065,.148,-.052),(.025,.066,.148,-.052),(.031,.064,.145,-.052)],4,'1c1c23')
    layer([(.027,.064,.146,-.052),(.031,.066,.146,-.052),(.045,.065,.145,-.052),(.051,.062,.141,-.052)],4,'635e53' if style!=6 else 'bd7022')
    layer([(.046,.062,.142,-.052),(.075,.063,.137,-.052),(.085,.062,.116,-.041),(.10,.059,.095,-.014),(.12,.06,.079,0),(.16,.061,.071,.003),(.19,.059,.068,.005),(.202,.054,.062,.005)],3,upper,w=1.35)
    layer([(.043,.064,.144,-.052),(.054,.065,.144,-.052),(.065,.064,.141,-.052)],4,'26252b')
    # rubber toe bumper
    def toe(p,t):
        p[:,:,0]-=side*.006
        p[:,:,1]+=.012*(.5+.5*sin(t))+.006*cos(t)*side
        return p
    m.loft([[.047,.063,.067,0,-.134],[.068,.068,.064,0,-.137],[.086,.065,.062,0,-.136],[.102,.054,.047,0,-.139]],4,'29292c',s=22,e=.8,warp=toe)
    m.oval((0,.091,.058),(.06,.046,.039),4,'292b2e',s=14,seg=6,e=.72)
    m.ring((0,.184,.008),.053,.066,.013,1,black,u=X,v=Z,n=16,s=8)
    m.tube([(0,.087,-.137),(0,.105,-.099),(0,.154,-.065),(0,.205,-.054)],[.035,.04,.038,.033],3,'373134',s=10,u=X,flat=.38,e=.59)
    for sign in (-1,1):
        q=arr([(sign*.054,.073,.053),(sign*.058,.112,.006),(sign*.053,.145,-.022),(sign*.039,.16,-.05),(sign*.035,.124,-.082),(sign*.041,.091,-.127)])
        m.band(q,.021,.009,Z,3,upper,l=1)
        line(m,q+X*sign*.004,.0018,stitch,1,l=0)
        q=arr([(sign*.051,.063,-.108),(sign*.060,.088,-.078),(sign*.058,.113,-.036),(sign*.060,.128,.018),(sign*.053,.125,.054)])
        line(m,q,.0024,stitch,3,l=1)
        for j,z in enumerate(np.linspace(-.174,.076,9)):
            if j in [5,6]:continue
            R=rot(Y,sign*(.39 if j<5 else -.36))
            m.box((sign*(.031 if j<5 else .026)-.004*side,.008+.005*(j==0),z),(.057 if j<5 else .049,.016,.018),4,black,.003,l=0,R=R,w=.48)
    hooks=[(.105,-.134,.034),(.114,-.115,.038),(.128,-.094,.04),(.146,-.079,.041),(.163,-.071,.041),(.18,-.067,.04)]
    for sign in (-1,1):
        q=[]
        for j,(y,z,x) in enumerate(hooks):
            a=sign*x*(-1)**j
            pos=V(a,y,z)
            m.tube([pos+V(.006*np.sign(a),-.012,.028),pos,pos+V(-.005*np.sign(a),.004,-.003)],.0045,5,'887964',s=6,l=0)
            q.append(pos)
            if j<len(hooks)-1:
                y1,z1,_=hooks[j+1]
                q.append([0,(y+y1)/2+.0028*sign+.0018,(z+z1)/2-.012])
        line(m,q,.0031,stitch if style!=6 else black,11,l=1,s=7,w=3.45)
    if crampon:
        for i,z in enumerate([-.17,-.119,-.066,.035,.077]):
            for x in [-1,1]:
                a=V(.055*x,.023,z)
                m.tube([a,a+V(.006*x,-.018,-.003),a+V(.013*x,-.044,-.016 if i else -.042)],[.014,.011,.002],5,nickel,s=6,u=Z,flat=.32,e=.5,w=2,l=1)
            line(m,[(-.061,.014,z),(.061,.014,z)],.006,steel,5,l=1)
        m.ring((0,.054,-.057),.065,.148,.005,5,'ada692',u=X,v=Z,n=26,s=5,e=.74,l=1)
        for z,y in [(-.153,.093),(-.084,.147)]:
            m.band([(-.063,.028,z),(-.062,.081,z),(0,y+.016,z-.006),(.062,.081,z),(.063,.028,z)],.018,.006,Z,11,'c53b18',smooth=11,l=2)
    R=rot(Y,angle)@rot(X,pitch)
    for p,i,n,*_ in m.parts[start:]:p*=scale
    m.move(start,ank,R)
    bottom=min(p[:,1].min() for p,*_ in m.parts[start:])
    for p,*_ in m.parts[start:]:p[:,1]-=bottom
    return arr(ank)+R@V(0,.162*scale,0)-bottom*Y
def finger(m,pts,r,col,mat=3,w=2.8,l=2,patch=True):
    pp=path(pts,13)
    # knuckles, compressed joint and fingertip
    rr=np.interp(np.linspace(0,1,len(pp)),[0,.13,.28,.39,.45,.56,.67,.73,.81,.9,.962,1],[.84,1.04,1,.95,1.04,.92,.89,.97,.89,.81,.61,.29])*r
    p=m.tube(pp,rr,mat,col,s=9,w=w,l=l,flat=.94,sh=arr([.85,1,.97,.83,1,.99,.96,.78,1,1,.91,.89,.81])[:,None])
    if patch:
        q=p[2:10,1,:]
        line(m,q,.00083,'746352' if mat==3 else '55515a',mat,l=0,s=4,w=1.2)
def hand(m,root,forward,across,bend,mode='grip',color='413639',mat=3,sc=1,targets=None):
    """Palm frame. Across points from index finger toward the pinkie. Bend points to palm."""
    root=arr(root);f=unit(forward);a=unit(arr(across)-dot(f,across)*f)
    b=unit(np.cross(f,a))
    if dot(b,bend)<0:b=-b
    def pt(x,y,z):return root+sc*(a*x+f*y+b*z)
    mid=rgb(color)
    pal=m.tube([pt(0,-.029,0),pt(0,0,0),pt(0,.026,0),pt(.002,.059,.001),pt(.002,.083,.002),pt(.001,.096,.003)],
           arr([.031,.037,.045,.049,.046,.036])*sc,mat,mid,s=18,u=a,flat=[.80,.75,.66,.55,.49,.42],w=2.1,e=.84)
    m.tube([pt(-.018,.005,.006),pt(-.029,.026,.014),pt(-.037,.044,.018),pt(-.042,.057,.02)],arr([.017,.026,.024,.016])*sc,mat,mid,s=11,w=2.2)
    # cuff label and reinforcement on the back of glove
    q=arr([pt(0,.006,-.022),pt(0,.022,-.025),pt(0,.051,-.023),pt(0,.071,-.021)])
    if mat==3:
        m.tube(q,arr([.03,.034,.038,.034])*sc,3,mid*1.35,s=10,u=a,flat=.16,e=.65,w=1.7,l=1)
        m.band([pt(-.032,.016,-.022),pt(0,.016,-.03),pt(.032,.016,-.022)],.014,.005,f,11,black,l=1)
    if mode=='mitten':
        m.tube([pt(0,y,z) for y,z in [(.056,0),(.093,0),(.131,.012),(.15,.024),(.155,.037),(.15,.048)]],arr([.046,.049,.047,.039,.025,.01])*sc,mat,mid,s=16,u=a,flat=.64,w=2)
        for i in range(4):
            x=-.032+.021*i
            line(m,[pt(x,.061,-.017),pt(x,.096,-.022),pt(x,.130,-.011),pt(x,.151,.012)],.0014,coal,3,0)
    else:
        for i in range(4):
            x=(-.032,-.0103,.0114,.0317)[i];y=(.081,.087,.082,.070)[i]
            length=(.083,.089,.081,.069)[i]
            if mode=='open':
                spread=(-.025,-.006,.011,.034)[i]
                q=[pt(x,y-.013,0),pt(x,y,.002),pt(x+spread*.44,y+length*.45,.003),pt(x+spread*.78,y+length*.77,.007),pt(x+spread,y+length,.013 if i!=3 else .018)]
            elif mode=='rest':
                q=[pt(x,y-.013,0),pt(x,y,0),pt(x*1.07,y+length*.41,.011),pt(x*1.12,y+length*.68,.03),pt(x*1.08,y+length*.79,.052)]
            else:
                q=[pt(x,y-.015,0),pt(x,y,.003),pt(x*1.02,y+.023,.019),pt(x,y+.024,.045),pt(x,y+.007,.063),pt(x*.94,y-.015,.067)]
            if targets is not None:q=[pt(x,y-.016,0)]+list(targets[i])
            finger(m,q,(.0119,.0123,.0117,.0107)[i]*sc,mid*(1+.045*(i%2)),mat)
            m.oval(pt(x,y-.007,-.009),arr([.012,.018,.012])*sc,mat,mid,s=8,seg=5,w=1.7,l=1,R=np.column_stack([a,f,b]))
    q=[pt(-.025,.024,.013),pt(-.045,.047,.024)]
    if mode=='open':
        m.tube([pt(-.032,.039,.013),pt(-.048,.058,.018),pt(-.058,.066,.023)],[.021,.016,.009],mat,mid,s=13,w=2)
        m.band([pt(-.033,.013,.022),pt(0,.013,.027),pt(.03,.013,.023)],.012,.003,f,2,'86725b',l=1,smooth=11)
    if mode=='open':q+=[pt(-.062,.067,.028),pt(-.079,.088,.026),pt(-.09,.098,.022)]
    elif mode=='rest':q+=[pt(-.055,.065,.034),pt(-.055,.082,.044),pt(-.044,.096,.048)]
    else:q+=[pt(-.048,.06,.045),pt(-.037,.063,.065),pt(-.014,.063,.076)]
    if targets is not None:q=q[:2]+list(targets[4])
    finger(m,q,.015*sc,mid,mat,w=3)
    return pt(0,.054,.045)
def axe(m,head,short=False):
    x,y,z=head
    q=arr(head)
    # heat treated shaft and ferrule
    v=Y*y
    m.tube([q-v+Y*.018,q-v+Y*.044,q-v*.73,q-v*.38,q-Y*.023,q],[.009,.013,.012,.013,.015,.013],5,'b6531c' if short else 'b07224',s=12,flat=.76,w=1.8)
    m.tube([q-v,q-v+Y*.032,q-v+Y*.059],[.0014,.014,.013],5,nickel,s=8)
    m.tube([q-v+Y*.053,q-v+Y*.066,q-v+Y*.235,q-v+Y*.25],[.013,.018,.016,.013],4,'292829',s=10)
    m.tube(q+arr([[-.144,-.048,0],[-.127,-.027,0],[-.075,.008,0],[-.028,.012,0],[.023,.01,0],[.077,.003,0],[.106,.013,0]]),[.002,.007,.012,.015,.016,.013,.017],5,steel,s=10,u=Y,flat=[.72,.38,.45,.91,1,.87,1.48],w=2)
    for j in range(5):
        e=q+V(-.124+.01*j,-.03+.0067*j,0)
        m.tube([e+Y*.004,e+V(.003,-.012,0)],[.005,.0007],5,nickel,5,l=0)
    m.box(q,(.042,.047,.032),5,'35373f',rad=.006,w=1.4)
    for d in (-1,1):m.tube([q+d*Z*.014,q+d*Z*.019],.006,5,nickel,s=8,l=1)
def carabiner(m,top,r=.046,col='c0822e',theta=.21):
    start=m.mark()
    p=arr([[0,0,0],[-.017,-.005,0],[-.021,-.023,0],[-.016,-.06,0],[-.01,-.083,0],[.006,-.088,0],[.017,-.08,0],[.019,-.064,0],[.026,-.027,0],[.026,-.012,0],[.017,-.002,0]])
    m.tube(p,.0057,5,col,u=Z,loop=True,s=7,smooth=23,w=2)
    m.tube([(.018,-.069,0),(.021,-.055,0),(.025,-.03,0)],[.005,.008,.0075],5,nickel,s=8,w=1.8)
    m.tube([(.021,-.057,0),(.024,-.039,0)],.009,5,coal,s=8,l=1)
    m.move(start,top,rot(Y,theta)@rot(Z,.23))
def harness(m,hip,legs,at=None,height=.61,wide=1):
    x,y,z=hip
    a=np.arange(48)*pi/24
    q=arr(hip)+np.stack([.1735*wide*power(cos(a),.92),.101+.005*sin(2*a+.41)+.006*sin(a),.1335*wide*power(sin(a),.93)+.009],1)
    m.band(q,.064,.012,Y,1,black,loop=True,w=1.4)
    m.band(q+np.stack([.008*cos(a),0*a,.008*sin(a)],1),.034,.011,Y,11,'55535a',loop=True)
    m.box((x,y+.092,z-.138*wide),(.058,.041,.013),5,steel)
    m.box((x,y+.091,z-.144*wide),(.035,.030,.01),11,black)
    m.ring((x,y+.042,z-.176*wide),.020,.048,.0085,11,ember,n=16,s=7,w=1.7)
    for side,leg in legs.items():
        a=np.arange(30)*pi/15
        loop=leg(.18+.024*cos(a)*side,a)
        loop+=np.stack([cos(a),a*0,sin(a)],1)*.005
        m.band(loop,.046,.011,Y,11,'292934',loop=True,w=1.6)
        line(m,np.vstack([loop,loop[0]])-Y*.011,.003,'b46335',11,l=1)
        m.band([leg(.188,-pi/2),arr(hip)+V(side*.057,-.039,-.138)*wide,arr(hip)+V(.008*side,.045,-.166)*wide],.036,.01,X,11,'333339')
        e=arr(hip)+V(.158*side*wide,.098,-.088*wide)
        m.tube([e+V(-.043*side,.008,-.027),e+V(-.03*side,-.053,-.044),e+V(.019*side,-.058,-.014),e+V(.024*side,.009,.038)],.005,11,'6e7775',smooth=12)
        carabiner(m,e+V(.002,-.046,-.028),theta=-side*.64)
        if side>0:
            carabiner(m,e+V(-.021,-.048,-.039),col='afbdc7',theta=.93)
        else:
            o=e+V(.006,-.132,-.016)
            m.ring(o,.019,.023,.007,5,'abaeb2',s=6,n=12)
            m.ring(o-Y*.047,.029,.031,.009,5,'8c959b',s=6,n=15)

