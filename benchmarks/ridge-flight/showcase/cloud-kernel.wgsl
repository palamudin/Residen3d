override CLOUD_BASE_SHAPE:bool=false;
override CLOUD_BASE_LIGHT:bool=false;
override CLOUD_SKIP_EMPTY_SUPPORT:bool=false;
override CLOUD_SUPPORT_SDF:bool=false;
const LOW_CLOUD_BASE_M:f32=600.;
const LOW_CLOUD_BASE_KM:f32=LOW_CLOUD_BASE_M*.001;

struct CloudInput {
  rays:mat4x4f,
  eyeTime:vec4f,
  sunCover:vec4f,
  controls:vec4f,
  wind:vec4f,
}
@group(0) @binding(0) var<uniform> cfg:CloudInput;
@group(0) @binding(1) var repeatSampler:sampler;
@group(0) @binding(2) var weatherMap:texture_2d<f32>;
@group(0) @binding(3) var cloudVolume:texture_3d<f32>;
@group(0) @binding(4) var skyStore:texture_storage_2d<rgba16float,write>;
@group(0) @binding(5) var seaStore:texture_storage_2d<rgba16float,write>;
@group(0) @binding(6) var solidDepth:texture_depth_multisampled_2d;
@group(0) @binding(7) var stopStore:texture_storage_2d<rgba16float,write>;
@group(1) @binding(0) var sunStore:texture_storage_2d<rgba16float,write>;
@group(1) @binding(1) var<storage,read> groundHeight:array<f32>;

fn sat(x:f32)->f32 { return clamp(x,0.,1.); }
// The optional unfiltered support atlas occupies level 0. The original
// repeat-filtered 192² weather remains intact, one mip higher in that case.
fn map(p:vec2f)->vec4f {
  return textureSampleLevel(weatherMap,repeatSampler,p,select(0.,1.,CLOUD_SUPPORT_SDF));
}
fn outsideCloudSupport(p:vec3f)->bool {
  // Dense overcast rarely misses on the lower deck. Skip the extra load.
  if cfg.sunCover.w>=.7 && p.y<3.54 { return false; }
  let uv=p.xz/32.;
  // Beyond the bake's f32 coordinate guard take the exact density path.
  if any(abs(uv)>vec2f(64.)) { return false; }
  let size=vec2i(textureDimensions(weatherMap,0));
  let tile=min(vec2i(fract(uv)*vec2f(size)),size-1);
  let slabKm=textureLoad(weatherMap,tile,0)*5.10;
  // Signed vertical distance inside a single advected column. Inverted
  // intervals are empty. Never step across a tile or move a sample.
  let sd=max(slabKm.xz-p.y,p.y-slabKm.yw);
  return min(sd.x,sd.y)>.0001;
}
fn weather(p:vec2f)->vec2f {
  let uv=p/32.;
  let offset=vec2f(.361,.217);
  let shaped=map(uv+offset);
  let cells=map(uv*2.-offset+.034*shaped.zw);
  let warp=map(uv*5.+offset+.042*cells.xy);
  return clamp(.5+1.30*(.61*shaped.rg+.31*cells.ba+.08*warp.gr-.5),vec2f(0.),vec2f(1.));
}
fn profile(h:f32,bottom:f32,peak:f32,top:f32,low:f32)->f32 {
  if h<=bottom || h>=top { return 1.; }
  return mix(low,1.,1.-smoothstep(bottom,peak,h)+pow(sat((h-peak)/(top-peak)),1.33));
}
// Remap only the lower deck, at existing world/weather coordinates. The
// authored lower support never moves; fading to zero near the top leaves
// billows and the upper layer untouched. The Jacobian conserves optical
// mass along a column rather than adding extinction under every cloud.
fn lowDeckCoordinate(h:f32,p:vec2f,flatness:f32)->vec2f {
  if !CLOUD_BASE_SHAPE || h<=LOW_CLOUD_BASE_KM || h>=2.02 { return vec2f(h,1.); }
  let fold=map(p/5.7+vec2f(.13,.58)).ba;
  let shift=(smoothstep(.30,.69,dot(fold,vec2f(.68,.32)))-.5)*.115*(.47+.78*flatness);
  let rise=sat((h-LOW_CLOUD_BASE_KM)/.235);
  let fade=sat((h-1.43)/.59);
  let a=smoothstep(0.,1.,rise);
  let b=1.-smoothstep(0.,1.,fade);
  let derivative=6.*rise*(1.-rise)/.235*b-a*6.*fade*(1.-fade)/.59;
  return vec2f(h-shift*a*b,1.-shift*derivative);
}
fn cloudDensityAt(world:vec3f,eye:vec3f,clock:f32,stableLod:f32,footprint:f32)->f32 {
  let h=world.y*.001;
  if h<LOW_CLOUD_BASE_KM || h>4.8 { return 0.; }
  if CLOUD_SKIP_EMPTY_SUPPORT {
    // Both profiles are 1 outside their support; their extinction is zero.
    // The optional lower remap is unmodified at <=600 m and >=2.02.
    let lowerTop=max(2.02,3.48-1.42*cfg.controls.x);
    if h<=LOW_CLOUD_BASE_KM || h>=4.78 || (h>=lowerTop && h<=3.54) { return 0.; }
  }
  let speedScale=1.+.24*smoothstep(3.54,3.80,h);
  let p=vec3f(world.x*.001,h,-world.z*.001)+vec3f(4.7,0.,10.8)+
    vec3f(cfg.wind.x,0.,-cfg.wind.y)*(clock*.001*speedScale);
  if CLOUD_SUPPORT_SDF && outsideCloudSupport(p) { return 0.; }
  let w=weather(p.xz);
  let flatness=cfg.controls.x;
  // Broken middle deck: holes are coherent down the depth of a weather
  // cell, not carved into the final image or applied to the overcast state.
  var cover=cfg.sunCover.w;
  if cfg.controls.z>0. {
    let broad=dot(map(p.xz/26.+vec2f(.071,.685)).rg,vec2f(.10,.90));
    cover+=mix(-.19,.06,smoothstep(.35,.57,broad));
  }
  let remap=lowDeckCoordinate(h,p.xz,flatness);
  let pr=vec2f(profile(remap.x,LOW_CLOUD_BASE_KM,1.44,3.48-1.42*flatness,.42),profile(h,3.54,3.80,4.78,.44));
  let shape=smoothstep(vec2f(-.18),vec2f(.18),w-pr-vec2f(.50-cover,.66-cover*.88))*(1.-smoothstep(vec2f(.97),vec2f(1.),pr));
  if max(shape.x,shape.y)<.075*cfg.controls.y { return 0.; }
  // Upper density is identically zero where the lower coordinate changes.
  // Evaluate both pitches at the same advected billow and erosion position.
  let shaped=vec3f(p.x,remap.x,p.z);
  let xy=map(shaped.xy*.125+.10).rg-.5;
  let xz=map(p.xz*.15625+.37).ba-.5;
  let q=shaped+vec3f((xy.x+xz.x)*.7071,xy.y,xz.y)*(.22*min(cfg.controls.y,1.));
  let lod=select(smoothstep(7000.,28000.,distance(world.xz,eye.xz))*2.4,stableLod,stableLod>=0.);
  let coarseLod=max(lod,log2(max(1.,footprint*.01575)));
  let detailLod=max(lod+.85,log2(max(1.,footprint*.06125)));
  let bill=textureSampleLevel(cloudVolume,repeatSampler,q*.28125,coarseLod).rg;
  let fine=textureSampleLevel(cloudVolume,repeatSampler,q.zxy*1.09375,detailLod).rg;
  let edge=clamp(.48+dot(.5-bill,vec2f(1.13,.53))+dot(.5-fine,vec2f(.34,.24)),.075,.96)*cfg.controls.y;
  let seal=.31*(.97-flatness*.12);
  let s=smoothstep(vec2f(edge),vec2f(edge+seal),shape);
  return max(s.x*remap.y,s.y*.53);
}
fn slab(y:f32,dy:f32,limit:f32)->vec2f {
  if abs(dy)<.000001{
    return vec2f(0.,select(0.,limit,y>=LOW_CLOUD_BASE_M&&y<=4800.));
  }
  let lower=(LOW_CLOUD_BASE_M-y)/dy;
  let upper=(4800.-y)/dy;
  return vec2f(max(0.,min(lower,upper)),min(limit,max(lower,upper)));
}
fn labSky(ray:vec3f,sun:vec3f)->vec3f{
  let tint=mix(vec3f(.57,.71,.85),vec3f(.14,.37,.63),pow(max(0.,ray.y),.49));
  return tint+vec3f(.40,.24,.12)*pow(max(0.,dot(ray,sun)),23.)*.34;
}
fn cloudIncident(p:vec3f,rho:f32,phase:f32,day:f32,footprint:f32)->vec3f {
  let sun=cfg.sunCover.xyz;
  var tau=0.;
  var nearbyDensity=0.;
  // The approved reference uses these five increasing sunlight offsets.
  // Filter density when an integration cell spans unresolved fine detail.
  for(var j=0u;j<5u;j++){
    let s=f32(j);
    let reach=90.+s*190.+s*s*45.;
    let nearby=cloudDensityAt(p+sun*reach,cfg.eyeTime.xyz,cfg.eyeTime.w,-1.,footprint);
    tau+=nearby*(.16+s*.065);
    if CLOUD_BASE_LIGHT && j==0u { nearbyDensity=nearby; }
  }
  tau*=5.6;
  let h=sat((p.y-1000.)/2650.);
  var ambient=mix(vec3f(.18,.23,.31),vec3f(.52,.62,.76),h)*(.66+.42*exp(-.27*tau));
  if CLOUD_BASE_LIGHT && p.y<2020. && day>0. {
    // Refine the diffuse term with extinction near this surface. Keep the
    // existing five shadow taps; no new light, sky tint or opacity term.
    let open=exp(-1.55*(.60*rho+.40*nearbyDensity));
    ambient*=1.+.23*(1.-smoothstep(1300.,2020.,p.y))*day*(open-.50);
  }
  return ambient*mix(.26,1.,day)+mix(vec3f(1.,.54,.29),vec3f(1.,.94,.83),smoothstep(0.,.6,sun.y))*exp(-tau)*phase*day*2.1;
}
fn transport(acc:vec4f,p:vec3f,cell:f32,phase:f32,day:f32,footprint:f32)->vec4f {
  let rho=cloudDensityAt(p,cfg.eyeTime.xyz,cfg.eyeTime.w,-1.,footprint);
  if rho<.003 { return acc; }
  let alpha=1.-exp(-rho*.0086*cell);
  let L=cloudIncident(p,rho,phase,day,footprint);
  return vec4f(acc.rgb+acc.a*alpha*L,acc.a*(1.-alpha));
}
fn cloudSpan(y:f32,dy:f32,base:f32,top:f32,limit:f32)->vec2f {
  if abs(dy)<.000001 {
    return vec2f(0.,select(0.,limit,y>=base&&y<=top));
  }
  let a=(base-y)/dy;
  let b=(top-y)/dy;
  return vec2f(max(0.,min(a,b)),min(limit,max(a,b)));
}
fn marchPhase(ray:vec3f,cell:u32)->f32 {
  let code=vec3u(floor((ray+1.)*1019.));
  var n=(code.x*374761393u)^(code.y*668265263u)^(code.z*1446647037u)^(cell*1274126177u);
  n=(n^(n>>13u))*1597334677u;
  return f32((n^(n>>16u))&65535u)/65535.;
}
fn marchSpan(previous:vec4f,origin:vec3f,ray:vec3f,section:vec2f,phase:f32,day:f32)->vec4f {
  var acc=previous;
  if section.y<=section.x || acc.a<.007 { return acc; }
  // One camera-distance schedule for both density layers. Clipping at a
  // mountain, sea surface or layer gap doesn't drag every prior sample along
  // the ray; only the cut cell changes. Growth carries detail close to the eye.
  let growth=.0167;
  let scale=1375.;
  let ratio=exp(growth);
  let first=u32(floor(log(1.+section.x/scale)/growth));
  var a=(exp(f32(first)*growth)-1.)*scale;
  for(var i=first;i<200u;i++){
    let b=(a+scale)*ratio-scale;
    let begin=max(a,section.x);
    let end=min(b,section.y);
    if end>begin {
      let cell=end-begin;
      let decorrelate=.66*smoothstep(38.,190.,b-a);
      let q=.5+(marchPhase(ray,i)-.5)*decorrelate;
      let p=origin+ray*mix(begin,end,q);
      acc=transport(acc,p,cell,phase,day,b-a);
    }
    if b>=section.y || acc.a<.007 { break; }
    a=b;
  }
  return acc;
}
fn cloudRay(origin:vec3f,ray:vec3f,maxT:f32)->vec4f {
  let limit=min(36000.,maxT);
  let sun=cfg.sunCover.xyz;
  let phase=.24+.17*pow(max(dot(ray,sun),0.),3.);
  let day=smoothstep(-.035,.12,sun.y);
  var acc=vec4f(0.,0.,0.,1.);
  if cfg.wind.w>0.5 {
    let section=slab(origin.y,ray.y,limit);
    let distanceStep=(section.y-section.x)/200.;
    if distanceStep<=0. { return acc; }
    for(var i=0u;i<200u;i++){
      let p=origin+ray*(section.x+(f32(i)+cfg.wind.z)*distanceStep);
      acc=transport(acc,p,distanceStep,phase,day,0.);
      if acc.a<.007 { break; }
    }
    return acc;
  }
  let low=cloudSpan(origin.y,ray.y,LOW_CLOUD_BASE_M,3480.-1420.*cfg.controls.x,limit);
  let high=cloudSpan(origin.y,ray.y,3540.,4780.,limit);
  if ray.y>=0. {
    acc=marchSpan(acc,origin,ray,low,phase,day);
    return marchSpan(acc,origin,ray,high,phase,day);
  }
  acc=marchSpan(acc,origin,ray,high,phase,day);
  return marchSpan(acc,origin,ray,low,phase,day);
}
@compute @workgroup_size(8,8)
fn rayField(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(skyStore);
  if any(id.xy>=size) { return; }
  let uv=(vec2f(id.xy)+.5)/vec2f(size);
  let direction=vec2f(uv.x*2.-1.,1.-uv.y*2.);
  let eye=cfg.eyeTime.xyz;
  let H=cfg.rays*vec4f(direction,.5,1.);
  let ray=normalize(H.xyz/H.w);
  let dp=clamp(vec2i(uv*vec2f(textureDimensions(solidDepth))),vec2i(0),vec2i(textureDimensions(solidDepth))-1);
  var z=1.;
  for(var i=0;i<4;i++){z=min(z,textureLoad(solidDepth,dp,i));}
  let towards=cfg.rays*vec4f(direction,z,1.);
  let end=length(towards.xyz/towards.w);
  let seaT=select(1e8,-eye.y/min(-.000001,ray.y),ray.y<0.);
  let hitsSea=seaT>0.&&seaT<end&&seaT<32000.;
  let entry=select(end,seaT,hitsSea);
  textureStore(skyStore,vec2i(id.xy),cloudRay(eye,ray,entry));
  textureStore(stopStore,vec2i(id.xy),vec4f(log2(1.+min(36000.,entry)),0.,0.,1.));
  if hitsSea {
    let reflected=vec3f(ray.x,-ray.y,ray.z);
    let path=cloudRay(eye+ray*seaT,reflected,36000.);
    let color=path.rgb+labSky(reflected,cfg.sunCover.xyz)*path.a;
    textureStore(seaStore,vec2i(id.xy),vec4f(color,1.));
  } else {
    textureStore(seaStore,vec2i(id.xy),vec4f(0.));
  }
}
@compute @workgroup_size(8,8)
fn sunMap(@builtin(global_invocation_id) id:vec3u){
  let size=textureDimensions(sunStore);
  if any(id.xy>=size) { return; }
  let uv=(vec2f(id.xy)+.5)/vec2f(size);
  let p=vec3f(uv.x*20000.-10000.,max(0.,groundHeight[id.y*size.x+id.x]),uv.y*20000.-10000.);
  let sun=cfg.sunCover.xyz;
  let interval=slab(p.y,sun.y,36000.);
  let span=max(0.,interval.y-interval.x);
  var exposure=0.;
  for(var i=0u;i<24u;i++){
    let point=p+sun*(interval.x+span*(f32(i)+.5)/24.);
    exposure+=cloudDensityAt(point,p,cfg.controls.w,.75,0.);
  }
  let optical=exp(-exposure*span*.0086/24.);
  textureStore(sunStore,vec2i(id.xy),vec4f(optical,0.,0.,1.));
}
