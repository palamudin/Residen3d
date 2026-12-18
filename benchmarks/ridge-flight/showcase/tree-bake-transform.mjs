// Pinned ProcThreeTree 2.14.0: default author captures stay exactly as
// upstream. Cloudsurf opts into one additional intrinsic PBR attachment;
// the capture directions, depth, normals, coverage and resolve are unchanged.
const original='if (done < job.views) await new Promise((resolve) => requestAnimationFrame(resolve))'
const cooperative='if (done < job.views) await (options.yieldTask ? options.yieldTask(options.signal) : new Promise((resolve) => requestAnimationFrame(resolve)))'
function one(source,from,to,name){
  if(source.split(from).length!==2)throw Error('Pinned ProcThreeTree '+name+' changed')
  return source.replace(from,to)
}
export function crownCaptureSources(capture,resolve){
  const surface='layout(location=1) out vec4 dataOut;'
  capture=one(capture,surface,surface+'\nlayout(location=2) out vec4 intrinsicOut;','material writer')
  capture=one(capture,'baseOut=vec4(sqrt(c.rgb*tint*mix(1.,prop.r,occlusion)),1.);',
    'baseOut=vec4(sqrt(max(vec3(0.),c.rgb*tint)),1.);intrinsicOut=vec4(float(leaf),prop.r,0.,1.);','pigment writer')
  const layout='layout(location=1) out vec4 b;'
  resolve=one(resolve,layout,layout+'\nuniform sampler2D intrinsicIn;layout(location=2) out vec4 intrinsicOut;','material resolver')
  resolve=one(resolve,'a=vec4(0);b=vec4(0);vec3 n=vec3(0.);',
    'a=vec4(0);b=vec4(0);intrinsicOut=vec4(0);vec3 n=vec3(0.);','opacity initialization')
  resolve=one(resolve,'a+=c;b+=s;n+=unfold(s.xy)*c.a;',
    'a+=c;b+=s;intrinsicOut+=texelFetch(intrinsicIn,px+ivec2(i,j),0);n+=unfold(s.xy)*c.a;','opacity-weighted accumulation')
  resolve=one(resolve,'a/=float(SS*SS);b/=float(SS*SS);',
    'a/=float(SS*SS);b/=float(SS*SS);intrinsicOut/=float(SS*SS);','opacity-weighted resolve')
  return {capture,resolve}
}
export function transformTreeBake(source){
  source=source.replace(/\r\n/g,'\n')
  if(source.split(original).length!==2)throw Error('Pinned ProcThreeTree bake scheduler changed; cannot stage a hidden-tab atlas.')
  const proof=crownCaptureSources.toString()
  source=source.replace(original,cooperative)
  for(const [from,to,name] of [
    ['const up = new T.Vector3(0, 1, 0)',one.toString()+'\n'+proof+'\nconst up = new T.Vector3(0, 1, 0)','extended writer insertion'],
    ['function captureMaterial(mesh, settings, unlit) {','function captureMaterial(mesh, settings, unlit, intrinsic) {','capture entry'],
    ['fragmentShader: captureFragment,','fragmentShader: intrinsic ? intrinsic.capture : captureFragment,','capture shader'],
    ['  const settings = impostorSettings(options)\n  const ss = settings.supersample',
      '  const settings = impostorSettings(options)\n  const intrinsic = options.residentCrownMaterials === true ? crownCaptureSources(captureFragment,resolveFragment) : null\n  const ss = settings.supersample','capture flag'],
    ['info.peakBytes > (options.maxPeakBytes','info.peakBytes + (intrinsic ? 4*(size**2+(tile*ss)**2) : 0) > (options.maxPeakBytes','scratch budget'],
    ['|| bytes > (options.maxBytes','|| bytes + (intrinsic ? size*size*4 : 0) > (options.maxBytes','atlas budget'],
    ['captureMaterial(mesh, settings, tree.recipe?.shader?.output?.unlit)','captureMaterial(mesh, settings, tree.recipe?.shader?.output?.unlit, intrinsic)','capture material'],
    ['    count: 2,\n    minFilter: T.NearestFilter,','    count: intrinsic ? 3 : 2,\n    minFilter: T.NearestFilter,','scratch MRT'],
    ['depthBuffer: false, count: 2','depthBuffer: false, count: intrinsic ? 3 : 2','atlas MRT'],
    ['surface: { value: temp.textures[1] }','surface: { value: temp.textures[1] }, ...(intrinsic ? {intrinsicIn:{value:temp.textures[2]}} : null)','resolver texture'],
    ['fragmentShader: resolveFragment,','fragmentShader: intrinsic ? intrinsic.resolve : resolveFragment,','resolve shader']
  ]) source=one(source,from,to,name)
  return source
}
