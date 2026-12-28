"""Offline build. python build.py [name ...] [--round trial]"""
from actors import *
from crowd import *
from reduce import *
from studio import *
import sys,json,argparse
names=['guide','waver','wave_arm','porter','photographer','sitter_cup','sitter_blanket','climber']+['hat%d'%i for i in range(5)]
photographer=photographer_full
def export(model,name,save=False,quick=False):
    v,f=model.merge()
    levels=[4600,1300,340] if name.startswith('hat') else ([7000,1900,450] if name=='wave_arm' else [30000,8000,2400 if name=='sitter_blanket' else 1800])
    for lod,target in enumerate(levels):
        v,f=simplify(v,f,target,lod)
        a=finalize(v,f,model)
        bake(a,12 if quick else (34 if lod==0 else 20),370 if quick else 624)
        if lod==0:high=a
        if save:
            np.savez_compressed('out/%s_lod%d.npz'%(name,lod),**a)
            print(name,lod,len(f),'triangles',flush=True)
        else:break
    return high
def produce(name,rnd='final'):
    start=time.monotonic()
    save=rnd=='final'
    if name.startswith('hat'):
        a=export(cap(int(name[3:])),name,save,not save)
        return
    m,d=globals()[name]()
    a=export(m,name,save,not save)
    allparts=[a]
    if save:
        Path('out/%s.json'%name).write_text(json.dumps(d,ensure_ascii=False,indent=1),'utf8')   # 一人一个文件，可以同时跑几个进程
    if name=='wave_arm':
        return
    if name=='waver':
        arm=export(wave_arm()[0],'wave_arm',False,not save)
        arm['P']=arm['P']@rot(Z,-.147).T+d['armMount']
        arm['N']=arm['N']@rot(Z,-.147).T
        allparts.append(arm)
        d['handFocus']=(arr(d['handFocus'])+X*.089).tolist()
    if 'head' in d:
        hat=export(cap(d['previewHat']),'hat',False,not save)
        allparts.append(headref(d,hat))
    print(name,'baked',round(time.monotonic()-start,1),flush=True)
    shoot(name,join(allparts),d,rnd,1 if not save else 1.24)
    print(name,'done',round(time.monotonic()-start,1),flush=True)
if __name__=='__main__':
    args=argparse.ArgumentParser()
    args.add_argument('people',nargs='*')
    args.add_argument('--round',default='final')
    opts=args.parse_args()
    Path('out').mkdir(exist_ok=True)
    for name in opts.people or names:produce(name,opts.round)

