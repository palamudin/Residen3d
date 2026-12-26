// Offline 64-camera capture for the Mlaska flume.
// g++ -O3 -std=c++17 -fopenmp bake.cpp -o bake
// OMP_NUM_THREADS=3 ./bake ../sim/impact.f32 views.rgba
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <fstream>
#include <stdexcept>
#include <string>
#include <vector>

namespace {
constexpr int frames=32, slots=8192, width=80, angles=8, size=angles*width;
constexpr float pi=3.14159265358979323846f, span=1.65f, pixels=width/span;
constexpr float shutter=.34f; // exposure in units of one 25 ms time step
struct V {
    float x,y,z;
    V operator+(V b)const{return {x+b.x,y+b.y,z+b.z};}
    V operator-(V b)const{return {x-b.x,y-b.y,z-b.z};}
    V operator*(float v)const{return {x*v,y*v,z*v};}
};
constexpr V centre{0,.30f,0};
inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
inline V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
inline float sat(float x){return std::min(1.f,std::max(0.f,x));}
inline float curve(float x){x=sat(x);return x*x*(3-2*x);}
inline float seed(uint32_t n) {
    n^=n>>16;n*=0x7feb352d;n^=n>>15;n*=0x846ca68b;n^=n>>16;
    return float(n>>8)*(1.f/16777216.f);
}
struct Particle{V p;float r;};
static_assert(sizeof(Particle)==16);
struct Drop{V p,delta,normal;float r,sky,bulk,random;};
struct Cam {
    V D,R,U;
    Cam(int az,int el) {
        const float a=az*2*pi/angles, b=el*(.5f*pi/(angles-1));
        const float x=std::sin(a),z=std::cos(a),s=std::sin(b),c=std::cos(b);
        D={c*x,s,c*z};R={z,0,-x};U=cross(D,R);
    }
};

// A world-space density field supplies isotropic shadowing and a soft
// free-surface orientation. No baked directional sun, so the app can relight
// the same imposter at different solar hours. Only airborne water is included.
class Scatter {
    static constexpr int N=52, slab=N*N;
    static constexpr float spacing=span/(N-4);
    std::vector<float> mass,over;
    struct Grid {
        int at;
        float x,y,z;
        explicit Grid(V p){
            p=p*(1.f/spacing)+V{.5f*N-.5f,.5f*N-.5f,.5f*N-.5f};
            auto bound=[](float a){return std::clamp(a,1.f,N-2.01f);};
            x=bound(p.x);y=bound(p.y);z=bound(p.z);
            int i=int(x),j=int(y),k=int(z);
            at=i+N*j+slab*k;
            x-=i;y-=j;z-=k;
        }
        template<class F> void visit(F update)const{
            for(int k=0;k<2;++k)for(int j=0;j<2;++j){
                float w=(k?z:1-z)*(j?y:1-y);
                int o=at+k*slab+j*N;
                update(o,w*(1-x));update(o+1,w*x);
            }
        }
        float read(const std::vector<float>& field,int offset=0)const{
            float s=0;visit([&](int i,float w){s+=field[i+offset]*w;});return s;
        }
    };
public:
    explicit Scatter(std::vector<Drop>& water):mass(N*slab),over(N*slab){
        for(const auto& drop:water){
            float area=pi*drop.r*drop.r/(spacing*spacing);
            Grid(drop.p).visit([&](int i,float w){mass[i]+=area*w;});
        }
        for(int stride:{1,N,slab}){
            auto blurred=mass;
            for(int k=1;k<N-1;++k)for(int j=1;j<N-1;++j)for(int i=1;i<N-1;++i){
                int o=i+N*j+slab*k;
                blurred[o]=.25f*(mass[o-stride]+mass[o+stride])+.5f*mass[o];
            }
            mass.swap(blurred);
        }
        for(int k=0;k<N;++k)for(int i=0;i<N;++i){
            float column=0;
            for(int j=N-1;j>=0;--j){
                int o=i+N*j+slab*k;
                over[o]=column+.5f*mass[o];
                column+=mass[o];
            }
        }
        for(auto& d:water){
            Grid g(d.p);
            auto gradient=[&](int offset){return g.read(mass,-offset)-g.read(mass,offset);};
            V v{gradient(1),gradient(N),gradient(slab)};
            d.normal=v*(1.f/std::sqrt(dot(v,v)+.00125f));
            d.bulk=1.f-std::exp(-2.f*g.read(mass));
            d.sky=std::exp(-.47f*g.read(over));
        }
    }
};
struct Pixel{float alpha=0,light=0,depth=0,glint=0;};
struct Report {
    double integrated=0,shaded=0,lost=0,weight=0;
    unsigned nonzero=0,heavy=0;
};
struct Visible{int slot;float depth;};

// A droplet's projected disc, pixel filter and finite shutter convolve into
// an elliptical footprint. Integrate one footprint at a time, keeping its
// total optical cross-section constant across sub-pixel translations.
Report render(const std::vector<Drop>& water,int az,int el,uint8_t* tile){
    Cam cam(az,el);
    std::vector<Visible> sorted;
    sorted.reserve(water.size());
    for(int i=0;i<int(water.size());++i)
        sorted.push_back({i,dot(water[i].p,cam.D)+.667f*water[i].r});
    std::sort(sorted.begin(),sorted.end(),[](Visible a,Visible b){
        return a.depth!=b.depth?a.depth>b.depth:a.slot<b.slot;
    });
    Report rep;
    std::array<Pixel,width*width> tileImage{};
    struct Point{int index;float w;};
    constexpr int half=9,diam=2*half+1;
    std::array<Point,diam*diam> footprint;
    for(Visible p:sorted){
        const Drop& d=water[p.slot];
        float x=dot(d.p,cam.R)*pixels+.5f*width-.5f;
        float y=-dot(d.p,cam.U)*pixels+.5f*width-.5f;
        const float r=d.r*pixels;
        const float dx=dot(d.delta,cam.R)*pixels*shutter;
        const float dy=-dot(d.delta,cam.U)*pixels*shutter;
        const float kernel=.425f*.425f+.25f*r*r;
        const float xx=kernel+dx*dx/12.f, yy=kernel+dy*dy/12.f, xy=dx*dy/12.f;
        const float inv=.5f/(xx*yy-xy*xy);
        const int radX=std::min(half,int(3.5f*std::sqrt(xx)+.5f));
        const int radY=std::min(half,int(3.5f*std::sqrt(yy)+.5f));
        const int cx=int(std::floor(x+.5f)),cy=int(std::floor(y+.5f));
        int n=0;
        float total=0;
        for(int j=cy-radY;j<=cy+radY;++j){
            float v=j-y;
            for(int i=cx-radX;i<=cx+radX;++i){
                float u=i-x;
                float exponent=(yy*u*u+xx*v*v-2*xy*u*v)*inv;
                if(exponent>6.125f)continue;
                float amount=std::exp(-exponent);
                total+=amount;
                if(i>0&&i<width-1&&j>0&&j<width-1)
                    footprint[n++]={i+j*width,amount};
                else rep.lost+=r*r*amount;
                rep.weight+=r*r*amount;
            }
        }
        if(!n)continue;
        float facing=std::abs(dot(cam.D,d.normal));
        float edge=1.f-sat(facing);
        float fresnel=edge*edge*edge;
        float glint=d.sky*(.16f+.49f*fresnel+.33f*d.random*d.random)*(1.f-.48f*d.bulk);
        float ang=(.092f*d.normal.y+.073f*facing)*d.bulk;
        float light=sat(.445f+.276f*d.sky+ang+.043f*fresnel+.077f*(d.random-.5f));
        float z=sat(.5f+p.depth/span);
        // Beer-Lambert extinction. Front-to-back integration weights all
        // attributes by the same surviving transmittance and water coverage.
        const float tau=pi*r*r*(1.24f+.25f*d.bulk)/total;
        for(int t=0;t<n;++t){
            auto hit=footprint[t];
            Pixel& v=tileImage[hit.index];
            if(v.alpha>.9998f)continue;
            float da=(1.f-v.alpha)*(1.f-std::exp(-hit.w*tau));
            v.alpha+=da;
            v.light+=da*light;
            v.depth+=da*z;
            v.glint+=da*glint;
        }
    }
    for(int j=0;j<width;++j)for(int i=0;i<width;++i){
        const Pixel& v=tileImage[i+width*j];
        auto rgba=tile+4*(i+size*j);
        auto q=[](float f){return uint8_t(sat(f)*255.f+.5f);};
        rgba[0]=q(v.alpha);
        const float s=rgba[0]/std::max(1e-8f,v.alpha);
        rgba[1]=uint8_t(v.light*s+.5f);rgba[2]=uint8_t(v.depth*s+.5f);rgba[3]=uint8_t(v.glint*s+.5f);
        rep.integrated+=v.alpha;rep.shaded+=v.light;
        rep.nonzero+=rgba[0]>0;rep.heavy+=rgba[0]>=64;
    }
    return rep;
}
std::vector<Drop> gather(const std::vector<Particle>& data,int f){
    std::vector<Drop> water;
    water.reserve(slots);
    for(int id=0;id<slots;++id){
        const int i=f*slots+id;
        auto a=data[i];
        if(a.r==0)continue;
        if(!(a.r>0&&a.r<.2f&&std::abs(a.p.x)<5&&std::abs(a.p.y)<5&&std::abs(a.p.z)<5))
            throw std::runtime_error("non-finite/out-of-range particle");
        // The solver keeps slot identity. Do not streak across a reseed
        // or drag dying droplets back from beyond their recorded lifetime.
        auto motion=[&](int step,V& dp)->int{
            if(f+step<0||f+step>=frames)return 0;
            auto b=data[i+step*slots];
            auto v=(b.p-a.p)*float(step);
            if(b.r<=0||dot(v,v)>.225f*.225f)return 0;
            dp=dp+v;return 1;
        };
        V delta{};
        int neighbors=motion(-1,delta);
        neighbors+=motion(+1,delta);
        if(neighbors==2)delta=delta*.5f;
        water.push_back({a.p-centre,delta,{},a.r,0,0,seed(uint32_t(id)+455u)});
    }
    if(!water.empty()){Scatter lighting(water);}
    return water;
}
void selfTest(){
    // Test planar projection and the optical footprint independently.
    std::vector<uint8_t> data(size*width*4);
    const V p{.20f,.13f,-.18f};
    std::vector<Drop> water{{p,{},{},.013f,1,0,.5f}};
    for(int az=0;az<8;++az)for(int el=0;el<8;++el){
        Cam c(az,el);
        auto r=render(water,az,el,data.data());
        if(!(r.integrated>.8&&r.integrated<1.7))throw std::runtime_error("droplet coverage");
        double x=0,y=0,z=0,a=0;
        for(int j=0;j<width;++j)for(int i=0;i<width;++i){
            auto v=data.data()+(size*j+i)*4;
            if(v[1]>v[0]||v[2]>v[0]||v[3]>v[0])throw std::runtime_error("premultiplication");
            a+=v[0];x+=v[0]*(i+.5f);y+=v[0]*(j+.5f);z+=v[2];
        }
        V q=c.R*float((x/a-width*.5f)/pixels)+c.U*float((width*.5f-y/a)/pixels)+c.D*float((z/a-.5f)*span-.667f*water[0].r);
        if(dot(q-p,q-p)>.017f*.017f)throw std::runtime_error("camera orientation or packed depth");
    }
    std::puts("PASS. All 64 orientations, single-droplet coverage, depth reconstruction and premultiplication.");
}
} // namespace

#ifndef MLASKA_CAPTURE_LIBRARY
int main(int argc,char** argv){
    try{
        if(argc==2&&std::string(argv[1])=="--test"){selfTest();return 0;}
        if(argc!=3){std::fprintf(stderr,"usage: bake impact.f32 views.rgba\n");return 2;}
        std::ifstream input(argv[1],std::ios::binary|std::ios::ate);
        std::vector<Particle> data(frames*slots);
        if(!input||size_t(input.tellg())!=data.size()*sizeof(Particle))throw std::runtime_error("expected float32[32][8192][4]");
        input.seekg(0);input.read((char*)data.data(),data.size()*sizeof(Particle));
        if(!input)throw std::runtime_error("incomplete particle recording");
        std::ofstream output(argv[2],std::ios::binary|std::ios::trunc);
        std::vector<uint8_t> plane(size*size*4);
        std::puts("frame drops min_coverage_px mean_coverage_px max_coverage_px nonzero_px mean_g_by_r lost_pct");
        for(int f=0;f<frames;++f){
            auto water=gather(data,f);
            std::array<Report,64> stats{};
            #pragma omp parallel for schedule(static)
            for(int v=0;v<64;++v){
                int az=v%8,el=v/8;
                stats[v]=render(water,az,el,plane.data()+4*width*(az+size*el));
            }
            double amin=width*width,amax=0,sum=0,light=0,lost=0,weight=0;
            unsigned long lit=0;
            for(auto x:stats){
                amin=std::min(amin,x.integrated);amax=std::max(amax,x.integrated);
                sum+=x.integrated;light+=x.shaded;lit+=x.nonzero;
                lost+=x.lost;weight+=x.weight;
            }
            std::printf("%d %d %.3f %.3f %.3f %.1f %.5f %.4f\n",f,int(water.size()),amin,sum/64.,amax,lit/64.,light/std::max(1e-9,sum),100*lost/std::max(1e-9,weight));
            output.write((char*)plane.data(),plane.size());
            if(!output)throw std::runtime_error("atlas write failed");
        }
        output.close();
        if(!output)throw std::runtime_error("atlas close failed");
        return 0;
    }catch(const std::exception& ex){std::fprintf(stderr,"bake: %s\n",ex.what());return 1;}
}
#endif
