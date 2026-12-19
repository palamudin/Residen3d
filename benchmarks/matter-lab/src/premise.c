// Matter Lab, using Residen3d's C/Wasm SIMD128 data path. All hot data are held
// in linear memory. The parallel WebGPU kernels share the same numeric source.
#include <wasm_simd128.h>
typedef unsigned int u32;
typedef float v2 __attribute__((ext_vector_type(2)));
typedef float v3 __attribute__((ext_vector_type(3)));
typedef float v4 __attribute__((ext_vector_type(4)));
#define EXPORT(name) __attribute__((export_name(#name)))
#define V(x,y,z) ((v3){x,y,z})
#define Q(x,y,z,w) ((v4){x,y,z,w})
#define P(x,y) ((v2){x,y})
#define i32(x) ((int)(x))
#define f32(x) ((float)(x))
#define floor __builtin_floorf
#define round __builtin_nearbyintf
#define abs __builtin_fabsf
#define min __builtin_fminf
#define max __builtin_fmaxf
#define clamp1(x,lo,hi) min(max(x,lo),hi)
#define sqrt1 __builtin_sqrtf
static inline v3 sqrt3(v3 x){v4 t=(v4)wasm_f32x4_sqrt((v128_t)Q(x.x,x.y,x.z,0));return t.xyz;}
#define mix(a,b,t) ((a)+((b)-(a))*(t))
#define inversesqrt(x) (1.0f/sqrt1(x))
static inline float dot(v3 a,v3 b){v3 q=a*b;return q.x+q.y+q.z;}
static inline v3 gray(float a){return V(a,a,a);}
static inline float pow1(float a,float e){return a*a*(1.32f-.32f*a);}
static inline v4 unpack4x8unorm(u32 x){
 v128_t a=wasm_u16x8_extend_low_u8x16(wasm_i32x4_splat(x));
 return ((v4)wasm_f32x4_convert_u32x4(wasm_u32x4_extend_low_u16x8(a)))*(1.0f/255.0f);
}
static inline v2 unpack2x16snorm(u32 x){return P((short)x,(short)(x>>16))*(1.0f/32767.0f);}
static inline v3 palette(int i){
 static const v3 colors[]={{103,132,163},{177,213,235},{241,193,121},{106,89,147},{128,157,93},{213,107,60}};
 return colors[i]*(1.0f/255.0f);
}
typedef struct{u32 color,slope;float z;u32 aux;float hole;} Rock;
typedef struct{v4 rho,state,slopes;} Cell;
typedef struct{v4 view,rot,pose,frame,key,fill,rim,power,warm,cool,edge,sky,backdrop,optic,sampleInfo,extra;} Packet;
static Packet cmd;
#define TOTAL 1572864
#define COUNT 98304
static Rock rock[TOTAL];static v4 filmData[25600];static Cell cells[COUNT];
static v4 direct[COUNT],bounce[COUNT],indirect[COUNT];
static u32 output[4194304];
static float temp[1048576];
EXPORT(cmd_ptr) float *cmd_ptr(){return (float*)&cmd;}
EXPORT(rock_ptr) Rock *rock_ptr(){return rock;}
EXPORT(water_ptr) v4 *water_ptr(){return filmData;}
EXPORT(out_ptr) u32 *out_ptr(){return output;}
EXPORT(plane_ptr) float *plane_ptr(){return temp;}
EXPORT(setPlane) void setPlane(int id,int start,int size){
  unsigned char *p=(unsigned char*)temp;
  for(int j=0;j<size;j++){
   Rock* a=&rock[j+start];
   switch(id){
    case 0:a->color=(u32)p[j];break;
    case 1:case 2:case 3:a->color|=((u32)p[j])<<(id*8);break;
    case 4:a->z=temp[j];break;
    case 5:case 6:{
      u32 k=(u32)(unsigned short)(int)(clamp1(temp[j],-3.0f,3.0f)*10922.333f);
      if(id==5)a->slope=k;else a->slope|=k<<16;break;
    }
    case 7:a->aux=(u32)(temp[j]*255+.5f);break;
    case 8:case 9:case 10:a->aux|=((u32)p[j])<<((id-7)*8);break;
    case 11:a->hole=p[j]/255.0f;break;
   }
  }
}
EXPORT(packFilm) void packFilm(){
  int a=25600;
  for(int i=0;i<a;i+=4){
    v128_t s=wasm_v128_load(temp+i);
    v128_t t=wasm_v128_load(temp+i+a);
    v128_t u=wasm_v128_load(temp+i+2*a);
    v128_t c=wasm_f32x4_nearest(wasm_f32x4_mul(wasm_v128_load(temp+i+3*a),wasm_f32x4_splat(4095.0f)));
    v128_t g=wasm_f32x4_nearest(wasm_f32x4_mul(wasm_v128_load(temp+i+4*a),wasm_f32x4_splat(4095.0f)));
    v128_t v=wasm_f32x4_add(wasm_f32x4_mul(c,wasm_f32x4_splat(4096.0f)),g);
    v128_t x=wasm_i32x4_shuffle(s,t,0,4,1,5),y=wasm_i32x4_shuffle(s,t,2,6,3,7);
    v128_t z=wasm_i32x4_shuffle(u,v,0,4,1,5),w=wasm_i32x4_shuffle(u,v,2,6,3,7);
    wasm_v128_store(filmData+i,wasm_i32x4_shuffle(x,z,0,1,4,5));
    wasm_v128_store(filmData+i+1,wasm_i32x4_shuffle(x,z,2,3,6,7));
    wasm_v128_store(filmData+i+2,wasm_i32x4_shuffle(y,w,0,1,4,5));
    wasm_v128_store(filmData+i+3,wasm_i32x4_shuffle(y,w,2,3,6,7));
  }
}
static v4 normals[COUNT*5+6528];
