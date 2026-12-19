// One guide per checkerboard pair, one output slot and at most one
// deferred job per pair. Check the all-edges case, including dispatch X.
export function workSize(width,height,limits){
  if(!Number.isInteger(width)||width<1||!Number.isInteger(height)||height<1)return null
  const stride=Math.ceil(width/2),count=stride*height
  const grid=limits.maxComputeWorkgroupsPerDimension
  if(Math.max(width,height)>limits.maxTextureDimension2D||
     Math.max(Math.ceil(count/128),Math.ceil(stride/8),Math.ceil(height/8))>grid||
     4+4*count>Math.min(limits.maxStorageBufferBindingSize,limits.maxBufferSize))return null
  return {width,height,stride,count,bytes:16*count+16}
}

// The scene supplies a combined module (scene + dispatch.wgsl + adapter)
// and three sets of bind group entries. Only the two full trace pipelines
// need variants, e.g. for cached and uncached terrain.
export async function createPixelWork(device,{module,format,variants=[{}],sky,view}){
  const render=(label,entryPoint,target,constants={})=>device.createRenderPipelineAsync({
    label,layout:'auto',vertex:{module,entryPoint:'vertex'},
    fragment:{module,entryPoint,constants,targets:[{format:target}]}
  })
  const compute=(label,entryPoint,constants={})=>device.createComputePipelineAsync({
    label,layout:'auto',compute:{module,entryPoint,constants}
  })
  const [present,classify,...pipelines]=await Promise.all([
    render('Interleave results','presentPixels',format),
    compute('Classify remaining pixels','classifyPixels'),
    ...variants.map(constants=>Promise.all([
      render('Trace guide pixels','guideSamples','rg32uint',constants),
      compute('Trace uncertain pixels','tracePrimary',constants)
    ]))
  ])
  function allocate(size){
    const {stride,height,count}=size
    const texture=device.createTexture({label:'Checkerboard colour, material and distance',
      size:[stride,height],format:'rg32uint',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING})
    const {STORAGE,COPY_DST,INDIRECT}=GPUBufferUsage
    const queue=device.createBuffer({label:'Pixel jobs',size:4+4*count,usage:STORAGE|COPY_DST})
    const args=device.createBuffer({label:'Pixel dispatch',size:12,usage:STORAGE|COPY_DST|INDIRECT,mappedAtCreation:true})
    // X is reset by the encoder each frame. Y and Z stay at 1.
    new Uint32Array(args.getMappedRange()).set([0,1,1])
    args.unmap()
    const results=device.createBuffer({label:'Reconstructed pixels',size:4*count,usage:STORAGE})
    const guideView=texture.createView()
    const bind=(pipe,entries)=>device.createBindGroup({layout:pipe.getBindGroupLayout(0),entries})
    const samples={binding:9,resource:guideView}
    const storage=(binding,buffer)=>({binding,resource:{buffer}})
    const jobs=storage(10,queue),output=storage(12,results)
    const maskGroup=bind(classify,[...sky,samples,jobs,storage(11,args),output])
    const finalGroup=bind(present,[...view,samples,storage(13,results)])
    const groups=new WeakMap()
    return {
      size,
      destroy(){for(const resource of [texture,queue,args,results])resource.destroy()},
      encode(encoder,scene,first){
        const [guide,primary]=pipelines[scene.variant??0]
        if(!groups.has(scene))groups.set(scene,{
          guide:bind(guide,scene.entries),
          primary:bind(primary,[...scene.entries,storage(14,queue),output])
        })
        const group=groups.get(scene)
        const guides=encoder.beginRenderPass({label:'Trace guide pixels',timestampWrites:first,
          colorAttachments:[{view:guideView,loadOp:'clear',storeOp:'store'}]})
        guides.setPipeline(guide);guides.setBindGroup(0,group.guide);guides.draw(3);guides.end()
        encoder.clearBuffer(queue,0,4)
        encoder.clearBuffer(args,0,4)
        const pass=encoder.beginComputePass({label:'Classify and trace remaining pixels'})
        pass.setPipeline(classify);pass.setBindGroup(0,maskGroup)
        pass.dispatchWorkgroups(Math.ceil(stride/8),Math.ceil(height/8))
        pass.setPipeline(primary);pass.setBindGroup(0,group.primary)
        pass.dispatchWorkgroupsIndirect(args,0)
        pass.end()
        return {pipe:present,group:finalGroup}
      }
    }
  }
  let current
  return {
    select(width,height){
      if(current?.size.width===width&&current.size.height===height)return current
      current?.destroy()
      const size=workSize(width,height,device.limits)
      current=size?allocate(size):null
      return current
    },
    dispose(){current?.destroy();current=null}
  }
}
