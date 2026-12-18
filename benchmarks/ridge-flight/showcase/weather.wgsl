// Shared atmosphere and reference water; no FFT/counterflow shoreline solver yet.
@group(1) @binding(0) var terrain: texture_multisampled_2d<f32>;
@group(1) @binding(1) var reflected: texture_2d<f32>;
@group(1) @binding(2) var cloudView: texture_2d<f32>;
@group(1) @binding(3) var cloudSea: texture_2d<f32>;
@group(1) @binding(4) var cloudStop: texture_2d<f32>;
@group(1) @binding(5) var surface: texture_depth_multisampled_2d;

@vertex fn vertex(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
  return vec4f(select(-1.,3.,i==1u),select(-1.,3.,i==2u),0.,1.);
}
struct Sample { @location(0) rgb:vec4f, @builtin(frag_depth) depth:f32 }
fn sky(ray:vec3f)->vec3f {
  let sun=vec3f(.49010709,.45404007,-.74407168);
  return mix(vec3f(.57,.71,.85),vec3f(.14,.37,.63),pow(max(0.,ray.y),.49))+
    vec3f(.40,.24,.12)*pow(max(0.,dot(ray,sun)),23.)*.34;
}
fn layerMean(a:f32,b:f32,scale:f32)->f32 {
  let lo=max(0.,min(a,b));
  let span=abs(max(0.,a)-max(0.,b))/scale;
  let av=select(1.,(1.-exp(-span))/max(.00001,span),span>.0001);
  return exp(-lo/scale)*av;
}
fn aerial(c:vec3f,ray:vec3f,meters:f32,receiverY:f32)->vec3f {
  let sun=vec3f(.49010709,.45404007,-.74407168);
  let phase=max(0.,dot(ray,sun));
  let humidity=.59;
  let marine=layerMean(frame.eye.y,receiverY,460.);
  let air=layerMean(frame.eye.y,receiverY,8100.);
  let rayleigh=vec3f(.000023,.000041,.000071)*air;
  let mie=vec3f(.000052*(.58+humidity*.64))*marine;
  let through=exp(-meters*(rayleigh+mie));
  let glow=vec3f(.24,.16,.08)*pow(phase,14.)*.5*marine;
  return c*through+(sky(ray)+glow)*(1.-through);
}
// Reconstruct half-resolution radiance only from endpoints that saw the
// same kind of geometry depth. A cloud behind a ridge must not bleed over it.
fn cloudAt(uv:vec2f,endpoint:f32)->vec4f {
  let size=vec2i(textureDimensions(cloudView));
  let p=uv*vec2f(size)-.5;
  let cell=vec2i(floor(p));
  let blend=fract(p);
  let logD=log2(1.+min(36000.,endpoint));
  var cloud=vec4f(0.);
  var sum=0.;
  for(var i=0u;i<4u;i++){
    let step=vec2i(vec2u(i%2u,i/2u));
    let pix=clamp(cell+step,vec2i(0),size-1);
    let sampleDist=textureLoad(cloudStop,pix,0).x;
    let choice=mix(1.-blend,blend,vec2f(step));
    let w=choice.x*choice.y*(1.-smoothstep(.031,.24,abs(sampleDist-logD)));
    cloud+=textureLoad(cloudView,pix,0)*w;
    sum+=w;
  }
  return select(vec4f(0.,0.,0.,1.),cloud/max(sum,.000001),sum>.000001);
}
@fragment fn pixel(@builtin(position) pos:vec4f,@builtin(sample_index) i:u32)->Sample {
  let uv=pos.xy/frame.size;
  let clipXY=uv*vec2f(2.,-2.)+vec2f(-1.,1.);
  let H=frame.rays*vec4f(clipXY,.5,1.);
  let ray=normalize(H.xyz/H.w);
  let terrainDepth=textureLoad(surface,vec2i(pos.xy),i);
  let terrainHit=frame.rays*vec4f(clipXY,terrainDepth,1.);
  let delta=terrainHit.xyz/terrainHit.w;
  let travel=length(delta);
  let solid=textureLoad(terrain,vec2i(pos.xy),i);
  let hit=frame.eye+delta;
  var color=select(sky(ray),aerial(solid.rgb,ray,travel,hit.y),terrainDepth<1.);
  var depth=terrainDepth;
  let waterT=select(1e8,-frame.eye.y/min(-.000001,ray.y),ray.y<0.);
  let isSea=waterT>0. && waterT<travel && waterT<32000.;
  let sc=cloudAt(uv,select(travel,waterT,isSea));
  if isSea {
    let wp=frame.eye+waterT*ray;
    let waveUv=wp.xz*.021+vec2f(.16,-.083)*frame.seconds;
    let w=textureSampleLevel(turbulence,linearRepeat,waveUv,.5+max(0.,log2(max(1.,waterT*.005)))).rb-.5;
    let natural=normalize(vec3f(w.x*.071,1.,w.y*.064));
    let direction=reflect(ray,natural);
    let uvShift=clamp(uv+natural.xz*.039,vec2f(.002),vec2f(.998));
    let mirror=textureSampleLevel(reflected,linearRepeat,uvShift,2.2+1.7*abs(w.x));
    let bounced=textureSampleLevel(cloudSea,linearRepeat,uvShift,0.);
    let skyLight=mix(sky(direction),bounced.rgb/max(.0001,bounced.a),bounced.a);
    let reflection=mix(skyLight,mirror.rgb,mirror.a*.84);
    let cosI=max(0.,dot(natural,-ray));
    let fresnel=.0204+.9796*pow(1.-cosI,5.);
    let poolDepth=max(0.,-hit.y);
    let absorb=exp(-poolDepth*vec3f(.48,.224,.169)/max(.27,cosI));
    let deep=vec3f(.053,.19,.218)*(1.-absorb)+solid.rgb*absorb;
    color=aerial(mix(deep,reflection,fresnel),ray,waterT,0.);
    let clip=frame.clip*vec4f(wp,1.);
    depth=clamp(clip.z/clip.w,0.,1.);
  }
  color=color*sc.a+sc.rgb;
  return Sample(vec4f(color*frame.exposure,1.),depth);
}
