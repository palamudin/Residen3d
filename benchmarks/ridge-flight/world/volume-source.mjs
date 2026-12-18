// World adapter for the original MIT RealFireThreeJS WGSL nodes.
// The optical integration body is kept verbatim. The host specifies the world ray,
// the scene-depth stop, and consumes radiance/transmittance rather than the studio backdrop.
function partOnce(source,anchor){
  if(source.split(anchor).length!==2)throw Error('Pinned RealFire integration anchor changed: '+anchor.slice(0,32))
  return source.indexOf(anchor)
}
export function liftOriginalVolume(volumeFn){
  const lf=source=>source.replace(/\r\n/g,'\n')
  const top=lf(volumeFn.code)
  const begin=partOnce(top,' let inv=1.0/rd;')
  const end=partOnce(top,' var color=light+bg*trans;')
  if(begin>=end|| !top.includes('return vec4<f32>(max(color,vec3<f32>(0.0)),1.0);'))
    throw Error('Unexpected authored fire optics')
  const collected=new Map()
  function gather(node){
    for(const dependency of node.includes??[])gather(dependency)
    if(node===volumeFn)return
    const code=lf(node.code)
    const name=/^fn\s+(\w+)\s*\(/.exec(code)?.[1]
    if(!name||collected.has(name)&&collected.get(name)!==code)throw Error('Conflicting shader dependency')
    collected.set(name,code)
  }
  gather(volumeFn)
  for(const name of ['cell','sampleField','noise3','blackbody'])if(!collected.has(name))
    throw Error('Missing source volume dependency '+name)
  return Object.freeze({
    opticalBody:top.slice(begin,end),
    wgsl:[...collected.values()].join('\n')+`
fn residentFire(uv:vec2f,eye:vec3f,rd:vec3f,state:ptr<storage,array<vec4f>,read>,
   velocity:ptr<storage,array<vec4f>,read>,time:f32,mode:f32,far:f32)->vec4f {
`+top.slice(begin,end)+`
 return vec4f(light,trans);
}
`
  })
}
