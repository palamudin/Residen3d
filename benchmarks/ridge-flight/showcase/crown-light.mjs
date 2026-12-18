export default `
// Common scene-linear transport for authored mesh and depth-impostor
// receivers. Attribution: SamG-Coder ProcThreeTree intrinsic materials;
// dynamic world cloud/sun/irradiance response is Cloudsurf's.
fn crownOcclusion(p:vec3f)->f32 {
  let a=textureSampleLevel(densityMap,linearRepeat,clamp(p,vec3f(.006),vec3f(.994)),0.).rg;
  return dot(a,vec2f(.42,.58));
}
fn crownLighting(root:vec4f,turn:vec2f,local:vec3f,world:vec3f,n:vec3f,base:vec3f,roughness:f32,occlusion:f32,leaf:f32,tint:f32)->ContactColor {
  let sun=vec3f(.49010709,.45404007,-.74407168);
  let up=vec3f(0.,1.,0.);
  // Account for crown height, but evaluate both representations at the
  // same trunk-relative receiver. A billboard depth or normal change must
  // never choose a different cloud mip or drive a different GI variant.
  let receiver=root.xyz+up*(root.w*max(0.,local.y));
  let uv=clamp((root.xz+10000.)/20000.,vec2f(.00196),vec2f(.99804));
  let cloud=textureSampleLevel(directCloud,linearRepeat,uv,0.).r;
  let live=worldLight(receiver);
  let solar=clamp(cloud,0.,1.)*sampledSun(receiver,up,live.direct);
  let cheapBasis=mat2x2f(turn,vec2f(-turn.y,turn.x));
  let localSun=vec3f(transpose(cheapBasis)*sun.xz,sun.y).xzy;
  let volume=(local-vec3f(0.,.6,0.))/2.4+.5;
  let through=exp(-2.45*crownOcclusion(volume+localSun*.031)-1.86*crownOcclusion(volume+localSun*.093));

  let lambert=dot(n,sun);
  let toward=normalize(frame.eye-world);
  let backlit=pow(max(0.,dot(-toward,sun)),3.);
  let radial=normalize(vec3f(world.x-root.x,root.w*.21,world.z-root.z));
  let facing=mix(max(0.,lambert),.5+.5*dot(radial,sun),.65*leaf);
  let transmitted=leaf*(.17+.57*backlit)*max(-lambert,0.);
  // AO describes intrinsic occlusion of indirect illumination, never a
  // second multiplier on cloud shadows or existing geometry shadows.
  let ao=mix(1.,clamp(occlusion,0.,1.),.55);
  let sky=vec3f(.43,.51,.63)*(.64+.36*max(0.,n.y))*live.sky*ao;
  let bounce=live.bounce*ao;
  let direct=vec3f(1.18,1.073,.895)*(.88*facing+transmitted)*through*solar;
  let rough=clamp(roughness,.12,1.);
  let gloss=pow(max(0.,dot(n,normalize(toward+sun))),2./pow(rough,4.))*(.010+.007*leaf)*max(0.,lambert)*through*solar;
  return contactColor(tint*max(vec3f(0.),base*(sky+bounce+direct)+gloss),tint*base*sky);
}

fn crownTint(encoded:f32)->f32 {
  if encoded<4096. { return encoded; }
  return (floor(encoded)-4096.)/1024.;
}
fn crownLodMask(encoded:f32,pixel:vec2f,mesh:bool)->u32 {
  if encoded<4096. { return 15u; }
  let q=vec2u(pixel)&vec2u(3);
  let ordered=array<u32,16>(0u,8u,2u,10u,12u,4u,14u,6u,3u,11u,1u,9u,15u,7u,13u,5u);
  let cutoff=u32(round(fract(encoded)*128.));
  var mask=0u;
  for(var i=0u;i<4u;i++){
    let rank=ordered[q.y*4u+q.x]*4u+((i+q.x+q.y)%4u);
    if rank<cutoff { mask|=1u<<i; }
  }
  return select(15u^mask,mask,mesh);
}
`
