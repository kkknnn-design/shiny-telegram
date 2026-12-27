"""战斗服试拍：python src/shot_body.py 输出.png 方位:仰角,... full|torso|arm|boots 宽 采样。"""
import os,sys,math, materials
import numpy as np
import bpy, mathutils
from PIL import Image
import blib as B
import shot_head, hairload

OUT=os.environ['OUT']
FR={'bust':((0,-.045,.085),.33,1.25),'full':((.045,-.775,0),1.14,1.74),'torso':((-.018,-.333,0),.714,1.34),
    'arm':((-.298,-.744,.039),.316,1.39),'boots':((-.051,-1.48,0),.625,.82),
    'collar':((0,-.235,.05),.20,.95),'shoulder':((-.004,-.262,0),.56,.62),'low':((-.24,-1.36,.05),.80,1.),'gun':((-.315,-1.12,.18),.62,1.7),'dark':((-.275,-.86,.05),.56,1.4),'tips':((-.236,-.872,.012),.135,.9),'legs':((-.02,-1.12,0),.62,1.05),'chest':((0,-.4,0),.61,1.04),'belt':((0,-.769,0),.659,.97)}

def surface(k):
    NAIL={'nail':(.54,.27,(1,.67,.55)),'nailtip':(.55,.36,(1,.9,.76)),'cuticle':(.24,.5,(1,.5,.4))}
    if k not in NAIL:return materials.make(k)
    if not os.environ.get('NOGUN'):return obsidian()   # 右手已归黑暗，指甲也是
    al,r,c=NAIL[k]; t=B.NT(k); o=t.obj()
    b=t.principled(Base_Color=tuple(al*i for i in c),Roughness=r,Specular_IOR_Level=.5)
    t.link(t.bump(t.noise(o,650,2,.58),.0004,.5),b.inputs['Normal'])
    return t.done(b.outputs[0])

def cape_cloth():
    # 旧厚呢：粗斜纹、绒毛起球、褶棱磨得发亮发白、下摆沾灰、零星线头；比战斗服更黑更哑
    t=B.NT('披风呢'); o=t.obj(); M=t.math; uv=t.attr('uvm',vec=True)
    sc=t.n('ShaderNodeVectorMath',operation='SCALE'); t.link(uv,sc.inputs[0]); sc.inputs['Scale'].default_value=.62
    h,_=materials.weave(t,sc.outputs[0],'twill')
    big=t.noise(o,6,5,.66); mid=t.noise(o,70,4,.62); fuzz=t.noise(o,1300,3,.7); pill=t.rng(t.voro(o,210,'F1'),.26,.10); pill=M('MULTIPLY',pill,t.rng(t.noise(o,23,3),.50,.66))
    we=materials.worn(t,o,.85,.508,.56,20); du=materials.dust(t,o,.8)
    lint=t.rng(t.noise(t.obj((1,1,.18)),620,1,.5,1.4),.745,.80)
    c=t.mix(t.rng(big,.3,.72),(.0042,.0043,.0049),(.0125,.0126,.0136))
    c=t.mix(M('MULTIPLY',M('SUBTRACT',1.,h),.65),c,(.0015,.0015,.0018))
    c=t.mix(we,c,(.034,.034,.036)); c=t.mix(M('MULTIPLY',pill,.45),c,(.022,.022,.024)); c=t.mix(M('MULTIPLY',lint,.5),c,(.075,.073,.070)); c=t.mix(du,c,(.046,.041,.035))
    b=t.principled(Base_Color=c,Roughness=t.rng(mid,.25,.75,.95,.74),Specular_IOR_Level=.30,Sheen_Weight=.13,Sheen_Roughness=.38,Sheen_Tint=(.50,.54,.62))
    cr=t.noise(o,26,2,.5,.9); cr=M('POWER',M('SUBTRACT',1.,M('MULTIPLY',M('ABSOLUTE',M('SUBTRACT',cr,.5)),4.6),clamp=True),2.2)
    n=t.bump(M('MULTIPLY',cr,t.rng(t.noise(o,8,2),.42,.64)),.0040,.7)
    n=t.bump(mid,.0016,.65,n); n=t.bump(pill,.0006,.7,n); n=t.bump(h,.00075,1.,n)
    t.link(t.bump(fuzz,.00035,.7,n),b.inputs['Normal'])
    return t.done(b.outputs[0])

def void():
    # 黑暗本身：不反光、不透光，只剩轮廓
    t=B.NT('黑暗'); return t.done(t.principled(Base_Color=(0,0,0),Roughness=1.,Specular_IOR_Level=0.).outputs[0])

def obsidian():
    t=B.NT('黑曜'); o=t.obj()
    b=t.principled(Base_Color=(.0012,.0012,.0014),Roughness=t.rng(t.noise(o,60,3),.3,.7,.30,.46),Specular_IOR_Level=.55)
    return t.done(b.outputs[0])

def haze():
    # 只吸光、不散光的薄雾：黑暗的软边。密度按到手臂—枪轴线的距离算，再用噪声撕开
    from build_gun import O,G
    t=B.NT('暗雾'); g=t.n('ShaderNodeNewGeometry').outputs['Position']
    def V(op,a,b,i='Vector'):
        x=t.n('ShaderNodeVectorMath',operation=op)
        for k,q in ((0,a),(1,b)):
            if isinstance(q,tuple):x.inputs[k].default_value=q
            else:t.link(q,x.inputs[k])
        return x.outputs[i]
    ax=tuple(B.tb(G[None])[0]/np.linalg.norm(B.tb(G[None])[0])); q=V('SUBTRACT',g,tuple(B.tb(O[None])[0]))
    s=V('DOT_PRODUCT',q,ax,'Value'); x=t.n('ShaderNodeVectorMath',operation='SCALE'); x.inputs[0].default_value=ax; t.link(s,x.inputs['Scale'])
    d=V('LENGTH',V('SUBTRACT',q,x.outputs[0]),(0,0,0),'Value')
    n=t.noise(g,11,4,.62,1.2)
    reach=t.math('ADD',t.math('MULTIPLY',t.rng(n,.32,.70),.105),.012)
    k=t.math('MULTIPLY',t.rng(t.math('DIVIDE',d,reach),1.,.35),t.math('MULTIPLY',t.rng(s,-.20,-.03),t.rng(s,.30,.06)))
    a=t.n('ShaderNodeVolumeAbsorption'); a.inputs['Color'].default_value=(0,0,0,1); t.link(t.math('MULTIPLY',k,75.),a.inputs['Density'])
    t.link(a.outputs[0],t.out.inputs['Volume']); m=t.m
    m.cycles.volume_step_rate=1.5
    c=O; e=np.array([[x,y,z] for x in(-1,1) for y in(-1,1) for z in(-1,1)])*[150,330,190]+c+[0,-20,30]
    B.mesh('暗雾',e,[[0,1,3,2],[6,7,5,4],[0,4,5,1],[2,3,7,6],[1,5,7,3],[0,2,6,4]],m,smooth=False)

def gunmetal(k):
    # 枪：磷化黑钢、尼龙护木、镀膜镜片；墨迹属性 k 越大越归于黑暗
    al,ro,me,wear={'gun':(.020,.40,.85,1),'brake':(.024,.36,.9,1),'steel':(.05,.3,.9,1),'guard':(.012,.52,0,.35),'scope':(.013,.33,.55,.6),'rubber':(.010,.7,0,0),'lens':(.004,.03,0,0),'void':(0,1,0,0)}[k]
    t=B.NT('枪'+k); o=t.obj(); ink=t.attr('k'); keep=t.math('SUBTRACT',1.,ink,clamp=True)
    a=t.noise(o,38,4,.62); f=t.noise(o,1500,2,.6)
    edge=t.n('ShaderNodeNewGeometry').outputs['Pointiness']
    w=t.math('MULTIPLY',t.math('MULTIPLY',t.rng(edge,.515,.57),t.rng(a,.35,.7)),wear)
    c=t.mix(w,(al,al*1.02,al*1.08),(al*4+.03,al*4+.03,al*4+.033)); c=t.mix(ink,c,(0,0,0))
    b=t.principled(Base_Color=c,Metallic=t.math('MULTIPLY',keep,me),Roughness=t.rng(a,.2,.8,ro+.09,ro-.06),Specular_IOR_Level=t.math('MULTIPLY',keep,.5 if k!='void' else 0))
    if k!='lens':t.link(t.bump(f,.00012 if k!='guard' else .0003,.5),b.inputs['Normal'])
    return t.done(b.outputs[0])

def load_dark():
    d=np.load(f'{OUT}/gun.npz')
    for key in d:
        if key.endswith('_v'):
            k=key[:-2]; o=B.mesh('枪 '+k,d[key],d[k+'_q'],gunmetal(k),{'k':d[k+'_k']})
            if k in('guard','brake'):
                x=o.modifiers.new('厚','SOLIDIFY'); x.thickness=.0028; x.offset=-1
    d=np.load(f'{OUT}/dark.npz'); m=void()
    B.mesh('黑暗核',d['cv'],d['cq'],m); B.mesh('影子池',d['pv'],d['pq'],m)
    B.hair('墨丝',d['P'],d['R'],m); B.hair('影须',d['tP'],d['tR'],m); B.hair('黑索',d['rP'],d['rR'],obsidian())
    haze()

def load(crop):
    if crop in ('full','torso','chest','bust','collar'):
        shot_head.load_head()
        hairload.load()
    head=set(bpy.context.scene.objects)
    mats={}
    for file in ['coat','pants','boots','hardware']+([] if os.environ.get('NOCAPE') else ['clasps']):
        if crop=='boots' and file in ['coat','hardware','clasps']:continue
        if crop not in ('full','boots','legs') and file=='boots':continue
        path=f'{OUT}/{file}.npz'
        if not os.path.exists(path):continue
        d=np.load(path)
        for key in d:
            if not key.endswith('_v'):continue
            k=key[:-2]
            if k not in mats:mats[k]=surface(k)
            B.mesh(file+' '+k,d[key],d[k+'_q'],mats[k],uv=d[k+'_u'] if k+'_u' in d else None)
    if crop!='boots':
        d=np.load(f'{OUT}/armhair.npz')
        B.hair('臂毛',d['P'],d['R'],B.mat_hair('细毛',.54,.12,.43,.54))
        for file in ['forearm','hand','lefthand']:
            path=f'{OUT}/{file}.npz'
            if not os.path.exists(path):continue
            d=np.load(path)
            skin=bpy.data.materials.get('皮肤') or B.mat_skin(np.load(f'{OUT}/detail.npz'))
            B.mesh(file,d['v'],d['q'],skin,{k:d[k] for k in d if k not in ['v','q']})
    if os.path.exists(f'{OUT}/gun.npz') and not os.environ.get('NOGUN'):load_dark()
    if os.path.exists(f'{OUT}/cape.npz') and not os.environ.get('NOCAPE'):
        d=np.load(f'{OUT}/cape.npz')
        m=cape_cloth()
        for k in 'ab':
            o=B.mesh('披风'+k,d[k+'v'],d[k+'q'],m,{'uvm':d[k+'u']})
            x=o.modifiers.new('细分','SUBSURF'); x.levels=x.render_levels=1
            f=d[k+'f']; f=f[:,:1]+(f-f[:,:1])*np.random.default_rng(3).uniform(.12,.42,(len(f),1,1))            # 毛边只留短短一圈线头
            B.hair('毛边'+k,f,d['r'],m)
    return head if crop in ('full','torso','chest','bust','collar') else set()

def link(lights,objs,name):
    # 灯光只照指定物体（影子仍由全身投下）
    c=bpy.data.collections.new(name)
    for o in objs:c.objects.link(o)
    for l in lights:l.light_linking.receiver_collection=c

def rig(head,body,dim=1.):
    # 同肖像的打法：左前高位主光，背后两侧冷轮廓光勾出黑衣，补光压得很低，另半张脸沉下去
    B.world((.024,.027,.033))
    l=[B.area((-1.05,-1.25,.80),(0,0,-.42),.42,46,(1,.965,.925),1.7),
       B.area((1.20,.95,.30),(0,0,-.62),.45,40,(.80,.89,1),2.1),
       B.area((-1.15,1.02,.10),(0,0,-.70),.45,30,(.85,.93,1),2),
       B.area((1.2,-1.4,-.35),(0,0,-.7),1.3,5.5,(.86,.93,1),1.8),
       B.area((-.80,-1.15,-1.15),(0,0,-1.42),.55,13,(1,.96,.93),.89)]
    if head:
        link(l,body,'身')
        T=(0,-.085,-.015)                      # 脸用定稿肖像的那套灯
        link([B.area((-1.22,-.86,.72),T,.70,27,(1,.972,.94)),B.area((1.18,.78,.02),T,.40,14,(.86,.93,1)),
              B.area((-.98,.98,.04),T,.40,9,(.9,.95,1)),B.area((.9,-1.4,0),T,1.3,2.6,(.88,.94,1))],head,'头')
    if head:shot_head.eyelight();shot_head.hairlight()
    # 窗口渐变背景延伸到地面，近处保留真实接触阴影
    for floor in (False,True):
        t=B.NT('地面' if floor else '雾')
        tc=t.n('ShaderNodeTexCoord')
        z=t.n('ShaderNodeVectorMath',operation='DISTANCE')
        t.link(tc.outputs['Window'],z.inputs[0])
        z.inputs[1].default_value=(.54,.52,0)
        e=t.n('ShaderNodeEmission')
        t.link(t.mix(t.rng(z.outputs['Value'],.07,.74),tuple(i*dim for i in (.151,.172,.194)),tuple(i*(.4+.6*dim) for i in (.028,.032,.04))),e.inputs['Color'])
        if not floor:
            m=t.done(e.outputs[0]); m.cycles.emission_sampling='NONE'
            o=B.mesh('背景',np.array([[x*7800,y*7800,z*7800] for x in (-1,1) for y in (-1,1) for z in (-1,1)]),
                     [[0,1,3,2],[6,7,5,4],[0,4,5,1],[2,3,7,6],[1,5,7,3],[0,2,6,4]],m,smooth=False)
            o.visible_diffuse=o.visible_glossy=o.visible_transmission=o.visible_shadow=o.visible_volume_scatter=False
            continue
        r=t.n('ShaderNodeVectorMath',operation='LENGTH')
        t.link(t.obj((1,1,0)),r.inputs[0])
        mix=t.n('ShaderNodeMixShader')
        t.link(t.math('MULTIPLY',t.rng(r.outputs['Value'],.36,1.47),t.n('ShaderNodeLightPath').outputs['Is Camera Ray']),mix.inputs[0])
        t.link(t.principled(Base_Color=(.058,.065,.079),Roughness=.79).outputs[0],mix.inputs[1])
        t.link(e.outputs[0],mix.inputs[2])
        m=t.done(mix.outputs[0]); m.cycles.emission_sampling='NONE'
    floor=B.mesh('台面',np.array([[-4200,-1668,-4200],[-4200,-1668,4200],[4200,-1668,4200],[4200,-1668,-4200]]),[[0,1,2,3]],m)
    if head:bpy.data.collections['身'].objects.link(floor)

def shoot(out,views,crop,w,spp):
    B.reset()
    head=load(crop)
    rig(head,[o for o in bpy.context.scene.objects if o not in head and o.type!='LIGHT'],.5 if crop=='bust' else 1.)
    (x,y,z),width,asp=FR[crop]
    target=np.array([x,-z,y])
    scene=B.setup(w,round(w*asp),spp,bounces=5)
    scene.render.use_persistent_data=True
    if not os.environ.get('SMOOTH'):B.keep_detail()
    if os.environ.get('CROP'):                                   # 按成片像素密度只渲一块，查质感
        r=scene.render; r.use_border=r.use_crop_to_border=True; r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y=map(float,os.environ['CROP'].split(','))
    images=[]
    for view in views.split(','):
        az,el=np.radians(([float(x) for x in view.split(':')]+[0])[:2])
        d=4.9 if crop=='full' else 2.35
        dr=np.array([math.sin(az)*math.cos(el),-math.cos(az)*math.cos(el),math.sin(el)])
        B.camera(tuple(target+d*dr),tuple(target),36*d/(width*max(1,asp)))
        if head:shot_head.eyelight(mathutils.Vector(dr))
        path=f'{OUT}/_body_{os.getpid()}.png'
        B.render(path)
        with Image.open(path) as im:images.append(np.array(im.convert('RGB')))
        os.remove(path)
    Image.fromarray(np.concatenate(images,1)).save(out)

if __name__=='__main__':
    shoot(*sys.argv[1:4],int(sys.argv[4]),int(sys.argv[5]))
