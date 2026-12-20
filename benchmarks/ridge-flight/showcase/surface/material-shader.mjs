import {sandShader} from './sand.mjs'
// Patch only the candidate terrain profile. The previous coast keeps
// byte-identical shader source, texture bindings and terrain attributes.
export function watershedTerrain(source){
  return terrainProfile(source,'false')
}
function terrainProfile(source,skipWet){
  for(const [before,after] of [
    ['struct RegionVertex {',`@group(1) @binding(7) var geologyColour:texture_2d<f32>;
@group(1) @binding(8) var geologyData:texture_2d<f32>;

struct SurfaceAtlas { pigment:vec3f, normal:vec2f, rough:f32, ao:f32 }
fn geology(role:u32,uv:vec2f,footprint:f32)->SurfaceAtlas {
  let texel=max(length(dpdx(uv)),length(dpdy(uv)))*128.;
  let level=clamp(log2(max(1.,texel)),0.,5.);
  let inset=.5*exp2(ceil(level))/128.;
  let tile=vec2f(f32(role%2u),f32(role/2u));
  let st=(tile+clamp(fract(uv),vec2f(inset),vec2f(1.-inset)))*.5;
  let c=textureSampleLevel(geologyColour,linearRepeat,st,level).rgb;
  let a=textureSampleLevel(geologyData,linearRepeat,st,level);
  return SurfaceAtlas(c,(a.xy-.5)*2.*footprint,a.z,a.w);
}
struct RegionVertex {`],
    ['  @location(3) e: vec3f,','  @location(3) e: vec3f,\n  @location(4) features: vec4f,'],
    ['@location(2) t: vec3f, @location(3) e: vec3f) -> RegionVertex {','@location(2) t: vec3f, @location(3) e: vec3f, @location(4) features:vec4f) -> RegionVertex {'],
    ['p,n,t,e);','p,n,t,e,features);'],
    ['  let albedo=mix(shore,shallows,1.-smoothstep(-.4,2.3,p.y));',`  var albedo=mix(shore,shallows,1.-smoothstep(-.4,2.3,p.y));
  let warm=field((p.xz+vec2f(1240.,-530.))*.0011).g;
  let layer=sin((p.y+p.x*.115-p.z*.063+groundMacro.r*18.)*.126);
  let tilt=vec2f(p.x+p.y*.193,p.z+p.y*.382);
  let nearTone=1.-smoothstep(180.,650.,opticsDistance);
  let stoneA=geology(0u,tilt*.092,nearTone);
  let stoneB=geology(1u,tilt*.074+vec2f(.2,.4),nearTone);
  let bank=geology(2u,p.xz*.95,nearTone);
  let asphalt=geology(3u,p.xz*.83,nearTone);
  let grainPlan=smoothstep(.23,.72,.64*warm+.36*(.5+.5*layer));
  let stone=mix(stoneA.pigment,stoneB.pigment,grainPlan)*(.91+.18*groundMacro.g);
  let exposed=(1.-slope)*smoothstep(1.,180.,p.y)*(.72+.18*s.e.y);
  let sediment=max(s.features.x,.47*s.features.z);
  let road=smoothstep(.15,.72,s.features.y);
  albedo=mix(albedo,stone,exposed);
  albedo=mix(albedo,bank.pigment,sediment);
  albedo=mix(albedo,asphalt.pigment,road);
  let water=smoothstep(.012,.15,s.features.w);
  let dry=1.-water;
  let materialNormal=mix(mix(stoneA.normal,stoneB.normal,grainPlan)*exposed,bank.normal,sediment);
  let rough=mix(mix(.88,mix(stoneA.rough,stoneB.rough,grainPlan),exposed),asphalt.rough,road);
  let cavity=mix(mix(1.,mix(stoneA.ao,stoneB.ao,grainPlan),exposed),bank.ao,sediment);
  let emboss=mix(materialNormal,asphalt.normal,road)*dry;`],
    ['  let surface=normalize(n+vec3f(bump.x,0.,bump.y)*.4);',
    `  var micro=bump*.23+emboss*.36;
  if !${skipWet} || water!=0. {
    let ripple=vec2f(sin(p.x*.88+p.z*.32+frame.seconds*1.4),cos(p.z*.64-p.x*.29-frame.seconds*1.1))*.008;
    micro=mix(micro,ripple,water);
  }
  let surface=normalize(mix(n,vec3f(0.,1.,0.),water*.84)+vec3f(micro.x,0.,micro.y));`],
    ['  return contactColor(base*light,base*sky);',
    `  // This is an inland surface appearance, not a dynamic shore solver.
  let view=normalize(frame.eye-p);
  let gloss=pow(max(0.,dot(surface,normalize(sun+view))),mix(19.,77.,1.-rough));
  let localGloss=gloss*direct*sampledSun(p,surface,local.direct);
  let dryRadiance=base*(light-sky*(1.-cavity))+.014*localGloss*(1.-rough);
  if ${skipWet} && water==0. { return contactColor(dryRadiance,base*sky*cavity); }
  let grazing=pow(1.-max(0.,dot(view,surface)),5.);
  let pool=mix(vec3f(.071,.115,.086),vec3f(.018,.048,.043),smoothstep(.1,.93,s.features.w));
  let tint=mix(pool,sky*.41,.08+.51*grazing);
  let wetRadiance=tint*(.68+.32*local.direct*direct)+localGloss*vec3f(.25,.23,.20);
  return contactColor(mix(dryRadiance,wetRadiance,water),base*sky*cavity*dry);`]
  ]){
    if(source.split(before).length!==2)throw Error('Terrain shader profile anchor moved')
    source=source.replace(before,()=>after)
  }
  return source
}

// Keep the vertex contract and the entire wet/dry lighting path in one
// place. Only the texture bindings and material evaluation differ here.
export function matterTerrain(source,material,adaptive,contact=false){
  const original=terrainProfile(source,'adaptiveLayers')
  const section=key=>{
    const i=original.indexOf(key)
    if(i<0||original.lastIndexOf(key)!==i)throw Error('Matter terrain seam moved: '+key)
    return i
  }
  const vertex=original.slice(section('struct RegionVertex {'),section('fn surfaceTex('))
  const linear=original.slice(section('fn surfaceLinear('),section('@fragment fn pixel('))
  material=material.replace('// SAND_FUNCTIONS',()=>sandShader(null,contact))
  const lighting=original.slice(section('  var micro='))
    .replace('var micro=bump*.23+emboss*.36;', 'var micro=mix(bump*.23+emboss*.36,sand.slope,beach);')
    .replace('let base=surfaceLinear(albedo)*(.90+.16*grain.r);',
      'let base=mix(surfaceLinear(albedo)*(.90+.16*grain.r),sand.base,beach);')
    .replace('let dryRadiance=base*(light-sky*(1.-cavity))+.014*localGloss*(1.-rough);',
      `var shine=vec3f(.014*localGloss*(1.-rough));
  if !adaptiveLayers || beach!=0. {shine=mix(shine,sandLight(sand,view,surface,sun,sky,direct*visibility),beach);}
  let dryRadiance=base*(light-sky*(1.-cavity))+shine;`)
    .replace('  let light=sky+', '  let visibility=sampledSun(p,surface,local.direct);\n  let light=sky+')
    .replaceAll('*sampledSun(p,surface,local.direct)','*visibility')
  return 'const adaptiveLayers='+(adaptive?'true':'false')+';\n'+vertex+linear+material+'\n'+lighting
}
