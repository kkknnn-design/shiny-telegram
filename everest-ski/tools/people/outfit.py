from gear import *
def scarf(m,h,shade='793631',fringe=True):
    # wrapped wool with a pair of overlapping folds and offset tuck
    for j in range(3):
        t=np.arange(48)*pi/24
        r=.123+.008*cos(3*t+j*.47)
        p=np.stack([r*cos(t),h-.059+.033*j+.021*sin(t*2+.6)+.01*cos(t+j),r*sin(t)-.012],1)
        m.tube(p,.038-j*.002,2,rgb(shade)*(.85+j*.08),s=10,u=Y,loop=True,flat=.78,w=1.55)
    q=arr([[-.082,h-.008,-.099],[-.057,h-.081,-.151],[-.051,h-.167,-.184],[-.065,h-.276,-.164],[-.058,h-.348,-.16]])
    p=m.band(q,.099,.022,X,2,shade,smooth=23)
    for i in [-1,0,1]:
        a=path(q,18)+X*(i*.024)-Z*.009
        m.tube(a,.006,2,rgb(shade)*(.78+.18*i),s=6,flat=.63,u=X,l=1)
    if fringe:
        for i in range(-6,7):
            a=q[-1]+X*i*.0071
            m.tube([a+Y*.006,a+V(.001,-.017,.002),a+V(sin(i)*.005,-.037-.004*sin(i*3),.006)],[.0035,.0031,.0013],2,shade,s=5,l=0)
def packs(m,h=.61,width=1,depth=1,style='day',chest=True):
    big=style in ['photo','summit']
    porter=style=='doko'
    fabric={'photo':'31363e','day':'3b5155','summit':'434449','doko':'624432'}[style]
    edge={'photo':'24262b','day':'20272a','summit':'25252c','doko':'4b3425'}[style]
    r=.173 if big else .14
    b=.125 if big else .099
    bottom=.021 if big else .137
    top=h+.039 if big else h-.053
    z=.126*depth+b-.004
    if not porter:
        def warp(p,t):
            p[:,:,2]+=.004*sin(8*t+21*p[:,:,1])+.0035*cos(13*t-14*p[:,:,1])
            p[:,:,1]+=.008*sin(3*t+1)
            return p
        rows=[]
        for a,wid,deep in [(0,.72,.72),(.031,.887,.876),(.102,.96,.96),(.27,.96,1),(.48,1,.96),(.70,.963,1),(.84,.923,.988),(.941,.83,.89),(.986,.68,.66),(1,.49,.38)]:
            rows.append([mix(bottom,top,a),wid*r,deep*b,0,z+.009*sin(2*pi*a)])
        m.loft(rows,1,fabric,s=32,e=.64,warp=warp,w=1.3)
        # padding and lid
        m.oval((0,(bottom+top)/2,z+b-.004),(r*.87,(top-bottom)*.39,.05),1,edge,s=23,seg=13,e=.56)
        m.oval((0,bottom+(top-bottom)*.39,z+b+.008),(r*.83,(top-bottom)*.252,.056),1,fabric,s=21,seg=11,e=.58)
        t=np.arange(48)*pi/24
        q=np.stack([r*.849*power(cos(t),.57),bottom+(top-bottom)*(.5+.393*power(sin(t),.59)),z+b-.007+0*t],1)
        m.tube(q,.005,8,black,s=6,loop=True,w=1.6)
        lock(m,(-.06,top-.062,z+b))
        m.band([(-.058,top-.038,z),(-.052,top+.018,z),(.054,top+.018,z),(.059,top-.038,z)],.021,.009,Z,11,black,smooth=11)
        for df in [.24,.689]:
            t=np.arange(44)*pi/22
            p=np.stack([(r+.003)*power(cos(t),.60),mix(bottom,top,df)+.009*sin(t+.7),z+(b+.045*clip(sin(t),0,1))*power(sin(t),.6)],1)
            m.band(p,.024,.007,Y,11,edge,loop=True,l=1)
            m.box((.063,mix(bottom,top,df),z+b+.038),(.046,.033,.014),8,'21222a',l=1)
        for sign in (-1,1):
            m.oval((sign*(r-.006),bottom+.123,z),(.036,.105,.083),1,edge,s=13,seg=8,e=.55)
            m.band([(sign*r,bottom+.154,z-.077),(sign*(r+.032),bottom+.154,z),(sign*r,bottom+.154,z+.077)],.027,.007,Y,11,black,l=1,smooth=9)
        m.box((0,bottom+.56*(top-bottom),z+b+.053),(.048,.028,.007),3,'875538',l=1)
    for s in (-1,1):
        rad=.128*width
        pts=arr([[s*.094,h-.105,.201],[s*rad,h-.039,.114],[s*(rad+.004),h-.012,.038],
                 [s*rad,h-.015,-.059],[s*rad,h-.086,-.108*depth],[s*.121*width,h-.174,-.135*depth],
                 [s*.137*width,h-.298,-.105*depth],[s*.169*width,h-.391,-.069*depth],
                 [s*.169*width,h-.408,.025],[s*.118*width,h-.397,.17]])
        q=path(pts,30)
        m.band(q,.048 if not porter else .038,.019,X,11,edge,w=1.8)
        m.band(q[2:20]+np.stack([0*q[2:20,1],.008*ga((q[2:20,1]-h)/.048),.011*np.tanh(q[2:20,2]/.045)],1),.027,.005,X,11,fabric,l=1)
        p=pts[5]-Z*.013
        m.box(p,(.056,.034,.018),8,black,l=1)
        m.box(p-Z*.008,(.029,.026,.008),11,'444348',l=1)
    if chest:
        y=h-.197
        m.band([(-.123*width,y,-.154*depth),(-.047,y-.004,-.18*depth),(.046,y-.002,-.177*depth),(.122*width,y,-.153*depth)],.024,.008,Y,11,black,smooth=13,w=2)
        m.box((.032,y-.004,-.18*depth),(.052,.031,.016),8,coal,w=2)
        m.box((.038,y-.004,-.188*depth),(.019,.02,.007),8,'9e6335',l=1)
def tripod(m,h):
    x,z=.211,.234
    for j in range(3):
        v=.023*(X*cos(2*pi*j/3)+Z*sin(2*pi*j/3))
        q=V(x,-.018,z)+v
        m.tube([q,q+Y*.523,q+Y*.562],[.013,.014,.017],5,'41444c',s=9,w=1.3)
        for y in [.012,.139,.264,.51]:
            m.tube([q+Y*(y-.016),q+Y*(y+.017)],.018,4,black,s=8,l=1)
            if y>.12:m.box(q+Y*y+X*.016,(.017,.026,.012),8,'5b5549',l=1)
    m.tube([(x,.503,z),(x,.559,z),(x,.597,z),(x,.617,z)],[.041,.039,.028,.036],8,'292a31',s=15)
    m.box((x,.626,z),(.071,.018,.065),5,'49484a')
    m.tube([(x,.58,z),(x+.062,.515,z+.061),(x+.091,.468,z+.083)],[.006,.009,.014],4,black,s=7)
    for y in [.175,.409]:
        m.band([(.112,y,z-.096),(.223,y,z-.052),(.26,y,z),(.23,y,z+.055),(.12,y,z+.108)],.024,.008,Y,11,'605d54',smooth=15)

