/* Ownership boundary for the original author foliage. The host supplies
 * actual seeded sphere bounds and exact instance transforms once. C chooses
 * visible records in author order and writes directly into stable Wasm memory.
 * Browser WebGPU still owns buffers. The upload remains a GPU transfer. */
#include <stdint.h>
#include <stddef.h>
static double planes[6][4];
static void plane(unsigned n, double a, double b, double c, double d) {
  const double k = 1.0 / __builtin_sqrt((a*a+b*b)+c*c);
  planes[n][0]=a*k;
  planes[n][1]=b*k;
  planes[n][2]=c*k;
  planes[n][3]=d*k;
}
void forest_camera(const double *m) {
  /* Preserve the actual pinned JavaScript call: Frustum.setFromProjectionMatrix
   * uses Three's default WebGL near extraction even with Ridge's WebGPU matrix.
   * Deliberate correctness equivalence, not a silent culling optimization. */
  plane(0,m[3]-m[0],m[7]-m[4],m[11]-m[8],m[15]-m[12]);
  plane(1,m[3]+m[0],m[7]+m[4],m[11]+m[8],m[15]+m[12]);
  plane(2,m[3]+m[1],m[7]+m[5],m[11]+m[9],m[15]+m[13]);
  plane(3,m[3]-m[1],m[7]-m[5],m[11]-m[9],m[15]-m[13]);
  plane(4,m[3]-m[2],m[7]-m[6],m[11]-m[10],m[15]-m[14]);
  plane(5,m[3]+m[2],m[7]+m[6],m[11]+m[10],m[15]+m[14]);
}
uint32_t forest_select(const double *bounds,const float *records,float *visible,uint32_t count) {
  uint32_t written = 0;
  for(uint32_t i=0;i<count;++i){
    const double *b=bounds+(size_t)i*4;
    int keep=1;
    for(unsigned p=0;p<6;++p){
      const double *q=planes[p];
      const double distance=((q[0]*b[0]+q[1]*b[1])+q[2]*b[2])+q[3];
      if(distance < -b[3]) {keep=0;break;}
    }
    if(!keep)continue;
    const float *in=records+(size_t)i*12;
    float *out=visible+(size_t)written*12;
    for(unsigned j=0;j<12;++j)out[j]=in[j];
    ++written;
  }
  return written;
}
