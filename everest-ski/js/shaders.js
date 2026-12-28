// 全部着色器。位置一律用“相对镜头”的坐标，避免离原点几公里时抖动。
(function (g) {
  'use strict';
  const SKI = g.SKI, S = SKI.SH = {};
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DArrayShadow; precision highp samplerCube;
`;
  // ---------- 公用：天空、雾 ----------
  const COMMON = `
uniform vec3 uCam; uniform float uTime,uFlap,uDawn,uDay,uWind,uGlow,uBolt,uSunY,uCover; uniform vec2 uWd;
uniform vec3 uMoonDir,uMoonCol,uZen,uHor,uAmb;
const vec2 SUNH=vec2(.9023,-.4311);   // 五月天亮在东北偏东
float altOf(float y){return ${SKI.Y0}.+(y-${SKI.Y0}.)/${SKI.VX};}   // 画面高度 -> 真实海拔
const float LK=.10557;                 // 对数深度：从脚下到五百公里外都不打架
uniform float uLog; vec4 ld(vec4 p){ if(uLog>.5) p.z=(log2(max(1e-6,1.+p.w))*LK-1.)*p.w; return p; }
float curve(vec2 r){return dot(r,r)*7.85e-8;}   // 地球是圆的：远处会沉下去
float sat(float x){return clamp(x,0.,1.);} vec2 sat(vec2 x){return clamp(x,0.,1.);} vec3 sat(vec3 x){return clamp(x,0.,1.);}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
// 夜空底色：天顶深蓝，地平线偏亮，低空一圈淡绿的气辉；月亮周围散射；黎明从东边漫上来
vec3 atmos(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(uHor*.30,uZen,smoothstep(.03,.70,h));
  c=mix(uHor,c,1.-exp(-h*8.5));
  c+=uGlow*vec3(.0007,.0021,.0014)*exp(-pow((h-.15)/.085,2.));
  float m=max(dot(d,uMoonDir),0.);
  c+=uMoonCol*(.012*pow(m,4.)+.040*pow(m,26.)+.20*pow(m,300.))*(1.-uDay);
  if(uDawn>0.){ // 四五点钟：天先从东北边泛青，再慢慢铺满
    float e=dot(d.xz/max(length(d.xz),1e-4),SUNH), q=uDawn*uDawn, k=pow(sat(e*.5+.5),2.4);
    c+=uDawn*vec3(.0150,.0330,.0720)*(1.-.62*h)*(.55+.65*k);
    c+=q*(vec3(.62,.34,.17)*exp(-h*15.)+vec3(.10,.22,.30)*exp(-h*5.))*pow(sat(e*.5+.5),4.)*.62;
    c+=q*vec3(.110,.062,.112)*exp(-pow((h-.19)/.10,2.))*sat(-e)*.42;
  }
  return c+uBolt*vec3(.16,.19,.30);
}
vec3 fogCol(vec3 d){return atmos(normalize(vec3(d.x,max(d.y,.015)+.02,d.z)));}
uniform vec2 uFog; uniform vec4 uMist; // 密度(海拔 5000 m), 标高; 云层：中心高度, 半厚, 密度
vec3 applyFog(vec3 c,vec3 rel){
  float L=length(rel); vec3 d=rel/max(L,1e-3); float b=1./uFog.y, y=(uCam.y-5000.)*b, k=d.y*b*L;
  float o=uFog.x*exp(-y)*L*(abs(k)<1e-3?1.:(1.-exp(-k))/k);
  // 谷底贴着地面的一层薄雾，把远近拉开
  if(uMist.z>0.){ float y0=(uCam.y-uMist.x)/uMist.y,y1=(uCam.y+rel.y-uMist.x)/uMist.y,dy=y1-y0; float a=abs(dy)<1e-3?exp(-y0*y0):.8862*(sign(y1)*(1.-exp(-1.2*abs(y1)-.4*y1*y1))-sign(y0)*(1.-exp(-1.2*abs(y0)-.4*y0*y0)))/dy; o+=uMist.z*max(a,0.)*L; }
  float m=pow(max(dot(d,uMoonDir),0.),6.);
  return mix(fogCol(d)*(1.+uMist.w)+uMoonCol*(.012+.055*m)*(1.-uDay),c,exp(-o));
}
`;
  const LIGHT = `
uniform samplerCube uSky; uniform float uMilk;
// 天空的倒影：底色现算，银河取自贴图
vec3 skyAt(vec3 d,float lod){ return atmos(d)+textureLod(uSky,d,lod).rgb*uMilk*smoothstep(-.01,.3,d.y)*(1.-sat(uDawn*1.9)); }
uniform sampler2D uNearA,uNearB,uFarA,uFarB,uNoise; uniform vec4 uNearR,uFarR;
uniform vec3 uLampPos,uLampDir; uniform vec2 uLamp; // 亮度, 射程
uniform vec4 uLit[8]; uniform vec3 uLitC[8]; uniform int uLitN;
void stat(vec2 p,out vec4 a,out vec4 b){
  vec2 u=(p-uNearR.xy)/uNearR.z+uNearR.w, f=(p-uFarR.xy)/uFarR.z+uFarR.w, e=min(u,1.-u);
  float k=smoothstep(.0,.05,min(e.x,e.y));
  if(k>=1.){a=textureLod(uNearA,u,0.);b=textureLod(uNearB,u,0.);} else {a=mix(textureLod(uFarA,f,0.),textureLod(uNearA,u,0.),k);b=mix(textureLod(uFarB,f,0.),textureLod(uNearB,u,0.),k);}
}
// 头灯：中间聚光、四周泛光
float lampCone(vec3 rel){vec3 q=rel-uLampPos;float c=dot(normalize(q),uLampDir);return .13*smoothstep(-.1,.75,c)+.34*smoothstep(.72,.95,c)+.95*smoothstep(.935,.992,c);}
vec3 lampAt(vec3 rel,out vec3 L){vec3 q=uLampPos-rel;float d=length(q);L=q/max(d,1e-3);float r=d/uLamp.y;return vec3(1.,.965,.90)*uLamp.x*lampCone(rel)*.95/(1.+13.*r+80.*r*r)*smoothstep(1.7,.7,r);}
vec3 points(vec3 rel,vec3 n,float wrap){
  vec3 s=vec3(0.);
  for(int i=0;i<8;i++){ if(i>=uLitN)break; vec3 q=uLit[i].xyz-rel; float d2=dot(q,q),R=uLit[i].w; float f=sat(1.-d2/(R*R)); if(f<=0.)continue; vec3 l=q*inversesqrt(max(d2,1e-4)); s+=uLitC[i]*f*f*sat((dot(n,l)+wrap)/(1.+wrap))/(1.+d2*.10); }
  return s;
}
vec3 ambient(vec3 n){ // 天空光：上面深蓝，侧面带一点地平线的亮
  vec3 a=mix(vec3(.0085,.0135,.0235),vec3(.0068,.0128,.0265),sat(n.y*.5+.5))*uAmb;
  a+=uDawn*mix(vec3(.026,.036,.056),vec3(.030,.056,.104),sat(n.y*.5+.5))*(1.+.35*dot(n.xz,SUNH));
  a+=uDay*mix(vec3(.20,.17,.16),vec3(.22,.27,.36),sat(n.y*.5+.5));
  return a+uBolt*vec3(.30,.36,.55)*(.4+.6*sat(n.y));
}
vec3 alpenglow(vec3 W,vec3 n){ if(uSunY>9400.)return vec3(0.); vec3 sd=normalize(vec3(SUNH.x,.16,SUNH.y)); float t=smoothstep(uSunY-40.,uSunY+170.,W.y+(hash(floor(W.xz/90.))-.5)*30.); return mix(vec3(1.35,.42,.22),vec3(1.9,1.25,.78),uDay)*t*sat(dot(n,sd)*1.1+.1)*1.5; }
`;
  // 分支里不能用普通的 texture()：Windows 上浏览器会把两边都算一遍，“不陡就跳过岩壁”等于没跳过。
  // 所以梯度先在最外面算好（gX、gY），分支里一律用 TG。LITE 是给集成显卡的轻量版
  const SHADE = `
vec3 gX=vec3(0.),gY=vec3(0.);
float lodG(vec2 x,vec2 y,float n){ return .25*log2(dot(x,x)*dot(y,y)+1e-24)+n; }
#ifdef LITE
#define TG(t,u,x,y) textureLod(t,u,lodG(x,y,9.))
#define TR(t,u,l,x,y) textureLod(t,vec3(u,l),lodG(x,y,10.))
#else
#define TG(t,u,x,y) textureGrad(t,u,x,y)
#define TR(t,u,l,x,y) textureGrad(t,vec3(u,l),x,y)
#endif
uniform sampler2DArrayShadow uShad; uniform mat4 uSM[2]; uniform float uShadOn,uShRes; uniform vec2 uCamW;
float moonShadow(vec3 rel,vec3 n){
  if(uShadOn<.5) return 1.;
  float nl=max(dot(n,uMoonDir),0.); vec3 q=rel+n*(.018+.085*(1.-nl))+uMoonDir*.015;
  for(int c=0;c<2;c++){
    vec3 p=(uSM[c]*vec4(q,1.)).xyz*.5+.5; vec2 e=min(p.xy,1.-p.xy); float m=min(e.x,e.y);
    if(m>.015&&p.z<1.){
      float r=0.,t=1.25/uShRes,z=p.z-(c==0?.0005:.0010);
      float a=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))*6.283; vec2 d=vec2(cos(a),sin(a))*t;
      const vec2 O=vec2(0.); r+=textureGrad(uShad,vec4(p.xy+d,float(c),z),O,O); r+=textureGrad(uShad,vec4(p.xy-d,float(c),z),O,O);
#ifdef LITE
      r*=.5;
#else
      r+=textureGrad(uShad,vec4(p.xy+vec2(-d.y,d.x)*1.8,float(c),z),O,O); r+=textureGrad(uShad,vec4(p.xy+vec2(d.y,-d.x)*1.8,float(c),z),O,O); r*=.25;
#endif
      return c==1?mix(1.,r,smoothstep(.015,.12,m)):r;
    }
  }
  return 1.;
}
// 冰晶闪光：每颗晶粒有随机朝向，恰好对着半角向量时亮一下
float glint(vec2 rel,vec3 n,vec3 h,float dist){
  float s=0.; float lod=log2(max(dist,1.2)*.0042+.004); float f=floor(lod),k=lod-f;
  for(int i=0;i<2;i++){
    float cell=exp2(f+float(i)); vec2 p=(rel+uCamW)/cell,id=mod(floor(p),64./cell); vec2 r=hash2(id),o=hash2(id+71.7);
    vec2 q=fract(p)-.2-.6*o; float d_=smoothstep(.22,.0,length(q));
    vec3 m=normalize(n+vec3(r.x-.5,0.,r.y-.5)*1.25);
    s+=d_*pow(max(dot(m,h),0.),340.)*(i==0?1.-k:k);
  }
  return s;
}
`;
  // ---------- 冰川冰：外面一层风化的白壳，破开的地方露出青灰色老冰，里面是一层层裂面、气泡和灰线 ----------
  const ICE = `
// 一组方向大致相同的裂隙：细亮线，一侧拖着一片反光的裂面；到处断断续续
float crack(vec2 p,vec2 X,vec2 Y,float a,float sp,float seed){ vec2 d=vec2(cos(a),sin(a)),e=vec2(-d.y,d.x); float w=TG(uNoise,p/7.7+seed,X/7.7,Y/7.7).b-.5, x=dot(p,e)/sp+w*1.1, i=floor(x), r=0.; for(int k=0;k<2;k++){ float j=i+float(k), h=hash(vec2(j,seed*17.)), c=j+(h-.5)*.6, q=(x-c)*sp, on_=smoothstep(.46,.56,TG(uNoise,vec2(dot(p,d)/(5.+9.*h)+h*7.,h*3.),vec2(dot(X,d)/(5.+9.*h),0.),vec2(dot(Y,d)/(5.+9.*h),0.)).a+(h-.5)*.25); r+=on_*(exp(-abs(q)*70.)+.42*exp(-max(q,0.)*(7.+9.*h))*step(0.,q)); } return r; }
// 冰面上太阳化出来的浅窝：窝底圆，窝口是尖的。xy = 往窝底的方向，z = 离窝底多远
vec3 cup(vec2 p){ vec2 i=floor(p),f=fract(p),v=vec2(0.); float m=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(float(x),float(y)),q=g+.12+.76*hash2(i+g)-f; float d=dot(q,q); if(d<m){m=d;v=q;} } return vec3(v,sqrt(m)); }
// 绒布冰塔的冰：风化得发白，窝底和裂口露出老冰，一层层的纹，脚下沾着泥沙
void tower(vec3 P,vec3 N,float up,float ao,float dist,out vec3 alb,out float clear,out vec3 dn){
  vec3 an=abs(N),tu,tv; vec2 u,X,Y; if(an.y>.75){u=P.xz;X=gX.xz;Y=gY.xz;tu=vec3(1.,0.,0.);tv=vec3(0.,0.,1.);} else if(an.x>an.z){u=P.zy;X=gX.zy;Y=gY.zy;tu=vec3(0.,0.,1.);tv=vec3(0.,1.,0.);} else {u=P.xy;X=gX.xy;Y=gY.xy;tu=vec3(1.,0.,0.);tv=vec3(0.,1.,0.);}
  vec4 a=TG(uNoise,u/23.,X/23.,Y/23.),b=TG(uNoise,u.yx/7.3,X.yx/7.3,Y.yx/7.3),c=TG(uNoise,u/2.1,X/2.1,Y/2.1); float yX=gX.y+gX.x*.11-gX.z*.07,yY=gY.y+gY.x*.11-gY.z*.07; u+=b.rg*.45; float n1=1.-smoothstep(55.,120.,dist),n2=1.-smoothstep(16.,40.,dist);
  vec3 c1=n1>.0?cup(u*vec2(.72,.50)):vec3(0.,0.,.4), c2=n2>.0?cup(u*vec2(2.3,1.7)+9.):vec3(0.,0.,.4);
  vec2 g=c1.xy*vec2(1.,.8)*1.05*n1+c2.xy*.62*n2+c.rg*.16*n2+vec2(TG(uNoise,u/vec2(2.6,34.),X/vec2(2.6,34.),Y/vec2(2.6,34.)).r*.5*n1,0.); dn=tu*g.x+tv*g.y;
  float y=P.y+P.x*.11-P.z*.07+(a.b-.55)*2.6+b.r*.35, l1=TG(uNoise,vec2(y/8.3,(P.x+P.z)/330.),vec2(yX/8.3,(gX.x+gX.z)/330.),vec2(yY/8.3,(gY.x+gY.z)/330.)).a, l2=TG(uNoise,vec2(y/1.9+.3,(P.x-P.z)/170.),vec2(yX/1.9,(gX.x-gX.z)/170.),vec2(yY/1.9,(gY.x-gY.z)/170.)).b;
  float bare=smoothstep(.42,.74,a.a*.42+b.a*.26+(1.-ao)*.34+(.52-c1.z)*.30*n1+(.5-c2.z)*.14*n2+(l1-.5)*.5); clear=bare;
  alb=mix(vec3(.64,.685,.73)*(.84+.30*c.a),vec3(.205,.300,.365)*(.75+.5*b.b),bare*.86);
  alb*=1.-.22*smoothstep(.55,.66,l1)*(1.-.5*n1*smoothstep(.2,.5,c1.z))*smoothstep(.35,.6,b.a+.1); alb*=1.+(l2-.55)*.40*mix(.3,1.,n1);
  float dust=smoothstep(.56,.70,TG(uNoise,vec2(y/5.1+.7,(P.x+P.z)/90.),vec2(yX/5.1,(gX.x+gX.z)/90.),vec2(yY/5.1,(gY.x+gY.z)/90.)).a)*.34*smoothstep(.4,.6,a.a)+smoothstep(2.4,.1,up)*smoothstep(.35,.62,b.a)*.75; alb=mix(alb,vec3(.205,.190,.175)*(.7+.6*c.b),sat(dust)*.62);
}
void glacier(vec3 P,vec3 N,vec3 V,float dist,float fresh,out vec3 alb,out float clear,out vec3 dn){
  vec3 an=abs(N),tu,tv; vec2 uv,vt,X,Y; float nv=max(dot(N,V),.25);
  if(an.y>.62){uv=P.xz;X=gX.xz;Y=gY.xz;vt=V.xz;tu=vec3(1.,0.,0.);tv=vec3(0.,0.,1.);} else if(an.x>an.z){uv=P.zy;X=gX.zy;Y=gY.zy;vt=V.zy;tu=vec3(0.,0.,1.);tv=vec3(0.,1.,0.);} else {uv=P.xy;X=gX.xy;Y=gY.xy;vt=V.xy;tu=vec3(1.,0.,0.);tv=vec3(0.,1.,0.);} vt/=nv;
  const mat2 R1=mat2(.8,.6,-.6,.8),R2=mat2(.28,.96,-.96,.28);
  float fn=1.-smoothstep(7.,26.,dist),fm=1.-smoothstep(45.,170.,dist),wall=1.-smoothstep(.35,.72,an.y);
  vec4 M1=TG(uNoise,uv/47.,X/47.,Y/47.),M2=TG(uNoise,R1*uv/17.3,R1*X/17.3,R1*Y/17.3),a=TG(uNoise,R2*uv/6.1,R2*X/6.1,R2*Y/6.1),b=TG(uNoise,uv/2.3,X/2.3,Y/2.3),e=vec4(0.,0.,.5,.5); if(fn>.01) e=TG(uNoise,R1*uv/.57,R1*X/.57,R1*Y/.57);
  float big=M1.b*.5+M2.a*.5,mid=mix(.5,a.b,fm),sml=mix(.5,b.a,fn);
  float crust=smoothstep(.37,.59,big*.44+mid*.34+sml*.22+max(N.y,0.)*.20-.03-fresh*.20); clear=1.-crust;
  // 立面上融水冲出来的竖槽
  vec4 f1=vec4(0.),f2=f1; if(wall*fm>.01) f1=TG(uNoise,uv/vec2(3.7,31.),X/vec2(3.7,31.),Y/vec2(3.7,31.)); if(wall*fn>.01) f2=TG(uNoise,vec2(uv.x/1.03+.4,uv.y/11.),X/vec2(1.03,11.),Y/vec2(1.03,11.));
  vec2 g=M2.rg*.25+a.rg*.34*fm+b.rg*.40*fn*(.45+.55*crust)+e.rg*.30*fn*crust; g.x+=wall*(f1.r*.55*fm+f2.r*.32*fn); dn=tu*g.x+tv*g.y;
  vec3 ins=mix(vec3(.050,.078,.096),vec3(.175,.215,.240),smoothstep(.34,.66,big*.45+mid*.55));      // 气泡密的地方发乳白
  if(fn>.01&&clear>.02){ float c=crack(uv-vt*.03,X,Y,.42,1.7,.13)*.9+crack(uv-vt*.13,X,Y,1.38,2.3,.51)*.55+crack(uv-vt*.34,X,Y,2.31,2.9,.77)*.32;
    float bub=smoothstep(.62,.80,TG(uNoise,R2*(uv-vt*.03)/.43,R2*X/.43,R2*Y/.43).b)*.5+smoothstep(.62,.80,TG(uNoise,(uv-vt*.12)/.71,X/.71,Y/.71).a)*.35; ins+=fn*(sat(c)*vec3(.25,.285,.30)+bub*vec3(.045,.052,.058)); }
  alb=mix(ins,vec3(.55,.59,.63)*(.80+.24*mid+.18*sml),crust);
  // 一年一层的雪，夹着尘土，成了灰线
  if(wall>.01){ float y=P.y+P.x*.13-P.z*.09+(M2.b-.5)*2.6,yX=gX.y+gX.x*.13-gX.z*.09,yY=gY.y+gY.x*.13-gY.z*.09; alb*=1.-.42*smoothstep(.55,.64,TG(uNoise,vec2(y/12.7,(P.x+P.z)/410.),vec2(yX/12.7,(gX.x+gX.z)/410.),vec2(yY/12.7,(gY.x+gY.z)/410.)).a)*wall; alb*=1.+(TG(uNoise,vec2(y/3.1,(P.x-P.z)/190.),vec2(yX/3.1,(gX.x-gX.z)/190.),vec2(yY/3.1,(gY.x-gY.z)/190.)).b-.5)*.55*wall*fm; }
}
`;
  // ---------- 岩石颜色：按珠峰的真实地层 ----------
  const ROCK = `
vec3 rockColor(vec3 W,vec4 d1,vec4 d2,float detail){
  // 8600 m 以上灰色石灰岩；8200~8600 m 黄带；往下是深灰的变质岩；冰斗以下浅色花岗岩
  float y=altOf(W.y)+(d1.b-.5)*90.+W.z*.24;
  vec3 lime=vec3(.132,.126,.122),yellow=vec3(.262,.196,.122),dark=vec3(.074,.070,.074),gran=vec3(.190,.172,.158);
  vec3 c=mix(dark,yellow,smoothstep(8170.,8220.,y)); c=mix(c,lime,smoothstep(8560.,8620.,y));
  c=mix(gran,c,smoothstep(6500.,7000.,y+(d1.a-.5)*700.));
  float st=sin(y*.21+d2.b*5.)*.5+sin(y*.055+d1.b*7.)*.5; c*=1.25; c*=.86+.26*st+(d2.a-.5)*.7+(detail-.5)*.9;
  c=mix(c,c*vec3(1.32,.98,.70),smoothstep(.54,.70,d1.a*.55+d2.b*.45)*.65);   // 铁锈
  c*=1.-.45*smoothstep(.56,.68,d2.b)*smoothstep(.42,.60,detail);              // 新断面发黑
  return max(c,vec3(.012));
}
`;
  // ---------- 雪面起伏 ----------
  S.reliefFS = HEAD + `in vec2 vP; out vec4 o; uniform sampler2D uNoise; uniform int uMode;
float T(vec2 p,vec2 k){return textureLod(uNoise,p*k,max(0.,log2(max(k.x,k.y)*.5))).b;} float U(vec2 p,vec2 k){return textureLod(uNoise,p*k,max(0.,log2(max(k.x,k.y)*.5))).a;}
float crest(vec2 q){ float a=T(q,vec2(1.,3.)); return max(0.,1.-abs(a-.52)*7.); }
float hardH(vec2 p){ // 风蚀雪棱：迎风面陡、背风面拖长尾；雪壳一层压一层，边缘断开
  vec2 q=p+(vec2(T(p+.13,vec2(1.)),T(p+.57,vec2(1.)))-.5)*.07; float r=0.; for(int i=0;i<6;i++) r=max(r,crest(q-vec2(float(i)*.011,0.))*(1.-float(i)*.17));
  float m=smoothstep(.40,.62,T(p+.9,vec2(1.))),t=T(q+vec2(.3,.7),vec2(1.,2.))*7.+T(q+.2,vec2(2.,6.))*1.7; float st=floor(t)+smoothstep(0.,.13,fract(t));
  return st*.030-.150+r*r*m*.15+(T(q,vec2(3.,11.))-.5)*.06+(U(q,vec2(7.,23.))-.5)*.022+(U(p,vec2(29.,41.))-.5)*.006; }
float softH(vec2 p){ // 软雪：缓包、风纹、松散的小疙瘩
  float w=T(p,vec2(2.)),ph=6.2832*(p.x*104.+(w-.5)*9.+(U(p,vec2(4.,3.))-.5)*4.); return -.05+(T(p+.4,vec2(1.))-.5)*.15+(T(p,vec2(3.,4.))-.5)*.055+(.5+.5*sin(ph+.7*sin(ph)))*.011*smoothstep(.42,.62,T(p+.21,vec2(2.)))+(U(p,vec2(13.,17.))-.5)*.016+(U(p,vec2(47.))-.5)*.006; }
// 碎块：一格一块，各有各的高低和歪斜，边上陡
vec2 h2(vec2 c){ return fract(sin(vec2(dot(c,vec2(127.1,311.7)),dot(c,vec2(269.5,183.3))))*43758.5453); }
float gId=0.;
void cell(vec2 p,float P,out vec2 r,out vec2 c,out float e){ vec2 q=p*P,i=floor(q),f=q-i; float a=9.,b=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),k=mod(i+g,P),d=g+.1+.8*h2(k)-f; float l=dot(d,d); if(l<a){ b=a; a=l; r=d; c=k; } else if(l<b) b=l; } e=sqrt(b)-sqrt(a); }
// 一块东西的轮廓：六条边，每条边远近不一，所以有棱有角。返回 0（中心）到 1（边缘）
float poly(vec2 r,vec2 c,float R){ float m=0.,a0=h2(c+3.1).x; for(int i=0;i<6;i++){ vec2 q=h2(c+float(i)*5.7+41.); float a=(a0+(float(i)+.8*(q.x-.5))/6.)*6.2832; m=max(m,dot(r,vec2(cos(a),sin(a)))/(R*(.62+.55*q.y))); } return m; }
float rubH(vec2 p){ float h=(T(p+.4,vec2(2.,3.))-.5)*.12+(T(p+.2,vec2(9.,11.))-.5)*.05; vec2 r,c; float e; gId=.5; for(int k=0;k<4;k++){ float P=k==0?34.:k==1?71.:k==2?148.:310.,A=k==0?.30:k==1?.19:k==2?.095:.042,Q=k==0?.20:k==1?.36:k==2?.50:.62; cell(p+float(k)*.137,P,r,c,e); vec2 a=h2(c+17.),t=h2(c+31.)-.5; if(a.y<Q){ float m=poly(r,c,.40),v=A*(.30+.70*a.x)*min(1.,(1.-m)*2.6)+A*dot(r,t)*2.4-A*.22; v=m<1.?v*smoothstep(0.,.05,e):-1.; if(v>h){ h=v; gId=fract(a.y*7.3+t.x); } } } return h; }
float gravH(vec2 p){ float h=(T(p+.4,vec2(2.,3.))-.5)*.10; vec2 r,c; float e; gId=.5; for(int k=0;k<4;k++){ float P=k==0?37.:k==1?88.:k==2?190.:420.,A=k==0?.24:k==1?.115:k==2?.055:.024,Q=k==0?.13:k==1?.42:k==2?.72:.88; cell(p+float(k)*.171,P,r,c,e); vec2 a=h2(c+7.),t=h2(c+23.)-.5; if(a.y<Q){ float m=poly(r*vec2(1.,1.25),c,.44),v=A*(.35+.65*a.x)*min(1.,pow(max(1.-m,0.),.7)*1.8)+A*dot(r,t)*2.8-A*.10; v=m<1.?v*smoothstep(0.,.05,e):-1.; if(v>h){ h=v; gId=fract(a.y*5.1+t.y); } } } return h; }
float H(vec2 p){return uMode==0?hardH(p):uMode==1?softH(p):uMode==2?rubH(p):gravH(p);}
void main(){ vec2 p=vP*.5+.5; const float e=1./1024.,m=24.; float h=H(p),gx=(H(p+vec2(e,0.))-H(p-vec2(e,0.)))/(2.*e*m),gy=(H(p+vec2(0.,e))-H(p-vec2(0.,e)))/(2.*e*m),b=0.; for(int i=0;i<8;i++){ float a=float(i)*.7854; b+=H(p+vec2(cos(a),sin(a))*e*(i%2==0?7.:16.)); } o=vec4(h,gx,gy,clamp(.5+(h-b*.125)*13.,0.,1.)); if(uMode>1){ H(p); o.a=gId; } }`;
  const RELIEF = `
uniform sampler2DArray uRlf;
vec2 windUV(vec2 w){return vec2(dot(w,uWd),dot(w,vec2(-uWd.y,uWd.x)))/24.;}
`;
  // ---------- 地形 ----------
  S.terrainVS = HEAD + COMMON + RELIEF + `
layout(location=0) in uvec2 aI;
uniform highp sampler2DArray uH,uN; uniform sampler2DArray uS; uniform int uLv,uFine; uniform float uSp,uYRel,uTop; uniform vec2 uORel; uniform ivec2 uG; uniform mat4 uVP; uniform vec2 uUV0,uUV1; uniform sampler2D uTrk,uNoise;
out vec3 vRel; out vec2 vUV,vUVc; out float vM;
float hAt(ivec2 q,int l){return texelFetch(uH,ivec3(q&255,l),0).r;}
// 最近的两级网格：在半米格上再细分，加上雪面起伏和压出来的雪沟
float fineH(ivec2 G,float fd){ int s=uFine; ivec2 b=G>>s,r=G-(b<<s); vec2 f=vec2(r)/float(1<<s); float h=mix(mix(hAt(b,0),hAt(b+ivec2(1,0),0),f.x),mix(hAt(b+ivec2(0,1),0),hAt(b+ivec2(1,1),0),f.x),f.y);
  if(fd<=0.) return h; vec2 w=vec2(G)*uSp,u=windUV(w); vec4 k=texelFetch(uN,ivec3(b&255,0),0); float hd=smoothstep(.40,.60,textureLod(uNoise,w/151.,0.).b*.62+textureLod(uNoise,w/31.,1.).b*.38);
  vec4 z=texelFetch(uS,ivec3(b&255,0),0); hd=mix(hd*(1.-z.r),1.,z.g); float d=mix(textureLod(uRlf,vec3(u,1.),2.6).r,textureLod(uRlf,vec3(u,0.),2.6).r,hd)*(1.-smoothstep(.05,.4,k.b))*(1.-.85*sat(k.a))*(1.-.38*sat(-k.b))*(1.+.5*z.g);
  if(z.b>.02) d=mix(d,textureLod(uRlf,vec3(u,2.),2.).r*.9,z.b); if(z.a>.02) d=mix(d,textureLod(uRlf,vec3(u,3.),2.).r*.8,z.a); vec2 t=textureLod(uTrk,w/64.,1.6).rg; d=d*(1.-t.r)+t.g*.075-t.r*.13; return h+d*fd; }
void main(){
  ivec2 i=ivec2(aI),G=uG+i; vec2 e=abs(vec2(i)-124.); float m=uTop>.5?0.:smoothstep(98.,121.,max(e.x,e.y)),h; vec2 xz=vec2(uORel.x+float(i.x)*uSp,uORel.y+float(i.y)*uSp);
  if(uFine>0){ float fd=1.-smoothstep(20.,28.5,max(abs(xz.x),abs(xz.y))); h=fineH(G,fd); if(uFine==2&&m>0.){ ivec2 c=(G>>1)<<1,o=(G-c)*2; h=mix(h,(fineH(c,fd)+fineH(c+ivec2(o.x,0),fd)+fineH(c+ivec2(0,o.y),fd)+fineH(c+o,fd))*.25,m); } float q=1./float(1<<uFine); vUV=(vec2(i)*q+uUV0+.5)/256.; vUVc=vUV; vM=0.; }
  else { h=hAt(G,uLv); if(m>0.){ivec2 c=G>>1,o=G&1;int l=uLv+1; float hc=(hAt(c,l)+hAt(c+ivec2(o.x,0),l)+hAt(c+ivec2(0,o.y),l)+hAt(c+o,l))*.25; h=mix(h,hc,m);} vM=m; vUV=(vec2(i)+uUV0+.5)/256.; vUVc=(vec2(i)*.5+uUV1+.5)/256.; }
  vRel=vec3(xz.x,h+uYRel,xz.y); vRel.y-=curve(vRel.xz);
  gl_Position=ld(uVP*vec4(vRel,1.));
}`;
  S.depthFS = HEAD + `void main(){}`;
  S.terrainFS = HEAD + COMMON + LIGHT + SHADE + ICE + ROCK + RELIEF + `
in vec3 vRel; in vec2 vUV,vUVc; in float vM; out vec4 o;
uniform highp sampler2DArray uN; uniform sampler2DArray uS; uniform int uLv; uniform sampler2D uTrk,uTrkF; uniform vec4 uSkA[2],uSkB[2];
uniform vec4 uSkN; uniform float uCalm;
// 雪板压在雪面上：贴着板边的暗缝、月影、头灯的影子，还有挤到两边的一道雪棱。
// 为了让板头进画面，雪板是绕着眼睛抬起来画的，所以要在同样抬起来的雪面上算
vec4 skis(vec3 ray,vec3 lamp,out vec3 bn){ vec4 r=vec4(1.,1.,1.,0.); bn=vec3(0.); vec3 n=uSkN.xyz;
  for(int i=0;i<2;i++){ vec3 a=uSkA[i].xyz,e=uSkB[i].xyz-a; float L=length(e); e/=L; vec3 sd=normalize(cross(e,n)); float dn_=dot(ray,n); if(dn_>-1e-3) continue; vec3 p=ray*(dot(a,n)/dn_)-a; float t=dot(p,e),x=dot(p,sd), tt=t/L, rise=.085*pow(sat((tt-.80)/.2),2.), w=.046+.012*sat(tt*1.6-.6);
    float end=max(t-L,-t), dx=max(abs(x)-w,0.), d=length(vec2(dx,max(end,0.)));
    r.x*=1.-.80*exp(-d/(.012+.5*rise))*(1.-.6*rise/.085)-.22*exp(-d/.075);
    for(int k=0;k<2;k++){ vec3 l=k==0?uMoonDir:lamp; float h=.016+rise, up=max(dot(l,n),.10); vec2 o=vec2(dot(l,sd),dot(l,e))*(h/up); float wd=.004+h*.12, dd=max(abs(x+o.x)-w,(max(t+o.y-L,-(t+o.y)))); float s=smoothstep(wd,-wd,dd); if(k==0) r.y*=1.-s; else r.z*=1.-.85*s; }
    float bx=(abs(x)-w-.030)/.024, in_=smoothstep(.02,-.10,end); bn+=sd*sign(x)*bx*exp(-bx*bx)*in_*.55; r.w=max(r.w,exp(-bx*bx)*in_); } return r; }
float trk(vec2 t){return t.g*.075-t.r*.13;}
float trkH(vec2 p){return trk(textureLod(uTrk,p/64.,0.).rg);}
// 贴图是会重复的，大片岩壁上一重复就像织布：把岩壁分成一片片，各用各的错位，交界处慢慢换过去
vec2 gA=vec2(0.),gB=vec2(0.); float gK=0.;
void patchy(vec3 W,vec2 g){ vec2 w=g*g/(dot(g,g)+1e-5); float k=(textureLod(uNoise,W.zy/613.,3.6).b*w.x+textureLod(uNoise,W.xy/613.+.31,3.6).b*w.y)*17.; vec2 i=vec2(2.*floor(k*.5+.5),2.*floor(k*.5)+1.); gA=fract(sin(i.x*vec2(12.99,78.23))*43.7); gB=fract(sin(i.y*vec2(12.99,78.23))*43.7); gK=1.-abs(mod(k,2.)-1.);
#ifdef LITE
  gK=smoothstep(.44,.56,gK);
#else
  gK=smoothstep(.30,.70,gK);
#endif
}
vec4 tx(vec2 u,vec2 X,vec2 Y){ if(gK<.004) return TG(uNoise,u+gA,X,Y); if(gK>.996) return TG(uNoise,u+gB,X,Y); return mix(TG(uNoise,u+gA,X,Y),TG(uNoise,u+gB,X,Y),gK); }
// 平地俯视贴图，陡壁改用侧面投影，免得纹理被拉长
vec4 tri(vec3 W,vec2 g,float s,float k){ vec4 a=TG(uNoise,W.xz/s,gX.xz/s,gY.xz/s); if(k<.02) return a; vec2 w=abs(g)/(abs(g.x)+abs(g.y)+1e-4); w*=w*w; w/=w.x+w.y; vec4 b=tx(W.zy/s,gX.zy/s,gY.zy/s),c=tx(W.xy/s,gX.xy/s,gY.xy/s); return mix(a,vec4(vec2(c.r*w.y,b.r*w.x)+g*(b.g*w.x+c.g*w.y)*.8,b.ba*w.x+c.ba*w.y),k); }
// 岩壁上的一层起伏：贴在两个竖直面上，竖直方向就是真实高度，岩层才是横的、冲沟才是竖的
// 返回 xy = 沿走向的坡度（水平面里），z = 朝上的坡度，w = 凸出多少（0..1，cr=1 时是尖脊）
vec3 qX=vec3(0.),qY=vec3(0.);
vec4 wl(vec3 q,vec2 w,vec2 s,float o,float cr){ float h=(o-.4)*.42,k=(o-.55)*s.y/s.x*.5; vec4 b=vec4(0.,0.,.5,.5),c=b; if(w.x>.02) b=tx(vec2(q.z+q.y*h,q.y+q.z*k)/s+o,vec2(qX.z+qX.y*h,qX.y+qX.z*k)/s,vec2(qY.z+qY.y*h,qY.y+qY.z*k)/s); if(w.y>.02) c=tx(vec2(q.x-q.y*h,q.y-q.x*k)/s+o+.37,vec2(qX.x-qX.y*h,qX.y-qX.x*k)/s,vec2(qY.x-qY.y*h,qY.y-qY.x*k)/s); float kb=cr>.5?(b.b>.5?-1.:1.):1.,kc=cr>.5?(c.b>.5?-1.:1.):1.;
  vec2 f=cr>.5?1.-abs(vec2(b.b,c.b)-.5)*3.2:vec2(b.b,c.b); return vec4(c.r*kc*w.y,b.r*kb*w.x,b.g*kb*w.x+c.g*kc*w.y,f.x*w.x+f.y*w.y); }
void main(){
  vec3 W=vRel+uCam; float dist=length(vRel); vec3 V=-vRel/dist; gX=dFdx(vRel); gY=dFdy(vRel); qX=vec3(gX.x,gX.y+gX.z*.24,gX.z); qY=vec3(gY.x,gY.y+gY.z*.24,gY.z);
  vec4 A,B; stat(W.xz,A,B);
  vec4 c=textureLod(uN,vec3(vUV,float(uLv)),0.); if(vM>.001) c=mix(c,textureLod(uN,vec3(vUVc,float(uLv+1)),0.),vM);
  vec2 ff=(W.xz-uFarR.xy)/uFarR.z+uFarR.w; float ins=smoothstep(.002,.03,min(min(ff.x,ff.y),min(1.-ff.x,1.-ff.y))); A.a=mix(1.,A.a,ins); B.b=mix(.86,B.b,ins);   // 高程数据之外没有预先算好的光照
  float far=smoothstep(1100.,2600.,dist)*ins, onr=sat(-c.b), vast=smoothstep(2500.,9000.,dist);
  vec2 g=mix(c.rg,A.rg,far); float rock=mix(max(c.b,0.),B.r,far),ic=mix(c.a,B.g,far),deep=sat(ic-1.),ice=sat(ic);
  float steep=length(g); vec2 dn=steep>.02?g/steep:vec2(1.,0.); steep=smoothstep(.45,.80,steep);
  vec4 d0=texture(uNoise,W.xz/727.),d1=texture(uNoise,W.xz/151.),d2,d3; if(steep>.01) patchy(W,g); 
#ifdef LITE
  float fz=smoothstep(470.,530.,dist+(d0.b-.5)*260.);
#else
  float fz=smoothstep(260.,800.,dist);
#endif
  { float z=fz*(1.-step(steep,.01));   // 远处换大块的纹理，小块的远看是一格一格的
    if(z<.99){ d2=tri(W,g,31.,steep); d3=tri(W+3.7,g,7.3,steep); } if(z>.01){ vec4 y2=tri(W,g,229.,steep),y3=tri(W+3.7,g,83.,steep); d2=mix(d2,y2,z); d3=mix(d3,y3,z); } } vec4 d4=texture(uNoise,W.xz/1.63);
  // 陡壁：冲沟、岩肋、一层层横着的台阶。朝上的面积雪，凹进去的积雪，凸出来的露岩；明暗也由同一份起伏决定，所以光和雪对得上
  float up=0.,conv=0.; vec2 sg=vec2(0.); if(steep>.01){ vec3 q=vec3(W.x,W.y+W.z*.24+(textureLod(uNoise,W.xz/727.,4.).b-.5)*130.+(d2.a-.5)*3.,W.z); float ly=smoothstep(.36,.62,gA.x*(1.-gK)+gB.x*gK), gu=1.15-.95*ly, fd=1.-.80*smoothstep(450.,1500.,dist); vec2 w=dn*dn; w*=w; w/=w.x+w.y+1e-5;
    vec4 a=wl(q,w,vec2(560.,3100.),.0,1.),b=wl(q,w,vec2(141.,760.),.21,1.),e=wl(q,w,vec2(2900.,205.),.43,0.),f=vec4(0.,0.,0.,.58);
#ifndef LITE
    f=wl(q,w,vec2(640.,47.),.67,1.);
#endif
    float nr=1.-smoothstep(700.,2600.,dist);
    sg=a.xy*1.15*gu+b.xy*.95*gu*mix(.55,1.,fd)+f.xy*.25*fd; up=e.z*.80+f.z*.95*ly*fd+b.z*.25; conv=(a.w-.58)*.85*gu+(b.w-.58)*.62*gu+(e.w-.5)*.75+(f.w-.58)*.40*ly*fd;
    if(nr>.01){ vec4 h=wl(q,w,vec2(37.,96.),.11,1.),k=vec4(0.,0.,0.,.58);
#ifndef LITE
      k=wl(q,w,vec2(71.,19.7),.83,1.);
#endif
      float br=ly*smoothstep(.40,.60,d2.a)*.8; sg+=nr*(h.xy*.95*gu+k.xy*.35*br); up+=nr*(h.z*.40+k.z*.62*br); conv+=nr*((h.w-.58)*.42*gu+(k.w-.58)*.24*br); }
    if(vast>.01){ vec4 h=wl(q,w,vec2(2300.,9000.),.57,1.); sg+=h.xy*1.1*vast; conv+=(h.w-.58)*.9*vast; } }
  float r=rock+(d1.b-.5)*.30+(d2.b-.5)*.34+(d3.b-.5)*.30+(d0.b-.5)*.30*far+steep*(conv*.62-up*.62+.02);
  r-=(1.-smoothstep(.0,.12,rock+steep*.35))*.6;
  float rk=smoothstep(.445,.505,r);
  // 岩石上薄薄一层霜雪：只留在细缝和朝上的小面上，岩壁才不是一块黑
  float dust=rk*sat(smoothstep(-.10,.42,up*.9+(d3.b-.5)*1.5+(d2.a-.5)*.9-conv*.35)*.62+(1.-smoothstep(.50,.72,r))*.35);
  float nk=1.-smoothstep(3.5,16.,dist); vec4 d5=vec4(0.,0.,.5,.5); if(nk>.01) d5=TG(uNoise,(vRel.xz+uCamW)/.41026,gX.xz/.41026,gY.xz/.41026);
  // 路面：x 新雪 y 风壳 z 碎冰 w 碎石。边界用噪声啃碎，才不是一条圆滑的线
  vec4 sf=textureLod(uS,vec3(vUV,float(uLv)),0.); if(vM>.001) sf=mix(sf,textureLod(uS,vec3(vUVc,float(uLv+1)),0.),vM); sf*=(1.-far)*(1.-rk); { float j=(d3.b-.5)*.75+(d4.b-.5)*.5; sf=vec4(smoothstep(.25,.75,sf.x+j*.5),smoothstep(.32,.62,sf.y+j*.6),smoothstep(.36,.60,sf.z+j*.8),smoothstep(.36,.60,sf.w-j*.8)); }
  float hard=mix(smoothstep(.40,.60,d1.b*.62+d2.b*.38)*(1.-sf.x),1.,sf.y), soft=(1.-hard)*(1.-rk);
  // 雪面起伏：近处一档、远处放大一档，风从哪边来就朝哪边长
  vec2 wu=windUV(W.xz),wp=vec2(-uWd.y,uWd.x); vec2 wX=dFdx(wu),wY=dFdy(wu); vec4 r1=vec4(0.),r2=r1; if(hard<.99){ r1=TR(uRlf,wu,1.,wX,wY)*(1.-hard); r2=TR(uRlf,wu/6.7+.31,1.,wX/6.7,wY/6.7)*(1.-hard); } if(hard>.01){ r1+=TR(uRlf,wu,0.,wX,wY)*hard; r2+=TR(uRlf,wu/6.7+.31,0.,wX/6.7,wY/6.7)*hard; } float rf=(1.-.38*onr*(1.-sf.y))*(1.-ice*.85)*(1.-uCalm)*(1.+.75*sf.y-.35*sf.x); vec2 rg=((uWd*r1.g+wp*r1.b)*1.15+(uWd*r2.g+wp*r2.b)*4.4*smoothstep(5.,40.,dist)*mix(1.,.42,smoothstep(45.,240.,dist))*(1.-.35*onr))*rf; { float l=length(rg),t=.42+.30*sf.y; if(l>t) rg*=(t+.34*(1.-exp(-(l-t)*1.6)))/l; }
  vec4 rb=vec4(0.),gv=vec4(0.); if(sf.z>.01){ rb=TR(uRlf,wu,2.,wX,wY); vec2 q=uWd*rb.g+wp*rb.b; float l=length(q); if(l>1.) q*=(1.+.5*(1.-exp(1.-l)))/l; rg=mix(rg,q,sf.z); } if(sf.w>.01){ gv=TR(uRlf,wu,3.,wX,wY); vec2 q=uWd*gv.g+wp*gv.b; float l=length(q); if(l>1.) q*=(1.+.5*(1.-exp(1.-l)))/l; rg=mix(rg,q,sf.w); }
  vec2 dg=(sg*mix(mix(.10,.42,smoothstep(60.,420.,dist)),1.,rk)-dn*up*mix(.10,.85,rk))*steep+rk*(d1.rg*.34+d2.rg*.95+d3.rg*1.15+d4.rg*.65+d0.rg*.30*far)+(1.-rk)*(d1.rg*.10+d2.rg*.12+(d3.rg*.06+d4.rg*.06+d5.rg*nk*(.06+.17*soft))*(1.-ice*.8)+d0.rg*.20*far);
  if(vast>.01){ vec2 z=W.xz/2300.; vec4 e1=TG(uNoise,z,gX.xz/2300.,gY.xz/2300.),e2=TG(uNoise,z*3.1+.4,gX.xz*3.1/2300.,gY.xz*3.1/2300.); vec2 fold=e1.rg*sign(e1.b-.5)*.62+e2.rg*sign(e2.b-.5)*.46; dg+=fold*vast*(.35+.95*steep); }   // 远山的褶皱：脊线要利落
  dg+=dn*(smoothstep(.30,.42,r)-smoothstep(.42,.56,r))*.45*(1.-.6*far);     // 岩石边缘露出雪的厚度
  // 雪面上的痕迹：板痕、脚印、爪印，按深浅求坡度，沟壁会挡光
  float press=0.,pile=0.,tsM=1.,tsL=1.; { vec2 q2=abs(vRel.xz); float q=max(q2.x,q2.y),kn=1.-smoothstep(24.,30.,q),kf=(1.-kn)*(1.-smoothstep(100.,124.,q));
    vec2 un=W.xz/64.,uf=W.xz/256.; vec2 t0=vec2(0.),tx=t0,tz=t0,tX=t0,tZ=t0,f0=t0,fx=t0,fz=t0,uX=gX.xz/64.,uY=gY.xz/64.; float any=0.; if(kn>0.){ vec2 m=textureLod(uTrk,un,3.).rg; any=m.r+m.g; }
    if(any>0.){ t0=textureGrad(uTrk,un,uX,uY).rg; tx=textureGrad(uTrk,un+vec2(1./2048.,0.),uX,uY).rg; tz=textureGrad(uTrk,un+vec2(0.,1./2048.),uX,uY).rg; tX=textureGrad(uTrk,un-vec2(1./2048.,0.),uX,uY).rg; tZ=textureGrad(uTrk,un-vec2(0.,1./2048.),uX,uY).rg; }
    if(kf>0.){ uX*=.25; uY*=.25; f0=textureGrad(uTrkF,uf,uX,uY).rg; fx=textureGrad(uTrkF,uf+vec2(1./1024.,0.),uX,uY).rg; fz=textureGrad(uTrkF,uf+vec2(0.,1./1024.),uX,uY).rg; }
    vec2 gn=vec2(trk(tx)-trk(tX),trk(tz)-trk(tZ))*16., gf=vec2(trk(fx)-trk(f0),trk(fz)-trk(f0))*4.*1.6;
    dg-=clamp(gn*kn+gf*kf,-2.2,2.2)*(1.-rk); press=(t0.r*kn+f0.r*kf*.8)*(1.-rk); pile=(t0.g*kn+f0.g*kf)*(1.-rk); dg-=rg*(1.-rk)*(1.-sat(press*1.3));
    if(kn>.01&&any>0.){ float h0=trk(t0); vec2 m=uMoonDir.xz; float ml=max(length(m),.05),e=max(uMoonDir.y,.02)/ml; m/=ml; vec3 lq=uLampPos-vRel; vec2 l=lq.xz; float ll=max(length(l),.05),le=max(lq.y,.0)/ll; l/=ll;
      for(int i=0;i<3;i++){ float t=.035+.055*float(i); tsM=min(tsM,1.-smoothstep(.004,.028,trkH(W.xz+m*t)-h0-t*e)); tsL=min(tsL,1.-smoothstep(.004,.028,trkH(W.xz+l*t)-h0-t*le)); } tsM=mix(1.,tsM,kn); tsL=mix(1.,tsL,kn); } }
  vec3 G=vec3(g.x,sqrt(max(.02,1.-dot(g,g))),g.y), N=normalize(G+vec3(dg.x,0.,dg.y));
  float mn=dot(N,uMoonDir), sh=A.a; if(sh>.01&&mn>-.2) sh*=moonShadow(vRel,G); sh*=tsM;
  float ao=mix(1.,B.b,.85)*(1.-deep*.93)*(1.-press*.42)*(1.-.22*nk*soft*smoothstep(.46,.30,d5.b))*mix(1.,.62+.76*r1.a,(1.-rk)*rf*smoothstep(90.,12.,dist)*(1.-press));
  // 材质：硬雪壳灰一点、有反光；软雪白、发毛
  vec3 snow=mix(vec3(.86,.89,.94),vec3(.74,.785,.85),hard*.75)*(.94+.10*(d2.a-.5)+.09*(d3.a-.5)+.08*(d4.a-.5)); snow*=1.+nk*.10*(hash(floor((vRel.xz+uCamW)*170.))-.5); snow*=mix(vec3(1.),vec3(.82,.86,.92),sf.y*.8); snow=mix(snow,vec3(.93,.95,.98),sf.x*.6); snow=mix(snow,snow*vec3(.78,.84,.92),press*.55);
  if(sf.z>.01){ float k=smoothstep(.020,.050,rb.r+(d4.a-.5)*.03); vec3 ch=mix(vec3(.46,.61,.71),vec3(.80,.87,.92),smoothstep(.10,.55,rb.a)); ch=mix(ch,vec3(.24,.41,.51),smoothstep(.70,.90,rb.a))*(.86+.28*d4.b); ch=mix(ch,vec3(.86,.90,.95),smoothstep(.55,.95,N.y)*smoothstep(.45,.62,d3.a)*.7); snow=mix(snow,mix(vec3(.80,.85,.91),ch,k),sf.z); ao*=mix(1.,.42+.70*smoothstep(-.03,.16,rb.r),sf.z); }
  if(sf.w>.01){ float k=smoothstep(.004,.022,gv.r); vec3 st=mix(vec3(.115,.108,.105),vec3(.30,.265,.23),gv.a*gv.a); st=mix(st,vec3(.27,.17,.115),smoothstep(.74,.80,gv.a)*(1.-smoothstep(.88,.93,gv.a))); st*=.75+.5*d4.a; vec3 gap=mix(vec3(.24,.22,.205),vec3(.72,.75,.80),smoothstep(.42,.60,d3.a+(d2.a-.5)*.8)); snow=mix(snow,mix(gap,st,k),sf.w); ao*=mix(1.,.40+.75*smoothstep(-.02,.07,gv.r),sf.w); }
  float iceM=ice*(1.-rk)*(1.-smoothstep(.52,.72,d2.b*.6+d3.a*.4)*.85*(1.-deep)*(1.-smoothstep(.93,.99,ice)))*(1.-pile), clear=0.; vec3 iceC=vec3(.5);
  if(iceM>.01){ vec3 id; glacier(W,G,V,dist,1.-.6*steep+.55*smoothstep(.93,.99,ice),iceC,clear,id); N=normalize(mix(N,normalize(G+id*.6),iceM)); mn=dot(N,uMoonDir); }
  vec4 skS=vec4(1.,1.,1.,0.); if(dist<6.&&uSkN.w>.01){ vec3 bn; skS=skis(vRel,normalize(uLampPos-vRel),bn); skS=mix(vec4(1.,1.,1.,0.),skS,uSkN.w); ao*=skS.x; sh*=skS.y*mix(1.,skS.x,.6); N=normalize(N+bn*uSkN.w*(1.+.8*(d3.a-.5))); mn=dot(N,uMoonDir); }
  vec3 alb=mix(mix(snow,iceC,iceM),mix(rockColor(W,d1,d2,d3.b),snow*.92,dust),rk); ao*=mix(1.,.45+.75*smoothstep(-.55,.35,conv),steep*mix(.55,1.,rk));
  float wrap=mix(mix(.10+.10*sf.x,.30,iceM),.02,max(rk,sf.w)); vec3 col=alb*uMoonCol*sat((mn+wrap)/(1.+wrap))*sh;
  col+=alb*ambient(N)*ao;
  { vec2 mh=uMoonDir.xz/max(length(uMoonDir.xz),1e-3); col+=alb*uMoonCol*ao*(1.-uCover)*(.020+.062*sat(-dot(N.xz,mh)*.9+.12)+.018*sat(-N.y+.4)); }   // 对面雪坡反过来的光：背月的一面也看得出形状
  vec3 Hm=normalize(V+uMoonDir); float nv=max(dot(N,V),.02);
  float back=pow(sat(dot(-V,uMoonDir)),4.); col+=(1.-rk)*(1.-iceM)*uMoonCol*sh*back*pow(1.-nv,3.)*.42;
  float gls=iceM*clear, spec=pow(max(dot(N,Hm),0.),mix(mix(24.,70.,hard)+press*50.,520.,gls))*mix(.10+hard*.55+sf.y*.9+sf.z*.8+press*.25,4.5,gls)*(1.-rk*.8)*(1.-sf.w*.85); col+=uMoonCol*spec*sh*(.04+.96*pow(1.-max(dot(V,Hm),0.),4.)+.25);
  if(gls>.02){ float fr=.03+.72*pow(1.-nv,5.); vec3 R=reflect(-V,N); R.y=abs(R.y); col=mix(col,skyAt(R,2.5)*1.1,fr*gls*ao); }
  // 头灯
  vec3 L; vec3 lp=lampAt(vRel,L)*tsL*skS.z*mix(1.,skS.x,.6)*mix(.17,1.,smoothstep(.7,4.2,length(vRel))); float nl=sat((dot(N,L)+wrap)/(1.+wrap));
  col+=alb*lp*(nl*.94+.03)*(1.-deep*.5)*(1.-press*.25);
  col+=lp*gls*pow(max(dot(N,normalize(V+L)),0.),110.)*1.4+lp*hard*(1.-rk)*pow(max(dot(N,normalize(V+L)),0.),26.)*.10;
  if(iceM>.05) col+=iceM*clear*(lp*vec3(.010,.034,.042)+uMoonCol*sh*vec3(.004,.016,.021));
  // 晶粒闪光
  if(rk<.9&&dist<170.){ float k=(1.-rk)*(1.-iceM*.8)*(1.-hard*.6)*(1.+1.3*sf.x)*(1.-sf.w)*smoothstep(170.,60.,dist); float a=glint(vRel.xz,N,Hm,dist)*sh; float b=glint(vRel.xz+13.7,N,normalize(V+L),dist);
    col+=k*(a*uMoonCol*7.5+b*lp*5.5); }
  col+=alb*points(vRel,N,.25);
  // 贴地的风吹雪：一缕缕往下风方向游动
  if(uWind>.01&&dist<420.){ vec2 q=vec2(dot(W.xz,uWd),dot(W.xz,vec2(-uWd.y,uWd.x)));
    vec2 pX=vec2(dot(gX.xz,uWd),dot(gX.xz,vec2(-uWd.y,uWd.x))),pY=vec2(dot(gY.xz,uWd),dot(gY.xz,vec2(-uWd.y,uWd.x))),k1=vec2(.0065,.033),k2=vec2(.021,.09); float a=TG(uNoise,vec2(q.x*.0065-uTime*.115,q.y*.033),pX*k1,pY*k1).b, b=TG(uNoise,vec2(q.x*.021-uTime*.31,q.y*.09+.3),pX*k2,pY*k2).a;
    float f=smoothstep(.52,.80,a*.62+b*.42)*min(uWind,1.4)*smoothstep(420.,40.,dist)*(.30+.70*pow(1.-nv,2.));
    col=mix(col,(uMoonCol*(.42*sh+.05)+ambient(vec3(0.,1.,0.))+lp*.55)*.95,sat(f*.75)); }
  o=vec4(applyFog(col,vRel),1.);
}`;
  // ---------- 预先算好的大范围光照：月影（或日影）与天空遮挡 ----------
  S.statFS = HEAD + `
in vec2 vP; out vec4 o; uniform sampler2D uHn,uHf,uRI; uniform vec4 uNearR,uFarR; uniform vec3 uMoonDir; uniform float uFar; uniform int uMode;
float bil(sampler2D t,vec2 p,vec4 R){ vec2 q=((p-R.xy)/R.z+R.w)*vec2(textureSize(t,0))-.5; ivec2 i=ivec2(floor(q)),m=textureSize(t,0)-1; vec2 f=q-vec2(i);
  float a=texelFetch(t,clamp(i,ivec2(0),m),0).r,b=texelFetch(t,clamp(i+ivec2(1,0),ivec2(0),m),0).r,c=texelFetch(t,clamp(i+ivec2(0,1),ivec2(0),m),0).r,d=texelFetch(t,clamp(i+ivec2(1,1),ivec2(0),m),0).r; return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
float H(vec2 p){ vec2 u=(p-uNearR.xy)/uNearR.z+uNearR.w; if(uFar<.5&&min(min(u.x,u.y),min(1.-u.x,1.-u.y))>.004) return bil(uHn,p,uNearR); return bil(uHf,p,uFarR); }
void main(){ vec2 u=vP*.5+.5; vec4 R=uFar>.5?uFarR:uNearR; vec2 p=(u-R.w)*R.z+R.xy; float st=R.w*2.*R.z, h=H(p);
  if(uMode==0){ float gx=(H(p+vec2(st,0.))-H(p-vec2(st,0.)))/(2.*st),gz=(H(p+vec2(0.,st))-H(p-vec2(0.,st)))/(2.*st); vec3 n=normalize(vec3(-gx,1.,-gz));
    float s=1.; if(uMoonDir.y>0.){ float l=length(uMoonDir.xz); vec2 d=uMoonDir.xz/l; float e=uMoonDir.y/l,t=st*1.2,k=9.; for(int i=0;i<100;i++){ float q=h+st*.12+t*e-H(p+d*t); k=min(k,q/(t*.020+st*.22)); t*=uFar>.5?1.062:1.066; if(k<-1.||h+t*e>${SKI.toY(8950).toFixed(0)}.) break; } s=smoothstep(-.7,.7,k); }
    o=vec4(n.x,n.z,h,s);
  } else { float a=0.; for(int i=0;i<12;i++){ float q=float(i)/12.*6.2832; vec2 d=vec2(cos(q),sin(q)); float t=st*1.5,m=0.; for(int j=0;j<13;j++){ m=max(m,(H(p+d*t)-h)/t); t*=1.42; } a+=m/sqrt(1.+m*m); } vec2 ri=textureLod(uRI,u,0.).rg; o=vec4(ri,pow(1.-a/12.,1.35),1.); }
}`;
  // ---------- 雪痕贴图：把每一段板痕、脚印画进去 ----------
  S.trackVS = HEAD + `layout(location=0) in vec2 aP; layout(location=1) in vec2 aU; layout(location=2) in vec4 aK; out vec2 vU; flat out vec4 vK; void main(){ vU=aU; vK=aK; gl_Position=vec4(aP*2.-1.,0.,1.); }`;
  S.trackFS = HEAD + `in vec2 vU; flat in vec4 vK; out vec4 o; // vK: 沟深, 堆雪, 类型, 沟占宽度的比例
void main(){ float x=abs(vU.x),y=abs(vU.y),d=0.,p=0.,px=fwidth(vU.x)*.75; // 沟只有一两个像素宽，边缘按像素大小放软，不然斜着走会断成一粒一粒
  if(vK.z<.5){ float w=vK.w; d=(1.-smoothstep(min(w*.80,w-px),max(w,w+px),x))*min(1.,.45+w/max(px*2.,1e-3)*.55); p=smoothstep(w*.85-px*.5,w*1.15+px*.5,x)*(1.-smoothstep(w*1.2,1.,x)); }
  else if(vK.z<1.5){ float r=length(vec2(vU.x,vU.y*(1.+.25*vU.y*vU.x))); r=max(length(vec2(x*1.15,(vU.y-.30)*1.6)),0.); float a=1.-smoothstep(.62,.80,r),b=1.-smoothstep(.40,.56,length(vec2(vU.x*1.2,(vU.y+.52)*1.25))); d=max(a,b); p=(1.-d)*(1.-smoothstep(.8,1.,length(vU)))*.6; }
  else if(vK.z>2.5){ float e=x*x; float l=.5+.5*sin(vU.x*37.+sin(vU.x*13.)*2.)*sin(vU.x*91.+1.); d=(1.-smoothstep(.80,.92,x))*(.62+.38*l)*(1.-smoothstep(.7,1.,y)*.0); p=smoothstep(.82,.93,x)*(1.-smoothstep(.95,1.,x))*(.5+.5*e); }
  else { float pad=1.-smoothstep(.42,.56,length(vec2(vU.x,(vU.y+.25)*1.2))),t=0.; for(int i=0;i<4;i++){ float a=(float(i)-1.5)*.52; t=max(t,1.-smoothstep(.15,.24,length(vU-vec2(sin(a)*.72,cos(a)*.72-.12)))); } d=max(pad,t); p=(1.-d)*(1.-smoothstep(.7,1.,length(vU)))*.4; }
  o=vec4(d*vK.x,p*vK.y,0.,1.); }`;
  // ---------- 物件（实例化）与第一人称装备 ----------
  // 会弯的肢体（袖子、裤腿）：网格直着建，关节在原点；弯多少放在实例的 m[15]，关节段半长放在 aM.z 的负数里。
  // 过关节这一段走圆弧，所以是一整条连着弯过去的，不是两截圆筒对在一起。下半截朝 −Z 弯
  const LIMB = `
void limb(inout vec3 p,inout vec3 n,float th,float b){
  th=clamp(th,.002,2.5); float R=2.*b/th, t=R*tan(th*.5), f=th*clamp(b-p.y,0.,2.*b)/(2.*b), cf=cos(f), sf=sin(f), w=smoothstep(b*1.5,0.,abs(p.y))*min(th/1.5,1.);
  vec2 c=vec2(t-R*sf,-R*(1.-cf)); if(p.y>b) c.x+=p.y-b; if(p.y<-b) c+=vec2(-cf,-sf)*(-b-p.y);
  float z=p.z*(p.z<0.?1.-.42*w:1.+.05*w); p=vec3(p.x*(1.+.07*w),c+z*vec2(-sf,cf)); n=vec3(n.x,n.y*vec2(cf,sf)+n.z*vec2(-sf,cf));
}
`;
  // 整个人的蒙皮：每点最多四根骨头，对偶四元数混合，弯多大都不塌、不断
  const SKIN = `
layout(location=9) in vec4 aB; layout(location=10) in vec4 aW; uniform float uSkin; uniform vec4 uBn[36];
#define SKN(U,P_,N_) { ivec4 kb=ivec4(aB+.5)*2; vec4 kr=U[kb.x],ka=kr*aW.x,kd=U[kb.x+1]*aW.x; for(int ki=1;ki<4;ki++){ float kw=ki==1?aW.y:ki==2?aW.z:aW.w; if(kw<=0.) break; int kk=ki==1?kb.y:ki==2?kb.z:kb.w; vec4 kq=U[kk]; kw*=dot(kq,kr)<0.?-1.:1.; ka+=kq*kw; kd+=U[kk+1]*kw; } float kl=1./length(ka); ka*=kl; kd*=kl; P_=P_+2.*cross(ka.xyz,cross(ka.xyz,P_)+ka.w*P_)+2.*(ka.w*kd.xyz-kd.w*ka.xyz+cross(ka.xyz,kd.xyz)); N_=N_+2.*cross(ka.xyz,cross(ka.xyz,N_)+ka.w*N_); }
`;
  S.objVS = HEAD + COMMON + LIMB + SKIN + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; layout(location=3) in vec4 aC; layout(location=4) in vec4 aM;
layout(location=5) in vec4 i0; layout(location=6) in vec4 i1; layout(location=7) in vec4 i2; layout(location=8) in vec4 i3;
uniform mat4 uVP; uniform float uRel,uGhost; uniform vec4 uPose;
vec2 turn(vec2 v,float a){ float c=cos(a),s=sin(a); return vec2(v.x*c-v.y*s,v.x*s+v.y*c); }
// 幻影的姿势：uPose = 蹲多深、腾空、上身往回扭、上身往弯外折。aC = 手臂、上身、雪杖各占多少
void bend(inout vec3 p,inout vec3 n){
  float c=uPose.x, air=uPose.y, A=aC.x, T=aC.y, s=p.x<0.?-1.:1., a1=.60*c, a2=1.02*c;
  if(aC.z>.5){ vec3 H=vec3(s*.34,.98,-.38); float a=-.95*c+.25*air; p.yz=H.yz+turn(p.yz-H.yz,a); n.yz=turn(n.yz,a); }
  if(A>0.){ vec3 S=vec3(s*.185,1.30,0.), q=p-S; float up=(1.30*c+.35*air)*A, ou=s*(.75*air-.10*c)*A; q.yz=turn(q.yz,up); n.yz=turn(n.yz,up); q.xy=turn(q.xy,ou); n.xy=turn(n.xy,ou); p=S+q; }
  // 腿：小腿往前、大腿往后，胯跟着坐下去
  float h=clamp((p.y-.25)/.61,0.,1.), a=mix(-a1,a2,smoothstep(.36,.64,h)); vec2 K=vec2(.25,0.)+.305*vec2(cos(a1),-sin(a1)), W=K+.305*vec2(cos(a2),sin(a2)), C=h<.5?mix(vec2(.25,0.),K,h*2.):mix(K,W,h*2.-1.);
  vec3 L=p, nl=n; if(p.y>.25&&T<1.){ L.yz=C+turn(p.yz-vec2(.25+h*.61,0.),a); nl.yz=turn(n.yz,a); }
  if(T>0.){ vec3 q=p-vec3(0.,.86,.02), m=n; float f=-1.05*c-.10; q.xy=turn(q.xy,uPose.w); m.xy=turn(m.xy,uPose.w); q.xz=turn(q.xz,uPose.z*smoothstep(-.05,.5,q.y+A)); m.xz=turn(m.xz,uPose.z*smoothstep(-.05,.5,q.y+A)); q.yz=turn(q.yz,f); m.yz=turn(m.yz,f); q+=vec3(0.,W.x,W.y+.02); L=mix(L,q,T); nl=mix(nl,m,T); }
  p=L; n=normalize(nl);
}
out vec3 vRel,vN,vL,vE; out vec2 vU; out vec4 vC,vM; out vec3 vT; out float vK;
void main(){
  vec3 p=aP, aN1=aN; float ph=i3.x*.37+i3.z*.53+aU.x*9.; if(uGhost>0.) bend(p,aN1);
  bool lm=aM.z<0.; if(lm) limb(p,aN1,i3.w,-aM.z); if(uSkin>.5) SKN(uBn,p,aN1)
  if(aM.z>0.&&aM.w<14.5){ float t=uFlap; float a=aM.z*(.45+uWind*.9); p+=vec3(sin(t*.7+ph+p.y*6.)*.35,sin(t*1.3+ph)*.18,sin(t+ph*1.7+p.x*8.)+.45*sin(t*2.1+ph))*a; }
  vec3 w=i0.xyz*p.x+i1.xyz*p.y+i2.xyz*p.z;
  if(i3.w>2.&&!lm) { float k=(i3.w-2.); w.xz+=i2.xz*k*p.y*p.y*.22*sin(uTime*26.); }
  vRel=w+(uRel>.5?i3.xyz:i3.xyz-uCam); vL=uSkin>.5?aP:p;
  vN=normalize(i0.xyz*aN1.x/dot(i0.xyz,i0.xyz)+i1.xyz*aN1.y/dot(i1.xyz,i1.xyz)+i2.xyz*aN1.z/dot(i2.xyz,i2.xyz));
  vE=vec3(dot(i0.xyz,-vRel),dot(i1.xyz,-vRel),dot(i2.xyz,-vRel))/max(dot(i0.xyz,i0.xyz),1e-6);
  vU=aU; vC=aC; vM=aM; vT=vec3(i0.w,i1.w,i2.w); vK=lm||i3.w>2.?1.:i3.w;
  if(uRel<.5) vRel.y-=curve(vRel.xz);
  gl_Position=ld(uVP*vec4(vRel,1.));
}`;
  S.objFS = HEAD + COMMON + LIGHT + SHADE + ICE + ROCK + `
in vec3 vRel,vN,vL,vE; in vec2 vU; in vec4 vC,vM; in vec3 vT; in float vK; out vec4 o;
uniform vec4 uFace[35],uSuit[32]; uniform sampler2D uAtlas; uniform float uBody,uGhost,uSnowG; uniform vec4 uRoom;
// ---- 装备材质：全部按毫米级的真实结构现算 ----
vec4 nz(vec2 p,float fw){ return textureLod(uNoise,p,log2(max(fw*512.,1.))); }
float ln(float x,float w,float f){ return 1.-smoothstep(w,w+f,abs(fract(x-.5)-.5)); }        // 每逢整数一条线
vec4 nz3(vec3 p,vec3 n,float s,float fw){ n=n*n; return nz(p.zy/s,fw/s)*n.x+nz(p.xz/s+.37,fw/s)*n.y+nz(p.xy/s+.71,fw/s)*n.z; }
vec3 hairC(float t){ return t<.5?mix(vec3(.017,.012,.010),vec3(.21,.118,.056),t*2.):mix(vec3(.21,.118,.056),vec3(.47,.45,.42),t*2.-1.); }
float gPl,gSm,gPp,gTec;   // 羽绒服：这一点在不在弹力布上、离拼缝多近、是不是亮色线；主角那件面料更挺、更哑
struct Mat{ vec3 alb; float rough,metal,h,coat,sheen,cav,snow; vec2 tow; vec3 f0; };
// ---- 吃的，和装它们的东西 ----
void food(int k,vec2 u,vec3 p,vec3 n,vec2 fu,float fp,float nv,inout Mat m){
  m.metal=0.; vec2 q=p.xz; float a=nz3(p,n,.030,fp).b, b=nz3(p,n,.011,fp).b, c=nz3(p,n,.0042,fp).a;
  if(k==0){ // 热汤：牛骨汤底，浮着大大小小的油花，边上一圈红油
    float r=length(q); vec2 w=q+vec2(sin(uTime*.7+q.y*60.),cos(uTime*.6+q.x*55.))*.0005; float e=0.,g=0.;
    for(int o=0;o<3;o++){ float s=o==0?.0150:(o==1?.0072:.0036); vec2 v=w/s+float(o)*7.3, i0=floor(v); for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 id=i0+vec2(x,y); float h1=hash(id+float(o)*37.),h2=hash(id*1.7+3.),h3=hash(id*2.3+9.); vec2 ct=id+.5+.34*(vec2(h2,h3)*2.-1.); float R=(.15+.31*h1)*step(h1,.70), d=length(v-ct), in1=smoothstep(R,R-.07,d); if(R>.02){ g=max(g,in1*(.45+.55*h2)); e=max(e,in1*smoothstep(R-.17,R-.03,d)); m.h=max(m.h,in1*sqrt(max(0.,1.-d*d/(R*R)))*s*.16); } } }
    vec3 base=mix(vec3(.40,.165,.034),vec3(.21,.066,.012),smoothstep(.050,.092,r)); base*=.80+.45*a; vec3 oil=mix(vec3(.86,.40,.055),vec3(.72,.115,.014),smoothstep(.30,.75,a+.25*smoothstep(.05,.085,r)));
    m.alb=mix(base,oil,g*.78); m.alb=mix(m.alb,vec3(.95,.55,.13),e*.35); m.h+=sin(uTime*1.3+q.x*70.+q.y*40.)*.00006; m.rough=.10; m.coat=1.; m.f0=vec3(.035); m.sheen=.0; }
  else if(k==1){ // 土豆、面片：绵软微透，边角煮化了一点，裹着汤汁
    m.alb*=.90+.24*a; m.alb=mix(m.alb,m.alb*vec3(.86,.62,.34),smoothstep(.56,.70,b)*.55+smoothstep(-.2,-.9,n.y)*.3); m.h=(b-.5)*.0011+(c-.5)*.00035; m.rough=.34; m.coat=.55+.35*smoothstep(.45,.65,a); m.sheen=.22; m.f0=vec3(.035); float pep=smoothstep(.735,.76,nz3(p+.3,n,.0065,fp).b); m.alb=mix(m.alb,vec3(.035,.02,.012),pep*.85); }
  else if(k==2){ // 炖牦牛肉：一丝一丝的肉纤维，筋膜发亮，酱色
    float fb=nz(vec2(p.x*9.+p.y*4.,dot(p,vec3(.12,.75,.65))*210.),.03).b, f2=nz(vec2(p.x*21.,dot(p,vec3(.1,.7,.7))*520.),.05).b; m.h=(fb-.5)*.0022+(f2-.5)*.0008; m.alb*=mix(vec3(.50,.44,.42),vec3(1.75,1.42,1.18),smoothstep(.34,.72,fb))*(.82+.4*a); m.alb=mix(m.alb,vec3(.52,.36,.22),smoothstep(.66,.74,a)*.55); m.rough=.36; m.coat=.42; m.f0=vec3(.035); m.cav=mix(.6,1.,smoothstep(.3,.5,fb)); }
  else if(k==3){ // 青菜：叶脉浅、叶面油亮，薄处透光
    float v=1.-smoothstep(.0,.035,abs(u.y-.5)), sd=abs(fract(u.x*6.+abs(u.y-.5)*3.4)-.5), vs=(1.-smoothstep(.0,.09,sd))*.6; m.alb=mix(m.alb*(.72+.6*a),vec3(.42,.55,.16),max(v,vs)*.62); m.h=-max(v,vs)*.0007+(b-.5)*.0014; m.rough=.24; m.coat=.75; m.sheen=.45; }
  else if(k==4){ // 煎饼：土豆丝煎得边缘焦脆，中间金黄，油在凹处发亮
    float r=length(q)/.088, th=0.; for(int i=0;i<4;i++){ float an=.4+float(i)*.86; vec2 d=vec2(cos(an),sin(an)), g=vec2(dot(q,d)*11.,dot(q,vec2(-d.y,d.x))*(41.+float(i)*7.)+a*.5); g.x+=hash(vec2(floor(g.y*4.),float(i)))*5.; float v=nz(g,.03).b-.5; th=max(th,v*(.8+.6*hash(floor(g*vec2(3.,4.))+float(i)))); } th=.42+th*.9; m.h=(th-.5)*.0030+(c-.5)*.0006; float br=sat(smoothstep(.64,1.02,r+(a-.5)*.45)*.95+smoothstep(.54,.72,nz(q/.13+.3,fp/.13).b)*.80+smoothstep(.55,.75,th)*.35+smoothstep(.2,-.3,n.y)*.5);
    m.alb=mix(vec3(.80,.47,.125),vec3(.46,.165,.028),br); m.alb=mix(m.alb,vec3(.13,.040,.010),smoothstep(.72,1.05,br+(b-.5)*.5)*.80); m.alb*=.85+.35*th; float oil=smoothstep(.50,.40,th)*.8+.2; m.rough=mix(.62,.22,oil); m.coat=oil*.55; m.f0=vec3(.035); m.cav=.72+.28*smoothstep(.3,.55,th); }
  else if(k==5){ // 正在化开的黄油
    m.alb*=.95+.10*a; m.rough=.16; m.coat=.95; m.sheen=.35; m.f0=vec3(.04); m.h=(a-.5)*.0010; }
  else if(k==6||k==7){ // 木头：年轮拉长的纹、毛孔、用旧了的油光
    vec2 g=k==6?vec2(p.x,p.z+p.y*.6):vec2(p.z,p.x+p.y*.6); float w=nz(vec2(g.x*.55,g.y*3.1),.004).b, rg=nz(vec2(g.x*1.1+w*.2,g.y*17.+w*1.3),.02).b, po=smoothstep(.60,.76,nz(vec2(g.x*7.,g.y*230.),.06).a); m.alb*=mix(vec3(.55,.50,.46),vec3(1.42,1.36,1.26),smoothstep(.30,.72,rg))*(.78+.46*w); m.alb*=1.-.45*po; m.h=-po*.00025+(rg-.5)*.00035; m.rough=.46+.22*po-.14*smoothstep(.52,.68,a); m.coat=.22*smoothstep(.45,.65,a); m.f0=vec3(.04); }
  else if(k==8){ // 釉面陶碗、搪瓷：釉色有薄有厚，带点铁锈点
    m.alb*=.86+.28*a; float sp=smoothstep(.72,.755,nz3(p,n,.013,fp).b); m.alb=mix(m.alb,vec3(.17,.085,.035),sp*.55); m.h=(a-.5)*.0007; m.rough=.20; m.coat=.95; m.f0=vec3(.045); }
  else if(k==9){ // 酥油茶：奶棕色，边上一圈细泡，面上漂着酥油
    float r=length(q)/.034, bu=0.; vec2 v=q/.0021, i0=floor(v); for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ vec2 id=i0+vec2(x,y); float h1=hash(id*1.3+5.); vec2 ct=id+.5+.3*(vec2(hash(id+1.),hash(id+7.))*2.-1.); float d=length(v-ct), R=.20+.26*h1; float in1=smoothstep(R,R-.12,d)*step(.30+.62*smoothstep(.99,.72,r),h1); bu=max(bu,in1); m.h=max(m.h,in1*sqrt(max(0.,1.-d*d/(R*R)))*.0009); }
    m.alb=mix(vec3(.56,.30,.135),vec3(.80,.56,.32),bu*.8); float oil=smoothstep(.56,.62,nz(q/.062+.21+uTime*.003,.02).b); m.alb=mix(m.alb,vec3(.88,.58,.16),oil*.5); m.h+=oil*.00025; m.rough=.12; m.coat=.95; m.f0=vec3(.035); }
  else if(k==11){ // 灶石、铺地的石板：颗粒、裂纹，熏黑的地方
    float d=nz3(p,n,.31,fp).b, e=nz3(p,n,.083,fp).b, g=nz3(p,n,.019,fp).a, cr=smoothstep(.030,.0,abs(nz3(p+.2,n,.42,fp).b-.5)); m.alb*=(.62+.9*smoothstep(.25,.75,d))*(.80+.42*g); m.alb=mix(m.alb,m.alb*vec3(1.5,1.32,1.05),smoothstep(.55,.70,e)*.6)*(1.-.6*cr); m.h=(d-.5)*.030+(e-.5)*.011+(g-.5)*.0032-cr*.004; m.rough=.88; m.f0=vec3(.025); }
  else if(k==10){ // 辣酱
    m.alb*=mix(.28,1.45,smoothstep(.30,.70,b)); m.alb=mix(m.alb,vec3(.88,.62,.24),smoothstep(.70,.74,nz3(p+.7,n,.0060,fp).b)); m.h=(b-.5)*.0022+(c-.5)*.0009; m.rough=.18; m.coat=1.; m.f0=vec3(.04); }
}
void gear(int t,vec2 u,vec3 p,vec3 n,vec2 fu,float fp,float nv,inout Mat m){
  if(t==7){ // 羽绒服：薄尼龙绷在一团团绒上。u.x 米，u.y 第几格（100 以上是不绗缝的平布，单位米）；缝线把布勒紧，褶子从针脚往外散
    bool pl=u.y>90.||gPl>.5; float sd=pl?.5:abs(fract(u.y+.5)-.5), v=u.y>90.?u.y-100.:u.y*.055, id=pl?0.:floor(u.y+.5), sg=pl?1.:fract(u.y+.5)<.5?-1.:1.; vec2 q=vec2(u.x,v); float fq=max(fu.x,fu.y*(pl?1.:.055)), up=normalize(vN).y;
    vec4 a=nz(q/.23+id*.37,fq/.23), e=nz(q/.41+.6,fq/.41);
    // 针脚处的褶：根部密、往外并成几道大的
    float k1=nz(vec2(u.x/.115+id*.31+sg*.17,v*1.3),fq/.115).b, k2=nz(vec2(u.x/.046+id*.53+sg*.29,v*1.9),fq/.046).b, r1=1.-abs(k1-.5)*4.4, r2=1.-abs(k2-.5)*4.2, pk=exp(-sd*9.), pk2=exp(-sd*20.)*sat(1.3-fq*170.);
    float cr=1.-abs(nz(vec2(dot(q,vec2(.86,.51))/.30,dot(q,vec2(-.51,.86))/.105)+a.b*.12,fq/.105).b-.5)*7.; cr=max(cr,0.); cr*=cr*smoothstep(.42,.62,e.a);        // 胳膊弯动挤出来的长折痕
    float rs=max(ln(q.x*200.,.08,fq*230.),ln(q.y*200.,.08,fq*230.))*sat(1.3-fq*330.), gr=exp(-sd*sd*2600.), th=step(.40,fract(u.x*230.))*smoothstep(.013,.006,sd)*sat(1.2-fq*280.);
    m.h=((a.b-.5)*.0110*(1.-pk*.7)+(e.b-.5)*.0060+r1*.0064*pk*(.35+sd*3.)+cr*.0026)*(1.-.78*gTec)+r2*.0026*pk2*(1.-.5*gTec)-gr*.0030-rs*.00006+th*.0004; cr*=1.-.7*gTec;
    m.alb*=(1.-.34*gr)*(.90+.20*e.a)*(1.+.10*cr)*(1.-.16*sat(-r1)*pk); m.alb=mix(m.alb,m.alb*1.28+.008,th*.8); m.cav=mix(.50,1.,smoothstep(.0,.17,sd))*(.86+.14*sat(r1)*pk+.14*(1.-pk));
    m.rough=.36+.12*a.a+rs*.05+.17*gTec; m.sheen=.34; m.f0=vec3(.046); m.snow=0.; if(pl){ float wv=sin(q.x*3900.)*sin(q.y*3900.)*sat(1.2-fq*2400.); m.h=m.h*.38+wv*.00006; m.rough=.66+.10*a.a; m.sheen=.55; m.alb*=1.+.10*wv; m.cav=1.; }
    m.h+=gPp*.0004-gSm*.0024; m.cav*=1.-.42*gSm*(1.-gPp); m.rough=mix(m.rough,.40,gPp);
    // 雪：细粉落在朝上的面和缝里，不是整片一层
    if(uBody>.5){ float n1=nz(q/.085,fq/.085).b, n2=nz(q/.0125,fq/.0125).b, n3=nz(q/.0046,fq/.0046).a, w=uSnowG*smoothstep(-.15,.75,up), s=max(smoothstep(.0,.035,n2*.55+n3*.45-.695-.035*gTec+.06*w+.10*(n1-.5)*w)*w*sat(1.4-fq*260.),smoothstep(.0,.05,n1*.45+n2*.55-.71-.05*gTec+.20*w*(pk-.12))); if(pl) s*=.35; m.alb=mix(m.alb,vec3(.80,.84,.90),s); m.h+=s*.0011; m.rough=mix(m.rough,.9,s); m.sheen*=1.-s; m.f0=mix(m.f0,vec3(.03),s); m.cav=mix(m.cav,1.,s*.7); } }
  else if(t==8){ // 山羊皮：细密的皮纹、关节折痕、缝线，常磨的地方发亮
    float a=nz3(p,n,.034,fp).b, b=nz3(p,n,.0125,fp).b, w=nz3(p,n,.16,fp).b, k=sat(1.35-fp*900.); float vein=smoothstep(.055,.0,abs(b-.5))*k+smoothstep(.04,.0,abs(a-.5))*.7;
    float j=u.x>.0?abs(fract(u.x+.5)-.5):.5, cr=u.x>.35&&u.x<2.8?exp(-j*j*900.)+.55*exp(-pow(j-.085,2.)*2600.):0.;
    float sw=abs(u.y-.25), se=u.y>.001?smoothstep(.020,.008,sw)*step(u.x,2.95):0., dash=se*step(.36,fract(u.x*13.));
    m.h=-vein*.00022-cr*.0011+(w-.5)*.0016-se*.0007+dash*.0009; m.alb*=mix(1.12,.70,w)*(1.-.30*vein)*(1.-.45*cr)*(1.-.35*se); m.alb=mix(m.alb,vec3(.40,.35,.27),dash*.85);
    m.rough=mix(.38,.62,w)+vein*.15; m.f0=vec3(.05); m.sheen=.12; m.snow=.55; m.cav=1.-.5*cr; }
  else if(t==9){ // 碳纤维：2×2 斜纹，经纬两组纤维各朝一个方向反光，外面一层清漆
    vec2 q=u/.0032; vec2 i=floor(q), f=fract(q)-.5; float tw=mod(i.x-i.y,4.)<1.5?1.:0., k=sat(1.5-max(fu.x,fu.y)/.0021);
    float s1=nz(vec2(u.x*(tw>.5?14.:420.),u.y*(tw>.5?420.:14.)),.01).b; vec2 e=tw>.5?f.yx:f; m.tow=tw>.5?vec2(1.,0.):vec2(0.,1.); m.alb=mix(vec3(.018,.019,.021),vec3(.012,.013,.015)+vec3(.024)*tw*(.6+.8*s1),k)*(vC.r+vC.g+vC.b>.6?vC.rgb*2.4:vec3(1.));
    m.alb*=1.-.6*smoothstep(.36,.5,abs(e.x))*k; m.h=0.; m.rough=.34; m.metal=0.; m.f0=vec3(.10,.105,.115)*(1.+k*(tw-.5)*.9); m.coat=1.; m.snow=.35; }
  else if(t==10){ // 金属：拉丝纹、磨痕、磕碰
    vec2 q=max(u.x,u.y)>0.?u:p.zy; float a=nz(vec2(q.x*2.1+hash(vec2(floor(q.y*160.),2.)),q.y*160.),.02).b, w=nz3(p,n,.21,fp).b, b=nz3(p,n,.033,fp).a, sc=smoothstep(.022,.0,abs(nz(vec2(q.x*2.3+q.y*9.,q.y*7.-q.x*3.1),.01).b-.5))*smoothstep(.52,.64,w);
    m.h=(a-.5)*.00011+(b-.5)*.00006-sc*.00007; m.rough=clamp(m.rough+(a-.5)*.26+(w-.5)*.22+sc*.12,.08,.8); m.alb*=.86+.24*b-.14*smoothstep(.62,.75,w); m.tow=vec2(1.,0.); m.snow=.3; }
  else if(t==11){ // 板面：印花埋在清漆下面。每一档的料不一样：旧漆木板、缎面、碳布、拉丝钛板、碳布烫金
    float T=floor(vC.a*8.+.5), Bw=T>7.5?.27:.104, ed=min(u.y,1.-u.y)*Bw/.104; if(T>7.5) T-=8.; vec2 q=vec2(u.x*1.8,(u.y-.5)*Bw); float fq=max(fu.x*1.8,fu.y*Bw); vec3 a=m.alb; float Lm=dot(a,vec3(.3,.6,.1)), mx=max(a.r,max(a.g,a.b)), mn=min(a.r,min(a.g,a.b)), gl0=nz(q/.11,fq/.11).b;
    m.rough=.34; m.coat=.22; m.f0=vec3(.045); m.sheen=0.; m.cav=1.; m.tow=vec2(0.); m.h=0.;
    if(T==2.||T==4.){ float cb=smoothstep(.030,.012,Lm); vec2 g=q/.0034, i=floor(g), f=fract(g)-.5; float tw=mod(i.x-i.y,4.)<1.5?1.:0., k=sat(1.5-fq/.0022), s1=nz(vec2(q.x*(tw>.5?14.:420.),q.y*(tw>.5?420.:14.)),.01).b; vec2 e=tw>.5?f.yx:f;
      vec3 c=mix(vec3(.017,.018,.020),vec3(.010,.011,.013)+vec3(.030)*tw*(.5+.9*s1),k)*(1.-.55*smoothstep(.36,.5,abs(e.x))*k); a=mix(a,c,cb); m.f0=mix(m.f0,vec3(.11,.115,.125)*(1.+k*(tw-.5)*.9),cb); if(cb>.5) m.tow=tw>.5?vec2(1.,0.):vec2(0.,1.); m.rough=mix(.26,.34,cb);
      if(T==4.){ float fo=1.-cb; m.metal=fo*.8; m.rough=mix(m.rough,.22+.18*gl0,fo); a=mix(a,min(a*1.25,vec3(.95))*(.80+.4*nz(q/.021,fq/.021).b),fo); } }
    else if(T==3.){ float br=nz(vec2(q.x*1.9,q.y*330.),max(fu.x*3.4,fu.y*34.)).b, b2=nz(vec2(q.x*.7+.3,q.y*90.),max(fu.x*1.3,fu.y*9.)).a, me=1.-smoothstep(.10,.30,(mx-mn)/max(mx,1e-3)); me*=smoothstep(.10,.25,mx); m.metal=me*.45; m.f0=mix(m.f0,vec3(.55),me*.5); m.tow=vec2(me,0.); a=mix(a*(1.+.5*smoothstep(.62,.80,nz(q/.0062,fq/.0062).a)),mix(vec3(.55,.58,.62),vec3(.86,.88,.90),br*.6+b2*.4),me); m.rough=mix(.20,.27+.16*br,me); m.h+=(br-.5)*.00003*me; }
    else if(T==0.){ // 出租店的老板子：漆面发乌，边上磕掉的地方露出木芯
      float ch=nz(q/.047,fq/.047).b*.6+nz(q/.013,fq/.013).b*.4, c=smoothstep(.56,.60,ch+smoothstep(.12,.0,ed)*.13-.055), wd=nz(vec2(q.x*2.2,q.y*70.),max(fu.x*4.,fu.y*7.)).b; a=mix(a*(.80+.30*gl0),mix(vec3(.20,.115,.055),vec3(.36,.23,.12),wd),c); m.h-=c*.00045; m.rough=mix(.46,.72,c); m.coat=.45*(1.-c); }
    else { a*=.94+.12*nz(vec2(q.x*3.,q.y*160.),max(fu.x*5.4,fu.y*17.)).b; m.rough=.50; m.coat=.14; }
    m.h+=Lm*.00005;                                                                 // 印花比底漆高一线
    float sc=0.; for(int i=0;i<3;i++){ float g=(i==1?-1.:1.)*(.10+float(i)*.23)+vT.x*.11; vec2 d=vec2(cos(g),sin(g)); float x=dot(q,vec2(-d.y,d.x))*(i==0?170.:61.), id=floor(x), h=hash(vec2(id,float(i)*7.+vT.x*3.)), h2=hash(vec2(id*1.7,h*9.)); float w=sat(1.4-fq*260.)*step(i==0?.62:.80,h)*smoothstep(.54,.66,nz(vec2(id*.137,dot(q,d)*.75+h),.004).b); sc+=smoothstep(.07,.02,abs(fract(x)-.15-.7*h2))*w*(.4+.6*h2); }
    sc=sat(sc); a=mix(a,vec3(.34,.35,.37),sc*.30*(1.-m.metal)); m.rough+=sc*.22; m.h-=sc*.00006;
    a*=mix(.45,1.,smoothstep(.0,.030,ed));                                          // 倒角上的暗线
    // 雪：一撮一撮压在板头、边沿和脚前，有厚度；中间散着细雪粒
    vec2 qs=q+vT.x*vec2(.37,.11); float n1=nz(qs/.21,fq/.21).b, n2=nz(qs/.047+.3,fq/.047).b, gn=nz(qs/.0135,fq/.0135).b*.6+nz(qs/.0052,fq/.0052).b*.4, g3=nz(qs/.0021,fq/.0021).a;
    float fr=n1*.34+n2*.26+gn*.28+g3*.12, lim=.683-uSnowG*(.10+.10*smoothstep(.30,.02,ed)+.09*smoothstep(.09,.0,abs(u.x-.50))+.085*smoothstep(.80,.985,u.x)), s=smoothstep(lim,lim+.026,fr)*step(.02,uSnowG), dm=smoothstep(lim,lim+.12,fr);
    float g2=smoothstep(.65,.71,g3*.6+gn*.4+uSnowG*.02+(n2-.5)*.10)*sat(1.3-fq*420.)*step(.02,uSnowG); s=max(s,g2*.85);
    a=mix(a,vec3(.82,.86,.92)*(.90+.18*gn),s); m.h+=s*.0011+dm*.0050*step(.02,uSnowG)+(gn-.5)*.0012*s; m.metal*=1.-s; m.coat*=1.-s; m.rough=mix(m.rough,.88,s); m.f0=mix(m.f0,vec3(.03),s); if(s>.4) m.tow=vec2(0.); m.alb=a; m.snow=0.; }
  else if(t==12){ // 雪镜镀膜：反射随角度变色
    vec3 c=mix(vec3(.95,.38,.08),vec3(.10,.42,.95),smoothstep(.95,.35,nv)); c=mix(c,vec3(.55,.12,.75),smoothstep(.38,.12,nv)); m.alb=c*.03; m.f0=c*.62+.05; m.rough=.05; m.coat=1.; m.metal=0.; m.snow=.25; }
  else if(t==13){ if(m.metal>.5){ // 织带：人字纹
      vec2 q=u/vec2(.0024,.0017); float z=abs(fract(q.y*.25)-.5)*2., a=fract(q.x+z*2.), k=sat(1.4-max(fu.x/.0024,fu.y/.0017)); m.h=-abs(a-.5)*.0009*k; m.alb*=1.-.45*smoothstep(.25,.5,abs(a-.5))*k; m.metal=0.; m.rough=.78; m.sheen=.25; m.snow=.9; }
    else { // 发泡握把：细孔
      float a=nz3(p,n,.022,fp).b, b=nz3(p,n,.009,fp).a, o=smoothstep(.60,.72,a)*sat(1.3-fp*700.); m.h=-o*.0006+(b-.5)*.00018; m.alb*=1.-.5*o; m.rough=.88; m.f0=vec3(.03); m.snow=.4; } }
  else if(t==14){ // 毛线：一针一针的 V 字
    vec2 f=vec2(fract(u.x),fract(u.y)-.5); float k=sat(1.5-max(fu.x,fu.y)*1.6), y=fract(f.x+abs(f.y)*1.1), r=1.-pow(abs(abs(f.y)*2.-.5)*2.,2.), s=r*(1.-pow(abs(y-.5)*1.7,2.)); m.h=s*.0011*k; m.alb*=mix(.86,.42+.72*sat(s),k); m.cav=mix(.8,.5+.5*sat(s),k); m.rough=.95; m.f0=vec3(.02); m.sheen=.85; m.snow=.6; }
  else if(t==17) food(int(m.metal+.5),u,p,n,fu,fp,nv,m);
  else if(t==18){ // 写实的人：没有贴图坐标，u.x 是料子，顶点第四个颜色是烤好的遮蔽
    int k=int(u.x+.5); float a=nz3(p,n,.23,fp).b, b=nz3(p,n,.055,fp).b, c=nz3(p,n,.0145,fp).b, d=nz3(p,n,.0047,fp).a, fine=sat(1.35-fp*620.); m.metal=0.; m.cav=min(1.,.06+vC.a*1.12); m.f0=vec3(.04); m.rough=.7; m.snow=.4;
    if(k==0){ m.h=(a-.5)*.0052+(b-.5)*.0030+(c-.5)*.0007; m.alb*=(.95+.10*a)*(.98+.04*d); m.rough=.43+.07*b; m.sheen=.30; m.f0=vec3(.046); }                        // 羽绒外套的尼龙面
    else if(k==1){ float tw=abs(fract((p.x+p.y*1.1+p.z*.8)*420.)-.5)*2.*fine; m.h=(b-.5)*.0022+(c-.5)*.0007+tw*.00012; m.alb*=(.80+.36*a)*(1.-.20*tw); m.rough=.74; m.sheen=.22; }  // 斜纹布
    else if(k==2){ vec2 g=vec2(atan(p.x,p.z)*26.,p.y*230.); float st=abs(fract(g.x+abs(fract(g.y)-.5))-.5)*2., kn=mix(.5,st,fine); m.h=kn*.0011*fine+(b-.5)*.0016+(d-.5)*.0006; m.alb*=(.72+.42*kn)*(.88+.24*b); m.rough=.95; m.f0=vec3(.02); m.sheen=.75; m.cav*=.80+.20*kn; }  // 毛线
    else if(k==3){ float v=smoothstep(.055,.0,abs(c-.5))*fine; m.h=-v*.00020+(b-.5)*.0014; m.alb*=mix(1.15,.68,b)*(1.-.28*v); m.rough=mix(.36,.62,a); m.f0=vec3(.05); m.sheen=.10; }                 // 皮子
    else if(k==4){ m.h=(c-.5)*.0005; m.alb*=.85+.35*b; m.rough=.62+.16*b; }                                                                               // 橡胶底
    else if(k==5){ m.metal=1.; m.h=(c-.5)*.00010; m.rough=clamp(.28+.26*(b-.5)+.10*d,.12,.7); m.alb*=.80+.34*b; }                                               // 金属
    else if(k==6||k==7){ float g=nz(vec2((p.x+p.z)*(k==6?95.:210.),p.y*(k==6?3.2:9.)),.02).b, nd=k==7?smoothstep(.05,.0,abs(fract(p.y*5.3+a*.4)-.5)):0.; m.h=(g-.5)*.0005+nd*.0008; m.alb*=mix(vec3(.62,.56,.50),vec3(1.32,1.26,1.18),smoothstep(.3,.7,g))*(1.-.35*nd); m.rough=k==6?.58:.42; m.coat=k==7?.18:0.; }   // 木头、竹篾
    else if(k==14){ float g=nz(vec2((p.x+p.z)*3.2,p.y*95.),.02).b; m.h=(g-.5)*.0005; m.alb*=mix(vec3(.62,.56,.50),vec3(1.32,1.26,1.18),smoothstep(.3,.7,g)); m.rough=.60; }   // 木箱：木纹顺着板子横着走
    else if(k==8){ m.h=(c-.5)*.00012; m.rough=.36+.18*b; m.coat=.35; }                                                                                     // 塑料扣件
    else if(k==9){ m.h=-smoothstep(.60,.72,c)*.0005*fine; m.alb*=.90+.16*b; m.rough=.90; }                                                                // 泡沫垫
    else if(k==11){ float r=abs(fract((p.y+p.x*.6+p.z*.6)*150.)-.5)*2.; m.h=r*.0006*fine; m.alb*=(.72+.40*mix(.5,r,fine)); m.rough=.82; m.sheen=.25; }            // 绳子、织带
    else if(k==12){ vec3 q=mix(vec3(.95,.38,.08),vec3(.10,.42,.95),smoothstep(.95,.35,nv)); m.alb=q*.03; m.f0=q*.55+.05; m.rough=.05; m.coat=1.; }                  // 镜片
    else if(k==13){ float f=nz(vec2((p.x+p.z)*46.,p.y*11.),.03).a; m.h=(f-.5)*.0030; m.alb*=.60+.80*f; m.rough=.95; m.sheen=.55; }                              // 毛领
  }
  else if(t==15){ // 皮肤光滑；五官是贴在脸上的简单图形：椭圆眼、眉、嘴、胡子，会眨眼、看人、说话、笑
    float ey=vT.x, mo=vT.y, sm=vT.z, w=max(max(fu.x,fu.y)*.65,.00010), gz=1.; if(m.metal>.5){ float bt=fract(uTime*.23+dot(vT,vec3(3.1,7.7,5.3))); sm=m.rough; mo=m.metal-1.; ey=1.-smoothstep(.955,.965,bt)*smoothstep(1.,.985,bt); }
    if(ey>1.5){ ey-=2.; gz=0.; } m.metal=0.; m.rough=.46; m.f0=vec3(.030); m.sheen=.20; m.snow=0.;
    if(vC.a>.01){
      int F=int(vM.z+.5)*5; vec4 A=uFace[F],B=uFace[F+1],C=uFace[F+2],D=uFace[F+3],E=uFace[F+4]; float fr=smoothstep(.40,.56,vC.a), fb=smoothstep(.18,.30,vC.a), s=u.x>0.?1.:-1., ax=abs(u.x);
      float gog=smoothstep(.0,.016,.0360-abs(u.y-.0040))*smoothstep(.076,.050,ax); m.alb*=mix(vec3(1.),mix(vec3(.93,.85,.80),vec3(1.07,1.08,1.08),gog),E.z*fr);
      m.alb*=mix(vec3(1.),vec3(1.10,.66,.58),fr*E.x*.55*smoothstep(.0150,.0040,length(vec2((ax-.0470)*.85,u.y+.0240))));
      // 眼睛：白底、黑眼珠、一点高光，上沿一道粗线
      vec3 K=vec3(.012,.009,.010); float cx=ax-A.x, y=u.y-A.y-B.x*cx, op=sat(ey), hap=smoothstep(.70,.90,sm)*step(ey,.5), eh=A.w*max(op*(1.-.18*sm),.02), X=cx/A.z, Y=y/eh, k=min(A.z,eh), top=mix(1.,.30,B.y)*eh;
      float d=(pow(pow(abs(X),2.3)+pow(abs(Y),2.3),1./2.3)-1.)*k, dt=max(d,y-top), in1=smoothstep(w,-w,dt)*smoothstep(.10,.25,op)*fr; vec2 g=gz>.5?clamp(vE.xy/max(-vE.z,.15)*.55,-1.,1.):vec2(0.,-.9);
      vec2 go=vec2(g.x*max(A.z-B.z,0.)*.62,g.y*max(eh-B.z*.6,0.)*.45), ic=vec2(cx-s*go.x,y-go.y); vec3 e=mix(vec3(.80,.80,.79),K,smoothstep(w,-w,length(ic*vec2(1.,.90))-B.z)); e=mix(e,vec3(1.35),smoothstep(w,-w,length(vec2(u.x-s*A.x-go.x-B.z*.36,ic.y-B.z*.40))-B.z*.30));
      m.alb=mix(m.alb,e,in1); if(in1>.5){ m.rough=.12; m.coat=.7; m.sheen=0.; }
      float tk=.00115+.0005*B.w, ub=B.y>.02?mix(abs(d),abs(y-top),smoothstep(-.0006,.0006,-d)*step(eh*pow(max(0.,1.-pow(abs(X),2.3)),1./2.3),top)*0.+step(top,eh*pow(max(0.,1.-pow(min(abs(X),1.),2.3)),1./2.3))):abs(d);
      m.alb=mix(m.alb,K,smoothstep(tk+w,tk-w,ub)*smoothstep(-.0012,.0010,y+eh*.10)*smoothstep(.10,.25,op)*fr);
      float fl=length(vec2(cx-A.z*1.06,(y-eh*.30)-(cx-A.z*1.06)*.7)*vec2(.42,1.)); m.alb=mix(m.alb,K,B.w*smoothstep(.0012+w,.0012-w,fl)*step(.0,cx)*op*fr);
      float ar=abs(y-mix(-.0022+.0022*X*X,.0030-.0052*X*X,hap)); m.alb=mix(m.alb,K,smoothstep(.0012+w,.0012-w,ar)*smoothstep(1.02,.94,abs(X))*smoothstep(.25,.10,op)*fr);
      // 眉毛、嘴、胡子
      vec3 hc=hairC(D.x); float bx=(cx-.0010)/.0150, by=C.x+C.z*(cx-.0010)-C.w*(cx-.0010)*(cx-.0010)+.0020*sm, th=C.y*mix(1.,.45,sat(bx*.5+.5))*.5; m.alb=mix(m.alb,hc,smoothstep(th+w,th-w,abs(u.y-by)+max(0.,abs(bx)-1.)*.010)*smoothstep(1.10,1.02,abs(bx))*fr);
      float hw=D.z*(1.+.15*sm), mx=ax/hw, my=D.y+mix(-.0002,.0058,sm)*mx*mx-.0014*sm, mv=u.y-my, hh=.0150*mo*pow(max(0.,1.-mx*mx),.6);
      if(E.w>.5){ float ed=E.w<1.5?mix(D.y+.0125,-.0040,smoothstep(.012,.064,ax)*smoothstep(.012,.064,ax)):-1., hr=E.w<1.5?(nz(vec2(ax*7.+p.z*6.,u.y*2.6),max(fu.x*7.,.004)).b*.6+nz(vec2(ax*31.+p.z*27.,u.y*9.),max(fu.x*31.,.02)).a*.4-.5):0., k1=E.w<1.5?smoothstep(.0050,-.0050,u.y-ed+hr*.010)*smoothstep(-.0060,.0060,u.y-(D.y-.066)-(p.z+.022)*1.10+hr*.012)*smoothstep(.030,.014,p.z+hr*.01):0.; float mt=abs(u.y-(D.y+.0092-.0065*pow(ax/.0210,2.)))-.0044*(1.-.55*sat(ax/.0230)); k1=max(k1,smoothstep(w,-w,mt)*smoothstep(.0235,.0220,ax)*fr); if(E.w>2.5) k1=max(k1,smoothstep(w,-w,length(vec2(ax/.0125,(u.y-(D.y-.0215))/.0125))*.0125-.0125)*fr);
        float lp=smoothstep(w,-w,(length(vec2(ax/(hw*1.12),(mv+hh*.4+.0002)/(.0052+hh*.62)))-1.)*.0052); k1*=1.-lp*step(E.w,1.5); if(E.w>1.5) k1*=smoothstep(D.y-.0500,D.y-.0485,u.y); m.alb=mix(m.alb,(E.w<1.5?hc*1.7+vec3(.012,.008,.005):hc)*(.90+.35*nz(vec2(u.x*17.,u.y*4.),max(fu.x*17.,.02)).b+hr*1.3),k1); m.h+=hr*.0012*k1; m.rough=mix(m.rough,.75,k1); }
      if(B.w>.5) m.alb=mix(m.alb,vec3(.50,.13,.11),smoothstep(w,-w,(length(vec2(ax/(hw*.62),(mv+hh+.0008)/.0034))-1.)*.0034)*fr*.75);
      if(mo>.04){ float io=smoothstep(w,-w,mv)*smoothstep(-w,w,mv+hh)*step(ax,hw), v=-mv/max(hh,1e-4); vec3 c1=mix(vec3(.10,.016,.013),vec3(.55,.12,.10),smoothstep(w,-w,(length(vec2(ax/(hw*.62),(mv+.0150*mo)/(.0068*mo)))-1.)*.006)); c1=mix(c1,vec3(.80,.79,.76),step(v,.30)); m.alb=mix(m.alb,c1,io*fr); }
      m.alb=mix(m.alb,K*2.,smoothstep(D.w+w,D.w-w,length(vec2(max(0.,ax-hw),mv)))*fr);
      m.alb=mix(m.alb,vec3(.035,.018,.012),E.y*smoothstep(.0012+w,.0012-w,length(u-vec2(.0200,-.0385)))*fr);
    } }
  else if(t==16){ // 漆面硬壳：头盔、雪靴、气瓶
    float w=nz3(p,n,.09,fp).b, a=nz3(p,n,.017,fp).b, sc=smoothstep(.022,.0,abs(nz3(p.yzx*vec3(1.,.25,1.),n,.06,fp).b-.5))*smoothstep(.48,.62,w); m.h=(a-.5)*.00016-sc*.00016; m.rough=clamp(m.rough+(w-.5)*.16+sc*.25,.1,.9); m.alb=mix(m.alb,m.alb*1.25+.035,sc*.6); m.coat=.75*(1.-sc); m.f0=vec3(.045); m.snow=.6; }
}
void main(){ gX=dFdx(vL)*vT.x; gY=dFdy(vL)*vT.x;
  vec3 W=vRel+uCam; float dist=length(vRel); vec3 V=-vRel/max(dist,1e-3), N=normalize(vN); if(!gl_FrontFacing&&(vM.z>0.||vM.w>6.5)) N=-N;
  vec3 dP1=dFdx(vRel),dP2=dFdy(vRel),dL1=dFdx(vL),dL2=dFdy(vL); vec2 dU1=dFdx(vU),dU2=dFdy(vU);
  float type=floor(vM.w+.5), rough=vM.x, metal=vM.y; vec3 alb=vC.rgb; float em=vC.a, ice=0., snowy=0.; Mat m; m.h=0.; m.coat=0.; m.sheen=0.; m.cav=1.; m.snow=0.; m.tow=vec2(0.); m.f0=vec3(.04);
  gPl=0.; gSm=0.; gPp=0.; gTec=0.; if(type==7.&&metal>.5){ // 主角的羽绒服：顶点里存的是离两条拼缝和亮色线多远，颜色在这里按档位拼
    int k=int(metal-.5)*4; float fw=length(dL1)+length(dL2), w=max(fw*.6,.0003), a=vC.g, b=vC.b, t=vC.a, tw=max(abs(dFdx(t))+abs(dFdy(t)),.02)*.6, pa=smoothstep(-w,w,a), yo=smoothstep(-w,w,b), nr=(1.-pa)*sat(1.4-fw*60.); vec4 c1=uSuit[k+1],c2=uSuit[k+2],c3=uSuit[k+3];
    gPl=pa; gTec=1.; gPp=(1.-pa)*max(1.-smoothstep(1.-tw,1.+tw,abs(t)),c1.w*(1.-smoothstep(.20-tw,.20+tw,abs(t+1.95)))); gSm=max(nr*exp(-b*b*3.2e4),sat(1.4-fw*60.)*exp(-a*a*3.2e4));
    alb=mix(mix(mix(uSuit[k].rgb,c1.rgb,yo),c2.rgb,pa),c3.rgb,gPp)*vC.r; em=gPp*c3.w; metal=0.; } else em=max(em,0.);
  if(type>6.5){ if(type==11.){ vec2 k=vC.a>.95?vec2(.5,.5):vec2(.333333,.166667); alb*=textureGrad(uAtlas,vec2(vU.x,k.x+clamp(vU.y,.03,.97)*k.y),dU1*vec2(1.,k.y)*.8,dU2*vec2(1.,k.y)*.8).rgb; } if(type==7.||type==14.) alb*=vT; if(type==18.) alb*=mix(vec3(1.),vT,vU.y);
    vec3 on=cross(dL1,dL2); on/=max(length(on),1e-12); m.alb=alb; m.rough=rough; m.metal=metal; gear(int(type),vU,vL,on,abs(dU1)+abs(dU2),length(dL1)+length(dL2),max(dot(N,V),.03),m); alb=m.alb; rough=m.rough; metal=m.metal; if(type==11.||type==15.||type==18.) em=0.; }
  float h1=dFdx(m.h),h2=dFdy(m.h); vec3 N0=N; if(type>6.5){ vec3 r1=cross(dP2,N),r2=cross(N,dP1); float det=dot(dP1,r1); N=normalize(abs(det)*N-sign(det)*(h1*r1+h2*r2)); }
  if(type==1.||type==5.) alb*=texture(uAtlas,vU).rgb;
  if(type==2.||type==5.) alb*=vT;
  vec4 A,B; stat(W.xz,A,B); float sh=A.a;
  float spire=0.;
  if(type==3.||type==4.){
    vec3 Nf=normalize(cross(dFdx(vRel),dFdy(vRel))); if(dot(Nf,N)<0.) Nf=-Nf; N=normalize(mix(N,Nf,.55)); vec3 G=N;   // 一半用断面本身的朝向，棱角才利落
    vec2 q=abs(N.y)>.6?W.xz:vec2(W.x+W.z,W.y*1.3); vec4 d2=texture(uNoise,q/3.1),d3=texture(uNoise,q/.83),d1=texture(uNoise,W.xz/151.);
    if(type==3.){ N=normalize(N+vec3(d2.r+d3.r*.7,(d2.a-.5)*.5,d2.g+d3.g*.7)*.75); alb=rockColor(W,d1,d2,d3.b); rough=.85; }
    else { spire=step(.9,rough); vec3 id; float cl; m.cav=mix(.34,1.,smoothstep(.0,.85,vC.g)); em=0.;
      if(spire<.5){ glacier(vL*vT.x+vT.y*40.,G,V,dist,.25+.55*smoothstep(.35,.6,texture(uNoise,vL.xz*.21+vL.y*.13+vT.y).a),alb,cl,id); N=normalize(N+id*.5); ice=cl; rough=mix(.75,.16,cl); alb=mix(alb,vec3(.62,.69,.74),.30); }
      else { tower(vL*vT.x+vT.y*40.,G,vL.y*vT.x,vC.g,dist,alb,cl,id); N=normalize(N+id*.55); ice=cl*.35; rough=mix(.80,.30,cl); } }
    float cap=smoothstep(.56,.74,G.y+(d2.b-.5)*.40); alb=mix(alb,vec3(.86,.89,.94)*(.93+.14*(d3.a-.5)),cap); snowy=cap; ice*=1.-cap; if(cap>.5) rough=.8;
  }
  if(type==6.){ // 毛皮：顺着毛的明暗，斑点按顶点色来
    vec4 f=texture(uNoise,vec2(vL.x*3.1+vL.z*1.7,vL.y*.9+vL.z*.8)*2.2); alb*=.72+.62*f.a; N=normalize(N+vec3(f.r,f.g*.4,f.g)*.35); rough=.9; }
  if(uBody<.5) sh*=moonShadow(vRel,N); if(uRoom.a>0.) sh*=1.-mix(.9,1.,smoothstep(2.6,1.9,dist))*smoothstep(9.,5.,dist);
  float mn=dot(N,uMoonDir), wrap=type==4.?mix(.22,.12,snowy):(snowy>.5?.12:(type==6.?.30:(type==15.?.42:(type==7.?.22:(type==14.?.28:(type==17.?.34:(type==18.?.24:.05))))))), nv=max(dot(N,V),.03);
  if(type>6.5&&uBody>.5&&uSnowG>.0&&type!=11.){ vec4 q=nz3(vL,abs(N0),.055,length(dL1)+length(dL2)); float s=smoothstep(.70,.80,q.b*.6+q.a*.4+uSnowG*.20*m.snow*smoothstep(-.1,.8,N0.y)-.02); alb=mix(alb,vec3(.80,.84,.90),s); rough=mix(rough,.85,s); metal*=1.-s; m.coat*=1.-s; m.f0=mix(m.f0,vec3(.03),s); }
  vec3 F0=mix(type>6.5?m.f0:vec3(.04),alb,metal), dif=alb*(1.-metal)*m.cav;
  vec3 col=dif*uMoonCol*sat((mn+wrap)/(1.+wrap))*sh*(1.-uRoom.a)+dif*mix(ambient(N)*mix(1.,B.b,.6),uRoom.rgb*(.62+.38*N.y)*1.5,uRoom.a)+dif*alpenglow(W,N);
  if(type==4.){ // 冰里全是气泡，月光进去散开，背光的一面也发亮；越薄越亮，厚处发蓝
    float t=pow(sat(-dot(V,uMoonDir)*.5+.5),2.), th=max(vC.r,.03)*vT.x, k=(1.-snowy)*(.45+.55*sh);
    col+=uMoonCol*(alb*vec3(.80,.95,1.)*(.10+.34*exp(-th*.42))*sat(.75-mn*.75)+vec3(.30,.42,.48)*exp(-th*2.2)*(.06+.60*t)+vec3(.040,.095,.122)*exp(-th*.55)*(.3+t)+vec3(.014,.034,.045)*(1.-vC.g))*k; }
  float gl=exp2(mix(10.,2.,rough)); vec3 Hm=normalize(V+uMoonDir); col+=F0*uMoonCol*sh*pow(max(dot(N,Hm),0.),gl)*(gl*.05+.3)*step(0.,mn);
  vec3 fr=F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.); vec3 R=reflect(-V,N); vec3 env=skyAt(vec3(R.x,abs(R.y),R.z),rough*6.5)+uDay*vec3(.25,.24,.26); if(R.y<0.) env=mix(env,uMoonCol*.30*sh+.03,sat(-R.y*2.)*.8); if(uRoom.a>0.) env=min(env,vec3(.07)); env=mix(env,uRoom.rgb*(.25+.75*sat(R.y*.7+.5))*(1.+2.2*pow(sat(R.y),6.)),uRoom.a); float pool=0.; if(type>6.5){ // 雪地像一块大反光板：头灯照亮的那一摊会映在金属、漆面和镜片上
      vec3 q=R; pool=uLamp.x*(uBody>.5?1.:.35)*smoothstep(.12,-.22,R.y)*pow(sat(dot(normalize(R*vec3(1.,.35,1.)+vec3(0.,-.10,0.)),normalize(uLampDir*vec3(1.,.4,1.)+vec3(0.,-.14,0.)))),mix(14.,2.,rough)); env=env*m.cav+vec3(.95,.97,1.)*pool*.30; dif*=1.; col+=dif*vec3(.95,.97,1.)*uLamp.x*.040*sat(.55-N.y*.6)*(uBody>.5?1.:.4); }
    col+=env*fr*(type==3.?.2:(type==6.?.25:(type==14.||type==15.?.35:1.)));
    if(m.sheen>0.) col+=(ambient(N)*.6+uMoonCol*sh*.35+uLamp.x*.012)*m.sheen*pow(1.-nv,3.)*(alb*2.2+.04)*m.cav;
    if(m.coat>0.){ float fc=.04+.96*pow(1.-max(dot(N0,V),.03),5.); vec3 Rc=reflect(-V,N0); vec3 ec=skyAt(vec3(Rc.x,abs(Rc.y),Rc.z),.6); if(uRoom.a>0.) ec=min(ec,vec3(.07)); ec=mix(ec,uRoom.rgb*(.3+.7*sat(Rc.y)),uRoom.a); if(Rc.y<0.) ec=mix(ec,uMoonCol*.30*sh+.02+vec3(.95,.97,1.)*uLamp.x*.34*pow(sat(dot(normalize(vec3(Rc.x,Rc.y*.3,Rc.z)),normalize(uLampDir*vec3(1.,.3,1.)))),18.),sat(-Rc.y*3.)); col=col*(1.-fc*m.coat)+ec*fc*m.coat+uMoonCol*sh*pow(max(dot(N0,Hm),0.),900.)*18.*m.coat*step(0.,mn); }
    if(m.tow.x+m.tow.y>0.){ vec3 a=cross(dP2,N0),b=cross(N0,dP1); vec3 T=normalize((a*dU1.x+b*dU2.x)*m.tow.x+(a*dU1.y+b*dU2.y)*m.tow.y+1e-9); float th=dot(T,Hm), k=pow(max(1.-th*th,0.),type==9.?90.:28.); col+=uMoonCol*sh*k*(type==9.?vec3(.55,.58,.62):F0*.9)*sat(mn*2.+.2)*.8; }
  vec3 L; vec3 lp=lampAt(vRel,L); if(uBody>.5) lp*=.42; float nl=sat((dot(N,L)+wrap)/(1.+wrap));
  vec3 Hl=normalize(V+L); if(type==17.) col+=alb*points(vRel,-N,.75)*.22; if(type==15.) col+=alb*lp*vec3(.26,.11,.07)*sat(.45-abs(dot(N,L)))*.7;   // 皮肤明暗交界处透一点红
  col+=dif*lp*(nl*.95+.03)+F0*lp*pow(max(dot(N,Hl),0.),gl)*(gl*.05+.3); if(m.coat>0.) col+=lp*pow(max(dot(N0,Hl),0.),1400.)*26.*m.coat; if(type==9.||type==10.){ vec3 a=cross(dP2,N0),b=cross(N0,dP1); vec3 T=normalize((a*dU1.x+b*dU2.x)*m.tow.x+(a*dU1.y+b*dU2.y)*m.tow.y+1e-9); float th=dot(T,Hl); col+=lp*pow(max(1.-th*th,0.),type==9.?90.:26.)*nl*(type==9.?vec3(.10):F0*.30); }
  if(ice>0.){ // 光从背后透过薄的地方
    float th=pow(sat(dot(-V,normalize(uMoonDir-N*.35))),3.); col+=ice*(uMoonCol*A.a*vec3(.05,.12,.145)*(.10+th*1.1)+lp*vec3(.012,.042,.052)); }
  if(snowy>0.&&dist<90.) col+=snowy*(glint(vRel.xz+W.y*.7,N,Hm,dist)*sh*uMoonCol*6.+glint(vRel.xz,N,normalize(V+L),dist)*lp*4.);
  vec3 pt=points(vRel,N,type==15.?.5:.3); if(type==15.) pt=mix(vec3(dot(pt,vec3(.36,.50,.14)))*vec3(1.06,1.,.93),pt,.26); col+=dif*pt; if(rough<.5||m.coat>0.) { vec3 pl=points(vRel,normalize(N+V*.6),0.); col+=F0*pl*2.*(1.-rough)+pl*m.coat*.06; } if(m.sheen>0.) col+=points(vRel,normalize(N-V*.5),.6)*m.sheen*alb*pow(1.-nv,2.)*.8;
  if(em>0.){ // 灯、反光带、亮着灯的帐篷
    vec3 e=type==5.&&vT.b<2.?alb*vec3(1.,.78,.50)*2.1:alb*4.2;
    if(type==5.) e*=vK*(.35+.9*sat(1.-vL.y*.55)); else if(em<.7) e=alb*lampCone(vRel)*uLamp.x*6.*smoothstep(220.,10.,dist);  // 反光材料、动物的眼睛：只有被头灯照到才亮
    else e*=vK==0.?1.:vK;
    col+=e*em; }
  if(uGhost>0.){ float f=pow(1.-nv,1.6),k=min(uGhost,1.), w=nz(vec2(vL.x*.9+vL.z*.7,vL.y*.55-uTime*.22),.02).b, e=(.17+f*.95)*(.66+.9*smoothstep(.40,.68,w)); col=mix(vT,vec3(1.),f*f*.45)*(.26+f*1.8); o=vec4(col*sat(e),sat(e)*.55)*k; return; }
  o=vec4(uBody>.5?col:applyFog(col,vRel),1.-uBody);
}`;
  // ---------- 天空 ----------
  S.fullVS = HEAD + `out vec2 vP; void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; vP=p; gl_Position=vec4(p,1.,1.);}`;
  const SKYFN = `
uniform sampler2D uNoise; uniform vec3 uGalN,uGalC;
float n3(vec3 p){ vec3 a=abs(normalize(p)); float s=0.; s+=texture(uNoise,p.xy*.5).b*a.z*a.z+texture(uNoise,p.yz*.5+.3).b*a.x*a.x+texture(uNoise,p.zx*.5+.6).b*a.y*a.y; return s; }
float fb(vec3 p){return n3(p*.8)*.5+n3(p*1.9)*.27+n3(p*4.3)*.15+n3(p*9.7)*.08;}
uniform vec3 uNeb[4]; float neb(vec3 d,vec3 c,float s){return exp(-(1.-dot(d,c))/s);}
vec3 milky(vec3 d){
  vec3 e=cross(uGalN,uGalC); float b=asin(clamp(dot(d,uGalN),-1.,1.)), l=atan(dot(d,e),dot(d,uGalC)), al=abs(l);
  // 坐标扭一扭，星云才不会顺着大圆走
  vec3 w=vec3(fb(d*1.1+3.1),fb(d*1.1+7.7),fb(d*1.1+1.3))-.5; vec3 q=d+w*.10;
  float n1=fb(q*.9),n2=fb(q*2.1+5.),n3_=fb(q*4.6+2.),bb=b+(n1-.5)*.075;
  float h=mix(.165,.085,smoothstep(.0,1.5,al)); float band=exp(-abs(bb)/h)*(1.-exp(-abs(bb)/.02)*.15);
  float along=.30+.95*exp(-al*al/1.1)+.26*exp(-pow((l-1.35)/.42,2.));                    // 银心最亮，天鹅座次之
  float cloud=pow(sat(n2*1.15-.05),2.)*1.6+pow(sat(n3_*1.25-.12),3.)*1.1;
  float bulge=exp(-(l*l/.060+bb*bb/.021));
  // 大裂缝：一条带分叉的暗尘带，从银心一直拖到天鹅座
  float rift=exp(-pow((b-.010-.030*sin(l*2.2+.6)+(n1-.5)*.16)/.060,2.))*(.35+.65*smoothstep(-1.1,-.1,l))*smoothstep(2.4,1.2,l);
  float fil=pow(1.-abs(fb(q*2.9+11.)*2.-1.),5.)*exp(-pow(b/.17,2.));
  float dust=rift*(1.1+2.6*smoothstep(.40,.62,n2*.55+n3_*.45))+fil*1.5*smoothstep(1.9,.2,al);
  vec3 col=mix(vec3(.74,.84,1.04),vec3(1.00,.90,.76),exp(-al*al/.55)*exp(-abs(b)/.16))*band*along*(.20+cloud*1.15)*.040;
  col+=vec3(1.05,.86,.66)*bulge*(.40+cloud)*.056;
  float fine=pow(sat(fb(q*9.7+4.)*1.5-.25),2.); col*=.62+1.1*fine;                               // 一粒粒聚起来的星云团
  col*=exp(-dust*vec3(1.30,1.52,1.80));
  // 几团有名的星云：礁湖、鹰、北美、心宿二附近
  col+=vec3(.90,.30,.42)*(.014*neb(d,uNeb[0],.0007)+.008*neb(d,uNeb[1],.0004)+.009*neb(d,uNeb[2],.0013)*(.4+n3_))+vec3(.70,.52,.36)*.006*neb(d,uNeb[3],.0025)*(.3+n2);
  return max(col,0.);
}`;
  S.bakeFS = HEAD + COMMON + SKYFN + `
in vec2 vP; out vec4 o; uniform mat3 uFace;
void main(){ o=vec4(milky(normalize(uFace*vec3(vP,1.))),1.); }`;
  S.skyFS = HEAD + COMMON + `
in vec2 vP; out vec4 o; uniform samplerCube uSky; uniform sampler2D uNoise; uniform mat3 uRay; uniform vec2 uTan; uniform float uMoonSize,uHalo,uMilk; uniform vec3 uMoonT; uniform vec2 uJT; uniform vec4 uEcl; // 月亮在画面上的位置和余弦；地影的偏移、半径、深度
float ring(float a,float r,float w){return exp(-pow((a-r)/w,2.));}
void main(){ vec2 rp=vP*uTan-uJT; vec3 d=normalize(uRay*vec3(rp,-1.)); float h=max(d.y,0.),mm=max(dot(d,uMoonDir),0.); vec3 c=atmos(d);
  vec3 mk=texture(uSky,d).rgb; mk*=1.+(texture(uNoise,d.xz*3.1+d.y*1.7).a-.5)*1.3+(texture(uNoise,d.zx*7.7-d.y*3.9).b-.5)*.9; c+=mk*uMilk*smoothstep(-.01,.30,d.y)*(1.-.80*pow(mm,3.)*sat(uMoonCol.g*6.))*(1.-sat(uDawn*1.9+uBolt));
  // 极淡的高云，被月亮照出边
  vec2 q0=d.xz/(h+.16); float ci=smoothstep(.56,.86,texture(uNoise,q0*vec2(.055,.16)+.2).b*.6+texture(uNoise,q0*vec2(.17,.42)).a*.42)*smoothstep(.04,.3,d.y); c+=uMoonCol*ci*(.010+.12*pow(mm,8.))+uDawn*uDawn*ci*vec3(.10,.075,.085);
  float dm=dot(d,uMoonDir); float up=1.-uCover*.96;
  if(uDay<.99&&uMoonCol.g>.01){
    vec2 m=(rp-uMoonT.xy)*uMoonT.z/uMoonSize; float r=length(m);
    if(uMoonT.z>.05&&r<1.3){ float k=smoothstep(1.,.965,r); vec3 n=vec3(m,sqrt(max(0.,1.-r*r)));
      float ma=texture(uNoise,m*.13+.37).b*.62+texture(uNoise,m*.31+.1).b*.38, cr=texture(uNoise,m*.9).a; float maria=smoothstep(.43,.62,ma);
      float lit=sat(dot(n,normalize(vec3(-.30,.10,.90)))*1.5+.1); vec3 mc=vec3(1.,.97,.91)*(1.15*lit)*mix(1.,.46,maria)*(.84+.32*cr);
      if(uEcl.w>0.){ float s=smoothstep(uEcl.z+.16,uEcl.z-.16,length(m-uEcl.xy)); mc=mix(mc,vec3(.42,.105,.030)*mix(1.,.55,maria)*(.55+.45*smoothstep(uEcl.z*.1,uEcl.z,length(m-uEcl.xy))),s*uEcl.w); }
      c=mix(c,mc,k*up*(1.-uDay)); }
    float a=acos(clamp(dm,-1.,1.)); vec3 hc=mix(vec3(1.15,.86,.72),vec3(.80,.95,1.15),smoothstep(.375,.405,a));
    c+=uMoonCol*up*(1.-uDawn)*(.016*(1.+uHalo*2.6)*ring(a,.384,.016)*hc+.005*smoothstep(.36,.9,a)*exp(-(a-.36)*4.));   // 22° 月晕
    if(uHalo>0.){ // 空气里全是冰晶：幻月、光柱、上切弧
      float dy=d.y-uMoonDir.y; vec2 md=normalize(uMoonDir.xz); vec2 dd=normalize(d.xz+1e-5); float az=acos(clamp(dot(md,dd),-1.,1.));
      c+=uMoonCol*uHalo*up*(.13*exp(-pow(dy/.020,2.))*(exp(-pow((az-.40)/.022,2.))+.35*exp(-max(az-.40,0.)*14.)*step(.40,az))*hc+.012*exp(-pow(dy/.012,2.))+.05*exp(-pow(az/.012,2.))*exp(-abs(dy)*7.)+.05*ring(a,.384+az*az*.55,.02)*step(0.,dy)*exp(-az*4.));
    }
    c+=uMoonCol*up*.05*exp(-a*13.);
  }
  if(uCover>0.) c=mix(c,(fogCol(d)*(1.+uMist.w*uCover)+uMoonCol*.014*uMist.w*uCover)*(.75+.5*texture(uNoise,d.xz/(abs(d.y)+.35)*.09+uTime*.004).b),uCover);
  c=applyFog(c,d*160000.); o=vec4(c,1.); }`;
  S.starVS = HEAD + COMMON + `
layout(location=0) in vec4 aS; layout(location=1) in vec3 aC; uniform mat4 uVP; uniform float uPx; out vec3 vC; out float vB;
void main(){ vec3 d=aS.xyz; float h=d.y; float tw=1.+.42*sin(uTime*(3.+fract(aS.w*7.3)*7.)+aS.w*91.)*smoothstep(.55,.03,h);
  float b=aS.w*smoothstep(-.01,.22,h)*tw*(1.-.8*pow(max(dot(d,uMoonDir),0.),12.)*sat(uMoonCol.g*8.))*(1.-smoothstep(.15,.95,uDawn*(aS.w>5.?.6:1.)))*(1.-uCover); vC=aC; vB=b;
  gl_Position=uVP*vec4(d*9.,1.); gl_Position.z=gl_Position.w*.9999999; gl_PointSize=(1.55+min(4.2,sqrt(max(b,0.))*1.9))*uPx; if(b<.02) gl_Position=vec4(2.,2.,2.,1.); }`;
  S.starFS = HEAD + `in vec3 vC; in float vB; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); float a=exp(-r*5.5)+.22*exp(-abs(p.x)*13.)*exp(-abs(p.y)*2.6)*step(1.2,vB)+.22*exp(-abs(p.y)*13.)*exp(-abs(p.x)*2.6)*step(1.2,vB); o=vec4(vC*vB*a,0.); }`;
  // ---------- 云海 ----------
  S.cloudVS = HEAD + COMMON + `
layout(location=0) in vec2 aP; uniform mat4 uVP; uniform sampler2D uNoise; uniform float uCloud; out vec3 vRel; out float vH;
float bl(float a){return abs(a*2.-1.);}
float top(vec2 w){ vec2 t=vec2(uTime*2.2,uTime*.7); float a=textureLod(uNoise,(w+t)/52000.,0.).b,b=textureLod(uNoise,(w+t)/19000.,1.).b,c=textureLod(uNoise,(w+t*1.6)/7300.,2.).a; return (a-.5)*900.+bl(b)*560.+bl(c)*170.-190.; }
void main(){ vec2 r=vec2(cos(aP.x),sin(aP.x))*aP.y; vec2 w=r+uCam.xz; float h=top(w)*smoothstep(150000.,60000.,aP.y); vH=h; vRel=vec3(r.x,uCloud+h-uCam.y-curve(r),r.y); gl_Position=ld(uVP*vec4(vRel,1.)); }`;
  S.cloudFS = HEAD + COMMON + LIGHT + `
in vec3 vRel; in float vH; out vec4 o; uniform float uCloud; uniform vec4 uFlash;
void main(){ vec3 W=vRel+uCam; float dist=length(vRel); vec3 V=-vRel/dist; vec2 t=vec2(uTime*2.2,uTime*.7);
  float edge=max(abs(W.x),abs(W.z)), out_=smoothstep(43000.,47000.,edge); vec4 A=vec4(0.,0.,0.,1.),B; if(out_<1.) stat(W.xz,A,B); A.a=mix(A.a,1.,out_);
  // 圆顶的坡度：|2n-1| 的导数带着符号
  vec4 a=texture(uNoise,(W.xz+t)/52000.),b=texture(uNoise,(W.xz+t)/19000.),c=texture(uNoise,(W.xz+t*1.6)/7300.),e=texture(uNoise,(W.xz+t*2.4)/2300.),k=texture(uNoise,(W.xz+t*4.)/610.);
  float f1=smoothstep(60000.,16000.,dist),f2=smoothstep(22000.,4000.,dist),f3=smoothstep(6000.,700.,dist); float eb=abs(e.b*2.-1.),kb=abs(k.b*2.-1.);
  vec3 N=normalize(vec3(a.r*.30+b.r*sign(b.b-.5)*.62+c.r*.34*f1+e.r*sign(e.b-.5)*.42*f2+k.r*sign(k.b-.5)*.36*f3,1.,a.g*.30+b.g*sign(b.b-.5)*.62+c.g*.34*f1+e.g*sign(e.b-.5)*.42*f2+k.g*sign(k.b-.5)*.36*f3));
  float puff=(eb-.3)*150.*f2+(kb-.3)*60.*f3; float th=mix(W.y+curve(vRel.xz)+puff-A.b,900.,out_); float al=smoothstep(-20.,260.,th)*smoothstep(4.,60.,dist); if(al<.004) discard;
  float hv=smoothstep(-260.,520.,(a.b-.5)*900.+abs(b.b*2.-1.)*560.-190.+puff*1.3), d=dot(N,uMoonDir), sh=mix(.22,1.,A.a);
  // 云不是雪：光在里面散开，边缘软，暗处仍透蓝，朝着月亮那边发亮
  float pw=pow(sat(dot(-V,uMoonDir)),4.); vec3 col=uMoonCol*sh*(sat(d*.62+.36)*.58*mix(.16,1.,hv)+pw*.34*hv+.012)+ambient(vec3(0.,1.,0.))*mix(.40,1.30,hv);
  vec2 q=W.xz-uFlash.xy; col+=vec3(.62,.70,1.)*uFlash.z*exp(-dot(q,q)/(uFlash.w*uFlash.w))*(.3+eb*1.6)*3.;   // 远处云里的闪电
  o=vec4(applyFog(col,vRel)*al,al); }`;
  // ---------- 飘雪 ----------
  // 三层：身边几米的大片（失焦、虚）、十来米的（清楚）、远处细碎的。一片雪固定在世界里的一个格子上，转头时不跟着画面走
  const AIR = `
uniform mat4 uVP; uniform vec3 uVel,uSnowW,uSnowP; uniform vec4 uPop; uniform float uShut,uAsp,uTan,uPy,uStat; // uPop: 格子边长, 半径, 种子, 失焦
// 阵风和涡流：离得近的雪片一起拐弯。波长是格子的整数分之一，跨格子也接得上
vec3 eddy(vec3 q,vec3 W,out vec3 v){ float k=6.2832/uPop.x,s=length(W),a=min(.22+s*.10,1.25),b=min(.07+s*.028,.34); vec3 o=vec3(0.); v=vec3(0.);
  vec3 n1=vec3(0.,1.,1.)*k,n2=vec3(1.,0.,-1.)*k,n3=vec3(1.,1.,0.)*k; float p1=dot(n1,q)+uTime*1.1,p2=dot(n2,q)+uTime*1.43+2.,p3=dot(n3,q)+uTime*.87+4.;
  o+=a*vec3(sin(p1),.6*sin(p2),sin(p3)); v+=a*vec3(cos(p1)*(1.1+dot(n1,W)),.6*cos(p2)*(1.43+dot(n2,W)),cos(p3)*(.87+dot(n3,W)));
  n1=vec3(2.,3.,-1.)*k; n2=vec3(-3.,1.,2.)*k; n3=vec3(1.,-2.,3.)*k; p1=dot(n1,q)-uTime*2.7; p2=dot(n2,q)+uTime*3.1+1.; p3=dot(n3,q)-uTime*2.3+5.;
  o+=b*vec3(sin(p1),.7*sin(p2),sin(p3)); v+=b*vec3(cos(p1)*(dot(n1,W)-2.7),.7*cos(p2)*(3.1+dot(n2,W)),cos(p3)*(dot(n3,W)-2.3)); return o; }
float clear1(vec3 p){ return clamp((applyFog(vec3(1.),p)-applyFog(vec3(0.),p)).r,0.,1.); }
vec3 cell(vec3 b0,vec3 W,vec3 D,out vec3 v){ float B=uPop.x; vec3 q=mod(b0+D,B); q+=eddy(q,W,v); v+=W; return mod(q-uCam-uFwd*B*.30,B)-B*.5+uFwd*B*.30; }
`;
  S.snowVS = HEAD + COMMON + LIGHT + AIR.replace('uniform mat4 uVP;', 'uniform mat4 uVP; uniform vec3 uFwd;') + `
uniform float uFlake; out vec2 vP; out vec4 vC; flat out vec3 vS;
void main(){ float id=float(gl_InstanceID)+uPop.z; vec2 h=hash2(vec2(id,3.1)),k=hash2(vec2(id*1.7,9.2)),e=hash2(vec2(id*.73,17.4)); vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  vec3 v, p=cell(vec3(h,k.x)*uPop.x,uSnowW*vec3(.88+.24*k.y,.55+1.1*e.x,.88+.24*k.y),uSnowP*vec3(.88+.24*k.y,.55+1.1*e.x,.88+.24*k.y),v); float d=length(p); vec3 r=v-uVel;
  // 离开眼睛一米多才算进镜头；太近的雪片掠得太快，看不见
  vec4 A=uVP*vec4(p-r*uShut*.5,1.),B=uVP*vec4(p+r*uShut*.5,1.),Q=uVP*vec4(p,1.); vec2 as=vec2(uAsp,1.),sa=A.xy/max(A.w,.05)*as,sb=B.xy/max(B.w,.05)*as,dir=sb-sa; float L=min(length(dir),1.2); dir=L>1e-5?normalize(dir):vec2(1.,0.);
  float r0=uPop.y*uFlake*exp((e.y+h.x-1.)*1.25), df=uPop.w*abs(1.-min(d,7.)/7.), R=sqrt(r0*r0+df*df), px=d*uPy, Rm=max(R,px*.80), g=max(Q.w,.05)*uTan, n=Rm/g, hl=L*.5/n;
  // 光照在这一片上的总量不变：越虚、拖得越长，就越淡
  float w=pow(r0/Rm,1.55)/(1.+hl*.80), tw=.50+.45*abs(sin(uTime*(2.+5.*e.x)+id))+1.5*pow(abs(sin(uTime*(1.3+3.*k.y)+id*2.3)),22.);
  vec3 l,lp=min(lampAt(p,l),vec3(5.)); vec3 col=lp*2.3+uMoonCol*.30*uStat*(1.+2.*pow(sat(dot(p/d,uMoonDir)),6.))+ambient(vec3(0.,1.,0.))*1.2+points(p,vec3(0.,1.,0.),1.)*.8+uBolt*vec3(.3,.35,.5);
  float f=smoothstep(uPop.x*.78,uPop.x*.46,d)*smoothstep(.30,1.15,d)*clear1(p); vec3 cc=col*w*tw*f; cc/=1.+max(cc.r,max(cc.g,cc.b))*.55; vC=vec4(cc,1.); float px2=Rm/px; vS=vec3(hl,id,smoothstep(1.4,4.,px2)*(1.-smoothstep(0.,1.,df/max(r0,1e-5)*.5)));
  float m=1.75; vP=vec2(c.x*(hl+m),c.y*m); vec2 o=(sa+sb)*.5+dir*c.x*(L*.5+n*m)+vec2(-dir.y,dir.x)*c.y*n*m; Q.xy=o/as*Q.w; if(A.w<.16||B.w<.16||f<.002) Q=vec4(2.,2.,2.,1.); gl_Position=ld(Q); }`;
  S.snowFS = HEAD + `in vec2 vP; in vec4 vC; flat in vec3 vS; out vec4 o; void main(){ vec2 q=vec2(sign(vP.x)*max(abs(vP.x)-vS.x,0.),vP.y); float d=dot(q,q);
  // 大片的边不圆：几粒冰晶粘成一团。拖成线的两头渐渐收细
  if(vS.z>0.){ float a=atan(q.y,q.x); d*=1.+vS.z*(.13*sin(a*2.+vS.y)+.10*sin(a*5.+vS.y*2.7)+.08*sin(a*7.-vS.y*1.3)+.05*sin(a*11.+vS.y*3.1)); }
  float t=vS.x>.2?min(abs(vP.x)/(vS.x+1.2),1.):0., fade=mix(1.,(1.-t*t)*(1.-t*t),smoothstep(.2,1.6,vS.x)); o=vec4(vC.rgb*exp(-d*(1.5+2.2*t*t))*fade,0.); }`;
  // ---------- 空中的雪雾：细得数不出来的雪，一股一股地翻，头灯照进去才显出光束 ----------
  S.hazeVS = HEAD + COMMON + LIGHT + AIR.replace('uniform mat4 uVP;', 'uniform mat4 uVP; uniform vec3 uFwd;') + `
uniform vec3 uRight,uUp; out vec2 vP; out vec4 vC; flat out vec4 vS;
void main(){ float id=float(gl_InstanceID)+uPop.z; vec2 h=hash2(vec2(id,3.1)),k=hash2(vec2(id*1.7,9.2)),e=hash2(vec2(id*.73,17.4)); vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 v,p=cell(vec3(h,k.x)*uPop.x,uSnowW*vec3(1.,.45,1.),uSnowP*vec3(1.,.45,1.),v); float d=length(p); vec3 r=v-uVel*.25; vec2 a=vec2(dot(r,uRight),dot(r,uUp)); a=length(a)>.2?normalize(a):vec2(1.,0.);
  float s=uPop.y*(.6+.9*e.x), st=1.+.9*sat(length(r)*.07); vec2 q=a*c.x*s*st+vec2(-a.y,a.x)*c.y*s/sqrt(st); vec3 w=p+uRight*q.x+uUp*q.y; vec3 l,lp=min(lampAt(p,l),vec3(3.));
  float f=smoothstep(s*.9,s*2.1,d)*smoothstep(uPop.x*.78,uPop.x*.5,d); vC=vec4(lp*1.5+uMoonCol*.10*uStat*(1.+3.*pow(sat(dot(p/d,uMoonDir)),4.))+ambient(vec3(0.,1.,0.))*.5+points(p,vec3(0.,1.,0.),1.)*.4,1.)*f*clear1(p)*uPop.w; vP=c; vS=vec4(e,uTime*.05*(.5+k.y),k.y); vec4 Q=uVP*vec4(w,1.); if(f<.003) Q=vec4(2.,2.,2.,1.); gl_Position=ld(Q); }`;
  S.hazeFS = HEAD + `in vec2 vP; in vec4 vC; flat in vec4 vS; out vec4 o; uniform sampler2D uNoise; void main(){ float r=length(vP); if(r>1.) discard; vec2 k=vS.xy*3.; vec4 n=texture(uNoise,vP*vec2(.10,.17)+k+vec2(vS.z,0.)),m=texture(uNoise,vP*vec2(.27,.46)-k+vec2(vS.z*2.3,0.)+(n.ba-.5)*.22); float a=n.b*.55+m.b*.45; a=(.12+smoothstep(.38,.70,a+.08*(1.-r)))*(1.-r*r)*(1.-r*r); o=vec4(vC.rgb*a,0.); }`;
  // ---------- 板刃甩出来的雪粒：沿飞行方向拉长 ----------
  S.grainVS = HEAD + COMMON + LIGHT + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aV; uniform mat4 uVP; uniform float uPy; out vec2 vP; out vec4 vC; // 位置+大小, 拖尾向量+亮度
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec4 a=uVP*vec4(aP.xyz-aV.xyz*.5,1.),b=uVP*vec4(aP.xyz+aV.xyz*.5,1.); float d=length(aP.xyz);
  vec2 sa=a.xy/max(a.w,.05),sb=b.xy/max(b.w,.05),dir=sb-sa; dir.x*=1.6; float L=length(dir); dir=L>1e-5?dir/L:vec2(1.,0.); vec2 n=vec2(-dir.y,dir.x); float s=clamp(aP.w,d*uPy*.62,d*uPy*3.4);
  vec4 q=c.x<0.?a:b; q.xy+=(n*c.y+dir*c.x)*s*1.25*vec2(.625,1.); if(a.w<.12||b.w<.12) q=vec4(2.,2.,2.,1.); q=ld(q); vP=c;
  vec4 A,B; stat(aP.xz+uCam.xz,A,B); vec3 l; vec3 lp=lampAt(aP.xyz,l)*(.35+.65*smoothstep(.8,3.,d)); float tw=.55+.9*pow(.5+.5*sin(uTime*(9.+7.*fract(aP.w*7919.))+aP.w*9e4),3.); lp*=tw; vC=vec4((uMoonCol*(.75*A.a+.06)*(1.+1.8*pow(sat(dot(normalize(aP.xyz),uMoonDir)),5.))+ambient(vec3(0.,1.,0.))*1.3+lp*1.25+points(aP.xyz,vec3(0.,1.,0.),1.))*vec3(.92,.96,1.),1./(1.+L*2.2/max(s,.002)*.02)*aV.w)*smoothstep(.15,1.1,d); gl_Position=q; }`;
  S.grainFS = HEAD + `in vec2 vP; in vec4 vC; out vec4 o; void main(){ float a=exp(-vP.y*vP.y*3.6)*smoothstep(1.,.2,abs(vP.y))*smoothstep(1.,.25,abs(vP.x))*vC.a; o=vec4(vC.rgb*a,a*.8); }`;
  // ---------- 雪雾、光点（CPU 模拟的粒子） ----------
  S.partVS = HEAD + COMMON + LIGHT + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; layout(location=2) in vec4 aE; // 位置+大小, 颜色+透明度, 类型 旋转 明暗 最小像素（负数：板子扬起的雪雾，值是年龄）
uniform mat4 uVP; uniform vec3 uRight,uUp; uniform float uPy; uniform vec4 uGP; out vec2 vP; out vec4 vC; flat out vec3 vT; out float vH;
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 p=aP.xyz; float s=aP.w, d=length(p); vP=c;
  if(aE.w>0.) s=max(s,aE.w*d*uPy); float r=aE.y,cs=cos(r),sn=sin(r); vec2 q=mat2(cs,sn,-sn,cs)*c; vec3 w=p+(uRight*q.x+uUp*q.y)*s; vT=vec3(aE.x,aE.y,max(0.,-aE.w)); vC=aC; vH=1.;
  if(aE.w<0.) vH=mix(clamp((dot(w,uGP.xyz)-uGP.w)/(.10+s*.35),-1.,1.),1.,smoothstep(3.,8.,length(p-uGP.xyz*uGP.w)));
  if(aE.x<.5){ vec4 A,B; stat(p.xz+uCam.xz,A,B); if(aE.x>.1) A.a=1.; vec3 L; vec3 lp=lampAt(p,L); if(aE.w<0.) lp*=(.30+.70*smoothstep(.6,3.,d))*(1.+.8*pow(sat(dot(normalize(p),uLampDir)),6.)); vC.rgb=vC.rgb*(uMoonCol*(.62*A.a+.05)*aE.z*(aE.w<0.?1.+1.6*pow(sat(dot(normalize(p),uMoonDir)),5.):1.)+ambient(vec3(0.,1.,0.))*1.1+alpenglow(p+uCam,vec3(SUNH.x,.2,SUNH.y))*.5+lp*.75+points(p,vec3(0.,1.,0.),1.)); vC.rgb=applyFog(vC.rgb,p); vC.a*=smoothstep(.15,1.2+min(s,3.)*.6,d); }
  gl_Position=ld(uVP*vec4(w,1.)); }`;
  S.partFS = HEAD + `in vec2 vP; in vec4 vC; flat in vec3 vT; in float vH; out vec4 o; uniform sampler2D uNoise;
void main(){ float r=length(vP); if(r>1.) discard; if(vT.x<.5){ float cs=cos(vT.y),sn=sin(vT.y),up=vP.x*sn+vP.y*cs;
    if(vT.z>0.){ vec2 k=vec2(vT.y*.37,vT.y*.61); vec4 n=texture(uNoise,vP*.20+k),m=texture(uNoise,vP*.62-k+(n.ba-.5)*.16),f=texture(uNoise,vP*1.9+k*2.+(m.ab-.5)*.10); float dn=n.b*.50+m.b*.32+f.a*.18, th=mix(.30,.62,vT.z)+r*r*.34; float a=smoothstep(th-.17,th+.20,dn+.10*(1.-r))*smoothstep(1.,.45,r)*clamp(vH*1.4+.05,0.,1.)*vC.a*1.7; o=vec4(vC.rgb*(.58+.55*dn+.34*(f.b-.5)+.12*up)*a,a); return; }
    vec4 n=texture(uNoise,vP*.16+vT.y*.37),m=texture(uNoise,vP*.47-vT.y*.23+(n.ba-.5)*.10); float a=smoothstep(1.,.15,r+(n.b-.5)*1.1+(m.b-.5)*.55)*smoothstep(1.,.55,r); a*=vC.a; o=vec4(vC.rgb*(.62+.40*n.a+.46*(m.b-.35)+.16*up)*a,a); } else if(vT.x<1.5){ float a=exp(-r*r*7.)+.35*exp(-r*2.6)*(1.-r); o=vec4(vC.rgb*vC.a*a,0.); } else { // 火苗：下宽上尖
  vec2 q=vec2(vP.x,vP.y); vec4 n=texture(uNoise,vec2(q.x*.22+vT.y,q.y*.18-vT.y*2.)); float w=mix(.62,.12,smoothstep(-.7,.95,q.y)); float a=smoothstep(w,w*.25,abs(q.x+(n.b-.5)*.5*(q.y+1.)))*smoothstep(-1.,-.6,q.y)*smoothstep(1.,.35,q.y+(n.a-.5)*.5); o=vec4(vC.rgb*vC.a*a,0.); } }`;
  // ---------- 雪幕：u 沿板走过的路，v 从雪面到帘子顶；越往上越稀，老了就撕成一缕一缕 ----------
  S.veilVS = HEAD + COMMON + LIGHT + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aQ; layout(location=2) in float aS; uniform mat4 uVP; out vec4 vQ; out vec3 vC; out float vS; out vec2 vL;
void main(){ vec4 A,B; stat(aP.xz+uCam.xz,A,B); float d=length(aP); vec3 V=aP/max(d,1e-3),l; vec3 lp=lampAt(aP,l)*(.28+.72*smoothstep(.7,3.5,d)); float bk=pow(sat(dot(V,uMoonDir)),5.);
  vC=(uMoonCol*(.66*A.a+.06)*(1.+2.2*bk)+ambient(vec3(0.,1.,0.))*1.2+lp*.95+points(aP,vec3(0.,1.,0.),1.))*vec3(.90,.95,1.); vC=applyFog(vC,aP); vQ=vec4(aQ.x,aQ.y,aQ.z*smoothstep(.35,1.9,d),aQ.w); vS=aS; vL=vec2(length(lp),bk); gl_Position=ld(uVP*vec4(aP,1.)); }`;
  S.veilFS = HEAD + `in vec4 vQ; in vec3 vC; in float vS; in vec2 vL; out vec4 o; uniform sampler2D uNoise; float F(vec2 p){ return (texture(uNoise,p).b-.55)*7.4; }
void main(){ float u=vQ.x,v=vQ.y,t=vQ.w; vec2 w=texture(uNoise,vec2(u*.06+vS,v*.09-t*.05)).rg*.09, p=vec2(u*.085+vS,v*.105-t*.08)+w;
  // 从大团到细丝：越高越稀，越老越碎
  float n=F(p)*.52+F(p*vec2(2.6,2.9)+w*2.+.3)*.40+F(p*vec2(7.3,6.1)-w*3.+.7)*.27+F(p*vec2(21.,16.)+w*4.)*.17+F(vec2(u*1.15+vS*3.+w.x*9.,v*.21-t*.06)+w*2.)*.12;
  float a=smoothstep(-.55,1.75,n+mix(1.55,-.85,pow(v,.8))-t*1.15)*smoothstep(1.,.70,v)*smoothstep(0.,.10,v);
  a*=.80+.40*(texture(uNoise,vec2(u*3.7,v*2.3-t*.8)).a-.5); a=clamp(a*vQ.z*.95,0.,.88); float sh=.42+.62*smoothstep(0.,.75,v)+.22*clamp(n,-1.4,1.6)+.30*clamp(F(p*vec2(2.6,2.9)+w*2.+.3)-F(p*vec2(2.6,2.9)+w*2.+vec2(.312,.33)),-1.,1.); o=vec4(vC*mix(vec3(.74,.84,1.),vec3(1.),clamp(sh,0.,1.))*max(sh,.22)*a,a); }`;
  // ---------- 结算回放里的滑行轨迹 ----------
  // 线贴在雪面上，但沿视线往镜头方向挪一点点，免得被远处粗略的地形埋住；屏幕上至少有几个像素宽
  S.ribVS = HEAD + COMMON + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aT; layout(location=2) in vec2 aC; uniform mat4 uVP; uniform vec3 uO; uniform float uPy,uWide; uniform vec2 uRes2; out vec3 vK; out vec2 vS;
void main(){ vec3 p=aP.xyz+uO; float L=length(p); p*=1.-clamp(.012+.9/max(L,1.),.0,.3); vec4 c=uVP*vec4(p,1.); vK=vec3(aC,aT.w); vS=vec2(aP.w,1.);
  if(aC.y>3.5){ vec4 e=uVP*vec4(p+aT.xyz*max(.5,L*.004),1.); if(c.w>.3&&e.w>.3){ vec2 d=(e.xy/e.w-c.xy/c.w)*uRes2; float l=length(d); d=l>1e-5?d/l:vec2(1.,0.); float w=max(1.6,.30/(max(L,.5)*uPy)); c.xy+=vec2(-d.y,d.x)*aP.w*w*2./uRes2*c.w; } }
  else if(aC.y<1.5||aC.y>2.5){ vec4 e=uVP*vec4(p+aT.xyz*max(.5,L*.004),1.); if(c.w>.5&&e.w>.5){ vec2 d=(e.xy/e.w-c.xy/c.w)*uRes2; float l=length(d); d=l>1e-5?d/l:vec2(1.,0.); float px=max(1.35*uWide,.34/(max(L,.5)*uPy))*(aC.y>2.5?.55:1.), w=px+3.5; c.xy+=vec2(-d.y,d.x)*aP.w*w*2./uRes2*c.w; vS=vec2(aP.w*w,px); } }
  gl_Position=ld(c); }`;
  S.ribFS = HEAD + `in vec3 vK; in vec2 vS; out vec4 o; uniform float uHead,uLen; uniform vec3 uMine;
vec3 ramp(float k){ return k<.3?mix(vec3(.19,.02,.007),vec3(.58,.07,.009),k/.3):k<.6?mix(vec3(.58,.07,.009),vec3(.93,.27,.026),(k-.3)/.3):k<.82?mix(vec3(.93,.27,.026),vec3(1.,.58,.12),(k-.6)/.22):mix(vec3(1.,.58,.12),vec3(1.,.90,.63),(k-.82)/.18); }
void main(){ if(vK.y>3.5){ float d=abs(vS.x), a=(exp(-d*d*5.)*.55+smoothstep(.34,.10,d)*.5)*vK.x*(1.-smoothstep(.75,1.,d)); o=vec4(mix(uMine,vec3(1.),smoothstep(.3,.0,d)*.35)*a*1.15,a*.35); return; } if(vK.y<2.5&&vK.z>uHead) discard; if(vK.y>2.5){ float a=smoothstep(vS.y+1.,vS.y-.6,abs(vS.x))*.34; o=vec4(vec3(.55,.66,.86)*a,a); return; }
  vec3 c=ramp(vK.x); float hot=exp(-max(0.,uHead-vK.z)/60.);
  if(vK.y>1.5){ float a=.26*vS.x*vS.x+.03; o=vec4(c*a*.9,a*.55); return; }
  float d=abs(vS.x), k=smoothstep(vS.y+.8,vS.y-.7,d), gl=exp(-max(0.,d-vS.y)*.9)*.30, dk=smoothstep(vS.y+2.6,vS.y+.4,d)*.42; float a=max(k*.96,dk); o=vec4(c*(k*(1.15+hot*1.3)+gl*(.5+hot)),a); }`;
  // ---------- 后期 ----------
  S.copyFS = HEAD + `in vec2 vP; out vec4 o; uniform sampler2D uT; void main(){o=textureLod(uT,vP*.5+.5,0.);}`;
  // 多帧重建：每帧把画面错开不到一个像素，再按运动把前面的帧对齐叠上来。低分辨率渲染，攒出全分辨率
  // 雪板、手套、袖子在画面里的移动量
  S.velVS = HEAD + COMMON + LIMB + SKIN + `layout(location=0) in vec3 aP; layout(location=4) in vec4 aM; uniform vec4 uBp[36]; uniform mat4 uVPJ,uVP,uPVP,uM,uPM; uniform vec2 uAng; out vec4 vA,vB; void main(){ vec3 a=aP,b=aP,n=vec3(0.); if(aM.z<0.){ limb(a,n,uAng.x,-aM.z); limb(b,n,uAng.y,-aM.z); } if(uSkin>.5){ SKN(uBn,a,n) SKN(uBp,b,n) } vec4 w=vec4((uM*vec4(a,1.)).xyz,1.); vA=uVP*w; vB=uPVP*vec4((uPM*vec4(b,1.)).xyz,1.); gl_Position=ld(uVPJ*w); }`;
  S.velFS = HEAD + `in vec4 vA,vB; out vec2 o; void main(){ o=clamp((vA.xy/vA.w-vB.xy/max(vB.w,1e-3))*.5,-.2,.2)+1e-6; }`;
  S.taaFS = HEAD + COMMON + `
in vec2 vP; out vec4 o; uniform sampler2D uT,uZ,uPrev,uV; uniform mat4 uPrevVP; uniform vec3 uCamD,uF,uR,uU; uniform vec2 uIn,uOut,uJ; uniform float uReset;
vec3 en(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); } vec3 de(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),.004); }
vec4 Hs(vec2 u){ vec4 k=textureLod(uPrev,u,0.); return vec4(en(k.rgb),k.a); }
void main(){ vec2 u=vP*.5+.5,p=u*uIn+uJ; ivec2 b=ivec2(floor(p)),M=ivec2(uIn)-1; float s=2.29*clamp(uOut.x/uIn.x,1.,2.2); vec4 c=vec4(0.),c2=vec4(0.); float W2=0.; vec3 m1=vec3(0.),m2=vec3(0.),lo=vec3(9.),hi=vec3(-9.); float W=0.,z=2.,za=1.,wm=0.,re=0.; ivec2 zq=b;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ ivec2 q=clamp(b+ivec2(x,y),ivec2(0),M); vec4 k=texelFetch(uT,q,0); k.rgb=en(max(k.rgb,0.)); float d=texelFetch(uZ,q,0).r; vec2 e=vec2(b+ivec2(x,y))+.5-p; float w=exp(-dot(e,e)*s);
    c+=k*w; W+=w; { float y=exp(-dot(e,e)*1.05); c2+=k*y; W2+=y; } wm=max(wm,w); m1+=k.rgb; m2+=k.rgb*k.rgb; lo=min(lo,k.rgb); hi=max(hi,k.rgb); re+=w*step(.12,k.a)*step(k.a,.88); if(d<z){ z=d; za=k.a; zq=q; } }
  c/=W; re/=W; c=mix(c,c2/W2,sat(re*2.));   // 雪雾不靠历史画面，放柔一点免得露出格子
  m1/=9.; vec3 sd=sqrt(max(m2/9.-m1*m1,0.)); lo=max(lo,m1-1.25*sd); hi=min(hi,m1+1.25*sd);
  vec2 v=vec2(0.); if(za>.1){ vec3 P=(uF+uR*vP.x+uU*vP.y)*(exp2(z*2./LK)-1.); vec4 q=uPrevVP*vec4(P+uCamD,1.); if(q.w>0.) v=(vP-q.xy/q.w)*.5; } else { v=texelFetch(uV,zq,0).xy; for(int i=0;i<4&&v==vec2(0.);i++) v=texelFetch(uV,clamp(zq+ivec2(i<2?i*2-1:0,i<2?0:i*2-5),ivec2(0),M),0).xy; }
  vec2 h=u-v; if(uReset>.5||h.x<0.||h.y<0.||h.x>1.||h.y>1.){ o=vec4(de(c.rgb),c.a); return; }
  // 五次采样的 Catmull-Rom，反复叠加也不会越来越糊
  vec2 t=h*uOut-.5,f=fract(t),i=floor(t)+.5; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),wa=w1+w2,ta=(i+w2/wa)/uOut,t0=(i-1.)/uOut,t3=(i+2.)/uOut;
  vec4 H=Hs(vec2(ta.x,t0.y))*wa.x*w0.y+Hs(vec2(t0.x,ta.y))*w0.x*wa.y+Hs(ta)*wa.x*wa.y+Hs(vec2(t3.x,ta.y))*w3.x*wa.y+Hs(vec2(ta.x,t3.y))*wa.x*w3.y; H/=wa.x*w0.y+w0.x*wa.y+wa.x*wa.y+w3.x*wa.y+wa.x*w3.y;
  vec3 g=clamp(H.rgb,lo,hi); float sp=length(v*uOut), k=mix(.035,.15,wm)+.10*sat(sp/28.); k=mix(k,.85,sat(re*1.6)); if(za<.1) k=mix(.055,.13,wm)+.08*sat(sp/28.);
  o=vec4(de(clamp(mix(g,c.rgb,k),0.,.997)),mix(sat(H.a),c.a,za<.1?.12:max(k,.35))); }`;
  S.accFS = HEAD + `in vec2 vP; out vec4 o; uniform sampler2D uT,uPrev; uniform float uMix; void main(){vec2 u=vP*.5+.5; vec4 a=textureLod(uT,u,0.); vec3 b=textureLod(uPrev,u,0.).rgb; o=vec4(mix(a.rgb,max(b*.985,a.rgb*.25),uMix),a.a);}`;
  S.downFS = HEAD + `in vec2 vP; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uFirst;
vec3 s(vec2 u){ vec3 c=min(textureLod(uT,u,0.).rgb,vec3(24.)); return c; }
void main(){ vec2 u=vP*.5+.5; vec3 c=s(u)*.25; c+=(s(u+uPx*vec2(1.,1.))+s(u+uPx*vec2(-1.,1.))+s(u+uPx*vec2(1.,-1.))+s(u+uPx*vec2(-1.,-1.)))*.125; c+=(s(u+uPx*vec2(2.,0.))+s(u-uPx*vec2(2.,0.))+s(u+uPx*vec2(0.,2.))+s(u-uPx*vec2(0.,2.)))*.0625;
  if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.62,1.6,l); } o=vec4(c,1.); }`;
  S.upFS = HEAD + `in vec2 vP; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; vec3 s(vec2 u){return textureLod(uT,u,0.).rgb;} void main(){ vec2 u=vP*.5+.5; vec3 c=s(u)*4.; c+=(s(u+uPx*vec2(1.,0.))+s(u-uPx*vec2(1.,0.))+s(u+uPx*vec2(0.,1.))+s(u-uPx*vec2(0.,1.)))*2.; c+=s(u+uPx)+s(u-uPx)+s(u+uPx*vec2(1.,-1.))+s(u+uPx*vec2(-1.,1.)); o=vec4(c/16.,1.); }`;
  S.finalFS = HEAD + COMMON + `
in vec2 vP; out vec4 o; uniform sampler2D uT,uB,uD,uNoise; uniform mat4 uPrevVP; uniform vec3 uCamD,uF,uR,uU; uniform vec2 uRes;
uniform float uBlur,uSpeed,uHyp,uFrost,uFade,uGog,uLampH,uHit,uExp,uTired,uLid,uSplat,uSplatS,uWarm,uGrey,uBlind,uBloom; uniform vec2 uLampS,uMoonS; uniform float uMoonV,uSharp; uniform int uBlurN;
vec3 tone(vec3 x){ x*=1.12*uExp; vec3 a=x*(2.51*x+.03),b=x*(2.43*x+.59)+.14; return clamp(a/b,0.,1.); }
vec4 T(vec2 u){return textureLod(uT,u,0.);}
void main(){ vec2 u=vP*.5+.5; vec4 c0=T(u); float z=textureLod(uD,u,0.).r, body=1.-smoothstep(.35,.65,c0.a); vec3 c; float asp=uRes.x/uRes.y;
  vec2 vel=vec2(0.);
  // 用附近最近的那一点的速度：山脊线两侧一起模糊，边上才不会一格一格
  if(c0.a>.98){ vec2 e=1.6/vec2(textureSize(uD,0)); float lim=log2(3.2)*LK*.5; for(int i=0;i<4;i++){ float y=textureLod(uD,u+vec2(i<2?-e.x:e.x,(i&1)==0?-e.y:e.y),0.).r; if(y>lim) z=min(z,y); } }
  if(body<.5){ vec3 p=(uF+uR*vP.x+uU*vP.y)*(exp2(z*2./LK)-1.); vec4 q=uPrevVP*vec4(p+uCamD,1.); if(q.w>0.) vel=(vP-q.xy/q.w)*.5*uBlur; float l=length(vel); vel*=min(1.,.05/max(l,1e-5)); }
  vel+=vP*uSpeed*.011*smoothstep(.35,1.25,length(vP))*(1.-body);
  float j=hash(gl_FragCoord.xy+fract(uTime)*61.)-.5; vec3 s=vec3(0.); float w=0.;
  if(uBlurN>1){ for(int i=0;i<uBlurN;i++){ vec2 v=u-vel*((float(i)+j+.5)/float(uBlurN)-.5); vec4 k=T(v); float a=body>.5?1.:smoothstep(.2,.8,k.a); s+=k.rgb*a; w+=a; } c=w>.01?mix(s/w,c0.rgb,sat((1.-c0.a)*4.)):c0.rgb; } else c=c0.rgb;   // 雪板边上的过渡像素保持原样，不能再抠一刀
  if(uSharp>.01){ vec2 e=1./uRes; vec3 n=(T(u+vec2(e.x,0.)).rgb+T(u-vec2(e.x,0.)).rgb+T(u+vec2(0.,e.y)).rgb+T(u-vec2(0.,e.y)).rgb)*.25; vec3 d=c0.rgb-n; c+=clamp(d,-n*.35,n*.35)*uSharp*(1.-smoothstep(1.5,6.,length(vel)*uRes.x)); }
  // 熬到后半夜：重影、发虚
  if(uTired>.01){ vec2 e=vec2(.0065*sin(uTime*.31)+.004,.003*sin(uTime*.23))*uTired; c=mix(c,(T(u+e).rgb+T(u-e).rgb)*.5,.55*sat(uTired)); }
  if(uHyp>.01){ vec3 b=vec3(0.); for(int i=0;i<8;i++){ float a=float(i)*.785+j; b+=T(u+vec2(cos(a),sin(a)*1.7)*.007*uHyp*(.4+length(vP))).rgb; } c=mix(c,b/8.,sat(uHyp*1.2)); }
  vec3 bl=textureLod(uB,u,0.).rgb; c+=bl*(.115*uBloom+.22*uTired);
  // 月亮的镜头光斑
  if(uMoonV>.01){ vec2 m=uMoonS,a=vec2(asp,1.); vec3 f=vec3(0.); for(int i=0;i<4;i++){ float k=float(i)*.55-.75; vec2 q=(vP-m*k)*a; float r=length(q),R=.07+.055*float(i); f+=vec3(.35+.2*float(i),.65,1.-.18*float(i))*smoothstep(R,R*.86,r)*.008; } vec2 q=(vP-m)*a; f+=vec3(.6,.75,1.)*exp(-abs(q.y)*70.)*exp(-abs(q.x)*2.6)*.05; c+=f*uMoonV; }
  // 头灯光束里的雪尘
  { vec2 q=(vP-uLampS)*vec2(asp,1.); float r=dot(q,q); vec2 e=q*(.20/(.35+sqrt(r))); float n=textureLod(uNoise,e+vec2(uTime*.021,-uTime*.013),0.).b*.6+textureLod(uNoise,e*2.7-vec2(uTime*.05,uTime*.017),0.).b*.4; c+=vec3(1.,.93,.82)*uLampH*(.013*exp(-r*2.4)+.012*exp(-r*.55))*(.35+1.3*n); }
  // 溅在雪镜上的雪：一团团糊住，慢慢化开往下滑
  if(uSplat>.01){ // 雪粘在镜片上：大小不一的碎雪团，边缘毛糙、失焦，靠边更厚，随时间一块块滑掉
    vec2 q=vP*vec2(asp,1.)+vec2(uSplatS*9.,uSplatS*5.+(1.-uSplat)*.16); vec2 w=textureLod(uNoise,q*.13,1.).ba-.5; q+=w*.34;
    float a=textureLod(uNoise,q*.085+.3,1.).b, b1=textureLod(uNoise,q*vec2(.27,.21)+w*.1,1.).a, d1=textureLod(uNoise,q*.95,1.).b;
    float f=a*.45+b1*.42+d1*.13+.10*dot(vP,vP)-.05, th=mix(.80,.50,uSplat), sp=smoothstep(th,th+.075,f), core=smoothstep(th+.05,th+.20,f);
    vec3 bk=textureLod(uB,u*.7+.15,0.).rgb; c=mix(c,bk*.55+c*.18+(vec3(.20,.24,.31)*(.30+.9*dot(bk,vec3(.6)))+.035)*(.55+.6*core+.5*(d1-.5)),sp*.88); }
  c=tone(c);
  // 调色：暗部偏蓝青，亮部偏暖
  float l=dot(c,vec3(.25,.6,.15)); c=mix(c,c*vec3(.90,1.,1.13),(1.-smoothstep(.0,.55,l))*.75*(1.-uWarm)); c=mix(vec3(l),c,(1.14-uHyp*.85)*uGrey); c*=mix(vec3(1.),vec3(1.08,1.,.88),uWarm); c=pow(max(c,0.),vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.30);
  vec2 v=vP*vec2(.92,.96); float vg=dot(v,v); c*=1.-.30*smoothstep(.35,1.9,vg)-uHyp*.55*smoothstep(.1,1.4,vg);
  // 雪镜：四角的镜框、结霜、撞击
  if(uGog>.5){ vec2 q=vP*vec2(1.,1.04); q.y+=.10*exp(-q.x*q.x*26.)*step(q.y,0.); float e=pow(pow(abs(q.x)/1.075,5.)+pow(abs(q.y)/1.10,4.),.22); c*=1.-.94*smoothstep(.985,1.055,e); c+=vec3(.10,.16,.24)*.35*exp(-pow((e-.972)/.012,2.))*(.4+.6*sat(vP.y)); }
  if(uFrost>.01){ float n=textureLod(uNoise,u*vec2(1.6,1.)*.55,0.).b*.6+textureLod(uNoise,u*vec2(1.6,1.)*1.7,0.).a*.4; float f=smoothstep(1.55-uFrost*.75,2.1,vg+n*.95)*uFrost; c=mix(c,vec3(.72,.83,.95)*(.55+.4*n)*(.35+.65*sat(l*2.+.2)),sat(f*.8)); }
  c=mix(c,vec3(.75,.86,1.),sat(uHit)*.5);
  c=mix(c,vec3(1.,.97,.92),sat(uBlind));
  // 眼皮
  if(uLid>.001){ float x2=vP.x*vP.x; float up=mix(1.45,-.30,uLid)-.20*x2*(1.-uLid*.4)+.012*sin(vP.x*37.)*uLid, lo=mix(-1.6,-.12,uLid*uLid)+.10*x2; float k=smoothstep(-.02,.20,vP.y-up)+smoothstep(-.02,.16,lo-vP.y); c=mix(c,vec3(.022,.009,.007),sat(k)); }
  c+=(hash(gl_FragCoord.xy+fract(uTime*7.)*311.)-.5)*.010; c*=1.-uFade; o=vec4(c,1.); }`;
})(typeof window !== 'undefined' ? window : globalThis);
