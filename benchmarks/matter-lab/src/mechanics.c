// Bonded polyhedra, nondimensional mechanical units. Fixed substeps.
// Centre-of-mass translation and quaternion rotation. Compression is negative.
typedef float v3 __attribute__((ext_vector_type(3)));
typedef float v4 __attribute__((ext_vector_type(4)));
typedef unsigned int u32;
#define V(x,y,z) ((v3){x,y,z})
#define Q(x,y,z,w) ((v4){x,y,z,w})
#define EX(fn) __attribute__((export_name(#fn)))
#define max __builtin_fmaxf
#define min __builtin_fminf
#define root __builtin_sqrtf
#define ab __builtin_fabsf
#define fl __builtin_floorf
static float clamp(float x,float a,float b){return max(a,min(b,x));}
static float sat(float a){return clamp(a,0,1);}
static float mix(float a,float b,float k){return a+(b-a)*k;}
static float smooth(float x){x=sat(x);return x*x*(3-2*x);}
static float dot(v3 a,v3 b){v3 c=a*b;return c.x+c.y+c.z;}
static v3 cross(v3 a,v3 b){return a.yzx*b.zxy-a.zxy*b.yzx;}
static float len(v3 a){return root(dot(a,a));}
static v3 norm(v3 a){return a*(1/max(len(a),.000001f));}
static v3 rotate(v4 q,v3 v){v3 t=cross(q.xyz,v)*2;return v+t*q.w+cross(q.xyz,t);}
static v3 limit(v3 v,float m){float l=dot(v,v);if(l>m*m)return v*(m/root(l));return v;}
#define N 2048
#define M 18000
typedef struct{v4 p,q,info,ref;} Render; // xyz scale, quaternion, temp/stress/damage/ice, rest xyz tint
typedef struct{float x,y,z,flaw,grain,rho,surface,base,top,inside,outside,voids;} Data;
typedef struct{v3 vel,omega,force,moment;float heat,ice,loss,crush,stress,peak,porosity,stiff,duct,damage,degree,freeScale,rad,volume;} Body;
typedef struct{float a,b,area,noise;} Pair;
typedef struct{v3 arm;float mod,elastic,yield,inv,damage,shrink,weight;int dead;} Link;
typedef struct{float thermal,stiff,duct,ice;} Curve;
static Data seeds[N];static Pair pairs[M];static Body b[N];static Link link[M];static Render show[N];
static Curve table[1025];static float params[32],report[32];static int parent[N],size[N],first[16384],next[N],split[M];
static float neighborHeat[N],heatWeight[N];
static int n,m,mat,form,frame,broken,openCount,slideCount,crushCount,firstTick;
static float height,width,air,moisture,stiffness,pressure,vent,load,depth,pressWork,plastic,ice,poros,sep;
EX(seeds_ptr) Data *seeds_ptr(){return seeds;}
EX(pairs_ptr) Pair *pairs_ptr(){return pairs;}
EX(poses) Render *poses(){return show;}
EX(curves) Curve *curves(){return table;}
EX(args) float *args(){return params;}
EX(stats) float *stats(){return report;}
EX(split_ptr) int *split_ptr(){return split;}
static v3 pos(int i){return show[i].p.xyz;}
static v3 ref(int i){return show[i].ref.xyz;}
static int find(int i){while(parent[i]!=i){parent[i]=parent[parent[i]];i=parent[i];}return i;}
static void merge(int a,int c){a=find(a);c=find(c);if(a==c)return;if(size[a]<size[c]){int z=a;a=c;c=z;}parent[c]=a;size[a]+=size[c];}
static int bin(int x,int y,int z){return ((u32)x*73856093u^(u32)y*19349663u^(u32)z*83492791u)&16383;}
static void collect(){
 int groups=0,biggest=0,pieces=0;
 float heat=0,gas=0,solid=0,peak=0,lateral=0,kinetic=0,collapse=0,radius=0;
 for(int i=0;i<n;i++){parent[i]=i;size[i]=1;}
 for(int k=0;k<m;k++)if(!link[k].dead)merge((int)pairs[k].a,(int)pairs[k].b);
 for(int i=0;i<n;i++){
  Body *s=b+i;v3 p=pos(i),r=ref(i);
  if(parent[i]==i){groups++;if(size[i]>biggest)biggest=size[i];if(size[i]>=4)pieces++;}
  float f=sat(s->damage/max(.001f,s->degree));
  show[i].info=Q(s->heat,s->peak,f,s->ice);
  heat+=s->heat;peak=max(peak,s->peak);ice+=s->ice;gas+=s->porosity;collapse+=s->crush;
  float a=s->freeScale;solid+=a*a*a;
  if(form==3)radius+=root(p.x*p.x+p.z*p.z)/max(.1f,root(r.x*r.x+r.z*r.z));
  if(ab(r.y)<.15f*height)lateral+=len(V(p.x-r.x,0,p.z-r.z));
  kinetic+=dot(s->vel,s->vel)+.17f*dot(s->omega,s->omega);
 }
 report[0]=frame;report[1]=broken;report[2]=openCount;report[3]=slideCount;report[4]=crushCount;
 report[5]=groups;report[6]=biggest;report[7]=pieces;report[8]=heat/n;report[9]=ice/n;report[10]=gas/n;
 report[11]=solid/n-1;report[12]=peak;report[13]=pressure;report[14]=vent;report[15]=depth;
 report[16]=pressWork;report[17]=kinetic/n;report[18]=collapse/n;report[19]=radius/n;report[20]=lateral/n/.3f;
 report[21]=firstTick;report[22]=load;report[23]=plastic;report[24]=sep;
}
EX(init) void init(int count,int edges,int type,int shape,float w,float h,float por){
 n=count;m=edges;mat=type;form=shape;width=w;height=h;air=por;
 for(int i=0;i<32;i++)report[i]=0;
 frame=broken=openCount=slideCount=crushCount=firstTick=0;pressure=load=vent=depth=pressWork=ice=plastic=sep=0;
 for(int i=0;i<n;i++){
  Data d=seeds[i];b[i]=(Body){0};b[i].heat=20;b[i].freeScale=1;b[i].porosity=d.voids;
  b[i].rad=.414f*(.94f+.12f*d.grain);
  show[i].p=Q(d.x,d.y,d.z,1);show[i].q=Q(0,0,0,1);show[i].ref=Q(d.x,d.y,d.z,d.grain);
 }
 for(int k=0;k<m;k++){
  Pair p=pairs[k];int i=p.a,j=p.b;v3 d=ref(j)-ref(i);float l=max(.1f,len(d));
  Link *s=link+k;*s=(Link){0};s->arm=d*.5f;s->inv=1/l;
  float axial=ab(d.x/l);axial*=axial;
  float weak=.64f+.68f*p.noise,porous=1-.54f*(seeds[i].voids+seeds[j].voids);
  float seam=ab(seeds[i].rho-seeds[j].rho);
  s->weight=max(.002f,p.area);
  s->mod=s->weight*(mat==0?1.1f+2.6f*axial:mat==1?3.2f:mat==2?4.4f:2.85f)*porous/l;
  s->elastic=(mat==0?.031f+.048f*axial:mat==1?.034f:mat==2?.082f:.027f)*(1-.28f*seam)*weak*porous;
  s->yield=(mat==0?.087f:mat==1?.081f:mat==2?.15f:.063f)*weak*porous;
  b[i].degree+=s->weight;b[j].degree+=s->weight;split[k]=0;
 }
 collect();
}
static void temperature(){
 float matrixMean=0,airMean=0,iceMean=0,lossMean=0,scaleMean=0;
 int smaller=0,larger=0;
 float cold=params[0],wet=params[1],rate=params[2],tau=frame/(float)max(1,params[7]);
 float target=20+(cold-20)*smooth(tau*4);
 if(params[8]>.5f)target=mix(target,20,smooth((tau-1.0f)*1.5f));
 for(int i=0;i<n;i++){neighborHeat[i]=0;heatWeight[i]=0;b[i].peak=0;}
 for(int k=0;k<m;k++){
   if(link[k].dead)continue;
   int i=pairs[k].a,j=pairs[k].b;float a=pairs[k].area;
   float dif=(b[j].heat-b[i].heat)*a;
   neighborHeat[i]+=dif;neighborHeat[j]-=dif;heatWeight[i]+=a;heatWeight[j]+=a;
 }
 for(int i=0;i<n;i++){
   Body *s=b+i;Data d=seeds[i];float pore=d.voids;
   float heat=s->heat+(mat==2?.44f:mat==0?.16f:.27f)*neighborHeat[i]/max(.01f,heatWeight[i]);
   float transfer=sat(d.surface*.46f+s->damage*.4f);
   heat+=sat(rate*(.0006f+transfer*.115f+pore*.004f))*(target-heat);
   s->heat=heat;
   float u=clamp((heat+200)*2.56f,0,1023.999f);int j=(int)u;float f=u-j;
   Curve a=table[j],c=table[j+1];
   float nextIce=wet*mix(a.ice,c.ice,f);
   s->ice+=.18f*(nextIce-s->ice);
   s->porosity=max(0,pore-s->crush);
   float matrix=mix(a.thermal,c.thermal,f)*(1.12f-.24f*d.rho);
   float gas=s->porosity*(1-wet)*(heat-20)*.00092f;
   float frost=s->porosity*s->ice*(mat==0?.29f:.19f);
   s->freeScale=max(.76f,1+matrix+gas+frost-s->crush*.31f);
   matrixMean+=matrix;airMean+=gas;iceMean+=frost;lossMean-=s->crush*.31f;
   scaleMean+=s->freeScale-1;smaller+=s->freeScale<.9999667f;larger+=s->freeScale>1.0000333f;
   s->stiff=mix(a.stiff,c.stiff,f);
   s->duct=mix(a.duct,c.duct,f);
   show[i].p.w=s->freeScale;
 }
 report[25]=matrixMean/n;report[26]=airMean/n;report[27]=iceMean/n;report[28]=lossMean/n;
 report[29]=scaleMean/n;report[30]=smaller;report[31]=larger;
}
static void bonds(){
 for(int k=0;k<m;k++){
   Link *s=link+k;if(s->dead)continue;
   int i=pairs[k].a,j=pairs[k].b;Body *a=b+i,*c=b+j;
   v3 u=rotate(show[i].q,s->arm),v=rotate(show[j].q,-s->arm);
   v3 normal=norm(u-v);
   u*=a->freeScale;v*=c->freeScale;
   v3 gap=pos(j)-pos(i)+v-u;
   v3 dv=c->vel-a->vel+cross(c->omega,v)-cross(a->omega,u);
   float h=dot(gap,normal),strain=h*s->inv+s->shrink;
   v3 shear=gap-normal*h;
   float slip=len(shear)*s->inv;
   float duct=(a->duct+c->duct)*.5f;
   float lost=max(a->damage/a->degree,c->damage/c->degree);
   duct*=max(.32f,1-.74f*lost)*(.76f+.24f*min(1,s->weight*3));
   float tension=s->elastic*duct*params[3]*(mat==0?1.55f:1.16f),comp=s->yield*params[3]*(.68f+.32f*duct);
   float aperture=max(0,strain)/tension,slide=slip/(tension*1.55f),crushing=max(0,-strain)/comp;
   float ratio=root(aperture*aperture+slide*slide+crushing*crushing);
   a->peak=max(a->peak,ratio);c->peak=max(c->peak,ratio);
   if(crushing>.52f){
     float left=min(.8f*(a->porosity+c->porosity),.32f)-s->shrink;
     float ds=max(0,min(left,(crushing-.52f)*.003f));
     if(ds>0){
       s->shrink+=ds;plastic+=ds*s->weight;
       a->crush=min(seeds[i].voids,a->crush+ds*s->weight/a->degree);
       c->crush=min(seeds[j].voids,c->crush+ds*s->weight/c->degree);
     }
   }
   if(ratio>1){
     s->damage+=min(1.0f,(ratio-1)*.25f+.013f);
     if(s->damage>=1){
       s->dead=frame;split[k]=frame;broken++;if(!firstTick)firstTick=frame;
       if(crushing>=max(aperture,slide))crushCount++;else if(slide>aperture)slideCount++;else openCount++;
       a->damage+=s->weight;c->damage+=s->weight;
       sep+=s->weight;
       continue;
     }
   }
   float coef=s->mod*(1-.73f*s->damage)*.5f*(a->stiff+c->stiff);
   float damp=.176f*root(coef)*min(1,s->weight*4);
   v3 force=(normal*(h+s->shrink/s->inv)+shear*(mat==2?.58f:.42f))*coef+dv*damp;
   a->force+=force;c->force-=force;
   v4 qa=show[i].q,qc=show[j].q;
   v3 twist=(qc.xyz*qa.w-qa.xyz*qc.w+cross(qa.xyz,qc.xyz));
   v3 torque=twist*(.066f*coef)+(c->omega-a->omega)*(.08f*damp);
   a->moment+=cross(u,force)+torque;c->moment-=cross(v,force)+torque;
 }
}
static void contacts(){
 for(int j=0;j<16384;j++)first[j]=-1;
 for(int i=0;i<n;i++){
   v3 p=pos(i);int x=fl(p.x),y=fl(p.y),z=fl(p.z);Body *a=b+i;
   for(int u=x-1;u<=x+1;u++)for(int v=y-1;v<=y+1;v++)for(int w=z-1;w<=z+1;w++){
     for(int j=first[bin(u,v,w)];j!=-1;j=next[j]){
       v3 d=p-pos(j);float len2=dot(d,d);if(len2>=.81f)continue;
       Body *c=b+j;
       float rad=min(a->rad+c->rad,.82f*len(ref(i)-ref(j)));
       if(len2>=rad*rad||len2<1e-10f)continue;
       float l=root(len2);v3 dir=d/l,vel=a->vel-c->vel;
       float speed=dot(vel,dir);
       float reaction=max(0,10*(rad-l)-.88f*speed);
       v3 f=dir*reaction-limit((vel-dir*speed)*.35f,.35f*reaction);
       a->force+=f;c->force-=f;
     }
   }
   int slot=bin(x,y,z);next[i]=first[slot];first[slot]=i;
 }
}
static void drive(){
 float tau=frame/max(1,params[7]);
 float progress=smooth(tau),pulse=smooth(tau*1.8f);
 if(params[8]>.5f){progress*=1-smooth((tau-1)*1.5f);pulse*=1-smooth((tau-1)*1.5f);}
 load=params[4]*progress;depth=load*(form==0?width:height);
 if(form==3){
   // A connected path of failed contacts from the cavity to the exterior vents it.
   for(int i=0;i<n;i++){parent[i]=i;size[i]=1;}
   for(int k=0;k<m;k++)if(link[k].dead)merge((int)pairs[k].a,(int)pairs[k].b);
   int leak=0;
   for(int i=0;i<n;i++)if(seeds[i].inside>0)size[find(i)]=-1;
   for(int i=0;i<n;i++)if(seeds[i].outside>0&&size[find(i)]<0)leak++;
   if(leak>0)vent+=min(.061f,.013f+.00014f*leak)*(1-vent);
   pressure=(params[5]-params[6])*pulse*(1-vent);
 }else pressure=0;
}
static void integrate(float dt){
 float ground=-height*.5f-(form==0?width*.285f:0);
 float sum=0;
 for(int i=0;i<n;i++){
   Body *a=b+i;v3 p=pos(i),r=ref(i);
   Data d=seeds[i];v3 f=a->force;
   float exposed=0;
   if(form==3){
     v3 radial=norm(V(r.x,0,r.z));
     exposed=pressure>0?d.inside:d.outside;
     f+=rotate(show[i].q,radial)*(pressure*.25f*exposed);
   }
   float dy=p.y-r.y;
   float bottom=ground+a->rad;
   int support=0;
   if(form==0){
     if(ab(ab(p.x)-.386f*width)<width*.05f&&ab(p.z)<height*.67f&&d.base>0){bottom=r.y;support=1;}
   }else if(d.base>0)bottom=r.y;
   if(p.y<bottom){
     float reaction=max(0,(bottom-p.y)*14-1.85f*a->vel.y);
     f.y+=reaction;
     f-=limit(V(a->vel.x,0,a->vel.z)*1.6f,reaction*.6f);
     a->omega*=.947f;
   }
   if(form==2){
      if(d.top>0||d.base>0){f.x+=7*(r.x-p.x)-1.8f*a->vel.x;f.z+=7*(r.z-p.z)-1.8f*a->vel.z;}
   }
   if(form!=3||params[4]>0){
     if((form!=0||ab(p.x)<width*.061f)&&ab(p.x)<width*.61f&&ab(p.z)<(form==0?height*.69f:width*.61f)){
       float down=(d.top>0?dy:p.y-height*.5f+a->rad)+depth;
       if(down>0&&down<1.95f){
         float reaction=max(0,down*12+1.9f*a->vel.y);
         f.y-=reaction;sum+=reaction;
         if(form==1)f-=limit(V(a->vel.x,0,a->vel.z)*.17f,reaction*.19f);
       }
     }
   }
   float mass=.83f+.34f*d.rho-.38f*d.voids;
   a->vel=limit((a->vel+f*(dt/mass))*.9985f,1.9f);
   a->omega=limit((a->omega+a->moment*(dt*4.7f/mass))*.985f,1.7f);
   v4 q=show[i].q;v3 t=(a->omega*q.w+cross(a->omega,q.xyz))*(dt*.5f);
   q+=Q(t.x,t.y,t.z,-dot(a->omega,q.xyz)*dt*.5f);
   show[i].q=q*(1/root(dot(q.xyz,q.xyz)+q.w*q.w));
   show[i].p.xyz=p+a->vel*dt;
 }
 pressWork=sum;
}
EX(step) void step(){
 frame++;ice=0;
 temperature();drive();
 for(int j=0;j<8;j++){
  for(int i=0;i<n;i++){
    b[i].force=V(0,-(form==0?.00032f:.0017f)*params[9]*smooth(frame/18.f),0);b[i].moment=V(0,0,0);
  }
  bonds();contacts();integrate(.084f);
 }
 collect();
}
EX(snapshot) void snapshot(int tick){
 for(int k=0;k<m;k++)split[k]=link[k].dead>0&&link[k].dead<=tick?link[k].dead:0;
}

#include "raster.c"
