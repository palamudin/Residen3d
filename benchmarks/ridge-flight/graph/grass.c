/* Faithful pinned author Ridge tile generator. Heights, same-platform JS
 * transcendentals and the renderer remain shared. Candidate placement, RNG
 * state and packed blade records are C/Wasm, not a lower-detail substitute. */
#include <stdint.h>
#define JS_MATH(name) __attribute__((import_module("env"), import_name(#name)))
JS_MATH(sin64) extern double sin64(double);
JS_MATH(cos64) extern double cos64(double);
JS_MATH(hypot64) extern double hypot64(double,double);
JS_MATH(pow2) extern double pow2(double);
enum { CANDIDATES=5200, GRID=25, MAX_LEAVES=4, STRIDE=8 };
static float heights[GRID*GRID], blades[CANDIDATES*MAX_LEAVES*STRIDE], flowers[CANDIDATES*STRIDE];
static uint32_t random_seed, blade_count, flower_count;
uint32_t grass_heights_ptr(void){return (uintptr_t)heights;}
uint32_t grass_blades_ptr(void){return (uintptr_t)blades;}
uint32_t grass_flowers_ptr(void){return (uintptr_t)flowers;}
uint32_t grass_flower_count(void){return flower_count;}
static double rnd(void){
  uint32_t t=(random_seed+=UINT32_C(0x6D2B79F5));
  t=(t^(t>>15))*(t|1u);
  t^=t+(t^(t>>7))*(t|61u);
  return (double)(t^(t>>14)) / 4294967296.0;
}
static double max(double a,double b){return a>b?a:b;}
static double min(double a,double b){return a<b?a:b;}
static double absolute(double v){return __builtin_fabs(v);}
static double lerp(double x,double y,double t){return (1.-t)*x+t*y;}
static double smooth(double x,double low,double high){
  if(x<=low)return 0.; if(x>=high)return 1.; x=(x-low)/(high-low); return x*x*(3.-2.*x);
}
static void record(float *p,double x,double h,double z,double length,double width,double a,double dry,int type){
  p[0]=(float)x;p[1]=(float)h;p[2]=(float)z;p[3]=(float)length;p[4]=(float)width;p[5]=(float)a;p[6]=(float)dry;p[7]=(float)type;
}
uint32_t grass_grow(int32_t east,int32_t north){
  // Original lattice seed explicitly consumes a discarded first draw.
  random_seed=((uint32_t)(east+400)*8191u+(uint32_t)north+47u)*1031u;
  (void)rnd();
  blade_count=0;flower_count=0;
  for(int j=0;j<CANDIDATES;j++){
    const double u=rnd()*24.,v=rnd()*24.;
    const int i=(int)u,k=(int)v,cell=k*GRID+i;
    const double lower=lerp(heights[cell],heights[cell+1],u-(double)i);
    const double upper=lerp(heights[cell+GRID],heights[cell+GRID+1],u-(double)i);
    const double h=lerp(lower,upper,v-(double)k);
    if(!__builtin_isfinite(h)||h<7.||absolute(lower-upper)>.13)continue;
    const double x=3.*((double)east+u/24.);
    const double y=3.*((double)north+v/24.);
    const double bend=max(0.,y-6.2);
    const double edge=absolute(x-1.94+.105*bend*bend)/hypot64(1.,.21*bend)-.72;
    const double fringe=(edge+.057*sin64(7.*y+1.7*x))+.028*cos64(15.*x-13.*y);
    if(fringe<-.15+rnd()*.21)continue;
    const double tussock=sin64(3.*x+y)*cos64(4.*y-x)+.55*sin64(8.*x+6.*y);
    const double verge=max(0.,min(1.,1.-fringe*.66));
    const double dry=min(1.,((verge*.53+.12*tussock)+.29*rnd())+.04);
    const double trimmed=smooth(fringe,-.14,.24);
    const double leaf=((.085+.19*rnd())+.072*tussock+.081*verge)*(.16+.84*trimmed);
    const double roll=rnd();
    int type=0;
    const double plume=sin64(2.*x-y)*cos64(2.1*y+x);
    if(roll<.008+.029*verge+.045*pow2(max(plume,0.)))type=1;
    if(roll<.0026&&tussock>.14)type=rnd()<.48?2:3;
    if(trimmed<.54)type=0;
    const double length=type?leaf*1.51+.094:leaf;
    if(length<.04)continue;
    const double breadth=.0014+rnd()*.003;
    const double a=(rnd()*3.14159265358979323846)*2.;
    const double root_h=h-.009;
    record(blades+(blade_count++)*STRIDE,x,root_h,-y,length,breadth,a,dry,type);
    if(type)record(flowers+(flower_count++)*STRIDE,x,root_h,-y,length,breadth,a,dry,type);
    else if(rnd()<.38+.45*verge){
      const int n=1+(int)(rnd()*3.);
      for(int b=0;b<n;b++){
        const double curl=a+(double)(b+1)*2.39996;
        record(blades+(blade_count++)*STRIDE,x,root_h,-y,length*(.47+.49*rnd()),breadth*.81,curl,dry*.88,0);
      }
    }
  }
  return blade_count;
}
