// Wet/dry finite volumes. Each original XZ cell has 16 independent columns.
// One mass quantum is 1/4096 of a base parcel. A base parcel has volume
// 1/4, so h = q * (1/4) / (4096 * 1/16) = q / 1024 in coarse cell lengths.
// State = (q, q*u, q*w, carry + pressure). Only the first three fields travel.
// Bits 0..15 are the fractional flux carry and 16..18 rotate the stencil.
// Bits 19..30 hold the overlying bulk head in units of 1/512 cell. The
// pickup pass rebuilds this scalar after F_COPY, also in dry film cells.
// Create scratch as a new zeroed storage buffer. F_COPY empties it each step.
const F_SHARED=`
struct FilmBucket {m:atomic<i32>, px:atomic<i32>, pz:atomic<i32>, bits:atomic<i32>}
@group(0) @binding(2) var<storage,read_write> filmOut:array<FilmBucket>;
`;
const F_STEP=W_SIM+F_SHARED+`
@group(0) @binding(1) var<storage,read> filmIn:array<vec4i>;
fn filmAdd(j:i32, m:i32, impulse:vec2i){
  atomicAdd(&filmOut[j].m,m);
  atomicAdd(&filmOut[j].px,impulse.x);
  atomicAdd(&filmOut[j].pz,impulse.y);
}
fn filmDir(j:i32)->vec2i{
  var dirs=array<vec2i,8>(vec2i(1,0),vec2i(1,1),vec2i(0,1),vec2i(-1,1),
                         vec2i(-1,0),vec2i(-1,-1),vec2i(0,-1),vec2i(1,-1));
  return dirs[j];
}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id:vec3u){
  if(id.x>=arrayLength(&filmIn)){return;}
  let i=i32(id.x);let a=filmIn[i];
  if(a.x<=0){return;}
  let q=f32(a.x);let h=q/1024.;
  let shape=vec2i(i32(S.nx),i32(S.nz))*4;
  let p=vec2i(i/shape.y,i%shape.y);
  let xz=(vec2f(p)+.5)*.25;
  let bed=bedAt(xz.x,xz.y);let surface=bed+h+f32(a.w>>19u)/512.;
  var to:array<i32,8>;
  var delta:array<f32,8>;
  var sill:array<f32,8>;
  var grad=vec2f(0.);
  var slope=vec2f(0.);
  // Isotropic nine-point gradient. Closed X faces and periodic Z.
  for(var k=0;k<8;k++){
    let d=filmDir(k);
    let t=p+d;
    if(t.x<0||t.x>=shape.x){to[k]=-1;continue;}
    let j=t.x*shape.y+((t.y+shape.y)%shape.y);
    let pos=(vec2f(t)+.5)*.25;
    let b=bedAt(pos.x,pos.y);
    let eta=b+f32(filmIn[j].x)/1024.+f32(filmIn[j].w>>19u)/512.;
    to[k]=j;
    delta[k]=min(h,max(0.,surface-eta));
    sill[k]=max(0.,b-surface);
    let w=select(4.,1.,(k&1)!=0);
    let g=vec2f(d)*(w/3.);
    // A dry bank above the free surface exerts no hydraulic head.
    grad+=g*select(eta-surface,0.,b>surface&&filmIn[j].x==0);
    slope+=g*(b-bed);
  }
  // Project gravity onto the local bed tangent. Compute laminar film
  // drag implicitly, so a vanishing depth damps instead of reversing v.
  let dH=grad-slope*dot(grad,slope)/(1.+dot(slope,slope));
  let depthM=max(2.e-5,h*S.ms*S.sec);
  let drag=3.e-6*S.sec/(depthM*depthM)+1.5*S.fric;
  var vel=(vec2f(a.yz)/q-S.dt*S.g*dH)/(1.+S.dt*drag);
  if((p.x==0&&vel.x<0.)||(p.x==shape.x-1&&vel.x>0.)){vel.x=0.;}
  // Depth-wave regularization uses the finite-depth gravity/capillary
  // phase speed c^2=(g/k + sigma*k/rho)*tanh(k*h), k=1/dx.
  // It damps short grid waves. It does not impose a static contact angle.
  let c=sqrt(max(0.,(.25*S.g+4.*S.sigma/S.rho0)*tanh(4.*h)));
  // A deep, recently deposited column can move as a long gravity
  // wave before pickup. Keep the original flat-plate controls unchanged.
  let uWave=select(c,max(c,sqrt(S.g*max(0.,h-.10))),S.kind==0.);
  var flux:array<f32,8>;var total=0.;
  for(var k=0;k<8;k++){
    if(to[k]<0){continue;}
    let d=vec2f(filmDir(k));
    let w=select(4.,1.,(k&1)!=0)/6.;
    let forward=max(0.,dot(vel,d));
    // Do not advect over a dry rise without enough normal kinetic head.
    let u=sqrt(max(0.,forward*forward-2.*S.g*sill[k]*dot(d,d)));
    flux[k]=4.*S.dt*w*(u+.5*uWave*delta[k]/h);
    total+=flux[k];
  }
  // Limit the combined outgoing fraction. Integer prefix differences
  // distribute exactly the emitted quanta and avoid rounding mass away.
  // The carry changes the first face tried so small flows avoid a bias.
  let factor=q*min(1.,.94/max(total,.000001));
  var spare=a.x;
  let phase=(a.w>>16u)&7;
  let spin=(phase+((p.x*3+p.y*5)&7))&7;
  var accu=f32(a.w&65535)/65536.;
  var emitted=0;
  var rem=vec2i(round(q*vel));
  for(var kk=0;kk<8;kk++){
    let k=(kk+spin)&7;
    if(to[k]<0||flux[k]<=0.){continue;}
    accu+=flux[k]*factor;
    let out=min(spare,max(0,i32(floor(accu))-emitted));
    if(out>0){
      let transfer=select(vec2i(round(f32(out)*vel)),rem,out==spare);
      filmAdd(to[k],out,transfer);
      emitted+=out;spare-=out;rem-=transfer;
    }
  }
  if(spare>0){
    filmAdd(i,spare,rem);
    if(total>0.){
      let f=i32(fract(accu)*65536.);
      atomicStore(&filmOut[i].bits,(((phase+1)&7)<<16u)|f);
    }
  }
}`;
const F_COPY=W_SIM+F_SHARED+`
@group(0) @binding(1) var<storage,read_write> filmIn:array<vec4i>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id:vec3u){
  let i=id.x;
  if(i>=arrayLength(&filmIn)){return;}
  filmIn[i]=vec4i(atomicExchange(&filmOut[i].m,0),atomicExchange(&filmOut[i].px,0),
                  atomicExchange(&filmOut[i].pz,0),atomicExchange(&filmOut[i].bits,0));
}`;
