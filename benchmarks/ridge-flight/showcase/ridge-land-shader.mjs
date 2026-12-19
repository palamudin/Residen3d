import {RIDGE_MATERIALS} from './ridge-materials.mjs'
const aliases={
  gravel:'gravel',meadow:'sward',stone:'strata',scrub:'scrub',sandMap:'silt',canvasMap:'woven',
  gravelDetail:'gravel-relief',swardDetail:'sward-relief',rockDetail:'strata-relief',leafDetail:'scrub-relief',
  sandDetail:'silt-relief',canvasDetail:'woven-relief',clapboard:'cladding',iron:'roof',tidalRock:'basalt'
}
function requireOne(s,old,next){
  if(s.split(old).length!==2)throw Error('Pinned authored Ridge material seam moved: '+old.slice(0,64))
  return s.replace(old,()=>next)
}
function arraySamples(code,name,group,layer){
  // Same coordinates, interpolants and explicit derivatives, with a single
  // additional layer index. Handle nested curve/gradient expressions.
  const rx=new RegExp('textureSample(Grad)?\\('+name+',linearRepeat,','g')
  let offset=0,groups=[]
  for(const found of code.matchAll(rx)){
    const start=found.index+found[0].length
    let depth=0,i=start
    for(;i<code.length;i++){
      const c=code[i]
      if(c===','&&depth===0||c===')'&&depth===0)break
      if(c==='(')depth++
      if(c===')')depth--
    }
    if(i===code.length)throw Error('Unterminated Ridge texture expression '+name)
    groups.push([found.index,i,found[1]??'',code.slice(start,i)])
  }
  if(!groups.length)throw Error('Author Ridge material was not sampled: '+name)
  for(const [start,end,grad,uv] of groups){
    const value='textureSample'+grad+'(ridge'+group+',linearRepeat,'+uv+','+layer
    code=code.slice(0,start+offset)+value+code.slice(end+offset)
    offset+=value.length-(end-start)
  }
  return code
}
export function relightRidgeLand(original,{detail=false}={}){
  let source=original.replace(/\r\n/g,'\n')
  let count=0
  source=source.replace(/@group\(1\) @binding\(\d+\) var [A-Za-z]+: texture_2d<f32>;/g,()=>{count++;return ''})
  if(count!==15)throw Error('The original Ridge terrain texture catalogue changed')
  for(const [name,file] of Object.entries(aliases)){
    const family=RIDGE_MATERIALS.findIndex(x=>x.names.includes(file)),layer=RIDGE_MATERIALS[family].names.indexOf(file)
    source=arraySamples(source,name,family,layer)
  }
  source='@group(1) @binding(0) var ridge0:texture_2d_array<f32>;\n@group(1) @binding(1) var ridge1:texture_2d_array<f32>;\n@group(1) @binding(2) var ridgeSun:texture_2d<f32>;\n'+source
  // Keep author's rock strata, coastline, tread, sail motion, buildings
  // and input geometry. Remove authored camera fog and fixed illumination;
  // those transport terms now run once in our shared live pipeline.
  source=requireOne(source,'indirect(world+.04*up)','vec3f(1.)')
  source=requireOne(source,'return (.67+.33*map.b)*(.76+.31*dot(normal,normalize(vec3f(.71,.92,.39))));','return .67+.33*map.b;')
  source=requireOne(source,'return (layer*.64+vec3f(.173,.189,.2))*bed*light*darkening+.14*glint*wet;','return (layer*.64+vec3f(.173,.189,.2))*bed*darkening;')
  source=requireOne(source,'return stone*cavity*(.81+.25*dot(normal,sun))+.075*sheen*relief.a;','return stone*cavity;')
  source=requireOne(source,'let light = .84+.24*dot(n,normalize(vec3f(.7,.9,.5)));','let light=1.;')
  source=requireOne(source,'@fragment fn pixel(s: Surface) -> @location(0) vec4f','@fragment fn pixel(s: Surface) -> ContactColor')
  source=requireOne(source,'return vec4f(mist(color*s.gi,p),1.);',`
  let sun=vec3f(.49010709,.45404007,-.74407168);
  let tone=max(vec3f(0.),color);
  let base=select(pow((tone+.055)/1.055,vec3f(2.4)),tone/12.92,tone<=vec3f(.04045));
  let turfWeight=select(0.,smoothstep(.48,.87,n.y),kind<=2);
  let perturbed=normalize(n+vec3f(blades.r-.5,0.,blades.g-.5)*turfWeight*1.17);
  let facing=max(0.,dot(perturbed,sun));
  let live=worldLight(p);
  let uv=clamp((p.xz+10000.)/20000.,vec2f(.00196),vec2f(.99804));
  let direct=textureSampleLevel(ridgeSun,linearRepeat,uv,0.).r*sampledSun(p,perturbed,live.direct);
  let sky=vec3f(.43,.51,.63)*live.sky*(.60+.40*max(n.y,0.));
  ${detail?`let rockFace=select(0.,(1.-smoothstep(.57,.82,n.y))*smoothstep(10.,85.,p.y),kind<=2);
  let bedding=sin((p.y+.173*p.x-.082*p.z)*.64+1.2*sin(p.z*.037));
  let exposure=mix(vec3f(1.),mix(vec3f(.82,.89,.97),vec3f(1.13,1.08,1.01),smoothstep(-.65,.75,bedding)),rockFace*.55);
  let surfacePigment=base*exposure;`:'let surfacePigment=base;'}
  let lit=surfacePigment*(sky+live.bounce+vec3f(1.18,1.073,.895)*direct*facing);
  return contactColor(lit,surfacePigment*sky);`)
  if(!detail)source=source.replace('  let surfacePigment=base;\n','').replaceAll('surfacePigment','base')
  return source
}
export function ridgeDepthSource(shader){
  const i=shader.indexOf('fn grainLight')
  if(i<0)throw Error('Could not extract identical authored moving geometry for Ridge shadow production')
  return shader.slice(0,i)
}
