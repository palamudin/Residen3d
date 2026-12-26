// Mlaska | isolated crest flume. C++17. Distances in metres. Seconds. Y up.
// X runs along the beach. Current enters along +Z. Choose a rock impact or a shingle spill.
// Isolated impact, driven by an initial wave fragment rather than a wave tank.
// Variable parcel volumes follow the same dyadic band convention as Wave Flume
// XL.13. Momentum goes to and from a staggered grid. A free surface pressure
// projection substitutes for the Tait equation in the larger browser tank.
#include <cmath>
#include <cstdio>
#include <cstring>
#include <cstdint>
#include <algorithm>
#include <array>
#include <vector>
#include <cstdlib>
#include <cassert>
#include <chrono>
using namespace std;
struct V {
 float x,y,z;
 V operator+(V a)const{return {x+a.x,y+a.y,z+a.z};}
 V operator-(V a)const{return {x-a.x,y-a.y,z-a.z};}
 V operator*(float a)const{return {x*a,y*a,z*a};}
 float dot(V a)const{return x*a.x+y*a.y+z*a.z;}
 float len()const{return sqrtf(dot(*this));}
 V unit()const{return *this*(1.f/max(.00001f,len()));}
 float& operator[](int i){return i==0?x:i==1?y:z;}
};
struct Sample{V pos;float r;};
static_assert(sizeof(Sample)==16);
constexpr int N=8192,F=32;
struct Track {
 Sample frame[F]={};
 float score=0;
 bool spray;
};
struct Parcel{
 V p,v;
 float m,r;
 int track;
};
struct Rock{V centre,axes;};
bool spill=false;
const Rock cliff[]={
 {{-.072f,.31f,.29f},{.26f,.64f,.35f}},
 {{.202f,.39f,.280f},{.203f,.63f,.373f}},
 {{-.252f,.35f,.295f},{.22f,.67f,.398f}},
 {{-.141f,.236f,.034f},{.059f,.181f,.160f}},
 {{ -.040f,.289f,.058f},{.110f,.230f,.157f}},
 {{ .155f,.329f,.016f},{.101f,.249f,.175f}},
 {{-.245f,.33f,.032f},{.072f,.218f,.154f}},
 {{-.130f,-.103f,.055f},{.092f,.130f,.149f}},
 {{ .110f,-.062f,.083f},{.063f,.126f,.094f}},
 {{ .023f,-.077f,.080f},{.056f,.119f,.110f}}
};
// Side channels of different widths split the sheet as it advances
// up the beach. Each ellipsoid is embedded in the sloping bed.
const Rock pebbles[]={
 {{-.318f,-.031f,-.024f},{.055f,.085f,.074f}},
 {{-.185f,-.031f,-.043f},{.057f,.097f,.048f}},
 {{-.066f,-.029f, .021f},{.056f,.069f,.046f}},
 {{ .023f,-.039f,-.064f},{.065f,.120f,.058f}},
 {{ .163f,-.016f,-.025f},{.054f,.071f,.059f}},
 {{ .271f,-.026f,-.066f},{.063f,.086f,.059f}},
 {{-.409f,-.003f, .144f},{.055f,.057f,.083f}},
 {{-.277f,-.002f, .101f},{.058f,.052f,.054f}},
 {{-.125f,-.017f, .187f},{.097f,.098f,.066f}},
 {{ .068f,-.021f, .148f},{.060f,.091f,.041f}},
 {{ .184f,-.018f, .201f},{.038f,.066f,.037f}},
 {{ .316f, .003f, .111f},{.063f,.061f,.075f}},
 {{ .415f, .017f, .082f},{.033f,.050f,.047f}},
 {{-.338f, .025f, .301f},{.048f,.079f,.093f}},
 {{-.028f, .027f, .352f},{.073f,.044f,.038f}},
 {{ .213f, .018f, .332f},{.043f,.062f,.041f}},
 {{ .439f, .035f, .287f},{.037f,.041f,.058f}},
 {{-.258f, .033f, .500f},{.051f,.047f,.063f}},
 {{ .130f, .045f, .472f},{.094f,.043f,.066f}},
};
const Rock* rocks=cliff;
int nRocks=size(cliff);
static uint32_t rng=88231u;
float rand01(){
 rng ^= rng<<13;rng^=rng>>17;rng^=rng<<5;
 return (rng>>8)*0x1p-24f;
}
V randomDir(){return V{rand01()-.5f,rand01()-.5f,rand01()-.5f}.unit();}
float curve(float a,float b,float x){x=clamp((x-a)/(b-a),0.f,1.f);return x*x*(3-2*x);}
float sq(float a){return a*a;}
float floorY(float z){
 if(spill)return -.106f+.15f*max(.0f,z+.475f);
 return -.19f+.26f*max(.0f,z+.475f);
}
bool inside(V p){
 if(p.y<floorY(p.z)||(!spill&&p.z>.115f))return true;
 for(int i=0;i<nRocks;i++){
  auto a=rocks[i];
  auto d=p-a.centre;
  if(sq(d.x/a.axes.x)+sq(d.y/a.axes.y)+sq(d.z/a.axes.z)<1.f)return true;
 }
 return false;
}
V resolve(V& p,V& v){
 V n={};
 if(p.y<floorY(p.z)){
  p.y=floorY(p.z)+.0003f;
  n=V{0,1,p.z>-.475f?(spill?-.15f:-.26f):.0f}.unit();
  v=v-n*(1.2f*min(0.f,v.dot(n)));
 }
 if(!spill&&p.z>.115f){p.z=.114f;v.z=min(0.f,v.z);n={0,0,-1};}
 if(p.z<-.18f||fabsf(p.x)>.5f)return n;
 for(int i=0;i<nRocks;i++){
  auto a=rocks[i];
  V d=p-a.centre,r=a.axes;
  V q={d.x/r.x,d.y/r.y,d.z/r.z};
  float d2=q.dot(q);
  if(d2>=1)continue;
  float s=1.0006f/sqrtf(max(1e-8f,d2));
  n=V{q.x/r.x,q.y/r.y,q.z/r.z}.unit();
  p=a.centre+d*s;
  v=v-n*(1.2f*min(0.f,v.dot(n)));
 }
 return n;
}
struct Face{float val,weight,initial;};
struct Cell{Face face[3];float mass;};
struct Equation{int i;float target,inv;};
struct Stencil {
 int i;
 float x,y,z;
};
struct Flume{
 int nx,ny,nz,strides[3],n,iterations,splits=0,joins=0,substeps=0,sprayCreated=0;
 float h,scale;
 double outflow=0;
 V origin={-.78f,-.28f,-.83f};
 vector<Cell> grid;
 vector<float> pressure;
 vector<int> partner;
 vector<uint8_t> solid;
 vector<Equation> active;
 vector<Parcel> water,spray;
 vector<Track> paths;
 double initialMass=0;
 Flume(float pitch,int passes):iterations(passes),h(pitch),scale(1.f/pitch){
  nx=ceilf(1.56f*scale);ny=ceilf((spill?.78f:1.24f)*scale);nz=ceilf((spill?1.64f:1.34f)*scale);
  strides[0]=1;strides[1]=nx;strides[2]=nx*ny;n=nx*ny*nz;
  grid.resize(n);pressure.resize(n);partner.resize(n);solid.resize(n);paths.reserve(90000);
  for(int z=0;z<nz;z++)for(int y=0;y<ny;y++)for(int x=0;x<nx;x++){
   auto p=origin+V{x+.5f,y+.5f,z+.5f}*h;
   solid[x+nx*(y+ny*z)]=inside(p);
  }
  // Three submerged bands plus a dense surface. Mass is measured in
  // eighths of a cell. At fixed density, double spacing carries 8x water.
  const float depths[]={.146f,-.033f,-.073f,-.128f,-.20f};
  for(int tier=0;tier<4;tier++){
   float m=1<<tier,step=.5f*h*cbrtf(m);
   for(float y=depths[tier]-.5f*step;y>depths[tier+1];y-=step)
   for(float x=-.43f;x<.43f;x+=step)for(float z=-.635f;z<.065f;z+=step){
    V p=V{x,y,z}+randomDir()*(step*.21f);
    if(inside(p))continue;
    float width=curve(.418f,.156f,fabsf(p.x));
    float offset=.017f*sinf(28*p.x)+.023f*cosf(11*p.x);
    float crest=expf(-sq((p.z+.159f+offset)/.136f));
    float surface=spill?(.006f+.041f*crest)*width:(.010f+.081f*crest)*width;
    if(p.y>surface||p.z>(spill?-.132f:-.095f)-offset+.029f*crest)continue;
    float flow=(.40f+.60f*width)*curve(-.652f,-.281f,p.z);
    float shear=curve(-.14f,.063f,p.y);
    V v={-.17f*sinf(19*p.x),.055f+.28f*crest*shear,
         (1.385f+.83f*shear+.477f*crest)*(1.f+.053f*cosf(42*p.x-21*p.z))};
    if(spill)v={.096f*sinf(31*p.x)+.21f*p.x,.11f*crest*shear,
       (1.10f+.54f*shear+.33f*crest)*(1.f+.14f*cosf(49*p.x-16*p.z))};
    v=v*flow+randomDir()*(.046f*shear);
    water.push_back({p,v,m,.5f+.5f*rand01(),-1});initialMass+=m;
   }
  }
  printf("3D grid %d x %d x %d, %.1f mm pitch, %zu particles, initial %.4f litres\n",
    nx,ny,nz,h*1000,water.size(),initialMass*.125*h*h*h*1000);
 }
 bool outside(V p){
  V a=(p-origin)*scale;
  return min(a.x,min(a.y,a.z))<2.2f||a.x>=nx-2.2f||a.y>=ny-2.2f||a.z>=nz-2.2f;
 }
 int addr(V p){
  V a=(p-origin)*scale;return int(a.x)+nx*(int(a.y)+ny*int(a.z));
 }
 // Integer cell centres in local grid coordinates. Face a is centred
 // half a cell earlier than the cell centre in the same direction.
 Stencil make(V a){
  int x=a.x,y=a.y,z=a.z;
  return {x+nx*(y+ny*z),a.x-x,a.y-y,a.z-z};
 }
 template<class Fn> void taps(Stencil a,Fn fn){
  for(int k=0;k<2;k++){
   float wz=k?a.z:1-a.z;
   for(int j=0;j<2;j++){
    float w=wz*(j?a.y:1-a.y);
    int at=a.i+nx*(j+k*ny);
    fn(at,w*(1-a.x));fn(at+1,w*a.x);
   }
  }
 }
 void coupleToGrid(float dt){
  memset(grid.data(),0,grid.size()*sizeof(Cell));
  for(const auto& m:water){
   V pos=(m.p-origin)*scale-V{.5f,.5f,.5f};
   taps(make(pos),[&](int i,float w){grid[i].mass+=m.m*w;});
   for(int axis=0;axis<3;axis++){
    auto a=pos;a[axis]+=.5f;
    auto v=m.v;
    taps(make(a),[&](int i,float w){
     Face& f=grid[i].face[axis];w*=m.m;
     f.weight+=w;f.val+=w*v[axis];
    });
   }
  }
  for(int i=nx*ny;i<n-nx*ny;i++){
   if(grid[i].mass==0.f&&grid[i].face[0].weight==0.f&&grid[i].face[1].weight==0.f&&grid[i].face[2].weight==0.f)continue;
   for(int a=0;a<3;a++){
    auto& f=grid[i].face[a];
    if(f.weight<=0.f)continue;
    f.initial=f.val/f.weight;
    f.val=solid[i]||solid[i-strides[a]]?0.f:f.initial-(a==1?9.81f*dt:0.f);
   }
  }
 }
 void project(float dt){
  active.clear();
  fill(pressure.begin(),pressure.end(),0.f);
  for(int i=nx*ny;i<n-nx*ny;i++){
   // Isolated particles in air stay ballistic. Interface cells use
   // zero neighbour pressure on open faces and Neumann on walls.
   if(grid[i].mass<2.6f||solid[i])continue;
   float div=0.f,degree=6;
   for(int a=0;a<3;a++){
    int s=strides[a];degree-=solid[i-s]+solid[i+s];
    div+=grid[i+s].face[a].val-grid[i].face[a].val;
   }
   float correction=min(.32f,.06f*h/dt*max(0.f,grid[i].mass*.125f-1.08f));
   if(degree>0)active.push_back({i,correction-div,1.f/degree});
  }
  // A liquid jet can detach from the cliff. Clamp tension to zero.
  for(int it=0;it<iterations;it++){
   for(auto e:active){
    int i=e.i;float sum=e.target;
    for(int s:strides)sum+=pressure[i-s]+pressure[i+s];
    pressure[i]=max(.0f,pressure[i]+1.65f*(sum*e.inv-pressure[i]));
   }
  }
  for(auto e:active){
   int i=e.i;
   for(int a=0;a<3;a++){
    int s=strides[a];
    if(!solid[i-s])grid[i].face[a].val-=pressure[i];
    if(!solid[i+s])grid[i+s].face[a].val+=pressure[i];
   }
  }
 }
 void advance(float dt){
  size_t nlive=0;
  for(auto m:water){
   V pos=(m.p-origin)*scale-V{.5f,.5f,.5f};
   V pic={},delta={};float rho=0;
   taps(make(pos),[&](int i,float w){rho+=grid[i].mass*w;});
   for(int axis=0;axis<3;axis++){
    auto a=pos;a[axis]+=.5f;
    taps(make(a),[&](int i,float w){
     Face& f=grid[i].face[axis];
     pic[axis]+=w*f.val;
     delta[axis]+=w*(f.val-f.initial);
    });
   }
   V flip=m.v+delta;
   float visc=.016f*curve(1.f,7.f,rho);
   m.v=flip*(1.f-visc)+pic*visc;
   // Drag on separated drops, modelled by cross sectional area.
   if(rho<1.75f)m.v=m.v*(1.f/(1+.00098f*dt*m.v.len()/h*curve(1.75f,.36f,rho)));
   const float speed=m.v.len();
   // Limit peak speeds near stair-stepped collision cells.
   float limit=spill?2.43f:3.51f;
   if(speed>limit)m.v=m.v*(limit/speed);
   float blend=.88f*curve(1.f,4.f,rho);
   m.p=m.p+(m.v*(1.f-blend)+pic*blend)*dt;
   resolve(m.p,m.v);
   if(outside(m.p)){outflow+=m.m;continue;}
   // Impact shreds exposed water as velocity gradients stretch the sheet.
   // Transfer a small fraction of real parent mass into a finer ballistic
   // track, with equal and opposite recoil. Reject submerged and slow flow.
   bool exposed=spill?(m.p.y>.015f&&m.p.z>-.165f&&m.v.y>.23f):(m.p.y>.066f&&m.v.y>.58f);
   if(exposed&&rho<6.55f&&m.m>=.985f){
    float stress=(m.v-pic).len()+.68f*delta.len();
    float rate=curve(6.55f,1.5f,rho)*curve(.03f,.72f,stress)*curve(.9f,2.52f,speed);
    if(spill)rate=curve(6.55f,1.25f,rho)*curve(.015f,.33f,stress)*curve(.55f,1.67f,speed);
    if(rate*(spill?410.f:220.f)*dt>rand01()){
     float radius=.00058f+(spill?.00160f:.00218f)*sq(rand01());
     float removed=min(.2f,33.51032f*powf(radius*scale,3.f));
     V dv=randomDir();
     if(spill){
      dv=dv*(.28f+min(.66f,stress*1.34f));
      dv.x*=1.5f;dv.y=.105f+dv.y*.79f;dv.z+=.135f;
     }else dv=dv*(.24f+min(1.12f,stress*2.04f))+V{.0f,.065f,-.36f};
     spray.push_back({m.p,m.v+dv,removed,radius,-1});
     m.m-=removed;m.v=m.v-dv*(removed/m.m);sprayCreated++;
    }
   }
   water[nlive++]=m;
  }
  water.resize(nlive);
  nlive=0;
  for(auto m:spray){
   m.v=m.v*(1.f/(1.f+.00036f*dt*m.v.len()/m.r));
   m.v.y-=9.81f*dt;m.p=m.p+m.v*dt;
   if(inside(m.p)||m.p.y<.004f||outside(m.p)){outflow+=m.m;continue;}
   spray[nlive++]=m;
  }
  spray.resize(nlive);
 }
 void reband(){
  fill(partner.begin(),partner.end(),-1);
  // Hysteresis and mass-weighted centroid keep the free surface calm
  // when particles cross the nominal still level in both directions.
  const float cut[3]={-.034f,-.073f,-.128f};
  const int length=water.size();
  for(int i=0;i<length;i++){
   Parcel m=water[i];int level=m.m<1.5f?0:m.m<3.f?1:m.m<6.f?2:3;
   if(level>0&&m.p.y>cut[level-1]+.008f){
    m.m*=.5f;V d=randomDir()*(.17f*h*cbrtf(m.m));
    if(inside(m.p+d)||inside(m.p-d)||outside(m.p+d)||outside(m.p-d))continue;
    m.p=m.p+d;water[i]=m;m.p=m.p-d*2.f;m.track=-1;
    water.push_back(m);splits++;
   }else if(level<3&&m.p.y<cut[level]-.009f){
    int j=addr(m.p);int k=partner[j];
    if(k<0){partner[j]=i;continue;}
    auto& b=water[k];
    if(abs(b.m-m.m)>.17f*m.m)continue;
    float sum=b.m+m.m;
    V p=(b.p*b.m+m.p*m.m)*(1.f/sum);
    if(inside(p))continue;
    b.p=p;b.v=(b.v*b.m+m.v*m.m)*(1.f/sum);b.m=sum;
    water[i].m=0;partner[j]=-1;joins++;
   }
  }
  water.erase(remove_if(water.begin(),water.end(),[](Parcel a){return a.m==0;}),water.end());
 }
 void step(float dt){
  coupleToGrid(dt);project(dt);advance(dt);
  if((substeps++%3)==0)reband();
 }
 void capture(int j){
  int visible=0;float highest=0;
  for(int layer=0;layer<2;layer++)for(auto& m:layer?spray:water){
   auto p=m.p;
   if(p.y<(spill?.006f:.016f)||p.z<-.69f||p.z>.69f||abs(p.x)>.69f)continue;
   // Remove the incoming reservoir. Keep returning sheets and droplets.
   float mask=curve(.028f,.087f,p.y)*curve(.54f,.25f,abs(p.x))*curve(.64f,.44f,-p.z)*curve(.105f,.015f,p.z)
             *curve(.0f,2.7f,j)*curve(31.f,26.f,j)*curve(.75f,.62f,p.y);
   if(!layer)mask*=max(curve(.072f,.166f,p.y),curve(.0f,1.47f,m.v.y));
   if(spill){
    float gap=p.y-max(.0f,floorY(p.z));
    mask=curve(.006f,.032f,gap)*curve(.67f,.39f,abs(p.x))
        *curve(-.23f,-.069f,p.z)*curve(.662f,.468f,p.z)
        *curve(.0f,2.6f,j)*curve(31.f,24.f,j)*curve(.34f,.27f,p.y);
    if(!layer)mask*=max(curve(.016f,.084f,gap),curve(.025f,1.01f,m.v.y));
   }
   if(mask<=0.f)continue;
   if(m.track<0){m.track=paths.size();paths.push_back({});paths.back().spray=layer;}
   // Optical reconstruction kernel. Its diameter reflects represented
   // volume, with small droplets on a separate physical scale.
   float r=layer?m.r:h*(.12f+.52f*m.r)*(.55f+.45f*curve(.86f,4.1f,grid[addr(p)].mass));
   if(spill&&!layer)r*=.74f;
   auto& path=paths[m.track];
   if(j&&path.frame[j-1].r>0)r=.85f*r+.15f*path.frame[j-1].r;
   path.frame[j]={p,mask*r};
   path.score=max(path.score,mask*(.15f+.85f*curve(.04f,spill?.133f:.39f,p.y)));
   visible++;highest=max(highest,p.y);
  }
  printf("frame %02d, fluid %6zu, fines %5zu, active %6d, height %.3f m\n",j,water.size(),spray.size(),visible,highest);fflush(stdout);
 }
 void bake(const char* file){
  vector<pair<float,int>> sample[2];
  for(int id=0;id<int(paths.size());id++){
   auto& p=paths[id];
   if(p.score>.002f)sample[p.spray].push_back({p.score/(.002f+rand01()),id});
  }
  for(auto& bin:sample)sort(bin.rbegin(),bin.rend());
  const int fine=min((int)sample[1].size(),max(spill?N/2:3*N/10,N-(int)sample[0].size()));
  const int coarse=min(N-fine,(int)sample[0].size());
  printf("sampling %d/%zu fluid and %d/%zu fine tracks\n",coarse,sample[0].size(),fine,sample[1].size());
  vector<Sample> bank(N*F);
  for(int l=0;l<2;l++){
   int k=l?fine:coarse;
   for(int j=0;j<k;j++){
    auto& s=paths[sample[l][j].second];
    int id=l?j+coarse:j;
    // Extend the end positions through empty frames, and interpolate
    // the position across any masked interval. Fade radius independently.
    int previous=-1;
    for(int i=0;i<F;i++){
     if(s.frame[i].r<=0)continue;
     V end=s.frame[i].pos;
     V start=previous<0?end:s.frame[previous].pos;
     for(int k=previous+1;k<i;k++)
      s.frame[k].pos=start+(end-start)*(float(k-previous)/(i-previous));
     previous=i;
    }
    assert(previous>=0);
    for(int i=previous+1;i<F;i++)s.frame[i].pos=s.frame[previous].pos;
    for(int i=0;i<F;i++)bank[N*i+id]=s.frame[i];
   }
  }
  FILE* f=fopen(file,"wb");if(!f){perror(file);exit(1);}
  auto written=fwrite(bank.data(),sizeof(Sample),bank.size(),f);if(written!=bank.size()||fclose(f))exit(2);
  double mass=0;
  for(auto l:{&water,&spray})for(auto& a:*l)mass+=a.m;
  printf("steps %d, splits %d, joins %d, secondary droplets %d, relative mass error %.3g\n",substeps,splits,joins,sprayCreated,(mass+outflow-initialMass)/initialMass);
 }
};
int main(int argc,char** argv){
 if(argc>1&&strcmp(argv[1],"--shingle")==0){
  spill=true;rocks=pebbles;nRocks=size(pebbles);argc--;argv++;
 }
 float pitch=argc>2?atof(argv[2]):.0135f;
 if(!isfinite(pitch)||pitch<.008f||pitch>.025f)return 2;
 auto begin=chrono::steady_clock::now();
 Flume sim(pitch,argc>3?atoi(argv[3]):30);
 int steps=max(5,int(ceilf(.12f/pitch)));
 for(int frame=0;frame<F;frame++){
  sim.capture(frame);
  if(frame+1<F)for(int j=0;j<steps;j++)sim.step(1.f/(40.f*steps));
 }
 sim.bake(argc>1?argv[1]:(spill?"spill.f32":"impact.f32"));
 printf("wall %.2f seconds\n",chrono::duration<double>(chrono::steady_clock::now()-begin).count());
}
