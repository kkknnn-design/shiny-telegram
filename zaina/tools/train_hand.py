"""教「在哪」认用户自己的俄语手写：用 handwriting/ 的字迹库画出成千上万行，接着训练 EasyOCR 的 cyrillic_g2 → data/hand.onnx。
    python -X utf8 zaina/tools/train_hand.py [--hold] [--steps 2400] [--lr 7e-4] [--from 上次的.pth] [--save 这次的.pth] [--out hand.onnx]
--hold：z12、z13 两页不拿来学，只用来考（每 250 步打一次分）；要给用户看成绩就用它。不加则全部用上，那时的分数不算数。
字迹库加了新样本后重练一遍即可（先跑 handwriting/scripts/build_glyphs.py）。只用处理器，2400 步约 35 分钟；需要 torch、easyocr、onnx、onnxruntime、opencv、Pillow。"""
import argparse, ctypes, difflib, functools, glob, json, multiprocessing as mp, os, pickle, re, shutil, subprocess, sys, tempfile, time
from pathlib import Path
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont
ROOT=Path(__file__).resolve().parents[2]; DATA=ROOT/'zaina/data'; HAND=ROOT/'handwriting'; chars=(DATA/'ru.chars.txt').read_text('utf8'); FONTS=['segoesc.ttf','segoepr.ttf','MISTRAL.TTF','MTCORSVA.TTF','comic.ttf']
def rd(p): return cv2.imdecode(np.fromfile(p,np.uint8),1)
T12='''1. Я захотел есть и пошёл в столовую.
2. Мы решили посмотреть балет «Лебединое
озеро» и поехали в Большой театр.
3. Вчера мы решили посмотреть новый фильм
и пошли в кино.
4. Он сел в такси и поехал на вокзал.
5. Она взяла рецепт и пошла в аптеку.
6. Студенты сдали экзамены и поехали
на практику в другой город.
7. Я купил подарок и пошёл к другу
день рождения.'''.split('\n')
T13='''1. В субботу студенты ездили на экскурсию
в школу. Сначала они сидели на уроке
в первом классе. Потом они пошли в
физический кабинет. После урока они пошли
в спортивный зал. Студенты осмотрели
школу и поехали в университет.
2. Вчера было воскресенье. Утром я пошёл
к товарищу. Мы позавтракали и пошли гулять.
Сначала мы пошли в парк, а потом мы пошли
в кино. После кино мы пошли домой.'''.split('\n')
EXAM={'z12.jpg':T12,'z13.jpg':T13}
def quads(im,model,side=960,thr=.3,box=.5,un=1.6):
    h,w=im.shape[:2]; k=side/max(h,w); H=max(32,round(h*k/32)*32); W=max(32,round(w*k/32)*32)
    x=cv2.resize(im,(W,H),interpolation=cv2.INTER_AREA if k<1 else cv2.INTER_LINEAR).astype(np.float32)/255; x=(x-np.array([.485,.456,.406],np.float32))/np.array([.229,.224,.225],np.float32)
    s=model; y=s.run(None,{s.get_inputs()[0].name:x.transpose(2,0,1)[None]})[0][0,0]; c,_=cv2.findContours((y>thr).astype(np.uint8),cv2.RETR_LIST,cv2.CHAIN_APPROX_SIMPLE); r=[]
    for q in c:
        a,b,cw,ch=cv2.boundingRect(q)
        if cw<4 or ch<4: continue
        m=np.zeros((ch,cw),np.uint8); cv2.drawContours(m,[q-[a,b]],-1,1,-1)
        if (y[b:b+ch,a:a+cw]*m).sum()/m.sum()<box: continue
        (cx,cy),(rw,rh),an=cv2.minAreaRect(q)
        if an>45: rw,rh,an=rh,rw,an-90
        d=rw*rh*un/(2*(rw+rh)); r.append((cx*w/W,cy*h/H,(rw+2*d)*w/W,(rh+2*d)*h/H,an))
    return r
def crop(im,q):
    cx,cy,w,h,a=q; M=cv2.getRotationMatrix2D((cx,cy),a,1); M[0,2]+=w/2-cx; M[1,2]+=h/2-cy
    return cv2.warpAffine(im,M,(int(w),int(h)),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
def prep(g,H=64):
    g=g if g.ndim==2 else cv2.cvtColor(g,cv2.COLOR_BGR2GRAY)
    lo,hi=np.percentile(g,1),np.percentile(g,99)
    if g.mean()<(lo+hi)/2: g=255-g; lo,hi=255-hi,255-lo
    if hi-lo<=110: g=np.clip((g.astype(np.float32)-lo)/(max(1,hi-lo))*255,0,255).astype(np.uint8)
    w=max(32,round(g.shape[1]*H/g.shape[0])); return cv2.resize(g,(w,H),interpolation=cv2.INTER_AREA if g.shape[0]>H*1.5 else cv2.INTER_CUBIC)
def ctc(k): return re.sub(r'\s+',' ',''.join(chars[j-1] for i,j in enumerate(k) if j and (i==0 or k[i-1]!=j))).strip()
norm=lambda t:re.sub(r'\s+',' ',t.lower().replace('ё','е').replace('«','').replace('»','').replace('"','')).strip()
def ed(a,b):
    p=list(range(len(b)+1))
    for i,x in enumerate(a):
        c=[i+1]
        for j,y in enumerate(b): c.append(min(p[j]+(x!=y),p[j+1]+1,c[-1]+1))
        p=c
    return p[-1]
def score(pred,truth):   # 每条标准行配最像的识别行；字错率、整词对的比例
    e=n=wk=wn=0
    for t in truth:
        t=norm(t); b=min((norm(p) for p in pred),key=lambda p:ed(p,t),default=''); e+=min(len(t),ed(b,t)); n+=len(t); W=re.findall('[а-я]{3,}',t); g=re.findall('[а-я]{3,}',b); wn+=len(W)
        for x in W:
            if x in g: wk+=1; g.remove(x)
    return 1-e/n,wk,wn

def library(hold,tmp):
    """字迹库的副本（重建过字库，不动原件）；hold = 去掉考题那两页"""
    d=Path(tmp)/'hand'; shutil.copytree(HAND,d,ignore=shutil.ignore_patterns('__pycache__','*.md','glyphs.pkl',*(EXAM if hold else ()))); A=d/'assets/natural'
    for f in ('words.json','boxes.json') if hold else (): j=json.loads((A/f).read_text('utf8')); [j.pop(n,None) for n in EXAM]; (A/f).write_text(json.dumps(j,ensure_ascii=False),'utf8')
    subprocess.run([sys.executable,'-X','utf8',str(d/'scripts/build_glyphs.py')],check=True,stdout=subprocess.DEVNULL); return d
@functools.lru_cache
def corpus():
    """仓库里自己的俄语文本，去掉和考题有三个词连着相同的句子"""
    S=set(); words=lambda t:re.findall('[а-я]+',norm(t)); three=lambda w:{' '.join(w[i:i+3]) for i in range(len(w)-2)}; bad=set().union(*(three(words(t)) for T in EXAM.values() for t in T))
    for f in sum((glob.glob(str(ROOT/p),recursive=True) for p in ('tools/library/oral/*.txt','textbooks/outputs/**/*.md','everest-ski/tools/lang/ru.txt','tools/library/quiz/*.json','tools/library/quiz/*.txt')),[]):
        for m in re.findall(r'[«"(]?[А-Яа-яЁё][А-Яа-яЁё0-9 ,.:;?!()«»"\-—–]{2,}',open(f,encoding='utf8',errors='ignore').read().replace('\u0301','')):
            m=re.sub(r'\s+',' ',m).strip()
            if len(re.findall('[а-яё]',m))>=3 and not bad&three(words(m)): S.add(m)
    return sorted(S),sorted(set(re.findall('[А-Яа-яЁё]{2,}',' '.join(S))))
def fix(t):
    t=t.replace('—','-').replace('–','-').replace('“','«').replace('”','»'); return re.sub(r'\s+',' ',''.join(c for c in t if c in chars or c in '«»')).strip()
class Gen:
    def __init__(s,seed,HD):
        sys.path.insert(0,str(HD/'scripts')); import render; s.C,s.V=corpus()
        s.r=np.random.default_rng(seed); s.h=render.Hand(1.25,seed); d=pickle.load(open(HD/'assets/glyphs.pkl','rb')); s.h.raw=s.h.units=d['units']
        s.xh=s.h.xh; s.f={}; s.real=[]; A=str(HD/'assets/natural')+'/'; W=json.load(open(A+'words.json',encoding='utf8')); B=json.load(open(A+'boxes.json',encoding='utf8'))
        for n,m in W.items():
            if not n.endswith('.jpg') or not os.path.exists(A+n): continue
            g=cv2.cvtColor(rd(A+n),cv2.COLOR_BGR2GRAY).astype(np.float32); bg=np.median(g); a=np.clip((g-bg-50)/(235-bg-50),0,1) if bg<128 else np.clip((bg-50-g)/(bg-50-20),0,1)
            for k,t in m.items():
                b=[B[n][int(i)] for i in k.split('+')]; x0=min(q[0] for q in b); y0=min(q[1] for q in b); x1=max(q[0]+q[2] for q in b); y1=max(q[1]+q[3] for q in b); c=a[max(0,y0-1):y1+1,max(0,x0-1):x1+1]
                p=c.sum(1); ok=np.where(p>.45*np.sort(p)[-max(3,len(p)//6):].mean())[0]; base,top=ok[-1],ok[0]; body=max(6,base-top)
                if fix(t): s.real.append((c,base,body,fix(t)))
    def text(s):
        r=s.r; q=r.random()
        if q<.62:
            w=s.C[r.integers(len(s.C))].split(); n=int(r.integers(1,8)); i=int(r.integers(0,max(1,len(w)-n+1))); t=' '.join(w[i:i+n])
        elif q<.92: t=' '.join(s.V[r.integers(len(s.V))] for _ in range(int(r.integers(1,5))))
        else: t=['%d.%d. '%(r.integers(1,9),r.integers(1,9)),'%d) '%r.integers(1,30),'%d.%02d.%d '%(r.integers(1,31),r.integers(1,13),r.integers(2024,2028))][r.integers(3)]+s.V[r.integers(len(s.V))]
        if r.random()<.1: t='%d. '%r.integers(1,20)+t
        return fix(t)[:58].strip()
    def ink(s,t,real):
        """一行字的墨迹：返回 0..1 的图和对应文字"""
        r=s.r; X=s.xh; H=int(X*6); base=X*3.7; cv=np.zeros((H,int(X*(len(t)*1.9+8))),np.float32); x=X*1.5; sp=r.uniform(.45,1.5); slope=r.uniform(-.03,.05) if real or r.random()<.6 else 0; wr=r.uniform(-.02,.1) if r.random()<.6 else 0; out=[]
        def put(a,b,x,dy):
            nonlocal cv
            y=int(round(base+dy-b)); x=int(round(x)); h,w=a.shape
            if x+w+4>cv.shape[1]: cv=np.pad(cv,((0,0),(0,x+w+400-cv.shape[1])))
            y0=max(0,y); y1=min(H,y+h)
            if y1>y0 and x>=0: cv[y0:y1,x:x+w]=np.maximum(cv[y0:y1,x:x+w],a[y0-y:y1-y])
        def tilt(a,b,w0):
            if abs(wr)<.015: return a,b
            h,w=a.shape; M=np.float32([[1,0,0],[-wr,1,wr*w/2]]); return cv2.warpAffine(a,M,(w,h)),b
        if real:
            for _ in range(int(r.integers(1,6))):
                a,b,body,w=s.real[r.integers(len(s.real))]; k=X/body*r.uniform(.85,1.15); a=cv2.resize(a,None,fx=k*r.uniform(.9,1.12),fy=k,interpolation=cv2.INTER_AREA if k<1 else cv2.INTER_CUBIC); put(np.clip(a,0,1),b*k,x,-slope*x+r.normal(0,.05)*X); x+=a.shape[1]+sp*X*r.uniform(.7,1.3); out.append(w)
            return cv,' '.join(out)
        for w in t.split(' '):
            pl,wl=s.h.word(w)
            c2=np.zeros((H,int(wl+X*2)),np.float32)
            for g,dx in pl:
                a=g['a']; y=int(round(base-g['base'])); xx=int(round(dx+X)); h,ww=a.shape; y0=max(0,y); y1=min(H,y+h); x0=max(0,xx); x1=min(c2.shape[1],xx+ww)
                if y1>y0 and x1>x0: c2[y0:y1,x0:x1]=np.maximum(c2[y0:y1,x0:x1],a[y0-y:y1-y,x0-xx:x1-xx])
            c2,_=tilt(c2,base,wl); put(c2,base,x-X,-slope*x+r.normal(0,.05)*X); x+=wl+sp*X*r.uniform(.8,1.25)
        return cv,t
    def fontink(s,t):
        r=s.r; fn=FONTS[r.integers(len(FONTS))]
        if fn not in s.f: s.f[fn]=ImageFont.truetype('C:/Windows/Fonts/'+fn,52)
        im=Image.new('L',(int(len(t)*40+120),150),0); ImageDraw.Draw(im).text((40,30),t,font=s.f[fn],fill=255,stroke_width=int(r.integers(0,2))); return np.asarray(im,np.float32)/255,t
    def sample(s):
        r=s.r; q=r.random(); t=s.text()
        while len(t)<2: t=s.text()
        a,t=s.fontink(t) if q<.12 else s.ink(t,q<.38)
        h,w=a.shape; sh=r.uniform(-.25,.3) if r.random()<.7 else 0; sx=r.uniform(.78,1.25); ro=np.tan(np.radians(r.uniform(-1.6,1.6)))
        M=np.float32([[sx,-sh,sh*h*.6],[-ro*sx,1,ro*w*sx/2]]); W2=int(w*sx+abs(sh)*h+10); a=cv2.warpAffine(a,M,(W2,h))
        if r.random()<.6:   # 手抖
            g=lambda m:cv2.resize(r.normal(0,1,(4,max(3,W2//25))).astype(np.float32),(W2,h),interpolation=cv2.INTER_CUBIC)*m; yy,xx=np.mgrid[0:h,0:W2].astype(np.float32); a=cv2.remap(a,xx+g(1.3),yy+g(1.5),cv2.INTER_LINEAR)
        ys=np.where(a.max(1)>.3)[0]; xs=np.where(a.max(0)>.3)[0]
        if len(ys)==0: return s.sample()
        ih=ys[-1]-ys[0]+1; y0=ys[0]-ih*r.uniform(-.04,.4); y1=ys[-1]+1+ih*r.uniform(-.04,.4); x0=xs[0]-ih*r.uniform(0,.6); x1=xs[-1]+1+ih*r.uniform(0,.6); k=64/(y1-y0); nw=int(np.clip((x1-x0)*k,32,1500))
        P=cv2.getPerspectiveTransform(np.float32([[x0,y0],[x1,y0],[x1,y1],[x0,y1]]),np.float32([[0,0],[nw,0],[nw,64],[0,64]])); src=cv2.GaussianBlur(a,(0,0),max(.1,.35/k)) if k<1 else a; a=cv2.warpPerspective(src,P,(nw,64))
        if r.random()<.5: d=r.uniform(.4,1.1); b=cv2.GaussianBlur(a,(0,0),d); a=np.clip((b-.5+r.uniform(-.12,.2))*r.uniform(1.6,3)+.5,0,1)
        if r.random()<.25:  # 上下行的笔画探进来
            o,_=s.ink(s.text() or 'и',False); oy=np.where(o.max(1)>.3)[0]
            if len(oy):
                o=cv2.resize(o,None,fx=k*1.0,fy=k*1.0,interpolation=cv2.INTER_AREA); oy=np.where(o.max(1)>.3)[0]; m=int(r.integers(3,12)); o=o[:, :nw]; ww=o.shape[1]
                if len(oy)>m:
                    if r.random()<.5: a[:m,:ww]=np.maximum(a[:m,:ww],o[oy[-1]-m+1:oy[-1]+1])
                    else: a[-m:,:ww]=np.maximum(a[-m:,:ww],o[oy[0]:oy[0]+m])
        bg=r.uniform(185,255); ik=r.uniform(0,90) if bg>200 else r.uniform(0,50); B=np.full((64,nw),bg,np.float32)
        if r.random()<.25: B+=cv2.resize(r.normal(0,6,(2,4)).astype(np.float32),(nw,64))
        q=r.random()
        if q<.7:           # 方格 / 横线
            p=64*r.uniform(.45,2.2); d=bg*r.uniform(.03,.28); lw=int(r.integers(1,4)); y=r.uniform(0,p); sl=r.uniform(-.012,.012)
            while y<70: cv2.line(B,(0,int(y)),(nw,int(y+sl*nw)),float(bg-d),lw); y+=p
            if q<.55:
                x=r.uniform(0,p)
                while x<nw: cv2.line(B,(int(x),0),(int(x-sl*64),64),float(bg-d),lw); x+=p
        g=B*(1-a)+ik*a
        if r.random()<.5: g=cv2.GaussianBlur(g,(0,0),r.uniform(.3,1.3))
        if r.random()<.25: f=r.uniform(.35,.7); g=cv2.resize(cv2.resize(g,None,fx=f,fy=f,interpolation=cv2.INTER_AREA),(nw,64),interpolation=cv2.INTER_CUBIC)
        g+=r.normal(0,r.uniform(0,7),g.shape); g=np.clip(g,0,255).astype(np.uint8)
        if r.random()<.3: g=cv2.imdecode(cv2.imencode('.jpg',g,[1,int(r.integers(30,85))])[1],0)
        return g,t.replace('«','').replace('»','') if '«' not in chars else t

if mp.current_process().name=="MainProcess": import torch, onnxruntime as ort   # 画字的子进程用不着
def work(q,seed,B,HD):
    cv2.setNumThreads(1); g=Gen(seed,HD); enc={c:i+1 for i,c in enumerate(chars)}
    while True:
        S=[]
        while len(S)<B*8:
            a,t=g.sample(); T=a.shape[1]//4-1; L=[enc[c] for c in t if c in enc]
            if L and T>=len(L)+sum(x==y for x,y in zip(L,L[1:]))+2 and a.shape[1]<1300: S.append((a,L))
        S.sort(key=lambda s:s[0].shape[1]); bs=[S[i:i+B] for i in range(0,len(S),B)]; g.r.shuffle(bs)
        for b in bs: q.put(b)
def model(path):
    from easyocr.model.vgg_model import Model
    m=Model(1,256,256,len(chars)+1); sd=torch.load(path or os.path.expanduser('~/.EasyOCR/model/cyrillic_g2.pth'),map_location='cpu',weights_only=True); m.load_state_dict({k.replace('module.',''):v for k,v in sd.items()}); return m
def fwd(m,x): f=m.FeatureExtraction(x).mean(2).permute(0,2,1); return m.Prediction(m.SequenceModeling(f))
def evalu(m):
    D5=ort.InferenceSession(DATA/'lines.onnx',providers=['CPUExecutionProvider']); m.eval(); r=[]
    for n,T in EXAM.items():
        im=rd(HAND/'assets/natural'/n); P=[]
        for q in quads(im,D5):
            with torch.no_grad(): P.append(ctc(fwd(m,torch.from_numpy(prep(crop(im,q)).astype(np.float32)/127.5-1)[None,None])[0].argmax(1).tolist()))
        r.append((score(P,T),P))
    return r
def main(steps,out,start,lr,HD,B=16,th=11):
    torch.set_num_threads(th); torch.manual_seed(1); m=model(start); q=mp.Queue(40)
    ws=[mp.Process(target=work,args=(q,1000+i+int(time.time())%9999,B,HD),daemon=True) for i in range(4)]; [w.start() for w in ws]
    opt=torch.optim.AdamW(m.parameters(),lr=lr,weight_decay=1e-4); sch=torch.optim.lr_scheduler.OneCycleLR(opt,lr,total_steps=steps,pct_start=.08,final_div_factor=50); lf=torch.nn.CTCLoss(zero_infinity=True); t=time.time(); av=0
    for s in range(1,steps+1):
        b=q.get(); W=max(a.shape[1] for a,_ in b); x=np.stack([np.pad(a,((0,0),(0,W-a.shape[1])),mode='edge') for a,_ in b]).astype(np.float32)/127.5-1
        m.train(); [k.eval() for k in m.modules() if isinstance(k,torch.nn.BatchNorm2d)]
        y=fwd(m,torch.from_numpy(x)[:,None]).log_softmax(2); il=torch.tensor([min(y.shape[1],a.shape[1]//4-1) for a,_ in b]); L=[l for _,l in b]
        loss=lf(y.permute(1,0,2),torch.tensor(sum(L,[])),il,torch.tensor([len(l) for l in L])); opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(),5); opt.step(); sch.step(); av=loss.item() if s==1 else av*.98+loss.item()*.02
        if s in (10,50) or s%250==0 or s==steps:
            r=evalu(m); print(s,'损失 %.3f'%av,'%.0fs'%(time.time()-t),' | '.join('逐字 %.0f%% 整词 %d/%d'%(a[0]*100,a[1],a[2]) for a,_ in r),flush=True); torch.save(m.state_dict(),out)
    [w.terminate() for w in ws]; return m
def export(m,path):
    """→ ONNX：每一步最可能的三个字 k 和把握 p；权重半精度，用时转回单精度"""
    import onnx; from onnx import numpy_helper as nh,helper
    class Net(torch.nn.Module):
        def __init__(s): super().__init__(); s.m=m
        def forward(s,x): p,k=torch.topk(torch.softmax(fwd(s.m,x),2)[0],3,1); return k,p
    f=os.path.join(tempfile.mkdtemp(),'a.onnx'); net=Net().eval(); torch.onnx.export(net,(torch.randn(1,1,64,400),),f,input_names=['x'],output_names=['k','p'],dynamic_axes={'x':{3:'w'},'k':{0:'t'},'p':{0:'t'}},opset_version=13,dynamo=False); net.eval()   # 导出会把模型拨回训练状态
    g=onnx.load(f); init,ca=[],[]
    for t in g.graph.initializer:
        a=nh.to_array(t)
        if a.dtype==np.float32 and a.size>1000: init.append(nh.from_array(a.astype(np.float16),t.name+'_h')); ca.append(helper.make_node('Cast',[t.name+'_h'],[t.name],to=onnx.TensorProto.FLOAT))
        else: init.append(t)
    nd=ca+list(g.graph.node); del g.graph.initializer[:]; g.graph.initializer.extend(init); del g.graph.node[:]; g.graph.node.extend(nd); g.ir_version=7; onnx.checker.check_model(g); onnx.save(g,path)
    D5=ort.InferenceSession(DATA/'lines.onnx',providers=['CPUExecutionProvider']); s=ort.InferenceSession(path,providers=['CPUExecutionProvider']); im=rd(HAND/'assets/natural/z12.jpg'); n=0; Q=quads(im,D5)
    for q in Q:
        x=(prep(crop(im,q)).astype(np.float32)/127.5-1)[None,None]
        with torch.no_grad(): n+=net(torch.from_numpy(x))[0][:,0].tolist()==s.run(None,{'x':x})[0][:,0].tolist()
    print(path,os.path.getsize(path)>>10,'KB，和原模型一致',n,'/',len(Q)); assert n>=len(Q)-1

if __name__=='__main__':
    a=argparse.ArgumentParser(); a.add_argument('--hold',action='store_true'); a.add_argument('--steps',type=int,default=2400); a.add_argument('--lr',type=float,default=7e-4); a.add_argument('--from',dest='start'); a.add_argument('--save',default=os.path.join(tempfile.gettempdir(),'hand.pth')); a.add_argument('--out',default=str(DATA/'hand.onnx')); a=a.parse_args()
    ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(),0x4000)   # 低于正常优先级，不拖慢电脑
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp: m=main(a.steps,a.save,a.start,a.lr,library(a.hold,tmp))
    export(m,a.out)
