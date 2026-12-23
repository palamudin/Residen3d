// MatterLab / Wide. The render field is derived from the current occupied
// volume only. Sign convention: negative inside water, units of grid cells.
// The narrow band is a signed distance estimate, not a global Euclidean EDT.
const ML_VOLUME = W_SIM + `
@group(0) @binding(1) var<storage,read> state:array<vec4f>;
@group(0) @binding(2) var<storage,read_write> outGrid:array<vec2u>;
@group(0) @binding(7) var<storage,read_write> smallWater:array<vec2u>;
@group(0) @binding(8) var<storage,read> fineBed:array<vec4i>;
@group(0) @binding(9) var<storage,read> airState:array<vec4f>;
@group(0) @binding(10) var<storage,read_write> packedAir:array<vec2u>;
fn bedMass(i:vec2i)->i32{
  let nz=i32(S.nz)*4;
  return fineBed[clamp(i.x,0,i32(S.nx)*4-1)*nz+(i.y+nz)%nz].x;
}
// A bed-connected column uses the same quadratic stencil as the APIC
// deposit. Elevation, rather than depth, interpolates level on sloping beds.
fn baseLayer(col:vec2i)->vec2f{
  let b=bedC(col.x,col.y);
  var bulk=0.;var link=1.;var last=0.;
  let start=i32(floor(b))-2;
  for(var k=0;k<11;k++){
    let j=start+k;
    if(j<0||j>=i32(S.ny)){continue;}
    let m=state[cidx(col.x,j,col.y)].x;
    let height=f32(j)+.5-b;
    if(height>1.8){link*=smoothstep(.012,.18,last+m);}
    bulk+=m*link;
    last=m;
  }
  // Film alone retains its quarter-cell spacing. No liquid grid below
  // the support threshold means there is no coarse fluid to close.
  if(bulk<.003){return vec2f(0.);}
  // Separable pre-integrals of the 4 x 4 footprint. The two
  // stencils include the bilinear bed and quadratic scatter weights.
  var wb=array<f32,5>(.0029296875,.19921875,.595703125,.19921875,.0029296875);
  var wf=array<f32,12>(1.,9.,25.,49.,78.,94.,94.,78.,49.,25.,9.,1.);
  var base=0.;var layer=0.;
  for(var j=0;j<5;j++){for(var i=0;i<5;i++){
    base+=wb[j]*wb[i]*bedC(col.x+i-2,col.y+j-2);
  }}
  for(var j=0;j<12;j++){for(var i=0;i<12;i++){
    layer+=wf[i]*wf[j]*f32(bedMass(col*4+vec2i(i,j)-4));
  }}
  layer*=1./268435456.;
  let eta=base+layer+bulk;
  return vec2f(eta-S.still,smoothstep(.005,.26,bulk));
}
fn bedFilm(u:vec2i)->f32{
  let raw=bedMass(u);
  if(raw==0){return 0.;}
  let centre=(vec2f(u)+.5)*.25;
  let floor0=bedAt(centre.x,centre.y);
  var height=0.;var sum=0.;
  for(var i=-1;i<=1;i++){for(var j=-1;j<=1;j++){
    let k=u+vec2i(i,j);
    let m=bedMass(k);if(m==0){continue;}
    let v=(vec2f(k)+.5)*.25;
    let d=f32(m)/1024.;
    let local=bedAt(v.x,v.y)+d-floor0;
    let w=select(1.,2.,i==0)*select(1.,2.,j==0);
    // Limit reconstruction at wet fronts and across a steep terrain step.
    let own=f32(raw)/1024.;
    height+=w*clamp(local,min(own,.5*d),max(own,1.5*d));
    sum+=w;
  }}
  return height/max(sum,1.);
}
fn at(q:vec3i)->vec4f{
  return state[cidx(clamp(q.x,0,i32(S.nx)-1),clamp(q.y,0,i32(S.ny)-1),q.z)];
}
@compute @workgroup_size(4,4,4)
fn main(@builtin(global_invocation_id) id:vec3u){
  let p=vec3i(id.zyx);
  if(any(p>=vec3i(i32(S.nx),i32(S.ny),i32(S.nz)))){return;}
  let a=at(p);
  // Recover a round subcell isosurface only for a compact drop stencil.
  // V = sum of normalized fill. The centre is its first spatial moment.
  // Require every significant contributing cell to be a drop. A sheet
  // or any adjoining bulk support falls back to the full 3D distance.
  let cell=cidx(p.x,p.y,p.z);
  // Air is a separate, passive optical field. Convert the simulation's
  // Z-major rows to X-major texture rows without changing the isosurface.
  let gas=max(airState[cell],vec4f(0.));
  let pitch=((i32(S.nx)+31)/32)*32;
  packedAir[(p.z*i32(S.ny)+p.y)*pitch+p.x]=vec2u(pack2x16float(gas.xy),pack2x16float(gas.zw));
  var sphere=vec2u(0u);
  // The isolated capillary control still needs a subcell closure. In
  // gravity, free spray has its own mass and its own analytic geometry.
  if(S.g==0. && a.z==4. && a.x>.023){
    var cm=vec3f(0.);var volume=0.;var other=0.;
    for(var i=0;i<27;i++){
      let d=vec3i(i%3,(i/3)%3,i/9)-1;
      let q=at(p+d);
      if(q.z==4.){cm+=q.x*vec3f(d);volume+=q.x;}
      else{other+=q.x;}
    }
    if(volume>.1&&volume<4.1&&other<.055*volume){
      cm/=volume;
      let radius=pow(volume*.238732415,1./3.);
      sphere=vec2u(pack2x16float(cm.xy),pack2x16float(vec2f(cm.z,radius)));
    }
  }
  if(S.refine>.5&&p.y<16){
    let f=p.xz*4+vec2i(p.y/4,p.y%4);
    sphere.x=bitcast<u32>(bedFilm(f));
    let uv=(vec2f(f)+.5)*.25;sphere.y=bitcast<u32>(bedAt(uv.x,uv.y));
  }
  smallWater[cell]=sphere;
  let lo=vec3f(at(p-vec3i(1,0,0)).x,at(p-vec3i(0,1,0)).x,at(p-vec3i(0,0,1)).x);
  let hi=vec3f(at(p+vec3i(1,0,0)).x,at(p+vec3i(0,1,0)).x,at(p+vec3i(0,0,1)).x);
  // In the gravity runs, a lone spline deposit peaks below 0.106. It
  // cannot justify a cell-sized surface. Escaped children and films are
  // rendered from their own conserved volume, independently of the tracer.
  let peak=max(max(lo,hi),vec3f(a.x));
  let support=max(peak.x,max(peak.y,peak.z));
  let fine=select(.235,select(.026,.030,a.z>4.5),S.g==0.);
  let iso=mix(.43,mix(fine,.43,smoothstep(select(.2,.13,S.g==0.),select(.76,.70,S.g==0.),support)),smoothstep(1.1,3.,a.z));
  // Smooth only the bulk. Thin jets cannot afford a low-pass erasure.
  let sm=mix(a.x,dot(hi+lo,vec3f(1./6.)),0.17*(1.-smoothstep(1.2,2.8,a.z)));
  let bed=f32(p.y)+0.5-bedC(p.x,p.z);
  var bulk=iso-sm;
  // The rain sample is rendered directly from its one poststep parcel.
  // At contact, reject a lagging thin bulk sample if film already owns it.
  if(S.kind==1.){bulk=.43;}
  var traits=pack2x16float(vec2f(a.y,a.z));
  if(p.y==0 && S.refine>.5 && S.kind==0.){traits=pack2x16float(baseLayer(p.xz));}
  outGrid[cell]=vec2u(pack2x16float(vec2f(bulk,bed)),traits);
}`;
const ML_DISTANCE = W_SIM+`
@group(0) @binding(1) var<storage,read> sourceVolume:array<vec2u>;
@group(0) @binding(2) var<storage,read_write> signedVolume:array<vec2u>;
// This cache aliases the compact-droplet storage only in gravity runs.
// The source for the filtered elevations is immutable during this pass.
// One invocation per subcell owns the corresponding output index.
@group(0) @binding(7) var<storage,read_write> bankCache:array<vec2u>;
fn mergeHead(col:vec2i,id:i32,slot:i32){
  let input0=bankCache[slot];
  let base=bitcast<f32>(input0.y);
  let film=bitcast<f32>(input0.x);
  var eta=base+film;
  if(S.kind==0.){
    let s=(vec2f(f32(id/4),f32(id%4))+.5)*.25-.5;
    var q=0.;var wt=0.;var local=0.;
    for(var j=-2;j<=2;j++){for(var i=-2;i<=2;i++){
      let idx=cidx(clamp(col.x+i,0,i32(S.nx)-1),0,col.y+j);
      let h=unpack2x16float(sourceVolume[idx].y);
      let dist=vec2f(f32(i),f32(j))-s;
      let r=max(vec2f(0.),1.-.16*dist*dist);
      let w=r.x*r.y;
      let f=w*w*w*h.y;
      wt+=f;q+=f*h.x;
      local+=h.y*max(0.,1.-abs(dist.x))*max(0.,1.-abs(dist.y));
    }}
    // Wet neighbours interpolate an absolute level. Dry slopes limit
    // its support, they must not bias the water surface up the wall.
    let level=S.still+q/max(wt,.000001);
    let support=smoothstep(.006,.32,wt)*smoothstep(.0001,.17,local+min(.20,film*1.5));
    let fit=max(base,level);
    eta=mix(eta,fit,support);
  }
  // Depth for interpolation on flats. Level for a partial wet stencil.
  let depth=max(0.,eta-base);
  bankCache[slot]=vec2u(bitcast<u32>(depth),bitcast<u32>(eta));
}
fn getDist(p:vec3i,n:vec3i)->f32{
  var q=clamp(p,vec3i(0),n-1);q.x=(p.x+n.x)%n.x;
  return unpack2x16float(sourceVolume[cidx(q.z,q.y,q.x)].x).x;
}
@compute @workgroup_size(4,4,4)
fn main(@builtin(global_invocation_id) id:vec3u){
  let p=vec3i(id);let n=vec3i(i32(S.nz),i32(S.ny),i32(S.nx));
  if(any(p>=n)){return;}
  let tex=sourceVolume[cidx(p.z,p.y,p.x)];let a=unpack2x16float(tex.x);
  let x=vec3i(1,0,0);let y=vec3i(0,1,0);let z=vec3i(0,0,1);
  let lo=vec3f(getDist(p-x,n),getDist(p-y,n),getDist(p-z,n));
  let hi=vec3f(getDist(p+x,n),getDist(p+y,n),getDist(p+z,n));
  // For each crossing edge the subcell interface is |f0/(f0-f1)|
  // away. Recover the local tangent-plane distance from axial intercepts.
  let sign0=select(-1.,1.,a.x>=0.);
  let edge=min(lo*sign0,hi*sign0);
  let deriv=select(vec3f(0.),abs(a.x)-edge,edge<=vec3f(0.));
  var d=abs(a.x)/max(length(deriv),0.00001);
  if(all(edge>vec3f(0.))){d=clamp(abs(a.x)/max(length(hi-lo)*0.5,0.00001),1.,1.72);}
  let pitch=((n.z+31)/32)*32;
  let gap=a.y;let traits=select(tex.y,0u,p.y==0);if(S.refine>.5 && p.y<16){mergeHead(p.zx,p.y,cidx(p.z,p.y,p.x));}
  signedVolume[(p.x*n.y+p.y)*pitch+p.z]=vec2u(pack2x16float(vec2f(sign0*d,gap)),traits);
}`;
const ML_CELLS=/* @cells */;
const ML_VIEW=W_SIM+W_CAM+ML_CELLS+`
struct View{eye:vec4f,size:vec4f,foamStyle:vec4f}
@group(0) @binding(1) var<uniform> V:View;
@group(0) @binding(2) var water:texture_3d<f32>;
@group(0) @binding(6) var filterWater:sampler;
@group(0) @binding(7) var<storage,read> compactWater:array<vec2u>;
@group(0) @binding(8) var<storage,read> shoreWater:array<vec4i>;
@group(0) @binding(9) var<storage,read> surfaceFlow:array<vec4i>;
@group(0) @binding(10) var airVolume:texture_3d<f32>;
fn airAt(p:vec3f)->vec4f{
  return textureSampleLevel(airVolume,filterWater,p/vec3f(S.nx,S.ny,S.nz),0.);
}
@vertex fn vs(@builtin(vertex_index) vid:u32)->@builtin(position) vec4f{
  return vec4f(vec2f(f32((vid<<1u)&2u),f32(vid&2u))*2.-1.,0.,1.);
}
struct Result{@location(0) c:vec4f,@builtin(frag_depth) z:f32}
fn fieldAt(q:vec3f)->vec4f{
  let size=vec3f(S.nx,S.ny,S.nz);
  var sample0=textureSampleLevel(water,filterWater,q/size,0.);
  if(S.g==0. && sample0.x<.6){
    let ix=clamp(vec3i(floor(q)),vec3i(0),vec3i(size)-1);
    let packed=compactWater[cidx(ix.x,ix.y,ix.z)];
    if(packed.y!=0u){
      let bead=vec4f(unpack2x16float(packed.x),unpack2x16float(packed.y));
      sample0.x=length(q-vec3f(ix)-.5-bead.xyz)-bead.w;
    }
  }
  return sample0;
}
// Read the merged contact layer. The field uses heights measured
// perpendicular to the horizontal XZ projection of the bed.
fn fineValue(i:vec2i)->vec2f{
  let m=4*i32(S.nz);
  let t=vec2i(clamp(i.x,0,i32(S.nx)*4-1),(i.y+m)%m);
  let f=t/4;
  let index=cidx(f.x,(t.x%4)*4+t.y%4,f.y);
  return bitcast<vec2f>(compactWater[index]);
}
fn filmAt(xz:vec2f)->f32{
  let m=4*i32(S.nz);
  let u=vec2i(floor(4.*xz));
  return f32(shoreWater[clamp(u.x,0,i32(S.nx)*4-1)*m+(u.y+m)%m].x)/1024.;
}
fn layerAt(xz:vec2f,base:f32)->f32{
  let pix=xz*4.-.5;
  let f=fract(pix);let i=vec2i(floor(pix));
  let a=fineValue(i);let b=fineValue(i+vec2i(1,0));
  let c=fineValue(i+vec2i(0,1));let d=fineValue(i+1);
  let weights=vec4f(1.-f.x,f.x,1.-f.x,f.x)*vec4f(1.-f.y,1.-f.y,f.y,f.y);
  let h=vec4f(a.x,b.x,c.x,d.x);
  let raw=dot(h,weights);
  if(raw<=0.){return 0.;}
  let wet=select(vec4f(0.),weights,h>vec4f(.0000001));
  let level=dot(vec4f(a.y,b.y,c.y,d.y),wet)/max(.000001,dot(wet,vec4f(1.)));
  return clamp(level-base,0.,raw+.000015);
}
fn sceneAt(q:vec3f)->vec4f{
  var a=fieldAt(q);a.w=0.;
  if(S.refine<.5 || a.y>6.8 || S.ny<16.){return a;}
  let base=bedAt(q.x,q.z);
  let y=q.y-base;a.y=y;
  let depth=layerAt(q.xz,base);
  let sep=y-depth;
  // Only replace the lower connected portion. Disconnected geometry
  // above it remains in the 3D signed field.
  let k=(1.-smoothstep(4.95,6.6,y))*(1.-smoothstep(.5,1.4,sep));
  if(k>0.&&depth>0.){
    a.x=mix(a.x,sep,k);
    a.w=depth;
  }
  return a;
}
fn normalAt(p:vec3f)->vec3f{
  let h=vec3f(0.62,0.,0.);
  return normalize(vec3f(fieldAt(p+h).x-fieldAt(p-h).x,
     fieldAt(p+h.yxz).x-fieldAt(p-h.yxz).x,fieldAt(p+h.yzx).x-fieldAt(p-h.yzx).x)+vec3f(0.,0.00001,0.));
}
fn surfaceNormal(p:vec3f,depth:f32)->vec3f{
  if(depth<=0.||depth>=5.1){return normalAt(p);}
  let step0=mix(.28,.74,smoothstep(.08,1.6,depth));
  let dx=vec3f(step0,0.,0.);
  let a=sceneAt(p-dx);let b=sceneAt(p+dx);
  let c=sceneAt(p-dx.zyx);let d=sceneAt(p+dx.zyx);
  // A dry neighbour has no interface normal. Take a one-sided
  // derivative on the wet side to avoid a highlight along the bank.
  let span=vec4f(a.w,b.w,c.w,d.w);
  let wt=smoothstep(vec4f(0.),vec4f(.04),span);
  let dist=vec4f(a.x,b.x,c.x,d.x)*wt;
  let grad=(dist.yw-dist.xz)/max(vec2f(.15),wt.yw+wt.xz);
  let n=normalize(vec3f(grad.x,step0,grad.y));
  return normalize(mix(n,normalAt(p),smoothstep(4.,5.1,depth)));
}
fn hash2(q:vec2f)->f32{
  var p=fract(q.xyx*vec3f(0.1031,0.1030,0.0973));
  p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
fn noise(p:vec2f)->f32{
  let q=floor(p);let a=fract(p);let t=a*a*(3.-2.*a);
  return mix(mix(hash2(q),hash2(q+vec2f(1.,0.)),t.x),mix(hash2(q+vec2f(0.,1.)),hash2(q+vec2f(1.)),t.x),t.y);
}
fn daylight(r:vec3f,sun:vec3f)->vec3f{
  let dir=max(0.,dot(r,sun));
  let haze=pow(max(0.,1.-abs(r.y)),4.);
  let high=mix(vec3f(.04,.115,.21),vec3f(.62,.82,1.04),haze);
  let strip=smoothstep(.06,.10,r.y)*(1.-smoothstep(.18,.26,r.y))*(1.-smoothstep(.48,.77,abs(r.x+.35)));
  let bounce=smoothstep(.50,.58,r.y)*(1.-smoothstep(.81,.86,r.y))*smoothstep(.4,.73,r.x);
  let slice=(1.-smoothstep(.12,.23,abs(.27+r.x)))*(1.-smoothstep(.02,.09,abs(r.y-.55)))*step(r.z,0.);
  return high+vec3f(.74,.91,1.)*(2.85*strip+1.31*bounce+3.2*slice)+vec3f(1.,.93,.82)*(pow(dir,32.)*1.25+pow(dir,510.)*31.);
}
fn sand(pos:vec3f,sun:vec3f)->vec3f{
  let n=bedN(pos.x,pos.z);let p=pos.xz;
  let tint=noise(p*0.29)*.18+noise(p*1.67)*.16+noise(p*5.61)*.08;
  let shore=mix(vec3f(0.38,0.27,0.16),vec3f(.80,.61,.38),smoothstep(-1.0,5.,pos.y-S.still));
  let rock=smoothstep(.12,.40,1.-n.y);
  return mix(shore,vec3f(.23,.20,.17),rock)*(.69+tint)*(0.3+0.8*max(dot(n,sun),0.));
}
// Short reflected-ray probes on the same bed avoid a band of white
// sky reflected by a bank that actually faces the opposite bank.
fn bankReflection(p:vec3f,r:vec3f,sun:vec3f,env:vec3f)->vec3f{
  var t=.38;
  var cover=0.;var hit=p;
  for(var j=0;j<9;j++){
    let ray=p+r*t;
    if(ray.x<0.||ray.z<0.||ray.x>S.nx||ray.z>S.nz){break;}
    let gap=bedAt(ray.x,ray.z)-ray.y;
    let k=smoothstep(-.055*t,.055*t,gap)*(1.-smoothstep(10.,22.,t));
    if(k>cover){hit=ray;cover=k;}
    if(cover>.99){break;}
    t*=1.65;
  }
  if(cover<.005){return env;}
  return mix(env,sand(hit,sun)*vec3f(.68,.75,.87),cover*.83);
}
fn palette(branch:f32)->vec3f{
  if(branch<1.5){return vec3f(.013,.117,.42);}
  if(branch<2.5){return vec3f(.015,.78,.74);}
  if(branch<3.5){return vec3f(1.0,.56,.03);}
  if(branch<4.5){return vec3f(1.,.135,.079);}
  return vec3f(.95,.99,1.);
}
fn film(c:vec3f)->vec4f{
  let x=max(c,vec3f(0.));
  let f=(x*(2.35*x+.045))/(x*(2.32*x+.62)+.155);
  return vec4f(pow(min(vec3f(1.),f),vec3f(.4545)),1.);
}
fn rayLimits(p:vec3f,r:vec3f,bmin:vec3f,bmax:vec3f)->vec2f{
  let ir=select(vec3f(-1.),vec3f(1.),r>=vec3f(0.))/max(abs(r),vec3f(.000001));
  let a=(bmin-p)*ir;let b=(bmax-p)*ir;
  let l=min(a,b);let h=max(a,b);
  return vec2f(max(l.x,max(l.y,l.z)),min(h.x,min(h.y,h.z)));
}
// Recover motion at the reconstructed interface, where up to half of the
// trilinear stencil may be air. The grid stores velocity after W_GRID.
// Its w component is fixed-point water mass. Read it without modifying it.
fn foamFlowAt(p:vec3f)->vec3f{
  let q=p-.5;
  let i=vec3i(floor(q));
  let a=fract(q);
  var wsum=0.;var avg=vec3f(0.);
  for(var k=0;k<8;k++){
    let off=vec3i(k%2,k/2%2,k/4);
    let cell=i+off;
    let v=surfaceFlow[cidx(clamp(cell.x,0,i32(S.nx)-1),clamp(cell.y,0,i32(S.ny)-1),cell.z)];
    let b=mix(1.-a,a,vec3f(off));
    let w=b.x*b.y*b.z*smoothstep(.002,.16,dec(v.w)/S.rho0);
    avg+=w*vec3f(v.xyz)/S.fpm;wsum+=w;
  }
  return avg/max(wsum,.00001);
}
// Two short backtraces avoid stretching the visual detail indefinitely.
// Restart each trace at zero weight. Time is physical simulation time.
fn windows()->vec3f{
  let period=.021;
  let phase=fract(V.eye.w/period);
  let dt=vec2f(phase,fract(phase+.5))-.5;
  return vec3f(dt*(period/S.sec),smoothstep(.11,.39,abs(dt.x)));
}
fn layerGas(p:vec3f,n:vec3f)->vec2f{
  // Sum a unit-spaced stencil across the interface. The input is air
  // volume / grid volume, so one pitch converts it to equivalent mm.
  return (airAt(p-n).zw+airAt(p).zw+airAt(p+n).zw)*(S.ms*S.sec*1000.);
}
fn breakingFoam(p:vec3f,n:vec3f,eye:vec3f,sun:vec3f,px:f32,layer:vec2f,col:vec3f)->vec3f{
  let mm=layer.x+layer.y;
  let wet=layer.x/max(.000001,mm);
  // Projected cross section / sphere volume is 3/(2 D). The Poisson
  // coverage tends to one as bubbles stack into a many-layer raft.
  let tau=1.5*mm*V.foamStyle.x/V.foamStyle.y;
  if(tau<.0005){return col;}
  let cover=1.-exp(-tau);
  let thick=1.-exp(-.61*tau);
  let foam=vec3f(cover,wet,thick);
  let scale=S.ms*S.sec*1000./V.foamStyle.y;
  let footprint=px*scale;
  let source=vec3f(.87,.965,1.)*(.60+.59*max(0.,dot(n,sun)));
  let mean=mix(col,source*(.71+.30*thick-.10*wet),cover);
  if(footprint>=.92||V.foamStyle.w<.5){return mean;}
  let flow=foamFlowAt(p-.28*n);
  let dt=windows();
  var w=n*n;w=w*w;w=w*w;
  w=select(vec3f(0.),w,w>vec3f(.002));
  w/=dot(w,vec3f(1.));
  let optics=vec2f(V.foamStyle.z,select(0.,2.,V.foamStyle.w>1.5));
  var detail=vec3f(0.);
  for(var k=0;k<6;k++){
    let axis=k%3;let window=k/3;
    let wt=w[axis]*select(1.-dt.z,dt.z,window==1);
    if(wt<=0.){continue;}
    let q=(p-dt[window]*flow)*scale;
    let U=select(vec3f(1.,0.,0.),vec3f(0.,1.,0.),axis==0);
    let W=select(vec3f(0.,0.,1.),vec3f(0.,1.,0.),axis==2);
    let uv=vec2f(dot(q,U),dot(q,W));
    detail+=wt*mlFoam(uv,footprint,foam,n,U,W,eye,sun,optics,col);
  }
  return mix(detail,mean,smoothstep(.16,.92,footprint));
}
const bubbleD=vec2f(.35,1.8);
const waterLoss=vec3f(.415,.198,.16);
const transportFactor=.36;
fn sphereSeed(i:vec3f)->vec4f{
  var v=fract(i.xyzx*vec4f(.1031,.1030,.0973,.1099));
  v+=dot(v,v.wzxy+33.33);
  return fract((v.xxyz+v.yzzw)*v.zywx);
}
// Resolved submerged detail is a local statistical reconstruction, not
// extra simulation particles. Traverse jittered sites along the refracted
// ray. Each box holds at most one sphere of the selected physical size.
// The chance of occupation is gas fraction * box volume / sphere volume.
fn submerged(p:vec3f,ray:vec3f,sun:vec3f,px:f32,path:f32,column:vec2f,water:vec3f)->vec3f{
  let pixel=px*S.ms*S.sec*1000.;
  let resolve=(1.-smoothstep(vec2f(.16),vec2f(.71),pixel/bubbleD))*smoothstep(vec2f(.0002),vec2f(.005),column/bubbleD);
  if(max(resolve.x,resolve.y)<.001||V.foamStyle.w<.5){return water;}
  let flow=foamFlowAt(p+ray*min(.74,path*.5));
  let dt=windows();
  let stride=1.72;
  let r=.5/stride;
  let stepSign=select(vec3f(-1.),vec3f(1.),ray>=vec3f(0.));
  let inv=1./max(abs(ray),vec3f(.00001));
  var col=water;
  for(var kind=0;kind<2;kind++){
    if(resolve[kind]<.001){continue;}
    let pitch=bubbleD[kind]*stride/(S.ms*S.sec*1000.);
    let slip=select(.045,.205,kind==1)*S.extra.z/S.ms;
    let speed=flow+vec3f(0.,slip,0.);
    let aa=min(.19,.53*px/pitch);
    var result=vec3f(0.);
    for(var j=0;j<2;j++){
      let wt=select(1.-dt.z,dt.z,j==1);
      if(wt<=0.){continue;}
      let eye=(p-speed*dt[j])/pitch;
      var cell=floor(eye);
      var next=(.5+stepSign*(cell+.5-eye))*inv;
      var acc=vec4f(0.);
      for(var i=0;i<14;i++){
        let seed=sphereSeed(cell+vec3f(15.,51.,94.));
        let v=cell+r+seed.xyz*(1.-2.*r)-eye;
        let h=dot(v,ray);
        let perp=h*ray-v;let dist=length(perp);
        if(h>.0&&h*pitch<path&&dist<r+aa){
          let gas=airAt(p+ray*(h*pitch))[kind];
          let chance=min(1.,gas*(1.9098593*stride*stride*stride));
          let live=smoothstep(seed.w-.07,seed.w+.07,chance)*smoothstep(.0,.07,chance);
          if(live>.001){
            let tangent=perp/max(r,dist*1.001);
            let normal=tangent-ray*sqrt(max(0.,1.-dot(tangent,tangent)));
            let reflected=reflect(ray,normal);
            // Total reflection begins at sin(theta)=1/1.333 for a
            // water-air interface. A clear core survives inside this rim.
            let tir=smoothstep(.75*r-aa,.75*r+aa,dist);
            let glint=pow(max(0.,dot(reflected,sun)),45.);
            let caustic=pow(max(0.,dot(-normal,sun)),8.);
            let shell=mix(water*.55,daylight(reflected,sun)*.87,tir)+vec3f(1.,.96,.84)*(2.2*glint+.62*caustic);
            let opacity=live*(1.-smoothstep(r-aa,r+aa,dist))*exp(-.145*h*pitch);
            acc+=vec4f(shell,1.)*((1.-acc.a)*opacity);
          }
        }
        let t=min(next.x,min(next.y,next.z));
        if(t*pitch>=path||acc.a>.995){break;}
        let axis=select(vec3f(0.),vec3f(1.),next<=vec3f(t));
        cell+=axis*stepSign;next+=axis*inv;
      }
      result+=wt*(col*(1.-acc.a)+acc.rgb);
    }
    col=mix(col,result,resolve[kind]);
  }
  return col;
}
@fragment fn fs(@builtin(position) frag:vec4f)->Result{
  let uv=frag.xy*V.size.zw;
  let v=vec2f((uv.x-.5)*V.size.x/V.size.y,.5-uv.y)*0.6186725;
  let dir=normalize(-cross(K.right.xyz,K.up.xyz)+K.right.xyz*v.x+K.up.xyz*v.y);
  let eye=V.eye.xyz;let sun=normalize(vec3f(-.54,.73,-.43));
  let nz=select(S.nz,K.prm.w,K.prm.w>0.);
  let boxMin=vec3f(0.);let boxMax=vec3f(S.nx,S.ny,nz);
  let lim=rayLimits(eye,dir,boxMin,boxMax);
  let sky=mix(vec3f(.003,.009,.021),vec3f(.022,.056,.084),smoothstep(0.,1.,uv.y));
  var backdrop=sky*(1.-.56*dot(uv-.5,uv-.5));
  if(dir.y<-.001 && eye.y>0.){
    let ground=eye-eye.y/dir.y*dir;
    let centre=vec2f(S.nx,nz)*.5;
    let over=max(abs(ground.xz-centre)-centre,vec2f(0.));
    let fall=exp(-length(over)*.082);
    let line=abs(fract(ground.xz/10.)-.5);
    let grid=smoothstep(.481,.5,max(line.x,line.y));
    backdrop=mix(backdrop,vec3f(.001,.006,.010),fall*.96)+vec3f(.008,.022,.031)*grid*sqrt(fall);
  }
  let bg=Result(film(backdrop),.999999);
  if(lim.y<=max(lim.x,0.)){return bg;}
  let start=max(0.,lim.x)+.0007;
  var t=start;var prev=t;var a=vec4f(1.);var found=false;
  // The direct film SDF is the union of a wet height interval and bulk
  // material. The bed supplies a closed lower boundary even for subgrid
  // layers. No air concentration or local label creates geometry here.
  for(var i=0;i<480;i++){
    if(t>lim.y){break;}
    a=sceneAt(eye+dir*t);
    if(min(a.x,a.y)<=0.){found=true;break;}
    prev=t;
    let nearFloor=S.refine>.5&&a.y<1.4;
    let stepWidth=select(1.19,.18,nearFloor);
    t+=clamp(min(select(.78,.42,a.w>0.)*a.x,.53*a.y),.094,stepWidth);
  }
  if(!found){return bg;}
  if(t>start){
    let iters=select(5,8,S.refine>.5&&a.y<.3);
    for(var j=0;j<iters;j++){
      let mid=.5*(prev+t);let sample0=sceneAt(eye+dir*mid);
      if(min(sample0.x,sample0.y)<=0.){t=mid;}else{prev=mid;}
    }
  }
  let p=eye+dir*t;
  a=sceneAt(p);let clip=K.vp*vec4f(p,1.);let z=clamp(clip.z/max(clip.w,.00001),0.,.99999);
  let side=t<=start+.001 && lim.x>0.;
  let sideN=select(vec3f(0.,0.,select(-1.,1.,p.z>nz*.5)),vec3f(select(-1.,1.,p.x>S.nx*.5),0.,0.),min(p.x,S.nx-p.x)<.003);
  if(a.y<=a.x||(side&&a.y<=0.&&a.w>0.)){
    if(side){
      let dep=max(.0,-a.y);
      let strata=.46+.13*noise(p.xz*.22+dep*.5)+.05*cos(4.*dep+noise(p.xz*.18)*2.);
      return Result(film(vec3f(.31,.208,.13)*strata*exp(-.12*dep)),z);
    }
    let wet=1.-smoothstep(0.,.8,a.x);
    return Result(film(sand(p,sun)*(1.-.08*wet)),z);
  }
  var n=surfaceNormal(p,a.w);
  if(side){n=sideN;}
  if(dot(n,dir)>0.){n=-n;}
  let look=clamp(-dot(dir,n),0.,1.);
  let light=max(dot(n,sun),0.);
  let mode=K.prm.y;
  if(mode>3.5&&mode<4.5){
    // A discrete material label is always read from a single cell.
    let ix=clamp(vec3i(floor(p-.30*n)),vec3i(0),vec3i(textureDimensions(water))-1);
    var col=palette(textureLoad(water,ix,0).w);
    if(a.w>0.&&filmAt(p.xz)>.5*a.w){col=vec3f(.27,.87,.36);}
    return Result(vec4f(pow(col*(.61+.39*light),vec3f(.4545)),1.),z);
  }
  let dark=vec3f(.001,.023,.054);
  if(mode>5.5&&mode<6.5){
    let gas=select(layerGas(p,n),vec2f(0.),side);
    let depth=gas.x+gas.y;
    let col=mix(mix(dark,vec3f(.045,.72,.50),1.-exp(-6.*depth)),vec3f(.99,1.,1.),1.-exp(-depth));
    return Result(vec4f(pow(col*(.61+.39*light),vec3f(.4545)),1.),z);
  }
  let through=refract(dir,n,1./1.333);
  let exit=clamp(rayLimits(p,through,boxMin,boxMax).y,0.,31.);
  var thickness=0.;var bottom=false;var end=p;
  var column=vec2f(0.);var moment=0.;var visibility=1.;
  var span=.24;
  // Integrate the two submerged populations only on the first connected
  // water path. Shorten the terminal interval at a bed or free surface.
  let dx=S.ms*S.sec*1000.;
  var last=airAt(p).xy;
  var prevMat=a;
  for(var s=0;s<29;s++){
    if(thickness>=exit){break;}
    span=min(span,exit-thickness);
    end=p+through*(thickness+span);
    let mat=sceneAt(end);
    bottom=mat.y<=.025;
    let outside=mat.x>.01;
    if(bottom||outside){
      var fraction=1.;
      if(bottom){fraction=min(fraction,prevMat.y/max(.00001,prevMat.y-mat.y));}
      if(outside){fraction=min(fraction,-prevMat.x/max(.00001,mat.x-prevMat.x));}
      span*=clamp(fraction,0.,1.);
      end=p+through*(thickness+span);
    }
    let gas=airAt(end).xy;
    let amount=.5*(gas+last)*span*dx;
    column+=amount;
    // Weight the depth of the scattering by incident visibility.
    // A cloud behind an opaque cloud cannot pull its colour deeper.
    let localTau=transportFactor*dot(amount,1.5/bubbleD);
    if(localTau>0.){
      let back=visibility*exp(-localTau);
      moment+=(visibility-back)*(thickness+span/(2.+localTau));
      visibility=back;
    }
    thickness+=span;
    if(bottom||outside){break;}
    last=gas;prevMat=mat;
    span=clamp(min(-mat.x,mat.y)*.90,.29,1.52);
  }
  if(mode>4.5){
    let depth=column.x+column.y;
    let mixColor=mix(vec3f(.012,.73,1.),vec3f(1.,.34,.025),column.y/max(.000001,depth));
    let strength=1.-exp(-4.*depth);
    var col=mix(dark,mixColor,strength);
    if(mode<5.5){
      col=mix(mix(dark,vec3f(.015,.56,.86),strength),vec3f(1.,.97,.67),1.-exp(-.84*depth));
    }
    return Result(vec4f(pow(col*(.61+.39*light),vec3f(.4545)),1.),z);
  }
  let trans=exp(-waterLoss*thickness);
  let scattering=mix(vec3f(.0008,.012,.05),vec3f(.003,.155,.167),clamp((p.y-S.still+6.)*.105,0.,1.));
  var behind=mix(vec3f(.024,.22,.325),vec3f(.52,.98,1.02),clamp(through.y+.43,0.,1.));
  if(bottom){behind=sand(end,sun)*vec3f(.99,1.06,1.08);}
  let fresnel=.0204+.9796*pow(1.-look,5.);
  let reflectColor=daylight(reflect(dir,n),sun);
  let px=.6186725*t*V.size.w;
  let depthShadow=exp(-.105*thickness);
  let inside=mix(scattering*.32,scattering,.47*light+.5*depthShadow);
  var body=behind*trans*.7+inside*(1.-trans);
  var mirror=reflectColor;
  var reflectance=fresnel;
  var wet=1.;var drySand=vec3f(0.);
  var sparkle=vec3f(.002,.013,.016)*light;
  if(a.w>0. && a.w<5.01 && !side){
    // Integrate transmission continuously to zero at the wet line.
    let path=a.w/max(.36,abs(through.y));
    drySand=sand(vec3f(p.x,p.y-a.w,p.z),sun);
    let shallowTrans=exp(-vec3f(.55,.225,.166)*path);
    let ground=drySand*shallowTrans+vec3f(.008,.235,.265)*(1.-shallowTrans);
    let mirrored=reflect(dir,n);
    let horizon=mix(vec3f(.070,.145,.199),vec3f(.23,.44,.66),smoothstep(-.05,.26,mirrored.y));
    let tinted=mix(horizon,reflectColor,.20+.80*smoothstep(.12,.80,mirrored.y));
    let deep=smoothstep(3.65,5.0,a.w);
    body=mix(ground,body,deep);
    mirror=mix(bankReflection(p,mirrored,sun,tinted),reflectColor,deep);
    reflectance=mix(.024,fresnel,.86+.14*deep);
    wet=1.-exp(-a.w*dx*mix(1.6,9.,smoothstep(.07,.48,look)));
    sparkle*=deep;
  }
  // Reduced scattering is geometric interception times a transport
  // factor (an optical approximation for forward-biased refraction).
  // Submerged bubbles affect transmitted light before surface Fresnel.
  if(visibility<.999996){
    let depth=moment/(1.-visibility);
    let brightness=vec3f(.79,.935,.99)*(.70+.36*light);
    let gasLight=mix(scattering,brightness,exp(-waterLoss*depth));
    body=mix(gasLight,body,visibility);
    body=submerged(p,through,sun,px,thickness,column,body);
  }
  var col=mix(drySand,mix(body,mirror,reflectance)+sparkle,wet);
  if(side){
    let tick=max(smoothstep(.477,.5,abs(fract(p.x*.10)-.5)),smoothstep(.478,.50,abs(fract(p.y*.10)-.5)));
    col=mix(col,vec3f(.076,.24,.32),.25*tick);
  }
  if(!side&&V.foamStyle.x>0.){
    let layer=layerGas(p,n)*wet;
    col=breakingFoam(p,n,-dir,sun,px*inverseSqrt(max(.095,look)),layer,col);
  }
  return Result(film(col*(1.-.54*dot(uv-.5,uv-.5))),z);
}`;
// Spherical signed distance for actual airborne parcels. Each active
// record gets a screen-space bounding quad and a ray/sphere depth test.
const ML_SPRAY=W_SIM+W_CAM+`
struct SprayView{eye:vec4f,size:vec4f}
struct AirDrop{p:vec3f,mass:f32,v:vec3f,age:f32}
@group(0) @binding(1) var<uniform> V:SprayView;
@group(0) @binding(2) var<storage,read> waterDrops:array<AirDrop>;
@group(0) @binding(7) var<storage,read> parents:array<Particle>;
struct SprayVert{
  @builtin(position) clip:vec4f,
  @location(0) @interpolate(flat) sphere:vec4f,
  @location(1) @interpolate(flat) pixel:f32
}
@vertex fn vs(@builtin(vertex_index) vi:u32,@builtin(instance_index) id:u32)->SprayVert{
  var o:SprayVert;
  o.clip=vec4f(2.,2.,2.,1.);
  // Water in flight carries no submerged or surface gas inventory.
  if(K.prm.y>4.5){return o;}
  var d:AirDrop;
  if(id>=u32(S.sprayCap)){
    if(S.kind!=1.||id!=u32(S.sprayCap)){return o;}
    let parent=parents[0];
    d=AirDrop(parent.pos,4096.*parent.m,parent.v,0.);
  }else{d=waterDrops[id];}
  if(d.mass<=0.||d.p.y<0.||(K.prm.w>0.&&d.p.z>K.prm.w)){return o;}
  let c=K.vp*vec4f(d.p,1.);
  if(c.w<=0.){return o;}
  let radius=pow(d.mass*(.23873241464/16384.),1./3.);
  o.pixel=.6186725*c.w*V.size.w;
  o.sphere=vec4f(d.p,radius);
  let extent=max(1.44,1.28*radius/o.pixel+.74);
  var quad=array<vec2f,6>(vec2f(-1.,-1.),vec2f(1.,-1.),vec2f(1.,1.),vec2f(-1.,-1.),vec2f(1.,1.),vec2f(-1.,1.));
  o.clip=c+vec4f(quad[vi]*2.*extent*V.size.zw*c.w,0.,0.);
  return o;
}
struct SprayHit{@location(0) color:vec4f,@builtin(frag_depth) z:f32}
@fragment fn fs(i:SprayVert)->SprayHit{
  let uv=i.clip.xy*V.size.zw;
  let plane=vec2f((uv.x-.5)*V.size.x/V.size.y,.5-uv.y)*.6186725;
  let ray=normalize(-cross(K.right.xyz,K.up.xyz)+K.right.xyz*plane.x+K.up.xyz*plane.y);
  let center=i.sphere.xyz;
  let r=i.sphere.w;
  let toCenter=center-V.eye.xyz;
  let near=dot(toCenter,ray)*ray-toCenter;
  let dist=length(near);
  // Area-scaled opacity keeps a subpixel droplet visible as it crosses
  // pixel boundaries. The actual radius still sets its physical depth.
  let visible=max(.76*i.pixel,r);
  let coverage=(1.-smoothstep(visible-.53*i.pixel,visible+.53*i.pixel,dist))*(r*r)/(visible*visible);
  if(coverage<.001){discard;}
  let tangent=near/max(visible,dist*1.001);
  let n=normalize(tangent-ray*sqrt(max(0.,1.-dot(tangent,tangent))));
  let origin=center+n*r;
  let clip=K.vp*vec4f(origin,1.);
  let z=clamp(clip.z/max(.0001,clip.w),0.,.99999);
  let lite=normalize(vec3f(-.54,.73,-.43));
  // The two refracted interfaces of a spherical drop recover the
  // inverted environment and the bright caustic opposite the highlight.
  let reflected=reflect(ray,n);
  let through=refract(ray,n,1./1.333);
  let exitN=n-2.*dot(n,through)*through;
  let outRay=refract(through,-exitN,1.333);
  let glint=pow(max(0.,dot(reflected,lite)),48.);
  let rim=pow(1.-clamp(-dot(n,ray),0.,1.),3.);
  let caustic=pow(max(0.,dot(-n,lite)),12.);
  let tiny=1.-smoothstep(.00035,.0011,2.*r*S.ms*S.sec);
  let far=1.-smoothstep(.9,3.,r/i.pixel);
  let refracted=mix(vec3f(.22,.45,.52),vec3f(.85,.94,1.),smoothstep(-.7,.45,outRay.y));
  var col=mix(refracted,vec3f(.84,.94,1.),.61*far);
  col+=vec3f(.31,.28,.25)*rim+vec3f(1.,.96,.83)*(glint+.74*caustic);
  var alpha=coverage*clamp(.56+.39*far+.6*rim+.62*glint+.52*caustic,.5,1.);
  if(K.prm.y>3.5){
    col=mix(vec3f(1.,.56,.255),vec3f(.99),tiny);
    alpha=coverage;
  }
  return SprayHit(vec4f(col,alpha),z);
}`;
async function buildSurface({device,fmt,depthFmt,mod}){
  const [m0,m1,m2,m3]=await Promise.all([mod('Local material volume',ML_VOLUME),mod('Narrow-band signed distance',ML_DISTANCE),mod('Water surface',ML_VIEW),mod('Spray droplets',ML_SPRAY)]);
  const stages=[m0,m1].map(module=>device.createComputePipeline({layout:'auto',compute:{module,entryPoint:'main'}}));
  const pipe=device.createRenderPipeline({layout:'auto',vertex:{module:m2,entryPoint:'vs'},fragment:{module:m2,entryPoint:'fs',targets:[{format:fmt}]},primitive:{topology:'triangle-list'},depthStencil:{format:depthFmt,depthWriteEnabled:true,depthCompare:'less'}});
  const blend={color:{srcFactor:'src-alpha',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}};
  const sprayPipe=device.createRenderPipeline({layout:'auto',vertex:{module:m3,entryPoint:'vs'},fragment:{module:m3,entryPoint:'fs',targets:[{format:fmt,blend}]},primitive:{topology:'triangle-list'},depthStencil:{format:depthFmt,depthWriteEnabled:true,depthCompare:'less'}});
  const params=device.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const sampler=device.createSampler({magFilter:'linear',minFilter:'linear',addressModeW:'repeat'});
  const B=buffer=>({buffer});
  function bind(p,defs){return device.createBindGroup({layout:p.getBindGroupLayout(0),entries:defs.map(([binding,resource])=>({binding,resource}))})}
  let preparedStep=-1;
  let grids=[],groups=[],view,sprayBind,sprayN=0,counts,layout,size;
  function release(){for(const tex of grids)tex.destroy();grids=[];groups=[];view=null;sprayBind=null;sprayN=0;}
  return {
    reset({simU,camU,bufG,bufB,bufP,field,airState,nx,ny,nz,film,spray,sprayCap}){
      release();preparedStep=-1;
      if(Math.max(nx,ny,nz)>device.limits.maxTextureDimension3D)throw Error('Reduce the flume extent to fit this device’s 3D texture limit.');
      counts=[nz,ny,nx].map(k=>Math.ceil(k/4));
      // 256-byte row alignment for a GPU-local copy. Using a buffer avoids
      // layered storage-image writes that fail on some compatibility drivers.
      const pitch=Math.ceil(nx/32)*32;
      size=[nx,ny,nz];layout={bytesPerRow:pitch*8,rowsPerImage:ny};
      const a=device.createBuffer({size:nx*ny*nz*8,usage:GPUBufferUsage.STORAGE});
      const b=device.createBuffer({size:pitch*ny*nz*8,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
      const tex=device.createTexture({dimension:'3d',size,format:'rgba16float',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
      const droplets=device.createBuffer({size:nx*ny*nz*8,usage:GPUBufferUsage.STORAGE});
      const gas=device.createTexture({dimension:'3d',size,format:'rgba16float',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
      grids=[a,b,tex,droplets,gas];
      const d=tex.createView();
      groups=[bind(stages[0],[[0,B(simU)],[1,B(field)],[2,B(a)],[4,B(bufB)],[7,B(droplets)],[8,B(film)],[9,B(airState)],[10,B(b)]]),
              bind(stages[1],[[0,B(simU)],[1,B(a)],[2,B(b)],[7,B(droplets)]])];
      view=bind(pipe,[[0,B(simU)],[1,B(params)],[2,d],[3,B(camU)],[4,B(bufB)],[6,sampler],[7,B(droplets)],[8,B(film)],[9,B(bufG)],[10,gas.createView()]]);
      sprayN=sprayCap+1;
      sprayBind=bind(sprayPipe,[[0,B(simU)],[1,B(params)],[2,B(spray)],[3,B(camU)],[7,B(bufP)]]);
    },
    prepare(encoder,{eye,width,height,time}){
      const gain=$('mlFoamOn').checked?val('mlFoamGain'):0;
      device.queue.writeBuffer(params,0,new Float32Array([...eye,time,width,height,1/width,1/height,
        gain,val('mlCellMm'),val('mlTint'),val('mlDetail')]));
      // Density, fill and the signed volume are independent of the camera.
      // Keep both fields resident when only the view or optics change.
      if(preparedStep===lab.steps)return;
      preparedStep=lab.steps;
      // Reuse the padded output buffer for both textures. The first
      // copy completes before the distance pass overwrites the buffer.
      for(let k=0;k<2;k++){
        const c=encoder.beginComputePass();
        c.setPipeline(stages[k]);c.setBindGroup(0,groups[k]);c.dispatchWorkgroups(...counts);
        c.end();
        encoder.copyBufferToTexture({buffer:grids[1],...layout},{texture:grids[k===0?4:2]},size);
      }
    },
    draw(pass){
      pass.setPipeline(pipe);pass.setBindGroup(0,view);pass.draw(3);
      if(sprayN>0){pass.setPipeline(sprayPipe);pass.setBindGroup(0,sprayBind);pass.draw(6,sprayN);}
    },
    destroy(){release();params.destroy()}
  };
}
