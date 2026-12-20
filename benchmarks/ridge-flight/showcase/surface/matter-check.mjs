// Run from benchmarks/ridge-flight after run.mjs --setup-only. Requires
// Playwright (can be on NODE_PATH) and Chrome. No UI or profile changes.
import {createRequire} from 'node:module'
import {createServer} from 'vite'
import {parseArgs} from 'node:util'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
const {chromium}=createRequire(import.meta.url)('playwright')
const {values:{timing,shots,route}}=parseArgs({options:{
  timing:{type:'boolean'},shots:{type:'string'},route:{type:'string',default:'rock'}
}})
if(route==='beach'||route==='cove')process.env.RESIDENT_SHOWCASE_FFT='1'
const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'})
let browser
try{
  await server.listen()
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']})
  const page=await browser.newPage()
  await page.route('**/favicon.ico',r=>r.fulfill({status:204}))
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  // An empty same-origin document, without a competing title renderer.
  await page.goto(new URL('licenses.txt',server.resolvedUrls.local[0]).href)
  const lanes=['original','full','adaptive','paired']
  if(timing)lanes.push(...lanes.slice().reverse())
  let baseline,stoneCounts
  for(const lane of lanes){
    const result=await page.evaluate(async({lane,route,timing,shots})=>{
      const {createResidentGraph}=await import('/graph/bridge.mjs')
      const {createRegion}=await import('/showcase/region.mjs')
      const {expandedBackend}=await import('/showcase/native.mjs')
      const {reviewSequence}=await import('/showcase/review-path.mjs')
      const {createLiveGpuMeter}=await import('/flight/live-gpu-meter.mjs')
      const graph=await createResidentGraph(await (await fetch('/graph/graph.wasm')).arrayBuffer())
      const canvas=Object.assign(document.createElement('canvas'),{width:1920,height:1080})
      document.body.replaceChildren(canvas)
      const region=window.region??=createRegion(undefined,'rocky')
      const ridge=route==='cove',shore=ridge||route==='beach'
      const init=ridge?(await import('/showcase/ridge.mjs')).ridgeShowcase:expandedBackend
      const b=await init(canvas,{residentGraph:graph,region,site:shore?'beach':'rock',cloudPreset:shore?0:1,
        flora:false,...(shore?{headroom:true,sharedSea:true,cloudSDF:true,performance120:true,tileReuse:true}:{oceanFactory:null}),
        liveGI:true,wantProof:!timing,createLiveMeter:timing?createLiveGpuMeter:null,
        matter:lane==='original'?null:lane==='full'?'full':'adaptive',pairedSun:lane==='paired'})
      try{
        if(b.adapter.isFallbackAdapter!==false)throw Error('Hardware WebGPU required')
        // Fixed angles at matching wave phases are visual probes. Use the
        // recorded replay for moving-flight throughput and controller checks.
        function beachSequence(){
          const views=ridge?[
            [-70,-271,1.65,-.38,-.18],[-70,-271,1.65,-1,-.76],[-64,-288,2.5,2.60,-.15],[-25,-270,35,1.57,-.78]
          ]:[
            [2180,15,1.7,-1.68,-.18],[2180,15,1.7,.21,-.73],[-1345,36,3.4,1.91,-.22],[2180,90,45,-1.15,-.42]
          ]
          return views.flatMap(([x,offset,h,yaw,pitch],k)=>{
            const z=ridge?offset:region.shoreZ(x)+offset,y=b.heightAt(x,z)+h
            const s=Math.sin(yaw/2),c=Math.cos(yaw/2),a=Math.sin(pitch/2),d=Math.cos(pitch/2)
            const pose=[x,y,z,c*a,s*d,-s*a,c*d,53.13]
            return Array.from({length:timing?16:1},(_,j)=>({pose,tick:120+k*16+j,clock:1+(k*16+j)/120,capture:true}))
          })
        }
        const sequence=shore?beachSequence():reviewSequence(route,b.domain,b.heightAt).sequence
        if(shore&&!b.ocean)throw Error('Beach check requires the FFT assets and --showcase-fft setup')
        if(ridge)await b.prepareFlight({...sequence[0],worldTick:sequence[0].tick})
        const saved=window.lastImages??=new Map()
        const result={lane,route,adapter:b.adapter,frames:sequence.length,captures:[],samples:[]}
        const rows=[]
        const draw=f=>b.frame(f.pose,f.clock,{worldTick:f.tick,settle:true,proof:!timing&&f.capture})
        if(timing)for(let j=0;j<16;j++)await draw(sequence[0])
        for(const f of sequence){
          if(timing)b.liveMeter.open(f.tick+1)
          const r=await draw(f)
          if(timing)rows.push(b.liveMeter.end())
          if(!(r.stream.ready||r.stream.authored)||!r.lighting.ready)throw Error('Incomplete terrain or irradiance')
          if(timing||!f.capture)continue
          const {pixels,width,height,format}=r
          const prev=saved.get(f.tick)
          let max=0,sum=0,changed=0
          if(prev)for(let i=0;i<pixels.length;i+=4){
            let delta=0
            for(let c=i;c<i+3;c++){
              const diff=Math.abs(pixels[c]-prev[c])
              sum+=diff;delta=Math.max(delta,diff)
            }
            max=Math.max(max,delta)
            if(delta>0)changed++
          }
          saved.set(f.tick,pixels)
          const item={tick:f.tick,triangles:r.stream.triangles,stoneInstances:r.stoneInstances??0}
          if(prev)Object.assign(item,{changed,max,meanAbs:sum/(width*height*3)})
          if(shots){
            const out=Object.assign(document.createElement('canvas'),{width,height})
            const image=new ImageData(width,height),data=image.data
            data.set(pixels)
            if(format.startsWith('bgra'))for(let i=0;i<data.length;i+=4){data[i]=pixels[i+2];data[i+2]=pixels[i]}
            out.getContext('2d').putImageData(image,0,0)
            item.png=out.toDataURL().split(',')[1]
          }
          result.captures.push(item)
        }
        if(timing){
          await b.liveMeter.drain(3000)
          result.status=b.liveMeter.status()
          if(!result.status.timestamps)throw Error(result.status.reason)
          for(const {id,passes} of rows){
            const times=['View opaque','Reflection opaque'].map(prefix=>{
              const p=passes.find(pass=>pass.name.startsWith(prefix))
              if(!p||!['valid','quantized-zero'].includes(p.status))throw Error('Invalid timer for '+prefix)
              return p.nanos/1e6
            })
            result.samples.push([id-1,...times])
          }
          result.meanMs=[1,2].map(i=>result.samples.reduce((s,row)=>s+row[i],0)/rows.length)
        }
        return result
      }finally{b.dispose();canvas.remove()}
    },{lane,route,timing,shots:Boolean(shots)})
    for(const shot of result.captures)if(shot.png){
      writeFileSync(join(shots,route+'-'+lane+'-'+shot.tick+'.png'),Buffer.from(shot.png,'base64'))
      delete shot.png
    }
    console.log(JSON.stringify({browser:browser.version(),...result}))
    if(errors.length)throw Error(errors.join('\n'))
    if(!timing){
      const geometry=JSON.stringify(result.captures.map(c=>[c.tick,c.triangles]))
      baseline??=geometry
      if(!result.captures.length||geometry!==baseline)throw Error('Missing or mismatched capture geometry in '+lane)
      if((route==='beach'||route==='cove')&&lane!=='original'){
        const counts=result.captures.map(c=>c.stoneInstances)
        stoneCounts??=counts
        if(!counts.some(n=>n>0)||counts.some((n,i)=>n!==stoneCounts[i]))
          throw Error('Missing or mismatched shoreline stones in '+lane)
      }
      if(lane==='adaptive'&&result.captures.some(c=>c.max>1))
        throw Error('Adaptive material changed a colour channel by more than one level')
    }
  }
}finally{
  await browser?.close()
  await server.close()
}
