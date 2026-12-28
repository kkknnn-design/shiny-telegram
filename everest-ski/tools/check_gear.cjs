// 每类装备从 0 档到 7 档，别的都固定在第 2 档，在真的物理里跑同一段，看结果是不是一档比一档好
// 用法：node everest-ski/tools/check_gear.cjs，有哪一档反而变差就退出码 1
const P=require('node:path').join(__dirname,'../js/');
require(P+'terrain-data.js');require(P+'towers-data.js');const SKI=require(P+'core.js');require(P+'data.js');require(P+'physics.js');
(async()=>{const w=await SKI.World.create(globalThis.TERRAIN), base=(ride,id,t)=>{const g={ride,cut:0};for(const q of SKI.GEAR)g[q.id]=2;g[id]=t;return g;};
 const mk=(L,s,v,g,free)=>{const lv=Object.assign({},SKI.level(L));const c=SKI.buildCourse(w,lv),S=new SKI.Sim(w,c,g);S.start();S.place(SKI.getRoute(w,lv.route),s,SKI.getRoute(w,lv.route).line(s),v);S.acts=[];S.blocks=[];return S;};
 const run=(S,T,f,each)=>{for(let i=0;i<T*120;i++){S.step(SKI.STEP,Object.assign({turn:0,dx:0,dy:0},f(S,i/120)));S.events.length=0;if(each&&each(S,i/120))return i/120;}return T;}, bot=S=>SKI.bot(S,[],1);
 const T={
  dist:(r,g)=>{let d=0;for(const [L,s] of [[5,5000],[13,0]]){const S=mk(L,s||mk0[L],10,g);const a=S.main;run(S,22,bot);d+=S.main-a;}return d;},
  stop:(r,g)=>{const S=mk(5,5600,22,g),x=S.x,z=S.z;run(S,8,()=>({brake:1}),q=>q.v<.6);return -Math.hypot(S.x-x,S.z-z);},
  turn:(r,g)=>{const S=mk(5,5600,17,g),y=S.yaw;return -run(S,6,()=>({go:1,turn:1}),q=>Math.abs(q.yaw-y)>1);},
  slalom:(r,g)=>{const S=mk(5,5600,15,g);let n=0,l=0;run(S,8,(q,t)=>({go:1,turn:Math.floor(t/.8)%2?1:-1}),q=>{n+=Math.abs(q.steer);});return n/960;},
  swap:(r,g)=>{const S=mk(5,5600,17,g);run(S,1.3,()=>({go:1,turn:1}));const a=S.steer;return -run(S,3,()=>({go:1,turn:-1}),q=>q.steer/a<-.6);},
  start:(r,g)=>{const S=mk(5,6400,0,g);return -run(S,20,()=>({go:1}),q=>q.v>7);},
  leap:(r,g)=>{const S=mk(5,5600,9,g);let h=0;run(S,2.2,(q,t)=>({go:1,jump:t<.7}),q=>{h=Math.max(h,q.y-q.gy);});return h;},
  jolt:(r,g)=>{const S=mk(5,5600,30,g);S.balance=1;const b=S.g.recover;S.g=Object.assign({},S.g,{recover:0});let m=0;for(let i=0;i<120*4;i++){S.rub=1;S.v=30;S.dim=Math.min(1,Math.max(0,(30-S.g.see)/24));S.balance=1;S.jolt(.02);m+=1-S.balance;}return -m;},
  heal:(r,g)=>{const S=mk(5,5600,8,g);S.balance=.4;return -run(S,12,()=>({go:1}),q=>q.balance>.9);},
  warm:(r,g)=>{const S=mk(5,5600,8,g);run(S,30,bot);return S.warm;},
  cold:(r,g)=>{const S=mk(1,60,14,g);S.warm=.3;run(S,3,()=>({go:1}));const n=S.numb;return -n;},
  o2:(r,g)=>{const S=mk(1,60,14,g);run(S,25,bot);return S.o2/S.g.o2Use;},
  fall:(r,g)=>{const S=mk(5,5600,14,g);S.crash('slip');return -run(S,6,()=>({go:1}),q=>q.phase==='run')+S.warm;},
  hit:(r,g)=>{const S=mk(5,5600,14,g);S.balance=1;S.hurt(.5);return S.balance;}, see:(r,g)=>SKI.gearStats(g).lampRange, bags:(r,g)=>SKI.gearStats(g).bags,
 }; const mk0={13:200};
 const PLAN={ski:[0,'dist'],board:[1,'dist','leap'],edge:[0,'stop','turn'],boot:[0,'turn','slalom'],pole:[0,'start','leap','swap'],lamp:[0,'see','jolt'],suit:[0,'warm','heal'],o2:[0,'o2'],helmet:[0,'hit','fall'],wax:[0,'dist'],glove:[0,'cold','warm'],pack:[0,'jolt','fall','bags']};
 let bad=0;for(const id in PLAN){const [r,...M]=PLAN[id];for(const m of M){const a=[];for(let t=0;t<8;t++)a.push(T[m](r,base(r,id,t)));const st=a.slice(1).map((v,i)=>v-a[i]);const worse=st.filter(v=>v<-1e-3*Math.abs(a[0])).length,flat=st.filter(v=>Math.abs(v)<1e-6).length;if(worse)bad++;console.log(id.padEnd(7),m.padEnd(7),a.map(v=>Math.abs(v).toFixed(Math.abs(v)<10?2:0)).join('  '),worse?'  ✗ 有'+worse+'档变差':'',flat?'  持平'+flat:'');}}
 for(const g of SKI.GEAR){const lv=base(0,g.id,0);console.log(g.name,SKI.gains(g.id,lv).map(q=>q[0]+' '+q[1]+'→'+q[2]+q[3]).join(' | '));}
 console.log('变差的项',bad);process.exitCode=bad?1:0;
})();
