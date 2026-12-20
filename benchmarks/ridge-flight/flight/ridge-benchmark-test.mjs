import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {RIDGE_BENCH,decideRidgeRun,encodeBenchmarkJournal,ridgeBenchmarkSchedule,runRidgeBenchmark} from './ridge-benchmark.mjs'
const record=JSON.parse(await readFile(new URL('./ridge-flight-controls.json',import.meta.url),'utf8'))
const terrain='ridge-authored-in-cloudsurf/1'
function fixture(){
  const page=new EventTarget()
  page.hidden=false
  const abort=new AbortController(),done=[],sampled=[],phases=[]
  let clock=0,pass=null,submission=0,frames=0,rejects=0,ready=0
  const meter={
    open(id){pass={id,passes:[],submissions:[]}},
    phase(name){phases.push(name)},
    end(){return pass},
    status(){return {timestamps:true}},
    async drain(ms){assert.equal(ms,2000);done.push('readback')}
  }
  const backend={adapter:{description:'Synthetic CPU receipt for unit testing',isFallbackAdapter:false},liveMeter:meter,
    interactiveSupported:true,clouds:{preset:'Cloudy'},ocean:{name:'clearwater-fft/1'},surfaceProfile:terrain,domain:{id:terrain},
    heightAt:()=>0,setRenderLane:mode=>done.push(mode),
    dispose(){done.push('disposed')},
    async prepareFlight(start){assert.equal(start.worldTick,0);done.push('assets')},
    async prepareOpeningView(start){assert.equal(start.worldTick,0);done.push('opening')
      return {terrainBatches:17,flora:{readyWorldSpecies:5},grass:{primaryBlades:11000},water:'clearwater-fft/1'}
    },
    async frame(pose,time,flags){
      assert.equal(pose.length,8)
      if(!flags.interactive){frames++;assert.equal(flags.worldTick,0);return {}}
      assert.equal(frames,RIDGE_BENCH.warmupFrames)
      assert.ok(flags.presentPermit());assert.equal(time,flags.worldTick/120)
      if(flags.worldTick===4&&rejects++===0)return {submitted:false,backpressure:true,queueDepth:2}
      const id=++submission,pid=pass.id+'/0'
      pass.submissions.push({id,at:clock+.3,label:'Main draw encode + submit',commandBuffers:1,passIds:[pid],foreign:0})
      pass.passes.push({id:pid,submissionId:id,name:'Temporal resolve + grade',phase:'Main draw encode + submit',
        kind:'raster',status:'valid',nanos:33000,query:[1,Math.floor(id/12),id%12*2]})
      return {submitted:true,submitAt:clock+.3,queueDepth:1,water:{tick:Math.floor(flags.worldTick/2)},cloudReady:true,
        shadow:{submitted:[{},{}]},flora:{missing:0},grass:{draws:2},
        perfWork:{giReady:true,giAge:9,waterSteps:1-flags.worldTick%2},perfCounters:{terrain:{batches:17,triangles:777,upgradeVertices:77,vertexBudgetDeferred:2},
          geometry:{viewTriangles:333,reflectionTriangles:99,sunTriangles:[44,55]},
          foliage:{crownVisits:12,instanceUploadBytes:0,instanceReusedBytes:66}}}
    },
    lightReceipt:()=>[{id:1,workerComputeMs:5,requestToResultMs:8}]
  }
  const options={makeBackend:async()=>backend,record,manifest:{revision:record.worldRevision,FFT:{exactKernels:12}},
    seconds:93,signal:abort.signal,page,
    frame:async signal=>{signal.throwIfAborted();return clock+=1000/144},
    onReady(){ready++},
    onSample({tick,accepted}){sampled.push([tick,accepted])}}
  return {options,backend,page,abort,done,sampled,phases,get ready(){return ready}}
}
test('full Ridge benchmark records 5,580 real pilot poses with no skips, owned submissions and separate timing scopes',async()=>{
  const f=fixture(),r=await runRidgeBenchmark(f.options)
  assert.equal(f.ready,1)
  assert.deepEqual(f.done,['resident','assets','opening','readback','disposed'])
  assert.equal(r.route.expected,5580)
  assert.equal(r.route.submitted,5580)
  assert.equal(r.route.final.tick,11160)
  assert.equal(r.route.controller,record.profile)
  for(const k of ['scheduleSha256','controlsSha256','poseSha256','observedWorkSha256'])assert.match(r.route[k],/^[a-f0-9]{64}$/)
  assert.ok(r.timing.fullWorkload&&r.timing.gpuFrameTotalsComplete&&r.timing.submissionCadenceAvailable)
  assert.equal(r.summary.accepted,5580);assert.equal(r.summary.rejected,1)
  assert.equal(r.summary.submitted.count,5579)
  assert.ok(r.summary.submitted.low01>0)
  assert.equal(r.summary.gpu.complete,5580)
  assert.ok(r.pacer.skippedAnimationCallbacksForPacing>5000)
  assert.deepEqual(r.journal.frames.slice(0,4).map(x=>x.slice(0,2)),[[1,2],[2,4],[3,4],[4,6]])
  assert.deepEqual(r.journal.submissions.slice(0,4).map(x=>x.slice(0,2)),[[1,1],[3,2],[4,3],[5,4]])
  const col=name=>r.journal.columns.frames.indexOf(name)
  assert.equal(r.journal.frames[0][col('terrain-triangles')],777)
  assert.equal(r.journal.frames[0][col('view-terrain-triangles')],333)
  assert.equal(r.journal.frames[0][col('reflection-terrain-triangles')],99)
  assert.equal(r.journal.frames[0][col('near-sun-terrain-triangles')],44)
  assert.equal(r.journal.frames[0][col('far-sun-terrain-triangles')],55)
  assert.equal(r.journal.frames[0][col('instance-upload-bytes')],0)
  assert.equal(r.journal.frames[0][col('instance-reused-bytes')],66)
  assert.equal(r.journal.frames[0][col('terrain-upgrade-vertices')],77)
  assert.equal(r.journal.frames[1][col('view-terrain-triangles')],null)
  assert.ok(r.journal.frames.every(x=>x.length===r.journal.columns.frames.length))
  assert.equal(r.journal.frames.length,5581)
  assert.equal(r.journal.gpuPasses.length,5580)
  assert.ok(f.phases.includes('Recorded input + pilot fixed-step pose'))
  assert.deepEqual(r.workers.GI,[{id:1,workerComputeMs:5,requestToResultMs:8,observed:'before timing'}])
  const again=fixture(),r2=await runRidgeBenchmark(again.options)
  assert.equal(r.route.poseSha256,r2.route.poseSha256)
  assert.equal(r.sourceSha256,r2.sourceSha256)
})
test('120 Hz Ridge measures every pilot step, retains the 60 Hz poses and counts queue stalls in actual cadence',async()=>{
  const f=fixture(),baseline=await runRidgeBenchmark(fixture().options)
  const frame=f.backend.frame
  let previous
  f.backend.frame=async(pose,time,flags)=>{
    const result=await frame(pose,time,flags)
    if(result.submitted){
      assert.notDeepEqual(pose,previous)
      previous=pose
    }
    return result
  }
  const r=await runRidgeBenchmark({...f.options,hz:120})
  assert.notEqual(r.protocol,baseline.protocol)
  assert.equal(baseline.budget120,undefined)
  assert.equal(r.budget120.verdict,'over budget')
  const gap=r.budget120.largestSubmissionGaps[0]
  assert.equal(gap.tick,4)
  assert.equal(gap.retries,1)
  assert.equal(gap.intervalMs,13.889)
  assert.deepEqual(gap.gpuPass,{name:'Temporal resolve + grade',ms:.033})
  assert.equal(r.route.hz,120)
  assert.equal(r.route.expected,11160)
  assert.equal(r.route.submitted,11160)
  assert.deepEqual(r.route.final,baseline.route.final)
  assert.equal(r.route.reference60PoseSha256,baseline.route.poseSha256)
  assert.equal(r.route.controlsSha256,baseline.route.controlsSha256)
  assert.notEqual(r.route.poseSha256,baseline.route.poseSha256)
  assert.notEqual(r.route.scheduleSha256,baseline.route.scheduleSha256)
  assert.equal(r.pacer.callbackCapHz,null)
  assert.equal(r.pacer.skippedAnimationCallbacksForPacing,0)
  assert.equal(r.summary.submitted.count,11159)
  assert.equal(r.summary.rejected,1)
  assert.equal(r.summary.gpu.complete,11160)
  assert.equal(r.timing.gpuSampleCoverage,1)
  assert.equal(r.timing.gpuFrameTotalsComplete,true)
  assert.ok(Math.abs(r.summary.submitted.fps-144*11159/11160)<1e-6)
  const {frames,columns,names}=r.journal,fft=columns.frames.indexOf('FFT-steps')
  const submitted=frames.filter(row=>names[row[7]]==='submitted')
  assert.ok(submitted.every((row,i)=>row[1]===i+1&&row[fft]===i%2))
  assert.deepEqual(frames.slice(0,6).map(row=>row[1]),[1,2,3,4,4,5])
  assert.equal(submitted[3][6]-submitted[2][6],13889)
})
test('120 Hz diagnostic reports slower callbacks faithfully, rejects bad FFT receipts and unsupported rates',async()=>{
  const slow=fixture()
  // Deliver one of every two fixture callbacks (72 Hz).
  const next=slow.options.frame
  const r=await runRidgeBenchmark({...slow.options,hz:120,seconds:30,frame:async s=>{await next(s);return next(s)}})
  assert.equal(r.route.submitted,3600)
  assert.equal(r.timing.fullWorkload,false)
  assert.ok(r.summary.submitted.fps>71&&r.summary.submitted.fps<72)
  for(const field of ['tick','steps']){
    const f=fixture(),frame=f.backend.frame
    f.backend.frame=async(...args)=>{
      const result=await frame(...args)
      if(result.submitted){
        if(field==='tick')result.water.tick++
        else result.perfWork.waterSteps++
      }
      return result
    }
    await assert.rejects(runRidgeBenchmark({...f.options,hz:120}),/FFT receipt at world tick 1/)
    assert.equal(f.done.at(-1),'disposed')
  }
  const bad=fixture()
  for(const hz of [0,30,90,144,'120',NaN])await assert.rejects(runRidgeBenchmark({...bad.options,hz}),/Unsupported/)
  assert.deepEqual(bad.done,[])
})
test('benchmark rejects hidden timing and incomplete opening work; background can still prepare',async()=>{
  const f=fixture()
  f.page.hidden=true
  f.options.frame=async()=>{f.page.hidden=true;f.page.dispatchEvent(new Event('visibilitychange'));return 16}
  const pending=runRidgeBenchmark({...f.options,seconds:30})
  await new Promise(r=>setImmediate(r));assert.ok(f.done.includes('opening'));assert.equal(f.ready,0)
  f.page.hidden=false;f.page.dispatchEvent(new Event('visibilitychange'))
  await assert.rejects(pending,/Partial timing discarded/)
  assert.equal(f.done.at(-1),'disposed')
  const missing=fixture()
  missing.backend.prepareOpeningView=()=>({terrainBatches:17,flora:{readyWorldSpecies:4}})
  await assert.rejects(runRidgeBenchmark(missing.options),/missing required/)
  assert.equal(missing.done.at(-1),'disposed')
})
test('timing journal rejects stale IDs and does not qualify partial, fallback or short results as a full hardware run',()=>{
  const first={id:1,gpu:{id:1,submissions:[{id:2,passIds:['1/0']}],
    passes:[{id:'1/0',submissionId:2}]},cpu:[]}
  const next={...first,id:2,gpu:{...first.gpu,id:2,passes:[{id:'2/0',submissionId:2}]}}
  assert.throws(()=>encodeBenchmarkJournal({frames:[first,next]}),/Repeated GPU submission/)
  assert.throws(()=>encodeBenchmarkJournal({frames:[{...first,gpu:{...first.gpu,passes:[{id:'1/0',submissionId:7}]}}]}),/not tied/)
  assert.throws(()=>encodeBenchmarkJournal({frames:[next]}),/Incomplete/)
  assert.throws(()=>ridgeBenchmarkSchedule(15,record),/Unsupported/)
  const summary={accepted:3,submitted:{count:2},skipped:0,gpu:{status:{timestamps:true},complete:2}}
  const fallback=decideRidgeRun({summary,renderer:'resident',goal:[2,4,6],submitted:3,poseOrder:[2,4,6],
    seconds:30,settings:RIDGE_BENCH,passCounts:{capped:1},adapter:{isFallbackAdapter:true}})
  assert.equal(fallback.fullWorkload,false)
  assert.equal(fallback.gpuPassTimingsAvailable,false)
  const partial=decideRidgeRun({summary,renderer:'resident',goal:[2,4,6],submitted:3,poseOrder:[2,4,6],
    seconds:93,settings:RIDGE_BENCH,passCounts:{capped:1},adapter:{isFallbackAdapter:false}})
  assert.equal(partial.gpuPassTimingsAvailable,true)
  assert.equal(partial.gpuFrameTotalsComplete,false)
  assert.equal(partial.gpuSampleCoverage,2/3)
})

test('preparation stages separate opening, visible gate, and progressively checked untimed warm-up',async()=>{
  const f=fixture(),status=[]
  f.options.progress=(label,flags)=>status.push([label,flags])
  f.options.onWarming=()=>status.push(['warm-up frame revealed'])
  f.page.hidden=true
  const pending=runRidgeBenchmark({...f.options,seconds:30})
  await new Promise(r=>setImmediate(r))
  assert.ok(f.done.includes('opening'))
  assert.equal(status.at(-1)[1].waitingForFocus,true)
  assert.equal(f.ready,0)
  f.page.hidden=false;f.page.dispatchEvent(new Event('visibilitychange'))
  await pending
  assert.ok(status.some(([label])=>label==='warm-up frame revealed'))
  assert.ok(status.some(([label])=>label.includes('60 / 60 untimed frames')))
  assert.equal(f.ready,1)
})

test('a stalled driver cannot trap loading; a late fresh renderer is disposed, and foreground waits do not tick the watchdog',async()=>{
  const {awaitPreparation,watchPreparation}=await import('./load-tasks.mjs')
  const f=fixture(),pending=new Map(),labels=[]
  let id=0,open,discarded=0
  const guard=watchPreparation(f.abort,label=>labels.push(label),{
    schedule:fn=>{pending.set(++id,fn);return id},unschedule:id=>pending.delete(id)
  })
  const ready=awaitPreparation(f.abort.signal,()=>new Promise(r=>{open=r}),()=>discarded++)
  await Promise.resolve()
  guard.note('Waiting for the foreground',{waitingForFocus:true})
  assert.equal(pending.size,0)
  guard.note('Retiring title scenery…')
  guard.note('Opening Ridge WebGPU…')
  assert.equal(pending.size,1)
  pending.values().next().value()
  await assert.rejects(ready,/preparation stalled: Opening Ridge WebGPU/)
  open({})
  await new Promise(r=>setImmediate(r))
  assert.equal(discarded,1)
  guard.hold();assert.equal(pending.size,0)
  assert.deepEqual(labels,['Waiting for the foreground','Retiring title scenery…','Opening Ridge WebGPU…'])
})

test('a held first GPU opening is cancelled and its exact backend is disposed',async()=>{
  const f=fixture()
  f.backend.prepareOpeningView=()=>new Promise(()=>{})
  const stages=[]
  f.options.progress=label=>stages.push(label)
  const held=runRidgeBenchmark(f.options)
  await new Promise(r=>setImmediate(r))
  assert.equal(stages.at(-1),'Submitting the first complete Ridge frame…')
  f.abort.abort(new DOMException('Stopped during opening','AbortError'))
  await assert.rejects(held,/Stopped during opening/)
  assert.equal(f.done.at(-1),'disposed')
  assert.equal(f.ready,0)
})
