// A strictly anchored source adapter. The original Ridge checkout is not
// modified. If its API moves, stop rather than silently changing quality.
export function transformRidgeGpu(source) {
  source=source.replace(/\r\n/g,'\n')
  function one(old,next) {
    if(source.split(old).length!==2)throw Error('Pinned Ridge GPU source anchor missing or ambiguous: '+old.slice(0,100));
    source=source.replace(old,()=>next);
  }
  one('export async function openGPU(canvas) {','export async function openGPU(canvas, {residentGraph, wantProof=false, timedFrames=0, worldDeviceLimits=null, worldHistory=null, afterOpaque=null, sceneLinear=false, presentLinear=null, worldIrradiance=null, worldOcean=null, worldSunSpec=null, worldContact=null, requireCore=false, heatFactory=null, heatCode=null, createLiveMeter=null, fetchAsset=null, launchStage=null}={}) {');
  one('  const device = await adapter.requestDevice()',`  const availableGraph=residentGraph
  let activeGraph=residentGraph
  let inFlight=0
  const canTimestamp=(timedFrames>0||createLiveMeter)&&adapter.features.has('timestamp-query')
  const fallback=adapter.info?.isFallbackAdapter===true||adapter.isFallbackAdapter===true
  const hasTimestamps = timedFrames>0 && canTimestamp
  let liveTimestamps=Boolean(createLiveMeter)&&canTimestamp&&!fallback
  if(worldDeviceLimits)for(const [name,min] of Object.entries(worldDeviceLimits)){
    if(adapter.limits[name]<min)throw Error('Full-size authored Mud requires '+name+' >= '+min+' bytes/slots. It was not reduced.')
  }
  if(requireCore&&!adapter.features.has('core-features-and-limits'))throw Error('The Three comparison requires a real core WebGPU device')
  const baseFeatures=requireCore?['core-features-and-limits']:[]
  const requiredFeatures=[...(hasTimestamps||liveTimestamps?['timestamp-query']:[]),...baseFeatures]
  const limits=worldDeviceLimits?{requiredLimits:worldDeviceLimits}:{}
  let device,timingFailure=null
  try{device=await adapter.requestDevice({...(requiredFeatures.length&&{requiredFeatures}),...limits})}
  catch(error){
    if(!liveTimestamps||hasTimestamps)throw error
    const retry=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'})
    if(!retry||retry.info?.isFallbackAdapter===true)throw error
    // Optional profiling must not block an otherwise playable scene.
    device=await retry.requestDevice({...(baseFeatures.length&&{requiredFeatures:baseFeatures}),...limits})
    liveTimestamps=false
    timingFailure='Device declined optional timestamp-query; GPU pass timings unavailable'
  }
  const liveMeter=createLiveMeter?.(device,{timestamps:liveTimestamps,
    reason:timingFailure??(fallback?'Fallback adapter; no live hardware timing':canTimestamp?null:'Adapter does not expose timestamp-query')})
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
  one("  const format = software ? 'rgba8unorm' : navigator.gpu.getPreferredCanvasFormat()", `  const format = software ? 'rgba8unorm' : navigator.gpu.getPreferredCanvasFormat()
  const sceneFormat=sceneLinear?'rgba16float':format
  if(sceneLinear&&!presentLinear)throw Error('Linear scene requires an explicit display transform')
`)
  one("const response = await fetch('./coast/' + file, { cache })",
    "const response = await (fetchAsset??fetch)('./coast/' + file, { cache })");
  one("const [wind, irradiance] = await Promise.all([texture('wind.png'),loadProbes(device)])",
    "const [wind, irradiance] = await Promise.all([texture('wind.png'),launchStage?launchStage('Ridge irradiance (coast/irradiance.bin)',()=>loadProbes(device)):loadProbes(device)])");
  one("  const reflectionPipeline = format === 'rgba8unorm' ? mipPipeline : makeMipPipeline(format)",
      "  const reflectionPipeline = sceneFormat === 'rgba8unorm' ? mipPipeline : makeMipPipeline(sceneFormat)")
  one(`        format,
        blend: label === 'sea'`, `        format:sceneFormat,
        blend: label === 'sea'`)
  one('  function group(layout, resources) {',`  let ocean=null
  if(worldOcean){
    try{ocean=await worldOcean.create(device,worldOcean.preset)}catch(e){device.destroy();throw e}
  }
  function group(layout, resources) {`)
  one('  const uniformLayout = device.createBindGroupLayout({\n    entries: [',`  const primaryLayout=[
      {binding:0,visibility:3,buffer:{type:'uniform'}},
      {binding:1,visibility:3,sampler:{}},
      {binding:2,visibility:3,texture:{}},
      {binding:3,visibility:GPUShaderStage.VERTEX,texture:{viewDimension:'3d'}},
      {binding:4,visibility:GPUShaderStage.VERTEX,buffer:{type:'read-only-storage'}}
  ]
  const casterLayout=worldSunSpec?device.createBindGroupLayout({entries:primaryLayout}):null
  const uniformLayout = device.createBindGroupLayout({
    entries: [`)
  one(`      { binding: 4, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }`,
      `      { binding: 4, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      ...(worldIrradiance?[{binding:5,visibility:3,buffer:{type:'uniform'}},{binding:6,visibility:3,texture:{viewDimension:'2d-array'}}]:[]),
      ...(ocean?[{binding:7,visibility:2,buffer:{type:'uniform'}},...[8,9,10,11].map(binding=>
        ({binding,visibility:2,buffer:{type:'read-only-storage'}}))]:[]),
      ...(worldSunSpec?[{binding:12,visibility:2,texture:{sampleType:'depth',viewDimension:'2d-array'}},
        {binding:13,visibility:2,sampler:{type:'comparison'}},
        {binding:14,visibility:2,buffer:{type:'uniform'}}]:[])
`)
  one('  const common = group(uniformLayout, [{ buffer: frame }, sampler, wind, ...lighting])',`  let worldLighting=null
  if(worldIrradiance){
    const irradiance=device.createTexture({label:'World-space two-bounce irradiance',size:[worldIrradiance.side,worldIrradiance.side,2],format:'rgba16float',
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.STORAGE_BINDING})
    const params=device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    worldLighting={params,volume:irradiance.createView({dimension:'2d-array'})}
  }
  const worldLightBindings=worldLighting?[{buffer:worldLighting.params},worldLighting.volume]:[]
  let worldSun=null
  if(worldSunSpec){
    const size=worldSunSpec.resolution,layers=worldSunSpec.layers
    const texture=device.createTexture({label:'World sun shadow array',format:'depth32float',size:[size,size,layers],
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT})
    const comparison=device.createSampler({compare:'less-equal',minFilter:'linear',magFilter:'linear'})
    const config=device.createBuffer({size:160,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const allocate=()=>device.createBuffer({size:160,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const frames=Array.from({length:layers},allocate),grassFrame=allocate()
    const bind=data=>group(casterLayout,[{buffer:data},sampler,wind,...lighting])
    const view=frames.map((_,i)=>texture.createView({dimension:'2d',baseArrayLayer:i,arrayLayerCount:1}))
    worldSun={texture,config,frames,grassFrame,caster:frames.map(bind),grassCaster:bind(grassFrame),view,
      bindings:[{binding:12,resource:texture.createView({dimension:'2d-array'})},
      {binding:13,resource:comparison},{binding:14,resource:{buffer:config}}]}
  }
  function sceneGroup(data,layout,resources){
    const bindings=resources.map((resource,binding)=>({binding,resource}))
    return device.createBindGroup({layout,entries:bindings.concat(worldSun?.bindings??[])})
  }
  const waterBindings=ocean?[{buffer:ocean.params},{buffer:ocean.surface},...ocean.foam.map(buffer=>({buffer})),{buffer:ocean.caustics}]:[]
  const common = sceneGroup(frame,uniformLayout, [{ buffer: frame }, sampler, wind, ...lighting, ...worldLightBindings, ...waterBindings])`)
  one('  const mirrored = group(uniformLayout, [{ buffer: reflectedFrame }, sampler, wind, ...lighting])',
      '  const mirrored = sceneGroup(reflectedFrame,uniformLayout, [{ buffer: reflectedFrame }, sampler, wind, ...lighting, ...worldLightBindings, ...waterBindings])')
  one("code: shared + '\\n' + source", "code: shared + '\\n' + (worldIrradiance ? worldIrradiance.source + '\\n' : '') + (worldOcean ? worldOcean.shader + '\\n' : '') + (worldSunSpec ? worldSunSpec.source + '\\n' : '') + (worldContact&&label!=='weather' ? worldContact + '\\n' : '') + source")
  // New colour sources may expose other entry points for a depth-only
  // pipeline. Bind the intended shared native colour stages explicitly.
  one('      vertex: { module, buffers }, primitive: { topology },\n      fragment: { module, targets: [{',
      "      vertex: { module, entryPoint: 'vertex', buffers }, primitive: { topology },\n      fragment: { module, entryPoint: 'pixel', targets: [{")
  one("      }] },\n      depthStencil: { format: 'depth24plus'",`      },...(worldContact&&label!=='weather'?[{format:'rgba8unorm'}]:[])] },
      depthStencil: { format: 'depth24plus'`)
  one("          texture: label === 'weather' && binding === 0",`          texture: label === 'weather' && (binding === 0 || (worldContact&&binding===maps-1))`)
  one("viewDimension: label === 'forest' && binding === 2 ? '3d' : '2d'",
    "viewDimension: (label === 'forest' && binding === 2 || label === 'author depth atlas' && binding === 4) ? '3d' : label === 'ridge-land' && binding<2 ? '2d-array' : '2d'")
  one('  let color, depth, scenery, output,', '  let color, depth, scenery, contactAmounts, reflectedAmounts, output,')
  one('    for (const target of [color, depth, scenery, output,', '    for (const target of [color, depth, scenery, contactAmounts, reflectedAmounts, output,')
  one("    const small = size.map(n => Math.ceil(n/2))",`    const small = size.map(n => Math.ceil(n/2))
    if(worldContact){
      contactAmounts=device.createTexture({label:'MSAA opaque ambient fraction',format:'rgba8unorm',size,sampleCount:4,
        usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING})
      reflectedAmounts=attachment('rgba8unorm',small)
    }`)
  one("loadOp: 'clear', storeOp: resolveTarget ? 'discard' : 'store', clearValue: [0, 0, 0, 0] }],",
      `loadOp: 'clear', storeOp: resolveTarget ? 'discard' : 'store', clearValue: [0, 0, 0, 0] },
          ...(worldContact&&(reflect||target===scenery)?[{view:(reflect?reflectedAmounts:contactAmounts).createView(),
            loadOp:'clear',storeOp:reflect?'discard':'store',clearValue:[0,0,0,0]}]:[])],`)
  one('    color = attachment(format)', '    color = attachment(sceneFormat)')
  one('    current = renderTarget(format)', '    current = renderTarget(sceneFormat)')
  one('      size, format, sampleCount: 4,', '      size, format:sceneFormat, sampleCount: 4,')
  one('    reflectedColor = attachment(format, small)', '    reflectedColor = attachment(sceneFormat, small)')
  one('      size: small, format, mipLevelCount:', '      size: small, format:sceneFormat, mipLevelCount:')
  one("if (!software) context.configure({ device, format, alphaMode: 'opaque' })",
      "if (!software) context.configure({ device, format, alphaMode: 'opaque', ...(wantProof && {usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC}) })");
  one('async function draw(data, landscape, weather) {','async function draw(data, landscape, weather, {proof=false,workload=false,timed=false,worldTick,worldProgress,worldSignal,interactive=false,cpuStarted=0,perf=null,reportSubmit=false,reflectionLandscape=landscape,afterPresent=null}={}) {');
  one('  async function pipeline(label, source, attributes, maps, topology',`  function textureData(label, width, height, data, mipChain=null) {
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||data.byteLength!==width*height*4)
      throw Error('Malformed authored texture '+label)
    const mipLevelCount=1+Math.floor(Math.log2(Math.max(width,height)))
    if(mipChain&&mipChain.length!==mipLevelCount)throw Error('Incomplete authored mip chain for '+label)
    const texture=device.createTexture({label,size:[width,height],mipLevelCount,format:'rgba8unorm',
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT})
    if(mipChain)for(const [m,entry] of mipChain.entries()){
      const w=Math.max(1,width>>m),h=Math.max(1,height>>m)
      if(entry.width!==w||entry.height!==h||entry.data.byteLength!==4*w*h)throw Error('Wrong authored mip for '+label)
      device.queue.writeTexture({texture,mipLevel:m},entry.data,{bytesPerRow:4*w},[w,h])
    }else{
      device.queue.writeTexture({texture},data,{bytesPerRow:width*4},[width,height])
      const encoder=device.createCommandEncoder()
      mipmaps(encoder,texture,mipPipeline)
      device.queue.submit([encoder.finish()])
    }
    return {view:texture.createView(),texture}
  }
  async function pipeline(label, source, attributes, maps, topology`)
  one('  const previous = device.createBuffer({',`  async function depthPipeline(label,source,attributes,maps,entry,topology='triangle-list'){
    if(!casterLayout)throw Error('Depth pass not in this profile')
    const module=device.createShaderModule({label,code:shared+'\\n'+source})
    for(const message of (await module.getCompilationInfo()).messages)
      if(message.type==='error')throw Error(label+' line '+message.lineNum+' '+message.message)
    const textureLayout=device.createBindGroupLayout({entries:Array.from({length:maps},(_,binding)=>
      ({binding,visibility:2,texture:{viewDimension:'2d'}}))})
    let location=0
    const buffers=attributes.map(([stepMode,...sizes])=>{
      let offset=0
      const v=sizes.map(size=>{
        const a={shaderLocation:location++,offset,format:'float32x'+size};offset+=size*4;return a
      })
      return {stepMode,arrayStride:offset,attributes:v}
    })
    const program=await device.createRenderPipelineAsync({label,
      layout:device.createPipelineLayout({bindGroupLayouts:[casterLayout,textureLayout]}),
      vertex:{module,buffers},primitive:{topology},
      ...(entry&&{fragment:{module,entryPoint:entry,targets:[]}}),
      depthStencil:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less-equal'}})
    return {program,bind:views=>group(textureLayout,views),bindingen:maps===0?group(textureLayout,[]):null}
  }
  const previous = device.createBuffer({`)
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
  one('  const temporalLayout = device.createBindGroupLayout({', `  const heat=heatFactory?await heatFactory({device,format,shared,uniformLayout}):null
  if(Boolean(heat)!==Boolean(heatCode)||heat&&!sceneLinear)throw Error('Thermal overlay needs a shared linear scene')
  const temporalLayout = device.createBindGroupLayout({`)
  one("{ binding: 3, visibility: 2, buffer: { type: 'uniform' } }\n    ]", "{ binding: 3, visibility: 2, buffer: { type: 'uniform' } },\n      ...(worldDeviceLimits?[{ binding: 4, visibility: 2, buffer: { type: 'read-only-storage' } }]:[]),\n      ...(heat?[{binding:5,visibility:2,buffer:{type:'uniform'}},{binding:6,visibility:2,texture:{viewDimension:'3d'}}]:[])\n    ]");
  one("label: 'Temporal AA', code: shared+'\\n'+temporal", "label: 'Temporal AA', code: shared+'\\n'+(presentLinear?presentLinear(worldHistory?worldHistory(temporal):temporal,heatCode):worldHistory?worldHistory(temporal):temporal)");
  one('  function group(layout, resources) {',`  function bufferParts(parts,usage=GPUBufferUsage.VERTEX){
    const size=parts.reduce((n,v)=>n+v.byteLength,0)
    if(!size||size%4||parts.some(p=>!(p instanceof Float32Array)))throw Error('Invalid streamed vertex spans')
    const packed=device.createBuffer({size,usage,mappedAtCreation:true})
    const out=new Float32Array(packed.getMappedRange())
    let cursor=0
    for(const part of parts){out.set(part,cursor);cursor+=part.length}
    mark(packed,out)
    packed.unmap()
    return packed
  }
  function group(layout, resources) {`)
  one('    result.unmap()\n    return result',`    result.unmap()
    mark(result,data)
    return result`)
  one('    device.queue.writeBuffer(frame, 0, data)',`    const trace=proof||workload ? [] : null
    if(interactive&&(trace||timed||worldLayer))throw Error('Interactive queue is separate from instrumented and showcase rendering')
    if(trace&&!wantProof)throw Error('Proof capture requires explicit opt-in')
    if(worldLayer&&(timed||trace))throw Error('Experimental world stage is not qualified for proof/timing')
    if(worldLayer){
      const advance=()=>worldLayer.advance(data[35],worldTick,data,worldProgress,worldSignal)
      if(perf)await perf.wait('Ridge world solver elapsed',advance);else await advance()
    }
    const queueDepth=software?null:inFlight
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
  one('    device.queue.writeBuffer(frame, 0, data)\n    const encoder = device.createCommandEncoder()', '    device.queue.writeBuffer(frame, 0, data)\n    let encoder = device.createCommandEncoder()')
  one('    function layer(drawList, target, resolveTarget, targetDepth, reflect = false) {\n      const pass = encoder.beginRenderPass({',
      `    function layer(drawList, target, resolveTarget, targetDepth, reflect = false) {
      if(target===scenery&&externalOpaque){
        device.queue.submit([encoder.finish()])
        const work=externalOpaque(drawList)
        trace?.push(['three-opaque',work.calls,work.objects])
        encoder=device.createCommandEncoder()
        return
      }
      const pass = observe(encoder.beginRenderPass({
        label:reflect?'Reflection opaque (terrain + vegetation)':target===scenery?'View opaque (terrain + vegetation)':'Sky + sea color (shared)',
        ...(stamp&&reflect ? {timestampWrites:{querySet:queries,beginningOfPassWriteIndex:0}} : {}),`)
  one('      })\n      pass.setBindGroup(0, reflect ? mirrored : common)',
      `      }),reflect?'reflection':target===scenery?'opaque':'weather-sea')
      pass.setBindGroup(0, reflect ? mirrored : common)`)
  one('function mipmaps(encoder, map, pipeline) {','function mipmaps(encoder, map, pipeline, start=1, end=map.mipLevelCount, trace=null, passLabel=null) {');
  one('for (let i = 1; i < map.mipLevelCount; i++) {','for (let i = start; i < end; i++) {');
  one("colorAttachments: [{ view: level(i), loadOp: 'clear', storeOp: 'store' }]",
    "label:passLabel??'Texture mip generation', colorAttachments: [{ view: level(i), loadOp: 'clear', storeOp: 'store' }]");
  one('      pass.setPipeline(pipeline)\n      pass.setBindGroup(0, group(pipeline.getBindGroupLayout(0), [level(i-1), sampler]))',
      `      trace?.push(['reflection-mip',i-1,i,3])
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, group(pipeline.getBindGroupLayout(0), [level(i-1), sampler]))`);
  one('mipmaps(encoder, reflection, reflectionPipeline)',"mipmaps(encoder, reflection, reflectionPipeline,1,reflection.mipLevelCount,trace,'Reflection mip chain')")
  one('    const reflected = data.slice()',`    let reflectedData,previousData,worldView
    function compositeWorld(){
      if(worldLayer)worldView=worldLayer.encode({encoder,frame,color:current.createView(),depth:sceneDepth.createView()})
    }
    if (!activeGraph) {
    const reflected = data.slice()`)
  one('    layer(weather, color, current.createView(), sceneDepth)', '    afterOpaque?.(encoder)\n    layer(weather, color, current.createView(), sceneDepth)\n    compositeWorld()');
  one('    previousClip = data.slice(0,16)',`    previousClip = data.slice(0,16)
    reflectedData=reflected
    previousData=reprojection`)
  one('    const display = output ?? context.getCurrentTexture()',`    }
    const display = output ?? context.getCurrentTexture()
    function resolveFrame(read,write) {`);
  one('    const pass = encoder.beginRenderPass({\n      colorAttachments: [display,history[index]].map(texture => ({',`    const pass = observe(encoder.beginRenderPass({
      label:'Temporal resolve + grade',
      ...(stamp ? {timestampWrites:{querySet:queries,endOfPassWriteIndex:1}} : {}),
      colorAttachments: [display,history[write]].map(texture => ({`)
  one('    })\n    pass.setPipeline(resolve)',`    }),['temporal',read,write])
    pass.setPipeline(resolve)`)
  one('history[1-index].createView()','history[read].createView()');
  one('sceneDepth.createView(), { buffer: previous }','sceneDepth.createView(), { buffer: previous }, ...(worldDeviceLimits?[{ buffer: worldLayer.surfaceDepth }]:[]), ...(heat?[...(!worldDeviceLimits?[null]:[]),{buffer:heat.visual},heat.volume]:[])');
  one('      current.createView(), history[read].createView()', '      worldView ?? current.createView(), history[read].createView()');
  one('    index = 1-index\n    if (software) {',`    }
    if (activeGraph) {
      const count=activeGraph.schedule(data, reflection.mipLevelCount,!!worldLayer)
      device.queue.writeBuffer(reflectedFrame,0,activeGraph.reflected)
      device.queue.writeBuffer(previous,0,activeGraph.previous)
      reflectedData=activeGraph.reflected
      previousData=activeGraph.previous
      const stream=activeGraph.stream
      for(let p=0; p<count*3; p+=3){
        const a=stream[p+1], b=stream[p+2]
        switch(stream[p]){
          case 1: layer(landscape,reflectedColor,reflection.createView({mipLevelCount:1}),reflectedDepth,true);break
          case 2: mipmaps(encoder,reflection,reflectionPipeline,b,b+1,trace,'Reflection mip chain');break
          case 3: layer(landscape,scenery,undefined,depth);afterOpaque?.(encoder);break
          case 4: layer(weather,color,current.createView(),sceneDepth);break
          case 6: compositeWorld();break
          case 5: resolveFrame(a,b);break
          default: throw Error('Unknown Residen3d frame-graph operation')
        }
      }
    } else {
      resolveFrame(1-index,index)
      index=1-index
    }
    heat?.encode(encoder,display,sceneDepth,common)
    afterPresent?.({encoder,display,sceneDepth})
    if(stamp)encoder.resolveQuerySet(queries,0,2,timeBuffer,256*timedCount++)
    const collect=async()=>({
      trace:await Promise.all(trace.map(async row=>!Array.isArray(row)?row:Promise.all(row.map(async item=>Array.isArray(item)?[item[0],await item[1]]:item)))),
      uniforms:[data,reflectedData,previousData].map(a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength).slice())
    })
    if (software || proof) {`);
  one('encoder.copyTextureToBuffer({ texture: output },','encoder.copyTextureToBuffer({ texture: display },');
  one('    device.queue.submit([encoder.finish()])\n    return device.queue.onSubmittedWorkDone()',
    '    device.queue.submit([encoder.finish()])\n    const submitAt=(reportSubmit||perf)?performance.now():null\n    return device.queue.onSubmittedWorkDone()');
  one('      await readback.mapAsync(GPUMapMode.READ)','      const softwareSubmitAt=(reportSubmit||perf)?performance.now():null\n      await readback.mapAsync(GPUMapMode.READ)');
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
      return trace ? collect() : (reportSubmit||perf)?{submitted:true,submitAt:softwareSubmitAt,queueDepth,cpuEncodeMs:null}:undefined`);
  one('    return device.queue.onSubmittedWorkDone()',
`    const done=device.queue.onSubmittedWorkDone()
    if(interactive){
      inFlight++
      const settled=()=>{inFlight--}
      done.then(settled,settled)
      return {submitted:true,submitAt,queueDepth,cpuEncodeMs:performance.now()-cpuStarted,gpuMs:null}
    }
    return trace ? done.then(collect) : (reportSubmit||perf)?done.then(()=>({submitted:true,submitAt,queueDepth})):done`);
  one('    previousClip = null\n    current','    previousClip = null\n    activeGraph?.resetOnResize()\n    current');
  one('  function resize() {', `  let worldLayer=null,externalOpaque=null
  function installExternalOpaque(draw){
    if(externalOpaque||worldLayer||activeGraph||timedFrames)throw Error('Three opaque ownership cannot be relabelled or mixed into a measured native lane')
    externalOpaque=draw
  }
  function installWorldLayer(layer){
    if(worldLayer||timedFrames||wantProof)throw Error('World layer needs an unmeasured fresh Ridge view')
    worldLayer=layer
    layer.resize(canvas.width,canvas.height)
  }
  function setWorldGraph(mode) {
    if(!worldLayer)throw Error('Expected installed world effect stage')
    setRenderLane(mode)
  }
  function setRenderLane(mode) {
    if(externalOpaque||wantProof||timedFrames||(mode!=='stock'&&mode!=='resident')||(mode==='resident'&&!availableGraph))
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
  one('  function group(layout, resources) {\n    return device.createBindGroup({\n      layout, entries: resources.map((resource, binding) => ({ binding, resource }))\n    })\n  }',`  const opaquePrograms=new WeakMap(),opaqueGroups=new WeakMap()
  function group(layout,resources){
    const group=device.createBindGroup({layout,entries:resources.map((resource,binding)=>({binding,resource})).filter(entry=>entry.resource!=null)})
    opaqueGroups.set(group,{layout,group})
    return group
  }`)
  one('    return device.createBindGroup({layout,entries:bindings.concat(worldSun?.bindings??[])})',`    const group=device.createBindGroup({layout,entries:bindings.concat(worldSun?.bindings??[])})
    opaqueGroups.set(group,{layout,group})
    return group`)
  one("    const module = device.createShaderModule({ label, code: shared + '\\n' + (worldIrradiance ? worldIrradiance.source + '\\n' : '') + (worldOcean ? worldOcean.shader + '\\n' : '') + (worldSunSpec ? worldSunSpec.source + '\\n' : '') + (worldContact&&label!=='weather' ? worldContact + '\\n' : '') + source })",
      `    const exactCode=shared+'\\n'+(worldIrradiance?worldIrradiance.source+'\\n':'')+(worldOcean?worldOcean.shader+'\\n':'')+(worldSunSpec?worldSunSpec.source+'\\n':'')+(worldContact&&label!=='weather'?worldContact+'\\n':'')+source
    const module = device.createShaderModule({label,code:exactCode})`)
  one('    return { program, bind: views => group(textureLayout, views) }',`    opaquePrograms.set(program,{source:exactCode,name:label,attributes,topology})
    return { program, bind: views => group(textureLayout, views) }`)
  one('device, buffer, pipeline, texture, resize, draw,','device: sceneDevice, presentationFormat:format, adapterInfo: adapter.info, gpuSamples, liveMeter, inFlightDepth:()=>software?null:inFlight, buffer, bufferParts, pipeline, depthPipeline, texture, textureData, worldLighting, worldSun, ocean, heat, opaqueInfo:()=>({device,common:opaqueGroups.get(common),program:p=>opaquePrograms.get(p),group:g=>opaqueGroups.get(g),bufferHash:b=>bufferDigest?.get(b),targets:{color:scenery,ambient:contactAmounts,depth}}), ambientFractions:()=>contactAmounts?.createView(), resize, draw, installWorldLayer, installExternalOpaque, setWorldGraph, setRenderLane, residentActive:()=>!!activeGraph, interactiveSupported:!software, canPresentInteractive:()=>!software&&inFlight<2,');
  one('resetHistory() { previousClip = null }','resetHistory() { previousClip = null; activeGraph?.cut() }');
  // Resolution-owned bindings: re-use the exact same descriptors and views
  // until resize, but never cache a swapchain image or a dynamic world override.
  one('  let current, previousClip', `  let current, previousClip
  let attachmentViews=new WeakMap(),reflectionLevels=[],reflectionGroups=[],resolveGroups=[]
  const targetView=texture=>{
    let view=attachmentViews.get(texture)
    if(!view){view=texture.createView();attachmentViews.set(texture,view)}
    return view
  }`)
  one('    const size = [canvas.width, canvas.height]', `    attachmentViews=new WeakMap();reflectionTarget=null
    reflectionLevels=[];reflectionGroups=[];resolveGroups=[]
    const size = [canvas.width, canvas.height]`)
  one('    worldLayer?.resize(canvas.width,canvas.height)\n    return [scenery.createView(), reflection.createView()]',`    worldLayer?.resize(canvas.width,canvas.height)
    const mipLayout=reflectionPipeline.getBindGroupLayout(0)
    reflectionTarget=reflection
    reflectionLevels=Array.from({length:reflection.mipLevelCount},(_,baseMipLevel)=>
      reflection.createView({baseMipLevel,mipLevelCount:1}))
    reflectionGroups=reflectionLevels.slice(0,-1).map(view=>group(mipLayout,[view,sampler]))
    return [targetView(scenery),targetView(reflection)]`)
  one('  function mipmaps(encoder, map, pipeline, start=1, end=map.mipLevelCount, trace=null, passLabel=null) {',
    '  let reflectionTarget=null\n  function mipmaps(encoder, map, pipeline, start=1, end=map.mipLevelCount, trace=null, passLabel=null) {')
  one('    const level = baseMipLevel => map.createView({ baseMipLevel, mipLevelCount: 1 })',
    '    const residentReflection=map===reflectionTarget\n    const level=baseMipLevel=>residentReflection?reflectionLevels[baseMipLevel]:map.createView({baseMipLevel,mipLevelCount:1})')
  one('pass.setBindGroup(0, group(pipeline.getBindGroupLayout(0), [level(i-1), sampler]))',
    'pass.setBindGroup(0, residentReflection?reflectionGroups[i-1]:group(pipeline.getBindGroupLayout(0),[level(i-1),sampler]))')
  one('layer(landscape, reflectedColor, reflection.createView({ mipLevelCount: 1 }), reflectedDepth, true)',
    'layer(reflectionLandscape,reflectedColor,reflectionLevels[0],reflectedDepth,true)')
  one('layer(landscape,reflectedColor,reflection.createView({mipLevelCount:1}),reflectedDepth,true)',
    'layer(reflectionLandscape,reflectedColor,reflectionLevels[0],reflectedDepth,true)')
  one('view: target.createView(), resolveTarget','view: targetView(target), resolveTarget')
  one('view: targetDepth.createView(),','view: targetView(targetDepth),')
  one('(reflect?reflectedAmounts:contactAmounts).createView()','targetView(reflect?reflectedAmounts:contactAmounts)')
  one('    layer(weather, color, current.createView(), sceneDepth)\n    compositeWorld()',
    '    layer(weather,color,targetView(current),sceneDepth)\n    compositeWorld()')
  one('layer(weather,color,current.createView(),sceneDepth);break','layer(weather,color,targetView(current),sceneDepth);break')
  one("        view: texture.createView(), loadOp: 'clear', storeOp: 'store'",
    "        view: texture===display&&!output?texture.createView():targetView(texture), loadOp: 'clear', storeOp: 'store'")
  one(`    pass.setBindGroup(1, group(temporalLayout, [
      worldView ?? current.createView(), history[read].createView(), sceneDepth.createView(), { buffer: previous }, ...(worldDeviceLimits?[{ buffer: worldLayer.surfaceDepth }]:[]), ...(heat?[...(!worldDeviceLimits?[null]:[]),{buffer:heat.visual},heat.volume]:[])
    ]))`,`    const makeResolveGroup=view=>group(temporalLayout,[
      view,targetView(history[read]),targetView(sceneDepth),{buffer:previous},
      ...(worldDeviceLimits?[{buffer:worldLayer.surfaceDepth}]:[]),
      ...(heat?[...(!worldDeviceLimits?[null]:[]),{buffer:heat.visual},heat.volume]:[])
    ])
    pass.setBindGroup(1,worldView||worldDeviceLimits?makeResolveGroup(worldView??targetView(current)):
      resolveGroups[read]??(resolveGroups[read]=makeResolveGroup(targetView(current))))`)
  return source;
}
