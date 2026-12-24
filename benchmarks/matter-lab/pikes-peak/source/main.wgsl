diagnostic(off, derivative_uniformity);
struct Constants {
 vp:mat4x4f,sl:mat4x4f,eye:vec4f,aim:vec4f,right:vec4f,up:vec4f,
 sun:vec4f,fill:vec4f,beam:vec4f,met:vec4f,opts:vec4f,
 body:vec4f,bx:vec4f,by:vec4f,bz:vec4f,
 wheels:array<vec4f,4>, reserved:vec4f,info:vec4f,extra:vec4f,roadY:vec4f,hubs:array<vec4f,4>,wakeLo:vec4f,wakeHi:vec4f,
 quality:vec4f, detail:vec4f,
 tune:vec4f, sunOffset:vec4f, wakeDiag:vec4f,
 apex:vec4f,optics:vec4f,
 spiral:array<vec4f,16>,
}
@group(0) @binding(0) var<uniform> C:Constants;
@group(0) @binding(1) var sm:sampler;
@group(0) @binding(2) var clampSam:sampler;

@group(0) @binding(4) var material:texture_2d_array<f32>;
@group(0) @binding(5) var tracks:texture_2d_array<f32>;
@group(0) @binding(6) var shadows:texture_depth_2d;
@group(0) @binding(7) var shadSampler:sampler_comparison;
@group(0) @binding(8) var hdr:texture_2d<f32>;
@group(0) @binding(9) var depth:texture_depth_2d;
struct SkyV {@builtin(position) clip:vec4f,@location(0) uv:vec2f}
@vertex fn fullscreen(@builtin(vertex_index) n:u32)->SkyV{
 let p=vec2f(f32(n&1u)*2.,f32(n>>1u)*2.);
 return SkyV(vec4f(p*vec2f(2,-2)+vec2f(-1,1),0.999999,1),p);
}
fn sat(a:f32)->f32{return clamp(a,0.,1.);}
fn hash2(p:vec2f)->f32{
 var p3=fract(p.xyx*vec3f(.1031,.1030,.0973));
 p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);
}
fn noise(p:vec2f)->f32{
 let f=fract(p); let u=f*f*(3.-2.*f);let i=floor(p);
 return mix(mix(hash2(i),hash2(i+vec2f(1,0)),u.x),mix(hash2(i+vec2f(0,1)),hash2(i+1.),u.x),u.y);
}
fn rot(p:vec2f,a:f32)->vec2f{return vec2f(cos(a)*p.x-sin(a)*p.y,sin(a)*p.x+cos(a)*p.y);}
// C.fill.w and C.opts.x are spare in the drone view. Keep the
// projection and every depth consumer on the same near / far pair.
fn viewNear()->f32{return select(.085,C.fill.w,C.extra.z==9.);}
fn viewScale()->f32{return select(1.0000123,C.opts.x,C.extra.z==9.);}
fn linearDepth(d:f32)->f32{
 return viewNear()*select(1.,viewScale(),C.extra.z==9.)/max(.000001,viewScale()-d);
}
fn worldClip(point:vec3f)->vec4f{
 if(C.extra.z!=9.){return C.vp*vec4f(point,1.);}
 // Use one view-space Z to construct both components. Subtracting
 // kilometre-scale translations twice destroys small height differences.
 var v=C.vp*vec4f(point-C.eye.xyz,0.);
 v.z=(v.w-viewNear())*viewScale();
 return v;
}
// ATMOSPHERE
// GRADE
// Project both the view and the beam through a common high cloud sheet.
// The same point on a line parallel to the sun maps to the same column,
// including from the mirror, a distant slope, a dust voxel or a pine tip.
fn cloudColumn(p:vec3f,ray:vec3f)->vec3f{
 let wind=vec2f(.819,.574)*(C.met.y*C.eye.w);
 let horizontal=ray.xz*(9600.-p.y)+(p.xz-vec2f(-1740.,4480.)-wind)*ray.y;
 return normalize(vec3f(horizontal,ray.y*6250.).xzy);
}
fn cloudVisibility(p:vec3f)->f32{
 if(C.apex.w<.5){return 1.;}
 let uv=domeUV(cloudColumn(p,C.sun.xyz),true);
 let mask=textureSampleLevel(dome,sm,uv,0.).a;
 // The cloud integral includes faint cirrus. Use the optical core for
 // direct attenuation and leave sky fill and ground bounce in shade.
 return 1.-.62*smoothstep(.15,.94,mask);
}
fn skyCol(ray:vec3f)->vec3f{
 let d=normalize(vec3f(ray.x,max(.00022,ray.y),ray.z));
 let clear=textureSampleLevel(dome,sm,domeUV(d,false),0.).rgb;
 // Anchor the solar disc and aureole to the very same direction used
 // by the shadows, even in the glass and on polished bodywork.
 let mu=sat(dot(ray,C.sun.xyz));
 let halo=.64*pow(mu,1540.)+3.6*pow(mu,26500.);
 let disc=16.*smoothstep(.999982,.999995,mu);
 let height=smoothstep(2850.,4300.,C.eye.y);
 let sky=clear*mix(vec3f(1.),vec3f(.32,.50,.75),height*smoothstep(.002,.286,d.y));
 // Translate the weather in its own horizontal plane, never rotate
 // the sky with the car. The distant layer moves less near the horizon.
 let wind=vec2f(.819,.574)*(C.met.y*C.eye.w);
 let travel=(C.eye.xz-vec2f(-1740.,4480.)-wind)*.000042;
 let shift=travel*inverseSqrt(1.+3.*dot(travel,travel));
 var incident=normalize(vec3f(d.xz*(1.-.16*height)+shift*d.y,d.y)).xzy;
 if(C.apex.w>.5){incident=cloudColumn(C.eye.xyz,d);}
 let cloud=textureSampleLevel(dome,sm,domeUV(incident,true),0.);
 return sky*(1.-cloud.a)+cloud.rgb+C.beam.rgb*(halo+disc)*(1.-cloud.a);
}
fn worldRay(uv:vec2f)->vec3f{
 let p=uv*2.-1.;
 return normalize(C.aim.xyz+C.aim.w*(C.right.xyz*p.x*C.right.w-C.up.xyz*p.y));
}
// Distant Front Range silhouettes beyond the sampled elevation patch.
// Local occlusion is still determined by the depth buffer and the DEM.
fn skyline(ray:vec3f,sky:vec3f)->vec3f{
 if(ray.y>.15){return sky;}
 let az=ray.xz*inverseSqrt(max(.0001,dot(ray.xz,ray.xz)));
 let across=vec2f(-az.y,az.x);
 let heading=.5+atan2(az.x,select(-az.y,1.,dot(az,az)<.000001))/(2.*PI);
 let parallax=dot(across,C.eye.xz-vec2f(-1740.,4480.))*(.001/(2.*PI));
 let warm=1.-smoothstep(.24,.5,C.sun.y);
 let haze=pow(sat(dot(ray,C.sun.xyz)),5.);
 let base=mix(vec3f(.28,.395,.545),vec3f(.405,.358,.373),warm);
 let elevation=smoothstep(3250.,3990.,C.eye.y);
 let air=mix(base*mix(vec3f(1.),vec3f(.61,.71,.84),elevation),C.beam.rgb*.66,haze*.64);
 let horizon=mix(air,sky,.49);
 var land=sky;
 // Profiles are in kilometres. A small displacement along the viewing
 // tangent gives nearby foothills more parallax than the distant crest.
 for(var i=0;i<4;i++){
  let k=f32(i);
  let u=heading+parallax/rangeRadius[i];
  let profile=textureSampleLevel(dome,sm,vec2f(u,(k+.5)/C.info.w),0.);
  let h=(profile.x-C.eye.y*.001)*profile.y-.0000785/profile.y;
  let below=h-ray.y;
  let edge=.0048-.0012*k;
  if(below < -edge){continue;}
  // Softer distant shoulders. Haze gathers in valleys and along the
  // eastern plain, where elevation alone should not make a dark band.
  let plain=smoothstep(.36,.96,az.x);
  // Break up the near two slopes below the crest. Use a continuous
  // arc here too, so the gullies don't crawl on a camera turn.
  var spur=0.;
  if(i>=2){
   let body=az*(23.+k*4.+ray.y*59.)+across*(35.*ray.y)+C.eye.xz*(.00028*k);
   let folds=noise(body);
   spur=(folds-.5)+.36*(noise(body*4.2+folds)-.5);
  }
  let foot=smoothstep(.002,.021+.022*k,below-.026*spur);
  let mist=mix(horizon,air,sat(.28*k+.34*foot));
  let ridge=sat((profile.z-.5)*(1.-foot)+.52+.79*spur);
  // Retain the blue of the valley on the forested side. Each visible
  // fold follows a fixed profile, lit from the same side as the foreground.
  let rib=az*(54.+11.*k+ray.y*156.)+across*(62.*ray.y+spur)+C.eye.xz*.00018;
  let draw=abs(.48-noise(rib+vec2f(2.3,1.5)*spur));
  let bank=dot(across,C.sun.xz)*(noise(rib+across*.65)-noise(rib-across*.65));
  let shade=sat(.28+.85*draw+.63*bank+.29*spur+.22*ridge);
  let tone=vec3f(.018,.044,.069)+C.beam.rgb*(.041+.029*plain)*shade;
  let eroded=abs(.49-noise(rib*2.9+vec2f(spur,.27*bank)));
  let relief=1.+.06*(profile.w-.5)*(1.-foot)+.13*spur+.067*(eroded-.27);
  let amount=sat((.075+(.151+.084*elevation)*k)*relief*(1.-.09*foot)*(1.-.21*plain));
  let rock=mix(mist,tone,amount);
  land=mix(land,rock,smoothstep(-edge,edge,below));
 }
 return land;
}
@fragment fn skyFS(v:SkyV)->@location(0)vec4f{
 let ray=worldRay(v.uv);let mu=sat(dot(ray,C.sun.xyz));
 return vec4f(skyline(ray,skyCol(ray))+C.beam.rgb*(.035*pow(mu,8.)+.14*pow(mu,42.)),1);
}
// Stable texel-scale penumbra and a small normal offset at close range.
// Static world in an 8K-or-smaller circular map. A small separate map
// follows the deformed car. Both use the same sun basis, at different scales.
@group(0) @binding(28) var carDepth:texture_depth_2d;
fn carSun(p:vec3f)->vec3f{
 let local=(C.sl*vec4f(p-C.body.xyz,0.)).xyz;
 return local*vec3f(16.,16.,625.)+vec3f(0.,0.,.5);
}
// At 16 m per texel the illumination lookup spans the entire stage.
// The actual receiver stays in place when the camera or near atlas moves.
@group(0) @binding(56) var mountain:texture_2d_array<f32>;
@group(0) @binding(57) var talusMap:texture_2d_array<f32>;
fn highland(xz:vec2f,layer:i32)->vec4f{
 let uv=(xz+vec2f(5632.,1536.))/16.;
 return textureSampleLevel(mountain,sm,clamp(uv,vec2f(.5),vec2f(463.5,815.5))/vec2f(464.,816.),layer,0.);
}
fn ridgeLight(p:vec3f)->f32{
 let h=highland(p.xz,0);
 return select(select(h.x,h.y,C.sun.x<0.),h.z,C.sun.y>.7);
}
fn sunVisibility(p:vec3f,n:vec3f,count:i32)->f32{
 let nd=sat(dot(n,C.sun.xyz));
 let bias=C.tune.w*(.72-.46*nd);
 let c=C.sl*vec4f(p+n*bias*144.,1.);
 let d=abs(c.xy-C.sunOffset.xy);
 let dist=max(d.x,d.y);
 let direct=cloudVisibility(p)*ridgeLight(p);
 if(dist>=.996||c.z<=0.||c.z>=1.){return direct;}
 let uv=c.xy*vec2f(.5,-.5)+.5+C.tune.yz;
 let z=c.z-bias*.0112;
 var sky=0.;
 if(count==1){
  sky=textureSampleCompareLevel(shadows,shadSampler,uv,z);
 }else{
  var footprint=max(.00024,C.tune.w*1.13);
  if(C.apex.w>.5&&count>=9){
   // Estimate penumbra from blocker distance, using raw depth in the
   // circular 144 m shadow atlas. Wrap taps just like the PCF sampler.
   let dims=vec2f(textureDimensions(shadows));
   var gap=0.;var hits=0.;
   for(var j=0;j<8;j++){
    let st=fract(uv+C.spiral[j].xy*max(C.tune.w, .00029));
    let blocker=textureLoad(shadows,vec2i(st*dims),0);
    let sep=(z-blocker)*400.;
    let w=smoothstep(.09,.3,sep);
    gap+=w*min(42.,sep);hits+=w;
   }
   let penumbra=.00465*gap/(144.*max(1.,hits));
   footprint=max(C.tune.w*1.12,.000105+penumbra);
  }
  let radius=footprint*inverseSqrt(f32(count));
  for(var i=0;i<count;i++){
   sky+=textureSampleCompareLevel(shadows,shadSampler,uv+C.spiral[i].xy*radius,z);
  }
  sky/=f32(count);
 }
 sky=mix(sky,1.,smoothstep(.745,.991,dist));
 let dp=p-C.body.xyz;
 if(dot(dp,dp)<238.&&sky>.001){
  let step=1./f32(textureDimensions(carDepth).x);
  let local=carSun(p+n*(step*(6.-3.2*nd)));
  let coverage=max(abs(local.x),abs(local.y));
  if(coverage<.99&&local.z>0.&&local.z<1.){
   let at=local.xy*vec2f(.5,-.5)+.5;
   let receiverZ=local.z-step*(.36-.16*nd);
   var car=textureSampleCompareLevel(carDepth,shadSampler,at,receiverZ);
   if(C.tune.x>.5&&count>1){
    let r=step*1.17;
    car=(car*2.+textureSampleCompareLevel(carDepth,shadSampler,at+vec2f(r,.33*r),receiverZ)
      +textureSampleCompareLevel(carDepth,shadSampler,at-vec2f(r,.33*r),receiverZ)
      +textureSampleCompareLevel(carDepth,shadSampler,at+vec2f(.33*r,-r),receiverZ)
      +textureSampleCompareLevel(carDepth,shadSampler,at-vec2f(.33*r,-r),receiverZ))/6.;
   }
   sky=min(sky,mix(car,1.,smoothstep(.9,.99,coverage)));
  }
 }
 return sky*direct;
}
fn light(p:vec3f,n:vec3f)->f32{
 return sunVisibility(p,n,i32(C.quality.w));
}
fn fog(c:vec3f,d:f32,dir:vec3f)->vec3f{
 let mu=sat(dot(C.sun.xyz,dir));
 let warm=1.-smoothstep(.23,.51,C.sun.y);
 let along=pow(mu,6.);
 let valley=(1.-smoothstep(-.28,.09,dir.y))*(1.-exp(-d*.00095));
 // Keep ridges above the driver crisp. Valleys below the road have
 // a longer path through dense air and lose red contrast first.
 let colour=mix(vec3f(.28,.395,.545),vec3f(.405,.358,.373),warm);
 let upland=smoothstep(3280.,3920.,C.eye.y);
 let far=smoothstep(560.,3800.,d)*upland*(1.-.65*warm);
 let basin=mix(colour,vec3f(.06,.105,.168),far);
 let mist=mix(basin,C.beam.rgb*.58,along*(.54-.31*far));
 let extinction=d*C.met.z*(.000214+.00014*valley+.00008*warm);
 let base=mix(c,mist,1.-exp(-extinction*vec3f(.84,1.,1.24)));
 return mix(base,mist,smoothstep(3120.,4930.,d));
}
@group(0) @binding(13) var relief:texture_2d<f32>;
@group(0) @binding(14) var spill:texture_2d<f32>;
struct RoadFrame {pos:vec4f,x:vec4f,n:vec4f}
@group(0) @binding(15) var<storage,read> spine:array<RoadFrame>;
// LOOKUP
// Three independent local mineral samples on a triangular lattice. Coordinates
// are frozen to the road. Rotate normal gradients back into its tangent frame.
struct Seamless {a:vec4f,b:vec4f,c:vec4f,gain:vec3f}
fn mineralFrame(key:vec2f)->vec4f{
 let spin=6.283185*hash2(key+vec2f(19.,5.));
 return vec4f(cos(spin),sin(spin),hash2(key+33.28),hash2(key+79.32));
}
fn mosaic(t:vec2f)->Seamless{
 let skew=vec2f(t.x-t.y*.57735027,t.y*1.15470054);
 let cell=floor(skew);let f=fract(skew);let flip=f.x+f.y>1.;
 let p=select(f,1.-f,flip);
 let a=cell+select(vec2f(0),vec2f(1),flip);
 let s=select(1.,-1.,flip);
 let w=max(vec3f(0),vec3f(1.-p.x-p.y,p));
 let cubic=w*w*(3.-2.*w);
 return Seamless(mineralFrame(a),mineralFrame(a+vec2f(s,0)),mineralFrame(a+vec2f(0,s)),cubic/dot(cubic,vec3f(1)));
}
fn stoneAt(sampler0:sampler,uv:vec2f,r:vec4f,l:i32,lod:f32)->vec4f{
 let t=mat2x2f(r.xy,vec2f(-r.y,r.x));
 let v=textureSampleLevel(material,sampler0,fract(t*uv+r.zw),l,lod);
 return vec4f(v.x,transpose(t)*(v.gb-.5)+.5,v.w);
}
fn mixStone(sampler0:sampler,t:vec2f,cell:Seamless,l:i32,lod:f32)->vec4f{
 let g=cell.gain;
 let sample=stoneAt(sampler0,t,cell.a,l,lod)*g.x+stoneAt(sampler0,t,cell.b,l,lod)*g.y+stoneAt(sampler0,t,cell.c,l,lod)*g.z;
 let mean=vec4f(.52,.5,.5,.582);
 return clamp((sample-mean)*inverseSqrt(dot(g,g))+mean,vec4f(0),vec4f(1));
}

// A loaded cross section gives us a lateral centre and an effective width.
// Integrate the stored stroke, never the live car pose, so old impressions
// stay fixed through camera changes, turnarounds and cache eviction.
fn tyrePrint(t:vec2f,localS:f32,foot:vec2f,grain:f32)->vec3f{
 var mass=0.;var moment=0.;var width=0.;
 for(var i=-6;i<=6;i++){
  let offset=.043*f32(i);
  let pressure=max(0.,tread(t.x+offset,t.y));
  mass+=pressure;moment+=pressure*offset;
  width+=smoothstep(.00012,.002,pressure);
 }
 // Broad slides and overlapping tracks smear out individual tread blocks.
 let x=-moment/max(.00001,mass);
 let imprint=(1.-smoothstep(6.6,9.5,width))*(1.-smoothstep(.103,.138,abs(x)));
 // Match the rubber's 42 transverse blocks and 49 mm longitudinal
 // channels. Sand dislodges in patches and the fins crumble at the edges.
 let crust=noise(t*vec2f(14.8,8.2));
 let wear=noise(t*vec2f(47.,26.7));
 let chip=(grain-.54)*.062+(wear-.5)*.085;
 let phase=vec2f(x*20.37,fract(localS)*19.+abs(x)*3.82+crust*.19)+chip;
 let cell=fract(phase+.5)-.5;
 let blur=vec2f(.062,.081)+min(vec2f(.28),foot*9.);
 let edge=clamp((abs(cell)-vec2f(.117,.139)+blur)/(2.*blur),vec2f(0),vec2f(1));
 let ridge=1.-edge*edge*(3.-2.*edge);
 let coverage=1.-smoothstep(vec2f(.007),vec2f(.023),foot);
 let ridgeHeight=ridge*coverage;
 let gradient=sign(cell)*(3.*edge*(1.-edge)/blur)*coverage;
 let slope=vec2f(20.37*gradient.x*(1.-ridgeHeight.y),0.)+
   vec2f(3.82*sign(x),19.)*gradient.y*(1.-ridgeHeight.x);
 let fidelity=imprint*smoothstep(.19,.59,crust*.48+wear*.32+grain*.20);
 // Rounded ridges of uncompressed fines stand about a millimetre proud.
 return fidelity*vec3f(.00135*slope,1.-(1.-ridgeHeight.x)*(1.-ridgeHeight.y));
}
fn reliefAt(t:vec2f)->vec4f{
 let d=vec2f(textureDimensions(relief));
 return textureSampleLevel(relief,sm,vec2f(.5+t.x*(80./1024.),fract(t.y*(48./4096.)))+.5/d,0.);
}
fn closeUp(s:f32)->f32{return 1.-smoothstep(26.,34.,abs(s-C.extra.x));}
struct WIn { @location(0) p:vec3f,@location(1) n:vec3f,@location(2) a:vec4f }
struct V {@builtin(position) clip:vec4f, @location(0) p:vec3f, @location(1) n:vec3f, @location(2) a:vec4f}
// Interpolate station relative to an integer metre. At 20 km the absolute
// f32 coordinate loses millimetres, enough to break up the tread grooves.
fn roadOrigin()->f32{return floor(C.extra.x)*C.up.w;}
fn patchVertex(i:u32,tile:u32)->V{
 let j=i/393u;let k=i32(i%393u);
 let x=select(f32(k-196)*.025,sign(f32(k-196))*select(5.6,6.6,k==0||k==392),k<2||k>390);
 let s=f32(tile)-24.+f32(j)/12.;
 let a=spine[tile+j/12u];let b=spine[tile+j/12u+1u];let f=f32(j%12u)/12.;
 let n=mix(a.n.xyz,b.n.xyz,f);
 let base=mix(a.pos.xyz,b.pos.xyz,f)+x*mix(a.x.xyz,b.x.xyz,f);
 let bed=mix(-tread(x,s)*C.up.w,reliefAt(vec2f(x,s)).w,closeUp(s)* (1.-smoothstep(4.9,6.25,abs(x))));
 let p=base+vec3f(0.,-.012*abs(x)-.25*smoothstep(4.8,6.6,abs(x))+bed,0.);
 let localS=f32(tile)-24.-roadOrigin()+f32(j)/12.;
 return V(worldClip(p),p,n,vec4f(x,localS,mix(a.x.y,b.x.y,f),1.));
}
@vertex fn fineRoad(@builtin(vertex_index) i:u32,@builtin(instance_index) tile:u32)->V{
 return patchVertex(i,tile);
}
// Tilted 22 degrees. Looking down the steering shaft, positive rack
// travel is clockwise, so the index stripe follows the right-hand tyre.
fn driveColumn(q:vec3f)->vec3f{
 let axis=vec3f(0.,.37460659,-.92718385);
 let a=C.met.w;
 return q*cos(a)+cross(axis,q)*sin(a)+axis*dot(axis,q)*(1.-cos(a));
}
fn getWorld(i:WIn)->V{
 var p=i.p;var n=i.n;var a=i.a;
 if(a.w>9.5){
  if(a.w==16.25){
   let hub=vec3f(-.38,.877,.331);
   p=hub+driveColumn(p-hub);
   n=driveColumn(n);
  }
  let tag=i32(a.w)-10;
  let w=tag/8;a.w=f32(tag%8+10);
  if(w>0){
   let wheel=C.wheels[w-1];
   let center=vec3f(select(-.791,.791,w==2||w==4),.35,select(1.365,-1.365,w>=3));
   p-=center;
   if(a.w==10.){a=vec4f(p,17.);}
   let track=vec2f(C.opts.y+center.x*C.opts.w+center.z*C.opts.z,C.extra.x+center.z*C.opts.w-center.x*C.opts.z);
   let contact=(reliefAt(track).w-C.roadY[w-1])*(1.-C.bz.w);
   let spin=rot(p.yz,wheel.x);let steering=rot(vec2f(p.x,spin.y),-wheel.y);
   p=center+C.hubs[w-1].xyz+vec3f(steering.x+wheel.w,spin.x+wheel.z+contact-.002,steering.y);
   let ns=rot(n.yz,wheel.x);let nd=rot(vec2f(n.x,ns.y),-wheel.y);
   n=vec3f(nd.x,ns.x,nd.y);
  }
  let basis=mat3x3f(C.bx.xyz,C.by.xyz,C.bz.xyz);
  // Project close layers relative to the lens. At high altitude a world
  // transform loses the depth difference between badges, paint and panels.
  let local=basis*p;
  var clip=C.vp*vec4f((C.body.xyz-C.eye.xyz)+local,0.);
  if(C.extra.z==9.){clip.z=(clip.w-viewNear())*viewScale();}
  else{clip.z-=.085*6900./(6900.-.085);}
  return V(clip,C.body.xyz+local,basis*n,a);
 }else if(a.w==1.&&C.up.w>.5){
  p.y-=tread(a.x,a.y);
 }
 return V(worldClip(p),p,n,a);
}
// The low bits keep the original surface kind. Both ends of a rail
// share their joint's transform with the adjacent panel and its fittings.
struct RoadPose { x:vec4f,y:vec4f,z:vec4f }
@group(0) @binding(42) var<storage,read> roadPoses:array<RoadPose>;
fn poseVector(m:RoadPose,p:vec4f)->vec3f{
 return vec3f(dot(m.x,p),dot(m.y,p),dot(m.z,p));
}
@vertex fn geo(i:WIn)->V{
 if(i.a.w>=64.){
  let id=u32(i.a.w)>>6u;
  let m=roadPoses[id];
  let p=poseVector(m,vec4f(i.p,1.));
  let n=poseVector(m,vec4f(i.n,0.));
  return V(worldClip(p),p,n,vec4f(i.a.xyz,i.a.w-f32(id*64u)));
 }
 var v=getWorld(i);
 // Coarse rows share the metre anchors of the wheel-scale road mesh.
 if(i.a.w==1.&&C.up.w>.5){
  v.a.y-=roadOrigin();
  v.a.z=spine[u32(round(i.a.y+24.))].x.y;
 }
 return v;
}
@vertex fn shadowCar(i:WIn)->@builtin(position) vec4f{
 if(i.a.w==12.){return vec4f(0.,0.,-1.,1.);}
 return vec4f(carSun(getWorld(i).p),1.);
}
// The structural road ribbon casts into the distant world. Its small
// receiver bias leaves millimetre-scale relief to the local height field.
@vertex fn shadowGeo(i:WIn)->@builtin(position) vec4f{
 if(i.a.w>=64.){
  let p=poseVector(roadPoses[u32(i.a.w)>>6u],vec4f(i.p,1.));
  return C.sl*vec4f(p,1.);
 }
 let pos=i.p-vec3f(0.,select(0.,.035,i.a.w==1.),0.);
 return C.sl*vec4f(pos,1.);
}
@vertex fn clearSun(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{
 return vec4f(f32(i&1u)*4.-1.,f32(i>>1u)*4.-1.,1.,1.);
}
// Ambient light from the live sky and the same off-screen canopy seen
// in the car paint. Tabulate once per view at 32 bearings, 3 surface
// tilts and one rough grazing lobe. 128 texels at every render scale.
@group(0) @binding(55) var incidentLight:texture_2d<f32>;
@fragment fn integrateSky(v:SkyV)->@location(0) vec4f{
 let az=(v.uv.x-.5)*6.2831853;
 let row=floor(v.clip.y);
 let elevation=min(row,2.)*.78539816;
 let axis=vec3f(sin(az)*cos(elevation),sin(elevation),cos(az)*cos(elevation));
 var sum=vec4f(0.);
 var weights=0.;
 for(var i=0;i<128;i++){
  // Equal solid angles. Keep nodes fixed in world space as the lens turns.
  let y=(f32(i)+.5)/128.;
  let t=2.39996323*f32(i);
  let r=sqrt(1.-y*y);
  let d=vec3f(sin(t)*r,y,cos(t)*r);
  let rough=sat(dot(vec3f(sin(az)*.98,.199,cos(az)*.98),d));
  let w=select(max(0.,dot(axis,d)),pow(rough,23.),row==3.);
  if(w<.0001){continue;}
  let uv=vec2f(.5+t*.15915494,.5-.46*(asin(y)-.45));
  let forest=textureSampleLevel(canopy,sm,uv,0.)*(1.-smoothstep(.935,.998,y));
  // The direct solar lobe is already integrated by the shadowed key.
  let cloud=textureSampleLevel(dome,sm,domeUV(cloudColumn(C.eye.xyz,d),true),0.);
  let clear=textureSampleLevel(dome,sm,domeUV(d,false),0.).rgb;
  let air=mix(vec3f(1.),vec3f(.50,.72,.86),smoothstep(2850.,4300.,C.eye.y)*smoothstep(.02,.4,y));
  let sky=(clear*air*(1.-cloud.a)+cloud.rgb)*(1.-forest.a);
  sum+=vec4f(sky+forest.rgb,forest.a)*w;
  weights+=w;
 }
 return sum/max(.0001,weights);
}
fn tableLight(n:vec3f)->vec4f{
 let u=.5+.15915494*atan2(n.x,n.z+.0000001);
 return textureSampleLevel(incidentLight,sm,vec2f(u,.125+.31830989*asin(sat(n.y))),0.);
}
fn gradeLight(base:vec3f,n:vec3f,ao:f32,vis:f32)->vec3f{
 let ndl=max(0.,dot(C.sun.xyz,n));
 let fill=vec3f(.16,.243,.36)*(.46+.54*sat(n.y))+vec3f(.14,.089,.056)*(.73-.34*n.y);
 let side=sat(.63-.53*n.y);
 let clay=mix(vec3f(.105,.096,.09),vec3f(.21,.122,.055),C.up.w);
 let bounce=clay*C.beam.rgb*side*sat(C.sun.y)*(.32+.43*vis)*ao;
 let tint=smoothstep(4.,16.,C.quality.w);
 return base*ao*(fill+C.beam.rgb*ndl*vis*1.42+tint*bounce);
}
// Thin foliage, in linear light. Approximate a single diffuse transmission
// event. The longer paths inside a folded blade lose more red and blue.
// Thickness is relative optical depth, not a measured extinction coefficient.
fn leafTransmission(ray:vec3f,n:vec3f,thickness:f32,dry:f32,access:f32)->vec3f{
 let incidence=dot(n,C.sun.xyz);
 let through=sat(.35-.78*incidence);
 let forward=sat(dot(ray,C.sun.xyz));
 let path=thickness*(1.33-.48*abs(incidence));
 let pigment=mix(vec3f(1.86,1.31,3.02),vec3f(.97,1.35,2.64),dry);
 let trans=exp(-pigment*path);
 let phase=.22+.41*forward*forward+.73*pow(forward,9.);
 return C.beam.rgb*access*trans*phase*(.18+.82*through);
}
// Both SDF needles and their atlases use this model. The tips and gaps
// admit direct sunlight while the interior gets mostly cool skylight.
fn coniferLight(ray:vec3f,n:vec3f,albedo:vec3f,height:f32,air:f32,gap:f32,vis:f32,tip:f32)->vec3f{
 let sky=(.29+.71*height)*(.65+.35*air);
 let incidence=dot(n,C.sun.xyz);
 let sunlight=sat(.31+.78*incidence+.17*tip);
 let exposed=vis*(.17+.83*gap);
 let ambient=vec3f(.235,.325,.447)*sky+vec3f(.055,.049,.037)*(1.-height);
 let key=C.beam.rgb*(.066+vis*.934)*(.11+sunlight*(.46+.85*gap)+.13*tip);
 var c=albedo*(ambient+key);
 if(C.sunOffset.w>.5){
  let thickness=1.81-.57*tip-.24*gap+.28*(1.-air);
  let scatter=leafTransmission(ray,n,thickness,.09,exposed*sky*tip);
  let lobe=sat(dot(reflect(ray,n),C.sun.xyz));
  let wax=(.0019+.015*pow(lobe,17.))*exposed*tip;
  c+=scatter*.75+wax*C.beam.rgb+albedo*vec3f(.023,.031,.045)*(1.-vis)*sky;
 }
 return c;
}
fn carPaint(p:vec3f,n0:vec3f,L:vec3f,srgb:vec3f,k:i32,vis:f32)->vec3f{
 let v=normalize(C.eye.xyz-p);let n=select(n0,-n0,dot(n0,v)<0.);
 let view=sat(dot(n,v));let r=reflect(-v,n);
 let gloss=pow(sat(dot(n,normalize(v+L))),select(38.,202.,k==11||k==12));
 let fresnel=.045+.91*pow(1.-view,4.);
 let hei=sat((p.y-C.body.y)*.88+.17);
 // The clear coat sees the baked dome, a layered mountain horizon and
 // an irregular treeline. Keep the horizon world-locked as panels bend.
 let az=r.xz*inverseSqrt(max(.0001,dot(r.xz,r.xz)));
 let wood=1.-smoothstep(3330.,3680.,C.eye.y);
 let ridge=.011+.162*noise(az*4.2)+.057*noise(az*18.);
 let crown=.046+.23*noise(az*6.75)+.143*noise(az*52.)+.078*noise(az*137.);
 let skyLight=skyCol(r)*mix(.71,1.,smoothstep(.09,.39,r.y));
 let terrain=mix(vec3f(.117,.125,.138),vec3f(.204,.134,.078),C.up.w);
 let ground=terrain*(.17+.71*hei)*(.71+.29*smoothstep(-.26,.01,r.y));
 let forest=mix(vec3f(.012,.021,.017),vec3f(.061,.084,.054),noise(az*79.+r.y*7.));
 let horizon=mix(vec3f(.111,.136,.169),forest,wood*(1.-smoothstep(crown-.016,crown+.016,r.y)));
 var env=mix(mix(ground,horizon,smoothstep(-.049,.037,r.y)),skyLight,
   smoothstep(-.014,.014,r.y-mix(ridge,max(ridge,crown),wood)));
 if(C.tune.x>.5&&(k==11||k==12||k==13)&&r.y>-.56){
  let elev=asin(clamp(r.y,-1.,1.));
  let q=vec2f(.5+.15915494*atan2(r.x,r.z+1e-7),.5-.46*(elev-.45));
  let step=select(.00192,.00084,k==12);
  let a=textureSampleLevel(canopy,sm,q,0.);
  let b=textureSampleLevel(canopy,sm,q+vec2f(step,.0018),0.);
  let d=textureSampleLevel(canopy,sm,q-vec2f(step,.0018),0.);
  let probe=.5*a+.25*(b+d);
  let fade=smoothstep(-.56,-.27,r.y)*(1.-smoothstep(1.21,1.5,elev));
  env=env*(1.-fade*probe.a)+probe.rgb*fade;
 }
 if(k==17){
  // Undeformed wheel coordinates rotate with the rubber.
  let theta=atan2(srgb.y,srgb.z);
  let rad=length(srgb.yz);let treadWidth=abs(srgb.x);
  let block=cos(42.*theta+24.*treadWidth+.22*sin(84.*theta));
  let channels=smoothstep(.51,.85,cos(srgb.x*128.));
  let fine=noise(srgb.xy*279.+srgb.z*157.);
  let ridge=smoothstep(.71,.87,cos(rad*226.));
  let grain=smoothstep(.25,.95,fine);
  let dust=max(C.up.w,C.extra.w)*(.43+.52*grain);
  let tread=smoothstep(.321,.348,rad);
  let groove=max(channels,smoothstep(.42,.72,block));
  let mould=mix(.46*ridge,groove,tread);
  let tex=mix(vec3f(.022,.023,.026),vec3f(.112,.084,.056),dust*(.27+.48*tread))*(1.-.74*mould);
  return gradeLight(tex,n,.78,vis)+env*(.035+.076*fresnel)*(1.-mould)+vec3f(.061)*gloss*vis;
 }
 let local=p-C.body.xyz;
 let chassis=vec3f(dot(local,C.bx.xyz),dot(local,C.by.xyz),dot(local,C.bz.xyz));
 let panel=vec2f(1.28*chassis.x+.83*chassis.z,chassis.y);
 let sunRed=k==11&&srgb.x>srgb.y*1.5;
 let coated=C.apex.x>.5;
 var paint=srgb*srgb*select(vec3f(1.),vec3f(.565,.36,.388),sunRed);
 var grime=max(C.up.w,C.extra.w)*(1.-smoothstep(.09,.82,chassis.y+.16*noise(panel*8.)))*smoothstep(.25,.78,noise(panel*43.)+.22*noise(panel*331.));
 var key=vec3f(0.);
 var filmF=fresnel;
 if(coated&&(k==11||k==12||k==13)){
  // Powder follows both wheel arches and collects on the lower rear face.
  // Streaks live in the vehicle frame, including at standstill.
  let behind=select(-1.365,1.365,chassis.z>-.84)-chassis.z;
  let side=smoothstep(.63,.87,abs(chassis.x));
  let veil=smoothstep(.08,.51,behind)*(1.-smoothstep(.62,1.73,behind))*side;
  let sweep=vec2f(chassis.x+chassis.z,.92*chassis.y-.21*behind);
  let silt=noise(sweep*vec2f(12.,79.))*.46+.54*noise(panel*16.);
  let load=max(C.up.w,C.extra.w);
  let wake=1.-smoothstep(-2.15,-1.97,chassis.z);
  grime=sat(grime*.76+load*(.44*veil+.46*wake)*silt*(1.-smoothstep(.22,.94,chassis.y)));
  // Intersect downward reflections with the banked road plane. The painted
  // lines pass across the doors as the car crosses them or changes heading.
  let rLocal=r*mat3x3f(C.bx.xyz,C.by.xyz,C.bz.xyz);
  if(rLocal.y<-.055&&C.bz.w<.5){
   let travel=clamp(-chassis.y/rLocal.y,0.,22.);
   let groundXZ=chassis.xz+rLocal.xz*travel;
   let offset=abs(C.opts.y+dot(groundXZ,C.opts.wz));
   let width=.052+.035*travel;
   let line=sat(1.-abs(offset-.107)/width)*(.052/width);
   let border=sat(1.-abs(offset-4.037)/width)*(.058/width);
   let lane=(1.-C.up.w)*(line*vec3f(.47,.245,.023)+border*vec3f(.39,.39,.38));
   let dirt=smoothstep(4.25,4.85,offset);
   let tint=mix(terrain,vec3f(.217,.163,.113),dirt)+lane;
   let floorLight=vec3f(.29,.33,.38)+max(.0,L.y)*(.19+.66*vis)*C.beam.rgb;
   let roadLight=tint*floorLight*(.23+.77*smoothstep(.45,2.1,length(groundXZ*vec2f(1.,.52))));
   env=mix(env,roadLight,smoothstep(.055,.27,-rLocal.y));
  }
  // Isotropic GGX clear layer with correlated Smith visibility. Broaden
  // the highlight where one pixel spans a curved fender or a panel fold.
  let dnX=dpdx(n);let dnY=dpdy(n);
  let spread=min(.048,.11*(dot(dnX,dnX)+dot(dnY,dnY)));
  let alpha=select(.056,.034,k==12)+.161*grime;
  let a2=alpha*alpha+spread;
  let halfway=normalize(L+v+vec3f(1e-7));
  let noH=sat(dot(n,halfway));
  let noL=sat(dot(n,L));
  let q=1.-noH*noH*(1.-a2);
  let D=a2/(q*q);
  let zL=view*sqrt(noL*noL*(1.-a2)+a2);
  let zV=noL*sqrt(view*view*(1.-a2)+a2);
  let F=.041+.959*pow(1.-sat(dot(v,halfway)),5.);
  let flash=.5*D*F*noL/max(.001,zL+zV);
  key=C.beam.rgb*vis*(flash/(1.+flash*.078))*(1.-.88*grime);
  filmF=.043+.957*pow(1.-view,5.);
 }
 paint=mix(paint,vec3f(.28,.176,.102),.46*grime);
 var c=gradeLight(paint,n,.23+.77*hei,vis);
 // Scratched alloy guards, recessed fasteners and underfloor ribs.
 if(k==16&&chassis.y<.35&&dot(n,C.by.xyz)<-.51){
  let a=abs(chassis.x);let z=chassis.z;
  let plate=(1.-smoothstep(.54,.552,a))*(1.-smoothstep(1.78,1.8,abs(z)));
  let seam=min(abs(a-.49),abs(abs(z-.07)-.85));
  let bolt=length(vec2f(a-.454,fract(z*2.4+.1)/2.4-.2083));
  let grit=noise(chassis.xz*71.);
  let scuff=pow(noise(chassis.xz*vec2f(312.,5.7)),3.);
  let rib=smoothstep(.54,.95,cos(a*96.))*smoothstep(.2,.46,abs(z));
  let rail=1.-smoothstep(.018,.032,abs(a-.649));
  let guard=vec3f(.236,.236,.22)*(.83+grit*.28+scuff*.49)*(1.-.53*rib);
  let metal=mix(vec3f(.056,.06,.062),guard,plate)+.13*rail;
  let rim=smoothstep(.006,.014,seam)*smoothstep(.01,.019,bolt);
  c=gradeLight(metal*mix(.25,1.,rim),n,.78,vis)+.048*metal+.15*env*(.7+rib);
 }
 let refPower=select(.15,.83,k==11||k==12||k==13)*(1.-grime*.72);
 if(coated&&sunRed){
  // Pearl basecoat seen through two boundaries. Broad coloured flake
  // reflection under a tighter, neutral clear highlight.
  let roll=sat(dot(n,normalize(v+L+vec3f(1e-7))));
  let lobe=pow(roll,25.)+.53*pow(roll,104.);
  let pearl=vec3f(.218,.026,.013)*lobe*vis*C.beam.rgb*(1.-grime);
  let tint=mix(vec3f(.68,.59,.61),vec3f(.91,.93,.93),view);
  let face=.72+.28*smoothstep(.04,.51,chassis.y);
  let surface=(c*tint*face+pearl)*(1.-.86*filmF);
  c=surface+key+env*(filmF+.019)*(.59+.41*hei)*(1.-.8*grime);
 }else{
  if(sunRed){
   let glaze=pow(sat(dot(n,normalize(v+L))),613.);
   let roll=pow(sat(dot(n,normalize(v+L))),14.);
   let flake=noise(panel*271.);
   c*=.81+.19*smoothstep(.04,.53,chassis.y);
   c+=paint*roll*vis*(.19+.064*flake)+C.beam.rgb*(glaze*1.88+gloss*.17)*vis;
   c+=vec3f(.082,.041,.025)*pow(1.-view,3.)*hei;
  }
  c+=refPower*(env*(fresnel+.028+.022*C.tune.x)*(.36+.64*hei)+C.beam.rgb*gloss*vis*.75);
 }
 if(k==11&&sunRed&&srgb.b>.103){
  // The skin kernel encodes the loss of clear coat where a panel folds.
  let pressure=smoothstep(.103,.162,srgb.b);
  let grain=noise(vec2f(13.,580.)*panel)+.32*noise(panel*610.);
  let scrape=pressure*smoothstep(.84,1.18,grain)*(.68-.46*smoothstep(.62,1.05,chassis.y));
  let steel=vec3f(.225,.216,.197)*(.34+.92*sat(dot(n,L))*vis)+.26*env;
  c=mix(c,steel,scrape);
 }
 if(k==12){
  let film=mix(vec3f(.006,.009,.011),vec3f(.011,.018,.021),smoothstep(.42,1.28,chassis.y));
  c=film+env*vec3f(.93,1.,1.03)*(.135+.72*fresnel)+vis*gloss*.73;
  if(coated){
   // The second glass/air boundary adds a weaker internal reflection.
   // Attenuate transmission along the longer optical path at glancing angles.
   let path=inverseSqrt(.565+.435*view*view);
   let absorb=exp(-vec3f(1.03,.68,.61)*path);
   let backing=film*(.49+.51*hei)+vec3f(.013,.015,.016)*absorb;
   let f=filmF*(1.+(1.-filmF)*(1.-filmF)*absorb*absorb);
   c=backing*(1.-filmF)+env*(f+.061*absorb)+key;
   if(chassis.z< -1.26&&abs(chassis.x)<.57){
    // The rear defogger uses the original rake of the HT15 rear glass.
    let u=((1.397-chassis.y)*.36-(chassis.z+1.277)*.93)*23.;
    let span=max(.015,fwidth(u));
    let line=(1.-smoothstep(.0,.5*span+.026,abs(fract(u)-.5)))*.035/(span+.045);
    c+=vec3f(.080,.041,.021)*line*(1.-smoothstep(.43,.93,span))*(1.-filmF);
   }
  }
  if(srgb.x>1.){
   // Original pane UVs survive the deformation kernel and camera changes.
   let m=textureSampleLevel(fissures,clampSam,srgb.gb,0.).r;
   let aa=textureSampleLevel(fissures,clampSam,srgb.gb+vec2f(.00053,.00022),0.).r;
   let split=textureSampleLevel(fissures,clampSam,srgb.gb-vec2f(.00053,.00022),0.).r;
   let glint=vec3f(.53,.68,.78)+C.beam.rgb*(.33+gloss)*vis;
   c=mix(c,glint,sat(m*.78+(aa+split)*.47));
  }
 }
 if(k==13){
  c=select(c*.34+env*.41+gloss*vis,c*.22+env*vec3f(.58,.61,.64)+key,coated);
 }
 if(k==14){c+=vec3f(.54,.005,.001)*(.61+5.5*C.body.w);}
 if(k==15){c+=vec3f(.77,.76,.69);}
 return c;
}
// Granite fragments between the metric boulders. Each candidate lies in
// one cell, with a shared tangent frame for light and the displaced shadow.
// Optical relief only. Physics and large blocks retain their original mesh.
fn talusRelief(xz:vec2f,scale:f32,span:f32,density:f32)->vec3f{
 let pixel=span*scale;
 if(pixel>.51||density<=.001){return vec3f(0.);}
 let uv=xz*scale;
 let row=floor(uv);let f=fract(uv);
 let centre=vec2f(hash2(row),hash2(row+vec2f(18.2,47.3)));
 let seed=fract(37.*centre.x+41.*centre.y);
 let p=f-(.24+.52*centre);
 let v=normalize(centre+vec2f(-.5,-.5001));
 let r=vec2f(v.y,-v.x);
 let radius=.056+.166*seed*seed;
 // Vary flat faces and fracture planes without stretching the cast shadow.
 let q=vec2f(dot(p,v),dot(p,r)*1.28)/radius;
 let sq=abs(q+vec2f(q.y*.12,q.x*.23));
 let edge=max(max(sq.x,sq.y),.73*(sq.x+sq.y));
 let a=min(.72,.56*pixel/radius+.03);
 let mask=1.-smoothstep(1.-a,1.+a,edge);
 let sh=p+C.sun.xz*radius*.72;
 let rim=1.-smoothstep(.92-a,1.45+a,length(sh)/radius);
 let facets=sign(q)*smoothstep(vec2f(.14),vec2f(.37),sq);
 let tilt=facets.x*v+facets.y*r;
 let weight=density*(1.-smoothstep(.14,.51,pixel));
 return vec3f(tilt*.85*mask,(.37*seed-.06)*mask-.64*rim*(1.-mask))*weight;
}
// Reuse the loose aggregate field at its design scale (a 1.70 m tile).
// Follow a short ray through the same height samples used by the normals.
// Coherent rotation and offsets come from the world, even at a hairpin.
fn weatheredSoil(xz:vec2f,view:vec3f,up:vec3f,span:f32,depthM:f32)->vec4f{
 let tile=xz*.588;
 let cells=mosaic(xz*.827);
 let lod=clamp(log2(max(1.,span*602.)),0.,9.);
 var uv=tile;
 if(span<.021&&C.apex.x>.5){
  let angle=dot(view,up);
  let tangent=view.xz-angle*up.xz;
  let path=tangent*(depthM*.588*(1.-smoothstep(.004,.021,span))/max(.24,-angle));
  let start=tile-path*.48;
  var previous=1.-mixStone(sm,start,cells,1,lod).x;
  var t=0.;
  for(var i=1;i<=7;i++){
   t=f32(i)/7.;
   let error=1.-t-mixStone(sm,start+t*path,cells,1,lod).x;
   if(error<=0.){t-=sat(-error/max(.00001,previous-error))/7.;break;}
   previous=error;
  }
  uv=start+t*path;
 }
 return mixStone(sm,uv,cells,1,lod);
}
// Fallen needles in the duff. The curved, tapered sections have finite
// width in metres, with coverage integrated over the projected pixel.
fn pineLitter(uv:vec2f,foot:f32)->vec2f{
 let id=floor(uv);
 let a=hash2(id+7.19);
 let b=hash2(id+vec2f(17.4,8.5));
 let axis=rot(vec2f(1.,0.),a*6.283185);
 let q=fract(uv)-.34-.32*vec2f(b,fract(a*37.3));
 let along=dot(q,axis);
 let side=dot(q,vec2f(-axis.y,axis.x))+.68*along*along*(b-.5);
 let profile=1.-smoothstep(.55,1.,abs(along)/(.17+.14*b));
 let width=.0095*profile;
 let footprint=max(.0001,foot);
 let coverage=(1.-smoothstep(max(0.,width-footprint*.5),width+footprint*.5,abs(side)))
   *min(1.,2.*width/footprint)*(1.-smoothstep(.07,.29,foot));
 return vec2f(coverage,coverage*(.55+.6*fract(b*23.14)));
}
// Talus relief is integrated over the projected footprint in metres.
// Rotate the decoded gradient back to world axes as well as the coordinates.
fn debris(p:vec2f,span:f32,repeatMetres:f32,angle:f32)->vec4f{
 let st=rot(p,angle)/repeatMetres;
 let level=clamp(log2(max(1.,span*352./repeatMetres)),0.,9.);
 let fragment=textureSampleLevel(talusMap,sm,st,0,level);
 return vec4f(rot(fragment.xy*2.-1.,-angle),fragment.b-.5,fragment.a);
}
struct MountainBed{colour:vec3f,normal:vec3f,ao:f32}
fn alpineBed(p:vec3f,up:vec3f,geom:vec3f,span:f32,roadDist:f32,m:vec4f)->MountainBed{
 let terrain=highland(p.xz,1);
 let fall=(terrain.xy-.5)*3.;
 let grade=length(fall);
 let aspect=fall*inverseSqrt(.005+dot(fall,fall));
 let convex=dot(terrain.zw-vec2f(.5),vec2f(.31,.166));
 let hollow=1.-smoothstep(-.112,.017,convex);
 let spur=smoothstep(.014,.155,convex);
 // Warp the contours at two unrelated wavelengths. The slope is a vector
 // field, so sample along it instead of rotating absolute coordinates.
 let watershed=vec2f(noise(p.xz*.0049),noise(rot(p.xz,1.15)*.0071))-.5;
 let water=p.xz+watershed*57.;
 let fold=rot(water,.67);
 let belt=noise(fold*.015+vec2f(.013,-.004)*p.y);
 let gutter=rot(water*.05+vec2f(.48*belt,.24*belt),.93);
 let along=rot(aspect,.93)*.92;
 let rill=.46*noise(gutter)+.27*(noise(gutter-along)+noise(gutter+along));
 let face=.63*grade+.37*length(up.xz)/max(.32,up.y);
 let steep=smoothstep(.46,.93,face+.19*(rill-.5));
 let dry=sat(.48+.29*aspect.y+.36*watershed.x+.27*(belt-.5)-.24*hollow);
 // On steep walls ease horizontal foreshortening using height as a
 // second axis. Project granite joints independently of the flow field.
 let plate=vec2f(.81*p.x+.58*p.z+.41*p.y,.81*p.z-.58*p.x-.63*p.y);
 let apron=p.xz+watershed*8.+vec2f(.28,-.33)*belt;
 let crags=debris(plate+watershed*23.,span,182.,.385);
 let rubble=debris(apron,span,41.7,-1.16);
 let gravel=debris(p.xz+vec2f(.11,-.1)*rill,span,7.65,2.31);
 let freckles=mix(noise(rot(p.xz,.83)*1.69),.5,smoothstep(.19,.89,span));
 let grains=mix(noise(plate*.38),.5,smoothstep(1.5,4.5,span));
 let veins=debris(rot(p.xz,1.023)*vec2f(1.,2.2)+watershed*51.,span*1.65,423.,.08);
 let broken=crags.z*.44+rubble.z*.53+gravel.z*.62+(grains-.5)*.34+(freckles-.5)*.38+.29*veins.z;
 let wash=(belt-.5)*.6+(rill-.5)*.92+.23*watershed.y;
 let wind=wash+broken;
 let high=smoothstep(3975.,4230.,p.y+wind*112.);
 let cliffs=smoothstep(.29,.83,.98*steep+.57*spur+.27*high+.41*wind+.34*crags.z);
 let blocks=smoothstep(.23,.78,.37+.43*cliffs+.45*high+.21*spur+.67*wind);
 let verge=smoothstep(6.,16.,roadDist+2.*wind);
 let roots=pressureAt(p.xz);
 let pasture=noise(p.xz*.047);
 let tussock=noise(p.xz*.235+pasture);
 let sward=smoothstep(.32,.59,.62*pasture+.38*tussock+.57*broken);
 let grass=sward*(1.-smoothstep(3690.,4115.,p.y+215.*(.52-pasture)))*(1.-steep);
 let plants=smoothstep(.31,.74,.65+.28*hollow-.64*steep-.61*high-.26*dry-.28*spur+wind);
 let turf=max(plants*verge*(1.-.71*blocks),grass*(.48+.46*verge))*smoothstep(5.65,7.9,roadDist)*(1.-roots.y);
 let cut=1.-smoothstep(6.2,13.,roadDist);
 let fines=mix(vec3f(.48,.354,.315),vec3f(.693,.566,.49),sat(.43+.29*belt+.28*rill+broken));
 let iron=mix(vec3f(.372,.279,.254),vec3f(.592,.479,.419),sat(.31+.39*rill+.39*crags.z+.36*rubble.z));
 let lichen=mix(vec3f(.318,.332,.196),vec3f(.573,.504,.337),sat(.08+.76*dry+.16*rill+broken));
 let mineral=mix(fines,iron,sat(.13+.46*cliffs+.67*blocks-.23*cut));
 var tone=mix(mineral,lichen,turf);
 let ice=smoothstep(3960.,4160.,p.y)*smoothstep(.42,.93,-aspect.y)*hollow*(1.-steep);
 let snow=smoothstep(.69,.91,ice+.29*wind+.19*broken)*(1.-cut);
 tone=mix(tone,vec3f(.92,.945,.963),snow);
 let near=1.-smoothstep(.034,.33,span);
 let chips=.52*gravel.z+.46*rubble.z+.41*crags.z+.21*veins.z+.11*(m.a-.5)*near+.12*(freckles-.5);
 tone*=1.+chips*(.87+.61*blocks)+.052*(grains-.5);
 let seams=.39+.75*blocks+.47*cliffs;
 let slope=crags.xy*(.32+cliffs*.97)+rubble.xy*(.53+.72*blocks)+gravel.xy*(.58+.27*blocks)+veins.xy*(.12+.43*cliffs);
 let tooth=(slope*(1.-.42*turf)+(m.gb-.5)*near*.98)*(1.-.73*snow);
 let n=normalize(mix(up,geom,.25+.42*cut)+vec3f(tooth.x,0.,tooth.y));
 let occ=seams*((1.-crags.a)*.53+(1.-rubble.a)*.72+(1.-gravel.a)*.88);
 let seal=1.-.42*roots.y-.09*roots.x;
 let ao=highland(p.xz,0).a*seal*max(.27,1.-occ)*(1.-.09*turf);
 return MountainBed(tone,n,ao);
}
@fragment fn shade(v:V)->@location(0)vec4f{
 let p=v.p;let delta=p-C.eye.xyz;let dist=length(delta);let ray=delta/dist;
 let kind=i32(round(v.a.w));var n=normalize(v.n);let L=C.sun.xyz;
 let flatVis=light(p,n);
 if(kind>=10){return vec4f(carPaint(p,n,L,v.a.xyz,kind,flatVis),reflectionTag(n,kind));}
 var c=vec3f(0.);
 let plane=(p.xz+vec2f(.32,.18)*p.y);
 let uv=v.a.xy;let g=C.up.w;
 let dx=dpdx(p);let dy=dpdy(p);
 let detailFade=1.-smoothstep(38.,156.,dist);
 var ao=1.;
 var base=v.a.rgb;
 var sparkle=0.;
 var reflected=vec3f(0.);
 let minerals=C.apex.x>.5;
 let m=textureSampleLevel(material,sm,fract(plane*.35),1,clamp(log2(max(.001,dist*.157)),0.,8.));
 let cloud=mix(.68,1.,smoothstep(.19,.61,noise(p.xz*.00104+C.eye.w*.0013)));
 var vis=flatVis*select(cloud,1.,C.apex.w>.5);
 if(kind==0){
  let area=cross(dx,dy);
  let calc=area*inverseSqrt(max(1.e-28,dot(area,area)));
  let geom=select(n,select(calc,-calc,calc.y<0.),dot(calc,calc)>.99);
  // Attenuate detail smaller than the projected footprint, including
  // grazing-angle pixels that can cover many metres of hillside.
  let span=max(length(dx),length(dy));
  let forestEdge=noise(p.xz*.013)+.42*(noise(p.xz*.048)-.5);
  let altitude=p.y+114.*(forestEdge-.5);
  let alpine=smoothstep(3380.,3630.,altitude)*smoothstep(5.52,7.13,v.a.x);
  let up=n;
  if(alpine<1.){
   let coarse=mix(noise(plane*.087),.5,smoothstep(4.,14.,span));
   let fine=mix(noise(plane*.94),.5,smoothstep(.36,1.54,span));
   // Two oblique projections give outcrops a broken, irregular grain even
   // on steep banks. Do not use elevation alone for the granite layers.
   let land=vec2f(dot(p,vec3f(.83,.38,.56)),dot(p,vec3f(-.54,.63,.82)));
   let basin=noise(land*.0072);
   let warm=noise(land*.021+basin*.93);
   let tree=smoothstep(3370.,3660.,p.y+104.*(warm-.5));
   let slope=1.-smoothstep(.59,.955,n.y);
   let band=noise(land*vec2f(.049,.096)+coarse*.47+warm*1.6);
   let ridge=noise(plane*.016+vec2f(warm*.65,v.a.y)+band*.12);
   let stripe=noise(land*vec2f(.24,.39)+1.3*ridge+.48*coarse);
   let stratum=mix(stripe,.5,smoothstep(2.,6.7,span));
   let crag=smoothstep(.34,.765,.46*ridge+.33*band+.21*coarse);
   let scree=smoothstep(.32,.76,.44*coarse+.24*stratum+.32*warm);
   let stoneWeight=sat(.83*tree+slope*.85);
   // Fold the terrain normals at metre scales and keep the silhouette of
   // the DEM. Joint shadows break up into talus instead of outlining cells.
   let fade=smoothstep(.96,3.6,span);
   let cuts=mix(noise(plane*.38+vec2f(band+.33*coarse,.64*stratum)),.5,fade);
   let chip=mix(cuts,fine,detailFade*.58);
   let facet=smoothstep(.22,.73,.48*chip+.31*stratum+.21*coarse);
   let j=vec3f(.48*(facet-.5)+.26*(coarse-.5),0.,.49*(chip-.5)+.34*(band-.5));
   let field=stoneWeight*(.21+.79*scree)*smoothstep(5.75,9.,v.a.x);
   let screeLight=talusRelief(p.xz,.87,span,field)+talusRelief(p.xz+vec2f(19.,41.),4.51,span,.26+field*.62);
   let split=vec2f(noise(p.xz*.223+vec2f(.36*ridge,.17*coarse)),noise(p.xz*.311+band));
   let slopeCrack=(split-.5)*stoneWeight*(1.-smoothstep(1.4,4.2,span));
   let fracture=screeLight.xy+.36*slopeCrack;
   n=normalize(mix(n,geom,.24+.26*slope)+vec3f(fracture.x,0.,fracture.y)+j*(.19+stoneWeight*(.31+.37*crag))
     +vec3f(m.g-.5,0.,m.b-.5)*(.87+.51*stoneWeight));
   var stone=mix(vec3f(.327,.233,.187),vec3f(.626,.466,.368),.21*v.a.z+.27*m.w+.52*scree);
   stone=mix(stone,vec3f(.335,.315,.297),.47*warm);
   stone=mix(stone,vec3f(.572,.432,.364),crag*.61)*(.78+.26*stratum+.18*coarse);
   // Residual snow collects in sheltered, north-facing hollows.
   let hollow=smoothstep(.36,.74,.58*basin+.26*band+.16*stratum);
   let snow=smoothstep(4060.,4350.,p.y+57.*fine)*hollow*smoothstep(.12,.48,-n.z)*smoothstep(.69,.88,n.y);
   let cliff=smoothstep(.39,.85,crag*.48+facet*.31+scree*.26)*tree;
   let joint=(1.-fade)*(1.-smoothstep(.015,.104,abs(cuts-.45)))*smoothstep(.22,.75,stratum);
   stone*=(1.-joint*.24)*(.81+.27*facet+.12*band);

   // This is the ground below the plants at every distance. Light and
   // water change the mineral exposure and humus, never paint in grass.
   let grade=dot(geom.xz,geom.xz)/max(.001,geom.y*geom.y);
   let site=growthAt(p.xz,p.y,v.a.x,grade);
   let runout=smoothstep(5.45,7.7,v.a.x+.64*(fine-.5));
   let roots=site.roots*runout;
   let cover=site.density*runout;
   let duff=sat(.84*roots+.39*cover+.11*site.moisture*runout);
   let bed=smoothstep(.25,.69,.36*coarse+.44*v.a.y+.2*facet);
   let outcrop=sat(.71*slope+.32*cliff+.48*tree+.46*smoothstep(3630.,4090.,p.y)
                  +.28*bed-.18-.44*duff)*runout;
   let exposed=1.-duff*.77;
   let mineral=weatheredSoil(p.xz,ray,geom,span,.006+.014*exposed);
   let fragments=talusRelief(p.xz+vec2f(5.16,8.83),11.17,span,exposed);
   let colour=sat(.28*warm+.22*bed+.32*fine+.18*site.dry);
   let ochre=mix(vec3f(.293,.202,.144),vec3f(.511,.382,.255),colour);
   let quartz=smoothstep(.55,.86,mineral.a+.28*(mineral.r-.51));
   let sand=mix(ochre,vec3f(.61,.54,.44),quartz*(.54+.21*bed));
   let humus=mix(vec3f(.188,.115,.069),vec3f(.331,.221,.14),.63*fine+.37*band);
   let floorTone=mix(sand,humus,duff*(1.-.63*quartz))*(1.-.17*site.moisture);
   let chipRelief=(.44+.72*exposed)*(mineral.gb-.5)+fragments.xy;
   n=normalize(n+vec3f(chipRelief.x,0.,chipRelief.y)*(1.-.86*outcrop));
   base=mix(floorTone*(.59+.48*mineral.a+.25*mineral.r+.51*fragments.z),stone,outcrop);
   base*=.69+.22*m.a+.17*fine+.051*crag+.44*screeLight.z+.16*slopeCrack.y;
   if(roots>.001&&span<.049){
    let needles=pineLitter(p.xz*6.3,span*6.3)
                 +pineLitter(vec2f(.8*p.x+.6*p.z,.8*p.z-.6*p.x)*9.1+4.37,span*9.1);
    let litter=roots*sat(needles.x);
    let rust=mix(vec3f(.31,.194,.09),vec3f(.61,.415,.211),sat(needles.y));
    base=mix(base,rust,litter);
   }
   base=mix(base,vec3f(.947,.951,.94),snow);
   ao=(.79+.16*v.a.y+.1*mineral.r)*(1.-.29*cover-.35*roots);
   if(minerals){
    // Exposed granite breaks up along joint sets. The channels between
    // outcrops accumulate finer, warmer material and shelter short grass.
    let deposit=noise(land*.13+vec2f(warm,coarse)*.57);
    let jointSet=noise(land*vec2f(.084,.236)+vec2f(basin,.34*band)+.18*deposit);
    let breaks=.53*deposit+.31*jointSet+.16*chip;
    let granite=stoneWeight*smoothstep(.26,.76,breaks)*smoothstep(5.1,8.6,v.a.x);
    let fan=(1.-granite)*tree*(1.-slope)*smoothstep(.28,.63,band+.2*(deposit-.5));
    let blade=smoothstep(.18,.86,.44*band+.56*bed);
    base*=mix(vec3f(1.),vec3f(.77,.87,.97),granite*.76);
    base=mix(base,vec3f(.474,.375,.221)*(.62+.41*coarse+.37*fine),fan*blade*.58*(1.-snow));
    let scale=1.-smoothstep(.52,2.2,span);
    let soilRock=scale*granite*(1.-snow);
    let cleft=jointSet-.48+.17*(chip-.5);
    let crack=1.-smoothstep(.013,.07+.061*span,abs(cleft));
    let bank=vec3f(.38,.0,-.84)*sign(cleft)*crack;
    let plates=talusRelief(land*.86+vec2f(2.1,18.2),1.72,span,granite);
    n=normalize(n+bank*soilRock+vec3f(plates.x,0.,plates.y));
    ao*=1.-.29*crack*soilRock;
    base*=1.+plates.z*.52+(.68*breaks-.36)*soilRock;
   }
   // The forest extends into the drainages beyond the last crown LOD.
   let topo=highland(p.xz,1);
   let shelter=1.-smoothstep(.28,.59,topo.w);
   let rim=altitude-82.*shelter-25.*(1.-slope);
   let woodland=smoothstep(196.,420.,dist)*(1.-smoothstep(3450.,3638.,rim-49.*shelter));
   let pine=woodland*smoothstep(9.,23.,v.a.x)*(1.-smoothstep(.39,.86,slope))*smoothstep(.022,.32,forestEdge+.11*shelter);
   let wood=mix(vec3f(.089,.122,.123),vec3f(.222,.232,.169),coarse);
   base=mix(base,wood*(.72+.58*stratum),pine);
   ao*=1.-.28*pine;
  }
  if(alpine>0.){
   let bed=alpineBed(p,up,geom,span,v.a.x,m);
   base=mix(base,bed.colour,alpine);
   n=normalize(mix(n,bed.normal,alpine));
   ao=mix(ao,bed.ao,alpine);
  }
 }else if(kind==1){
  let uv=v.a.xy+vec2f(0.,roadOrigin());
  let f=uv.x;let side=abs(f);let s=uv.y;
  let near=closeUp(s)*(1.-smoothstep(4.9,6.25,side));
  let bed=reliefAt(uv);
  let dirtMask=spillAt(uv);
  let height=tread(f,s)*g;
  let cut=smoothstep(.00028,.0063,height);
  let raised=smoothstep(.00009,.00195,-height);
  let pu=dpdx(v.a.xy);let pv=dpdy(v.a.xy);
  var across=normalize((dx*pv.y-dy*pu.y)*sign(pu.x*pv.y-pu.y*pv.x)+vec3f(1e-9));
  if((minerals||g>.5)&&near>0.){
   // Position derivatives on a wheel camera can be smaller than a world
   // float. Use the mesh's own banked basis to light the fine print.
   let k=u32(max(0.,s+24.));
   let axis=mix(spine[k].x.xyz,spine[k+1u].x.xyz,fract(s));
   across=normalize(mix(across,axis,near));
  }
  let along=normalize(cross(n,across));
  let angle=sat(-dot(n,ray));
  let sight=vec2f(dot(ray,across),dot(ray,along))/max(.21,angle);
  let wide=noise(uv*vec2f(.51,.061));
  let lines=noise(uv*vec2f(2.47,.029));
  let wash=wide*.61+lines*.39;
  let projected=max(length(pu),length(pv));
  // A low lens covers a long, narrow strip of road per pixel. Resolve
  // across that strip at the actual render resolution, then integrate
  // along it at the point where the eye ray meets the mineral surface.
  let major=select(pv,pu,dot(pu,pu)>dot(pv,pv));
  let minor=max(.00001,abs(pu.x*pv.y-pu.y*pv.x)/max(.00001,projected));
  var lod=clamp(log2(max(.001,dist*.81))+g*(.44-.21*angle),0.,9.5);
  let blocks=mosaic(uv*.782+vec2f(.64,.73));
  let irregular=vec2f(noise(uv*.473),noise(uv*.411+67.17))-.5;
  let pebble=textureSampleLevel(material,sm,fract(uv*vec2f(.133,.109)),1,max(0.,lod-2.7)).a;
  let salt=mixStone(sm,uv*.649,blocks,1,max(0.,lod-.4)).r;
  let patches=smoothstep(.33,.91,1.45*dirtMask+.52*(salt-.49)+.37*(pebble-.51));
  let loose=max(g,max(patches,smoothstep(4.31,4.58,side+.31*(pebble-.51))));
  let layer=select(0,1,loose>.44);
  let scale=select(.87,.588+.337*g,layer==1);
  if(minerals){
   // Cap anisotropy near the horizon. Keep a little of the original
   // minification to keep parallax stable under subpixel camera motion.
   let pixels=scale*1024.*max(minor*.63,projected*.165);
   let footprintLod=clamp(log2(max(1.,pixels)),0.,9.5);
   lod=mix(lod,footprintLod,.82*(1.-smoothstep(22.,75.,dist)));
  }
  var sweptBed=0.;
  var margin=0.;
  var roughBed=0.;
  if(g>.5){
   // The bank direction gives a continuous apex bias on both road meshes.
   // Carry the worn line across bends, with loose fans interrupting its edge.
   let apex=-30.*v.a.z;
   let offset=f-apex-.8*(noise(vec2f(.7,s*.032))-.5)-.19*(wide-.5);
   let swept=1.-smoothstep(.94,2.76,abs(offset)+.42*(lines-.5)+.25*(pebble-.57));
   sweptBed=swept*(1.-.81*dirtMask);
   margin=smoothstep(3.52,5.04,side+.43*(pebble-.57)+.33*(wide-.5));
   roughBed=sat(.29+.51*dirtMask+.37*margin+.31*(salt-.52)-.28*sweptBed+.49*raised);
  }
  var at=uv*scale+vec2f(.27,.61)*noise(uv*.114)+irregular*.078;
  // Short view-dependent ray intersection against the angular stone layer.
  let nearRange=select(14.,select(19.,24.,C.quality.z>13.),C.quality.z>8.);
  if(dist<nearRange){
   let heightRange=mix(mix(.005,.029,loose),.008+.005*roughBed,g);
   let shift=sight*scale*heightRange*(1.-smoothstep(.5*nearRange,nearRange,dist))*(1.-.52*cut);
   let steps=i32(C.quality.z);
   let stepUv=shift/f32(steps);
   var pos=at-shift*.48;
   var diff=1.-mixStone(sm,pos,blocks,layer,lod).r;
   for(var i=1;i<=steps;i++){
    pos+=stepUv;
    let residual=1.-f32(i)/f32(steps)-mixStone(sm,pos,blocks,layer,lod).r;
    if(residual<=0.){pos-=stepUv*sat(-residual/max(.0001,diff-residual));break;}
    diff=residual;
   }
   at=pos;
  }
  var stone=mixStone(sm,at,blocks,layer,lod);
  var facetOcclusion=0.;
  if(minerals&&dist<26.){
   let spread=scale*major*.305;
   let left=mixStone(sm,at-spread,blocks,layer,lod);
   let right=mixStone(sm,at+spread,blocks,layer,lod);
   let weight=smoothstep(1.08,3.,projected/minor)*(1.-smoothstep(18.,26.,dist));
   // Only the facets which cover the footprint contribute. Recesses
   // between them catch dust and receive less hemispherical light.
   facetOcclusion=weight*sat(2.8*(.5*(left.r+right.r)-stone.r));
   stone+=(left+right-2.*stone)*(.266*weight);
  }
  let mixUv=vec2f(uv.x*.51+uv.y*.27,uv.y*.51-uv.x*.27);
  let rock=mixStone(sm,mixUv*.484+irregular*.217,mosaic(uv*.296),1,max(0.,lod-1.6));
  let chips=textureSampleLevel(material,sm,fract(mixUv*3.36+irregular*.52),0,lod+.9);
  let big=rock.a;
  let patchTone=noise(uv*vec2f(.96,.17));
  let tendril=noise(uv*vec2f(7.9,.14));
  let weathering=noise(uv*vec2f(.193,.058)+5.*irregular)*.35+noise(uv*.042)*.65;
  var crystals=0.;
  var path=0.;
  var tar=0.;
  var stamp=vec3f(0);
  var binderFilm=0.;
  var marking=0.;
  var gritCast=0.;
  // The shoulder on the downhill side of the crossfall catches more
  // fines. Drainage fans follow the grade, with no dependency on heading
  // or player position. Pre-existing wheel wear differs between lanes.
  var runoff=0.;
  var ribbon=0.;
  var hardpan=0.;
  var mineralTooth=vec2f(0.);
  if(minerals){
   let slope=clamp(along.y*6.,-1.,1.);
   let fall=clamp(-across.y*13.,-1.,1.);
   let drainage=noise(vec2f(f*.56+s*.039,s*.15+f*slope*.34)+.58*irregular);
   let fan=noise(vec2f(.17*f+1.24*drainage,s*.064+.14*f*fall));
   runoff=sat(.50*fan+.26*drainage+.16*patchTone+.08*pebble+.24*fall*clamp(f*.29,-1.,1.));
   let sway=.34*(noise(vec2f(7.2*sign(f),s*.037))-.5)+.136*(wide-.5);
   let lane=select(side-2.11+sway, f+30.*v.a.z+.8*(noise(vec2f(.7,s*.032))-.5),g>.5);
   let deltaTrack=abs(abs(lane)-.791+.074*(patchTone-.5));
   let wear=1.-smoothstep(.072,.41+.29*wash,deltaTrack);
   let striae=noise(vec2f(f*15.7+.57*irregular.y,s*.41+1.14*wash));
   let grooves=mix(striae,.5,smoothstep(.008,.048,minor));
   ribbon=wear*sat(.21+.41*lines+.29*grooves+.16*weathering-.33*dirtMask);
   // Baked GB is a negative height derivative. The coarser rock and
   // chip layers are rotated relative to the fine layer by mixUv.
   let back=mat2x2f(vec2f(.884,.468),vec2f(-.468,.884));
   let asperity=(rock.gb-.5)*(.34+.37*loose)+(chips.gb-.5)*.16;
   mineralTooth=(back*asperity-asperity)*.87;
  }
  if(g>.5){
   let footprint=sqrt(pu*pu+pv*pv);
   if(cut>0.&&dist<18.&&min(footprint.x,footprint.y)<.023){
    stamp=tyrePrint(uv,v.a.y,footprint,stone.a)*cut*(1.-smoothstep(12.,18.,dist));
   }
   // Red fines grade into paler, more exposed stone. Keep the coarse
   // fraction at the margins while the centre retains a fine stipple.
   let pale=sat(.17+.52*smoothstep(3280.,4050.,p.y)+.64*(weathering-.5)+.22*margin);
   let silt=mix(vec3f(.237,.108,.057),vec3f(.284,.192,.128),pale);
   let scuff=noise(vec2f(31.7*f+1.37*patchTone+irregular.x,s*1.96))-.5;
   let dustTone=.94+.17*(wash-.5)+.11*(patchTone-.5)+.12*(pebble-.57)+.08*(tendril-.5);
   let skin=dustTone+sweptBed*(.118+scuff*.135*detailFade);
   let mineral=(stone.a-.58)*(.81+.47*roughBed)+(chips.a-.57)*.36;
   crystals=smoothstep(.71,.99,stone.a+.23*(stone.r-.53))*(.24+.76*roughBed);
   base=silt*max(.23,skin+mineral+.35*(big-.58));
   base=mix(base,vec3f(.477,.39,.31),crystals*.51);
   base*=1.-.49*margin*smoothstep(4.48,6.33,side+pebble*.52);
   // A tyre sweeps off the pale top layer and burnishes the darker silt.
   // Grade through the fractured wall to a loose, granular shoulder.
   let strain=sat(8.*length(bed.xy))*near;
   let wall=strain*smoothstep(.0002,.0018,abs(height));
   let clumps=noise(uv*vec2f(39.,16.));
   let powder=smoothstep(.22,.81,.42*clumps+.34*stone.r+.24*big);
   let packed=cut*(.326+.105*sat(height*78.)+.08*(1.-lines)+.085*(clumps-.5));
   base*=1.-packed-.088*wall+.38*stamp.z;
   base+=silt*(raised*(.115+.41*powder)+.11*stamp.z);
   crystals*=1.-.68*cut;
   if(minerals){
    // Cross-slope wash leaves ribbons of compact fines and irregular
    // pockets of larger grains. All coordinates follow the road station.
    let run=noise(vec2f(f*.84+weathering*1.3,s*.091+wide*.48));
    let fan=smoothstep(.26,.71,.43*run+.32*wash+.25*big);
    let pockets=sat(.31+.52*(fan-.5)+.44*roughBed-.27*sweptBed-.19*cut+.31*raised);
    let quartz=smoothstep(.56,.77,rock.a+.24*(rock.r-.5))*pockets;
    let ochre=vec3f(.38,.233,.153)*(.72+.52*stone.a);
    let blend=mix(ochre,vec3f(.51,.441,.353),smoothstep(.24,.74,run));
    base*=.85+.19*fan+.095*sweptBed+.095*lines-.036*margin;
    base=mix(base,blend,quartz*(.16+.38*(1.-cut)));
    base*=1.+(rock.a-.56)*(.19+.24*pockets)+(.17+.27*roughBed)*(stone.r-.5);
    crystals=sat(crystals+.43*quartz);
    binderFilm=.23*sweptBed+.19*cut;
    // Fine iron-rich soil dominates the lower bends. Exposed granite
    // contributes cooler buff dust on the upper mountain. The heaved
    // edge stays light while a new wheel cut exposes the darker bed.
    let alpine=smoothstep(3190.,4090.,p.y+134.*(weathering-.5));
    let banked=smoothstep(.18,.83,runoff+.18*(big-.5));
    let strata=sat(.81*alpine+.37*(banked-.42)+.27*(wash-.49)+.21*margin);
    let earth=mix(vec3f(.975,.805,.696),vec3f(1.18,1.28,1.39),strata);
    let clean=sat(.79*sweptBed+.43*ribbon);
    let traps=1.-smoothstep(.34,.63,stone.r+.10*(chips.r-.5));
    let film=sat((.58*banked+.36*fan+.24*dirtMask+.13*raised)*(.71+.29*traps)-.26*clean);
    let flour=mix(vec3f(.377,.197,.102),vec3f(.471,.368,.252),strata);
    base*=earth*(.926+.14*run+.086*(banked-.5)-.137*ribbon);
    base=mix(base,flour*(.78+.39*stone.a),film*(.29+.10*raised)*(1.-.88*cut));
    let lightGrit=smoothstep(.58,.84,stone.r+.37*(stone.a-.54));
    let coarse=(.13+.21*pockets+.17*margin)*(1.-.54*clean)*(1.-.72*cut);
    base=mix(base,vec3f(.483,.388,.308)*(.59+.69*stone.a),lightGrit*coarse);
    // Grading the track leaves a lighter crown and a fine, longitudinal
    // scatter of loose material. The racing line migrates across camber.
    let line=f+30.*v.a.z+.8*(noise(vec2f(.7,s*.032))-.5);
    let band=abs(line)+.22*(patchTone-.5)+.12*(tendril-.5);
    let ridge=(1.-smoothstep(.08,.59,band))+.7*smoothstep(1.14,1.76,band);
    let trails=noise(vec2f(6.81*f+.37*run,s*.119+.05*wide));
    let packedLane=smoothstep(.13,.67,band)*(1.-smoothstep(.92,1.63,band));
    let furrows=(trails-.5)*(.44+.56*detailFade)+.52*(lines-.5);
    let fresh=(.65+.35*run)*(1.-.82*cut);
    base*=1.+fresh*(.109*ridge-.158*packedLane+.146*furrows-.085*ribbon);
    base=mix(base,base*vec3f(.99,.889,.84),packedLane*fresh);
    hardpan=sat(.43*clean+.27*ribbon+.48*cut);
    crystals=sat(crystals+.42*coarse*lightGrit);
    binderFilm=sat(binderFilm+.17*hardpan);
   }
  }else{
   let grain=stone.a*.65+big*.24+chips.a*.11;
   path=exp(-pow(abs(abs(side-2.16+.17*(wide-.5))-.82)*2.73,2.));
   let seal=abs(f+.072*(wide-.5)+.034*(noise(uv*2.)-.5)+.016*(grain-.54));
   tar=(1.-smoothstep(.014,.046,seal))*smoothstep(.25,.58,noise(vec2f(2.,.29*s)));
   let repair=s+noise(vec2f(s*.047,.9))*6.8+noise(uv*.34)*.69+.13*pebble+.044*salt;
   let stress=abs(fract(repair*.093)-.5);
   let joint=(1.-smoothstep(.0004,.0029,stress))*smoothstep(.31,.67,wide);
   var asphalt=mix(vec3f(.033,.038,.043),vec3f(.216,.213,.203),sat(.16+(grain-.25)*1.14));
   let binder=smoothstep(.26,.74,weathering+.085*(chips.a-.5));
   asphalt*=mix(vec3f(.735,.774,.808),vec3f(1.235,1.19,1.13),binder)*(.706+.36*wash+.219*patchTone+.13*(pebble-.53));
   let cracks=1.-smoothstep(.002,.011,abs(noise(uv*.96+irregular*.37+salt*.012)-.47));
   asphalt*=1.-cracks*.40*smoothstep(.39,.64,patchTone)*detailFade;
   asphalt*=1.-path*(.098+.16*tendril)-.51*tar-.32*joint;
   if(minerals){
    // Local cold patches and dark bitumen at the edges. One staggered
    // candidate per strip keeps long unbroken areas between repairs.
    let key=floor((s+33.)/19.);
    let seed=vec2f(hash2(vec2f(key,31.)),hash2(vec2f(71.,key)));
    let mid=vec2f((seed.x-.5)*6.15,key*19.-23.5+(seed.y-.5)*8.);
    let size=vec2f(.24+.87*seed.y,.47+1.14*seed.x);
    let patchUV=uv-mid;
    let skew=abs(patchUV+vec2f(patchUV.y*(seed.y-.5)*.11,patchUV.x*(seed.x-.5)*.42))-size;
    let chip=.012*(big-.48)+.055*(wide-.5)+.023*(pebble-.53);
    let distanceToPatch=max(skew.x,skew.y)+chip;
    let softness=.012+.54*projected;
    let presence=smoothstep(.41,.77,hash2(vec2f(91.2,key)));
    let patching=presence*(1.-smoothstep(-softness,softness,distanceToPatch));
    let edgeTar=presence*(1.-smoothstep(.012,.034+softness,abs(distanceToPatch)))*.056/(.056+projected);
    let oxidation=smoothstep(.36,.72,.50*weathering+.29*wash+.21*grain);
    let used=path*(.38+.62*tendril);
    let fines=smoothstep(.16,.51,stone.r);
    let exposed=.29*used+.14*oxidation;
    let tint=mix(vec3f(.68,.74,.847),vec3f(1.11,1.07,1.02),oxidation);
    asphalt*=tint*(1.-.26*patching-.32*edgeTar-.069*used);
    asphalt*=1.+(.35+exposed)*(grain-.539)+.17*(fines-.65);
    binderFilm=sat(.39*patching+.69*edgeTar+.53*used+.43*tar+.12*(1.-oxidation));
    // Traffic polishes exposed facets and leaves a thin rubber layer
    // between them. Fine dust settles into the open pores away from it.
    let crown=smoothstep(.48,.72,stone.r+.19*(grain-.52));
    let pore=1.-smoothstep(.26,.49,stone.r+.065*(chips.r-.52));
    let rubber=ribbon*(1.-.62*patching)*(1.-.62*crown);
    let tone=smoothstep(.32,.71,weathering+.37*(runoff-.5)+.13*(big-.52));
    asphalt*=mix(vec3f(.73,.77,.81),vec3f(1.12,1.107,1.063),tone);
    asphalt*=1.-.39*rubber-.18*pore*detailFade+.12*crown*oxidation;
    asphalt+=vec3f(.026,.020,.014)*pore*runoff*(1.-rubber);
    binderFilm=sat(binderFilm+.27*ribbon+.16*tar);
    hardpan=sat((.58*binderFilm+.32*ribbon)*(1.-loose));
   }
   let dirt=mix(vec3f(.116,.072,.042),vec3f(.574,.442,.304),sat(.47+(grain-.51)*1.32+.19*(patchTone-.59)));
   let buff=mix(dirt,vec3f(.56,.515,.447),smoothstep(.63,1.,big+.25*(stone.r-.6))*.65);
   let width=max(.0026,length(vec2f(pu.x,pv.x))*.72);
   let paintEdge=side+.009*(stone.a-.46)+.017*(pebble-.47);
   let stripe=1.-smoothstep(.052-width,.052+width,abs(paintEdge-.107));
   let edge=1.-smoothstep(.065-width,.065+width,abs(paintEdge-4.037));
   let wear=smoothstep(.22,.63,.72*stone.r+.24*pebble+.13*wide);
   let ghost=1.-smoothstep(.058-width,.058+width,abs(paintEdge-4.106));
   asphalt=mix(asphalt,vec3f(.84,.454,.052),stripe*(.24+wear*.65));
   asphalt=mix(asphalt,vec3f(.779,.768,.723),sat(.12*ghost+edge*(.18+.62*wear)));
   if(minerals){
    // The top face carries paint longest. Depressed grains and thin
    // eroded edges expose asphalt through the original painted stripes.
    marking=max(stripe,edge);
    let loss=(1.-smoothstep(.21,.57,stone.r+.19*(big-.5)))*(.22+.32*(1.-wash));
    asphalt*=1.-marking*(.117+loss*detailFade+.18*(1.-wear));
    binderFilm=mix(binderFilm,.16+.14*wear,marking);
   }
   if(abs(s-3.)<.29||abs(s-19986.)<.39){asphalt=mix(asphalt,vec3f(select(.042,.815,fract(f*1.5+floor(s*6.)*.5)>.5)),.85);}
   base=mix(asphalt,buff*(.68+.47*wash+.16*pebble+.12*(tendril-.53)-.092*path),max(loose,dirtMask*.66));
   base*=1.-.46*smoothstep(4.9,6.55,side+pebble*.39);
   if(minerals){
    // Thin fans of gravel overlap the road edge, while a dusty wheel
    // path cuts back through the shoulder. Stay clear of the markings.
    let bank=side+.21*(wide-.5)+.098*(salt-.5)+.073*(stone.a-.49);
    let scatter=smoothstep(4.12,4.49,bank+.45*(pebble-.53));
    let bleed=scatter*smoothstep(.38,.69,rock.a+.44*(stone.r-.45))*(1.-loose);
    base=mix(base,buff,bleed*.82*(1.-marking));
    base*=1.-.24*loose*(.68+.32*wide);
    let grit=sat(.62*dirtMask+.42*runoff+.24*(wide-.48)-.45*ribbon);
    let verge=smoothstep(2.86,4.63,side+.64*(wash-.5));
    let dust=grit*sat(.49*verge+.46*dirtMask+.31*bleed)*(1.-marking);
    base=mix(base,buff*(.65+.54*stone.a),dust*(.79-.41*loose));
    crystals=.26*smoothstep(.66,.84,stone.a+.18*(stone.r-.5))*(1.-marking);
   }
  }
  let lip=(tread(f+.065,s)-tread(f-.065,s))*g;
  let natural=mix(vec2f(lip*6.,0.),bed.xy,near);
  let micro=(stone.gb-.5)*mix(mix(.48,1.25,loose),.48+.56*roughBed,g)
           +(rock.gb-.5)*mix(.24+.69*loose,.18+.45*roughBed,g)+(chips.gb-.5)*(.245+.104*g);
  var tooth=micro;
  if(minerals){
   let grains=(stone.gb-.5)*(.14+.29*roughBed+.095*loose);
   let clarity=1.-smoothstep(.008,.051,minor);
   tooth+=(mineralTooth+grains)*clarity;
   tooth*=1.-.37*hardpan-.22*marking;
  }
  let slope=natural*(1.+.32*cut+.23*raised)+stamp.xy+
            tooth*detailFade*(1.-.47*cut+.17*raised+.28*stamp.z);
  n=normalize(n+across*slope.x+along*slope.y);
  // Self-shadow each raised lip and grain against the current pressure
  // field. The four short probes run in the local banked road frame.
  if(C.tune.x>.5&&near>0.&&dist<17.&&vis>.018){
   let planeN=normalize(v.n);
   let sunRise=max(.025,dot(planeN,L));
   let dir=vec2f(dot(across,L),dot(along,L));
   var block=0.;
   for(var j=0;j<4;j++){
    let t=.009*f32(1<<u32(j));
    let obstruction=reliefAt(uv+t*dir).w-bed.w-sunRise*t;
    block=max(block,smoothstep(-.001,.0035+.018*t,obstruction));
   }
   vis*=1.-block*near*.73*(1.-smoothstep(8.,17.,dist));
  }
  if(minerals&&projected<.036&&dist<22.&&vis>.01){
   // Trace the sun from the parallax intersection against the *same*
   // three rotated aggregate samples. Subpixel grains lose contrast
   // smoothly. The lower-frequency rut horizon is evaluated separately.
   let rayDir=vec2f(dot(across,L),dot(along,L));
   let rise=max(.012,dot(normalize(v.n),L));
   let range=mix(mix(.005,.029,loose),.008+.005*roughBed,g)*(1.-.52*cut);
   let fade=(1.-smoothstep(.003,.036,projected))*(1.-smoothstep(12.,22.,dist));
   for(var j=1;j<=5;j++){
    let t=.044*f32(j*j);
    let sampleHeight=mixStone(sm,at+rayDir*(range*scale*t),blocks,layer,lod+.18*t).r;
    let z=sampleHeight-stone.r-t*rise;
    gritCast=max(gritCast,smoothstep(.016,.103+.14*t,z));
   }
   vis*=1.-gritCast*fade*(.38+.26*loose);
  }
  let spec=pow(sat(dot(reflect(ray,n),L)),46.);
  sparkle=(.074+.15*tar+.208*smoothstep(.61,.86,stone.a))*spec+(.031+.019*path)*(1.-loose)*pow(1.-angle,4.);
  sparkle=mix(sparkle,(.022+.26*crystals)*spec+.012*sweptBed*pow(1.-angle,4.),g);
  if(minerals){
   // Grazing sheen follows road camber. Bitumen, fresh seals and scuffed
   // wheel paths have a much tighter lobe than the mineral shoulder.
   let sealed=(1.-loose)*(1.-g);
   let gloss=sealed*(.325+.675*binderFilm);
   let grazing=pow(1.-angle,3.);
   let face=sat(dot(reflect(ray,n),L));
   let dust=1.-smoothstep(.25,.88,angle);
   let scatter=pow(face,14.+47.*gloss);
   let direct=.032+.034*sealed+.171*gloss+.14*crystals+.06*marking;
   sparkle=mix(sparkle,scatter*direct,.84);
   let tint=vec3f(.096,.138,.203)*(.61+.39*L.y);
   var skyTint=tint;
   if(C.tune.x>.5&&C.apex.y>.5){
    let rayOut=reflect(ray,normalize(mix(v.n,n,.26)));
    let env=textureSampleLevel(incidentLight,sm,vec2f(.5+.15915494*atan2(rayOut.x,rayOut.z+.0000001),.875),0.);
    skyTint=mix(tint,min(env.rgb*.29,vec3f(.28)),.78);
   }
   reflected=skyTint*(.28+.72*vis)*grazing*(gloss*.72+dust*(.021+.041*sweptBed));
   reflected+=base*(.038+.055*roughBed)*dust*vis*(.29+.71*g);
   sparkle+=pow(face,89.)*(.06*hardpan+.14*crystals)*(1.-smoothstep(.007,.044,minor));
  }
  let dif=p-C.body.xyz;
  let uvcar=vec2f(dot(C.bx.xyz,dif),dot(C.bz.xyz,dif));
  let contact=length(uvcar*vec2f(.73,.35))+abs(dif.y)*C.bz.w;
  // Follow the deformed hub, rack and strut in the road tangent plane.
  // Contact darkening breaks away as the chassis lifts or tumbles.
  var tyre=0.;
  if(dot(dif,dif)<8.){
   let i=select(0u,1u,uvcar.x>0.)+select(0u,2u,uvcar.y<0.);
   let wheel=C.wheels[i];
   let off=C.hubs[i].xyz;
   let point=vec2f(select(-.791,.791,uvcar.x>0.)+wheel.w,select(1.365,-1.365,uvcar.y<0.))+off.xz;
   let d=rot(uvcar-point,wheel.y);
   let gap=max(0.,.348+off.y+wheel.z-dot(dif,C.by.xyz)-.375);
   let touch=(1.-smoothstep(.02,.29,gap))*smoothstep(.5,.88,C.by.y);
   let footprint=d/vec2f(.132+gap,.203+gap);
   tyre=touch*(.64*exp(-dot(footprint,footprint))+.36*exp(-.243*dot(footprint,footprint)));
  }
  ao=(1.-.83*exp(-contact*contact*1.74))*(1.-.976*tyre)*(.74+.39*stone.r)*mix(1.,bed.z,near);
  if(minerals){ao*=1.-facetOcclusion*(.37-.19*hardpan);}
 }else if(kind==8){
  let span=max(length(dx),length(dy));
  // Project along the dominant face. Projecting all sides onto XZ
  // stretches mineral streaks into vertical stripes on a steep joint.
  let an=abs(n);
  let xFace=an.x>max(an.y,an.z);
  let zFace=!xFace&&an.z>an.y;
  let u=select(vec3f(1.,0.,0.),vec3f(0.,0.,1.),xFace);
  let vAxis=select(vec3f(0.,0.,1.),vec3f(0.,1.,0.),xFace||zFace);
  let uvRock=vec2f(dot(p,u),dot(p,vAxis));
  let rough=debris(uvRock,span,5.36,.47);
  let slab=debris(uvRock,span,33.4,-.19);
  let crush=debris(uvRock,span,1.67,1.36);
  let flank=smoothstep(3390.,3770.,p.y);
  let varnish=mix(noise(uvRock*.82+.36*slab.z),.5,smoothstep(.68,2.,span));
  let facet=mix(noise(uvRock*2.4),.5,smoothstep(.14,.55,span));
  let vein=mix(noise(vec2f(dot(uvRock,vec2f(.74,-.62))*.64,p.y*3.5+facet*.67)),.5,smoothstep(.13,.59,span));
  let seam=smoothstep(.36,.71,facet)*(1.-smoothstep(.014,.084,abs(vein-.42)))*(1.-smoothstep(.05,.26,span));
  let iron=vec3f(1.,.925,.908)*(.85+.24*varnish+.27*slab.z);
  base*=mix(vec3f(1.),iron,flank);
  base*=1.04+.31*(facet-.5)+.18*(vein-.5)-.24*seam+.32*rough.z+.44*crush.z;
  let relief=.34*rough.xy+.31*slab.xy+.38*crush.xy;
  n=normalize(n+relief.x*u+relief.y*vAxis);
  ao=(.48+.52*sat(n.y+.28))*(.36+.64*rough.a)*(.34+.66*slab.a)*(.58+.42*crush.a);
 }else if(kind==3||kind==4||kind==5){
  if(kind==4){
    let reflection=reflect(ray,n);
    let film=.65+noise(plane*1.5)*.18+noise(plane*15.)*.195;
    let sheen=mix(vec3f(.314,.271,.23),vec3f(.76,.823,.921),smoothstep(-.29,.41,reflection.y));
    let bevel=pow(1.-sat(abs(dot(n,ray))),4.);
    base*=film*sheen+.16;
    sparkle=.77*pow(sat(dot(reflection,L)),42.)+.113*sat(reflection.y)+.091*bevel;
  }
  if(kind==3){base*=.86+.22*noise(plane*3.)+.081*noise(plane*36.);}
  if(kind==5){base+=vec3f(.24,.022,.003);}
 }else if(kind==6){
   base=mix(vec3f(1.,.62,.015),vec3f(.024),select(0.,1.,abs(uv.x*v.a.z+.85*abs(uv.y)-.48)<.4||max(abs(uv.x),abs(uv.y))>.92));
 }else if(kind==7){
  let cut=fract(uv.y*5.-uv.x*.35);
  base=select(vec3f(1.,.084,.012),vec3f(.993,.92,.78),cut<.24);
  if(uv.y>.57){base=select(vec3f(.018,.022,.028),vec3f(.96),abs(uv.x-.5)<.06&&uv.y<.93);}
  vis=max(vis,.55);
 }
 if(kind!=1){base*=base;}
 if(minerals&&(kind==0||kind==1)){
  // Match both sides of the mesh intersection in world space. Loose
  // stones over red loam grade into the first roots along the bank.
  let edge=abs(v.a.x);
  if(edge>4.68&&edge<6.52){
   let width=edge+.17*(noise(p.xz*2.53)-.5)+.116*(noise(p.xz*9.2)-.5);
   let cover=smoothstep(4.72,5.34,width)*(1.-smoothstep(5.89,6.34,width));
   let scale=max(length(dx),length(dy));
   let fine=mix(noise(p.xz*37.2),.5,smoothstep(.01,.06,scale));
   let grain=noise(p.xz*13.48+fine);
   let lod=clamp(log2(max(1.,scale*780.)),0.,9.);
   let gravel=mixStone(sm,p.xz*.81,mosaic(p.xz*.72),1,lod);
   let quartz=smoothstep(.53,.79,grain+.24*(fine-.5)+.5*(gravel.a-.5));
   let loam=mix(vec3f(.107,.068,.038),vec3f(.237,.18,.115),quartz);
   // Anchor shading to the same world tangent frame on both meshes.
   // The overlap no longer changes grain size, normals or wet sheen.
   let tooth=(gravel.gb-.5)*1.28+(m.gb-.5)*.36;
   let localN=normalize(vec3f(tooth.x,1.,tooth.y));
   n=normalize(mix(n,localN,cover));
   base=mix(base,loam*(.53+.46*fine+.44*gravel.r),cover);
   ao=mix(ao,.57+.27*grain+.17*gravel.r,cover);
   sparkle*=1.-cover;
   reflected*=1.-cover;
  }
 }
 c=gradeLight(base,n,ao,vis)+sparkle*C.beam.rgb*vis;
 if(C.apex.y>.5&&C.tune.x>.5){
  // Replace a fraction of the constant skylight with measured radiance.
  // Keep the local ground return and direct sun distinct from sky access.
  let incident=tableLight(n);
  let access=sat(n.y*.5+.5);
  let fill=vec3f(.16,.243,.36)*(.46+.54*sat(n.y));
  let skyIrr=min(incident.rgb*vec3f(.50,.52,.55),vec3f(.36,.46,.56))*access;
  let green=incident.a*vec3f(.012,.023,.007);
  c+=base*ao*(skyIrr+green-fill)*(.65-.21*vis);
 }
 if(minerals){c+=reflected*ao;}
 return vec4f(fog(c,dist,ray),reflectionTag(n,kind));
}

struct Inst { @location(0) a:vec4f,@location(1) b:vec4f }
const QUAD=array<vec2f,6>(vec2f(0,1),vec2f(1,1),vec2f(0,0),vec2f(0,0),vec2f(1,1),vec2f(1,0));
// An inexpensive cylindrical environment capture anchored at the cabin.
// Take the two neighbouring azimuths at the car for each tree. The second
// quad stitches only the trees crossing the back seam. Alpha marks sky.
@group(0) @binding(23) var canopy:texture_2d<f32>;
struct BranchProbe {
 @builtin(position) clip:vec4f,
 @location(0) uv:vec2f,
 @location(1) @interpolate(flat) params:vec4f,
 @location(2) @interpolate(flat) illumination:vec3f,
 @location(3) @interpolate(flat) tiles:vec4f
}
@vertex fn probeVS(v:Inst,@builtin(vertex_index)i:u32)->BranchProbe{
 var result:BranchProbe;
 result.clip=vec4f(0.,0.,-1.,1.);
 let dir=v.a.xyz-select(C.body.xyz+vec3f(0.,1.06,0.),C.eye.xyz,C.extra.z==9.);
 let d2=dot(dir.xz,dir.xz);
 if(d2>14400.||d2<.64){return result;}
 let width=(.41+.18*v.b.x)*.5*v.a.w;
 if(i>=6u&&(dir.z>0.||abs(dir.x)>width)){return result;}
 let dist=sqrt(d2);let uv=QUAD[i%6u];
 let az=atan2(dir.x,dir.z)*.318309886;
 let x=az+(2.*uv.x-1.)*atan(width/dist)*.318309886;
 let y=atan2(dir.y+v.a.w*(1.-uv.y),dist);
 let px=select(x,x-select(-2.,2.,az>0.),i>=6u);
 result.clip=vec4f(px,(y-.45)*.92,dist/121.,1.);
 let angle=(atan2(-dir.x,-dir.z)+pineSpin(v.b))*.15915494;
 let ring=crownRing(species(v.b),0,angle,false);
 result.tiles=vec4f(ring.a,ring.b);
 result.uv=.5+(uv-.5)*vec2f(-.5/CROWN_WIDTH,1./CROWN_HEIGHT);
 result.params=vec4f(v.b.xy,ring.f,1.-smoothstep(85.,119.,dist));
 let vis=sunVisibility(v.a.xyz+vec3f(0.,v.a.w*.52,0.),vec3f(0.,1.,0.),1);
 let lit=.38+.56*sat(.48-dot(C.sun.xz,dir.xz)/dist);
 result.illumination=vec3f(.185,.27,.35)+C.beam.rgb*lit*(.32+.68*vis);
 return result;
}
@fragment fn probeFS(v:BranchProbe)->@location(0)vec4f{
 let uv=v.uv/32.;
 let tex=mix(textureSampleLevel(crownPaint,clampSam,v.tiles.xy+uv,2.),
             textureSampleLevel(crownPaint,clampSam,v.tiles.zw+uv,2.),v.params.z);
 if(tex.a<.27){discard;}
 let tint=mix(vec3f(.89,.976,.987),vec3f(1.29,1.067,.772),v.params.x);
 let coverage=v.params.w;
 let color=tex.rgb*tex.rgb*tint*(.76+.63*v.params.y)*v.illumination/(tex.a*tex.a);
 return vec4f(color*coverage,coverage);
}
@vertex fn trail(v:Inst,@builtin(vertex_index)i:u32)->V{
 let uv=QUAD[i];let p=v.a.xyz+(C.right.xyz*(uv.x-.5)+C.up.xyz*(uv.y-.5))*v.a.w;
 let clip=worldClip(p);
 return V(clip,p,vec3f(uv,clip.w),v.b);
}
@fragment fn dust(v:V)->@location(0)vec4f{
 let uv=v.n.xy-.5;
 let fine=noise(uv*5.+v.a.y*67.);
 let axis=rot(uv,11.*v.a.y+v.a.x*3.);
 let h=length(axis*vec2f(.91+.43*v.a.y,1.14-.24*v.a.y))+.16*fine;
 return vec4f(vec3f(.21,.161,.107)*(.46+.89*v.a.y-uv.y*.71),sat((.49-h)*11.)*sat(v.a.x*4.));
}
// WAKE
@fragment fn finish(v:SkyV)->@location(0)vec4f{
 let uv=v.uv;let px=1./vec2f(textureDimensions(hdr));
 var c=textureSampleLevel(hdr,clampSam,uv,0.).rgb;
 if(C.optics.y>.5){c=resolveEdges(c,uv,px);}else{
 // Luma edge resolve at geometry silhouettes. Keep stone microcontrast in flat areas.
 let luma=vec3f(.217,.715,.068);
 let a=textureSampleLevel(hdr,clampSam,uv+px*vec2f(-1.,-1.),0.).rgb;
 let b=textureSampleLevel(hdr,clampSam,uv+px*vec2f(1.,-1.),0.).rgb;
 let d=textureSampleLevel(hdr,clampSam,uv+px*vec2f(-1.,1.),0.).rgb;
 let e=textureSampleLevel(hdr,clampSam,uv+px*vec2f(1.,1.),0.).rgb;
 let average=dot(a+b+d+e,luma)*.25;
 let edge=vec2f(-dot(a+b-d-e,luma),dot(a+d-b-e,luma));
 let contrast=length(edge);
 let weight=smoothstep(.064+.26*average,.18+.49*average,contrast);
 if(weight>.015){
  let stepUv=clamp(edge/(min(abs(edge.x),abs(edge.y))+.098*average+.012),vec2f(-5.),vec2f(5.))*px;
  let avg=(textureSampleLevel(hdr,clampSam,uv+stepUv*.162,0.).rgb+textureSampleLevel(hdr,clampSam,uv-stepUv*.162,0.).rgb)*.5;
  c=mix(c,avg,weight*.72);
 }
 }
 let dep=textureLoad(depth,vec2i(v.clip.xy),0);
 let center=linearDepth(dep);
 let speed=select(smoothstep(8.,49.,abs(C.extra.y)),0.,C.extra.z==9.);
 // Camera-relative shutter. The body is stable and passing shoulders move fastest.
 let bodyMask=select(0.,1.,C.extra.z==2.);
 let keep=mix(1.-smoothstep(6.,13.,center),0.,bodyMask);
 let streak=(uv-vec2f(.50,.42))*speed*(1.-keep)*(.006+.034*smoothstep(.22,.64,length(uv-.5)));
 var blur=c;
 if(speed>.008&&center<400.){
  for(var i=1;i<=4;i++){
   let u=uv+streak*(f32(i)*.26-.6);
   blur+=textureSampleLevel(hdr,clampSam,u,0.).rgb;
  }
  c=mix(c,blur*.2,.55*speed);
 }
 var glow=vec3f(0);var adj=vec3f(0);var occ=0.;

 let enhanced=C.tune.x>.5&&center<36.;
 let taps=i32(C.detail.x);
 let norm=8./C.detail.x;
 for(var i=0;i<taps;i++){
  let u=C.spiral[i].zw;
  let clr=textureSampleLevel(hdr,clampSam,uv+u*px*(3.+f32(i)*norm*1.7),0.).rgb;
  glow+=max(vec3f(0),clr-.69);
  adj+=textureSampleLevel(hdr,clampSam,uv+u*px*1.33,0.).rgb;
  if(C.apex.y>.5&&C.tune.x>.5){continue;}
  let spread=2.+f32(i)*norm*.84;
  let loc=clamp(uv+u*px*spread,vec2f(0),vec2f(.99999));
  let z=linearDepth(textureLoad(depth,vec2i(loc/px),0));
  let delta=center-z;
  let contact=smoothstep(.038,.235,delta)*(1.-smoothstep(.26,1.5,delta));
  occ+=contact;
 }
 let ao=select(1.-.048*norm*occ*(1.-smoothstep(8.,49.,center)),1.,C.apex.y>.5&&C.tune.x>.5);
 c=max(vec3f(.00001),c+(c-adj*(.125*norm))*select(.137,.035,C.optics.y>.5))*ao+glow*(.021*norm);
 if(enhanced){
  let gain=(1.-smoothstep(14.,36.,center));

  // Contact rays toward the key light, projected with the same lens as
  // the depth buffer. Reject gaps, background silhouettes and the sky.
  let facing=dot(C.aim.xyz,C.sun.xyz);
  let dir=vec2f(dot(C.right.xyz,C.sun.xyz)/C.right.w,-dot(C.up.xyz,C.sun.xyz))/(2.*C.aim.w);
  let offset=dir-(uv-.5)*facing;
  let reach=min(.67,.039*center);
  var hit=0.;
  let samples=select(6,14,C.apex.y>.5);
  for(var j=0;j<samples;j++){
   let f=(.62+f32(j))*select(.166667,1./14.,C.apex.y>.5);
   let t=reach*f*f;
   let rayZ=center+t*facing;
   let sampleUV=uv+offset*t/max(rayZ,.085);
   if(any(sampleUV<vec2f(0.))||any(sampleUV>=vec2f(1.))){break;}
   let dz=rayZ-zView(sampleUV);
   let test=smoothstep(.004+.001*center,.013+.002*center,dz)*(1.-smoothstep(.03+.31*t,.06+.53*t,dz));
   hit=max(hit,test*(1.-.68*f));
  }
  c*=1.-hit*.23*gain;
 }
 if(C.tune.x>.5){c=applyBounce(c,uv,center);}
 if(C.optics.w>.5){c=reflectedScene(c,uv,center);}
 if(C.reserved.w>.5){
  let air=resolveMist(uv,center);
  c=c*(1.-air.a)+air.rgb;
 }
 let alpine=C.sunOffset.z>.5;
 let lum=dot(c,vec3f(.21,.72,.07));
 if(!alpine){c=mix(vec3f(lum),c,1.048);}
 let dir=worldRay(uv);
 let mu=sat(dot(dir,C.sun.xyz));
 // Shrink the veil around the sun. Keep backlit branches dark against it.
 c+=C.beam.rgb*(pow(mu,16.)*.041+.059*pow(mu,67.))*select(1.,.38,alpine);
 // Fade shafts at the forest edge and when the sun is behind the camera.
 let sunZ=dot(C.aim.xyz,C.sun.xyz);
 if(sunZ>.42&&C.tune.x<.5){
  let sunUV=vec2f(.5)+vec2f(dot(C.sun.xyz,C.right.xyz)/C.right.w,-dot(C.sun.xyz,C.up.xyz))/(2.*C.aim.w*sunZ);
  let sunDir=sunUV-uv;
  let visibility=smoothstep(.42,.94,sunZ)*smoothstep(.63,.996,mu);
  var sum=0.;
  let shafts=taps+1;
  for(var i=0;i<shafts;i++){
   let u=uv+sunDir*(f32(i)+hash2(v.clip.xy))*(.81/f32(shafts));
   let z=textureLoad(depth,vec2i(clamp(u,vec2f(0),vec2f(.9999))/px),0);
   sum+=smoothstep(.9994,.99991,select(z,1.0000123-.085/linearDepth(z),C.extra.z==9.));
  }
  c+=C.beam.rgb*visibility*(9./f32(shafts))*sum*(.004+.016*pow(mu,83.));
  let halo=length((uv+sunDir*1.51-.5)*vec2f(C.right.w,1.));
  c+=vec3f(.081,.078,.036)*(1.-smoothstep(.009,.102,halo))*visibility;
 }
 let dither=(hash2(v.clip.xy)-.5)*.005;
 if(alpine){return vec4f(alpineSdr(c,uv)+dither,1.);}
 let shadeSplit=1.-smoothstep(.04,.5,lum);
 c*=mix(vec3f(1.038,1.008,.978),vec3f(.928,.995,1.049),shadeSplit);
 let vig=1.-.41*dot(uv-.5,uv-.5);
 c*=vig*C.info.y;
 c+=vec3f(.0023,.0031,.0045);
 return vec4f(neutralSdr(c*1.19)+dither,1.);
}

// Individually lit granite chips, anchored in the same moving window as the road.
// The sequence repeats after 32 m but the compacted height and grit fields never do.
struct Chip { @builtin(position) clip:vec4f, @location(0) p:vec3f, @location(1) tint:vec3f }
@vertex fn chipsVS(@builtin(vertex_index) v:u32,@builtin(instance_index) id:u32)->Chip{
 let col=id%128u;
 let rowNum=floor(C.extra.x*10.)-160.+f32(id/128u);
 let key=vec2f(f32(col)+floor(rowNum/320.)*1.123,rowNum-floor(rowNum/320.)*320.);
 let rnd=vec2f(hash2(key),hash2(key.yx+.121));
 let grain=hash2(key+33.1);
 let uv=(vec2f(f32(col)-64.,rowNum)+rnd)*vec2f(.078125,.1);
 let grit=spillAt(uv);
 let loose=max(C.up.w,grit);
 let level=reliefAt(uv);
 let distance=abs(uv.y-C.extra.x);
 // Gravel chippings gather at the edges. A wheel seats them into the
 // compacted bed and leaves a small fraction on the displaced lip.
 let g=C.up.w;
 let ridge=mix(smoothstep(.005,.029,level.w),smoothstep(.0012,.0049,level.w),g);
 let pushed=1.-mix(smoothstep(.002,.032,-level.w),smoothstep(.0007,.0072,-level.w),g);
 let size=(.003+.014*grain*grain+.0055*ridge)*(.68+grit*.39+ridge*.32);
 let radius=size*pushed*(1.-smoothstep(10.,15.8,distance))*mix(1.,.62+.22*grit,g);
 let coverage=mix(.65*loose+.008,.26+.38*grit,g)+.33*ridge;
 if(radius<.001||hash2(key+22.)>coverage){
  return Chip(vec4f(2.,2.,1.,1.),vec3f(0.),vec3f(0.));
 }
 let corner=v%3u;
 let a=(f32(v/3u)+f32(corner))*1.570796+6.28*rnd.x;
 let top=corner==2u;
 let offset=radius*select(vec2f(cos(a),sin(a)*.74),.49*(rnd-.5),top);
 let t=uv+offset;
 let k=u32(floor(t.y)+24.);
 let current=spine[k];let next=spine[k+1u];
 let p=mix(current.pos.xyz,next.pos.xyz,fract(t.y))+t.x*mix(current.x.xyz,next.x.xyz,fract(t.y));
 let h=level.w-.012*abs(t.x)-.25*smoothstep(4.8,6.6,abs(t.x))-dot(offset,level.xy);
 let pos=p+vec3f(0,h+radius*select(-.27,.57+.31*rnd.y,top),0);
 let shade=mix(vec3f(.083,.061,.051),vec3f(.51,.444,.339),hash2(key+.724))*mix(vec3f(1),vec3f(.93,.76,.65),g);
 return Chip(worldClip(pos),pos,shade*select(.41,1.39,top)*level.z);
}
@fragment fn chipsFS(v:Chip)->@location(0) vec4f{
 let facet=cross(dpdx(v.p),dpdy(v.p));
 let n=normalize(select(-facet,facet,facet.y>0.)+vec3f(0.,.00000001,0.));
 let d=v.p-C.body.xyz;
 let foot=length(vec2f(dot(C.bx.xyz,d)*.713,dot(C.bz.xyz,d)*.36));
 let color=gradeLight(v.tint,n,1.-.84*exp(-foot*foot*1.61),light(v.p,vec3f(0,1,0)));
 return vec4f(color,1.);
}


// Driver view. Keep local coordinates for sub-millimetre material detail.
@group(0) @binding(21) var rearView:texture_2d<f32>;
struct CockpitV {
 @builtin(position) clip:vec4f,@location(0) p:vec3f,@location(1) n:vec3f,
 @location(2) a:vec4f,@location(3) local:vec3f,
}
@vertex fn cabinVS(i:WIn,@location(3) restLocal:vec3f)->CockpitV{
 let v=getWorld(i);
 return CockpitV(v.clip,v.p,v.n,i.a,restLocal);
}
fn lineDist(p:vec2f,a:vec2f,b:vec2f)->f32{
 let d=b-a;
 return length(p-a-d*sat(dot(p-a,d)/max(.00001,dot(d,d))));
}
// The trim is lit by the projected windscreen and side openings. Window
// radiance follows daylight and the canopy, independently of direct sun.
fn cabinFinish(v:CockpitV,sight:vec3f,n0:vec3f,vis:f32)->vec3f{
 let p=v.local;
 let col=v.a.rgb;
 let ink=round(col*255.);
 if(ink.r==211.&&ink.g==235.){return vec3f(.59,.738,.84);}
 if(ink.r==83.&&ink.g==234.){return vec3f(.07,1.36,.63);}
 let B=mat3x3f(C.bx.xyz,C.by.xyz,C.bz.xyz);
 let rel=p-vec3f(-.38,.877,.331);
 let dial=vec2f(rel.x,dot(rel.yz,vec2f(.92718385,.37460659)));
 let rad=length(dial);let theta=atan2(dial.x,dial.y);
 let wheel=abs(v.a.w-16.25)<.075;
 let rim=wheel&&rad>.141;
 let hub=wheel&&rad<.079&&ink.r!=126.&&ink.r!=12.&&ink.r!=69.;
 let dash=p.z>.46&&p.y>.76&&p.y<1.046;
 let door=abs(p.x)>.64&&p.y<1.;
 let pad=p.y>1.09&&abs(p.x)>.38;
 let trim=ink.r>=91.&&ink.r<200.;
 var n=n0;
 let tex=vec2f(p.x+.44*p.z,p.y-.84*p.z);
 let uv=select(tex,dial,wheel);
 let footprint=clamp(max(length(dpdx(uv)),length(dpdy(uv))),.00008,.02);
 let grain=noise(uv*430.)-.5;
 let pores=(noise(uv*1230.)-.5)*(1.-smoothstep(.00043,.00132,footprint));
 let fleck=noise(uv*92.)-.5;
 var paint=pow(col,vec3f(2.16))*vec3f(.76,.77,.78);
 var metal=select(.0,.65,trim);
 var sheen=.31;
 var ao=1.;
 var emission=vec3f(0.);
 if(rim){
  // Recover the continuous leather section instead of lighting each
  // individual facet of the low-poly race wheel.
  let axial=dot(rel.yz,vec2f(.37460659,-.92718385));
  let section=normalize(vec2f(rad-.157,max(.0002,axial))+.000001);
  let q=vec3f(dial.x/rad*section.x,dial.y/rad*section.x,section.y);
  let curve=B*driveColumn(vec3f(q.x,q.y*.92718+q.z*.37461,.37461*q.y-.92718*q.z));
  n=normalize(mix(curve,n,.14));
  let gap=abs(theta);
  let grip=smoothstep(.67,.71,gap)*(1.-smoothstep(2.28,2.325,gap));
  let t=vec2f(theta*.156,rad)*188.;
  let cell=length(fract(t+vec2f(.5*(floor(t.y)%2.),0.))-.5);
  let aa=clamp(footprint*109.,.02,.26);
  let perf=(1.-smoothstep(.138-aa,.162+aa,cell))*grip*(1.-smoothstep(.002,.004,footprint));
  let notch=1.-smoothstep(.001,.012,min(abs(gap-.69),abs(gap-2.31)));
  paint=vec3f(.029,.030,.033)*(.92+.29*grain+.51*pores+.11*fleck)*(.94-.69*perf-.60*notch);
  sheen=.69-.45*perf;metal=0.;
  let band=1.-smoothstep(.051,.060,gap);
  paint=mix(paint,vec3f(.95,.337,.034)*(.9+.24*grain),band);
  paint+=vec3f(.53,.43,.33)*(1.-smoothstep(.001,.007,abs(gap-.076)));
  let threadDist=abs(abs(rad-.149)-.0015);
  let thread=1.-smoothstep(.00026,.00085+min(.00068,footprint*.31),threadDist);
  let knots=smoothstep(.07,.25,abs(fract(theta*23.+rad*99.)-.5));
  paint+=vec3f(.5,.056,.011)*thread*knots;
 }else if(hub){
  n=normalize(B*driveColumn(normalize(vec3f(dial.x*3.6,.375+dial.y*3.24,-.927+dial.y*1.27))));
  let r=length(dial);
  paint=vec3f(.027,.029,.032)*(.91+.45*pores+.24*grain);
  paint*=.96-.67*(1.-smoothstep(.00042,.0015,abs(r-.0425)));
  let slash=min(lineDist(dial,vec2f(-.021,.013),vec2f(0,-.016)),lineDist(dial,vec2f(.021,.013),vec2f(0,-.016)));
  let logo=1.-smoothstep(.0022,.0031,slash);
  let surround=1.-smoothstep(.0033,.0053,slash);
  paint=mix(paint,vec3f(.003),surround);
  paint+=vec3f(.47,.51,.56)*logo*(.81+.43*sin(dial.y*196.+1.));
  paint+=vec3f(.14,.16,.19)*(1.-smoothstep(.0001,.00084,abs(r-.031)));
  metal=logo;sheen=.21;
 }else if(!wheel&&dash&&p.z<.536&&p.y>.827&&p.y<.985&&abs(p.x+.364)<.159){
  return panelGauges(p.xy)+vec3f(.009,.014,.018)*smoothstep(.92,.984,p.y);
 }else if(!wheel&&dash&&abs(p.x)<.136&&p.z<.53&&p.y>.891&&p.y<1.02){
  let glint=smoothstep(.94,1.06,p.y+.11*p.x);
  return cornerPreview((p.xy-vec2f(-.137,.892))/vec2f(.274,.128))+vec3f(.018,.022,.029)*glint;
 }else if(trim){
  // Brushed alloy with long hairlines in the stock direction.
  paint*=.68+.11*noise(uv*vec2f(54.,703.))+.1*pores;
  if(ink.r==155.){paint*=.41;}
  sheen=.59;
 }else if(ink.r>=225.){
  emission=col*col*.38;
 }else{
  // Lower fascia, upper pad and headlining each have their own grain.
  let fibre=pad||p.y>1.27;
  let cloth=select(.17,.37,fibre);
  paint*=.84+cloth*grain+.35*pores+.11*fleck;
  if(fibre){
   paint*=vec3f(.58,.59,.61);
   if(pad){
    // Needle-punched A-pillar fabric and piping around the glass reveal.
    let jamb=abs(p.x)+.243*p.y;
    let piping=1.-smoothstep(.0005,.0025,abs(jamb-.923));
    let cable=1.-smoothstep(.001,.0044,abs(jamb-.929));
    let stitch=smoothstep(.09,.22,abs(fract(168.*p.y)-.5));
    paint*=.87+.43*(noise(p.xy*115.+p.z*94.)-.5)-.56*cable;
    paint+=vec3f(.042,.045,.048)*piping*stitch;
   }
   sheen=.13;
  }
  if(dash||door){
   let line=select(p.y-.808+.037*p.x*p.x,p.y-.788+.076*p.z,door);
   let run=select(p.x,p.z,door);
   if(abs(line)<.023){
    let weave=rot(vec2f(run,line),.66)*784.;
    let twill=cos(weave.x)*cos(weave.y)*(1.-smoothstep(.0014,.0035,footprint));
    paint=vec3f(.031,.035,.039)*(.95+.51*twill+.19*grain);
    metal=.23;
    emission+=vec3f(.40,.046,.009)*(1.-smoothstep(.00031,.00162,abs(line+.020)));
   }
   let hem=select(p.y-.959+.039*p.x*p.x,p.y-.925+.055*p.z,door);
   if(abs(hem)<.02){
    let cut=1.-smoothstep(.00026,.0025,abs(hem));
    paint*=1.-.84*cut;
    let seam=1.-smoothstep(.00022,.00114,abs(abs(hem)-.0028));
    let stepper=smoothstep(.08,.22,abs(fract(run*124.)-.5));
    paint+=vec3f(.34,.048,.014)*seam*stepper;
   }
   // Recess behind the wheel and at the screen base.
   let well=length((p.xy-vec2f(-.368,.89))*vec2f(5.4,8.));
   ao*=.55+.45*smoothstep(.65,1.38,well);
   ao*=1.-.53*smoothstep(.78,1.054,p.z);
  }
 }
 let localN=transpose(B)*n;
 let r=transpose(B)*reflect(-sight,n);
 let rimLight=pow(1.-sat(dot(n,sight)),3.);
 let skylight=smoothstep(-.46,1.,localN.y);
 let front=smoothstep(.14,.62,r.z)*(1.-smoothstep(.08,.52,abs(r.y-.185)));
 let side=smoothstep(.34,.83,abs(r.x))*(1.-smoothstep(.09,.46,abs(r.y-.085)));
 let window=max(front,side*.91);
 let sky=vec3f(.56,.728,.96)*(.58+.42*vis);
 let amb=sky*(.28+.47*skylight+.16*abs(localN.x))+vec3f(.086,.067,.056);
 let direct=sat(dot(n,C.sun.xyz))*vis;
 let h=sat(dot(n,normalize(sight+C.sun.xyz)));
 let gleam=pow(h,34.+132.*metal)*direct;
 let graze=(.022+.29*metal+.13*rimLight)*sheen;
 let softBox=.18*skylight+window;
 let reflected=graze*(sky*softBox+C.beam.rgb*gleam*4.);
 return (paint*(amb+direct*C.beam.rgb*.82)+reflected)*ao+emission;
}

@fragment fn cabinFS(v:CockpitV)->@location(0)vec4f{
 let p=v.local;
 let k=i32(round(v.a.w));
 let sight=normalize(C.eye.xyz-v.p);
 let n=normalize(v.n)*select(-1.,1.,dot(v.n,sight)>0.);
 if(k==12){discard;}
 let pane=abs(p.x+.004)<.111&&abs(p.y-1.243)<.0288&&abs(p.z+.211*p.x-.376)<.006;
 if((k==13&&p.y>1.)||(k==16&&pane)){
  let side=abs(p.x)>.7;
  let u=.5+select((p.x+.004)*4.15,(p.x-sign(p.x)*.92)*3.4+sign(p.x)*.205,side);
  let t=select(.5-(p.y-1.243)*10.5,.5-(p.y-1.063)*5.,side);
  let reflection=textureSampleLevel(rearView,clampSam,vec2f(1.-u,t),0.).rgb;
  let edge=smoothstep(.436,.465,max(abs(u-.5),abs(t-.5)*1.5));
  return vec4f(.005+reflection*vec3f(.61,.704,.741)*(1.-.73*edge)+vec3f(.018,.026,.036)*(1.-t),1.);
 }
 let vis=light(v.p,n);
 if(abs(p.x)>.81&&p.y>1.&&p.y<1.16&&p.z<.88&&k==11){
  // Satin finish on the mirror cap, with a thin lit upper lip.
  let top=smoothstep(1.105,1.131,p.y);
  let paint=vec3f(.012,.014,.018)+vec3f(.34,.007,.003)*top;
  let lum=.46+.36*sat(n.y)+.57*sat(dot(n,C.sun.xyz))*vis;
  return vec4f(paint*lum+vec3f(.14,.16,.20)*pow(1.-sat(dot(n,sight)),3.),1.);
 }
 if(k!=16&&k!=10){return vec4f(carPaint(v.p,n,C.sun.xyz,v.a.rgb,k,vis),reflectionTag(n,k));}
 return vec4f(cabinFinish(v,sight,n,vis),1.);
}

// Transparent crack lips over the lit road. Dark and bright sides rotate
// with the light. The clear laminate never writes a rectangle to depth.
@group(0) @binding(22) var fissures:texture_2d<f32>;
@fragment fn crackFS(v:CockpitV)->@location(0) vec4f{
 let p=v.local;
 let front=p.z>.332&&abs(p.x)<.679;
 let ray=normalize(v.p-C.eye.xyz);
 let mu=sat(dot(ray,C.sun.xyz));
 let glint=pow(mu,16.);
 let xy=vec2f(select(p.z,p.x,front),p.y*1.66);
 let border=min(min(.681-abs(p.x)-.18*(p.y-1.017),1.39-p.y),p.y-1.007);
 let shade=smoothstep(1.268,1.402,p.y);
 let wash=length(vec2f(p.x+.294,xy.y-1.668));
 let wiped=smoothstep(.654,.668,wash);
 let smudge=hash2(floor(xy*344.));
 let mote=smoothstep(.9972,1.,smudge)*(1.-smoothstep(.08,.32,length(fract(xy*344.)-.5)));
 let frit=(1.-smoothstep(.006,.027,border))*(1.-smoothstep(.14,.36,length(fract(xy*192.)-.5)));
 let dust=(mote*(.046+.14*wiped)+.014*noise(xy*31.)*wiped)*(.42+2.2*glint);
 let belt=1.-smoothstep(.006,.042,abs(p.y-1.074+.030*p.x*p.x));
 let hood=1.-smoothstep(.127,.174,length(vec2f(p.x+.363,2.15*(p.y-1.042))));
 let dash=(.036*belt+.041*hood)*(.53+glint);
 let opacity0=select(.041,.017+.32*shade+.69*frit+dash,front);
 let a=select(0.,sat(opacity0+.068*glint+dust),C.tune.x>.5);
 let film=(vec3f(.023,.063,.085)*opacity0*(1.-frit)+vec3f(.111,.127,.14)*dash
          +C.beam.rgb*(dust*.7+.035*glint))/max(a,.001);
 if(v.a.x<=1.01){
  if(a<.001){discard;}
  return vec4f(film,a);
 }
 let uv=v.a.yz;
 let sun=vec2f(dot(C.sun.xyz,C.bx.xyz),-dot(C.sun.xyz,C.by.xyz));
 let offset=normalize(sun+vec2f(.03,.12))*(1.31/2048.);
 let core=textureSampleLevel(fissures,clampSam,uv,0.).r;
 let rim=textureSampleLevel(fissures,clampSam,uv+offset,0.).r;
 let outline=textureSampleLevel(fissures,clampSam,uv-offset,0.).r;
 let opacity=sat(.86*core+.38*rim+.27*outline);
 if(opacity<.007&&a<.001){discard;}
 let reflection=.42+1.72*pow(sat(dot(normalize(v.p-C.eye.xyz),C.sun.xyz)),6.);
 let lip=vec3f(.51,.65,.77)+C.beam.rgb*reflection;
 let shine=sat((core+.45*rim-.19*outline)/max(.01,opacity));
 let alpha=opacity+a*(1.-opacity);
 let col=mix(vec3f(.005,.011,.015),lip,shine);
 return vec4f((col*opacity+film*(1.-opacity)*a)/max(.001,alpha),alpha);
}
