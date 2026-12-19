import {tour,SHOTS,DURATION} from './camera.mjs'

function stats(values){
  const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b),count=sorted.length
  const quantile=p=>{
    if(!count)return null
    const pos=(count-1)*p,i=Math.floor(pos)
    return sorted[i]+(sorted[Math.ceil(pos)]-sorted[i])*(pos-i)
  }
  return {count,mean:count?sorted.reduce((a,b)=>a+b,0)/count:null,p50:quantile(.5),p95:quantile(.95)}
}

function summarize(rows,available){
  const cpu=stats(rows.map(row=>row[1])),gpu=stats(rows.map(row=>row[2]))
  return {frames:rows.length,cpu,gpu:{available,coverage:gpu.count/rows.length,...gpu}}
}

// Allocate frames proportionally, rounding cumulative boundaries. A strictly
// uniform 360-frame grid would miss Descent at 35 s. Each leg starts exactly
// at its marker and advances uniformly up to the next, excluding that endpoint.
function schedule(frames){
  let first=0
  return SHOTS.map(({name,time},i)=>{
    const end=SHOTS[i+1]?.time??DURATION
    const last=Math.max(first+1,Math.min(frames-(SHOTS.length-i-1),Math.round(end*frames/DURATION)))
    const leg={name,time,end,first,last}
    first=last
    return leg
  })
}

export async function runSurvey({renderer,drawFrame,signal,onProgress,settings,frames=360,warmup=24}){
  if(!Number.isSafeInteger(frames)||frames<SHOTS.length||!Number.isSafeInteger(warmup)||warmup<0)
    throw RangeError('Provide at least one frame per station and a nonnegative warmup count')
  const pinned=structuredClone(settings??{}),available=Boolean(renderer.timestamps)
  const legs=schedule(frames),samples=[]
  let stopped,rejectWait
  const stop=message=>{
    stopped??=new DOMException(message,'AbortError')
    rejectWait?.(stopped)
  }
  const abort=()=>stop('Survey cancelled')
  const visibility=()=>{if(document.hidden)stop('Survey discarded because the tab was hidden')}
  // RAF may never fire on a hidden tab. Cancel both RAF and GPU waits promptly.
  async function wait(drain=false){
    if(stopped)throw stopped
    let id
    try{
      await new Promise((resolve,reject)=>{
        rejectWait=reject
        if(drain)Promise.resolve(renderer.drain()).then(resolve,reject)
        else id=requestAnimationFrame(resolve)
      })
      if(stopped)throw stopped
    }finally{
      rejectWait=null
      if(stopped&&id!==undefined)cancelAnimationFrame(id)
    }
  }
  signal?.addEventListener('abort',abort)
  document.addEventListener('visibilitychange',visibility)
  try{
    if(signal?.aborted)abort()
    visibility()
    await wait(true)
    onProgress?.(0,frames)
    for(let i=0;i<warmup;i++){
      await wait()
      const time=DURATION*i/warmup
      drawFrame({camera:tour(time),time,frame:i-warmup,onTiming:()=>{}})
    }
    if(warmup)await wait(true)
    let pending=0,checkerFrames=0,checkerBytes=0
    const warmed=renderer.cacheStats?.()
    const start=performance.now()
    for(const {time:from,end,first,last} of legs){
      for(let frame=first;frame<last;frame++){
        // Relieve pressure only when all eight timestamp slots are outstanding.
        if(pending>=8){await wait(true);pending=0}
        await wait()
        const time=from+(end-from)*(frame-first)/(last-first)
        const row=[time,null,null]
        if(available)pending++
        const onTiming=(ms,id)=>{
          if(!available||id!==frame||row[2]!==null||!Number.isFinite(ms)||ms<0)return
          row[2]=ms
          pending--
        }
        const params={camera:tour(time),time,frame,onTiming}
        const before=performance.now()
        drawFrame(params)
        row[1]=performance.now()-before
        const work=renderer.pixelStats?.()
        if(work){
          checkerFrames++
          checkerBytes=Math.max(checkerBytes,work.bytes)
        }
        samples.push(row)
        onProgress?.(frame+1,frames)
      }
    }
    await wait(true)
    const wallMs=performance.now()-start
    const end=renderer.cacheStats?.()
    const stations=legs.map(({name,time,first,last})=>({name,time,...summarize(samples.slice(first,last),available)}))
    return {kind:'resident3d-sdf-survey/1',page:'Residen3d',settings:pinned,adapter:renderer.adapter??null,browser:navigator.userAgent,
      durationSeconds:DURATION,warmup,wallMs,...summarize(samples,available),stations,checkerFrames,checkerBytes,
      ...(end&&warmed?{mapBuilds:end.builds-warmed.builds,mapBytes:end.bytes}:{}),
      scope:'CPU measures synchronous draw submission. GPU time includes map builds, guide rays, classification, deferred traces and presentation when active. Wall time includes RAF pacing and final drain. Tour time is simulated.',
      columns:['timeSeconds','cpuMs','gpuMs'],samples}
  }finally{
    signal?.removeEventListener('abort',abort)
    document.removeEventListener('visibilitychange',visibility)
  }
}
