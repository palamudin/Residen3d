// One exact shader source for native and Three packet lanes.
export function forestShading(source){
  for(const [from,to] of [
    ['@group(1) @binding(2) var densityMap: texture_3d<f32>;', '@group(1) @binding(2) var densityMap: texture_3d<f32>;\n@group(1) @binding(3) var directCloud: texture_2d<f32>;'],
    ['indirect(p),pos,rotation[0]', 'vec3f(.91,.95,1.),pos,rotation[0]'],
    ['normalize(vec3f(.59,.86,.34))','vec3f(.49010709,.45404007,-.74407168)'],
    ['  let scatter = skylight+through*(.88*diffuse+transmitted);', '  let coords=clamp((p.world.xz+10000.)/20000.,vec2f(.00196),vec2f(.99804));\n  let cloud=textureSampleLevel(directCloud,linearRepeat,coords,0.).r;\n  let localLight=worldLight(p.world);\n  let scatter = skylight*localLight.sky+through*cloud*sampledSun(p.world,leafNormal,localLight.direct)*(.88*diffuse+transmitted);'],
    ['@builtin(sample_mask) mask: u32','@location(1) share:vec4f,\n  @builtin(sample_mask) mask: u32'],
    ['  return LeafSample(vec4f(mist(c*p.gi,p.world),1.),masks[u32(round(coverage*4.))]);',
      '  let tintLit=c*p.gi;\n  let linear=select(pow((max(vec3f(0.),tintLit)+.055)/1.055,vec3f(2.4)),tintLit/12.92,tintLit<=vec3f(.04045));\n  let layer=contactColor(linear+localLight.bounce*base.rgb,linear*(skylight*localLight.sky/max(.06,scatter+.06)));\n  return LeafSample(layer.color,layer.ambientShare,masks[u32(round(coverage*4.))]);']
  ]){
    if(source.split(from).length!==2)throw Error('Pinned author forest shader seam changed')
    source=source.replace(from,to)
  }
  return source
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
