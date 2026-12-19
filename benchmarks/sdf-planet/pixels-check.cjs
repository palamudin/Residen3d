// Start run.mjs, then use Node with Playwright and hardware Chrome.
// node benchmarks/sdf-planet/pixels-check.cjs [new-output.json]
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium}=require('playwright')

async function compare(){
  const {createRenderer,usesCheckerboard,adaptiveAltitude}=await import('./gpu.mjs')
  const {tour,SHOTS}=await import('./camera.mjs')
  const {runSurvey}=await import('./bench.mjs')
  const settings={width:1920,height:1080,quality:2,fast:true,seed:17,detail:9,
    rocks:true,shadows:true,snow:510,debug:0,reuse:true}
  const {width,height}=settings
  const canvas=Object.assign(document.createElement('canvas'),{width,height})
  document.body.replaceChildren(canvas)
  const errors=[]
  const renderer=await createRenderer(canvas,e=>errors.push(e.message))
  const draw=params=>{
    if(errors.length)throw Error(errors[0])
    renderer.draw(params)
  }
  try{
    if(renderer.adapter.isFallbackAdapter||!renderer.timestamps)throw Error('Hardware WebGPU timestamps required')
    await renderer.preparePixels()
    const runs=[]
    for(const pixels of ['full','adaptive','adaptive','full']){
      const pinned={...settings,pixels}
      const report=await runSurvey({renderer,settings:pinned,drawFrame:params=>draw({...pinned,...params})})
      const active=report.samples.filter(([time])=>usesCheckerboard({...pinned,camera:tour(time)})).length
      if(active!==report.checkerFrames)throw Error('Unexpected path fallback')
      runs.push(report)
    }

    // All capture and analysis are outside the timed windows. Track
    // large local errors in addition to the average over the full image.
    const ctx=new OffscreenCanvas(width,height).getContext('2d',{willReadFrequently:true})
    const capture=async(time,pixels,overrides={})=>{
      draw({...settings,frame:0,time,camera:tour(time),pixels,...overrides})
      const bitmap=await createImageBitmap(await renderer.capture())
      ctx.drawImage(bitmap,0,0)
      bitmap.close()
      return ctx.getImageData(0,0,width,height).data
    }
    const shots=[]
    for(const time of [...new Set([...SHOTS.map(s=>s.time),4.5,7.4,11.6,12.1,14,16,20,22,28,30,32,34,36,38,39,40,41])].sort((a,b)=>a-b)){
      const a=await capture(time,'full')
      const b=await capture(time,'adaptive')
      const active=!!renderer.pixelStats()
      if(active!==usesCheckerboard({camera:tour(time),debug:0,pixels:'adaptive'}))throw Error('Wrong capture path')
      const mask=active?await capture(time,'adaptive',{debug:5}):null
      let sum=0,changed=0,maximum=0,pixelsOver16=0,guideMax=0,retraceMax=0
      const classes={guide:0,sky:0,reuse:0,trace:0}
      for(let i=0;i<a.length;i+=4){
        const r=Math.abs(a[i]-b[i]),g=Math.abs(a[i+1]-b[i+1]),blue=Math.abs(a[i+2]-b[i+2])
        const d=Math.max(r,g,blue)
        maximum=Math.max(maximum,d)
        sum+=r+g+blue
        if(d)changed++
        if(d>16)pixelsOver16++
        if(!mask)continue
        const red=mask[i]
        if(red<25){classes.guide++;guideMax=Math.max(guideMax,d)}
        else if(red<50)classes.reuse++
        else if(red<90)classes.sky++
        else{classes.trace++;retraceMax=Math.max(retraceMax,d)}
      }
      shots.push({time,active,changed,maximum,pixelsOver16,meanAbsoluteChannelError:sum/(width*height*3),
        ...(active?{classes,guideMax,retraceMax}:{})})
    }
    // A shuffled replay must not consume results from the preceding frame.
    const repeat=[]
    for(const [time,opts] of [[0,{}],[24,{}],[7.4,{reuse:false,shadows:false}],[12,{quality:1}]]){
      const a=await capture(time,'checker',opts)
      await capture(18,'checker',{seed:23})
      const b=await capture(time,'checker',opts)
      if(!a.every((v,i)=>v===b[i]))throw Error('Non-deterministic replay at '+time)
      repeat.push(time)
    }
    await renderer.drain()
    if(errors.length)throw Error(errors[0])
    return {kind:'residen3d-pixel-work/1',adaptiveAltitude,runs,shots,repeat}
  }finally{renderer.dispose()}
}

function verify({runs,shots}){
  const times=runs[0].samples.map(row=>row[0])
  assert.equal(times.length,360)
  for(const {settings,samples,gpu,checkerFrames,mapBuilds} of runs){
    assert.deepEqual(samples.map(row=>row[0]),times)
    assert.equal(gpu.count,samples.filter(row=>Number.isFinite(row[2])).length)
    assert.equal(mapBuilds,0)
    assert.equal(checkerFrames>0,settings.pixels==='adaptive')
  }
  assert.equal(runs[1].checkerFrames,runs[2].checkerFrames)
  for(const shot of shots){
    if(!shot.active){assert.equal(shot.changed,0);continue}
    assert.equal(shot.classes.guide,1920*1080/2)
    assert.equal(Object.values(shot.classes).reduce((a,b)=>a+b,0),1920*1080)
  }
  function paired(start,end){
    let poses=0,full=0,adaptive=0
    for(let i=start;i<end;i++){
      const gpu=runs.map(r=>r.samples[i][2])
      if(!gpu.every(Number.isFinite))continue
      poses++
      full+=(gpu[0]+gpu[3])*.5
      adaptive+=(gpu[1]+gpu[2])*.5
    }
    if(!poses)throw Error('No common GPU timings')
    return {poses,fullMs:full/poses,adaptiveMs:adaptive/poses,savedPercent:100*(1-adaptive/full)}
  }
  const legs=runs[0].stations
  let start=0
  return {route:paired(0,times.length),stations:legs.map(({name,frames})=>{
    const values=paired(start,start+frames)
    start+=frames
    return {name,...values}
  })}
}

// Exercise the actual shader on inputs independent of the SDF scene.
// Every expected byte is verified, including odd borders and the last job.
async function validateQueue(){
  const {createPixelWork}=await import('../pixel-work/pipeline.mjs')
  const code=await (await fetch('../pixel-work/dispatch.wgsl')).text()
  const adapter=await navigator.gpu.requestAdapter()
  const device=await adapter.requestDevice()
  const errors=[]
  device.addEventListener('uncapturederror',e=>errors.push(e.error.message))
  try{
    const module=device.createShaderModule({code:code+`
      @group(0) @binding(0) var<uniform> frame:vec4u;
      @vertex fn vertex(@builtin(vertex_index) v:u32)->@builtin(position) vec4f{
        return vec4f(f32(v&1u)*4.-1.,f32(v&2u)*2.-1.,0.,1.);
      }
      fn pixelView()->PixelView{return PixelView(frame.xy,.001,false);}
      fn sampleSurface(pos:vec2f)->SurfaceSample{
        // Adjacent guides disagree either on ID, depth or colour.
        let stripe=(u32(pos.x)/2u)&1u;
        let id=select(select(1u,0u,frame.z==2u),1u+stripe,frame.z==0u);
        let depth=select(1.,1.+f32(stripe),frame.z==3u);
        let colour=vec3f(0.,1.,select(0.,f32(stripe),frame.z==4u));
        return SurfaceSample(colour,id,depth);
      }
      fn sampleSky(pos:vec2f)->vec3f{return vec3f(0.,0.,1.);}
      fn tracePixel(pos:vec2f)->vec3f{return vec3f(1.,0.,0.);}
    `})
    const uniform=device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const view=[{binding:0,resource:{buffer:uniform}}],scene={entries:view}
    const work=await createPixelWork(device,{module,format:'rgba8unorm',sky:view,view})
    let tested=0,largest=0,frames=0
    for(const [width,height] of [[1,1],[1,129],[257,1],[113,65],[128,64],[3840,2160]]){
      const size=[width,height],pitch=Math.ceil(width/64)*256
      const target=device.createTexture({size,format:'rgba8unorm',
        usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC})
      const buffer=device.createBuffer({size:pitch*height,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
      const path=work.select(width,height)
      for(const mode of width===3840?[0,1]:[0,1,2,3,4,1,0]){
        device.queue.writeBuffer(uniform,0,new Uint32Array([width,height,mode,0]))
        const encoder=device.createCommandEncoder()
        const {pipe,group}=path.encode(encoder,scene)
        const pass=encoder.beginRenderPass({colorAttachments:[{view:target.createView(),loadOp:'clear',storeOp:'store'}]})
        pass.setPipeline(pipe);pass.setBindGroup(0,group);pass.draw(3);pass.end()
        encoder.copyTextureToBuffer({texture:target},{buffer,bytesPerRow:pitch},size)
        device.queue.submit([encoder.finish()])
        await buffer.mapAsync(GPUMapMode.READ)
        const rgba=new Uint32Array(buffer.getMappedRange())
        let queued=0
        for(let y=0;y<height;y++)for(let x=0;x<width;x++){
          const guide=(x+y)%2===0
          const border=Math.min(x,y,width-1-x,height-1-y)
          const retry=!guide&&(mode===0||mode>=3||border<(mode===2?2:1))
          const expected=retry?0xff0000ff:!guide&&mode===2?0xffff0000:
            guide&&mode===4&&((x>>1)&1)?0xffffff00:0xff00ff00
          if(rgba[y*pitch/4+x]!==expected)throw Error('Wrong pixel at '+[x,y]+' in '+size+' mode '+mode)
          if(retry)queued++
        }
        tested+=width*height
        largest=Math.max(largest,queued)
        frames++
        buffer.unmap()
        if(errors.length)throw Error(errors[0])
      }
      target.destroy()
      buffer.destroy()
    }
    work.dispose()
    return {frames,tested,largest}
  }finally{device.destroy()}
}

async function main(){
  const port=Number(process.env.PLANET_PORT||8771)
  assert.ok(Number.isInteger(port)&&port>0&&port<=65535,'Invalid PLANET_PORT')
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']})
  try{
    const page=await browser.newPage({viewport:{width:1920,height:1080}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    await page.route('**/main.mjs',route=>route.fulfill({contentType:'text/javascript',body:''}))
    await page.goto('http://127.0.0.1:'+port+'/')
    const queue=await page.evaluate(validateQueue)
    assert.equal(queue.largest,3840*2160/2)
    console.log('GPU pixel queue',queue)
    const data=await page.evaluate(compare)
    assert.deepEqual(errors,[])
    data.queue=queue
    data.pairedGPU=verify(data)
    console.table(data.runs.map(({settings,gpu,checkerFrames})=>({pixels:settings.pixels,
      checkerFrames,count:gpu.count,mean:gpu.mean,p50:gpu.p50,p95:gpu.p95})))
    console.table([data.pairedGPU.route,...data.pairedGPU.stations])
    console.table(data.shots.filter(s=>s.active).map(({time,meanAbsoluteChannelError,pixelsOver16,maximum,guideMax,retraceMax})=>
      ({time,meanAbsoluteChannelError,pixelsOver16,maximum,guideMax,retraceMax})))
    if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(data)+'\n',{flag:'wx'})
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
