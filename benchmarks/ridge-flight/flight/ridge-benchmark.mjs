import {settleCamera} from './preflight.mjs'
import {check120} from './target-120.mjs'
import {SIM_HZ,RIDGE_DOMAIN} from './controller.mjs'
import {replayer} from './tape.mjs'
import {awaitPreparation,waitForVisible,yieldToMenuPaint} from './load-tasks.mjs'
import {createFlightPerformance,PERF_CAPTURE_LIMIT} from './performance.mjs'
export const RIDGE_BENCH=Object.freeze({
  id:'cloudsurf-integrated-ridge/1',duration:[30,93],warmupFrames:60,hz:60,width:1920,height:1080,
  cloudPreset:1,flora:true,fft:true,mode:'resident',audio:false
})
// Playback can render every pilot step. The exact ocean simulation still
// advances only on even ticks, as it does in interactive flight.
const FFT_HZ=60
export function benchmarkProfile(settings,hz=settings.hz){
  if(hz!==RIDGE_BENCH.hz&&hz!==SIM_HZ)throw Error('Unsupported Cloudsurf benchmark rate')
  return hz===settings.hz?settings:{...settings,hz,id:settings.id.replace('/','-'+hz+'hz/')}
}
// Compute after timing so the new run can be checked against a 60 Hz export.
// Pair records by world tick. Each record contains the tick and eight f64s.
function referencePoses(bytes){
  const pairs=new Uint8Array(bytes),even=new Uint8Array(bytes.byteLength/2)
  for(let dst=0;dst<even.length;dst+=72)even.set(pairs.subarray(2*dst+72,2*dst+144),dst)
  return hash(even)
}
const RIDGE_COURSE=Object.freeze({
  title:'Ridge',kind:'cloudsurf-integrated-ridge-performance/1',
  source:'authored Ridge input replay, not camera rails',
  domain:()=>RIDGE_DOMAIN,
  checkScene(backend){
    if(backend.surfaceProfile!=='ridge-authored-in-cloudsurf/1'||backend.clouds?.preset!=='Cloudy'||backend.ocean?.name!=='clearwater-fft/1')
      throw Error('This bench requires integrated Ridge, its cloudy high-quality profile, and the FFT launcher (--showcase-fft).')
  },
  checkOpening(opening){
    if(!(opening.terrainBatches>0)||opening.flora?.readyWorldSpecies!==5||!opening.grass||opening.water!=='clearwater-fft/1')
      throw Error('The timed opening is missing required authored scene work.')
  }
})
const fail=text=>new DOMException(text,'AbortError')
const enc=new TextEncoder()
const hash=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('')
const jsonHash=value=>hash(enc.encode(JSON.stringify(value)))
const micro=value=>Number.isFinite(value)?Math.round(value*1000):null
const coastWorkColumns=Object.freeze(['terrain-pending','foliage-pending','meadow-pending'])
const submittedWorkColumns=Object.freeze(['view-terrain-triangles','reflection-terrain-triangles',
  'near-sun-terrain-triangles','far-sun-terrain-triangles','crown-candidate-visits','instance-upload-bytes',
  'instance-reused-bytes','terrain-upgrade-vertices','terrain-vertex-budget-deferrals','compulsory-terrain-builds','compulsory-terrain-vertices'])
const compactWork=(r,streamed=false)=>[
  r.counters?.terrain?.batches??(streamed?r.counters?.terrain?.cells??null:null),r.counters?.terrain?.triangles??null,
  r.counters?.foliage?.primaryMesh??null,r.counters?.foliage?.primaryImpostors??null,
  r.counters?.grass?.primaryBlades??null,r.counters?.grass?.heads??null,r.counters?.grass?.draws??null,
  r.work?.giReady??null,r.work?.waterSteps??null,r.work?.giAge??null,r.work?.giOrigin?.[0]??null,r.work?.giOrigin?.[1]??null,
  ...(streamed?[r.work?.terrainPending??null,r.work?.foliagePending??null,r.work?.meadowPending??null]:[]),
  r.counters?.geometry?.viewTriangles??null,r.counters?.geometry?.reflectionTriangles??null,
  r.counters?.geometry?.sunTriangles?.[0]??null,r.counters?.geometry?.sunTriangles?.[1]??null,
  r.counters?.foliage?.crownVisits??null,r.counters?.foliage?.instanceUploadBytes??null,r.counters?.foliage?.instanceReusedBytes??null,
  r.counters?.terrain?.upgradeVertices??null,r.counters?.terrain?.vertexBudgetDeferred??null,
  r.counters?.terrain?.compulsoryBuilds??null,r.counters?.terrain?.compulsoryVertices??null
]
export function ridgeBenchmarkSchedule(seconds,record,settings=RIDGE_BENCH){
  if(!settings.duration.includes(seconds)||record.hz!==SIM_HZ||record.ticks<seconds*SIM_HZ||SIM_HZ%settings.hz)
    throw Error('Unsupported Cloudsurf benchmark duration or controls tape')
  const dt=SIM_HZ/settings.hz
  return Array.from({length:seconds*settings.hz},(_,i)=>(i+1)*dt)
}
export function benchmarkFrame(signal){
  signal.throwIfAborted()
  return new Promise((resolve,reject)=>{
    const id=requestAnimationFrame(t=>{signal.removeEventListener('abort',stop);resolve(t)})
    function stop(){cancelAnimationFrame(id);reject(signal.reason??fail('Benchmark stopped'))}
    signal.addEventListener('abort',stop,{once:true})
  })
}
// JSON kept small enough for a full flight export. Time values are µs and
// GPU durations ns. Dictionary indices are zero-based; null means absent.
export function encodeBenchmarkJournal(data,streamed=false){
  const names=[],ids=new Map()
  const id=name=>{
    if(name==null)return null
    if(!ids.has(name)){ids.set(name,names.length);names.push(name)}
    return ids.get(name)
  }
  const rows=[],cpu=[],submissions=[],passes=[]
  let previousFrame=0,previousSubmit=0
  for(const r of data.frames){
    if(r.id!==previousFrame+1)throw Error('Incomplete benchmark profiling journal')
    previousFrame=r.id
    rows.push([r.id,r.endTick,micro(r.raf),micro(r.start),micro(r.end),r.queue,micro(r.submitAt),id(r.outcome),...compactWork(r,streamed)])
    for(const c of r.cpu)cpu.push([r.id,id(c.name),id(c.scope),micro(c.ms)])
    if(r.id!==r.gpu?.id)throw Error('This callback has no matching timestamp frame')
    const owned=new Map()
    for(const s of r.gpu.submissions){
      if(!Number.isSafeInteger(s.id)||s.id<=previousSubmit)throw Error('Repeated GPU submission ID in benchmark journal')
      previousSubmit=s.id;owned.set(s.id,new Set(s.passIds))
      submissions.push([r.id,s.id,micro(s.at),id(s.label),s.commandBuffers,s.foreign])
    }
    for(const [i,p] of r.gpu.passes.entries()){
      if(p.id!==r.id+'/'+i||p.submissionId!==null&&!owned.get(p.submissionId)?.has(p.id))
        throw Error('A GPU timestamp pair was not tied to its own submitted frame')
      passes.push([r.id,i,p.submissionId,id(p.name),id(p.phase),id(p.kind),id(p.status),p.nanos,
        p.query?.[0]??null,p.query?.[1]??null,p.query?.[2]??null])
    }
  }
  return {schema:'cloudsurf-render-journal/1',time:'microseconds from performance time origin; gpu-duration in nanoseconds',
    names,counterDefinitions:{
      'terrain-triangles':'Input terrain/prop workload before individual render-pass clipping, not the sum of post-cull submissions.',
      'view-terrain-triangles':'Submitted terrain/prop triangles after the view pass cull; excludes foliage and grass. Reflection and sun use their own counts.',
      'crown-candidate-visits':'Individual instances visited by woodland traversal, not rendered tree count.',
      'instance-upload-bytes':'Dynamic foliage instance bytes written this callback.',
      'instance-reused-bytes':'Identical dynamic foliage instance bytes retained without a new upload.',
      'terrain-upgrade-vertices':'Work in scheduled stitched LOD upgrades; excludes compulsory initial or newly visible page builds.',
      'compulsory-terrain-vertices':'Vertices built synchronously for visible pages absent from the cache, outside the upgrade budget.'
    },columns:{
      frames:['frame-id','world-tick','raf','cpu-start','cpu-end','main-queue-slots','main-submit','outcome',
        streamed?'visible-terrain-cells':'terrain-batches','terrain-triangles','primary-mesh-crowns','primary-impostors','grass-blades','seed-heads','meadow-draws',
        'gi-ready','FFT-steps','GI-page-age-ticks','GI-page-west','GI-page-south',...(streamed?coastWorkColumns:[]),...submittedWorkColumns],
      cpu:['frame-id','name','scope','duration'],submissions:['frame-id','submission-id','submit-clock','phase','command-buffers','unattributed'],
      gpuPasses:['frame-id','pass-index','submission-id','name','phase','kind','status','duration-ns','bank','bank-epoch','start-query']
    },frames:rows,cpu,submissions,gpuPasses:passes}
}
export function decideRidgeRun({summary,renderer,adapter,goal,submitted,poseOrder,seconds,settings,passCounts}){
  const hardware=adapter?.isFallbackAdapter===false
  const route=poseOrder.length===goal.length&&poseOrder.every((tick,i)=>tick===goal[i])&&summary.accepted===goal.length
  const cadence=route&&summary.submitted.count===goal.length-1&&summary.skipped===0
  const observed=summary.gpu.status?.timestamps===true&&summary.gpu.complete>0
  return {hardware,route,submissionCadenceAvailable:cadence,
    fullWorkload:route&&seconds===Math.max(...settings.duration)&&renderer===settings.mode,
    gpuPassTimingsAvailable:hardware&&observed,
    gpuFrameTotalsComplete:hardware&&route&&observed&&summary.gpu.complete===submitted&&
      Object.entries(passCounts).every(([name,count])=>!['missing-pair','invalid','repeated','capped','readback-busy','not-submitted','pending','unavailable','conflict'].includes(name)||count===0),
    gpuSampleCoverage:submitted?summary.gpu.complete/submitted:null,
    scope:'This is a same-scene single Residen3d run, not an A/B score, screenshot proof, display FPS claim, or hardware occupancy measurement.'}
}
export async function runRidgeBenchmark(options){
  const report=await runFlightBenchmark({...options,course:RIDGE_COURSE})
  if(report.route.hz===SIM_HZ)report.budget120=check120(report)
  return report
}
export async function runFlightBenchmark({
  makeBackend,record,manifest,seconds,signal,page=document,frame=benchmarkFrame,
  progress=()=>{},onWarming=()=>{},onReady=()=>{},onSample=()=>{},settings:baseProfile=RIDGE_BENCH,hz=baseProfile.hz,course=RIDGE_COURSE,
  viewport=[RIDGE_BENCH.width,RIDGE_BENCH.height],browser=globalThis.navigator?.userAgent??null
}){
  const settings=benchmarkProfile(baseProfile,hz),everyTick=hz===SIM_HZ
  if(viewport[0]!==settings.width||viewport[1]!==settings.height)
    throw Error('The timed profile has an unexpected internal extent')
  const goal=ridgeBenchmarkSchedule(seconds,record,settings)
  const launchAt=performance.now()
  const backend=await awaitPreparation(signal,makeBackend,b=>b.dispose()),raw=backend.adapter
  const adapter=raw?Object.fromEntries(['vendor','architecture','device','description','isFallbackAdapter','subgroupMinSize','subgroupMaxSize'].filter(k=>k in raw).map(k=>[k,raw[k]])):null
  const meter=backend.liveMeter
  const scope=new AbortController()
  const stop=()=>scope.abort(signal.reason??fail('Benchmark stopped'))
  const hidden=()=>{if(page.hidden)scope.abort(fail('The timed tab was hidden. Partial timing discarded.'))}
  const timingSignal=scope.signal
  let watched=false
  try{
    signal.throwIfAborted()
    if(!backend.interactiveSupported||!meter||adapter?.isFallbackAdapter===true)
      throw Error('A hardware WebGPU renderer is required for this benchmark; Free Flight is still available.')
    course.checkScene(backend)
    backend.setRenderLane(settings.mode)
    const flight=replayer(record,backend.heightAt,course.domain(backend))
    const pose=flight.pilot.pose(),start={pose,worldTick:0,clock:flight.pilot.environment.skyStart}
    progress('Staging '+course.title+' assets and initial GPU work…')
    if(backend.preflight)Object.assign(start,{preflight:true,onProgress:progress})
    await awaitPreparation(signal,()=>backend.prepareFlight(start))
    const warm=backend.preflight?await awaitPreparation(signal,()=>settleCamera(backend,start,signal)):null
    progress('Submitting the first complete '+course.title+' frame…')
    const opening=await awaitPreparation(signal,()=>backend.prepareOpeningView(start))
    if(warm)opening.preflight={...warm,readyMs:performance.now()-launchAt,reusedTitle:false}
    course.checkOpening(opening)
    if(page.hidden)progress(course.title+' is ready. Return to this tab to start timing.',{waitingForFocus:true})
    await waitForVisible(page,signal)
    signal.addEventListener('abort',stop,{once:true});page.addEventListener('visibilitychange',hidden);watched=true
    if(signal.aborted)stop()
    hidden();timingSignal.throwIfAborted()
    onWarming({backend,opening})
    progress('Warming '+course.title+' · 0 / '+settings.warmupFrames+' untimed frames')
    await yieldToMenuPaint(timingSignal,page)
    for(let i=0;i<settings.warmupFrames;i++){
      timingSignal.throwIfAborted()
      await awaitPreparation(timingSignal,()=>backend.frame(pose,start.clock,{worldTick:0}))
      if((i+1)%5===0){
        progress('Warming '+course.title+' · '+(i+1)+' / '+settings.warmupFrames+' untimed frames')
        await yieldToMenuPaint(timingSignal,page)
      }
    }
    // Preserve the settled stationary sky/foam and all warm resources.
    // Only accepting a new camera frame advances the logical route.
    const perf=createFlightPerformance({capacity:Math.max(12,Math.min(PERF_CAPTURE_LIMIT,goal.length*3))})
    const duty=Uint32Array.from(goal),poseBytes=new ArrayBuffer(goal.length*72),posed=new DataView(poseBytes)
    const submittedTicks=[],counts={cappedAttempts:0},options={interactive:true,
      presentPermit:()=>!timingSignal.aborted&&!page.hidden}
    const warmTiles=backend.tileSampleStats?.()
    const warmWorkerIds=new Set((backend.lightReceipt?.()??[]).map(x=>x.id))
    let nextAt=null,attempts=0,accepted=0,firstRaf=null,lastRaf=null,lastUpdate=-1,prepared=null,lastOceanTick=0
    onReady({backend,opening})
    perf.enable(true,0)
    while(accepted<goal.length){
      timingSignal.throwIfAborted()
      const raf=await frame(timingSignal)
      timingSignal.throwIfAborted()
      if(nextAt!==null&&raf+.20<nextAt){counts.cappedAttempts++;continue}
      if(++attempts>perf.capacity)throw Error('The renderer exceeded the maximum safe attempts; restart with no competing 3D application.')
      const tick=duty[accepted],sample=perf.start(raf,tick,settings.mode,meter)
      let result=null
      try{
        if(!prepared)prepared=sample.span('Recorded input + pilot fixed-step pose',()=>flight.advance(tick))
        result=await backend.frame(prepared,start.clock+tick/SIM_HZ,{...options,frameStamp:raf,worldTick:tick,perf:sample})
      }finally{
        const valid=!!result&&!timingSignal.aborted&&!page.hidden
        sample.finish({...result,tick},valid?'complete':'discarded')
      }
      timingSignal.throwIfAborted()
      if(!result.submitted){
        if(!result.backpressure)throw Error('A workload frame did not submit outside of the declared GPU queue backpressure.')
        continue
      }
      const oceanTick=Math.floor(tick*FFT_HZ/SIM_HZ)
      if(!Number.isFinite(result.submitAt)||result.water?.tick!==oceanTick||
        result.perfWork?.waterSteps!==oceanTick-lastOceanTick||!result.cloudReady||
        !result.perfWork?.giReady||result.flora?.missing!==0||!result.grass||result.shadow?.submitted?.length!==2)
        throw Error('Missing required '+course.title+' draw/lighting/FFT receipt at world tick '+tick)
      course.checkFrame?.(result,tick)
      lastOceanTick=oceanTick
      const base=accepted*72
      posed.setFloat64(base,tick,true)
      prepared.forEach((value,i)=>posed.setFloat64(base+8+i*8,value,true))
      if(firstRaf===null)firstRaf=raf
      lastRaf=raf
      // The original protocol stays paced. Full-rate playback uses every
      // available callback, avoiding a forced long frame on 144 Hz displays.
      if(!everyTick)nextAt=nextAt===null?raf+1000/settings.hz:Math.max(raf+.101,nextAt+1000/settings.hz)
      submittedTicks.push(tick);accepted++;prepared=null
      const step=Math.floor(tick/SIM_HZ)
      if(step!==lastUpdate){
        lastUpdate=step;onSample({tick,seconds,accepted,goal:goal.length,backend})
      }
    }
    const notes=(backend.lightReceipt?.()??[]).map(x=>({...x,observed:warmWorkerIds.has(x.id)?'before timing':'during timing'}))
    await meter.drain(2000)
    timingSignal.throwIfAborted()
    const stats=perf.export(meter.status()),summary=stats.summary,journal=encodeBenchmarkJournal(stats,Boolean(course.streamed))
    const timing=decideRidgeRun({summary,renderer:settings.mode,adapter,goal,submitted:accepted,poseOrder:submittedTicks,seconds,settings,passCounts:summary.gpu.states})
    delete summary.latest
    delete summary.latestWork
    const geometry=stats.frames.filter(r=>r.outcome==='submitted').map(r=>r.counters?.geometry).filter(Boolean)
    if(geometry.length){
      const mean=items=>items.reduce((sum,n)=>sum+n,0)/items.length
      summary.terrainTrianglesPerFrame={
        samples:geometry.length,view:mean(geometry.map(v=>v.viewTriangles)),
        reflection:mean(geometry.map(v=>v.reflectionTriangles)),
        sun:geometry[0].sunTriangles.map((_,i)=>mean(geometry.map(v=>v.sunTriangles[i]))),
        scope:'Submitted terrain triangles only; includes instancing; not post-clip triangles, vertex invocations, GPU occupancy, or foliage.'
      }
    }
    const submittedWork=stats.frames.filter(r=>r.outcome==='submitted').map(r=>[r.endTick,...compactWork(r,Boolean(course.streamed))])
    const [scheduleSha256,controlsSha256,poseSha256,sourceSha256,observedWorkSha256,reference60PoseSha256]=await Promise.all([
      jsonHash(goal),jsonHash(flight.record),hash(poseBytes),jsonHash(manifest),jsonHash(submittedWork),
      everyTick?referencePoses(poseBytes):undefined
    ])
    timingSignal.throwIfAborted()
    const final=flight.pilot.snapshot()
    const routeEvidence=course.routeEvidence?.({start,backend,final,ticks:submittedTicks,posed,samples:stats.frames,settings})
    return {kind:course.kind,protocol:settings.id,build:manifest,sourceSha256,
      viewport,adapter,browser,graphics:{renderer:settings.mode,scene:backend.domain.id,terrain:backend.surfaceProfile,
        clouds:backend.clouds,ocean:backend.ocean,matter:backend.matter??null,sand:backend.sandProfile??null,stoneSDF:!!backend.stoneSDF,sunTaps:backend.pairedSun?4:9,
        sharedSea:!!backend.sharedSea,seaBytes:backend.seaBytes??0,tileReuse:!!warmTiles,
        performance120:!!backend.performance120,trickle:!!backend.trickle,ridgeLOD:!!backend.ridgeLOD,crownSDF:!!backend.crownSDF,packedCrowns:!!backend.packedCrowns,
        optimization:[backend.performance120&&'performance120/1',warm&&'preflight/1',backend.trickle&&'distance-stream/1',backend.clouds?.cloudSDF&&'cloud-sdf/1',
          backend.ridgeLOD&&'ridge-detail/1',backend.crownSDF&&'crown-distance/1',backend.packedCrowns&&'crown-depth/1',
          backend.headroom&&'headroom/1',backend.sharedSea&&'fft-visibility/1',
          warmTiles&&'terrain-samples/1',backend.matter&&('matter-'+backend.matter+'/1'),backend.sandProfile,backend.stoneSDF&&'shore-stones/1',
          backend.pairedSun&&'paired-sun/1'].filter(Boolean).join('+')||'reference',
        contactComposition:backend.headroom?'branch-and-range/1':'original',flora:true,contact:true,reflections:true,temporalAA:true,audio:false},
      route:{seconds,hz:settings.hz,controller:flight.record.profile,realControls:flight.record,controlSource:course.source,
        scheduleSha256,controlsSha256,poseSha256,reference60PoseSha256,observedWorkSha256,expected:goal.length,submitted:accepted,nextTick:null,
        warmupFrames:settings.warmupFrames,final,...routeEvidence},
      ...(warmTiles?{tileSamples:{warm:warmTiles,final:backend.tileSampleStats()}}:{}),
      ...(backend.tilePrefetchStats?{tilePrefetch:backend.tilePrefetchStats()}:{}),
      ...(backend.trickle?{distanceStream:backend.streamStats()}:{}),
      opening,timing,summary,definition:{...stats.definition,window:'Every measured callback in this run, including queue retries. Warmup is excluded.'},journal,workers:{GI:notes},
      pacer:{scheduledPosesPerSecond:settings.hz,callbackCapHz:everyTick?null:settings.hz,
        pacing:everyTick?'One pilot tick per available callback, retrying rejected submissions. 120 poses per simulated second. Actual submission rate depends on hardware and browser refresh.':
          'Up to one scheduled pose per animation callback; slower runs never drop a pose. The intentional rate cap is not display FPS.',
        skippedAnimationCallbacksForPacing:counts.cappedAttempts,measuredSceneCallbackSpanMs:lastRaf-firstRaf}}
  }finally{
    if(watched){page.removeEventListener('visibilitychange',hidden);signal.removeEventListener('abort',stop)}
    backend.dispose()
  }
}
