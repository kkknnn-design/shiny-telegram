// 右手和前臂。局部横轴指向拇指，纵轴从腕向指尖，深度正向是手背。
#include "sdf.h"

struct Ray { V a,b,c,d; float r; };
static const Ray digit0[]={
 {{31,89,2},{36,128,-5},{35,151,-16},{33,167,-29},9.65f},
 {{10,94,4},{11,136,-6},{9,158,-21},{7,171,-38},10.05f},
 {{-11,91,2},{-13,130,-10},{-15,149,-27},{-16,158,-45},9.5f},
 {{-30,83,-1},{-34,116,-12},{-34,131,-26},{-34,138,-42},8.1f},
 {{29,29,-7},{49,57,-26},{54,83,-44},{48,103,-57},11.7f}
};
static Ray digit[5];                        // 实际用的手指：从掌骨头起加长 6%
static void grow(){for(int i=0;i<5;i++){Ray r=digit0[i];for(V*p:{&r.b,&r.c,&r.d})*p=r.a+(*p-r.a)*1.06f;digit[i]=r;}}
extern "C" void tips(V* t){grow();for(int i=0;i<5;i++){t[2*i]=digit[i].c;t[2*i+1]=digit[i].d;}}
static inline float ridge(float x,float y,float a,float b,float c,float d,float r){
  float t=clampf((y-a)/(b-a),0.f,1.f);
  return gauss((x-mix(c,d,t))/r)*sstep(a-3,a+5,y)*sstep(b+3,b-5,y);
}
// 纵向走行的头静脉和手背分支
static float veins(float x,float y){
  return .91f*ridge(x,y,-218,35,23,14,2.55f)+.77f*ridge(x,y,-159,-54,-14,18,2.35f)
       +.7f*ridge(x,y,-179,55,-20,-14,2.15f)+.68f*ridge(x,y,-68,9,-17,12,1.85f)
       +.6f*ridge(x,y,5,79,14,24,1.7f)+.59f*ridge(x,y,28,74,-15,0,1.7f)
       +.69f*ridge(x,y,11,70,-16,-24,1.8f);
}
static float hand(V p){
  float x=p.x,y=p.y,z=p.z;
  float t=clampf(-y/244,0.f,1.f);
  float a=29+14*sstep(.04f,.81f,t),b=20+20*sstep(-.05f,.85f,t);
  float u=x-3*gauss((t-.64f)/.29f);
  float d=(std::sqrt(sq(u/a)+sq((z+1)/b))-1)*b;
  d=smax(d,std::max(-245-y,y-14),9);
  if(y<17){
    float br=gauss((y+152)/63);
    d-=br*(6*gauss((u-28-z*.21f)/13)+3*gauss((u+11+z*.22f)/17))*sstep(-5,18,z);
    d+=3.4f*br*gauss((u-11+z*.06f)/5.8f)*sstep(0,19,z);
    d-=2.22f*gauss((u+22-7*t)/6)*gauss((y+80)/84)*sstep(2,13,z);
    d-=1.45f*gauss((u-9+10*t)/5)*gauss((y+27)/60)*sstep(4,16,-z);
    d=smin(d,sdEll(p,{-23,-6,9},{8,13,11}),7);
    d=smin(d,sdEll(p,{23,0,2},{8,17,12}),6);
  }
  if(y>-35){
    float k=sstep(-3,75,y);
    float w=27+14*k;
    float h=18.8f+2.7f*gauss((y-44)/27)-3.2f*k;
    float depth=z+3+4*sq(x/40);
    float palm=(powf(powf(fabsf(x)/w,3.1f)+powf(fabsf(depth)/h,2.65f),.36f)-1)*h;
    palm=smax(palm,std::max(-y-4,y-95+sq((x-5)/13)),15);
    d=smin(d,palm,10);
    d=smin(d,sdEll(p,{20,41,-16},{19,35,15},rotm(-14,0,-14)),10);
    d=smin(d,sdEll(p,{-23,51,-15},{15,36,10},rotm(1,0,12)),9);
    d=smin(d,sdEll(p,{36,59,-12},{11,23,14},rotm(-22,-30,-18)),8);
    for(int i=0;i<5;i++){
      auto &e=digit[i]; float r=e.r;
      float f=sdCone(p,e.a,e.b,r*1.08f,r*.93f);
      f=smin(f,sdCone(p,e.b,e.c,r*.925f,r*.79f),3.8f);
      f=smin(f,sdCone(p,e.c,e.d,r*.78f,r*.758f),3.f);
      f=smin(f,sdSphere(p,e.b,r*1.015f),3);
      f=smin(f,sdSphere(p,e.c,r*.855f),2);
      if(i!=4){
        f=smin(f,sdEll(p,e.a+V{0,-1,5},{r*.88f,r*1.2f,r*.88f}),5);
        f=smin(f,sdCone(p,e.a+V{0,-9,-5},e.b,r*1.05f,r*.82f),3);
      }
      // 指关节背侧横纹及掌侧屈曲沟
      if(f<3){
        for(int j=0;j<2;j++){
          V q=p-(j?e.c:e.b);
          V ax=j?norm(e.d-e.b):norm(e.c-e.a);
          float l=dot(q,ax)+.026f*sq(q.x)+.25f*vnoise(p*.41f);
          f+=.5f*gauss((l+2)/.59f)+.48f*gauss((l-.6f)/.68f)+.23f*gauss((l-2.35f)/.54f);
        }
      }
      d=smin(d,f,i==4?10:mix(8,1.1f,sstep(e.a.y-8,e.a.y+18,y)));
      if(i<4 && z>0){
        float s=clampf(y/e.a.y,0,1);
        float tendon=gauss((x-mix(e.a.x*.47f,e.a.x,s))/3.8f);
        d-=2.35f*tendon*sstep(-20,22,y)*sstep(99,82,y)*sstep(0,9,z);
      }
    }
    d+=sstep(-6,-17,z)*(.5f*gauss((y-4+.09f*x)/.92f)+.35f*gauss((y+3+.06f*x)/.73f));
  }
  if(std::fabs(d)<6){
    float v=veins(x+3*vnoise(p*.055f)+1.3f*vnoise(p*.11f),y);
    d-=1.75f*v*sstep(0,12,z);
    d-=.23f*fbm(p*.17f,3)+.07f*vnoise(p*.76f);
  }
  return d;
}
static void init(){grow();}
SCULPT_API(hand,init)
