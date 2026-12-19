import {RADIUS} from './camera.mjs'

const width=256,height=128,planeBytes=width*height*4
export const cacheSize=2048
export const adaptiveAltitude=192

// The close arch and fine rocks regularly cost more to classify than
// to trace directly. The other diagnostic views always trace every ray.
export function usesCheckerboard({pixels,debug,camera}){
  if(debug!==0&&debug!==5)return false
  if(pixels==='checker')return true
  if(pixels!=='adaptive')return false
  const [x,y,z]=camera.eye
  return Math.hypot(x,y+RADIUS,z)>=RADIUS+adaptiveAltitude
}

// The map stops paying for itself above the valley. Ease between the
// two height estimates just before switching back to the direct pipeline.
export function valleyWeight([x,y,z]){
  const distance=Math.max(Math.abs(x)-430,Math.abs(y),Math.abs(z)-430)
  const u=Math.min(1,Math.max(0,(distance-144)/48))
  return 1-u*u*(3-2*u)
}

// The map holds a single world-space patch. Height and relief do not
// depend on the eye, shading, march quality or target size.
export function valleyState(){
  let seed,detail,ready=false,builds=0,hits=0
  return {
    reset(){ready=false},
    needsBuild(frame){
      return Boolean(frame.reuse)&&(!ready||seed!==frame.seed||detail!==frame.detail)
    },
    submitted(frame,build){
      if(!frame.reuse)return
      if(build){
        seed=frame.seed;detail=frame.detail;ready=true;builds++
      }else hits++
    },
    stats:()=>({builds,hits,bytes:builds?cacheSize*cacheSize*4:0})
  }
}
const linear=Float32Array.from({length:256},(_,i)=>{
  const x=i/255
  return x<=.04045?x/12.92:((x+.055)/1.055)**2.4
})
const srgb=x=>Math.round(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055))

// Two square cuts sit side by side. Aligned 2x2 boxes stay inside one cut
// down to mip 7 (2x1). Keep the intermediate averages in linear float.
export function rockMips(bytes,colour){
  if(bytes.length!==planeBytes)throw Error('Expected one 256 × 128 RGBA8 Matter plane')
  const levels=[bytes]
  const f=Float32Array.from(bytes,(v,i)=>colour&&i%4!==3?linear[v]:v/255)
  for(let w=width,h=height;h>1;w/=2,h/=2){
    const next=new Uint8Array(w*h)
    for(let y=0;y<h/2;y++)for(let x=0;x<w/2;x++){
      const src=(2*y*w+2*x)*4,dst=(y*w/2+x)*4
      for(let c=0;c<4;c++){
        const a=src+c,b=a+4*w
        const mean=(f[a]+f[a+4]+f[b]+f[b+4])*.25
        f[dst+c]=mean
        next[dst+c]=colour&&c!==3?srgb(mean):Math.round(255*mean)
      }
    }
    levels.push(next)
  }
  return levels
}

function materialView(device,bytes,colour){
  const levels=rockMips(bytes,colour)
  const texture=device.createTexture({label:colour?'Matter colour':'Matter surface data',
    size:[width,height],mipLevelCount:levels.length,format:colour?'rgba8unorm-srgb':'rgba8unorm',
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
  levels.forEach((data,mipLevel)=>{
    const w=width>>mipLevel,h=height>>mipLevel
    device.queue.writeTexture({texture,mipLevel},data,{bytesPerRow:4*w},[w,h])
  })
  return texture.createView()
}

export function noiseBytes(){
  const bytes=new Uint8Array(128**3)
  let x=0x5a7d09
  for(let i=0;i<bytes.length;i++){
    x^=x<<13;x^=x>>>17;x^=x<<5
    bytes[i]=x>>>24
  }
  return bytes
}

export function volumeView(device,label,size,format,bytes){
  const bytesPerRow=size[0]*(format==='r8unorm'?1:4),rowsPerImage=size[1]
  if(bytes.byteLength!==bytesPerRow*rowsPerImage*size[2])throw Error('Invalid '+label+' volume size')
  const texture=device.createTexture({label,size,dimension:'3d',format,
    usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST})
  device.queue.writeTexture({texture},bytes,{bytesPerRow,rowsPerImage},size)
  return texture.createView()
}

export function packFrame(out,w,h,{camera,time,debug,quality,seed,frame,detail,rocks,snow,shadows,fast}){
  out.set(camera.eye,0);out[3]=time
  // Preserve the full orbit silhouette on portrait screens. Ease into a
  // wider vertical angle near the ground to keep the valley in the frame.
  const [x,y,z]=camera.eye
  const space=Math.min(1,Math.max(0,(Math.hypot(x,y+RADIUS,z)-RADIUS)/42000))
  const fit=1+Math.max(0,h/w-1)*(.54+.46*space)
  out.set(camera.forward,4);out[7]=Math.tan(camera.fov*Math.PI/360)*fit
  out.set(camera.right,8);out[11]=w/h
  out.set(camera.up,12);out[15]=RADIUS
  out[16]=w;out[17]=h;out[18]=debug;out[19]=quality
  out[20]=seed;out[21]=frame;out[22]=detail;out[23]=Number(rocks)
  out[24]=snow;out[25]=Number(shadows);out[26]=Number(fast)
  out.fill(0,27)
}

// Resolve and copy in the same command buffer as the pass. Queue ordering
// allows the query pair to be reused immediately. Only readbacks need a ring.
export function passTimer(device,onError){
  const querySet=device.createQuerySet({type:'timestamp',count:2})
  const writes={querySet,beginningOfPassWriteIndex:0,endOfPassWriteIndex:1}
  const resolve=device.createBuffer({size:256,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC})
  const slots=Array.from({length:8},()=>({
    buffer:device.createBuffer({size:16,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ}),
    pending:null
  }))
  let closed=false
  return {
    writes,
    take:()=>slots.find(slot=>!slot.pending),
    copy(encoder,slot){
      encoder.resolveQuerySet(querySet,0,2,resolve,0)
      encoder.copyBufferToBuffer(resolve,0,slot.buffer,0,16)
    },
    read(slot,frame,callback){
      const {buffer}=slot
      slot.pending=buffer.mapAsync(GPUMapMode.READ).then(()=>{
        if(closed)return
        const [start,end]=new BigUint64Array(buffer.getMappedRange())
        buffer.unmap()
        if(!end||end<start||end-start>BigInt(Number.MAX_SAFE_INTEGER))return
        callback(Number(end-start)/1e6,frame)
      }).catch(e=>{if(!closed)onError(e)}).finally(()=>{slot.pending=null})
    },
    drain:()=>Promise.all(slots.map(slot=>slot.pending)),
    close(){closed=true}
  }
}

async function load(path){
  const response=await fetch(new URL(path,import.meta.url))
  if(!response.ok)throw Error('Could not load '+path+' (HTTP '+response.status+')')
  return response
}

export async function createRenderer(canvas,onError=console.error){
  const gpu=navigator.gpu
  if(!gpu)throw Error('WebGPU is unavailable. Use a hardware-accelerated browser on localhost or HTTPS.')
  const [adapter,code,atlas,volume]=await Promise.all([
    gpu.requestAdapter({powerPreference:'high-performance'}),
    load('./planet.wgsl').then(r=>r.text()),
    load('../ridge-flight/showcase/surface/matter-rocks.bin').then(r=>r.arrayBuffer()),
    load('./matter-volume.bin').then(r=>r.arrayBuffer())
  ])
  if(!adapter)throw Error('No WebGPU adapter available')
  if(atlas.byteLength!==planeBytes*2)throw Error('Invalid Matter rock bake')
  const context=canvas.getContext('webgpu')
  if(!context)throw Error('WebGPU canvas unavailable')
  const format=gpu.getPreferredCanvasFormat()
  const timestamps=adapter.features.has('timestamp-query')
  const info=adapter.info??{}
  const device=await adapter.requestDevice({requiredFeatures:timestamps?['timestamp-query']:[]})
  let closed=false,timer=null,drawn=false,pixelWork,preparing
  function dispose(){
    if(closed)return
    closed=true
    timer?.close()
    pixelWork?.dispose()
    context.unconfigure()
    device.destroy()
  }
  device.lost.then(({message,reason})=>{
    if(!closed)onError(Error('WebGPU device lost: '+(message||reason)))
  })
  device.addEventListener('uncapturederror',e=>{if(!closed)onError(e.error)})
  try{
    const module=device.createShaderModule({label:'planet.wgsl',code})
    const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error')
    if(errors.length)throw Error(errors.map(e=>'planet.wgsl '+e.lineNum+':'+e.linePos+' '+e.message).join('\n'))
    const pipeline=(label,entryPoint,targetFormat,constants={})=>device.createRenderPipelineAsync({
      label,layout:'auto',vertex:{module,entryPoint:'vertex'},
      fragment:{module,entryPoint,constants,targets:[{format:targetFormat}]}
    })
    const [direct,cached,baker]=await Promise.all([
      pipeline('Planet field','fragment',format),
      pipeline('Planet with valley map','fragment',format,{reuseTerrain:true}),
      pipeline('Build valley map','buildValley','rg16float')
    ])
    const data=new Float32Array(32)
    const uniforms=device.createBuffer({size:data.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const common=[
      {binding:0,resource:{buffer:uniforms}},
      {binding:1,resource:materialView(device,new Uint8Array(atlas,0,planeBytes),true)},
      {binding:2,resource:materialView(device,new Uint8Array(atlas,planeBytes),false)},
      {binding:3,resource:device.createSampler({addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat',
        minFilter:'linear',magFilter:'linear',mipmapFilter:'linear',lodMaxClamp:7})},
      {binding:4,resource:volumeView(device,'Planet noise',[128,128,128],'r8unorm',noiseBytes())},
      {binding:5,resource:volumeView(device,'Matter Porphyry',[80,80,84],'rgba8unorm',volume)}
    ]
    const cache=valleyState()
    const bind=(p,entries)=>device.createBindGroup({layout:p.getBindGroupLayout(0),entries})
    const mapView=size=>device.createTexture({label:'Valley elevation and relief',size:[size,size],
      format:'rg16float',usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT}).createView()
    function scene(pipe,map){
      const entries=[...common,{binding:8,resource:map??mapView(1)}]
      return {pipe,map,entries,variant:map?1:0,group:bind(pipe,entries)}
    }
    const base=scene(direct)
    const bakeGroup=bind(baker,[common[0],common[3],common[4]])
    let mapped=null,lastPath=base,lastWork
    async function preparePixels(){
      const [{createPixelWork},dispatch,adapter]=await Promise.all([
        import('../pixel-work/pipeline.mjs'),
        load('../pixel-work/dispatch.wgsl').then(r=>r.text()),
        load('./checkerboard.wgsl').then(r=>r.text())
      ])
      if(closed)throw Error('Renderer has been disposed')
      // Failure to compile the optional module must leave the reference
      // renderer usable. Pipeline creation below reports its own errors.
      device.pushErrorScope('validation')
      const module=device.createShaderModule({label:'Planet pixel work',code:[code,dispatch,adapter].join('\n')})
      const invalid=await device.popErrorScope()
      const errors=(await module.getCompilationInfo()).messages.filter(m=>m.type==='error')
      if(errors.length)throw Error(errors.map(e=>'Planet pixel work '+e.lineNum+':'+e.linePos+' '+e.message).join('\n'))
      if(invalid)throw Error(invalid.message)
      pixelWork=await createPixelWork(device,{module,format,variants:[{reuseTerrain:false},{reuseTerrain:true}],
        sky:[common[0],common[3],common[4]],view:[common[0]]})
    }
    timer=timestamps?passTimer(device,onError):null
    context.configure({device,format,alphaMode:'opaque'})
    function render(view,slot,path,build=false,work=null){
      const encoder=device.createCommandEncoder()
      const marks=slot?timer.writes:undefined
      if(build){
        const bake=encoder.beginRenderPass({label:'Build valley map',
          timestampWrites:marks?{querySet:marks.querySet,beginningOfPassWriteIndex:0}:undefined,
          colorAttachments:[{view:path.map,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}]})
        bake.setPipeline(baker);bake.setBindGroup(0,bakeGroup);bake.draw(3);bake.end()
      }
      const output=work?work.encode(encoder,path,marks&&!build?
        {querySet:marks.querySet,beginningOfPassWriteIndex:0}:undefined):path
      const pass=encoder.beginRenderPass({label:work?'Interleave planet pixels':'Planet field',
        timestampWrites:(build||work)&&marks?{querySet:marks.querySet,endOfPassWriteIndex:1}:marks,
        colorAttachments:[{view,loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}]})
      pass.setPipeline(output.pipe);pass.setBindGroup(0,output.group);pass.draw(3);pass.end()
      if(slot)timer.copy(encoder,slot)
      return encoder
    }
    return {
      adapter:{vendor:info.vendor??'',architecture:info.architecture??'',device:info.device??'',
        description:info.description??'',isFallbackAdapter:info.isFallbackAdapter??adapter.isFallbackAdapter??null},
      timestamps,dispose,cacheStats:cache.stats,resetCache:cache.reset,
      preparePixels:()=>preparing??=preparePixels(),
      pixelStats:()=>lastWork?.size??null,
      draw(params){
        if(closed)throw Error('Renderer has been disposed')
        const weight=params.reuse?valleyWeight(params.camera.eye):0
        if(weight&&!mapped){
          mapped=scene(cached,mapView(cacheSize))
        }
        const path=weight?mapped:base
        const build=weight>0&&cache.needsBuild(params)
        const texture=context.getCurrentTexture()
        const requested=usesCheckerboard(params)
        if(requested&&!pixelWork)throw Error('Call preparePixels() before using checkerboard rendering')
        const work=requested?pixelWork.select(texture.width,texture.height):null
        packFrame(data,texture.width,texture.height,params)
        if(params.debug===5&&!work)data[18]=0
        data[28]=1/cacheSize
        data[29]=weight
        device.queue.writeBuffer(uniforms,0,data)
        const slot=params.onTiming&&timer?.take()
        const encoder=render(texture.createView(),slot,path,build,work)
        device.queue.submit([encoder.finish()])
        if(weight)cache.submitted(params,build)
        lastPath=path
        lastWork=work
        drawn=true
        if(slot)timer.read(slot,params.frame,params.onTiming)
      },
      async drain(){
        if(!closed)await Promise.all([device.queue.onSubmittedWorkDone(),timer?.drain()])
      },
      async capture(){
        if(closed||!drawn)throw Error('No planet frame available to capture')
        // Rerender the last submitted uniforms at their original resolution.
        // No copies, mapping or canvas serialization occur during normal flight.
        const target=document.createElement('canvas')
        target.width=data[16];target.height=data[17]
        const preview=target.getContext('webgpu')
        preview.configure({device,format,alphaMode:'opaque'})
        try{
          const encoder=render(preview.getCurrentTexture().createView(),null,lastPath,false,lastWork)
          device.queue.submit([encoder.finish()])
          return await new Promise((resolve,reject)=>target.toBlob(blob=>{
            if(blob)resolve(blob)
            else reject(Error('Could not encode the planet frame'))
          },'image/png'))
        }finally{preview.unconfigure()}
      }
    }
  }catch(e){dispose();throw e}
}
