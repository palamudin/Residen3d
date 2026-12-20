// Same pinned Ridge image files, same texel dimensions, same linear mip
// reductions. Only binding layout changes. Array layers never resample
// each other. This leaves room for real GI/shadow/sky on portable WebGPU.
import {fetchAsset} from '../flight/asset-fetch.mjs'
import {loadSand} from './surface/sand.mjs'
export const RIDGE_MATERIALS=Object.freeze([
  Object.freeze({size:1024,names:Object.freeze(['gravel','silt','woven','gravel-relief','silt-relief','woven-relief','cladding','roof','basalt'])}),
  Object.freeze({size:2048,names:Object.freeze(['sward','strata','scrub','sward-relief','strata-relief','scrub-relief'])})
])
const mipSource=`
  @group(0) @binding(0) var src:texture_2d<f32>;
  @group(0) @binding(1) var filterSampler:sampler;
  @vertex fn vertex(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
    return vec4f(select(-1.,3.,i==1u),select(-1.,3.,i==2u),0.,1.);
  }
  @fragment fn pixel(@builtin(position) p:vec4f)->@location(0) vec4f {
    return textureSample(src,filterSampler,p.xy/vec2f(textureDimensions(src))*2.);
  }
`
async function bitmap(name,signal){
  const r=await fetchAsset('./coast/'+name+'.webp',{signal})
  if(!r.ok)throw Error('Missing authored Ridge material '+name)
  return await createImageBitmap(await r.blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none'})
}
export async function ridgeMaterialArrays(device,{load=bitmap,signal,matter=null,sediment=loadSand}={}){
  const sand=matter?await sediment(signal):null
  const sh=device.createShaderModule({label:'Exact authored Ridge material-array layer mips',code:mipSource})
  const pipeline=await device.createRenderPipelineAsync({label:'Ridge material array mips',layout:'auto',
    vertex:{module:sh,entryPoint:'vertex'},fragment:{module:sh,entryPoint:'pixel',targets:[{format:'rgba8unorm'}]}})
  const sampler=device.createSampler({magFilter:'linear',minFilter:'linear'}),arrays=[]
  try{
    for(const entry of RIDGE_MATERIALS){
      const {size,names}=entry,levelCount=1+Math.log2(size)
      const texture=device.createTexture({label:'Authored Ridge '+size+' material array',size:[size,size,names.length],mipLevelCount:levelCount,
        format:'rgba8unorm',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT})
      arrays.push(texture)
      for(const [layer,name] of names.entries()){
        signal?.throwIfAborted()
        if(sand&&(name==='silt'||name==='silt-relief')){
          if(size!==2*sand.size)throw Error('Ridge sand layer size changed')
          const data=name==='silt'?sand.pigment:sand.detail
          // Keep world scale and the original array layout. Generate all
          // mips after filling the full layer, including the repeat seams.
          for(let y=0;y<size;y+=sand.size)for(let x=0;x<size;x+=sand.size)
            device.queue.writeTexture({texture,origin:[x,y,layer]},data,{bytesPerRow:4*sand.size},[sand.size,sand.size,1])
          continue
        }
        const image=await load(name,signal)
        try{
          if(image.width!==size||image.height!==size)throw Error('Pinned Ridge material size changed: '+name)
          device.queue.copyExternalImageToTexture({source:image},{texture,origin:[0,0,layer]},[size,size,1])
        }finally{image.close()}
      }
      const enc=device.createCommandEncoder({label:'Ridge material pack '+size})
      for(let z=0;z<names.length;z++)for(let mip=1;mip<levelCount;mip++){
        const view=level=>texture.createView({dimension:'2d',baseArrayLayer:z,arrayLayerCount:1,baseMipLevel:level,mipLevelCount:1})
        const pass=enc.beginRenderPass({label:'Ridge material array mip',colorAttachments:[{view:view(mip),loadOp:'clear',storeOp:'store'}]})
        pass.setPipeline(pipeline)
        pass.setBindGroup(0,device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
          {binding:0,resource:view(mip-1)},{binding:1,resource:sampler}
        ]}));pass.draw(3);pass.end()
      }
      device.queue.submit([enc.finish()])
    }
    return {views:arrays.map(t=>t.createView({dimension:'2d-array'})),dispose(){arrays.forEach(t=>t.destroy())}}
  }catch(e){arrays.forEach(t=>t.destroy());throw e}
}
