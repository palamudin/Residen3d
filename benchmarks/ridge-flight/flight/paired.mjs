import {createPairLane,verifyPair,verifyContinuous,timingRecord} from '../pair.js'
import {adjudicate,protocols,shaJSON} from '../acceptance.js'
import {replayer} from './tape.mjs'
import {SIM_HZ} from './controller.mjs'
import {waitForVisible} from './load-tasks.mjs'

export function buildFlightPath(record,heightAt){
  const run=replayer(record,heightAt),count=Math.ceil(run.record.ticks/2)
  const poses=[],ticks=[],times=[]
  for(let i=0;i<count;i++){
    const t=Math.min(run.record.ticks,(i+1)*2)
    ticks.push(i);poses.push(run.advance(t));times.push(run.record.environment.skyStart+t/SIM_HZ)
  }
  return {record:run.record,ticks,pose:i=>poses[i],timeAt:i=>times[i],final:run.pilot.snapshot()}
}
export function paint(signal){
  if(signal.aborted||document.hidden)throw new DOMException('Stopped or hidden','AbortError')
  return new Promise((resolve,reject)=>{
    const id=requestAnimationFrame(t=>{signal.removeEventListener('abort',abort);resolve(t)})
    function abort(){cancelAnimationFrame(id);reject(signal.reason instanceof DOMException?signal.reason:new DOMException('Stopped','AbortError'))}
    signal.addEventListener('abort',abort,{once:true})
  })
}
export async function pairedFlight({path,official,canvas,signal,progress}){
  const {record,ticks,pose,timeAt}=path
  const hash=await shaJSON({record,ticks})
  const names=['Start','Ridge','Inland climb','Beach','Outer cove','Bay','Harbour','Approach','Finish']
  const points=[...new Set(names.map((_,i)=>Math.round(i*(ticks.length-1)/(names.length-1))))].map((tick,i)=>({name:'Flight checkpoint '+(i+1),tick}))
  const checkPreparation=()=>{if(signal.aborted)throw new DOMException('Stopped; paired result discarded','AbortError')}
  const open=(mode,options)=>createPairLane({mode,canvas:canvas(),...options})
  const update=(mode,label)=>progress(mode+' · '+label)
  const plan={hash,ticks}
  let proof=await verifyPair({open,pose,timeAt,check:checkPreparation,progress:update,points})
  const records=[]
  const full=official&&record.ticks===93*SIM_HZ
  if(full&&proof.passed&&proof.captures.stock.adapter.isFallbackAdapter===false){
    if(document.hidden){
      progress('Untimed checkpoints complete. Show this tab to begin the qualified run.')
      await waitForVisible(document,signal)
    }
    const qualified=new AbortController(),wired=qualified.signal
    const stop=()=>qualified.abort(signal.reason)
    const hidden=()=>{if(document.hidden)qualified.abort(new DOMException('The timed tab was hidden. Partial timing discarded.','AbortError'))}
    const check=()=>wired.throwIfAborted()
    signal.addEventListener('abort',stop,{once:true})
    document.addEventListener('visibilitychange',hidden)
    try{
      checkPreparation();hidden();check()
      proof=await verifyContinuous({open,pose,timeAt,check,progress:update,points,plan,tickFrame:()=>paint(wired)})
      if(proof.passed){
        for(const mode of protocols.order){
          check();const lane=await open(mode,{timedFrames:ticks.length})
          try {
            for(let f=0;f<protocols.warmupFrames;f++){check();await lane.frame(pose(0),timeAt(0))}
            lane.reset();await paint(wired)
            const start=performance.now(),submit=[],completion=[]
            for(const [i,tick] of ticks.entries()){
              let now=await paint(wired)
              while(now+.25<start+1000*i/60)now=await paint(wired)
              check();if(i%120===0)update(mode,'timed pass '+(records.length+1)+'/4 · '+(i+1)+'/'+ticks.length)
              const begin=performance.now(),pending=lane.frame(pose(tick),timeAt(tick),{timed:true})
              submit.push(performance.now()-begin);await pending;completion.push(performance.now()-begin)
            }
            const wallMs=performance.now()-start;check();const gpu=await lane.gpuSamples();check()
            records.push(timingRecord({mode,adapter:lane.adapter,ticks,hash,submit,completion,gpu,wallMs}))
          }finally{lane.dispose()}
        }
      }
    }finally{
      document.removeEventListener('visibilitychange',hidden)
      signal.removeEventListener('abort',stop)
    }
  }
  const eligible=adjudicate(records,proof,full?93:0,records.every(r=>JSON.stringify(r.adapter)===JSON.stringify(proof.captures.stock.adapter)))
  return {kind:'resident-wingsuit-paired/1',profile:'Identical pinned original Ridge assets, full authored shaders, no showcase effects',
    receipt:'Paired full timings are hardware-gated. Live free-flight frame-interval logs are separate.',recording:record,proof,decision:eligible,records,
    inputScheduleSha256:hash,viewport:[1920,1080],browser:navigator.userAgent}
}
