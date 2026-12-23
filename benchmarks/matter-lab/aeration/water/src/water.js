// Matter Lab Live 0.11 → Water 01. Keep the 16-byte Grain record and the
// resident scalar tally. Liquid links are recomputed, with reversible memory.
// Index the water table by the six directional links, local fill and extension.
const WATER_LIFE=`
struct Grain {id:u32,code:u32,damage:f32,dose:f32}
struct Trace {a:atomic<u32>,d:atomic<u32>}
`;
const BRANCH_NAMES=['dry','bulk','sheet','ligament','drop','mistProxy'];
function liquidLaw(){
  // index = links(6 bits) | support(2) << 6 | stretch class(2) << 8.
  // The thresholds describe mesh-scale morphology, not molecular phase.
  const lut=new Uint32Array(1024);
  for(let k=0;k<lut.length;k++){
    const mask=k&63,density=k>>6&3,tear=k>>8;
    let links=0,dims=0;
    for(let i=0;i<6;i++)links+=mask>>i&1;
    for(let i=0;i<6;i+=2)dims+=((mask>>i&3)===3);
    let branch=2;
    if(density===3 && links>=5 && dims>=2)branch=1;
    else if(density===0 && links<=1)branch=tear===3?5:4;
    else if(density<=1 && links<=2 && dims===0)branch=tear>=3?5:4;
    else if(density<=1 && dims<=1 || density===2 && dims<=1 && links<=3 || tear>1 && links<=3)branch=3;
    lut[k]=branch;
  }
  return lut;
}
function waterUnits(mm,scale,tension,halfLife){
  // Match gravity, independently of wall-clock playback. One original
  // particle is one quarter of a rest-density cubic cell.
  const dx=Math.max(2,Math.min(100,mm||8))*scale*1e-3,gSim=.1/scale;
  const time=Math.sqrt(gSim*dx/9.81),velocity=dx/time;
  const sigma=tension*.001*RHO0/(998.2*velocity*velocity*dx);
  return {dx,time,velocity,sigma,kg:998.2*dx**3/RHO0,decay:Math.LN2*time/Math.max(.05,halfLife)};
}
const W_LIQUID=W_SIM+WATER_LIFE+`
struct Cell{vx:i32,vy:i32,vz:i32,m:i32}
@group(0) @binding(1) var<storage,read> G:array<Cell>;
@group(0) @binding(2) var<storage,read_write> Field:array<vec4f>;
@group(0) @binding(3) var<storage,read> Law:array<u32>;
@group(0) @binding(6) var<storage,read> mixture:array<vec4f>;
fn flow(c:Cell)->vec3f{return vec3f(dec(c.vx),dec(c.vy),dec(c.vz));}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){
  let i=i32(id.x);if(id.x>=arrayLength(&G)){return;}
  let c=G[i];let m=dec(c.m);let f=clamp(m/S.rho0,0.,1.);
  if(f<.003){Field[i]=vec4f(f,0.,0.,0.);return;}
  let nz=i32(S.nz);let ny=i32(S.ny);
  let x=i/(ny*nz);let y=(i/nz)%ny;let z=i%nz;
  
  let u=flow(c);
  var links=0u;var wideLinks=0u;var hi=f;var total=0.;var opening=0.;var impact=0.;var shear=0.;
  // A rigid translation contributes no stress. A rigid rotation has no
  // normal extension. Water returning to water supplies the impact term.
  for(var j=0u;j<6u;j++){
    var d=vec3i(0);d[j>>1u]=select(-1,1,(j&1u)==1u);
    if(x+d.x<0||x+d.x>=i32(S.nx)||y+d.y<0||y+d.y>=ny){continue;}
    let b=G[cidx(x+d.x,y+d.y,z+d.z)];
    let w=clamp(dec(b.m)/S.rho0,0.,1.);
    total+=w;hi=max(w,hi);
    let far=vec3i(x,y,z)+2*d;
    if(far.x>=0&&far.x<i32(S.nx)&&far.y>=0&&far.y<i32(S.ny)){
      let other=dec(G[cidx(far.x,far.y,far.z)].m)/S.rho0;
      if(other>.145&&w>.045){wideLinks|=1u<<j;}
    }
    if(w<.009){continue;}
    let dv=flow(b)-u;let normal=dot(dv,vec3f(d));
    let couple=smoothstep(.009,.12,min(f,w));
    let ext=max(0.,normal)*couple;
    opening=max(opening,ext);
    impact=max(impact,-normal*couple);
    shear=max(shear,length(dv-vec3f(d)*normal)*couple);
    // Compare stretching and interfacial resistance in the local frame.
    // Dense columns retain neighbours even during strong acceleration.
    let fast=ext*ext*S.rho0>max(4.*S.sigma,.025);
    if(w>=.18&&(!fast||min(f,w)>.48)){links|=(1u<<j);}
  }
  let expose=1.-smoothstep(.45,.84,total/6.);
  let eps=max(S.sigma,1.e-8);
  let We=min(1.e7,S.rho0*opening*opening/eps);
  let shearSI=shear*S.ms;
  let rate=smoothstep(.045,.32,opening*S.ms)*smoothstep(.4,9.,We)*expose;
  let edge=f32(y)+.5>bedC(x,z)+.95 && f32(x)>S.pistonX+1.25;
  // One-way sampling for material diagnostics. Gas is transported by W_AIR.
  let air=clamp((mixture[i].x+mixture[i].y)/max(.03,f),0.,1.);
  let strain=rate;
  let support=select(select(select(0u,1u,hi>.17),2u,hi>.47),3u,f>.62);
  let level=select(select(select(0u,1u,We>1.),2u,We>6.),3u,strain>.36);
  // A dense droplet can be the size of a whole first stencil.
  // Use its next shell to distinguish a small island from the interior.
  let small=wideLinks==0u&&f>.015&&hi>.1&&hi<.98&&edge;
  let idx=select(links|(support<<6u)|(level<<8u),64u|(min(level,2u)<<8u),small);
  let branch=Law[idx];
  Field[i]=vec4f(f,air,f32(branch),opening);
}`;
// The raw grid is sampled just before the last transport of a step. A
// separate pass gathers the new state of actual moving mass, without
// counting the mass of any ghost cell or a parcel twice.
const W_MASS=W_SIM+WATER_LIFE+`
@group(0) @binding(1) var<storage,read> P:array<Particle>;
@group(0) @binding(2) var<storage,read> grain:array<Grain>;
@group(0) @binding(3) var<storage,read_write> results:array<atomic<u32>>;
@group(0) @binding(6) var<storage,read> Field:array<vec4f>;
var<workgroup> hist:array<atomic<u32>,10>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid:vec3u,@builtin(local_invocation_index) lane:u32){
  if(lane<10u){atomicStore(&hist[lane],0u);}workgroupBarrier();
  let i=gid.x;
  if(i<u32(S.n)){
    let p=P[i];let g=grain[i];
    if(p.pos.y>=0.){
      let amount=u32(round(p.m*4096.));let k=g.code&7u;
      atomicAdd(&hist[0],amount);
      if(k>=1u&&k<=5u){atomicAdd(&hist[k],amount);}
      atomicAdd(&hist[6],u32(round(g.dose*p.m*512.)));
      let q=vec3i(floor(p.pos));let speed=Field[cidx(q.x,q.y,q.z)].w;
      atomicMax(&hist[7],bitcast<u32>(speed));atomicAdd(&hist[8],1u);
      if(any(abs(p.v)>vec3f(200.))||!(dot(p.v,p.v)>=0.)||k>5u){atomicAdd(&hist[9],1u);}
    }
  }
  workgroupBarrier();
  if(lane<10u){
    let v=atomicLoad(&hist[lane]);
    if(lane==7u){atomicMax(&results[lane],v);}else{atomicAdd(&results[lane],v);}
  }
}`;
