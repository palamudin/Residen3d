// The WebGPU renderer reads these same arrays. A triangle list stays in
// object space, so fracture only changes the pose buffer.
typedef struct{v4 right,up,view,viewport,options,light,halfDir,spare;} Camera;
typedef struct{v4 vert,normal;} Vertex;
#define VERTICES 370000
#define PIX 4194304
static Vertex vertices[VERTICES];
static Camera eye;
static float grainVolume[262144],shadows[65536],shadowPass[65536];
static u32 target[PIX];
static float depthImage[PIX];
EX(vertices_ptr) Vertex *vertices_ptr(){return vertices;}
EX(eye_ptr) Camera *eye_ptr(){return &eye;}
EX(field_ptr) float *field_ptr(){return grainVolume;}
EX(shadow_ptr) float *shadow_ptr(){return shadows;}
EX(image_ptr) u32 *image_ptr(){return target;}
EX(noise_init) void noise_init(u32 r){
 for(int i=0;i<262144;i++){r^=r<<13;r^=r>>17;r^=r<<5;grainVolume[i]=(r>>8)*(.000000059604644775390625f);}
}
static void spot(float x,float z,float rad,float strength){
 int u=x*eye.view.w+128,v=z*eye.view.w+128;
 int R=(int)min(14,rad*eye.view.w+1);
 if(u< -R||v< -R||u>255+R||v>255+R)return;
 float inv=1.0f/(R*R+.001f);
 for(int j=max(0,v-R);j<=min(255,v+R);j++)
 for(int k=max(0,u-R);k<=min(255,u+R);k++){
   float t=sat(1-((u-k)*(u-k)+(v-j)*(v-j))*inv);
   int h=k+j*256;
   shadows[h]=max(shadows[h],t*strength);
 }
}
EX(shadow) void shadow(){
 for(int i=0;i<65536;i++)shadows[i]=0;
 for(int i=0;i<n;i++){
   if(eye.options.z>0&&ref(i).z>0)continue;
   v3 p=pos(i);float h=max(0,p.y-eye.up.w);
   spot(p.x-h*eye.light.x/eye.light.y,p.z-h*eye.light.z/eye.light.y,1.05f+.063f*h,.64f/(1+.045f*h));
   spot(p.x,p.z,1.2f+h*.23f,1.48f/(1+.53f*h));
 }
 for(int y=0;y<256;y++)for(int x=3;x<253;x++){
   int i=x+y*256;
   shadowPass[i]=(.4f*shadows[i]+.21f*(shadows[i+1]+shadows[i-1])+.09f*(shadows[i+2]+shadows[i-2]));
 }
 for(int y=3;y<253;y++)for(int x=0;x<256;x++){
   int i=x+y*256;
   shadows[i]=(.4f*shadowPass[i]+.21f*(shadowPass[i+256]+shadowPass[i-256])+.09f*(shadowPass[i+512]+shadowPass[i-512]));
 }
}
#define i32(x) ((int)(x))
#define abs(x) __builtin_fabsf(x)
#define floor(x) __builtin_floorf(x)
#define mix(a,b,s) ((a)+((b)-(a))*(s))
static inline v3 floor3(v3 a){return V(fl(a.x),fl(a.y),fl(a.z));}
#define easeOut smooth
#include "optics.inc"
static u32 color(v3 c){
 c*=255;
 return (u32)clamp(c.x,0,255)|((u32)clamp(c.y,0,255)<<8)|((u32)clamp(c.z,0,255)<<16)|0xff000000u;
}
static v3 project(v3 p){
 return V(eye.viewport.z+dot(p,eye.right.xyz)*eye.right.w,eye.viewport.w-dot(p,eye.up.xyz)*eye.right.w,dot(p,eye.view.xyz));
}
EX(paint) void paint(int count){
 int w=eye.viewport.x,h=eye.viewport.y;
 for(int y=0,k=0;y<h;y++)for(int x=0;x<w;x++,k++){
   target[k]=0;depthImage[k]=-1e4f;
 }
 for(int i=0;i<count;i+=3){
   Vertex *tri=vertices+i;
   int id=tri->vert.w,fixture=id>=n;
   Render a=show[id];
   if(eye.options.z>0&&!fixture&&a.ref.z>0)continue;
   if(eye.options.w>0&&fixture)continue;

   v3 normal=rotate(a.q,tri->normal.xyz);
   if(dot(normal,eye.view.xyz)<=0)continue;
   v3 X=tri[0].vert.xyz,Y=tri[1].vert.xyz,Z=tri[2].vert.xyz;
   v3 u=project(a.p.xyz+rotate(a.q,X)*a.p.w);
   v3 v=project(a.p.xyz+rotate(a.q,Y)*a.p.w);
   v3 t=project(a.p.xyz+rotate(a.q,Z)*a.p.w);
   int x0=max(0,fl(min(u.x,min(v.x,t.x)))),x1=min(w-1,fl(max(u.x,max(v.x,t.x))));
   int y0=max(0,fl(min(u.y,min(v.y,t.y)))),y1=min(h-1,fl(max(u.y,max(v.y,t.y))));
   if(x1<x0||y1<y0)continue;
   v3 e=v-u,g=t-u;float denom=e.x*g.y-e.y*g.x;
   if(ab(denom)<.0001f)continue;
   float inv=1/denom;
   for(int y=y0;y<=y1;y++){
     float q=y+.5f-u.y;
     for(int x=x0,k=y*w+x;x<=x1;x++,k++){
       float s=x+.5f-u.x;
       float d=(s*g.y-q*g.x)*inv,beta=(q*e.x-s*e.y)*inv;
       if(d<0||beta<0||d+beta>1)continue;
       float z=u.z+d*e.z+beta*g.z;
       if(z<=depthImage[k])continue;
       depthImage[k]=z;
       target[k]=i+1;
     }
   }
 }
 // Resolve only visible samples. The target doubles as a visibility buffer.
 // Reconstruct the rest position by inverting the orthographic projection.
 float invScale=1.f/eye.right.w;
 for(int y=0,k=0;y<h;y++)for(int x=0;x<w;x++,k++){
   int hit=target[k];
   if(!hit){target[k]=color(environment(x+.5f,y+.5f));continue;}
   Vertex *tri=vertices+hit-1;
   Render a=show[(int)tri->vert.w];
   v3 world=eye.right.xyz*((x+.5f-eye.viewport.z)*invScale)
       +eye.up.xyz*((eye.viewport.w-y-.5f)*invScale)+eye.view.xyz*depthImage[k];
   v4 qi=a.q;qi.xyz=-qi.xyz;
   v3 coord=a.ref.xyz+rotate(qi,world-a.p.xyz)/a.p.w;
   v3 normal=rotate(a.q,tri->normal.xyz);
   if(eye.options.x==4)a.info.w=a.p.w*a.p.w*a.p.w-1;
   target[k]=color(optics(coord,normal,a.info,a.ref.w,tri->normal.w));
 }
}
