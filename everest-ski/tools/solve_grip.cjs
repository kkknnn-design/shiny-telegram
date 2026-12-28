// 求一只手怎么握碗、握杯：手的位置朝向 7 个数 + 关节 20 个数，最小二乘（LM）。要求：指腹贴着外壁、不扎进去、手指之间不相撞、弯度接近放松时的样子
// 用法：node everest-ski/tools/solve_grip.cjs bowl ；node everest-ski/tools/solve_grip.cjs mug 3.75 .10 -.20 。把打印的矩阵和关节抄进 js/meal.js 的 GB / GM
const J=require('node:path').join(__dirname,'../js/');const S=require(J+'core.js');for(const f of ['models','hands','hero','shaders','render','scene','body','meal'])require(J+f+'.js');
const H=S.Hands,M=S.Meal,V=S.V,{mm,yaw,rx,rz,at}=M;
const kind=process.argv[2]||'bowl',HA=+(process.argv[3]||3.75);{const c=Math.cos(HA-M.MUGA),s=Math.sin(HA-M.MUGA),o=M.sd.mug;M.sd.mug2=p=>o([c*p[0]+s*p[2],p[1],-s*p[0]+c*p[2]]);}
const rotA=(ax,a)=>{const c=Math.cos(a),s=Math.sin(a),t=1-c,[x,y,z]=ax;return[t*x*x+c,t*x*y+s*z,t*x*z-s*y,0,t*x*y-s*z,t*y*y+c,t*y*z+s*x,0,t*x*z+s*y,t*y*z-s*x,t*z*z+c,0,0,0,0,1]};
const hand=q=>{const[al,ti,dn,inn,x,y,z]=q,c=Math.cos(ti),s=Math.sin(ti);let m=M.mb([-s,-c,0],[c,-s,0],[0,0,1],[0,0,0]);m=mm(m,mm(rotA([0,1,0],dn),rotA([1,0,0],inn)));m[12]=x;m[13]=y;m[14]=z;return mm(yaw(-al,[0,0,0]),m)};
const pose=q=>{const A=[];for(let i=0;i<4;i++)A.push(q.slice(7+i*4,11+i*4));A.push(q.slice(23,28));return A};
const K={bowl:{sd:M.sd.bowl,q0:[.30,.42,.25,0,.112,.036,.052],
  pri:[[.42,.46,.26,0],[.46,.48,.27,0],[.48,.48,.27,0],[.46,.46,.26,.02],[.55,.40,-.75,.18,.30]],top:.0722,floor:-.0030,hq:[.30,.42,.25,0],lim:.35},
 mug:{sd:p=>M.sd.mug2(p),z:.050,pw:.45,q0:[.10,.05,0,0,.062,.038,.050],
  pri:[[.95,.78,.42,0],[1.0,.80,.44,0],[1.0,.80,.44,0],[.98,.78,.42,.02],[.50,.95,-1.1,.35,.45]],top:.0715,floor:-.0030,hq:[+(process.argv[4]||.10),0,+(process.argv[5]||0),0],lim:.35}}[kind];
const seg=(a,b,c,d)=>{const u=V.sub(b,a),v=V.sub(d,c),w=V.sub(a,c),A=V.dot(u,u),B=V.dot(u,v),C=V.dot(v,v),D=V.dot(u,w),E=V.dot(v,w),q=A*C-B*B;let s=q>1e-12?(B*E-C*D)/q:0;s=Math.min(1,Math.max(0,s));let t=(B*s+E)/C;if(t<0){t=0;s=Math.min(1,Math.max(0,-D/A))}else if(t>1){t=1;s=Math.min(1,Math.max(0,(B-D)/A))}return V.len(V.sub(V.add(a,V.mul(u,s)),V.add(c,V.mul(v,t))))};
const neg=v=>Math.min(0,v);
function res(q,out){const r=[],m=hand(q),A=pose(q),C=H.caps(A),k=1000;
 for(const c of C){const g=c[5]===0||(c[4]===4&&c[5]===1)?.0021:0;for(let t=0;t<=1.001;t+=.25){const p=at(m,V.mix(c[0],c[1],t)),rr=c[2]+(c[3]-c[2])*t+g*(t<.65?1:0),d=(K.sd(p)-rr)*k;
   r.push(8*neg(d-.15));if(c[5]===2&&t>.3)r.push((c[4]===4?1.6:1.2)*(d-.2));else if(c[5]===1&&t>.4)r.push((c[4]===4?.5:.5)*(d-.4));
   r.push(5*neg((p[1]-rr-K.floor)*k));if(c[4]<4)r.push(1.2*neg((K.top-p[1])*k));else if(kind==='bowl'&&c[5]===2)r.push(.5*neg((p[1]-.076)*k),.0);else if(kind==='mug'&&c[5]>=1)r.push(1.0*neg((.069-p[1])*k),.7*neg((p[1]-.046)*k));}}
 for(const c of [...H.PALM,[H.PALM[0][0],[-.0300,-.016,-.055],.0150,.0125]])for(let t=0;t<=1.001;t+=.25){const p=at(m,V.mix(c[0],c[1],t)),rr=c[2]+(c[3]-c[2])*t+.0021,d=(K.sd(p)-rr)*k;r.push(8*neg(d-.2));if(K.pw?(t>.4&&t<.8):t>.7)r.push((K.pw||.10)*(d-1));r.push(5*neg((p[1]-rr-K.floor)*k));}
 // 手指之间不相撞
 for(let i=0;i<3;i++)for(let a=0;a<3;a++)for(let b=0;b<3;b++){const p=C[i*3+a],w=C[i*3+3+b];r.push(5*neg((seg(p[0],p[1],w[0],w[1])-Math.max(p[2],p[3])-Math.max(w[2],w[3])+(a===0&&b===0?.004:.0004))*k));}
 for(const i of [0,1])for(let a=0;a<3;a++)for(const b of [1,2]){const p=C[i*3+a],w=C[12+b];r.push(5*neg((seg(p[0],p[1],w[0],w[1])-Math.max(p[2],p[3])-Math.max(w[2],w[3]))*k));}
 // 自然：接近放松的弯度，中节带着末节，邻指差不多
 for(let i=0;i<4;i++){const a=A[i],p=K.pri[i];r.push(1.6*(a[0]-p[0]),2.2*(a[1]-p[1]),2.2*(a[2]-p[2]),7*(a[3]-p[3]),4.5*(a[2]-.55*a[1]));for(let j=0;j<3;j++)r.push(12*neg(a[j]-.08));if(i<3)for(let j=0;j<3;j++)r.push(3.0*(a[j]-A[i+1][j]));}
 {const a=A[4],p=K.pri[4],w=K.z?[5,7,4,5,5]:[3,3,2.4,4,4];for(let j=0;j<5;j++)r.push(w[j]*(a[j]-p[j]));r.push(20*neg(a[3]+.05),20*neg(a[4]+.02),20*neg(a[0]-.02),20*neg(a[1]-.02),14*neg(1.35-a[1]),14*neg(.85-a[3]),14*neg(.95-a[4]));}
 for(let j=0;j<4;j++)r.push((j===2&&K.z?40:9)*(q[j]-K.hq[j]));if(K.z)r.push(220*(q[6]-K.z),400*neg(q[5]-.050));
 return r}
function solve(q){let r=res(q),c=r.reduce((s,v)=>s+v*v,0),lam=1;const n=q.length;for(let it=0;it<400;it++){const Jm=[];for(let j=0;j<n;j++){const h=j>=4&&j<7?1e-5:1e-4,p=q.slice();p[j]+=h;const r2=res(p);Jm.push(r2.map((v,i)=>(v-r[i])/h))}
  const A=[],g=[];for(let i=0;i<n;i++){A.push([]);let s=0;for(let k=0;k<r.length;k++)s+=Jm[i][k]*r[k];g.push(-s);for(let j=0;j<n;j++){let t=0;if(j<i)t=A[j][i];else for(let k=0;k<r.length;k++)t+=Jm[i][k]*Jm[j][k];A[i].push(t)}}
  let ok=0;for(let tr=0;tr<12;tr++){const B=A.map((w,i)=>[...w.map((v,j)=>i===j?v*(1+lam)+1e-9:v),g[i]]);for(let i=0;i<n;i++){let p=i;for(let k=i+1;k<n;k++)if(Math.abs(B[k][i])>Math.abs(B[p][i]))p=k;[B[i],B[p]]=[B[p],B[i]];for(let k=i+1;k<n;k++){const f=B[k][i]/B[i][i];for(let j=i;j<=n;j++)B[k][j]-=f*B[i][j]}}const x=new Array(n);for(let i=n-1;i>=0;i--){let s=B[i][n];for(let j=i+1;j<n;j++)s-=B[i][j]*x[j];x[i]=s/B[i][i]}
   const p=q.map((v,i)=>v+x[i]),r2=res(p),c2=r2.reduce((s,v)=>s+v*v,0);if(c2<c){ok=(c-c2)/c;q=p;r=r2;c=c2;lam=Math.max(lam*.3,1e-7);break}lam*=3}
  if(ok<1e-6)break}return{q,c}}
let best=null;const rnd=(s=>()=>(s=(s*16807)%2147483647)/2147483647)(7);const T0=Date.now();
for(let t=0;t<40&&Date.now()-T0<45000;t++){const q0=[...K.q0,...K.pri.flat()].map((v,j)=>v+(t?(rnd()-.5)*(j<4?.2:j<7?.015:.3):0));const s=solve(q0);if(!best||s.c<best.c){best=s;console.log('第',t,'次 代价',s.c.toFixed(2))}}
const q=best.q,f=v=>'['+v.map(x=>+x.toFixed(3)).join(', ')+']';console.log('手',f(q.slice(0,7)));pose(q).forEach((a,i)=>console.log(['食指','中指','无名','小指','拇指'][i],f(a)));
const m=hand(q);console.log('矩阵',f(m.map(v=>+v.toFixed(4))));for(const c of H.caps(pose(q)))if(c[5]===2||c[4]===4){const b=at(m,c[1]);console.log(' 指'+c[4]+'节'+c[5],'末端角',(Math.atan2(b[0],-b[2])*57.3).toFixed(0),'高',(b[1]*1000).toFixed(0),'离面',((K.sd(b)-c[3])*1000).toFixed(1))}
