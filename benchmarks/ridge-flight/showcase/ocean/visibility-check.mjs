// From benchmarks/ridge-flight after run.mjs --showcase-fft --setup-only.
// Use Playwright with Chrome. Keep proof captures separate from pass timings.
import {createRequire} from 'node:module'
import {writeFileSync} from 'node:fs'
import {parseArgs} from 'node:util'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
const {chromium}=createRequire(import.meta.url)('playwright')
const {values}=parseArgs({options:{route:{type:'string',default:'rock,sea'},out:{type:'string'},
  flora:{type:'boolean',default:false},headroom:{type:'boolean',default:false}}})
const routes=values.route.split(',')
const settings={width:1920,height:1080,flora:values.flora,headroom:values.headroom,
  cloudPreset:1,matter:'adaptive',liveGI:true,site:'rock',warmup:16}

async function trial({settings,route,sharedSea,timing}){
  const {createResidentGraph}=await import('/graph/bridge.mjs')
  const {createRegion}=await import('/showcase/region.mjs')
  const {expandedBackend}=await import('/showcase/native.mjs')
  const {reviewSequence}=await import('/showcase/review-path.mjs')
  const {seaPass}=await import('/showcase/weather.mjs')
  const {createLiveGpuMeter}=await import('/flight/live-gpu-meter.mjs')
  const {width,height,flora,headroom,cloudPreset,matter,liveGI,site,warmup}=settings
  const graph=await createResidentGraph(await (await fetch('/graph/graph.wasm')).arrayBuffer())
  const canvas=Object.assign(document.createElement('canvas'),{width,height})
  document.body.replaceChildren(canvas)
  const ridge=route==='ridge'
  const options={residentGraph:graph,cloudPreset,flora,headroom,sharedSea,wantProof:!timing,
    createLiveMeter:timing?createLiveGpuMeter:null}
  const b=ridge?await (await import('/showcase/ridge.mjs')).ridgeShowcase(canvas,options):
    await expandedBackend(canvas,{...options,region:(window.region??=createRegion(undefined,'rocky')),site,matter,liveGI})
  try{
    if(b.adapter.isFallbackAdapter!==false||!b.ocean||b.sharedSea!==sharedSea)
      throw Error('Expected the selected FFT path on a hardware adapter')
    async function ridgeViews(){
      const {replayer}=await import('/flight/tape.mjs')
      const {RIDGE_DOMAIN,SIM_HZ}=await import('/flight/controller.mjs')
      const tape=await (await fetch('/flight/ridge-flight-controls.json')).json()
      const run=replayer(tape,b.heightAt,RIDGE_DOMAIN)
      return [0,2,14,30,52,68,92].map(seconds=>{
        const tick=seconds*SIM_HZ
        const pose=tick?run.advance(tick):run.pilot.pose()
        return {tick,pose,clock:run.pilot.environment.skyStart+seconds,capture:true}
      })
    }
    const sequence=ridge?await ridgeViews():reviewSequence(route,b.domain,b.heightAt).sequence
    const baseline=window.images??=new Map()
    const {vendor,architecture,device,description,isFallbackAdapter}=b.adapter
    const adapter={vendor,architecture,device,description,isFallbackAdapter}
    const row={route,sharedSea,adapter,seaBytes:b.seaBytes,views:sequence.length,captures:[],samples:[]}
    const rows=[]
    const draw=f=>b.frame(f.pose,f.clock,{worldTick:f.tick,settle:true,proof:!timing&&f.capture})
    if(timing)for(let i=0;i<warmup;i++)await draw(sequence[0])
    for(const f of sequence){
      if(ridge)await b.prepareFlight({pose:f.pose,worldTick:f.tick,clock:f.clock})
      if(timing)b.liveMeter.open(f.tick+1)
      const r=await draw(f)
      if(timing)rows.push(b.liveMeter.end())
      if(!(ridge?r.stream.authored:r.stream.ready)||!r.lighting.ready||r.water?.tick!==Math.floor(f.tick/2))
        throw Error('Scene or FFT tick incomplete at '+f.tick)
      if(timing||!f.capture)continue
      const bytes=r.pixels,triangles=r.stream.triangles
      if(bytes?.length!==width*height*4)throw Error('Missing 1080p capture')
      if(!sharedSea){baseline.set(f.tick,{bytes,triangles});continue}
      const old=baseline.get(f.tick)
      if(!old||old.triangles!==triangles)throw Error('Mismatched reference geometry')
      let changed=0,maximum=0
      for(let i=0;i<bytes.length;i+=4){
        let delta=0
        for(let k=0;k<4;k++)delta=Math.max(delta,Math.abs(bytes[i+k]-old.bytes[i+k]))
        if(delta)changed++
        maximum=Math.max(maximum,delta)
      }
      baseline.delete(f.tick)
      row.captures.push({tick:f.tick,triangles,changed,maximum})
    }
    if(timing){
      await b.liveMeter.drain(5000)
      const status=b.liveMeter.status()
      if(!status.timestamps)throw Error(status.reason)
      const valid=p=>p.status==='valid'||p.status==='quantized-zero'
      for(const {id,passes} of rows){
        const findPass=name=>{
          const entries=passes.filter(p=>p.name===name)
          if(entries.length!==1||!valid(entries[0]))throw Error('Missing or incomplete timing for '+name)
          return entries[0].nanos
        }
        const classify=sharedSea?findPass(seaPass):0
        if(!sharedSea&&passes.some(p=>p.name===seaPass))throw Error('Unexpected visibility pass')
        const weather=findPass('Sky + sea color (shared)')
        const total=passes.every(valid)?passes.reduce((n,p)=>n+p.nanos,0):null
        row.samples.push([id-1,classify,weather,total])
      }
    }
    return row
  }finally{b.dispose();canvas.remove()}
}

function summarize(rows){
  const ticks=rows[0].samples.map(s=>s[0])
  for(const r of rows){
    assert.equal(r.views,ticks.length)
    assert.deepEqual(r.samples.map(s=>s[0]),ticks)
    assert.equal(r.seaBytes,r.sharedSea?3*65536*16+4+settings.width*settings.height*4:0)
  }
  const mean=(shared,metric)=>{
    const samples=rows.filter(r=>r.sharedSea===shared).flatMap(r=>r.samples)
    return samples.reduce((n,s)=>n+metric(s),0)/samples.length/1e6
  }
  const full=mean(false,s=>s[2])
  const classification=mean(true,s=>s[1]),weather=mean(true,s=>s[2])
  const combined=classification+weather
  return {views:ticks.length,referenceMs:full,classificationMs:classification,weatherMs:weather,
    combinedMs:combined,savedPercent:100*(1-combined/full)}
}

process.env.RESIDENT_SHOWCASE_FFT='1'
const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']})
  const page=await browser.newPage({viewport:{width:settings.width,height:settings.height}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.route('**/favicon.ico',r=>r.fulfill({status:204}))
  await page.goto(new URL('licenses.txt',server.resolvedUrls.local[0]).href)
  const proofsOnly=routes.every(route=>route==='ridge')
  const report={kind:'residen3d-fft-visibility/1',browser:browser.version(),
    settings:proofsOnly?{...settings,matter:null,site:'ridge',warmup:0}:settings,
    scope:proofsOnly?'Ridge RGBA comparison only, no timing.':'The comparison sums wave classification and sky/sea GPU pass times. It excludes simulation, uploads, presentation and other passes. Zeroes include quantized timestamps.',
    columns:['tick','classificationNs','weatherNs','allRecordedPassesNs'],routes:[]}
  for(const route of routes){
    const run=async(sharedSea,timing)=>{
      const result=await page.evaluate(trial,{route,sharedSea,timing,settings})
      assert.deepEqual(errors,[])
      return result
    }
    const original=await run(false,false)
    const {captures,adapter,seaBytes}=await run(true,false)
    assert.deepEqual(adapter,original.adapter)
    assert.equal(original.seaBytes,0)
    assert.equal(seaBytes,3*65536*16+4+settings.width*settings.height*4)
    assert.equal(captures.length,route==='ridge'?7:3)
    console.log(route,'changed pixels',captures.map(c=>c.changed))
    if(route==='ridge'){
      report.ridge={adapter,seaBytes,captures,scope:'Untimed checkpoints on the authored tape with settled lighting. Rocky material settings apply only to the generated coast.'}
      continue
    }
    const rows=[]
    for(const shared of [false,true,true,false])rows.push(await run(shared,true))
    const summary=summarize(rows)
    report.routes.push({route,summary,captures,rows})
    console.log(route,summary)
  }
  if(values.out)writeFileSync(values.out,JSON.stringify(report)+'\n',{flag:'wx'})
  const captures=[...report.routes.flatMap(r=>r.captures),...(report.ridge?.captures??[])]
  assert.ok(captures.length&&captures.every(c=>c.changed===0),'Inspect differing RGBA captures')
}finally{
  await browser?.close()
  await server.close()
}
