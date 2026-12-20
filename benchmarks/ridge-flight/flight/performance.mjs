import {budgetStats} from './target-120.mjs'
export const PERF_WINDOW=2048
export const PERF_CAPTURE_LIMIT=32768
export const PERF_DEFINITION=Object.freeze({
  cadence:'1,000 / mean interval (ms) between actual main scene queue.submit calls in the same uninterrupted segment; not browser callback or display FPS.',
  lows:'1,000 / mean of the slowest floor(p × N) eligible submitted-frame intervals; at least 100 for 1%, 1,000 for 0.1%.',
  framePercentile:'Nearest rank on actual submitted-frame intervals.',
  queue:'In-flight main frame slots when each render callback was checked, divided by the two-slot limit; not GPU hardware utilization.',
  cpu:'Main-thread synchronous app phases are wall-clock markers, not OS process or hardware counters. Nested phases are not additive. Explicit waits are reported separately.',
  workers:'Job compute ms summed across workers / (the elapsed wall time × workers with validated results); a task-duty proxy, not CPU hardware occupancy.',
  gpu:'Pass shares use sum of strictly valid nonnegative pass samples. Fully timed GPU frame totals exclude missing, capped, foreign and disjoint data; zero-quantized passes are kept but counted.',
  pointer:'Latest motion sample included at pose selection on each submitted frame with new input. Event timestamps use the browser clock. The end is the main scene queue submission. Device polling, GPU completion and display scanout are outside this interval.',
  window:'Up to 2,048 recent profiled callbacks. HUD statistics reset on toggles, pause/hidden transitions and renderer changes. Exports retain recent prior segments.'
})
const mean=v=>v.length?v.reduce((a,b)=>a+b,0)/v.length:null
function stats(values){
  const valid=values.filter(x=>Number.isFinite(x)&&x>=0),budget=budgetStats(valid),sorted=valid.sort((a,b)=>a-b)
  const p=q=>sorted.length?sorted[Math.max(0,Math.ceil(q*sorted.length)-1)]:null
  return {...budget,count:sorted.length,mean:mean(sorted),p50:p(.5),p95:p(.95),p99:p(.99),p999:p(.999)}
}
export function cadence(values){
  const intervals=values.filter(x=>Number.isFinite(x)&&x>0),s=stats(intervals),n=intervals.length
  const ordered=[...intervals].sort((a,b)=>b-a)
  const low=(min,tail)=>n<min?null:1000/mean(ordered.slice(0,Math.floor(n*tail)))
  return {...s,fps:s.mean?1000/s.mean:null,low1:low(100,.01),low01:low(1000,.001)}
}
function append(m,k,x){
  if(!m.has(k))m.set(k,[])
  m.get(k).push(x)
}

function pointerStats(sends){
  const last=sends.at(-1)?.pointer
  if(!last)return null
  const dispatch=[],pose=[],submit=[],encode=[]
  let samples=0,peakSamples=0,first=last
  // Measure the nonzero motion delivered during the last second of the
  // current segment. Using pose timestamps includes input through rejected
  // submissions and counts idle gaps. A mouse's advertised rate is unknown.
  for(let i=sends.length-2;i>=0;i--){
    const p=sends[i].pointer
    if(!p||p.samples>last.samples||!Number.isFinite(p.poseAt))break
    first=p
    if(last.poseAt-first.poseAt>=1000)break
  }
  const windowMs=last.poseAt-first.poseAt
  const samplesPerSecond=windowMs>=250?(last.samples-first.samples)*1000/windowMs:null
  for(let i=1;i<sends.length;i++){
    const a=sends[i-1].pointer,b=sends[i].pointer
    if(!a||!b||b.samples<=a.samples||!Number.isFinite(b.lastEventAt)||
       !(b.lastEventAt<=b.lastHandledAt&&b.lastHandledAt<=b.poseAt&&b.poseAt<=sends[i].submitAt))continue
    samples+=b.samples-a.samples
    peakSamples=Math.max(peakSamples,b.samples-a.samples)
    dispatch.push(b.lastHandledAt-b.lastEventAt)
    pose.push(b.poseAt-b.lastEventAt)
    submit.push(sends[i].submitAt-b.lastEventAt)
    encode.push(sends[i].submitAt-b.poseAt)
  }
  return {stream:last.stream,samples,samplesPerSecond,windowMs,peakSamples,dispatch:stats(dispatch),eventToPose:stats(pose),
    eventToSubmit:stats(submit),poseToSubmit:stats(encode)}
}
export function createFlightPerformance({now=()=>performance.now(),capacity=PERF_WINDOW}={}){
  if(!Number.isInteger(capacity)||capacity<12||capacity>PERF_CAPTURE_LIMIT)throw Error('Invalid live stats window')
  const ring=Array(capacity),markers=[]
  let serial=0,segment=0,cursor=0,used=0,previous=null,attempt=null,active=false
  const rows=()=>Array.from({length:used},(_,i)=>ring[(cursor-used+i+capacity)%capacity])
  function cut(reason,tick){
    previous=null;segment++
    markers.push({segment,reason,tick})
    if(markers.length>80)markers.shift()
  }
  return {
    get active(){return active},
    get capacity(){return capacity},
    enable(want,tick){
      want=!!want
      if(want!==active){active=want;cut(want?'enabled':'disabled',tick)}
    },
    cut,
    start(raf,tick,renderer,gpu){
      if(!active)return null
      if(attempt||!Number.isFinite(raf))throw Error('Invalid profiling callback')
      const row={id:++serial,segment,raf,tick,renderer,start:now(),cpu:[],push:null,gpu:null}
      attempt=row
      let phaseName='View work'
      const safe=(name)=>{const previous=phaseName;phaseName=name;gpu?.phase(name);return previous}
      gpu?.open(row.id)
      return {
        id:row.id,
        span(name,fn){
          const old=safe(name),a=now()
          try{return fn()}finally{row.cpu.push({scope:'app',name,ms:Math.max(0,now()-a)});safe(old)}
        },
        async wait(name,fn){
          const old=safe(name),a=now()
          try{return await fn()}finally{row.cpu.push({scope:'elapsed',name,ms:Math.max(0,now()-a)});safe(old)}
        },
        finish(result={},disposition='complete'){
          if(attempt!==row)throw Error('Repeated CPU profiling frame')
          attempt=null
          row.end=now();row.gpu=gpu?.end()??null
          if(!active||row.segment!==segment||disposition!=='complete')return null
          row.queue=Number.isInteger(result.queueDepth)?result.queueDepth:null
          row.submitAt=Number.isFinite(result.submitAt)?result.submitAt:null
          if(result.pointer)row.pointer=result.pointer
          row.endTick=result.tick??row.tick
          row.work=result.perfWork??null
          row.counters=result.perfCounters??null
          row.worker=result.grassPreparation??null
          row.backpressure=!!result.backpressure
          row.outcome=row.submitAt!==null?'submitted':row.backpressure?'queue backpressure':'not submitted'
          row.rafInterval=previous?row.raf-previous.raf:null
          row.submitInterval=row.submitAt!==null&&previous?.submitAt!=null?row.submitAt-previous.submitAt:null
          previous={raf:row.raf,submitAt:row.submitAt??previous?.submitAt??null}
          // Evict the interval crossing the oldest sample after a circular wrap
          // when summarizing; the raw receipt still marks that interval.
          ring[cursor]=row;cursor=(cursor+1)%capacity;used=Math.min(capacity,used+1)
          return row
        }
      }
    },
    snapshot(status,filterSegment=segment,detailLimit=Infinity){
      const frames=rows().filter(r=>r.segment===filterSegment),same=frames.slice(1),callbacks=cadence(same.map(x=>x.rafInterval))
      const sends=frames.filter(x=>x.submitAt!==null)
      const submitted=cadence(sends.slice(1).map((r,i)=>r.submitAt-sends[i].submitAt))
      const phase=new Map(),gpuPasses=new Map(),workerRows=new Map(),gpuFrames=[],worker=[],workerWalls=[],queue=[]
      let gpuSum=0,queueFull=0,accepted=0,rejected=0,skipped=0,gpuMissing=0,gpuComplete=0,gpuMixed=0,onlyZero=0,foreign=0
      // Per-pass sorting of thousands of samples in the live HUD caused
      // periodic main-thread spikes. Only limit the on-screen breakdown.
      // Exports and aggregate percentiles keep the entire window.
      const detailAfter=frames.at(-1)?.id-detailLimit
      const gpuStatus={}
      for(const r of frames){
        if(r.outcome==='submitted')accepted++
        else if(r.backpressure)rejected++
        else skipped++
        if(r.queue!==null){queue.push(r.queue);queueFull+=Number(r.queue>=2)}
        if(r.id>detailAfter)for(const c of r.cpu)append(phase,c.scope+'/'+c.name,c.ms)
        const w=r.worker
        if(w?.cpuWallMs>0&&w.rows?.length&&w.rows.every(x=>Number.isFinite(x.computeMs)&&x.computeMs>=0)){
          worker.push(w.rows.reduce((sum,x)=>sum+x.computeMs,0)/(w.cpuWallMs*w.rows.length));workerWalls.push(w.cpuWallMs)
          for(const a of w.rows)append(workerRows,a.id,a.computeMs)
        }
        const passes=r.gpu?.passes??[]
        const usable=p=>p.status==='valid'||p.status==='quantized-zero'
        for(const p of passes)gpuStatus[p.status]=(gpuStatus[p.status]??0)+1
        const unknown=(r.gpu?.submissions??[]).reduce((n,s)=>n+s.foreign,0)
        foreign+=unknown
        let total=0,count=0
        for(const p of passes)if(usable(p)){
          const key=/cuda|unclassified|unnamed/i.test(p.name)&&p.phase!==p.name?p.phase+' / '+p.name:p.name
          if(r.id>detailAfter){append(gpuPasses,key,p.nanos/1e6);gpuSum+=p.nanos/1e6}
          total+=p.nanos/1e6;count++
        }
        if(!count&&r.submitAt!==null)gpuMissing++
        else if((unknown||count!==passes.length)&&count)gpuMixed++
        else if(r.submitAt!==null&&count&&total>0){gpuComplete++;gpuFrames.push(total)}
        else if(r.submitAt!==null&&count)onlyZero++
      }
      return {segment:filterSegment,callbacks,submitted,accepted,rejected,skipped,pointer:pointerStats(sends),
        frameWall:stats(frames.map(r=>r.end-r.start)),latest:frames.at(-1)??null,latestWork:frames.findLast(x=>x.outcome==='submitted')??null,
        queue:queue.length?{slotFraction:mean(queue)/2,fullChecks:queueFull,checks:queue.length}:null,
        cpu:[...phase].map(([key,values])=>{const [scope,...name]=key.split('/');return {scope,name:name.join('/'),...stats(values)}}),
        workers:worker.length?{duty:mean(worker),jobs:worker.length,jobWall:stats(workerWalls),perWorker:[...workerRows].map(([worker,values])=>({worker,...stats(values)}))}:null,
        gpu:{status,frame:stats(gpuFrames),complete:gpuComplete,missing:gpuMissing,partial:gpuMixed,onlyZero,foreign,states:gpuStatus,
          passes:[...gpuPasses].map(([name,values])=>({name,...stats(values),share:gpuSum>0?values.reduce((a,b)=>a+b,0)/gpuSum:null}))}}
    },
    export(status){return {kind:'cloudsurf-live-performance/1',definition:PERF_DEFINITION,capacity,lastFrameId:serial,segments:[...markers],
      status,summary:this.snapshot(status,rows().at(-1)?.segment??segment),frames:rows()}}
  }
}
