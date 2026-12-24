// Scene-referred HDR until the last step. Alpha stores ray distance, in metres.
@group(0) @binding(8) var painted:texture_2d<f32>;
@group(0) @binding(16) var prevRadiance:texture_2d<f32>;
@group(0) @binding(17) var indirect:texture_2d<f32>;
@group(0) @binding(18) var bright:texture_2d<f32>;
fn viewZ(i:vec2i,lim:vec2i)->f32{return textureLoad(painted,clamp(i,vec2i(0),lim),0).w;}
fn hash2(p:vec2f)->f32{
 let a=fract(vec3f(p.xyx)*vec3f(.1031,.1030,.0973));
 let b=a+dot(a,a.yzx+33.33);
 return fract((b.x+b.y)*b.z);
}
fn hemisphere(n:vec3f,s:vec2f)->vec3f{
 let side=select(vec3f(0,1,0),vec3f(1,0,0),abs(n.y)>.92);
 let u=normalize(cross(n,side));let v=cross(n,u);
 let theta=s.y*6.283185;
 return sqrt(1.-s.x)*n+sqrt(s.x)*(cos(theta)*u+sin(theta)*v);
}
// Raster first hit. Sample a diffuse path on the distance fields. The primary
// direct and ambient terms already contain the sky, so start at one surface hit.
@fragment fn traceIndirect(in:SkyV)->@location(0) vec4f{
 let i=vec2i(in.clip.xy);let D=textureLoad(painted,i*2,0).w;
 var p=C.eye.xyz+D*normalize(in.ray);
 let g=safeN(cross(dpdx(p),dpdy(p)));
 var n=select(g,-g,dot(in.ray,g)>0.);
 if(any(abs(islandUV(p)-.5)>vec3f(.495))||length(n)<.5){return vec4f(0,0,0,D);}
 let old=textureLoad(prevRadiance,i,0);
 var beta=vec3f(1.); var sum=vec3f(0.);
 for(var j=0;j<4;j++){
  let v=in.clip.xy+vec2f(71.7,37.13)*f32(j);
  let u=fract(vec2f(hash2(v),hash2(v.yx+17.6))+C.opts.z*vec2f(.754877666,.569840296));
  let r=hemisphere(n,u);
  let start=p+n*cellSize(p)*1.09;
  let t=shoot(start,r,68.);
  if(t<0.){
   if(j>0){sum+=beta*min(vec3f(2.),environment(r));}
   break;
  }
  // A luminous hit contributes before the next surface applies its albedo.
  p=start+t*r;
  if(C.climate.y>.001){sum+=beta*campLamp(p);}
  n=gradient(p);
  if(dot(n,n)<.1){break;}
  let bias=cellSize(p)*.88;
  let albedo=sdfColor(p-n*bias);
  beta*=clamp(albedo*albedo,vec3f(.015),vec3f(.88));
  if(max(max(beta.r,beta.g),beta.b)<.002){break;}
  let nl=sat(dot(n,C.sun.xyz));
  if(nl>0. && shoot(p+n*bias,C.sun.xyz,65.)<0.){
    sum+=beta*C.beam.rgb*nl*sunTrans(p);
  }
 }
 let keep=select(0.,C.opts.z,abs(old.a-D)<.025+.018*D);
 return vec4f(mix(old.rgb,sum,1./(keep+1.)),D);
}
@fragment fn glare(in:SkyV)->@location(0) vec4f{
 let uv=in.clip.xy/ceil(C.opt.xy*.25);
 var c=vec3f(0.);
 for(var j=0;j<13;j++){
  let angle=f32(j)*2.39996;
  let off=sqrt(f32(j))*vec2f(cos(angle),sin(angle))*3.55;
  let a=textureSampleLevel(painted,clampSam,uv+off/C.opt.xy,0.).rgb;
  let l=dot(a,vec3f(.2126,.7152,.0722));
  c+=a*(max(0.,l-.68)/max(.01,l))/(1.+.14*l);
 }
 return vec4f(c/13.,1.);
}
// AllWeatherJS fall-speed and drag curves adapted to a post pass. Four
// spherical shells of advected fields, with continuous triplanar blending,
// stay in world axes through camera pans. All lengths here are in metres.
fn fallingField(p:vec2f,v:vec2f,z:f32,pixel:f32,diameter:f32,snow:bool,key:f32)->f32{
 let speed=length(v);
 let along=v/max(.001,speed);
 let across=vec2f(-along.y,along.x);
 let pitch=select(vec2f(.117,.413),vec2f(.245,.294),snow);
 let grid=vec2f(dot(p,across),dot(p,along))/pitch+key;
 let seed=hash2(floor(grid));
 let chance=select(.16*C.met.x,.24*C.climate.x,snow);
 if(seed>chance||speed<.05){return 0.;}
 let rnd=fract(vec2f(1247.35,783.29)*seed);
 var q=(fract(grid)-.5)*pitch;
 q-=(rnd-.5)*pitch*vec2f(.60,.35);
 if(snow){q.x+=.026*sin(2.1*C.beam.w+50.*rnd.y);}
 let radius=diameter*(.35+.37*rnd.x);
 let width=length(vec2f(radius,.59*pixel));
 let span=speed*select(.0068,.0039,snow)*(.67+.43*rnd.y);
 let shape=vec2f(q.x/width,q.y/(width+span));
 let profile=exp(-1.68*dot(shape,shape));
 let edge=1.-smoothstep(.32,.499,max(abs(fract(grid.x)-.5),abs(fract(grid.y)-.5)));
 return edge*profile*min(1.,radius/width)*mix(1.,.52,smoothstep(5.,22.,z));
}
fn precipitate(ray:vec3f,d:f32,snow:bool)->f32{
 let t=C.beam.w;
 let weight=ray*ray*ray*ray;
 let w=weight/(weight.x+weight.y+weight.z);
 var out=0.;
 for(var k=0;k<4;k++){
  let z=array<f32,4>(1.72,4.31,8.88,16.73)[k];
  if(d<z*.7){break;}
  let mass=array<f32,4>(.63,.18,.93,.42)[k];
  let diameter=select(.00065+.0023*mass,.006+.012*mass,snow);
  let fall=select(9.65-10.3*exp(-600.*diameter),.68+.97*mass,snow);
  let drag=select(.49+.26*(1.-mass),.77+.22*(1.-mass),snow);
  let v=vec3f(.819*C.met.y*drag,-fall,.574*C.met.y*drag);
  let pulse=select(1.04,1.71,snow);
  let gust=sin(t*pulse+3.9*mass)*C.met.y*select(.045,.106,snow);
  let pos=C.eye.xyz+ray*z-v*t-vec3f(.37,0.,-.83)*gust;
  let px=2.*C.up.w*z/C.opt.y;
  var light=0.;
  if(w.x>.015){light+=w.x*fallingField(pos.zy,v.zy,z,px,diameter,snow,z);}
  if(w.y>.015){light+=w.y*fallingField(pos.xz,v.xz,z,px,diameter,snow,z+23.);}
  if(w.z>.015){light+=w.z*fallingField(pos.xy,v.xy,z,px,diameter,snow,z+41.);}
  out+=light*smoothstep(.7*z,1.08*z,d);
 }
 return sat(out);
}
// A 64 m square in the mean sea plane. Integer metre updates move the
// coverage by whole texels, never the pattern. All samples are indexed
// by the place where refracted sunlight entered the water.
@group(0) @binding(33) var sunSheet:texture_2d<f32>;
fn sheetCentre()->vec2f{return floor(C.eye.xz+.5);}
@fragment fn bakeShafts(in:SkyV)->@location(0) vec4f{
 let top=sheetCentre()+(in.clip.xy-256.)*.125;
 let w=band(top,12.,2);
 let small=band(top,2.1,3);
 let lit=lightAt(vec3f(top.x,.025,top.y));
 // Four depths share their point of entry, FFT slopes and visibility.
 let flux=vec4f(entryFocus(top,0.,4.35,w,small),entryFocus(top,1.75,4.35,w,small),
                entryFocus(top,3.5,4.35,w,small),entryFocus(top,5.25,4.35,w,small));
 return max(vec4f(0.),.15+.78*flux)*lit;
}
fn shaftSource(p:vec3f)->f32{
 let depth=clamp(-p.y,0.,15.);
 let uv=.5+(p.xz-sheetCentre()+sunShear()*depth)/64.;
 let sampleLight=textureSampleLevel(sunSheet,clampSam,uv,0.);
 let z=min(3.,depth/1.75);
 let weights=max(vec4f(0.),1.-abs(vec4f(0.,1.,2.,3.)-z));
 return dot(sampleLight,weights)*(1.-smoothstep(6.,15.,depth));
}
// BEGIN SHAFT INTEGRATION
// Exact integral of the piecewise-linear field between fixed world planes.
// Only the end intervals change when the eye advances or a rock clips the
// path. Never stretch a fixed number of samples across the new interval.
fn shaftAxis(eye:vec3f,ray:vec3f,path:f32,axis:i32)->f32{
 let rate=2.*abs(ray[axis]);
 let dt=1./rate;
 var t=-fract(2.*sign(ray[axis])*eye[axis])*dt;
 var a=shaftSource(eye+ray*t);
 var energy=0.;
 for(var i=0;i<26;i++){
   let next=t+dt;
   let b=shaftSource(eye+ray*next);
   let lo=max(0.,t);
   let hi=min(path,next);
   energy+=(hi-lo)*mix(a,b,((lo-t)+(hi-t))*(.5*rate));
   if(next>=path){break;}
   t=next;
   a=b;
 }
 return energy;
}
fn shaftIntegral(eye:vec3f,ray:vec3f,path:f32)->f32{
 if(path<=0.){return 0.;}
 let direction=abs(ray);
 let peak=max(direction.x,max(direction.y,direction.z));
 // Blend over ties rather than switching the planes on the screen diagonal.
 let w=smoothstep(vec3f(.71*peak),vec3f(.97*peak),direction);
 var sum=0.;
 for(var axis=0;axis<3;axis++){
  if(w[axis]>0.){sum+=w[axis]*shaftAxis(eye,ray,path,axis);}
 }
 return sum/(w.x+w.y+w.z);
}
// END SHAFT INTEGRATION
// Only the camera-side path in seawater. The bottom, transmitted light and
// water surface already have their own attenuation in scene radiance.
fn immersed(c:vec3f,ray:vec3f,d:f32)->vec3f{
 let depth=C.climate.w;
 let path=min(min(65.,d),depth/max(.001,ray.y));
 let sediment=suspended(C.eye.xz+.48*min(path,14.)*ray.xz);
 let trans=exp(-path*(vec3f(.207,.088,.069)+sediment*vec3f(.091,.096,.134)));
 let light=C.fill.rgb+C.beam.rgb*(.32*sat(C.sun.y));
 let water=light*vec3f(.009,.198,.297)*exp(-.11*depth);
 let extent=min(12.,path);
 let meanLight=shaftIntegral(C.eye.xyz,ray,extent)/max(.001,extent);
 let scatter=C.beam.rgb*vec3f(.16,.85,1.)*meanLight*.174*(.38+.62*sat(dot(ray,C.sun.xyz)));
 return mix(c,c*trans+(water+scatter)*(1.-trans),smoothstep(.0,.12,depth));
}
fn displayGrade(c:vec3f)->vec3f{
 let x=max(vec3f(0.),c*C.opt.z);
 if(C.opts.y<.5){return neutralSdr(x);}
 // Luma-preserving shoulder combined with a small per-channel filmic shoulder.
 let warm=C.opts.y<1.5;
 let y=x*select(vec3f(.87,.996,1.1),vec3f(1.054,1.012,.918),warm);
 let f=y*(2.51*y+.03)/(y*(2.43*y+.59)+.14);
 var rgb=mix(neutralSdr(y),pow(clamp(f,vec3f(0),vec3f(1)),vec3f(.45455)),.37);
 let l=dot(rgb,vec3f(.2126,.7152,.0722));
 rgb=mix(vec3f(l),rgb,select(.88,1.12,warm));
 rgb+=(1.-smoothstep(.0,.44,l))*vec3f(-.011,.003,.022);
 return (rgb-.37)*1.075+.358;
}
// Approximate the indirect part of resolved HDR. Bright transmitted
// sunlight needs less occlusion. Compress exceptional hits smoothly.
fn ambientLoss(rgb:vec3f,ao:f32,strength:f32)->f32{
 let energy=dot(max(rgb,vec3f(0.)),vec3f(.35,1.35,.25));
 let diffuseShare=1./(1.+1.42*energy);
 let loss=1.04*diffuseShare*strength*ao;
 return loss*inverseSqrt(1.+sq(loss/.54));
}
@fragment fn finish(in:SkyV)->@location(0) vec4f {
 let lim=vec2i(textureDimensions(painted))-vec2i(1);
 let i=vec2i(in.clip.xy);let uv=in.clip.xy/C.opt.xy;
 let c=textureLoad(painted,i,0).xyz;
 let d=viewZ(i,lim);
 var total=vec3f(0.);
 for(var j=0;j<4;j++){
  let offsets=array<vec2i,4>(vec2i(1,0),vec2i(0,1),vec2i(1,1),vec2i(-1,1));
  let s=offsets[j];
  total+=textureLoad(painted,clamp(i+s,vec2i(0),lim),0).rgb+textureLoad(painted,clamp(i-s,vec2i(0),lim),0).rgb;
 }
 let diff=c-total*.125;
 var rgb=c+clamp(diff,vec3f(-.12),vec3f(.12))*.23-diff*smoothstep(.045,.24,length(diff))*.39;
 let grain=fract(52.982*fract(dot(in.clip.xy,vec2f(.06711056,.00583715))));
 let ray=normalize(in.ray);
 if(C.quality.x>.5&&d<192.){
  let ao=resolveAO(uv,d);
  let strength=C.quality.y*(1.-smoothstep(105.,192.,d));
  rgb*=1.-ambientLoss(rgb,ao.w,strength);
  if(C.opts.x<1.5){rgb+=ao.rgb*min(vec3f(.65),rgb)*.36;}
  if((C.quality.w%2.)>.5){return vec4f(vec3f(1.-ao.w),1.);}
 }else if((C.quality.w%2.)>.5){return vec4f(1.);}
 if(C.opts.x>1.5){
   let bounced=textureSampleLevel(indirect,clampSam,uv,0.);
   let valid=1.-smoothstep(.02,.12,abs(bounced.a-d)/(.2+d));
   rgb+=bounced.rgb*clamp(rgb*1.72,vec3f(.01),vec3f(.78))*valid;
 }
 let mu=sat(dot(ray,C.sun.xyz));
 if(mu>.49&&d>4.&&C.climate.w<.01){
   let len=min(d,110.);
   var trans=0.;
   for(var j=0;j<5;j++){
    let p=C.eye.xyz+ray*(f32(j)+grain)*len*.20;
    trans+=lightAt(p);
   }
   rgb+=C.beam.rgb*trans*pow(mu,8.)*len*.000185*(.22+C.met.z);
 }
 if(C.climate.w>.0){
   rgb=immersed(rgb,ray,d);
 }else{
   if(C.met.x>.001){
    let rain=precipitate(ray,d,false);
    rgb+=rain*(C.fill.rgb*1.45+C.beam.rgb*(.25+.71*pow(mu,6.)));
   }
   if(C.climate.x>.001){
    let flakes=precipitate(ray,d,true);
    rgb=mix(rgb,C.fill.rgb*2.23+C.beam.rgb*.42,flakes);
   }
 }
 let h=vec2f(5.,0.)/C.opt.xy;
 let bloom=textureSampleLevel(bright,clampSam,uv+h,0.).rgb+textureSampleLevel(bright,clampSam,uv-h,0.).rgb
  +textureSampleLevel(bright,clampSam,uv+h.yx,0.).rgb+textureSampleLevel(bright,clampSam,uv-h.yx,0.).rgb;
 rgb=displayGrade(rgb+bloom*C.opts.w*.25);
 return vec4f(rgb*(1.-.19*dot(uv-.5,uv-.5))+.009*(grain-.5),1.);
}

// The still pipeline uses fixed-function averaging at full resolution.
// Retain previous samples in an FP16 attachment, then present one pixel to one.
@group(0) @binding(22) var photograph:texture_2d<f32>;
@fragment fn present(in:SkyV)->@location(0) vec4f{
 return vec4f(textureLoad(photograph,vec2i(in.clip.xy),0).rgb,1.);
}
