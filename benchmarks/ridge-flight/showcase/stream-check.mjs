// Run from benchmarks/ridge-flight after FFT setup, with Chrome + Playwright.
// Fixed poses stress the stream in every direction, independently of input DPI.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {parseArgs} from 'node:util'
import {createServer} from 'vite'
const {chromium}=createRequire(import.meta.url)('playwright')
const {values:options}=parseArgs({options:{reference:{type:'boolean'},flora:{type:'boolean'}}})
process.env.RESIDENT_SHOWCASE_FFT='1'
const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']})
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/favicon.ico',r=>r.fulfill({status:204}))
  await page.goto(new URL('licenses.txt',server.resolvedUrls.local[0]).href)
  const result=await page.evaluate(async({reference=false,flora=false})=>{
    const {createResidentGraph}=await import('/graph/bridge.mjs')
    const {createRegion}=await import('/showcase/region.mjs')
    const {expandedBackend}=await import('/showcase/native.mjs')
    const {settleCamera}=await import('/flight/preflight.mjs')
    const signal=new AbortController().signal
    const graph=await createResidentGraph(await (await fetch('/graph/graph.wasm')).arrayBuffer())
    const canvas=Object.assign(document.createElement('canvas'),{width:1920,height:1080})
    document.body.replaceChildren(canvas)
    const region=createRegion(undefined,'rocky')
    const b=await expandedBackend(canvas,{signal,region,site:'beach',residentGraph:graph,cloudPreset:0,
      flora,headroom:true,sharedSea:true,preflight:true,turnCache:true,trickle:!reference,
      performance120:true,cloudSDF:true,tileReuse:true,matter:'adaptive',liveGI:true})
    try{
      if(b.adapter.isFallbackAdapter!==false||!b.ocean||!b.stoneSDF)throw Error('Hardware WebGPU with FFT and shore stones required')
      // Move 756.8 metres east, then keep turning in place. Precompute only
      // the harness positions. The renderer receives one pose at a time.
      const poses=Array.from({length:1060},(_,i)=>{
        const x=2180+Math.min(i,880)*.86,z=region.shoreZ(x)+34
        const s=Math.sin(.08*i),c=Math.cos(.08*i),a=Math.sin(-.055),d=Math.cos(-.055)
        return [x,region.heightAt(x,z)+8,z,c*a,s*d,-s*a,c*d,53.13]
      })
      const first={pose:poses[0],clock:0,worldTick:0,preflight:true}
      await b.prepareFlight(first)
      const preflight=await settleCamera(b,first,signal)
      const opening=await b.prepareOpeningView(first)
      const cpu=[],terrain=[],frames=[]
      const perf={
        span(name,fn){
          if(name!=='Terrain paging and uploads')return fn()
          const t=performance.now(),value=fn()
          terrain.push(performance.now()-t)
          return value
        },
        wait(name,fn){return fn()}
      }
      let retries=0,last=null,compulsory=0,pending=0,swaps=0,stoneFrames=0
      for(let i=0;i<poses.length;){
        if(document.hidden||retries>5000)throw Error('Interrupted shoreline run')
        const stamp=await new Promise(requestAnimationFrame),begin=performance.now()
        const f=await b.frame(poses[i],i/120,{worldTick:i,interactive:true,frameStamp:stamp,perf})
        if(!f.submitted){
          if(!f.backpressure)throw Error('Unexpected frame rejection')
          retries++;continue
        }
        if(last!==null)frames.push(f.submitAt-last)
        last=f.submitAt;cpu.push(last-begin)
        compulsory+=f.stream.compulsoryBuilds
        if(f.stream.pending)pending++
        swaps+=f.stream.upgrades
        if(f.stoneInstances>0)stoneFrames++
        i++
      }
      function distribution(values){
        values.sort((a,b)=>a-b)
        return {p50:values[Math.ceil(values.length*.5)-1],p99:values[Math.ceil(values.length*.99)-1],max:values.at(-1)}
      }
      return {reference,flora,adapter:b.adapter,preflight,resident:opening.resident,opening:opening.stream,
        submitted:cpu.length,retries,compulsory,pending,swaps,stoneFrames,stream:b.streamStats(),
        cpuMs:distribution(cpu),terrainMs:distribution(terrain),submitMs:distribution(frames)}
    }finally{b.dispose();canvas.remove()}
  },options)
  console.log(JSON.stringify({browser:browser.version(),...result},null,2))
  assert.deepEqual(errors,[])
  assert.equal(result.submitted,1060)
  assert.equal(result.preflight.stable,2)
  assert.equal(result.resident.pages,1600)
  assert.ok(result.stoneFrames>0&&result.swaps>0)
  if(!options.reference){
    assert.equal(result.opening.pending,0)
    assert.equal(result.pending,0)
    assert.equal(result.compulsory,0)
    assert.equal(result.stream.terrain.delayed,0)
    assert.equal(result.stream.stones.misses,0)
    if(options.flora){
      assert.equal(result.stream.meadow.late,0)
      assert.equal(result.stream.plants.misses,0)
    }
  }
}finally{
  await browser?.close()
  await server.close()
}
