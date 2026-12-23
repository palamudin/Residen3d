// One 16-byte persistent record per pocket, plus two Eulerian surface grids.
// Gas crosses the interface once. Fine cells receive wave impulses and coarse
// cells collect a fixed-point area flux for the advected film.
@group(0) @binding(1) var<storage,read_write> pockets: array<vec4f>;
struct GasTotals {
  live: atomic<u32>,
  arrivals: atomic<u32>,
  born: atomic<u32>,
  popped: atomic<u32>,
}
@group(0) @binding(2) var<storage,read_write> totals: GasTotals;
struct Transfer {
  local: array<atomic<u32>,262144>,
  area: array<atomic<u32>,4096>,
}
@group(0) @binding(3) var<storage,read_write> flux: Transfer;
@group(0) @binding(4) var oldFilm: texture_2d<f32>;
@group(0) @binding(5) var newFilm: texture_storage_2d<rgba16float,write>;
@group(0) @binding(6) var linearRepeat: sampler;
@group(0) @binding(7) var<storage,read_write> waveSpeed: array<f32>;

const PI = 3.14159265359;
fn wrap(p:vec2f) -> vec2f {
  return p - 2.0*floor(p*.5+.5);
}
fn avalanche(x:u32) -> u32 {
  var b=(x ^ (x>>16u))*0x7feb352du;
  b=(b ^ (b>>15u))*0x846ca68bu;
  return b ^ (b>>16u);
}
fn rnd(x:u32) -> f32 {
  return f32(avalanche(x)>>8u) * (1./16777216.);
}
fn perp(p:vec2f) -> vec2f { return vec2f(-p.y,p.x); }

// The same travelling transverse modes carry the gas and the skin. Short
// wavelengths decay with depth. The drain has a finite core at the origin.
fn current(p:vec2f, depth:f32, t:f32) -> vec2f {
  let a = sin(PI*vec4f(2.*p.y,3.*p.x,5.*p.y-3.*p.x,4.*p.x+7.*p.y)
            + t*vec4f(.71,-.85,-1.19,1.41)+depth*vec4f(3.,-4.,5.,-7.));
  var v = vec2f(.023,-.01) + (.48+u.medium.z) * (.058*a.xy+
    (.036*a.z*vec2f(1.,.6)+.019*a.w*vec2f(-1.,4./7.))/(1.+4.*depth));
  if(u.sim.z==1u){v*=.35;}
  if(u.sim.z==3u){
    let rr=dot(p,p);
    v=.4*v+(.36+u.medium.z)*(1.-smoothstep(.55,1.,rr))*
      (.118*perp(p)-.009*p)/(.062+rr);
  }
  return v;
}

fn sizeScale() -> f32 { return pow(1048576./f32(u.sim.x),.32); }
fn newPocket(key:u32, slot:u32, seedColumn:bool, inject:bool) -> vec4f {
  let t=u.frame.z;
  let preset=u.sim.z;
  var y=select(-.99+.23*rnd(key+4u),-rnd(key+4u),seedColumn);
  var p=2.*vec2f(rnd(key+5u),rnd(key+6u))-1.;
  let angle=2.*PI*rnd(key+7u);
  let offset=vec2f(cos(angle),sin(angle))*sqrt(-2.*log(max(1e-6,rnd(key+8u))));
  let plumeFraction=select(.61,.89,preset==1u);
  if(rnd(key+9u)<plumeFraction){
    let jet=avalanche(key+10u)%13u;
    let k=avalanche(jet+u.sim.y);
    let a=6.283*rnd(k+1u)+.21*t;
    let axis=vec2f(cos(a),sin(a));
    var center=1.86*vec2f(rnd(k+2u),rnd(k+3u))-.93;
    if(jet<4u){center=vec2f(.38,.27)*vec2f(cos(f32(jet)*1.57+.6),sin(f32(jet)*1.57+.6));}
    let width=select(.088,.025,preset==1u)*(.69+.66*rnd(k+4u));
    p=center+width*(1.73*axis*offset.x+.72*perp(axis)*offset.y)
      +.065*sin(vec2f(a,-a)+y*vec2f(4.,6.)+t*.22);
  }
  if(inject){
    p=u.brush.xy+offset*(.37*u.brush.z);
    y=-.01-.26*rnd(key+11u);
  }
  // Each slot keeps its size class over many rise cycles. Isothermal
  // expansion uses relative pressure 1 + 0.64 * depth.
  let b=rnd(slot);
  let tail=b*b*b*b;
  var r=sizeScale()*(.000245+.00043*b*b+.000665*tail*tail*tail);
  if(preset==1u){r*=1.36;}
  if(rnd(slot+1u)<min(.004,340./f32(u.sim.x))){
    r=.002+.015*b*b;
  }
  if(inject){r=min(.017,2.7*r);}
  p=wrap(p);
  return vec4f(p.x,y,p.y,r*pow(1.-.64*y,-1./3.));
}

fn land(p:vec2f,r:f32){
  let xy=vec2u(fract(.5*p+.5)*512.);
  let s=r/(.00048*sizeScale());
  let q=u32(256.*clamp(s*s,.15,6.));
  atomicAdd(&flux.local[xy.y*512u+xy.x],q);
  atomicAdd(&flux.area[(xy.y>>3u)*64u+(xy.x>>3u)],q);
  atomicAdd(&totals.arrivals,1u);
}

fn movePocket(i:u32, initial:bool) -> vec4f {
  let dt=u.frame.w;
  let slot=avalanche(i+u.sim.y);
  let key=avalanche(slot+u.sim.w*0x9e3779b9u);
  let air=u.medium.x;
  if(initial){
    if(rnd(key+16u)>air/.72){return vec4f(0.);}
    return newPocket(key,slot,true,false);
  }
  var g=pockets[i];
  let forced=u.brush.w>0. && rnd(key+12u)<dt*.042*u.brush.w;
  if(g.w>0. && !forced){
    if(u.brush.w<0. && g.y>-.26 && length(wrap(g.xz-u.brush.xy))<u.brush.z){
      atomicAdd(&totals.popped,1u);
      return vec4f(0.);
    }
    // Terminal rise increases with radius. A weak lateral wake decorrelates
    // adjacent streams without adding independent position noise each tick.
    let t=u.frame.z;
    let phase=t*(5.+4.*f32(slot&255u)/255.)+f32(slot>>24u);
    let wake=vec2f(sin(phase),cos(phase*.83));
    let speed=min(.67,.061+.255*sqrt(1000.*g.w))*(.77+.32*air);
    let dy=dt*speed*(1.+.18*u.medium.z*wake.y);
    let p=wrap(g.xz+dt*(current(g.xz,-g.y,t)+(.009+.04*u.medium.z)*wake));
    let r=g.w*(1.+.64*dy/(3.*(1.-.64*g.y)));
    if(g.y+dy<0.){return vec4f(p.x,g.y+dy,p.y,r);}
    land(p,r);
  }
  // Open boundary. Turning off the air lets the existing population finish
  // rising. The empty slots become available again when air is reintroduced.
  let recycle=clamp(air/.72,0.,1.);
  let chance=select(dt*.28*recycle,recycle,g.w>0.);
  if(!forced && rnd(key+13u)>=chance){
    return vec4f(0.);
  }
  atomicAdd(&totals.born,1u);
  return newPocket(key,slot,false,forced);
}

var<workgroup> liveCount: atomic<u32>;
fn transport(i:u32,lane:u32,initial:bool){
  if(i<u.sim.x){
    let g=movePocket(i,initial);
    pockets[i]=g;
    if(g.w>0.){atomicAdd(&liveCount,1u);}
  }
  workgroupBarrier();
  if(lane==0u){atomicAdd(&totals.live,atomicLoad(&liveCount));}
}
@compute @workgroup_size(256)
fn seedGas(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_index) lane:u32){
  transport(id.x,lane,true);
}
@compute @workgroup_size(256)
fn rise(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_index) lane:u32){
  transport(id.x,lane,false);
}

fn lattice(xy:vec2i,n:i32) -> f32 {
  let tile=vec2u(xy & vec2i(n-1));
  return rnd(tile.x+tile.y*613u+u.sim.y+u32(n)*131u)-.5;
}
fn noise(p:vec2f,n:i32) -> f32 {
  let q=p*(.5*f32(n));
  let k=vec2i(floor(q));
  let f=fract(q);
  let a=f*f*(3.-2.*f);
  return mix(mix(lattice(k,n),lattice(k+vec2i(1,0),n),a.x),
             mix(lattice(k+vec2i(0,1),n),lattice(k+vec2i(1,1),n),a.x),a.y);
}
// Warm start with a distorted, periodic concentration front. This is only
// used for the initial condition. All subsequent deposits come from pockets.
fn initialFilm(p:vec2f) -> vec3f {
  var q=p+.24*vec2f(noise(p,4),noise(p+.71,4));
  q.x+=.104*sin(PI*(q.y*3.+.14));
  q.y+=.087*sin(PI*(q.x*3.-.3));
  q+=.096*vec2f(noise(q,16),noise(q+.29,16));
  if(u.sim.z==3u){
    let a=2.9*(1.-smoothstep(.62,1.,dot(p,p)))/(1.+6.*dot(p,p));
    q=cos(a)*q+sin(a)*perp(q);
  }
  let fine=noise(q,32)+.62*noise(q,64)+.34*noise(q,128);
  let front=noise(q,8)+.58*noise(q,16)+.48*fine+.085*noise(p,128);
  let bias=array<f32,4>(.158,-.29,.39,.061)[u.sim.z];
  let base=front+bias+.36*(u.medium.x-.72);
  let r=smoothstep(-.155,.18,base);
  let wet=clamp(.18+.65*u.medium.y+.18*r+.35*noise(q+.27,8)+.21*fine,.04,.98);
  return vec3f(r*(.91+.09*wet),wet,clamp(.29+.18*r+.4*fine,.02,.93));
}

fn swell(p:vec2f,t:f32) -> f32 {
  let a=sin(PI*vec4f(p.x*3.+p.y*2.,p.y*5.-p.x*2.,p.y*9.+p.x*7.,p.x*14.-p.y*10.)
                  +t*vec4f(1.45,-2.,2.73,-3.73));
  var h=dot(a,vec4f(.006,.004,.0021,.0012))*(.43+.88*u.medium.z);
  if(u.sim.z==3u){h-=.014/(1.+38.*dot(p,p));}
  return h;
}
@compute @workgroup_size(8,8)
fn seedFilm(@builtin(global_invocation_id) id:vec3u) {
  let p=(vec2f(id.xy)+.5)/256.-1.;
  waveSpeed[id.y*512u+id.x]=0.;
  textureStore(newFilm,vec2i(id.xy),vec4f(initialFilm(p),swell(p,0.)));
}

fn deposit(k:vec2i) -> f32 {
  let a=vec2u(k & vec2i(63));
  return f32(atomicLoad(&flux.area[a.y*64u+a.x]))/256.;
}
fn gathered(uv:vec2f) -> f32 {
  let p=uv*64.-.5;
  let k=vec2i(floor(p));
  let f=fract(p);
  return mix(mix(deposit(k),deposit(k+vec2i(1,0)),f.x),
             mix(deposit(k+vec2i(0,1)),deposit(k+vec2i(1,1)),f.x),f.y)
             *4096./(.34*f32(u.sim.x));
}
fn elevation(k:vec2i) -> f32 {
  return textureLoad(oldFilm,k&vec2i(511),0).w;
}
@compute @workgroup_size(8,8)
fn advectFilm(@builtin(global_invocation_id) id:vec3u){
  let k=vec2i(id.xy);
  let i=id.y*512u+id.x;
  let uv=(vec2f(k)+.5)/512.;
  let p=2.*uv-1.;
  let dt=u.frame.w;
  let t=u.frame.z;
  let life=u.medium.w;
  let water=u.medium.y;
  let v=current(p,0.,t);
  let upstream=uv-.5*dt*v;
  let old=textureSampleLevel(oldFilm,linearRepeat,upstream,0.).xyz;
  let brush=1.-smoothstep(.37,1.,length(wrap(p-u.brush.xy))/max(.001,u.brush.z));
  let spray=brush*max(0.,u.brush.w);
  let pop=brush*max(0.,-u.brush.w);
  let hit=f32(atomicLoad(&flux.local[i]))/256.;
  // The rise law contains a constant drift and a square-root size term.
  // Compensate for the change in transit time as the slot count changes.
  let gain=array<f32,4>(1.43,.28,2.18,1.27)[u.sim.z];
  let feed=gathered(uv)*gain/(.26+.74*sqrt(sizeScale()))+spray*dt*18.;
  // Water drains through the film. A fresh, wet neighbourhood favours
  // growth, while exposure of thin edges to dry neighbours accelerates loss.
  let wet=(old.y+feed*(.36+water))/(1.+feed*(.36+water)+dt*(1.21-.92*life));
  let agitation=(old.z+feed*.85+hit*.18+pop*dt*15.)/(1.+dt*2.1+feed*.85+hit*.18+pop*dt*15.);
  let rupture=.09+.65*(1.-life)+1.15*(1.-wet)*(1.-wet);
  let front=4.65*old.x*(1.-old.x)*(old.x-.75+.42*wet);
  let growth=feed*(.15+.52*wet)+.014*hit*min(1.,1048576./f32(u.sim.x));
  var density=(old.x+dt*front+growth)/(1.+dt*rupture+growth);
  density=mix(density,1.,spray*.28)*(1.-pop);

  // Damped, driven wave equation. The local velocity stays with this grid
  // point while the height stencil reads the previous ping-pong texture.
  // c * dt / dx <= .47 for dt <= 1/30 s.
  let h=elevation(k);
  let dx=vec2i(1,0);
  let dz=vec2i(0,1);
  let lap=elevation(k+dx)+elevation(k-dx)+elevation(k+dz)+elevation(k-dz)-4.*h;
  let force=198.*lap+39.*(swell(p,t)-h)+.22*(spray-pop);
  let speed=(waveSpeed[i]+dt*force+.003*min(hit,4.))/(1.+dt*4.8);
  waveSpeed[i]=speed;
  textureStore(newFilm,k,vec4f(clamp(density,0.,1.),wet*(1.-pop),agitation,clamp(h+speed*dt,-.02,.02)));
}
