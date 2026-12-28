// 逐帧查穿模：手指、手掌、手臂当成胶囊，对着桌、碗、杯、盘、身体和另一条胳膊量距离
// 用法：node everest-ski/tools/check_meal.cjs [stew|drink|tea|cake|dog|idle]，有东西扎进去超过 1 厘米、手指悬空或单独蜷着，就退出码 1
const J=require('node:path').join(__dirname,'../js/');const S=require(J+'core.js');for(const f of ['models','hands','hero','shaders','render','scene','body','meal'])require(J+f+'.js');
const M=S.Meal,H=S.Hands,V=S.V;
const seg=(a,b,c,d)=>{const u=V.sub(b,a),v=V.sub(d,c),w=V.sub(a,c),A=V.dot(u,u),B=V.dot(u,v),C=V.dot(v,v),D=V.dot(u,w),E=V.dot(v,w),q=A*C-B*B;let s=q>1e-9?(B*E-C*D)/q:0;s=Math.min(1,Math.max(0,s));let t=C>1e-9?(B*s+E)/C:0;if(t<0){t=0;s=Math.min(1,Math.max(0,-D/A))}else if(t>1){t=1;s=Math.min(1,Math.max(0,(B-D)/A))}return V.len(V.sub(V.add(a,V.mul(u,s)),V.add(c,V.mul(v,t))))};
const inv=(m,p)=>{const d=[p[0]-m[12],p[1]-m[13],p[2]-m[14]];return[m[0]*d[0]+m[1]*d[1]+m[2]*d[2],m[4]*d[0]+m[5]*d[1]+m[6]*d[2],m[8]*d[0]+m[9]*d[1]+m[10]*d[2]]};
const bad={};const note=(k,where,d)=>{const q=bad[k]=bad[k]||{d:0,n:0,w:''};q.n++;if(d<q.d){q.d=d;q.w=where}};
const only=process.argv[2];let frames=0,wr={};
const steps={idle:[['none',1]],...M.STEPS};
for(const k in steps){if(only&&k!==only)continue;const L=steps[k];
 for(const yaw of [-.5,0,.5])for(const pitch of [-.7,-.35,0])for(const lv of (k==='stew'||k==='drink'||k==='idle')?[1,.35]:[1])for(const pans of k==='cake'?[15,14,13,12,11,6,1]:k==='idle'?[15,13,3,0]:[15])
 for(let i=0;i<L.length;i++)for(let f=0;f<=12;f++){const u=f/12;frames++;
  const e=k==='idle'?null:{k,i,t:u*L[i][1],bit:1},pg=n=>{if(!e)return 0;const j=L.findIndex(q=>q[0]===n);return j<0?0:j<i?1:j>i?0:u},on=n=>!!e&&L[i][0]===n;
  const di=L.findIndex(q=>q[0]==='dip');const P=M.pose({eat:e,pg,on,look:[yaw,pitch],level:lv,pans:pans-(k==='cake'&&i>=di&&(i>di||u>0)?1:0),treats:5,t:i+u,close:0});
  const tag=k+'.'+L[i][0]+' '+u.toFixed(2)+' y'+yaw+' p'+pitch+' lv'+lv+' pan'+pans,arms={};
  for(const h of ['R','L']){const q=P.hands[h];if(!q||q.m.some(v=>!isFinite(v))||q.A.some(a=>a.some(v=>!isFinite(v)))){note('NaN '+h,tag,-9);continue}
   const s=h==='R'?1:-1,at=p=>M.at(q.m,[p[0]*s,p[1],p[2]]),caps=[...H.PALM.map(c=>[...c,'掌']),...H.caps(q.A).map(c=>[c[0],c[1],c[2],c[3],'指'+c[4]])].map(c=>[at(c[0]),at(c[1]),c[2],c[3],c[4]]);
   const w=M.wristOf(q.m),Sh=P.sh[h],E=S.elbow(Sh,w,M.ARMU,M.ARML,P.hint[h]),reach=V.len(V.sub(w,Sh))/(M.ARMU+M.ARML);if(reach>1.0)note(h+' 够不着',tag,-(reach-1));
   const fd=V.norm(V.sub(w,E)),hz=V.mul(V.norm([q.m[8],q.m[9],q.m[10]]),-1),ang=Math.acos(Math.max(-1,Math.min(1,V.dot(fd,hz))));wr[k+'.'+L[i][0]+' '+h]=Math.max(wr[k+'.'+L[i][0]+' '+h]||0,ang*57.3);if(ang>1.40)note(h+' 手腕折太狠',tag+' '+(ang*57.3|0)+'°',-(ang-1.40));
   const arm=[[Sh,E,.076,.066,'上臂'],[E,w,.062,.040,'小臂']];arms[h]={caps,arm};
   for(const c of [...caps,...arm.map((a,j)=>a)]){const isArm=c[4]==='上臂'||c[4]==='小臂';for(let t=0;t<=1.001;t+=isArm?.1:.25){const p=V.mix(c[0],c[1],t),r=c[2]+(c[3]-c[2])*t;
     // 桌面
     if(p[2]<-.29&&p[2]>-1.03&&Math.abs(p[0])<.95){const d=p[1]-r-M.TOP;if(p[1]>.55&&d<-.004)note(h+' '+(isArm?c[4]:'手')+' 进桌面',tag+' '+c[4],d)}else if(p[2]>-.29&&p[2]-r<-.29&&p[1]<.62&&p[1]>.57&&Math.abs(p[0])<.95)note(h+' '+(isArm?c[4]:'手')+' 进桌沿',tag+' '+c[4],-(r-(p[2]+.29)));
     const b=inv(P.bowl,p),db=M.sd.bowl(b)-r;if(db<-.0035)note(h+' '+(isArm?c[4]:'手')+' 进碗',tag+' '+c[4],db);
     const cu=inv(P.cup,p),dc=M.sd.mug(cu)-r;if(dc<-.0035)note(h+' '+(isArm?c[4]:'手')+' 进杯',tag+' '+c[4],dc);
     // 盘子（浅盘，当成圆台）
     {const dx=p[0]-M.PLATE[0],dz=p[2]-M.PLATE[2],rr=Math.hypot(dx,dz);const ph=M.Y0+(rr<.094?.007:rr<.108?.010:rr<.127?.0165:.018);if(rr<.131&&p[1]-r<ph-.0035)note(h+' '+(isArm?c[4]:'手')+' 进盘',tag+' '+c[4],p[1]-r-ph);const qx=p[0]-M.CHILI[0],qz=p[2]-M.CHILI[2],qr=Math.hypot(qx,qz);if(qr<.0365&&p[1]-r<M.Y0+.0145)note(h+' 进辣酱碟',tag+' '+c[4],p[1]-r-M.Y0-.018)}
     // 上身：躯干胶囊
     {const B=P.body,a=B.on([-.06,.20,-.01]),z=B.on([.06,.20,-.01]),a2=B.on([-.07,.40,-.01]),z2=B.on([.07,.40,-.01]);if(c[4]!=='上臂'){const d1=Math.min(seg(p,V.add(p,[0,1e-4,0]),a,z)-.115,seg(p,V.add(p,[0,1e-4,0]),a2,z2)-.115)-r;if(d1<(isArm?-.045:-.010)&&!(isArm&&t<.15))note(h+' '+(isArm?c[4]:'手')+' 进身体',tag+' '+c[4],d1)}
      // 头：嘴前可以碰，脸里面不行
      const hd=V.add(P.eye,V.add(V.mul(P.lf,-.085),V.mul(P.uu,-.005)));const dh=V.len(V.sub(p,hd))-.098-r;if(dh<-.004)note(h+' '+(isArm?c[4]:'手')+' 进头',tag+' '+c[4],dh);
      // 镜头：离眼睛太近会切开
      const de=V.len(V.sub(p,P.eye))-r;if(de<.045)note(h+' '+(isArm?c[4]:'手')+' 贴镜头',tag+' '+c[4],de-.045)}
   }}
   // 勺子没握着的时候，别扎进去
  }
  if(arms.R&&arms.L){let d=9,w='';for(const a of [...arms.R.caps,...arms.R.arm])for(const b of [...arms.L.caps,...arms.L.arm]){const q=seg(a[0],a[1],b[0],b[1])-Math.max(a[2],a[3])*.94-Math.max(b[2],b[3])*.94;if(q<d){d=q;w=a[4]+'×'+b[4]}}if(d<-.003)note('两手相撞',tag+' '+w,d)}
  // 物件之间：勺子对碗、碗对桌、杯对碗
  if(k==='tea'||k==='idle'||k==='dog')for(let z=-.055;z<=.20;z+=.015){const p=M.at(P.spoon,[0,0,z]),dm=M.sd.mug(inv(P.cup,p))-.0045;if(dm<-.001)note('勺子 进杯',tag,dm);if(k==='tea'&&arms.R&&(e.i>0||u>.6))for(const c of arms.R.caps){const d=seg(p,V.add(p,[0,1e-4,0]),c[0],c[1])-Math.max(c[2],c[3])*.94-.0045;if(d<-.002)note('R 手 碰勺子',tag+' '+c[4],d)}}
  const sp=P.spoon,OUT=[[.003,.0405],[.018,.0545],[.030,.0705],[.046,.0835],[.062,.0915],[.0765,.0955]];for(let z=-.055;z<=.20;z+=.015){const p=M.at(sp,[0,0,z]),b=inv(P.bowl,p),rr=Math.hypot(b[0],b[2]);if(b[1]<.0785&&b[1]>0&&rr<.097){let o=.04;for(let j=0;j<5;j++)if(b[1]>=OUT[j][0])o=OUT[j][1]+(OUT[j+1][1]-OUT[j][1])*Math.min(1,(b[1]-OUT[j][0])/(OUT[j+1][0]-OUT[j][0]));const g=o-.0045-rr-(z<0?.012:.003);if(g<-.002||b[1]<.007)note('勺子 进碗壁',tag+' z'+z.toFixed(3)+' lv'+lv,Math.min(g,b[1]-.007))}if(p[1]<M.TOP-.001&&p[2]<-.29)note('勺子 进桌',tag,p[1]-M.TOP)}
 }}
// 握得像不像：端碗、捧杯的时候，每根手指都要挨着东西，不许有一根悬空或单独蜷起来；再拿整张手的网格量有没有扎进去
H.build();const buf=new Float32Array(H.build().v.length),ST=S.MK.STRIDE;
const holds=[['drink','lift','bowl','RL'],['drink','sip','bowl','RL'],['tea','lift','mug','R'],['tea','sip','mug','R'],['tea','warm','mug','R'],['stew','scoop','bowl','L'],['stew','chew','bowl','L']];
for(const [k,n,o,hs] of holds){if(only&&k!==only)continue;const L=steps[k],i=L.findIndex(q=>q[0]===n);for(const u of [.3,.7]){const e={k,i,t:u*L[i][1],bit:1},pg=x=>{const j=L.findIndex(q=>q[0]===x);return j<0?0:j<i?1:j>i?0:u},on=x=>L[i][0]===x,P=M.pose({eat:e,pg,on,look:[0,-.35],level:1,pans:15,treats:5,t:i+u,close:0}),ob=o==='bowl'?P.bowl:P.cup,sd=M.sd[o];
 for(const h of hs){const q=P.hands[h],s=h==='R'?1:-1,tag=k+'.'+n+' '+u,C=H.caps(q.A),FN=['食指','中指','无名指','小指','拇指'];
  for(let f=0;f<5;f++){let d=9;for(const c of C)if(c[4]===f&&c[5]>0)for(let t=0;t<=1;t+=.25){const p=V.mix(c[0],c[1],t);d=Math.min(d,sd(inv(ob,M.at(q.m,[p[0]*s,p[1],p[2]])))-(c[2]+(c[3]-c[2])*t))}if(d>.004)note(h+' '+FN[f]+'悬空',tag,-d-.01)}
  for(let f=0;f<3;f++)for(let j=0;j<2;j++){const d=Math.abs(q.A[f][j]-q.A[f+1][j]);if(d>.55)note(h+' '+FN[f]+'和旁边的弯得不一样',tag+' 第'+(j+1)+'节 差'+(d*57|0)+'°',-d)}
  H.skin(buf,q.A,h==='L');let w=0;for(let v=0;v<buf.length;v+=ST){const d=sd(inv(ob,M.at(q.m,[buf[v],buf[v+1],buf[v+2]])));if(d<w)w=d}if(w<-.0025)note(h+' 手的表面扎进'+(o==='bowl'?'碗':'杯'),tag,w-.008)}}}
console.log('帧',frames);for(const k in bad)console.log(k.padEnd(16),(bad[k].d*1000).toFixed(1).padStart(7),'毫米',String(bad[k].n).padStart(5),'次 ',bad[k].w);
if(process.argv[3])console.log(Object.entries(wr).filter(q=>q[1]>60).map(q=>q[0]+' '+(q[1]|0)+'°').join('  '));
process.exitCode=Object.entries(bad).some(([k,q])=>/手腕/.test(k)?q.d<-.13:q.d<-.010)?1:0;
