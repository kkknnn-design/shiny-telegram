from tailor import *
def cap(j=1):
    m=Model()
    main=['642435','354657','b75a35','553f30','324351'][j]
    accent=['cd7436','495f71','ddab73','c2a887','c39562'][j]
    # head-local, already sized to the 1.06x head
    t=np.arange(104)[None,:]*pi/52
    def shell(rows,col,amp,k,width=1,w=1):
        a,b,d=[u[:,None] for u in arr(rows).T]
        t=np.arange(144)[None,:]*2*pi/144
        rib=cos((36 if j==1 else 24)*t+sin(173*a)*.52+9*a)
        noise=sin(5*t+45*a)+.5*sin(9*t-23*a)
        r=(amp*rib+.00116*noise)*clip(b/.06,0,1)
        x=(b*width+r)*cos(t)
        z=.014+(d*width+r)*sin(t)
        y=a+(.003*sin(t*3+.68)+.0023*cos(t*5-28*a)-.014*(sin(t)+1))*clip(b/.081,0,1)
        y+=.005*ga(periodic(t+pi/2)/.75)
        if j==2:
            y+=.029*clip((a-.08)/.069,0,1)
            x+=.013*clip((a-.08)/.069,0,1)
        if j==3:
            y-=.012*ga((a-.13)/.019)
            x*=1.045
        y=np.where(z<-.014,np.maximum(.040,y),y)
        p=np.stack([x,y,z],-1)
        C=np.broadcast_to(rgb(col),p.shape).copy()
        if j in [0,4]:
            # stepped diamonds are part of the knitted relief
            diamond=abs((t*(16 if j==4 else 20)/2/pi+.5)%1-.5)*2
            mask=abs(a-.069)/.021+diamond
            C[mask<1.01]=rgb('ecd9ad' if j==4 else 'd7a671')
            C[mask<.43]=rgb('a23323' if j==4 else '863539')
            C[(a<.053).repeat(len(t[0]),axis=1)]=rgb(main)
            p[:,:,[0,2]]*=1+.017*(mask<1)[...,None]
        m.skin(p,2 if j!=3 else (1 if w==1 else 13),C,w=w,sh=.93+.21*rib+.053*noise+.055*sin(315*a+28*t))
    shell([(.057,.092,.102),(.083,.097,.106),(.102,.088,.096),(.118,.074,.08),(.132,.058,.065),(.139,.041,.046),(.145,.022,.025),(.145,.009,.011)],main,.0019,0)
    shell([(.046,.095,.105),(.048,.102,.113),(.054,.104,.115),(.061,.104,.114),(.074,.103,.112),(.083,.101,.11),(.087,.098,.108),(.086,.09,.099)],accent,.00265,0,w=1.6)
    if j==2:
        # gathered yarn tuft with an irregular silhouette
        o=V(.017,.19,.012)
        m.oval(o,(.042,.039,.042),2,accent,s=15,seg=9)
        for i in range(37):
            t=i*2.39996; y=2*(i+.1)/37-1
            q=o+V(cos(t)*sqrt(1-y*y),y,sin(t)*sqrt(1-y*y))*(.037+.003*sin(4*t))
            m.oval(q,(.012,.013,.012),2,rgb(accent)*(.93+.19*cos(t*5)),s=6,seg=4,l=0,w=.7)
    if j in [0,3,4]:
        wool=j!=3
        for sign in (-1,1):
            # ear panels hang beside the cheeks, away from the face mask
            q=arr([(sign*.087,.071,.02),(sign*.098,.039,.023),(sign*.104,-.001,.021),(sign*.106,-.043,.012),(sign*.104,-.074,.005),(sign*.099,-.094,0)])
            rad=arr([.045,.055,.053,.041,.026,.008]) if wool else arr([.05,.068,.071,.069,.061,.042])
            m.tube(q,rad,2 if wool else 1,main,s=16,u=Z,flat=[.23,.22,.21,.23,.33,.72 if wool else .23],e=.83 if wool else .49,w=2)
            if wool:
                a=path([q[-1]+Y*.008,q[-1]+V(.008*sign,-.036,-.006),q[-1]+V(.006*sign,-.075,-.021),q[-1]+V(.018*sign,-.117,-.028)],29)
                for k in range(3):
                    t=np.arange(len(a))*.94+2*pi*k/3
                    p=a+.0032*np.stack([cos(t),t*0,sin(t)],1)
                    m.tube(p,.003,2,[accent,main,bone][k],s=5,l=2 if k==1 else 1)
                m.tube([a[-1]+Y*.009,a[-1],a[-1]-Y*.013,a[-1]-Y*.032],[.005,.009,.009,.013],2,accent,s=9)
                m.tube(q+X*sign*.009,rad*.81,2,accent,s=9,u=Z,flat=.09,l=1)
            else:
                m.tube(q-X*sign*.002-Z*.009,rad*1.07,13,accent,s=16,u=Z,flat=.27,e=.51,w=1.28)
                m.box(q[-1]-.02*Y,(.011,.052,.025),3,main,rad=.005,l=1)
                m.tube([q[-2],q[-2]+sign*X*.017],.009,5,'918069',s=8,l=1)
        if not wool:
            a=np.linspace(-1.14,1.14,26)
            q=np.stack([.105*sin(a),.076+.008*cos(4*a),.008-.111*cos(a)],1)
            m.tube(q,.038,13,accent,s=15,u=Y,flat=.49,e=.66,w=2.2,sh=.92+.13*sin(np.arange(len(a))[:,None]*2.2+np.arange(15)*4.3))
            for i in range(19):
                pos=q[i+3]+unit((q[i+3]-Y*.077))*.014
                pos[1]=max(.056,pos[1]-.019+.007*cos(i))
                m.oval(pos,(.012,.013,.011),13,rgb(accent)*(.97+.14*sin(i*7)),s=6,seg=4,l=0)
    return m

