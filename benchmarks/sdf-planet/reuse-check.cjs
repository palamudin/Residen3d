// Start run.mjs first. Run with Playwright and Chrome installed.
// node benchmarks/sdf-planet/reuse-check.cjs [new-output.json]
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium}=require('playwright')

async function compare(){
  const {createRenderer}=await import('./gpu.mjs')
  const {tour,SHOTS}=await import('./camera.mjs')
  const {runSurvey}=await import('./bench.mjs')
  const settings={width:1920,height:1080,quality:2,fast:true,seed:17,detail:9,
    rocks:true,shadows:true,snow:510,debug:0}
  const {width,height}=settings
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  document.body.replaceChildren(canvas)
  let error
  const renderer=await createRenderer(canvas,e=>{error=e})
  const stats=()=>({...renderer.cacheStats()})
  const pose=(time,overrides={})=>({...settings,reuse:true,time,camera:tour(time),frame:0,...overrides})
  function draw(params){
    if(error)throw error
    renderer.draw(params)
  }

  // Drain each isolated draw. The cold timestamp brackets both generation
  // and rendering. These samples never enter the 360-view route summaries.
  async function single(){
    let gpuMs=null
    const before=stats(),start=performance.now()
    draw({...pose(0),onTiming:(ms,id)=>{if(id===0&&Number.isFinite(ms)&&ms>=0)gpuMs=ms}})
    await renderer.drain()
    if(error)throw error
    return {gpuMs,wallMs:performance.now()-start,before,after:stats()}
  }

  const ctx=new OffscreenCanvas(width,height).getContext('2d',{willReadFrequently:true})
  async function pixels(params){
    draw(params)
    const img=await createImageBitmap(await renderer.capture())
    ctx.drawImage(img,0,0)
    img.close()
    return ctx.getImageData(0,0,width,height).data
  }
  function difference(a,b){
    let sum=0,changed=0,pixelsOver16=0,maximum=0
    for(let i=0;i<a.length;i+=4){
      const r=Math.abs(a[i]-b[i]),g=Math.abs(a[i+1]-b[i+1]),bDiff=Math.abs(a[i+2]-b[i+2])
      const delta=Math.max(r,g,bDiff)
      maximum=Math.max(maximum,delta)
      sum+=r+g+bDiff
      if(delta)changed++
      if(delta>16)pixelsOver16++
    }
    return {meanAbsoluteChannelError:sum/(width*height*3),maximum,changed,pixelsOver16}
  }

  try{
    if(renderer.adapter.isFallbackAdapter)throw Error('Hardware WebGPU required for this comparison')
    renderer.resetCache()
    const cold=await single(),warm=await single()
    const runs=[]
    for(const reuse of [false,true,true,false]){
      let before
      const pinned={...settings,reuse}
      const report=await runSurvey({renderer,settings:pinned,frames:360,warmup:24,
        drawFrame(params){
          draw({...pinned,...params})
          if(params.frame===-1)before=stats()
        }})
      runs.push({...report,before,after:stats()})
    }

    // All image readbacks come after the last timed run.
    const shots=[]
    for(const {name,time} of [...SHOTS,{name:'Arch approach',time:4.5},{name:'Arch close',time:7.4},
      {name:'Climb transition',time:11.66},{name:'Valley return',time:41}]){
      const off=await pixels(pose(time,{reuse:false}))
      const on=await pixels(pose(time))
      shots.push({name,time,...difference(off,on)})
    }

    // Compare the first frame after each change with a forced rebuild
    // at the exact same pose, leaving that new cache live for the next change.
    draw(pose(24))
    const changes=[]
    for(const [name,options] of [['Orbit to valley',{}],['New seed',{seed:23}],['Restore seed',{}],
                                ['Lower detail',{detail:4}],['Restore detail',{}]]){
      const params=pose(0,options),before=stats()
      const current=await pixels(params),after=stats()
      renderer.resetCache()
      const fresh=await pixels(params)
      changes.push({name,seed:params.seed,detail:params.detail,before,after,rebuilt:stats(),
        ...difference(current,fresh)})
    }
    await renderer.drain()
    if(error)throw error
    return {kind:'resident3d-sdf-reuse/1',cold,warm,runs,shots,changes}
  }finally{renderer.dispose()}
}

function verify({cold,warm,runs,changes}){
  assert.ok(cold.after.builds>cold.before.builds&&cold.after.bytes>0,'Missing cold cache build')
  assert.equal(warm.after.builds,warm.before.builds)
  assert.equal(warm.after.bytes,16*1024*1024)
  assert.ok(warm.after.hits>warm.before.hits,'Missing warm cache hit')
  const times=runs[0].samples.map(row=>row[0])
  assert.equal(times.length,360)
  for(const {settings,samples,gpu,before,after} of runs){
    assert.deepEqual(samples.map(row=>row[0]),times)
    assert.equal(gpu.count,samples.filter(row=>Number.isFinite(row[2])).length)
    assert.equal(after.builds,before.builds,'A rebuild entered the measured window')
    assert.equal(settings.reuse&&after.hits-before.hits>=360,false,'Out-of-range poses should bypass the map')
    assert.equal(after.hits>before.hits,settings.reuse)
  }
  for(const {name,before,after,rebuilt,changed} of changes){
    assert.equal(changed,0,name+' differs from a fresh build')
    assert.equal(after.builds>before.builds,name!=='Orbit to valley',name)
    assert.ok(rebuilt.builds>after.builds,'Reset failed to regenerate the cache')
  }
  // Drop a pose from both averages if any of its four timestamps is absent.
  let poses=0,off=0,on=0
  for(let i=0;i<times.length;i++){
    const ms=runs.map(r=>r.samples[i][2])
    if(!ms.every(Number.isFinite))continue
    poses++
    off+=(ms[0]+ms[3])/2
    on+=(ms[1]+ms[2])/2
  }
  return {poses,offMs:poses?off/poses:null,onMs:poses?on/poses:null,
    savedPercent:off>0?100*(1-on/off):null}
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
    // Keep the loopback server's response headers without running the UI renderer.
    await page.route('**/main.mjs',route=>route.fulfill({contentType:'text/javascript',body:''}))
    await page.goto('http://127.0.0.1:'+port+'/')
    const data=await page.evaluate(compare)
    assert.deepEqual(errors,[])
    data.pairedGPU=verify(data)
    console.log('Cold and warm GPU ms',data.cold.gpuMs,data.warm.gpuMs,'cache bytes',data.cold.after.bytes)
    console.table(data.runs.map(({settings,gpu,cpu})=>({reuse:settings.reuse,coverage:gpu.coverage,
      gpuMean:gpu.mean,gpuP50:gpu.p50,gpuP95:gpu.p95,cpuP50:cpu.p50})))
    console.log('Matched GPU times',data.pairedGPU)
    console.table(data.shots)
    console.log('Fresh rebuild checks passed',data.changes.length)
    if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(data)+'\n',{flag:'wx'})
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
