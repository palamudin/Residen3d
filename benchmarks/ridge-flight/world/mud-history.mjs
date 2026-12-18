// Same nearest-sample temporal path, with author Mud hit distance as a nearer
// depth candidate. Original Ridge's no-Mud resolver stays byte-identical.
export function depthAwareMudHistory(shader){
  shader=shader.replace(/\r\n/g,'\n')
  const anchor='  let hit = frame.rays*vec4f(uv*vec2f(2.,-2.)+vec2f(-1.,1.),depth,1.);'
  if(shader.split(anchor).length!==2)throw Error('Pinned Ridge temporal shader depth anchor changed')
  return '@group(1) @binding(4) var<storage,read> mudDepth:array<f32>;\n'+shader.replace(anchor,`  let ndc=uv*vec2f(2.,-2.)+vec2f(-1.,1.);
  var hit = frame.rays*vec4f(ndc,depth,1.);
  let radial=length(hit.xyz/hit.w);
  let t=mudDepth[u32(pixelCoord.x)+u32(pixelCoord.y)*u32(frame.size.x)];
  if(t<100000. && (depth>=1. || t<radial)){
    let world=frame.eye+normalize(hit.xyz/hit.w)*t;
    let clip=frame.clip*vec4f(world,1.);
    hit=frame.rays*vec4f(ndc,clip.z/clip.w,1.);
  }`)
}
