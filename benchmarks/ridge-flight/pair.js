import { createResidentGraph } from './graph/bridge.mjs'
import { checkpoints, protocols, describeCapture, describeWorkload, compareProof, percentile, shaJSON } from './acceptance.js'
import { fps, width, height } from './route.js'

export async function createPairLane({mode,canvas,proof=false,timedFrames=0}) {
  if(mode!=='stock'&&mode!=='resident')throw Error('Unknown render lane')
  canvas.width=width; canvas.height=height
  let residentGraph
  if(mode==='resident'){
    const response=await fetch(new URL('./graph/graph.wasm',import.meta.url))
    if(!response.ok)throw Error('C/Wasm renderer graph unavailable')
    residentGraph=await createResidentGraph(await response.arrayBuffer())
  }
  const {nativeBackend}=await import('./native.js')
  return nativeBackend(canvas,{residentGraph,wantProof:proof,timedFrames})
}

export async function verifyPair({open, pose, check, progress, points=checkpoints, timeAt=tick=>tick/fps}){
  const captures={}
  for(const mode of ['stock','resident']){
    const lane=await open(mode,{proof:true})
    try {
      const frames=[]
      for(const {name,tick} of points){
        check()
        progress(mode,name)
        lane.reset()
        const from=Math.max(0,tick-protocols.proofPrefix)
        // A known temporal prefix is required before comparing the final readback.
        for(let p=from;p<tick;p++){
          check()
          await lane.frame(pose(p),timeAt(p))
        }
        const frame=await lane.frame(pose(tick),timeAt(tick),{proof:true})
        const evidence=await describeCapture(frame)
        frames.push({name,tick,...evidence})
      }
      captures[mode]={frames,adapter:lane.adapter}
    } finally { lane.dispose() }
  }
  const { stock,resident }=captures
  const proof=compareProof(stock.frames,resident.frames)
  if(JSON.stringify(stock.adapter)!==JSON.stringify(resident.adapter)){
    proof.passed=false;proof.failures.push('Proof adapters differ')
  }
  return {kind:'local-checkpoints',...proof,captures}
}

export async function verifyContinuous({open, pose, check, progress, tickFrame, plan, points=checkpoints, timeAt=tick=>tick/fps}){
  const captures={}, checkpointsByTick=new Map(points.map(x=>[x.tick,x]))
  for(const mode of ['stock','resident']){
    const lane=await open(mode,{proof:true})
    try{
      const frames=[], work=[]
      for(let i=0;i<protocols.warmupFrames;i++){
        check();await lane.frame(pose(0),timeAt(0))
      }
      lane.reset()
      for(const [i,tick] of plan.ticks.entries()){
        await tickFrame()
        check()
        const point=checkpointsByTick.get(tick)
        if(i%120===0||point)progress(mode,(i+1)+' / '+plan.ticks.length+(point?' · '+point.name:''))
        const payload=await lane.frame(pose(tick),timeAt(tick),{workload:true,proof:!!point})
        const evidence=point?await describeCapture(payload):await describeWorkload(payload)
        work.push(await shaJSON([tick,evidence.draws,evidence.uniforms,evidence.drawCalls]))
        if(point)frames.push({...point,...evidence})
      }
      captures[mode]={frames,work,adapter:lane.adapter}
    }finally{lane.dispose()}
  }
  const {stock,resident}=captures
  const proof=compareProof(stock.frames,resident.frames)
  if(stock.frames.length!==points.length||resident.frames.length!==points.length){
    proof.passed=false;proof.failures.push('Missing authored checkpoint')
  }
  let mismatchedPoses=0
  for(const [i,tick] of plan.ticks.entries())if(stock.work[i]!==resident.work[i]){
    mismatchedPoses++
    if(mismatchedPoses<=16)proof.failures.push('Workload differs at pose '+tick)
  }
  if(mismatchedPoses)proof.passed=false
  if(JSON.stringify(stock.adapter)!==JSON.stringify(resident.adapter)){
    proof.passed=false;proof.failures.push('Proof adapters differ')
  }
  return {kind:'continuous',...proof,schedule:plan.hash,coverage:plan.ticks.length,mismatchedPoses,captures}
}

export function timingRecord({mode,adapter,ticks,hash,submit,completion,gpu,wallMs}){
  if(submit.length!==ticks.length||completion.length!==ticks.length)throw Error('Incomplete flight observation')
  if(!Number.isFinite(wallMs)||wallMs<=0)throw Error('Missing wall clock')
  const rawGpu=gpu?.length===ticks.length && gpu.every(x=>Number.isFinite(x)&&x>0) ? gpu : null
  return {
    mode,adapter,count:ticks.length,firstPose:ticks[0],lastPose:ticks.at(-1),schedule:hash,
    wallMs, cpuEncode:{statistics:percentile(submit),samplesMs:submit},
    completion:{statistics:percentile(completion),samplesMs:completion},
    gpu:rawGpu ? {statistics:percentile(rawGpu),samplesMs:rawGpu}:null
  }
}
