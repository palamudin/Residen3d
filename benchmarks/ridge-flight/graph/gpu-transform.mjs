// A strictly anchored source adapter. The original Ridge checkout is not
// modified. If its API moves, stop rather than silently changing quality.
export function transformRidgeGpu(source) {
  // Git for Windows may materialize the pinned source with CRLF.
  source=source.replace(/\r\n/g,'\n');
  function one(old,next) {
    if(source.split(old).length!==2)throw Error('Pinned Ridge GPU source anchor missing or ambiguous');
    source=source.replace(old,()=>next);
  }
  one('export async function openGPU(canvas) {','export async function openGPU(canvas, {residentGraph, wantProof=false, timedFrames=0}={}) {');
  one('  const device = await adapter.requestDevice()',`  const availableGraph=residentGraph
  let activeGraph=residentGraph
  const hasTimestamps = timedFrames>0 && adapter.features.has('timestamp-query')
  const device = await adapter.requestDevice(hasTimestamps ? {requiredFeatures:['timestamp-query']} : {})
  const queries = hasTimestamps ? device.createQuerySet({ type:'timestamp', count:2 }) : null
  const timeBuffer = queries ? device.createBuffer({size:timedFrames*256,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC}) : null
  let timedCount=0
  async function gpuSamples() {
    if(!queries)return null
    const readable=device.createBuffer({size:timedCount*256,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
    try {
      const encoder=device.createCommandEncoder()
      encoder.copyBufferToBuffer(timeBuffer,0,readable,0,timedCount*256)
      device.queue.submit([encoder.finish()])
      await readable.mapAsync(GPUMapMode.READ)
      const view=new DataView(readable.getMappedRange())
      return Array.from({length:timedCount},(_,i)=>{
        const a=view.getBigUint64(i*256,true), b=view.getBigUint64(i*256+8,true)
        return a>0n && b>a ? Number(b-a)/1e6 : null
      })
    } finally { readable.destroy() }
  }`)
  one("if (!software) context.configure({ device, format, alphaMode: 'opaque' })",
      "if (!software) context.configure({ device, format, alphaMode: 'opaque', ...(wantProof && {usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC}) })");
  one('async function draw(data, landscape, weather) {','async function draw(data, landscape, weather, {proof=false,workload=false,timed=false,worldTick}={}) {');
  one('  function buffer(data, usage = GPUBufferUsage.VERTEX) {',`  const bufferDigest=wantProof ? new WeakMap() : null
  function mark(buffer,value) {
    if(bufferDigest&&ArrayBuffer.isView(value)) {
      const hash=crypto.subtle.digest('SHA-256',value).then(v=>Array.from(new Uint8Array(v),b=>b.toString(16).padStart(2,'0')).join(''))
      bufferDigest.set(buffer,hash)
    }
  }
  const sceneDevice=bufferDigest ? new Proxy(device,{get(target,key){
    if(key==='queue')return new Proxy(target.queue,{get(queue,method){
      if(method==='writeBuffer')return (buffer,offset,data,...rest)=>{
        // Current pinned Ridge writes complete active instance records at offset zero.
        if(offset!==0||rest.length)throw Error('Unsupported partial proof buffer update')
        mark(buffer,data)
        return queue.writeBuffer(buffer,offset,data)
      }
      const value=Reflect.get(queue,method,queue)
      return typeof value==='function'?value.bind(queue):value
    }})
    const value=Reflect.get(target,key,target)
    return typeof value==='function'?value.bind(target):value
  }}) : device
  function buffer(data, usage = GPUBufferUsage.VERTEX) {`)
  one('    result.unmap()\n    return result',`    result.unmap()
    mark(result,data)
    return result`)
  one('    device.queue.writeBuffer(frame, 0, data)',`    const trace=proof||workload ? [] : null
    if(trace&&!wantProof)throw Error('Proof capture requires explicit opt-in')
    if(worldLayer&&(timed||trace))throw Error('Experimental world stage is not qualified for proof/timing')
    if(worldLayer&&showWorld)worldLayer.advance(data[35],worldTick)
    if(timed&&timedCount>=timedFrames)throw Error('Exceeded timed frame budget')
    const stamp=timed&&queries
    function observe(pass,tag){
      if(!trace)return pass
      trace.push(tag)
      const wrap=new Proxy(pass,{get(target,key){
        const fn=Reflect.get(target,key,target)
        if(typeof fn!=='function')return fn
        return (...args)=>{
          if(key==='draw'||key==='drawIndexed')trace.push([key,...args])
          else if(key==='setPipeline')trace.push([key,args[0].label])
          else if(key==='setVertexBuffer'||key==='setIndexBuffer')
            trace.push([key,...args.map(a=>a&&typeof a==='object'?[a.size,bufferDigest?.get(a)??null]:a)])
          else if(key==='setBindGroup')trace.push([key,args[0]])
          return Reflect.apply(fn,target,args)
        }
      }})
      return wrap
    }
    device.queue.writeBuffer(frame, 0, data)`)
  one('    function layer(drawList, target, resolveTarget, targetDepth, reflect = false) {\n      const pass = encoder.beginRenderPass({',
      `    function layer(drawList, target, resolveTarget, targetDepth, reflect = false) {
      const pass = observe(encoder.beginRenderPass({
        ...(stamp&&reflect ? {timestampWrites:{querySet:queries,beginningOfPassWriteIndex:0}} : {}),`)
  one('      })\n      pass.setBindGroup(0, reflect ? mirrored : common)',
      `      }),reflect?'reflection':target===scenery?'opaque':'weather-sea')
      pass.setBindGroup(0, reflect ? mirrored : common)`)
  one('function mipmaps(encoder, map, pipeline) {','function mipmaps(encoder, map, pipeline, start=1, end=map.mipLevelCount, trace=null) {');
  one('for (let i = 1; i < map.mipLevelCount; i++) {','for (let i = start; i < end; i++) {');
  one('      pass.setPipeline(pipeline)\n      pass.setBindGroup(0, group(pipeline.getBindGroupLayout(0), [level(i-1), sampler]))',
      `      trace?.push(['reflection-mip',i-1,i,3])
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, group(pipeline.getBindGroupLayout(0), [level(i-1), sampler]))`);
  one('mipmaps(encoder, reflection, reflectionPipeline)','mipmaps(encoder, reflection, reflectionPipeline,1,reflection.mipLevelCount,trace)')
  one('    const reflected = data.slice()',`    let reflectedData,previousData,worldView
    function compositeWorld(){
      if(worldLayer&&showWorld)worldView=worldLayer.encode({encoder,frame,color:current.createView(),depth:sceneDepth.createView()})
    }
    if (!activeGraph) {
    const reflected = data.slice()`)
  one('    layer(weather, color, current.createView(), sceneDepth)', '    layer(weather, color, current.createView(), sceneDepth)\n    compositeWorld()');
  one('    previousClip = data.slice(0,16)',`    previousClip = data.slice(0,16)
    reflectedData=reflected
    previousData=reprojection`)
  one('    const display = output ?? context.getCurrentTexture()',`    }
    const display = output ?? context.getCurrentTexture()
    function resolveFrame(read,write) {`);
  one('    const pass = encoder.beginRenderPass({\n      colorAttachments: [display,history[index]].map(texture => ({',`    const pass = observe(encoder.beginRenderPass({
      ...(stamp ? {timestampWrites:{querySet:queries,endOfPassWriteIndex:1}} : {}),
      colorAttachments: [display,history[write]].map(texture => ({`)
  one('    })\n    pass.setPipeline(resolve)',`    }),['temporal',read,write])
    pass.setPipeline(resolve)`)
  one('history[1-index].createView()','history[read].createView()');
  one('      current.createView(), history[read].createView()', '      worldView ?? current.createView(), history[read].createView()');
  one('    index = 1-index\n    if (software) {',`    }
    if (activeGraph) {
      const count=activeGraph.schedule(data, reflection.mipLevelCount,!!worldLayer&&showWorld)
      device.queue.writeBuffer(reflectedFrame,0,activeGraph.reflected)
      device.queue.writeBuffer(previous,0,activeGraph.previous)
      reflectedData=activeGraph.reflected
      previousData=activeGraph.previous
      const stream=activeGraph.stream
      for(let p=0; p<count*3; p+=3){
        const a=stream[p+1], b=stream[p+2]
        switch(stream[p]){
          case 1: layer(landscape,reflectedColor,reflection.createView({mipLevelCount:1}),reflectedDepth,true);break
          case 2: mipmaps(encoder,reflection,reflectionPipeline,b,b+1,trace);break
          case 3: layer(landscape,scenery,undefined,depth);break
          case 4: layer(weather,color,current.createView(),sceneDepth);break
          case 6: compositeWorld();break
          case 5: resolveFrame(a,b);break
          default: throw Error('Unknown Resident frame-graph operation')
        }
      }
    } else {
      resolveFrame(1-index,index)
      index=1-index
    }
    if(stamp)encoder.resolveQuerySet(queries,0,2,timeBuffer,256*timedCount++)
    const collect=async()=>({
      trace:await Promise.all(trace.map(async row=>!Array.isArray(row)?row:Promise.all(row.map(async item=>Array.isArray(item)?[item[0],await item[1]]:item)))),
      uniforms:[data,reflectedData,previousData].map(a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength).slice())
    })
    if (software || proof) {`);
  one('encoder.copyTextureToBuffer({ texture: output },','encoder.copyTextureToBuffer({ texture: display },');
  one(`      const pixels = new Uint8ClampedArray(readback.getMappedRange())
      context.putImageData(new ImageData(pixels,bytesPerRow/4,height),0,0)
      readback.destroy()
      return`,`      try {
        const pixels = new Uint8ClampedArray(readback.getMappedRange())
        if(software) context.putImageData(new ImageData(pixels,bytesPerRow/4,height),0,0)
        if(proof){
          const owned=new Uint8Array(width*height*4)
          for(let y=0;y<height;y++) owned.set(pixels.subarray(y*bytesPerRow,y*bytesPerRow+width*4),y*width*4)
          return {pixels:owned,format,width,height,...await collect()}
        }
      } finally { readback.destroy() }
      return trace ? collect() : undefined`);
  one('    return device.queue.onSubmittedWorkDone()',
    '    const done=device.queue.onSubmittedWorkDone()\n    return trace ? done.then(collect) : done');
  one('    previousClip = null\n    current','    previousClip = null\n    activeGraph?.resetOnResize()\n    current');
  one('  function resize() {', `  let worldLayer=null,showWorld=true
  function setWorldVisual(value){showWorld=Boolean(value)}
  function installWorldLayer(layer){
    if(worldLayer||timedFrames||wantProof)throw Error('World layer needs an unmeasured fresh Ridge view')
    worldLayer=layer
    layer.resize(canvas.width,canvas.height)
  }
  function setWorldGraph(mode) {
    if(!worldLayer||(mode!=='stock'&&mode!=='resident')||(mode==='resident'&&!availableGraph))
      throw Error('Cannot switch this scene to the requested frame graph')
    activeGraph=mode==='resident'?availableGraph:null
    // Both pipelines start from the same explicit history cut. The live solver,
    // authored world and streamed grass/scene resources are retained.
    index=0
    previousClip=null
    availableGraph?.resetAll()
  }
  function resize() {`);
  one('    return [scenery.createView(), reflection.createView()]',
      '    worldLayer?.resize(canvas.width,canvas.height)\n    return [scenery.createView(), reflection.createView()]');
  one('device, buffer, pipeline, texture, resize, draw,','device: sceneDevice, adapterInfo: adapter.info, gpuSamples, colorFormat:format, buffer, pipeline, texture, resize, draw, installWorldLayer, setWorldGraph, setWorldVisual,');
  one('resetHistory() { previousClip = null }','resetHistory() { previousClip = null; activeGraph?.cut() }');
  return source;
}
