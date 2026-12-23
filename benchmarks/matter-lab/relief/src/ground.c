// Ground Lab. A closed grid of 5 mm square columns. Solid and liquid are
// measured as equivalent heights of zero-void material, in units of 5 mm.
typedef unsigned int uint;
typedef float v3 __attribute__((ext_vector_type(3)));
typedef float v4 __attribute__((ext_vector_type(4)));
#define V(x,y,z) ((v3){x,y,z})
#define Q(x,y,z,w) ((v4){x,y,z,w})
#define EXPORT(name) __attribute__((export_name(#name)))
#define D 192
#define A (D*D)
#define K 768
#define max __builtin_fmaxf
#define min __builtin_fminf
#define root __builtin_sqrtf
#define abs __builtin_fabsf
#define fl __builtin_floorf
#define mix(a,b,f) ((a)+((b)-(a))*(f))
static float clamp(float x,float a,float b){return max(a,min(x,b));}
static float sat(float x){return clamp(x,0,1);}
static float square(float x){return x*x;}
static float frac1(float x){return x-fl(x);}
static float ease(float x){x=sat(x);return x*x*(3-2*x);}
static float dot(v3 a,v3 b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static v3 unit(v3 a){return a/root(max(1e-12f,dot(a,a)));}
typedef struct {float h,s,w;} Column;
typedef struct {v4 state,slope;} Field;
typedef struct {v4 right,up,view,port,key,halfway,color,settings,control,extra,spare[6];} Rig;
static Rig rig;
static Field field[A];
static float light[A];
EXPORT(shadowMap) float *shadowMap(){return light;}
static Column bed[A];
static float base[A],initial[A],stiff[A],peak[A],meters[48],p[32],grain[256*256];
static float densityTable[1025],yieldTable[1025],bridge[1025];
static v4 detail[K*K];
static uint stampId,seed;
static int mat,dirtyLo,dirtyHi,pinnedId=-1;
static uint pinnedSeed;
static double inputSolid,inputWater,startSolid,startWater,closedPores;
typedef struct {int l,r;} Band;
static Band mobile[2][D];
static int writing;
static void wake(int i){
 int x=i%D;Band *b=&mobile[writing][i/D];
 if(x<b->l)b->l=x;
 if(x>b->r)b->r=x;
}
static float firstDensity,meanHeight,initWet,initPack;
EXPORT(parameters) float *parameters(){return p;}
EXPORT(stats) float *stats(){return meters;}
EXPORT(display) Field *display(){return field;}
EXPORT(texture) v4 *texture(){return detail;}
EXPORT(uniforms) Rig *uniforms(){return &rig;}
static uint hash(uint a){a^=a>>16;a*=0x7feb352du;a^=a>>15;a*=0x846ca68bu;return a^(a>>16);}
static float rng(uint i){return (hash(seed+i)>>8)*5.96046447754e-8f;}
static float noise(int x,int z){return grain[(x&255)+256*(z&255)];}
static float fb(float x,float z){
 int i=fl(x),j=fl(z);float a=ease(x-i),b=ease(z-j);
 return mix(mix(noise(i,j),noise(i+1,j),a),mix(noise(i,j+1),noise(i+1,j+1),a),b);
}
static int indexAt(int x,int z){
 return (int)clamp(x,0,D-1)+D*(int)clamp(z,0,D-1);
}
static float height(int x,int z){return bed[indexAt(x,z)].h;}
static float saturation(Column c){return sat(c.w/max(.000001f,c.h-c.s));}
static float packed(Column c){return sat((c.s*p[0]/max(c.h,.001f)-p[1])/(p[2]-p[1]));}
static float lookup(float *table,float u){
 u=clamp(u,0,1023.999f);int i=(int)u;
 return mix(table[i],table[i+1],u-i);
}
static void generateDetail();
static void markDirty(int i){
 int row=i/D;
 if(row<dirtyLo)dirtyLo=row;
 if(row>dirtyHi)dirtyHi=row;
}
EXPORT(reset) void reset(int type,int id,float water,float packing){
 seed=(uint)id*59143u+913u;mat=type;initPack=packing;initWet=water;
 closedPores=inputSolid=inputWater=startSolid=startWater=0;stampId=0;
 dirtyLo=0;dirtyHi=D-1;meanHeight=28;
 firstDensity=mix(p[1],p[2],packing);
 for(int i=0;i<65536;i++)grain[i]=rng(i+801245);
 for(int i=0;i<1025;i++){
  float pressure=i*.625f,u=i/1024.f;
  densityTable[i]=p[1]+(p[2]-p[1])*(pressure/(pressure+p[3]));
  yieldTable[i]=pressure/(pressure+p[4]);
  // An unsaturated bridge strengthens a bank. At saturation it vanishes.
  bridge[i]=p[7]*ease(u*6)*(1-ease((u-.24f)*1.35f));
 }
 int snow=mat==1||mat==2;
 for(int z=0,i=0;z<D;z++)for(int x=0;x<D;x++,i++){
  float u=x*.028f,v=z*.028f;
  float b=fb(u,v)-.5f,r=fb(2.7f*u+9,2.7f*v)-.5f,g=fb(.21f*x,z*.21f+17)-.5f;
  float wind=fb(x*.19f+b*1.1f+z*.021f,z*.013f)-.5f;
  float along=x*.074f+z*.024f+.37f*fb(x*.022f,z*.026f)+.05f*r+.08f*wind;
  float ripple=square(ease(abs(2*frac1(along)-1)))-.34f;
  float relief=mat==0?3.8f*b+.62f*r+.14f*g+.41f*wind+.68f*ripple:snow?(mat==1?5:2)*(b+.42f*r+.105f*g):mat==7?.17f*r+.055f*g:mat==3?2.0f*b+.58f*r+.53f*g:mat==6?2.20f*b+.65f*r+.24f*g:mat==4?3.3f*b+.88f*r+.42f*g:1.64f*b+.46f*r;
  initial[i]=meanHeight+relief;
  float f=clamp(firstDensity/p[0],.05f,.99f);
  Column c={initial[i],initial[i]*f,initial[i]*(1-f)*water};
  bed[i]=c;peak[i]=0;stiff[i]=.83f+.23f*(g+.5f)+.13f*rng(i);
  startSolid+=c.s;startWater+=c.w;
 }
 if(mat!=pinnedId||seed!=pinnedSeed){generateDetail();pinnedId=mat;pinnedSeed=seed;}
}
static void transport(int i,int j,float change){
 if(i==j||change<=.00001f)return;
 Column a=bed[i],b=bed[j];float f=min(.78f,change/a.h);
 // Advect the same fraction of matter, water and occupied space.
 f=min(f,sat((112-b.h)/a.h));if(f<=0)return;
 Column u={a.h*f,a.s*f,a.w*f};
 bed[i]=(Column){a.h-u.h,a.s-u.s,a.w-u.w};
 bed[j]=(Column){b.h+u.h,b.s+u.s,b.w+u.w};markDirty(i);markDirty(j);wake(i);wake(j);
}
static void slopeFlux(int i,int j,float span){
 float d=bed[i].h-bed[j].h;
 if(d<0){int k=i;i=j;j=k;d=-d;}
 if(d<=(mat==6?.06f:mat>=4?.15f:mat==0?.465f:.56f))return;
 Column c=bed[i];
 float w=saturation(c),cap=lookup(bridge,w*1024),hard=packed(c);
 float flooded=ease((w-.73f)*3.7037f);
 float slope=p[6]+.23f*cap+.07f*hard;
 float cohesion=p[8]*(.63f+hard*1.2f)+cap;
 float slack=(slope*span+cohesion);
 if(mat==6||mat==5||mat==4)slack*=1-.86f*flooded;
 else if(mat==0)slack*=1-.21f*flooded;
 float excess=d-slack;
 if(excess>0)transport(i,j,excess*.31f*p[9]/span);
}
EXPORT(relax) void relax(int n){
 if(mat==7||n<=0)return;
 // A sleeping pair cannot exchange mass until one endpoint moves.
 // Recheck all incident edges of both changed endpoints on the next sweep.
 // The first sweep also captures edits to water content and packing.
 for(int z=0;z<D;z++)mobile[0][z]=(Band){0,D-1};
 for(int iter=0;iter<n;iter++){
  int rev=(iter+stampId)&1;
  Band *active=mobile[iter&1];
  writing=(iter&1)^1;
  for(int z=0;z<D;z++)mobile[writing][z]=(Band){D,-1};
  int moved=0;
  for(int r=0;r<D;r++){
   int z=rev?D-1-r:r;
   Band row=active[z],next=active[z+(z<D-1)];
   int lo=max(0,min(row.l,next.l)-1),hi=min(D-1,max(row.r,next.r)+1);
   if(hi<lo)continue;
   moved=1;
   for(int col=lo;col<=hi;col++){
    int x=(rev^(z&1))?lo+hi-col:col,i=x+z*D;
    if(x+1<D)slopeFlux(i,i+1,1);
    if(z+1<D){
      slopeFlux(i,i+D,1);
      if(x+1<D)slopeFlux(i,i+D+1,1.41421356f);
      if(x>0)slopeFlux(i,i+D-1,1.41421356f);
    }
   }
  }
  if(!moved)break;
 }
}
static float stripe(float x,float fill){return 1-ease((abs(frac1(x)-.5f)-.5f*fill)*12+.5f);}
static float sole(float x,float z,float *envelope){
 // Coordinates in half-widths. Rounded toe, waist and separate heel block.
 float toe=square((x+.09f)/.98f)+square((z+.85f)/1.32f);
 float heel=square((x-.05f)/.78f)+square((z-1.26f)/.837f);
 float arch=square((x-.37f)/.405f)+square((z-.21f)/1.16f);
 float d=min(toe,min(heel,arch));
 if(d>=1.09f)return 0;
 float rim=1-ease((d-.84f)*4.5f);
 float edge=ease((d-.50f)*5);
 float tread=stripe((z-abs(x)*.42f)*2.55f,.56f);
 float lugs=stripe(z*2.52f+x*.25f,.67f);
 float land=mix(tread,lugs,edge);
 if(abs(x-.08f)<.07f||abs(abs(x-.04f)-.515f)<.065f)land*=.12f;
 float mid=ease((z-.09f)*5)*ease((.83f-z)*4);
 *envelope=rim*(1-.87f*mid);
 return (*envelope)*(.075f+.925f*land);
}
static float tyre(float u,float along,float *envelope){
 float x=abs(u);
 if(x>1.03f)return 0;
 float edge=1-ease((x-.91f)*8.33f);
 float groove=1-ease((min(abs(x-.254f),abs(x-.664f))-.042f)*28+.5f);
 float tread=stripe((along+.51f*x+.105f*x*x+(u>0?.115f:0))*2.08f,.715f);
 float rib=1-ease((x-.075f)*28);
 float face=max(rib,(1-groove)*tread);
 *envelope=edge*(1-.16f*square(x));
 return (*envelope)*(.056f+.944f*face);
}
EXPORT(stamp) void stamp(int mode,float cx,float cz,float sn,float cs,float width,float along,float kpa){
 float R=width*.5f;
 float limit=(mode==2?2.41f:1.21f)*R+2;
 int x0=max(0,fl(cx-limit)),z0=max(0,fl(cz-limit)),x1=min(D-1,fl(cx+limit)),z1=min(D-1,fl(cz+limit));
 stampId++;
 for(int z=z0;z<=z1;z++)for(int x=x0;x<=x1;x++){
  int i=x+D*z;float X=x+.5f-cx,Z=z+.5f-cz;
  float u=(X*cs-Z*sn)/R,v=(Z*cs+X*sn)/R;
  float r=root(u*u+v*v),load=0,envelope=0;
  if(mode==1){
   if(abs(v*R)>1.49f)continue;
   float contact=1-ease((abs(v)*R-1.28f)*5.0f);
   load=tyre(u,(along+v*R)/R,&envelope)*contact;envelope*=contact;
  }else if(mode==2)load=sole(u,v,&envelope);
  else load=ease(1-r);
  if(load<.001f)continue;
  Column c=bed[i];
  if(mode==6){ // add water up to the available pore capacity
   float old=c.w;c.w+=max(0,c.h-c.s-c.w)*load*.78f;inputWater+=(double)c.w-old;bed[i]=c;markDirty(i);continue;
  }
  if(mat==7){if(mode>=4)continue;peak[i]=max(peak[i],load*kpa);markDirty(i);continue;}
  if(mode==4){ // pour loose aggregate with the starting moisture
   float h=min(112-c.h,load*min(6.3f,R*.39f));
   float s=h*p[1]/p[0],water=(h-s)*initWet;
   c.h+=h;c.s+=s;c.w+=water;bed[i]=c;inputSolid+=s;inputWater+=water;markDirty(i);continue;
  }
  if(mode==5){ // remove a measured fraction and account for both phases
   float f=min(.82f,max(0,min(c.h-2,load*min(6,R*.405f)))/c.h);
   inputSolid-=c.s*f;inputWater-=c.w*f;
   bed[i]=(Column){c.h*(1-f),c.s*(1-f),c.w*(1-f)};markDirty(i);continue;
  }
  if(kpa<=0)continue;
  float q=kpa*load,wet=saturation(c),cap=lookup(bridge,wet*1024);
  float oldPack=packed(c),soft=ease((wet-.66f)*3);
  float effective=q*(1-.68f*soft)/stiff[i];
  // Under a rapid load, retained pore water limits loss of pore volume.
  float desired=lookup(densityTable,effective*1.6f);
  float rest=max(c.s+c.w,c.s*p[0]/desired);
  float dh=max(0,c.h-rest)*(.38f+.40f*load);
  // The backing of the tread also contacts the bed once sinkage exceeds
  // the groove depth. Limit the differential collapse within each print.
  if(envelope>load){
   float fullP=kpa*envelope*(1-.68f*soft)/stiff[i];
   float flatRest=max(c.s+c.w,c.s*p[0]/lookup(densityTable,fullP*1.6f));
   float backing=(c.h-flatRest)*(.38f+.40f*envelope);
   float depth=mode==1?2.2f:1.45f;
   float bound=backing-depth*(1-load/envelope)*envelope;
   if(bound>dh){
    float blend=sat((bound-dh)/max(.001f,backing-dh));
    q=mix(q,kpa*envelope,blend);dh=bound;
   }
  }
  float before=c.h;c.h-=dh;closedPores+=before-c.h;bed[i]=c;markDirty(i);
  float shear=lookup(yieldTable,q*1.6f/(stiff[i]*(1+.59f*cap)));
  float take=(.22f+.78f*load)*shear*p[5]*min(.61f*R,c.h*.48f);
  take*=(1-.58f*oldPack)*(1+.38f*soft)/(1+2.1f*peak[i]/max(q,10));
  peak[i]=max(peak[i],q);
  // Push a portion of the load laterally. Keep the outflow in the tray.
  float a,b;
  float jitter=rng(i*37u+stampId*927u)-.5f;
  if(mode==1){a=(u<0?-1:1)*(1.01f+.21f*rng(i*53+stampId));b=v+jitter*.32f;}
  else if(mode==2){
   float dy=v<.18f?v+.85f:v-1.16f;
   float dist=max(.03f,root(u*u+dy*dy*.65f));
   a=u/dist*(1.02f+.23f*jitter);b=(v<.18f?-.85f:1.16f)+dy/dist*1.15f;
  }else{a=u/max(.01f,r)*(.93f+jitter*.27f);b=v/max(.01f,r)*(.93f+jitter*.27f);}
  float tx=cx+R*(a*cs+b*sn),tz=cz+R*(-a*sn+b*cs);
  float reach=1.12f+R*.22f;
  take=min(take,max(0,c.h-1.4f));
  // Split the flux so a line load doesn't accumulate on one grid column.
  for(int m=0;m<5;m++){
   float off=(rng(i*433u+stampId*9937u+m)-.5f)*2*reach;
   float cross=(rng(i*4343u+stampId*79u+m)-.5f)*2*reach;
   float xx=tx+off,zz=tz+cross;
   if(xx<0||xx>=D||zz<0||zz>=D)continue;
   int j=indexAt(fl(xx),fl(zz));
   transport(i,j,take*.2f);
  }
 }
}

// Grain-scale relief in material coordinates. Coarse fragments and fine
// mineral grains use separate neighbour searches. Reused across all strokes.
static v3 stone(float x,float z){
 float d=9,second=9,t=0;int ix=fl(x),iz=fl(z);
 for(int v=iz-1;v<=iz+1;v++)for(int u=ix-1;u<=ix+1;u++){
  float a=x-u-.11f-.78f*noise(u,v),b=z-v-.11f-.78f*noise(v+81,u+37);
  float f=a*a+b*b;
  if(f<d){second=d;d=f;t=noise(153+u,23+v);}
  else second=min(second,f);
 }
 float edge=ease((root(second)-root(d))*5);
 return V(root(sat(1-2.2f*d))*edge,t,edge);
}
static void generateDetail(){
 for(int z=0,i=0;z<K;z++)for(int x=0;x<K;x++,i++){
  float u=x,v=z,a=rng(i+303),g=fb(u*.33f,v*.33f),n=fb(.14f*u+7,.14f*v),b=fb(u*.021f,v*.021f),f=fb(u*.069f+37,v*.069f);
  float h=(a-.5f)*.6f+(g-.5f)*.46f+(n-.5f)*.32f,val=a*.36f+n*.17f+.24f*b+.23f*f;
  if(mat==0){
   v3 chip=stone(.43f*u,.43f*v);
   h+=chip.x*.33f+.55f*(f-.5f);
   val=.25f*val+.19f*chip.y+.29f*a+.27f*b;
   float rare=ease((chip.y-.961f)*25)*chip.z;
   h+=rare*.78f;val-=rare*.41f;
  }else if(mat<=2){
   float frost=fb(.026f*u+.29f*f,.11f*v+.34f*b);
   h=.33f*h+.42f*(n-.5f)+.48f*(frost-.5f)+.55f*(b-.5f);
   val=.24f*a+.54f*f+.22f*g;
   h+=.46f*ease((n-.66f)*6);
  }else if(mat==3||mat==4||mat==7){
   float size=mat==3?13:mat==4?8:4.3f;
   v3 chip=stone((u+1.72f*g)/size,(v+1.44f*n)*1.14f/size);
   v3 tiny=stone(u*.29f,v*.29f);
   float mask=ease((chip.y-.18f)*6);
   float clast=mix(tiny.x*.34f,chip.x*(.49f+.62f*chip.y),mask);
   h=.19f*h+clast-.28f;
   val=.43f*(mask*chip.y+(1-mask)*tiny.y)+.10f*g+.42f*clast+.23f*b;
   if(mat==4){h+=.60f*(f-.5f)+.46f*h+.35f*(n-.5f);val=.63f*val+.31f*n;}
  }else{
   float lumps=fb(u*.046f+.55f*f,v*.054f+1.1f*b);
   h=h*.21f+.80f*(lumps-.5f)+.48f*(g-.5f)+.54f*(f-.5f);
   if(mat==6)h+=.77f*ease((f-.66f)*5);
   val=.48f*val+.52f*lumps;
  }
  detail[i]=Q(h*p[11],0,0,sat(val));
 }
 for(int z=0,i=0;z<K;z++)for(int x=0;x<K;x++,i++){
   detail[i].y=(detail[i+(x<K-1)].x-detail[i-(x>0)].x)*2;
   detail[i].z=(detail[i+(z<K-1)*K].x-detail[i-(z>0)*K].x)*2;
 }
}
static float lightSample(float x,float z){
 int ix=fl(x),iz=fl(z);
 float a=frac1(x),b=frac1(z);
 return mix(mix(height(ix,iz),height(ix+1,iz),a),mix(height(ix,iz+1),height(ix+1,iz+1),a),b);
}
// Store irradiance and occlusion with the moving columns. Camera changes
// reuse them. A stroke only invalidates its own rows and the lighting halo.
EXPORT(refresh) void refresh(int relight){
 int lo=relight?0:dirtyLo,hi=relight?D-1:dirtyHi;
 if(lo>hi){meters[14]=D;meters[15]=-1;return;}
 float lx=rig.key.x,lz=rig.key.z,inv=1/max(.01f,root(lx*lx+lz*lz));
 lx*=inv;lz*=inv;
 float ls=rig.key.y*inv;
 int extent=(int)min(84,1+32/max(.001f,ls));
 int top=max(0,lo-max(13,extent*max(0,lz)+2)),bot=min(D-1,hi+max(13,extent*max(0,-lz)+2));
 double solid=0,water=0,vol=0,original=0,sumDef=0,up=0;
 float deepest=-1,highest=-1,tall=0,densest=0,far=0,tanMax=0;
 int deep=0;
 for(int z=0,i=0;z<D;z++)for(int x=0;x<D;x++,i++){
   Column c=bed[i];float h=c.h;
   float diff=h-initial[i],comp=packed(c);
   float den=p[0]*c.s/h;
   if(-diff>deepest){deepest=-diff;deep=i;}
   highest=max(highest,diff);tall=max(h,tall);densest=max(den,densest);
   if(diff>.2f)far=max(far,root(square(x-95.5f)+square(z-95.5f)));
   if(x+1<D)tanMax=max(tanMax,abs(c.h-bed[i+1].h));
   if(z+1<D)tanMax=max(tanMax,abs(c.h-bed[i+D].h));
   solid+=c.s;water+=c.w;vol+=h;original+=initial[i];
   sumDef+=max(0,-diff);up+=max(0,diff);
   if(z<top||z>bot)continue;
   float dx=(height(x+1,z)-height(x-1,z))*.5f,dz=(height(x,z+1)-height(x,z-1))*.5f;
   float ao=0;
   for(int j=0;j<8;j++){
    int ax=(int[]){1,-1,0,0,1,1,-1,-1}[j],az=(int[]){0,0,1,-1,1,-1,-1,1}[j];
    float v=0;
    for(int k=1;k<=12;k*=2)v=max(v,(height(x+ax*k,z+az*k)-h-.08f)/k);
    if(j>3)v*=.707f;
    ao+=v/(.84f+v);
   }
   float horizon=0;
   for(float d=1;d<=extent;d+=1+fl(d*.18f)){
    float a=x+d*lx,b=z+d*lz;
    if(a<0||b<0||a>=D||b>=D)break;
    horizon=max(horizon,(lightSample(a,b)-h-.15f)/d);
   }
   float vis=1-ease(.5f+(horizon-ls)/(.19f+.26f*ls));
   float occ=max(.21f,1-ao*.175f);
   field[i].state=Q(h,comp,saturation(c),peak[i]);
   field[i].slope=Q(dx,dz,occ,diff);
   // Visibility stored separately so it interpolates continuously.
   light[i]=vis;
 }
 meters[0]=solid*.000000125*p[0];meters[1]=water*.000125;
 meters[2]=((solid-startSolid)-inputSolid)*p[0]*.000125;
 meters[3]=((water-startWater)-inputWater)*.125;
 meters[4]=solid*p[0]/vol;meters[5]=1-solid/vol;
 meters[6]=deepest*5;meters[7]=highest*5;meters[8]=densest;
 meters[9]=deep;meters[10]=sumDef*.000125;meters[11]=up*.000125;
 meters[12]=(original-vol)*.000125;meters[13]=stampId;
 meters[14]=top;meters[15]=bot;meters[16]=firstDensity;
 meters[17]=far;meters[18]=tanMax;meters[19]=tall;
 meters[22]=closedPores*.000125;
 meters[20]=inputSolid*p[0]*.000000125;meters[21]=inputWater*.000125;
 dirtyLo=D;dirtyHi=-1;
}

#include "ground-render.c"
