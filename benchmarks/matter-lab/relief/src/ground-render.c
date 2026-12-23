#define sqrt(x) root(x)
#define i32(x) ((int)(x))
#define u32(x) ((uint)(x))
#define f32(x) ((float)(x))
#define floor(x) fl(x)
static v3 sqrt3(v3 a){return V(root(a.x),root(a.y),root(a.z));}
#include "earth.inc"

#define LIMIT 4194304
static float depth[LIMIT];
static uint pix[LIMIT];
static v3 strip[2][K+1];
EXPORT(pixels) uint *pixels(){return pix;}
static uint rgba(v3 rgb){
 rgb=rgb*255+.5f;
 return 0xff000000u|((uint)clamp(rgb.z,0,255)<<16)|((uint)clamp(rgb.y,0,255)<<8)|(uint)clamp(rgb.x,0,255);
}
static v3 project(float x,float y,float z){
 v3 a=V(x-96,y-16,z-96);
 return V(rig.port.z+dot(a,rig.right.xyz)*rig.right.w,rig.port.w-dot(a,rig.up.xyz)*rig.right.w,dot(a,rig.view.xyz));
}
static void triangle(v3 a,v3 b,v3 c,int material){
 int x0=max(0,fl(min(a.x,min(b.x,c.x)))),x1=min(rig.port.x-1,fl(max(a.x,max(b.x,c.x))));
 int y0=max(0,fl(min(a.y,min(b.y,c.y)))),y1=min(rig.port.y-1,fl(max(a.y,max(b.y,c.y))));
 if(x0>x1||y0>y1)return;
 v3 e=b-a,g=c-a;float det=e.x*g.y-e.y*g.x;
 if(abs(det)<.000001f)return;
 float inv=1/det;
 for(int y=y0;y<=y1;y++){
  float q=y+.5f-a.y;
  for(int x=x0,k=y*(int)rig.port.x+x;x<=x1;x++,k++){
   float h=x+.5f-a.x;
   float f=(h*g.y-q*g.x)*inv,l=(q*e.x-h*e.y)*inv;
   if(f<-.00001f||l<-.00001f||f+l>1.00001f)continue;
   float d=a.z+e.z*f+g.z*l;
   if(d>depth[k]){depth[k]=d;pix[k]=material+1;}
  }
 }
}
EXPORT(draw) void draw(int n){
 int w=rig.port.x,h=rig.port.y;
 if(w*h>LIMIT||w<2||h<2||n>K||n<1)return;
 for(int i=0;i<w*h;i++){depth[i]=-999;pix[i]=0;}
 float step=192.f/n;
 for(int j=0;j<=n;j++){
  v3 *cur=strip[j&1],*prev=strip[(j+1)&1];
  for(int i=0;i<=n;i++)cur[i]=project(i*step,vertexH(i*step,j*step),j*step);
  if(j>0)for(int i=0;i<n;i++){
    triangle(prev[i],cur[i],prev[i+1],0);triangle(prev[i+1],cur[i],cur[i+1],0);
  }
 }
 for(int face=1;face<=4;face++){
  float edge=(face==2||face==4)?D:0;
  v3 a,b;
  for(int i=0;i<=n;i++){
    float u=face<=2?edge:i*step,v=face<=2?i*step:edge;
    v3 c=project(u,vertexH(u,v),v),d=project(u,0,v);
    if(i>0){triangle(a,b,c,face);triangle(c,b,d,face);}
    a=c;b=d;
  }
 }
 float inv=1/rig.right.w;
 int mode=rig.settings.y;
 for(int y=0,k=0;y<h;y++)for(int x=0;x<w;x++,k++){
  int hit=pix[k];
  if(!hit){pix[k]=rgba(floorColor(x+.5f,y+.5f));continue;}
  v3 pos=rig.right.xyz*((x+.5f-rig.port.z)*inv)+rig.up.xyz*((rig.port.w-y-.5f)*inv)+rig.view.xyz*depth[k];
  pix[k]=rgba(soil(pos.x+96,pos.z+96,pos.y+16,hit-1,mode));
 }
}
EXPORT(map) void map(int n,int channel){
 if(n*n>LIMIT||n<1)return;
 for(int y=0,k=0;y<n;y++)for(int x=0;x<n;x++,k++){
  float u=(x+.5f)*D/n,v=(y+.5f)*D/n;
  v3 a=soil(u,v,0,0,channel);
  if(channel==6)a=V(a.x,1-a.z,a.y);
  if(channel==9){float s=a.x/112.f;a=V(s,s,s);}
  pix[k]=rgba(a);
 }
}
EXPORT(pick) int pick(float x,float y){
 v3 a=rig.right.xyz*((x-rig.port.z)/rig.right.w)+rig.up.xyz*((rig.port.w-y)/rig.right.w);
 v3 dir=rig.view.xyz;
 v3 b=a+V(96,16,96);
 float last=(meters[19]+3-b.y)/dir.y,limit=-b.y/dir.y;
 for(float f=last;f>=limit;f-=.59f){
  v3 u=b+dir*f;
  if(u.x>=0&&u.x<D&&u.z>=0&&u.z<D&&u.y<=vertexH(u.x,u.z)){
    float lo=f,hi=last;
    for(int j=0;j<7;j++){
     float m=(lo+hi)*.5f;v3 pos=b+dir*m;
     if(pos.y<vertexH(pos.x,pos.z))lo=m;else hi=m;
    }
    v3 q=b+dir*lo;
    if(abs(q.y-vertexH(q.x,q.z))>.72f)return 0;
    meters[32]=q.x;meters[33]=q.z;meters[34]=q.y;return 1;
  }
  last=f;
 }
 return 0;
}

