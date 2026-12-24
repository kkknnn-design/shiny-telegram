// 裁片在人体截面上松弛。经纬与斜向距离 XPBD，二阶差分抗弯，局部切平面接触和滑移摩擦。
#include "sdf.h"

struct Edge { int i,j; float rest,alpha,lambda; };
struct Bend { int i,j,k; V rest; };
struct Node { V base,n; float ease,bias,gap,hold,seed,shear; };

extern "C" void drape(int rows,int cols,Node *b,V *p,int frames,float stiff){
  int N=rows*cols;
  std::vector<V> prev(N);
  std::vector<Edge> edges;
  std::vector<Bend> bends;
  for(int i=0;i<N;i++){
    auto idx=[&](int y,int x){return i/cols*cols+y*cols+(i%cols+cols+x)%cols;};
    prev[i]=p[i]=b[i].base+b[i].n*(b[i].gap*0.18f+b[i].seed);
    for(int k=0;k<4;k++){
      int dy=k!=0,dx=k==1?0:k==3?-1:1;
      int j=idx(dy,dx); if(j>=N)continue;
      float h=len(b[i].base-b[j].base);
      float e=(b[i].ease+b[j].ease)*.5f, w=(b[i].bias+b[j].bias)*.5f;
      // 斜裁：把局部拉伸张量投影到各条边，允许左右斜向差动
      float m=(b[i].shear+b[j].shear)*.5f;
      float f=k==0?w+e*m*m:k==1?e:(w+e*sq(1+dx*m))*.50f;
      edges.push_back({i,j,h*(1+f),k>1?.42f:.052f,0});
      int l=idx(-dy,-dx);
      if(l>=0 && k<2)bends.push_back({l,i,j,b[l].base+b[j].base-b[i].base*2});
    }
  }
  for(int t=0;t<frames;t++){
    for(int i=0;i<N;i++){
      V v=(p[i]-prev[i])*.914f; prev[i]=p[i];
      p[i]=p[i]+v+V{0,-.39f,0};
    }
    for(auto &e:edges)e.lambda=0;
    for(int step=0;step<5;step++){
      bool rev=(step+t)%2;
      for(int k=0;k<(int)edges.size();k++){
        auto &e=edges[rev?edges.size()-1-k:k]; V d=p[e.j]-p[e.i];
        float h=len(d)+1e-7f, dl=(e.rest-h-e.alpha*e.lambda)/(2+e.alpha);
        e.lambda+=dl; d=d*(dl/h); p[e.i]=p[e.i]-d;p[e.j]=p[e.j]+d;
      }
      for(auto &r:bends){
        V d=(p[r.i]+p[r.k]-p[r.j]*2-r.rest)*(stiff/6);
        p[r.i]=p[r.i]-d;p[r.k]=p[r.k]-d;p[r.j]=p[r.j]+d*2;
      }
      for(int i=0;i<N;i++){
        auto &a=b[i]; V d=p[i]-a.base;
        float h=dot(d,a.n), c=clampf(h,0,a.gap);
        V tangent=d-a.n*h;
        V u=p[i]-prev[i]; u=u-a.n*dot(u,a.n);
        V friction=u*std::min(.75f,.52f*std::fabs(c-h)/(len(u)+.001f));
        p[i]=a.base+(tangent*.985f-friction+a.n*c)*(1-a.hold);
      }
    }
  }
}
static float dummy(V){return 0;}
static void init(){}
SCULPT_API(dummy, init)
