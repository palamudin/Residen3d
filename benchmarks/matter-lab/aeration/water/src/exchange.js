// Water 03. Every physical quantity below is in simulation units unless
// explicitly converted. One unit parcel occupies 1/4 h³ and carries 4096
// quanta. Integer transfers allow a full inventory across three solvers.
const MICRO=W_SIM.replace(/^.*var<storage,read> AP:.*$/m,'')+`
struct Bead {pos:vec3f,mass:f32,v:vec3f,age:f32}
struct Bin {q:atomic<i32>,x:atomic<i32>,z:atomic<i32>,w:atomic<i32>}
struct Hit {q:atomic<i32>,x:atomic<i32>,y:atomic<i32>,z:atomic<i32>}
@group(0) @binding(2) var<storage,read> wet:array<vec4f>;
fn reach(xz:vec2i)->i32{
  let n=4*i32(S.nz);
  return clamp(xz.x,0,4*i32(S.nx)-1)*n+((xz.y+n)%n);
}
fn wrapz(z:f32)->f32{return z-floor(z/S.nz)*S.nz;}
fn diameter(q:f32)->f32{return pow(q*(.477464829/4096.),1./3.);}
fn sampleWet(p:vec3f)->vec4f{
  let a=vec3i(floor(p));
  return wet[cidx(clamp(a.x,0,i32(S.nx)-1),clamp(a.y,0,i32(S.ny)-1),a.z)];
}
`;
const BED_TRANSFER=`
@group(0) @binding(5) var<storage,read_write> mat:array<Bin>;
fn land(i:i32,q:i32,v:vec2f){
  if(q<=0){return;}
  atomicAdd(&mat[i].q,q);
  atomicAdd(&mat[i].x,i32(round(f32(q)*v.x)));
  atomicAdd(&mat[i].z,i32(round(f32(q)*v.y)));
}
`;
// Return drops to an occupied APIC cell or to the exact bed contact.
// Rebuild the free list before issuing any new split requests.
const W_FLIGHT=MICRO+BED_TRANSFER+`
@group(0) @binding(1) var<storage,read_write> beads:array<Bead>;
@group(0) @binding(3) var<storage,read_write> pool:array<atomic<u32>>;
@group(0) @binding(6) var<storage,read> owner:array<i32>;
@group(0) @binding(7) var<storage,read_write> hits:array<Hit>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;if(i>=u32(S.sprayCap)){return;}
  var d=beads[i];
  if(d.mass>0.){
    let D=diameter(d.mass);
    let vel=length(d.v)*S.ms;
    let Re=max(.0001,vel*(D*S.ms*S.sec)/.0000151);
    let cd=select(24./Re*(1.+.15*pow(Re,.687)),.44,Re>=1000.);
    // Stable semi-implicit drag in still air. Substep the contact test.
    let loss=.75*(1.204/998.2)*cd*length(d.v)/D;
    d.v=(d.v-vec3f(0.,S.g*S.dt,0.))/(1.+loss*S.dt);
    let nt=clamp(i32(ceil(length(d.v)*S.dt/.35)),1,8);
    let dt=S.dt/f32(nt);
    for(var j=0;j<nt;j++){
      d.age+=dt*S.sec;d.pos+=d.v*dt;
      d.pos.z=wrapz(d.pos.z);
      let wall=max(1.5,S.pistonX+.45);
      if(d.pos.x<wall){d.pos.x=wall;d.v.x=max(S.pistonV,d.v.x);}
      if(d.pos.x>S.nx-1.5){d.pos.x=S.nx-1.5;d.v.x=min(0.,d.v.x);}
      // No artificial ceiling on the spray.
      let here=reach(vec2i(floor(d.pos.xz*4.)));
      let bed=bedAt(d.pos.x,d.pos.z);
      let q=i32(d.mass);
      if(d.pos.y<=bed+.5*D || (d.pos.y<bed+.5*D+1.6 && d.v.y<=.05)){
        let water=f32(atomicLoad(&mat[here].q))/1024.;
        if(d.pos.y<=bed+water+.5*D){
          // Cover the footprint of the drop instead of leaving a tall
          // spike in a single fine cell. Preserve even the last quantum.
          let r=select(select(1,2,q>=128),4,q>=1024);
          let a=vec2i(floor(d.pos.xz*4.+select(.5,0.,r==1)))-r/2;
          for(var t=0;t<r*r;t++){
            let off=vec2i(t/r,t%r);
            let qty=(t+1)*q/(r*r)-t*q/(r*r);
            land(reach(a+off),qty,d.v.xz);
          }
          atomicAdd(&pool[6],1u);d.mass=0.;break;
        }
      }
      if(d.age>.0012&&d.pos.y<S.ny-1.&&d.pos.y>1.){
        let a=vec3i(floor(d.pos));let k=cidx(a.x,a.y,a.z);
        if(wet[k].x>.16&&owner[k]>0){
          let b=owner[k]-1;let momentum=vec3i(round(d.v*d.mass));
          atomicAdd(&hits[b].q,q);atomicAdd(&hits[b].x,momentum.x);
          atomicAdd(&hits[b].y,momentum.y);atomicAdd(&hits[b].z,momentum.z);
          atomicAdd(&pool[7],1u);d.mass=0.;break;
        }
      }
    }
    beads[i]=d;
  }
  if(d.mass<=0.){
    let r=atomicAdd(&pool[0],1u);atomicStore(&pool[16u+r],i);
  }
}`;
const SHORE_SUPPORT=`
// Trilinear fill at a fixed height above the continuous bed. A
// single floored lookup shifts by a full layer on almost-level shelves.
fn sectionFill(x:i32,z:i32,y:f32)->f32{
  let k=clamp(i32(floor(y-.5)),0,i32(S.ny)-2);
  let j=cidx(clamp(x,0,i32(S.nx)-1),k,z);
  return mix(wet[j].x,wet[j+i32(S.nz)].x,clamp(y-.5-f32(k),0.,1.));
}
fn supportFill(p:vec2f,y:f32)->f32{
  let a=vec2i(floor(p-.5));let f=fract(p-.5);
  let lo=mix(sectionFill(a.x,a.y,y),sectionFill(a.x+1,a.y,y),f.x);
  let hi=mix(sectionFill(a.x,a.y+1,y),sectionFill(a.x+1,a.y+1,y),f.x);
  return mix(lo,hi,f.y);
}
`;
const W_EXCHANGE=MICRO+BED_TRANSFER+WATER_LIFE+SHORE_SUPPORT+`
@group(0) @binding(1) var<storage,read_write> P:array<Particle>;
@group(0) @binding(3) var<storage,read_write> drops:array<Bead>;
@group(0) @binding(6) var<storage,read_write> pool:array<atomic<u32>>;
@group(0) @binding(7) var<storage,read> states:array<Grain>;
@group(0) @binding(8) var<storage,read_write> hits:array<vec4i>;
fn rand01(x:u32)->f32{
  var h=x*747796405u+2891336453u;
  h=((h>>((h>>28u)+4u))^h)*277803737u;
  return (f32(((h>>22u)^h)&0xffffffu)+.5)/16777216.;
}
fn storeChild(slot:u32,x:vec3f,v:vec3f,q:i32){
  let k=atomicLoad(&pool[16u+slot]);
  var p=x;p.z=wrapz(x.z);
  drops[k]=Bead(p,f32(q),v,0.);
}
// Allocate in opposite pairs. A truncated lognormal diameter spectrum is
// cubed into weights and normalized against a finite parent mass budget.
// Budgets below the new surface energy cost reduce the number of pairs.
fn scatter(seed:u32,x:vec3f,n:vec3f,v:vec3f,scale:f32,q:i32,ground:bool)->bool{
  if(q<=0){return false;}
  let we=S.rho0*scale*scale*diameter(f32(q))/max(1.e-7,S.sigma);
  let desired=select(1.+.16*we,1.+.042*we,ground);
  let capacity=select(12,32,ground);
  let maxArea=pow(1.+select(.50,.70,ground)*we/12.,3.);
  let pairs=max(0,min(q/4,i32(min(f32(capacity),min(desired,.5*maxArea)))));
  // A ligament can afford thin end caps before it can split in half.
  // Two satellites of fractional mass f add at most 2*f^(2/3) area.
  let tip=select(0,i32(floor(f32(q)*pow(min(.16,we/48.),1.5))),!ground&&pairs==0);
  let count=select(u32(max(1,2*pairs)),3u,tip>0);
  let start=atomicAdd(&pool[1],count);
  if(start+count>atomicLoad(&pool[0])){atomicAdd(&pool[8],1u);return false;}
  atomicAdd(&pool[4],count);atomicAdd(&pool[5],u32(q));
  if(pairs==0&&tip==0){storeChild(start,x,v,q);return true;}
  let axis=select(vec3f(0.,1.,0.),vec3f(0.,0.,1.),abs(n.y)>.92);
  let e=normalize(cross(n,axis));let b=cross(n,e);
  if(tip>0){
    let phi=6.2831853*rand01(seed+7u);
    let axisTip=cos(phi)*e+sin(phi)*b;
    let offset=.5*(diameter(f32(q-2*tip))+diameter(f32(tip)));
    let kick=.55*scale*axisTip;
    storeChild(start,x,v,q-2*tip);
    storeChild(start+1u,x+offset*axisTip,v+kick,tip);
    storeChild(start+2u,x-offset*axisTip,v-kick,tip);
    return true;
  }
  var weights:array<f32,32>;var sum=0.;
  for(var j=0;j<pairs;j++){
    let s=seed+u32(j)*397u;
    let normal=sqrt(-2.*log(max(.00001,rand01(s+3u))))*cos(6.2831853*rand01(s+4u));
    let w=exp(1.23*clamp(normal,-1.8,1.8));
    weights[j]=w;sum+=w;
  }
  let phase=6.2831853*rand01(seed+7u);
  var left=q;var prefix=0.;var allocated=0;
  for(var j=0;j<pairs;j++){
    prefix+=weights[j];
    let to=i32(round(f32(q/2-pairs)*prefix/sum));
    let m=1+max(0,to-allocated);allocated=to;
    let sub=seed+u32(j)*157u;
    let angle=phase+2.39996323*f32(j)+.30*rand01(sub+9u);
    let dir=cos(angle)*e+sin(angle)*b;
    let lift=select(0.,min(1.32/S.ms,scale*(.085+.165*rand01(sub+1u))),ground);
    let kick=scale*select(.20,.13,ground)*(.55+.95*rand01(sub+2u));
    // Equal masses, opposite tangential momentum. Normal reaction at
    // impact is carried by the bed. An odd quantum can only be last.
    let m2=select(m,left-m,j+1==pairs);
    let off=select(.045,.37,ground);
    let origin=x+lift*n*.015;
    storeChild(start+u32(2*j),origin+dir*off,v+n*lift+dir*kick,m);
    storeChild(start+u32(2*j+1),origin-dir*off,v+n*lift-dir*kick*f32(m)/f32(max(m2,1)),m2);
    left-=m+m2;
  }
  return true;
}
fn retire(i:u32){
  let item=atomicAdd(&pool[2],1u);
  atomicStore(&pool[16u+u32(S.sprayCap)+item],i);
}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;if(i>=u32(S.n)){return;}
  var p=P[i];if(p.pos.y<0.){retire(i);return;}
  let add=hits[i];
  if(add.x>0){
    let m=p.m*4096.;p.v=(p.v*m+vec3f(add.yzw))/(m+f32(add.x));p.m+=f32(add.x)/4096.;
    P[i]=p;hits[i]=vec4i(0);
  }
  let loc=p.pos;let bottom=bedAt(loc.x,loc.z);
  let above=loc.y-bottom;
  let field=sampleWet(loc);let k=states[i].code&7u;
  let thin=above<.88&&supportFill(loc.xz,bottom+1.62)<.29;
  // Eligible detached water must have no well-supported neighbour. The
  // bulk and interior of dense spray remain on the pressure grid.
  let loose=above>1.22&&field.x<.24&&k>=4u&&S.kind!=1.;
  if(!thin&&!loose){return;}
  let q=i32(round(p.m*4096.));let seed=i*991u+u32(S.tick)*1664525u;
  if(loose){
    var support=0.;
    for(var j=0;j<6;j++){
      var dir=vec3f(0.);dir[j/2]=select(-1.,1.,(j&1)==1);
      support=max(support,sampleWet(loc+dir).x);
    }
    if(support>.35){return;}
    let speed=length(p.v);
    let opening=max(max(field.w,-p.fl),min(speed*.45,states[i].damage*.43/S.ms));
    let n=normalize(p.v+vec3f(.00001,0.,0.));
    if(!scatter(seed,loc,n,p.v,opening,q,false)){return;}
  }else{
    let n=bedN(loc.x,loc.z);
    let incoming=max(p.fl,max(0.,-dot(n,p.v)));
    if(above>max(.42,.5*diameter(f32(q))) && incoming>.10 && S.kind==1.){return;}
    if(above>.72&&S.kind!=1.&&(incoming*S.ms>.14||p.v.y*S.ms>.1)){return;}
    let tangent=p.v-dot(p.v,n)*n;
    let D=diameter(f32(q));let speed=incoming*S.ms;
    let Re=998.2*speed*D*S.ms*S.sec/.001005;
    let we=S.rho0*incoming*incoming*D/max(1.e-7,S.sigma);
    let c=vec2i(floor(loc.xz*4.));
    let H=clamp(f32(atomicLoad(&mat[reach(c)].q))/(1024.*D),0.,1.);
    // Dry impact K_M and wetted impact K_C, blended as a modelling prior.
    let dry=sqrt(we)*pow(max(.000001,Re),.25)/57.7;
    let Oh=sqrt(we)/max(.00001,Re);
    let wetK=we*pow(max(Oh,.00001),-.4)/(2100.+5880.*pow(H,1.44));
    let onset=mix(dry,wetK,smoothstep(0.,.1,H));
    var left=q;
    let eject=i32(floor(f32(q)*.16*smoothstep(1.,3.,onset)));
    if(eject>=4&&S.r0>=1.){
      let x=vec3f(loc.x,bottom+max(.16,.67*D*H),loc.z);
      if(scatter(seed,x,n,tangent,incoming,eject,true)){left-=eject;}
    }
    // The rest is a thin lamella. Redirect a fraction of normal impact
    // velocity into radial spread with a symmetric 4x4 footprint.
    let xz=vec2i(floor(loc.xz*4.+.5))-2;
    if(S.kind!=0.){
      // Identical footprints for both versions of the plate controls.
      for(var t=0;t<16;t++){
        let off=vec2i(t/4,t%4);
        let sub=(t+1)*left/16-t*left/16;
        let flow=tangent.xz+normalize(vec2f(off)-1.5)*min(.23*incoming,1.15/S.ms);
        land(reach(xz+off),sub,flow);
      }
    }else{
      // Smooth compact scatter. Clip the weight of high-side cells where
      // a projected lamella would place water in the solid. Prefix sums
      // allocate exactly the remaining quanta, even on steep slopes.
      var ww:array<f32,16>;var total=0.;
      for(var t=0;t<16;t++){
        let sub=xz+vec2i(t/4,t%4);
        let pt=(vec2f(sub)+.5)*.25;
        let frac=pt-loc.xz;
        let d=max(0.,1.-dot(frac,frac)*1.30);
        let w=d*smoothstep(-.10,.27,max(loc.y,bottom+.32)-bedAt(pt.x,pt.y));
        ww[t]=w;total+=w;
      }
      var prefix=0.;var assigned=0;
      for(var t=0;t<16;t++){
        let sub=xz+vec2i(t/4,t%4);
        let frac=(vec2f(sub)+.5)*.25-loc.xz;
        prefix+=ww[t];
        let to=select(clamp(i32(round(f32(left)*prefix/max(1.e-8,total))),assigned,left),left,t==15);
        let flow=tangent.xz+frac*min(.66*incoming,2.2/S.ms);
        land(reach(sub),to-assigned,flow);assigned=to;
      }
    }
    atomicAdd(&pool[9],1u);
  }
  p.pos.y=-4096.;p.m=0.;P[i]=p;retire(i);
}`;
// Recover a full APIC parcel from an over-thick column. Each invocation
// owns exactly one 4x4 patch. It reserves an inactive slot before removal.
const W_PICKUP=MICRO+WATER_LIFE+SHORE_SUPPORT+`
@group(0) @binding(1) var<storage,read_write> P:array<Particle>;
@group(0) @binding(3) var<storage,read_write> pool:array<atomic<u32>>;
@group(0) @binding(5) var<storage,read_write> mat:array<vec4i>;
@group(0) @binding(6) var<storage,read_write> states:array<Grain>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){
  let a=i32(id.x);let nz=i32(S.nz);if(a>=nz*i32(S.nx)){return;}
  let col=vec2i(a/nz,a%nz);let pos=vec2f(col)+.5;
  if(pos.x<max(S.pistonX+1.,2.)||pos.x>S.nx-2.){return;}
  let bed=bedC(col.x,col.y);
  let submerged=sectionFill(col.x,col.y,bed+1.62)>.46;
  if(S.kind==0.){
    // Estimate the extra hydrostatic load on the film from the most
    // recent bulk solve. The interface is one-way: keep the shallow
    // solver from draining down a deep pool as though it were an empty
    // cliff. A disconnected splash must not contribute a pressure head.
    var loads:array<f32,9>;
    for(var k=0;k<9;k++){
      let c=col+vec2i(k/3-1,k%3-1);
      let x=clamp(c.x,0,i32(S.nx)-1);
      let y=clamp(i32(floor(bedC(x,c.y)))-1,0,i32(S.ny)-6);
      let j=cidx(x,y,c.y);let nz1=i32(S.nz);
      var h=0.;var gate=1.;
      for(var u=0;u<6;u++){
        let f=wet[j+u*nz1].x;
        h+=f*gate;
        if(u>=2){gate*=smoothstep(.02,.30,f);}
      }
      loads[k]=h*smoothstep(.10,.60,h);
    }
    // Store the interpolated load in the free high bits of the carry
    // word. It changes pressure only. Liquid changes owner exclusively
    // through the integer transfers on the two sides of the interface.
    for(var t=0;t<16;t++){
      let d=vec2i(t/4,t%4);
      let pt=(vec2f(d)+.5)*.25+.5;
      let a=vec2i(floor(pt));let f=fract(pt);let i=3*a.x+a.y;
      let h=mix(mix(loads[i],loads[i+3],f.x),mix(loads[i+1],loads[i+4],f.x),f.y);
      let j=reach(col*4+d);
      mat[j].w=(mat[j].w&524287)|(i32(round(512.*h))<<19u);
    }
  }
  var q=0;
  for(var j=0;j<16;j++){q+=mat[reach(col*4+vec2i(j/4,j%4))].x;}
  if(q<select(20480,4096,submerged)){return;}
  let s=atomicAdd(&pool[3],1u);if(s>=atomicLoad(&pool[2])){return;}
  let slot=atomicLoad(&pool[16u+u32(S.sprayCap)+s]);
  var left=4096;var sum=q;var mv=vec2i(0);var center=vec2f(0.);
  for(var j=0;j<16;j++){
    let cell=col*4+vec2i(j/4,j%4);let f=reach(cell);var w=mat[f];
    if(w.x<=0){continue;}
    let take=min(w.x,i32(round(f32(left)*f32(w.x)/f32(sum))));
    let delta=vec2i(round(vec2f(w.yz)*f32(take)/f32(w.x)));
    mv+=delta;center+=(vec2f(cell)+.5)*(.25*f32(take));
    sum-=w.x;left-=take;w.x-=take;w.y-=delta.x;w.z-=delta.y;mat[f]=w;
  }
  let xz=center/4096.;let h=bedAt(xz.x,xz.y);
  let p=vec3f(xz.x,h+select(.92,.42,submerged),xz.y);
  P[slot]=Particle(p,1.,vec3f(f32(mv.x),0.,f32(mv.y))/4096.,0.,mat3x3f());
  states[slot]=Grain(slot,2u,0.,0.);atomicAdd(&pool[10],1u);
}`;
// Summary only. The samples are independent of renderer thresholds.
const W_FINE_MASS=`
struct D {x:vec3f,q:f32,v:vec3f,age:f32}
@group(0) @binding(0) var<storage,read> films:array<vec4i>;
@group(0) @binding(1) var<storage,read> spray:array<D>;
@group(0) @binding(2) var<storage,read_write> total:array<atomic<u32>>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid:vec3u){
  let i=gid.x;
  if(i<arrayLength(&films)){
    let q=films[i].x;
    if(q<0){atomicAdd(&total[16],1u);}
    if(q>0){atomicAdd(&total[10],u32(q));atomicAdd(&total[11],1u);atomicMax(&total[14],u32(q));}
  }
  if(i<arrayLength(&spray)){
    let d=spray[i];
    if(d.q>0.){
      atomicAdd(&total[12],u32(d.q));atomicAdd(&total[13],1u);
      if(any(abs(d.v)>vec3f(200.))||!(dot(d.x,d.x)>=0.)){atomicAdd(&total[16],1u);}
    }
  }
}`;
