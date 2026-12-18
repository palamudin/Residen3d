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
fn map(p:vec2f)->vec4f { return textureSampleLevel(weatherMap,repeatSampler,p,0.); }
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
fn cloudDensityAt(world:vec3f,eye:vec3f,clock:f32,stableLod:f32)->f32 {
  let h=world.y*.001;
  if h<.8 || h>4.8 { return 0.; }
  let speedScale=1.+.24*smoothstep(3.54,3.80,h);
  let p=vec3f(world.x*.001,h,-world.z*.001)+vec3f(4.7,0.,10.8)+
    vec3f(cfg.wind.x,0.,-cfg.wind.y)*(clock*.001*speedScale);
  let w=weather(p.xz);
  let flatness=cfg.controls.x;
  let cover=cfg.sunCover.w;
  let pr=vec2f(profile(h,1.08,1.44,3.48-1.42*flatness,.42),profile(h,3.54,3.80,4.78,.44));
  let shape=smoothstep(vec2f(-.18),vec2f(.18),w-pr-vec2f(.50-cover,.66-cover*.88))*(1.-smoothstep(vec2f(.97),vec2f(1.),pr));
  if max(shape.x,shape.y)<.075*cfg.controls.y { return 0.; }
  let xy=map(p.xy*.125+.10).rg-.5;
  let xz=map(p.xz*.15625+.37).ba-.5;
  let q=p+vec3f((xy.x+xz.x)*.7071,xy.y,xz.y)*(.22*min(cfg.controls.y,1.));
  let lod=select(smoothstep(7000.,28000.,distance(world.xz,eye.xz))*2.4,stableLod,stableLod>=0.);
  let bill=textureSampleLevel(cloudVolume,repeatSampler,q*.28125,lod).rg;
  let fine=textureSampleLevel(cloudVolume,repeatSampler,q.zxy*1.09375,lod+.85).rg;
  let edge=clamp(.48+dot(.5-bill,vec2f(1.13,.53))+dot(.5-fine,vec2f(.34,.24)),.075,.96)*cfg.controls.y;
  let seal=.31*(.97-flatness*.12);
  let s=smoothstep(vec2f(edge),vec2f(edge+seal),shape);
  return max(s.x,s.y*.53);
}
fn slab(y:f32,dy:f32,limit:f32)->vec2f {
  if abs(dy)<.000001{
    return vec2f(0.,select(0.,limit,y>=830.&&y<=4800.));
  }
  let lower=(830.-y)/dy;
  let upper=(4800.-y)/dy;
  return vec2f(max(0.,min(lower,upper)),min(limit,max(lower,upper)));
}
fn labSky(ray:vec3f,sun:vec3f)->vec3f{
  let tint=mix(vec3f(.57,.71,.85),vec3f(.14,.37,.63),pow(max(0.,ray.y),.49));
  return tint+vec3f(.40,.24,.12)*pow(max(0.,dot(ray,sun)),23.)*.34;
}
fn cloudRay(origin:vec3f,ray:vec3f,maxT:f32)->vec4f {
  let section=slab(origin.y,ray.y,min(36000.,maxT));
  let distanceStep=(section.y-section.x)/200.;
  if distanceStep<=0. { return vec4f(0.,0.,0.,1.); }
  let sun=cfg.sunCover.xyz;
  let phase=.24+.17*pow(max(dot(ray,sun),0.),3.);
  let day=smoothstep(-.035,.12,sun.y);
  var light=vec3f(0.);
  var trans=1.;
  for(var i=0u;i<200u;i++){
    let p=origin+ray*(section.x+(f32(i)+cfg.wind.z)*distanceStep);
    let rho=cloudDensityAt(p,cfg.eyeTime.xyz,cfg.eyeTime.w,-1.);
    if rho<.003 { continue; }
    let alpha=1.-exp(-rho*.0086*distanceStep);
    var tau=0.;
    for(var j=0u;j<5u;j++){
      let s=f32(j);
      let reach=90.+s*190.+s*s*45.;
      tau+=cloudDensityAt(p+sun*reach,cfg.eyeTime.xyz,cfg.eyeTime.w,-1.)*(.16+s*.065);
    }
    tau*=5.6;
    let h=sat((p.y-1000.)/2650.);
    let ambient=mix(vec3f(.18,.23,.31),vec3f(.52,.62,.76),h)*(.66+.42*exp(-.27*tau));
    let irradiance=ambient*mix(.26,1.,day)+mix(vec3f(1.,.54,.29),vec3f(1.,.94,.83),smoothstep(0.,.6,sun.y))*exp(-tau)*phase*day*2.1;
    light+=trans*alpha*irradiance;
    trans*=1.-alpha;
    if trans<.007 { break; }
  }
  return vec4f(light,trans);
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
    exposure+=cloudDensityAt(point,p,cfg.controls.w,.75);
  }
  let optical=exp(-exposure*span*.0086/24.);
  textureStore(sunStore,vec2i(id.xy),vec4f(optical,0.,0.,1.));
}
