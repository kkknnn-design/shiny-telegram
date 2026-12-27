// 披风：整块布的三维解算。小步长 XPBD（经纬、斜向、隔点抗弯）＋人体体素距离场碰撞摩擦＋自碰撞＋风。毫米、秒。
#include "sdf.h"
#include <unordered_map>
#include <cstdint>

struct Con { int i,j; float rest,alpha; };
struct Grid { const float *d; int nx,ny,nz; V o; float h;
  float at(V p) const {                                     // 三线性取距离；场外视为很远
    float x=(p.x-o.x)/h,y=(p.y-o.y)/h,z=(p.z-o.z)/h;
    if(x<1||y<1||z<1||x>nx-3||y>ny-3||z>nz-3) return 1e3f;
    int i=x,j=y,k=z; x-=i;y-=j;z-=k; const float *q=d+(size_t(i)*ny+j)*nz+k; size_t X=size_t(ny)*nz;
    auto l=[&](const float*a){return mix(mix(a[0],a[1],z),mix(a[nz],a[nz+1],z),y);};
    return mix(l(q),l(q+X),x);
  }
  V grad(V p) const { float e=h*.7f; V g{at(p+V{e,0,0})-at(p-V{e,0,0}),at(p+V{0,e,0})-at(p-V{0,e,0}),at(p+V{0,0,e})-at(p-V{0,0,e})}; return norm(g); }
};

// rest: 裁片平面坐标；cut[r*C+c]=1 表示该点与右邻已撕开；w: 0 为固定点
extern "C" void cape(int R,int C,const float *rest,const uint8_t *cut,const float *w,V *p,
                     const float *sd,int nx,int ny,int nz,const V *org,float h,
                     int frames,int sub,float thick,const V *wind,float bend,float selfd,float floor){
  int N=R*C; Grid G{sd,nx,ny,nz,*org,h};
  std::vector<Con> cs; std::vector<V> v(N),q(N); std::vector<float> tether(N);
  auto L=[&](int a,int b){return std::hypot(rest[2*a]-rest[2*b],rest[2*a+1]-rest[2*b+1]);};
  auto open=[&](int r,int c,int d){for(int k=0;k<d;k++)if(c+k>=C-1||cut[r*C+c+k])return false;return true;};
  for(int r=0;r<R;r++)for(int c=0;c<C;c++){
    int i=r*C+c; tether[i]=L(i,c)*1.012f;
    auto add=[&](int j,float a){cs.push_back({i,j,L(i,j),a});};
    if(r+1<R)add(i+C,2e-9f);
    if(open(r,c,1))add(i+1,4e-9f);
    if(r+1<R&&open(r,c,1)&&open(r+1,c,1)){add(i+C+1,6e-7f);cs.push_back({i+1,i+C,L(i+1,i+C),6e-7f});}
    if(r+2<R)add(i+2*C,bend); if(open(r,c,2))add(i+2,bend);
  }
  float dt=1.f/60/sub;
  std::unordered_map<int64_t,int> head; std::vector<int> nxt(N);
  float cell=selfd*1.02f; auto key=[&](V a){return (int64_t(std::floor(a.x/cell))+4096)<<40|(int64_t(std::floor(a.y/cell))+4096)<<20|(int64_t(std::floor(a.z/cell))+4096);};
  for(int f=0;f<frames;f++){
    float t=f/60.f, gust=.75f+.35f*std::sin(t*2.1f)*std::exp(-t*.5f);
    for(int s=0;s<sub;s++){
      for(int r=0;r<R;r++)for(int c=0;c<C;c++){
        int i=r*C+c; q[i]=p[i]; if(w[i]==0)continue;
        V a=p[r+1<R?i+C:i]-p[r?i-C:i], b=p[c+1<C?i+1:i]-p[c?i-1:i], n=norm(cross(a,b));
        V air=*wind*(gust*(1+.35f*vnoise(p[i]*.0045f+V{0,0,t*.7f})))-v[i]*.001f;   // 米每秒
        float k=dot(air,n);
        v[i]=(v[i]+(V{0,-9810,0}+n*(k*std::fabs(k)*1500))*dt)*(1-1.6f*dt);
        p[i]=p[i]+v[i]*dt;
      }
      bool rev=s&1; int M=cs.size();
      for(int k=0;k<M;k++){
        auto &e=cs[rev?M-1-k:k]; V d=p[e.j]-p[e.i]; float l=len(d)+1e-6f, wi=w[e.i],wj=w[e.j];
        bool isb=e.alpha==bend; if(isb&&l>=e.rest)continue;
        float dl=(l-e.rest)/((wi+wj+e.alpha/(dt*dt))*l); if(wi+wj==0)continue;
        d=d*dl; p[e.i]=p[e.i]+d*wi; p[e.j]=p[e.j]-d*wj;
      }
      if(s%4==1){                                             // 自碰撞：散列格里相距过近的点互推
        head.clear(); head.reserve(N*2);
        for(int i=0;i<N;i++){auto k=key(p[i]);auto it=head.find(k);nxt[i]=it==head.end()?-1:it->second;head[k]=i;}
        for(int i=0;i<N;i++)for(int dx=-1;dx<2;dx++)for(int dy=-1;dy<2;dy++)for(int dz=-1;dz<2;dz++){
          auto it=head.find(key(p[i]+V{dx*cell,dy*cell,dz*cell})); if(it==head.end())continue;
          for(int j=it->second;j>=0;j=nxt[j]){
            if(j<=i)continue; V d=p[j]-p[i]; float l=len(d); if(l>=selfd||l<1e-5f||L(i,j)<selfd*1.9f||w[i]+w[j]==0)continue;
            d=d*((selfd-l)*.45f/(l*(w[i]+w[j]))); p[i]=p[i]-d*w[i]; p[j]=p[j]+d*w[j];
          }
        }
      }
      for(int i=0;i<N;i++){
        if(w[i]==0)continue;
        V d=p[i]-p[i%C]; float l=len(d); if(l>tether[i])p[i]=p[i%C]+d*(tether[i]/l);
        float g=G.at(p[i]);
        if(g<thick){
          V n=G.grad(p[i]); p[i]=p[i]+n*std::min(thick-g,6.f);
          V m=p[i]-q[i]; V tg=m-n*dot(m,n); p[i]=p[i]-tg*std::min(1.f,.5f*(thick-g)/(len(tg)+1e-4f)+.18f);
        }
        if(p[i].y<floor)p[i].y=floor;
      }
      for(int i=0;i<N;i++){v[i]=(p[i]-q[i])*(1/dt); float l=len(v[i]); if(l>5000)v[i]=v[i]*(5000/l);}
    }
  }
}
static float dummy(V){return 0;}
static void init(){}
SCULPT_API(dummy,init)
