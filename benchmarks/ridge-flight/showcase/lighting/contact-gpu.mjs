import shader from './contact.wgsl?raw'
export async function createContact(gpu,width,height,depthView){
  const {device}=gpu
  const w=Math.ceil(width/2),h=Math.ceil(height/2)
  const map=device.createTexture({label:'Near geometry visibility',size:[w,h],format:'rgba16float',
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING})
  const buffer=device.createBuffer({size:160,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  try{
    const module=device.createShaderModule({label:'Contact ambient horizon',code:shader})
    const error=(await module.getCompilationInfo()).messages.find(m=>m.type==='error')
    if(error)throw Error('Contact shader line '+error.lineNum+': '+error.message)
    const pipeline=await device.createComputePipelineAsync({label:'Contact ambient horizon',
      layout:'auto',compute:{module,entryPoint:'contact'}})
    const view=map.createView()
    const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
      {binding:0,resource:{buffer}},{binding:1,resource:depthView},{binding:2,resource:view}]})
    return {view,write:data=>device.queue.writeBuffer(buffer,0,data),
      encode(encoder){
        const pass=encoder.beginComputePass({label:'Contact ambient horizon'})
        pass.setPipeline(pipeline);pass.setBindGroup(0,group)
        pass.dispatchWorkgroups(Math.ceil(w/8),Math.ceil(h/8));pass.end()
      },
      dispose(){buffer.destroy();map.destroy()}}
  }catch(error){buffer.destroy();map.destroy();throw error}
}
export function contactWeather(source,maps){
  const decl='@group(1) @binding('+maps+') var surface: texture_depth_multisampled_2d;'
  const begin='  var color=select(sky(ray),aerial(solid.rgb,ray,travel,hit.y),terrainDepth<1.);'
  if(source.split(decl).length!==2||source.split(begin).length!==2)throw Error('Contact composition seam moved')
  return source.replace(decl,
    `@group(1) @binding(${maps}) var contactMask:texture_2d<f32>;
@group(1) @binding(${maps+1}) var contactIndirect:texture_multisampled_2d<f32>;
@group(1) @binding(${maps+2}) var surface: texture_depth_multisampled_2d;
fn contactAt(uv:vec2f,travel:f32)->f32 {
  let size=vec2i(textureDimensions(contactMask));
  let p=uv*vec2f(size)-.5;
  let cell=vec2i(floor(p));let blend=fract(p);
  let depth=log2(1.+min(36000.,travel));
  var sum=0.;var den=0.;
  for(var i=0u;i<4u;i++){
    let offset=vec2i(vec2u(i%2u,i/2u));
    let source=textureLoad(contactMask,clamp(cell+offset,vec2i(0),size-1),0).xy;
    let bilinear=mix(1.-blend,blend,vec2f(offset));
    let w=bilinear.x*bilinear.y*(1.-smoothstep(.011,.08,abs(depth-source.y)));
    sum+=source.x*w;den+=w;
  }
  return select(1.,sum/max(.00001,den),den>.00001);
}`).replace(begin,`  let share=textureLoad(contactIndirect,vec2i(pos.xy),i).rgb;
  let mask=contactAt(uv,travel);
  var color=select(sky(ray),aerial(solid.rgb*(1.-share*(1.-mask)),ray,travel,hit.y),terrainDepth<1.);`)
}
