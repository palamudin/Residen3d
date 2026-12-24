// Residen3d / Matter Lab Relief 01, adapted to a perspective tangent frame.
// All three axes below are measured in 5 mm cells. Layer 9 stores both faces
// of the sand column. A small, bounded local walk suffices for the residual.
// Copyright (c) 2026 palamudin, MIT license in vendor/relief.
struct Facet {p:vec3f,n:vec3f}
const SAND_CELL=select(.005,.01,PHONE);
const SAND_MASK=select(511,255,PHONE);
fn grainBed(p:vec3f,ray:vec3f,N:vec3f,gain:f32)->Facet {
 let delta=vec3f(ray.x,dot(N,ray)/N.y,ray.z);
 let dir=vec2i(select(-1,1,delta.x>0.),select(-1,1,delta.z>0.));
 let inv=vec2f(dir)/max(abs(delta.xz),vec2f(.000001));
 let ro=vec3f(p.x/SAND_CELL,0.,p.z/SAND_CELL);
 let cellGain=gain*.005/SAND_CELL;
 let tEnd=-1.14*cellGain/delta.y;
 var t=-tEnd;
 var cell=vec2i(floor(ro.xz+t*delta.xz));
 let next=vec2f(max(vec2i(0),dir));
 for(var j=0;j<18;j++){
   let h=(textureLoad(tiles,cell&vec2i(SAND_MASK),9,0)-.5)*(2.2727*cellGain);
   let r=ro+delta*t;
   let u=r.xz-vec2f(cell);
   let stepT=(next-u)*inv;
   let span=min(stepT.x,stepT.y);
   let a=h.yz-h.xx;
   let b=h.ww-h.zy;
   let den=vec2f(dot(delta.xz,a),dot(delta.xz,b))-vec2f(delta.y);
   let dist=(vec2f(r.y)-vec2f(h.x+dot(u,a),h.w+dot(u-vec2f(1),b)))/max(vec2f(1e-10),den);
   let split=u.x+u.y+dist*(delta.x+delta.z);
   let ok=(den>vec2f(0))&(dist>=vec2f(-.0003))&(dist<=vec2f(span+.0003))&vec2<bool>(split.x<=1.0002,split.y>=.9998);
   let z=select(vec2f(1e6),dist,ok);
   if(any(ok)){
    let g=select(a,b,z.y<z.x);
    return Facet(p+ray*(t+min(z.x,z.y))*SAND_CELL,normalize(N-N.y*vec3f(g.x,0,g.y)));
   }
   if(t>tEnd){break;}
   cell+=select(vec2i(0),dir,stepT<=vec2f(span));
   t+=span;
 }
 return Facet(p,N);
}
struct Solid{@location(0) color:vec4f,@builtin(frag_depth) depth:f32}

// A relief projection reuses the same cell, rotation, layer and mip as
// sampleSoil. The three frames and their barycentric gradients stay outside
// the walk. Only the height slices need to be fetched inside the bracket.
struct BedProjection {m:mat2x2f,offset:vec2f,layer:i32,lod:f32}
struct BedChart {a:BedProjection,b:BedProjection,c:BedProjection,weights:vec3f,axis:f32}
fn bedProjection(cell:vec2f,gx:vec2f,gy:vec2f,rock:bool)->BedProjection{
 let shift=vec2f(soilHash(cell-31.67),soilHash(cell.yx+9.15));
 let angle=6.283185*soilHash(cell+vec2f(117.19,18.24));
 let v=vec2f(cos(angle),sin(angle));
 let m=mat2x2f(v,vec2f(-v.y,v.x))*((.89+.24*shift.y)/select(2.048,3.072,rock));
 let k=select(select(1,3,shift.x<.47),5,rock);
 let dx=m*gx;let dy=m*gy;
 let du=dot(dx,dx);let dv=dot(dy,dy);
 let rho=max(.5*max(du,dv),min(du,dv)+.000002);
 let level=clamp(.5*log2(max(.00000001,min(max(du,dv),rho)))+select(9.,8.,PHONE),0.,9.);
 return BedProjection(m,shift,k,level);
}
fn bedSkew(p:vec2f)->vec2f{return vec2f(p.x-.57735027*p.y,1.15470054*p.y);}
fn bedChart(uv:vec2f,dx:vec2f,dy:vec2f,rock:bool)->BedChart{
 let rate=select(.728,.47,rock);
 let cell=bedSkew(uv*rate);
 let base=floor(cell);
 let f=fract(cell);let upper=f.x+f.y>1.;
 let w=select(f,1.-f.yx,upper);
 let a=bedProjection(base+select(vec2f(0),vec2f(1),upper),dx,dy,rock);
 let b=bedProjection(base+vec2f(1,0),dx,dy,rock);
 let c=bedProjection(base+vec2f(0,1),dx,dy,rock);
 return BedChart(a,b,c,vec3f(1.-w.x-w.y,w),select(rate,-rate,upper));
}
fn bedValue(a:BedProjection,q:vec2f)->f32{
 return textureSampleLevel(groundMatter,sm,a.m*q+a.offset,a.layer,a.lod).b;
}
fn bedColumn(chart:BedChart,uv:vec2f,duv:vec2f)->f32{
 let k=bedSkew(duv)*chart.axis;
 let w=select(k,k.yx,chart.axis<0.);
 let bary=max(vec3f(0.),chart.weights+vec3f(-w.x-w.y,w));
 let q=uv+duv;
 let h=vec3f(bedValue(chart.a,q),bedValue(chart.b,q),bedValue(chart.c,q));
 let r=bary*bary*bary*(.096+h*h*3.42);
 return dot(h,r)/max(.000001,dot(r,vec3f(1.)));
}
fn bedSand(xz:vec2f)->f32{
 let p=xz/SAND_CELL; let u=fract(p);
 let h=(textureLoad(tiles,vec2i(floor(p))&vec2i(SAND_MASK),9,0)-.5)*.0113635;
 return select(h.x+dot(u,h.yz-h.xx),h.w+dot(u-vec2f(1.),h.ww-h.zy),u.x+u.y>1.);
}
struct BedProfile {
 soil:BedChart,rock:BedChart,uv:vec2f,xz:vec2f,slope:vec2f,
 carbonate:f32,cover:f32,gain:f32
}
const BED_AXIS=vec2f(.53,-.47);
fn bedHeight(m:BedProfile,offset:vec2f)->f32{
 var h=0.;
 if(m.cover<.999){h=bedSand(m.xz+offset);}
 if(m.cover>.001){
  let duv=offset+BED_AXIS*dot(m.slope,offset);
  var earth=.5;var stone=.43;
  if(m.carbonate<.999){earth=bedColumn(m.soil,m.uv,duv);}
  if(m.carbonate>.001){stone=bedColumn(m.rock,m.uv,duv);}
  let c=m.carbonate;
  let crust=smoothstep(.08,.92,c+(stone-earth)*c*(1.-c)*2.85);
  let rockHeight=(stone-.43)*.072;
  let soilHeight=(earth-.5)*.032;
  h=mix(h,mix(soilHeight,rockHeight,crust),m.cover);
 }
 return h*m.gain;
}
struct BedHit {p:vec3f,n:vec3f,uv:vec2f,sun:f32,ao:f32}
fn resolveBed(p:vec3f,V:vec3f,N:vec3f,L:vec3f,dx:vec2f,dy:vec2f,footprint:f32,dst:f32,
              carbonate:f32,cover:f32)->BedHit{
 let uv=p.xz+BED_AXIS*p.y;
 let viewDot=dot(N,V);
 let resolved=(1.-smoothstep(.0038,.013,footprint))*(1.-smoothstep(4.6,10.,dst));
 let gain=resolved*smoothstep(.083,.24,viewDot)*smoothstep(-.81,-.32,p.y)*smoothstep(.42,.69,N.y);
 if(gain<.002){return BedHit(p,N,uv,1.,1.);}
 var m:BedProfile;
 m.uv=uv;m.xz=p.xz;m.slope=-N.xz/N.y;
 m.carbonate=carbonate;m.cover=cover;m.gain=gain;
 let rise=viewDot/N.y;
 var point=p; var normal=N;var height=0.;
 if(cover<=.001){
  let grain=grainBed(p,-V,N,gain);
  point=grain.p;normal=grain.n;
  height=dot(point-p,N)/N.y;
 }else{
  if(carbonate<.999){m.soil=bedChart(uv,dx,dy,false);}
  if(carbonate>.001){m.rock=bedChart(uv,dx,dy,true);}
  // March from the nearest occupied slab bound to its back face.
  // Height is vertical relative to the underlying sloped triangle.
  let karst=smoothstep(.08,.92,carbonate+2.85*carbonate*(1.-carbonate));
  let limit=mix(.00569,mix(.0161,.0412,karst),cover)*gain;
  let travel=V.xz/rise;
  let steps=clamp(5.+ceil(1.25*limit*length(travel)/.005),6.,select(20.,8.,PHONE));
  let top=min(limit,max(.0,dst-.039)*rise);
  var front=top;var back=-limit;
  var above=top;var below=.0;
  for(var i=1;i<=20;i++){
   let z=mix(top,-limit,f32(i)/steps);
   let residual=z-bedHeight(m,z*travel);
   if(residual<=0.){back=z;below=-residual;break;}
   front=z;above=residual;
   if(f32(i)>=steps){break;}
  }
  // Bisect the first crossing rather than jumping to a rear ridge.
  for(var j=0;j<4;j++){
   let z=.5*(front+back);
   let residual=z-bedHeight(m,z*travel);
   if(residual>0.){front=z;above=residual;}else{back=z;below=-residual;}
  }
  // The final secant removes visible depth steps from the bounded walk.
  height=mix(back,front,below/max(.0000001,above+below));
  point=p+V*(height/rise);
 }
 let delta=point.xz-p.xz;
 let mapped=uv+delta+BED_AXIS*dot(m.slope,delta);
 // Cast a second ray toward the sun. All comparisons use local metres,
 // independent of the much coarser scene shadow map. A low sun can leave
 // the bottom of the crack in shade even with its rim in direct sunlight.
 let lightRise=dot(N,L)/N.y;
 var blocking=0.;
 if(lightRise>.0&&!PHONE){
  for(var k=0;k<5;k++){
   let t=array<f32,5>(.0035,.0075,.014,.024,.042)[k];
   if(t*lightRise+height>.042*gain){break;}
   let z=bedHeight(m,delta+t*L.xz);
   blocking=max(blocking,(z-height-.00055)/t-lightRise);
  }
 }
 let sun=1.-.89*smoothstep(.0,.18,blocking)*gain;
 let cavity=1.-.28*smoothstep(.0008,.008,-height);
 return BedHit(point,normal,mapped,sun,cavity);
}
