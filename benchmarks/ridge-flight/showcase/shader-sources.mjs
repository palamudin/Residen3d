import {resolveCrownCoverage} from './packed-crown.mjs'
import liveCrownLight from './crown-light.mjs'

// One exact shader source for native and Three packet lanes.
export function forestShading(source,earlyCoverage=false){
  const separator='// Density follows'
  if(source.split(separator).length!==2)throw Error('Pinned author forest vertex seam changed')
  source=source.split(separator)[0]
  for(const [from,to] of [
    ['@group(1) @binding(2) var densityMap: texture_3d<f32>;', '@group(1) @binding(2) var densityMap: texture_3d<f32>;\n@group(1) @binding(3) var directCloud: texture_2d<f32>;'],
    ['@location(5) gi: vec3f,','@location(5) @interpolate(flat) origin: vec4f,'],
    ['indirect(p),pos,rotation[0]','root,pos,info.xy']
  ]){
    if(source.split(from).length!==2)throw Error('Pinned author forest shader seam changed')
    source=source.replace(from,to)
  }
  // Compute derivatives before the coverage branch. A zero MSAA mask
  // cannot write colour or depth, so those samples need no relief or light.
  const coverage=`  let feather=max(.048,.5*fwidth(base.a));
  let coverage=select(1.,smoothstep(.34-feather,.34+feather,base.a),leaf);
  let masks=array<u32,5>(0u,1u,9u,13u,15u);
  let mask=masks[u32(round(coverage*4.))]&crownLodMask(p.canopy.y,p.clip.xy,true);`
  return source+separator+' -- common volume/lighting for mesh and atlas.\n'+liveCrownLight+`
struct LeafSample {
  @location(0) color: vec4f,
  @location(1) share: vec4f,
  @builtin(sample_mask) mask: u32
}
fn srgbPigment(c:vec3f)->vec3f {
  return select(pow((c+.055)/1.055,vec3f(2.4)),c/12.92,c<=vec3f(.04045));
}
@fragment fn pixel(p:Plant,@builtin(front_facing) front:bool)->LeafSample {
  let base=textureSample(albedo,linearRepeat,p.uv);
${earlyCoverage?'':'  let detail=textureSample(relief,linearRepeat,p.uv);'}
  let leaf=p.tint.w>.5;
  let n=normalize(p.normal)*select(-1.,1.,front);
  let U=dpdx(p.uv);let V=dpdy(p.uv);
  let ax=cross(dpdy(p.world),n);let ay=cross(n,dpdx(p.world));
  let t=ax*U.x+ay*V.x;
  let b=ax*U.y+ay*V.y;
${earlyCoverage?coverage+`
  if mask==0u { discard; }
  let detail=textureSampleGrad(relief,linearRepeat,p.uv,U,V);`:''}
  let xy=detail.rg*2.-1.;
  let sparse=inverseSqrt(max(.000000001,max(dot(t,t),dot(b,b))));
  let normal=normalize(n*sqrt(max(.0001,1.-dot(xy,xy)))+(t*xy.x+b*xy.y)*sparse);
  let color=crownLighting(p.origin,p.axis,p.local,p.world,normal,srgbPigment(base.rgb)*max(vec3f(0.),p.tint.rgb),
    detail.a,detail.b,select(0.,1.,leaf),crownTint(p.canopy.y));
${earlyCoverage?'':coverage}
  return LeafSample(color.color,color.ambientShare,mask);
}`
}
export function crownShadowShader(source,packed){
  const cut=source.indexOf('@fragment fn pixel')
  if(cut<0)throw Error('Author crown shadow shader moved')
  let shader=source.slice(0,cut)
  if(packed){
    // Only alpha and blue reach the depth output. Slot 0 now holds
    // packed coverage and depth, omitting both extra parallax reads.
    for(const [from,to] of [
      ['var s=textureSampleLevel(details,linearRepeat,uv,lod);','var s=c;'],
      ['let correctedS=textureSampleLevel(details,linearRepeat,probe,lod);','let correctedS=correctedC;']
    ]){
      if(shader.split(from).length!==2)throw Error('Author crown parallax seam changed')
      shader=shader.replace(from,to)
    }
  }
  return shader
}
export function atlasLighting(source,packed=false){
  if(packed)source=resolveCrownCoverage(source)
  const cut='@fragment fn pixel'
  if(source.split(cut).length!==2)throw Error('Author depth atlas lighting seam changed')
  return source.replace(cut,liveCrownLight+'\n'+cut)
}

export function meadowShading(source){
  for(const [from,to] of [
    ['struct Blade {','@group(1) @binding(0) var directCloud:texture_2d<f32>;\nstruct Blade {'],
    ['  @location(3) veinLight: vec2f','  @location(3) veinLight: vec2f,\n  @location(4) rootWorld: vec3f,\n  @location(5) bladeWorld: vec3f'],
    ['normalize(vec3f(.59,.86,.34))','vec3f(.49010709,.45404007,-.74407168)'],
    ['smoothstep(10.,14.,distance(frame.eye.xz,p))','smoothstep(13.,20.,distance(frame.eye.xz,p))'],
    ['pigment*indirect(point),vec2f(side,t),kind,vec2f(glint,dot(axis,sun))','pigment,vec2f(side,t),kind,vec2f(glint,dot(axis,sun)),root.xyz,point'],
    ['fn pixel(in: Blade) -> @location(0) vec4f','fn pixel(in: Blade) -> ContactColor'],
    ['  let lit = in.pigment*(1.+.105*vein+pleat+striae+rachis+edge);','  let p=clamp((in.rootWorld.xz+10000.)/20000.,vec2f(.00196),vec2f(.99804));\n  let trans=textureSampleLevel(directCloud,linearRepeat,p,0.).r;\n  let local=worldLight(in.rootWorld);\n  let sky=.68*local.sky;\n  let blend=sky+.32*trans*sampledSun(in.bladeWorld,vec3f(0.,1.,0.),local.direct);\n  let lit = in.pigment*(1.+.105*vein+pleat+striae+rachis+edge)*blend;']
    ,['  return vec4f(lit+vec3f(.068,.065,.051)*in.veinLight.x*in.uv.y,1.);','  let color=lit+vec3f(.068,.065,.051)*in.veinLight.x*in.uv.y;\n  let linear=select(pow((max(vec3f(0.),color)+.055)/1.055,vec3f(2.4)),color/12.92,color<=vec3f(.04045));\n  return contactColor(linear+in.pigment*local.bounce,linear*(sky/max(.07,blend+.025)));']
  ]){
    if(source.split(from).length!==2)throw Error('Pinned author grass shade changed')
    source=source.replace(from,to)
  }
  return source
}
