import { poses,fps,frames,width,height,routeId } from './route.js'
import { createPairLane, verifyPair, verifyContinuous, timingRecord } from './pair.js'
import { protocols, schedule, adjudicate, sha } from './acceptance.js'
import pin from './upstream-pin.generated.json' with {type:'json'}

const names={stock:'Original Ridge JS graph',resident:'Residen3d C/Wasm graph'}
const $=id=>document.getElementById(id)
const controls=['system','duration','preview','smoke','proof','both']
let run=null,active=null,report=null,routeBuffer=null,routeHash=null
const expectedRouteHash='6bac0463d877bc9ff794fc8c820121e34363a5d73058fe5b51fc9a04750aa4e7'

async function loadRoute(){
  if(routeBuffer)return routeBuffer
  const r=await fetch(new URL('./ridge-route-1.f64le',import.meta.url))
  if(!r.ok)throw Error('Could not load authored route')
  const buf=await r.arrayBuffer()
  routeHash=await sha(buf)
  if(routeHash!==expectedRouteHash)throw Error('Ridge route checksum mismatch')
  return routeBuffer=buf
}
function state(status,details){
  $('status').textContent=status
  $('details').textContent=details
}
function release(){
  active?.dispose();active=null
  $('viewport').replaceChildren()
}
function check(signal){
  if(signal.aborted||document.hidden)
    throw new DOMException(signal.reason||'Tab hidden; result discarded','AbortError')
}
async function open(mode,options={}){
  release()
  const canvas=document.createElement('canvas')
  $('viewport').append(canvas)
  state('Preparing '+names[mode],'Loading the unchanged Ridge scene and seeded details.')
  const lane=await createPairLane({mode,canvas,...options})
  const dispose=lane.dispose
  lane.dispose=()=>{if(active===lane)active=null;dispose()}
  return active=lane
}
function nextPaint(signal){
  check(signal)
  return new Promise((resolve,reject)=>{
    const id=requestAnimationFrame(t=>{signal.removeEventListener('abort',abort);resolve(t)})
    function abort(){cancelAnimationFrame(id);reject(new DOMException(signal.reason||'Stopped','AbortError'))}
    signal.addEventListener('abort',abort,{once:true})
  })
}

async function fly({mode,plan,pose,signal,measure,runTitle}){
  const lane=await open(mode,measure?{timedFrames:plan.ticks.length}:{})
  try{
    for(let i=0;i<protocols.warmupFrames;i++){
      check(signal)
      await lane.frame(pose(0),0)
    }
    lane.reset()
    await nextPaint(signal)
    state('Flying · '+names[mode],runTitle+' · '+plan.ticks.length+' poses, no skipped frames. Keep this tab visible.')
    const start=performance.now(),submit=[],completion=[]
    for(let i=0;i<plan.ticks.length;i++){
      const now=await nextPaint(signal)
      if(now+.25<start+1000*i/fps) {
        // Never run a sampled pose before its scheduled time.
        let t=now
        while(t+.25<start+1000*i/fps)t=await nextPaint(signal)
      }
      check(signal)
      const tick=plan.ticks[i], t=performance.now()
      const pending=lane.frame(pose(tick),tick/fps,{timed:measure})
      if(measure)submit.push(performance.now()-t)
      await pending
      if(measure)completion.push(performance.now()-t)
    }
    check(signal)
    const wallMs=performance.now()-start
    if(!measure)return {mode,adapter:lane.adapter,count:plan.ticks.length,firstPose:plan.ticks[0],lastPose:plan.ticks.at(-1),schedule:plan.hash}
    const gpu=await lane.gpuSamples()
    check(signal)
    return timingRecord({mode,adapter:lane.adapter,ticks:plan.ticks,hash:plan.hash,submit,completion,gpu,wallMs})
  } finally {if(measure)lane.dispose()}
}

function showRecords(records,eligible=false){
  $('records').replaceChildren(...records.map((r,i)=>{
    const el=document.createElement('div'), heading=document.createElement('b')
    el.className='record'
    heading.textContent=(i+1)+'. '+names[r.mode]
    let line=' · '+r.count+' poses'
    if(eligible){
      const row=(label,t)=>t ? label+' '+t.median.toFixed(2)+' / '+t.p95.toFixed(2)+' ms' : label+' unavailable'
      line+=' · '+row('GPU median/p95',r.gpu?.statistics)+' · '+row('CPU encode',r.cpuEncode?.statistics)+' · '+(r.wallMs/1000).toFixed(1)+' s wall'
    }
    el.append(heading,document.createTextNode(line))
    return el
  }))
}

async function start(kind){
  if(run)return
  const grant=new AbortController(), signal=grant.signal
  run=grant
  const mode=$('system').value,seconds=+$('duration').value
  report=null;showRecords([])
  controls.forEach(id=>$(id).disabled=true)
  $('stop').disabled=false; $('save').disabled=true
  try{
    const pose=poses(await loadRoute())
    check(signal)
    if(kind==='preview'){
      const lane=await open(mode)
      await lane.frame(pose(0),0)
      check(signal)
      state('Preview · '+names[mode],'Same full-quality Ridge scene; timing not collected.')
      return
    }
    const plan=await schedule(seconds)
    let proof=null,records=[],decision=null
    const qualifiedRoute=seconds===protocols.fullSeconds
    if(kind==='proof'||kind==='both'){
      proof=await verifyPair({open,pose,check:()=>check(signal),progress:(m,name)=>state('Checking '+names[m],name+' · matched scene clock and temporal prefix.')})
      check(signal)
      if(kind==='both'&&qualifiedRoute&&proof.passed&&proof.captures.stock.adapter.isFallbackAdapter===false){
        const adapter=proof.captures.stock.adapter
        proof=await verifyContinuous({open,pose,check:()=>check(signal),tickFrame:()=>nextPaint(signal),plan,
          progress:(m,label)=>state('Continuous parity · '+names[m],label+' · complete route, no history cuts.')})
        check(signal)
        if(proof.passed&&JSON.stringify(adapter)===JSON.stringify(proof.captures.stock.adapter)){
          for(const [i,m] of protocols.order.entries())
            records.push(await fly({mode:m,plan,pose,signal,measure:true,runTitle:'Timed pass '+(i+1)+' of 4'}))
        } else if(proof.passed) {
          proof.passed=false;proof.failures.push('Adapter changed between checkpoint and continuous proof')
        }
      } else if(kind==='both'&&proof.passed&&!qualifiedRoute){
        for(const m of ['stock','resident'])
          records.push(await fly({mode:m,plan,pose,signal,measure:false,runTitle:'Untimed test'}))
      }
      decision=adjudicate(records,proof,seconds,records.every(r=>JSON.stringify(r.adapter)===JSON.stringify(proof.captures.stock.adapter)))
    }else records.push(await fly({mode,plan,pose,signal,measure:false,runTitle:'Untimed test'}))
    const evidence='Ridge only. Residen3d C/Wasm owns frame graph, reflection/temporal uniforms and pass schedule. Both lanes retain original Ridge assets, WGSL, scene/resource staging, visibility and GPU draw implementations.'
    report={schema:'resident-ridge-flight/2',evidence,upstream:pin,routeId,routeHash,poseSchedule:plan.hash,width,height,nominalSeconds:seconds,
      kind,proof,decision,records,environment:{userAgent:navigator.userAgent,devicePixelRatio,crossOriginIsolated},completedAt:new Date().toISOString()}
    showRecords(records,decision?.eligible)
    $('save').disabled=false
    if(proof&&!proof.passed)
      state('Parity failed · no timing comparison',proof.failures.join('; '))
    else if(decision?.eligible)
      state('Matched run complete',decision.rawGpuTimeAvailable?'GPU timestamps, CPU encode and wall time are separate. All four runs are in the export.':'No reliable GPU timestamps on this adapter; use the CPU/serialized metrics only.')
    else if(proof)
      state('Visual checkpoints match',qualifiedRoute&&kind==='both'?'Not eligible for hardware timing. Export the evidence.':'Exact checkpoint pixels and sampled workload match. This is not a performance result.')
    else state('Untimed flight complete','Nothing was inferred about performance.')
  }catch(e){
    release();showRecords([])
    state(e.name==='AbortError'?'Stopped':'Could not complete',e.message)
    console.error(e)
  }finally{
    controls.forEach(id=>$(id).disabled=false);$('stop').disabled=true;run=null
  }
}
for(const id of ['preview','smoke','proof','both'])$(id).addEventListener('click',()=>start(id))
$('stop').addEventListener('click',()=>run?.abort('Stopped by user'))
document.addEventListener('visibilitychange',()=>{if(document.hidden)run?.abort('Tab hidden; result discarded')})
$('system').addEventListener('change',()=>start('preview'))
$('save').addEventListener('click',()=>{
  if(!report)return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}))
  a.download='residen3d-ridge-flight-v2.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
})
