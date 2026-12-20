import {CLOUD} from '../showcase/cloud-field.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {COAST_BENCH,COAST_LEGS,COAST_SECONDS,coastBenchmarkTape,coastLeg,describeCoastRoute,runCoastBenchmark,checkCoastFunctionality} from './coast-benchmark.mjs'
import {ridgeBenchmarkSchedule} from './ridge-benchmark.mjs'
import {compareFlights} from '../showcase/ocean/visibility-pair.mjs'
import {PITCH_PROFILE} from './controller.mjs'
import {replayer} from './tape.mjs'
import {createRegion} from '../showcase/region.mjs'
import {flightDomain} from '../showcase/world-flight.mjs'
import {grassAnchor,meadowPatch,MEADOW_MAX_AGL} from '../showcase/grass-patch.mjs'
import {TREE_ROLES} from '../showcase/forest-pages.mjs'

const region=createRegion(undefined,'rocky'),heightAt=(x,z)=>Math.max(0,region.heightAt(x,z))
const domain=flightDomain(region,1,true,true)
const ticks=ridgeBenchmarkSchedule(COAST_SECONDS,coastBenchmarkTape,COAST_BENCH)
test('one 90 s Rocky V8 input tape keeps all 5,400 flight poses and safe low–high–low–high AGL',()=>{
  const sim=replayer(coastBenchmarkTape,heightAt,domain)
  const positions=ticks.map(t=>sim.advance(t).slice(0,3))
  const r=describeCoastRoute(ticks,i=>positions[i],heightAt),final=sim.pilot.snapshot()
  assert.equal(coastBenchmarkTape.profile,PITCH_PROFILE)
  assert.equal(final.tick,10800)
  assert.equal(final.contactTicks,0)
  assert.equal(final.pulses,3)
  assert.ok(final.positiveThermalTicks>2000)
  assert.equal(final.boostTicks,288)
  assert.equal(r.cameraCuts,0)
  assert.deepEqual(r.worldSizeMetres,[20000,20000])
  assert.equal(r.areaKm2,400)
  assert.ok(r.travelledMetres>3900&&r.travelledMetres<4700)
  assert.deepEqual(r.legs.map(l=>l.submitted),[1350,1350,1350,1350])
  assert.deepEqual(r.legs.map(l=>l.name),COAST_LEGS)
  const meadow=positions.filter(([x,y,z])=>y-heightAt(x,z)<MEADOW_MAX_AGL)
  assert.equal(meadow.length,r.legs[2].meadowAltitudePoses)
  assert.ok(meadow.length>=60)
  const [x,,z]=meadow[Math.floor(meadow.length/2)]
  assert.ok(meadowPatch(region,...grassAnchor(x,z)).blades.length/8>300000)
  assert.deepEqual([1,2700,2701,5400,5401,8100,8101,10800].map(coastLeg),[0,0,1,1,2,2,3,3])
  assert.throws(()=>describeCoastRoute(ticks.slice(1),i=>positions[i],heightAt),/every prescribed pose/)
  assert.throws(()=>describeCoastRoute(ticks,i=>[positions[i][0],-10,positions[i][2]],heightAt),/left its safe route/)
})

function fixture(){
  const page=new EventTarget(),abort=new AbortController(),events=[]
  let clock=0,tag=null,nextId=0,warmed=0,reject=true
  page.hidden=false
  const backend={adapter:{description:'CPU fixture only',isFallbackAdapter:false},interactiveSupported:true,
    liveMeter:{open(id){tag={id,passes:[],submissions:[]}},phase(){},end(){return tag},status:()=>({timestamps:false,reason:'Fixture without timestamps'}),
      async drain(){events.push('drain')}},
    clouds:{id:CLOUD.id,preset:'Cloudy'},ocean:{name:'clearwater-fft/1'},surfaceProfile:region.id,
    domain,heightAt,coastWorkload:{workers:4,stagesAllPlantRoles:true},setRenderLane:lane=>events.push(lane),
    prepareFlight(){events.push('prepared')},
    prepareOpeningView(){events.push('opening');return {stage:'opening-view/1',terrainCells:34,woodland:{placed:1000},
      water:'clearwater-fft/1',allPlantRoles:TREE_ROLES.length+2,meadowWorkers:4}},
    dispose(){events.push('disposed')},
    lightReceipt:()=>[{id:1,computeMs:34}],
    async frame(pose,time,opts){
      if(!opts.interactive){warmed++;assert.equal(opts.worldTick,0);return {}}
      assert.equal(warmed,COAST_BENCH.warmupFrames);assert.ok(opts.presentPermit())
      if(reject){reject=false;return {submitted:false,backpressure:true,queueDepth:2}}
      const id=++nextId,tick=opts.worldTick,n=coastLeg(tick)
      tag.submissions.push({id,at:clock+.2,label:'Main draw encode + submit',commandBuffers:1,passIds:[],foreign:0})
      return {submitted:true,submitAt:clock+.2,queueDepth:1,cloudReady:CLOUD.id,water:{tick:Math.floor(tick/2)},
        shadow:{submitted:[{},{}]},grass:{workers:4},flora:{missing:0},stream:{ready:n!==2,active:34},
        perfWork:{giReady:true,waterSteps:1-tick%2,terrainPending:n===2?5:0,foliagePending:0,meadowPending:n===2},
        perfCounters:{terrain:{cells:34,triangles:93000},grass:{draws:n===2?2:0,primaryBlades:n===2?4800:0},
          foliage:{primaryImpostors:100},geometry:{viewTriangles:93000,reflectionTriangles:93000,sunTriangles:[2000,16000]}}}
    }
  }
  return {page,backend,events,abort,options:{makeBackend:async()=>backend,viewport:[1920,1080],manifest:{version:'host test'},
    page,signal:abort.signal,frame:async s=>{s.throwIfAborted();return clock+=1000/120}}}
}

test('FFT comparison pairs full GPU frames and separates changed stream work',async()=>{
  async function record(sharedSea,hz=60){
    const f=fixture(),{liveMeter,frame}=f.backend
    Object.assign(f.backend,{sharedSea,seaBytes:sharedSea?11440132:0})
    liveMeter.status=()=>({timestamps:true})
    f.backend.frame=async(...args)=>{
      const result=await frame(...args)
      if(!result.submitted)return result
      const tag=liveMeter.end(),s=tag.submissions[0]
      function measure(name,nanos){
        const id=tag.id+'/'+tag.passes.length
        s.passIds.push(id)
        tag.passes.push({name,id,nanos,submissionId:s.id,status:nanos==null?'missing-pair':nanos?'valid':'quantized-zero'})
      }
      measure('Other',2000000)
      if(sharedSea){
        if(s.id===1)result.perfWork.terrainPending=3
        measure('FFT wave packing and visibility',s.id===2?null:0)
      }
      measure('Sky + sea color (shared)',sharedSea?500000:1000000)
      return result
    }
    return runCoastBenchmark({...f.options,hz,expectedGraphics:{matter:null,sunTaps:9,sharedSea}})
  }
  const a=await record(false),b=await record(true)
  const [r]=compareFlights(a,b).routes
  assert.equal(r.equalWorkViews,5399)
  assert.equal(r.commonTimings.views,5399)
  assert.equal(r.matchingWork.views,5398)
  assert.equal(r.matchingWork.savedPercent,50)
  assert.equal(r.matchingWork.sharedAllPassesMs,2.5)
  assert.throws(()=>compareFlights(b,a),/per-sample first/)
  b.graphics.sunTaps=4
  assert.throws(()=>compareFlights(a,b),/Different graphics/)
  b.route.poseSha256='0'.repeat(64)
  assert.throws(()=>compareFlights(a,b),/Different pose/)
  const c=await record(false,120),d=await record(true,120)
  const [both]=compareFlights(c,d).routes
  assert.equal(both.hz,120)
  assert.equal(both.submitted,10800)
  assert.equal(both.commonTimings.views,10799)
  assert.equal(both.matchingWork.views,10798)
  assert.throws(()=>compareFlights(a,d),/Different protocol/)
})

test('120 Hz Rocky follows 10,800 ticks while keeping 5,400 FFT updates and the original 60 Hz trajectory',async()=>{
  const f=fixture(),baseline=await runCoastBenchmark(fixture().options)
  const expectedGraphics={matter:'adaptive',sunTaps:9,performance120:true,cloudSDF:true}
  Object.assign(f.backend,{performance120:true,matter:'adaptive'})
  f.backend.clouds.cloudSDF=true
  f.backend.tilePrefetchStats=()=>({completed:7})
  const r=await runCoastBenchmark({...f.options,hz:120,expectedGraphics})
  assert.equal(r.functionality.passed,true)
  assert.equal(r.graphics.performance120,true)
  assert.deepEqual(r.tilePrefetch,{completed:7})
  assert.ok(!('tilePrefetch' in baseline))
  assert.ok(r.graphics.optimization.includes('cloud-sdf/1'))
  assert.equal(checkCoastFunctionality(r,{...expectedGraphics,performance120:false}).passed,false)
  assert.equal(checkCoastFunctionality(r,{...expectedGraphics,cloudSDF:false}).passed,false)
  assert.equal(r.route.pinnedScene.hz,120)
  assert.equal(r.route.pinnedScene.id,r.protocol)
  assert.notEqual(r.protocol,COAST_BENCH.id)
  assert.equal(r.route.reference60PoseSha256,baseline.route.poseSha256)
  assert.deepEqual(r.route.final,baseline.route.final)
  assert.deepEqual(r.route.legs.map(q=>q.submitted),[2700,2700,2700,2700])
  assert.equal(r.route.legs[0].queueRejected,1)
  assert.equal(r.route.legs[2].meadowPendingFrames,2700)
  assert.equal(r.route.submitted,10800)
  assert.equal(r.summary.submitted.count,10799)
  assert.ok(Math.abs(r.summary.submitted.fps-120)<1e-6)
  assert.equal(r.timing.gpuFrameTotalsComplete,false)
  assert.equal(r.timing.gpuSampleCoverage,0)
  const fft=r.journal.columns.frames.indexOf('FFT-steps')
  assert.ok(r.journal.frames.slice(1).every((row,i)=>row[1]===i+1&&row[fft]===i%2))
  assert.equal(r.functionality.checks.find(c=>c.name==='FFT ocean').observed.activeFrames,5400)
  // A shifted series with the correct number of FFT updates still fails.
  r.journal.frames[1][fft]=1;r.journal.frames[2][fft]=0
  assert.deepEqual(checkCoastFunctionality(r,expectedGraphics).checks.filter(c=>!c.passed).map(c=>c.name),['FFT ocean'])
})

test('streamed receipt keeps ordered poses, partial page upgrades, worker waits, and backpressure separate',async()=>{
  const f=fixture()
  Object.assign(f.backend,{matter:'adaptive',pairedSun:true})
  const expectedGraphics={matter:'adaptive',sunTaps:4}
  const r=await runCoastBenchmark({...f.options,expectedGraphics})
  assert.equal(r.functionality.passed,true)
  assert.equal(r.functionality.checks.length,10)
  const streamed={...r,graphics:{...r.graphics,trickle:true},opening:{...r.opening,
    preflight:{directions:6,stable:2},resident:{pages:1600},stream:{pending:0}},
    distanceStream:{terrain:{delayed:1},plants:{misses:0},meadow:{late:1,uncovered:1}}}
  const failure=checkCoastFunctionality(streamed,expectedGraphics)
  assert.deepEqual(failure.checks.filter(c=>!c.passed).map(c=>c.name),['Distance streaming','Meadow coverage'])
  assert.equal(failure.checks.find(c=>c.name==='Meadow coverage').observed.uncovered,1)
  streamed.opening.stream.pending=1
  assert.ok(!checkCoastFunctionality(streamed,expectedGraphics).checks.find(c=>c.name==='Preflight residency').passed)
  assert.equal(checkCoastFunctionality(r,{matter:null,sunTaps:9}).passed,false)
  assert.equal(checkCoastFunctionality(r,{...expectedGraphics,sharedSea:true}).passed,false)
  assert.equal(checkCoastFunctionality(r,{...expectedGraphics,tileReuse:true}).passed,false)
  assert.equal(r.graphics.tileReuse,false)
  assert.equal(r.graphics.sharedSea,false)
  assert.equal(r.graphics.seaBytes,0)
  const {columns,frames,names}=r.journal
  const submitted=frames.find(row=>names[row[columns.frames.indexOf('outcome')]]==='submitted')
  for(const [column,label] of [['near-sun-terrain-triangles','Near shadows'],['reflection-terrain-triangles','Reflections'],
    ['FFT-steps','FFT ocean'],['gi-ready','Irradiance'],['world-tick','Route']]){
    const i=columns.frames.indexOf(column),before=submitted[i]
    submitted[i]=0
    const verdict=checkCoastFunctionality(r,expectedGraphics)
    assert.deepEqual(verdict.checks.filter(c=>!c.passed).map(c=>c.name),[label])
    submitted[i]=before
  }
  assert.equal(r.graphics.matter,'adaptive')
  assert.equal(r.graphics.sunTaps,4)
  assert.equal(r.graphics.optimization,'matter-adaptive/1+paired-sun/1')
  assert.deepEqual(f.events,['resident','prepared','opening','drain','disposed'])
  assert.equal(r.protocol,COAST_BENCH.id)
  assert.equal(r.route.expected,5400);assert.equal(r.route.submitted,5400)
  assert.equal(r.route.legs[0].queueRejected,1)
  assert.equal(r.route.legs[2].terrainPendingFrames,1350)
  assert.equal(r.route.legs[2].meadowPendingFrames,1350)
  assert.equal(r.route.meadow.drawnFrames,1350)
  assert.equal(r.timing.gpuPassTimingsAvailable,false)
  assert.equal(r.timing.fullWorkload,true)
  assert.equal(r.opening.allPlantRoles,TREE_ROLES.length+2)
  assert.ok(r.journal.columns.frames.includes('visible-terrain-cells'))
  assert.deepEqual(r.journal.frames[0].slice(0,2),[1,2])
  assert.deepEqual(r.journal.frames[1].slice(0,2),[2,2])
  assert.equal(r.journal.submissions.length,5400)
  assert.deepEqual(r.workers.GI,[{id:1,computeMs:34,observed:'before timing'}])
})
test('fixed Rocky benchmark disallows styling variants, partial opening and hidden timing',async()=>{
  const off=fixture()
  off.backend.clouds={id:CLOUD.id+'+underbase-both',preset:'Cloudy'}
  await assert.rejects(runCoastBenchmark(off.options),/fixed Rocky/)
  assert.deepEqual(off.events,['disposed'])
  const noPlants=fixture()
  noPlants.backend.prepareOpeningView=()=>({stage:'opening-view/1',terrainCells:34,woodland:{placed:1000},
    water:'clearwater-fft/1',allPlantRoles:TREE_ROLES.length,meadowWorkers:4})
  await assert.rejects(runCoastBenchmark(noPlants.options),/missing the populated world or FFT/)
  const hidden=fixture()
  hidden.options.frame=async()=>{
    hidden.page.hidden=true
    hidden.page.dispatchEvent(new Event('visibilitychange'))
    return 20
  }
  await assert.rejects(runCoastBenchmark(hidden.options),/Partial timing discarded/)
  assert.deepEqual(hidden.events,['resident','prepared','opening','disposed'])
  const bad=fixture()
  bad.options.viewport=[3840,2160]
  await assert.rejects(runCoastBenchmark(bad.options),/unexpected internal extent/)
  assert.deepEqual(bad.events,[])
})
