import {check120} from './target-120.mjs'
import {CLOUD} from '../showcase/cloud-field.mjs'
import pinned from './coast-benchmark-controls.json' with {type:'json'}
import {RIDGE_BENCH,benchmarkProfile,runFlightBenchmark} from './ridge-benchmark.mjs'
import {SIM_HZ,PITCH_PROFILE} from './controller.mjs'
import {WORLD} from '../showcase/region.mjs'
import {MEADOW_MAX_AGL} from '../showcase/grass-patch.mjs'
import {TREE_ROLES} from '../showcase/forest-pages.mjs'

export const COAST_SECONDS=90
export const COAST_BENCH=Object.freeze({...RIDGE_BENCH,id:'cloudsurf-rocky-continuous/1',
  duration:Object.freeze([COAST_SECONDS]),surface:'resident-coastal-rocky/1',workers:4,seed:WORLD.seed})
export const COAST_LEGS=Object.freeze(['Low · wooded approach','High · first ridge',
  'Low · valley crossing','High · outward survey'])
const legTicks=COAST_SECONDS*SIM_HZ/COAST_LEGS.length
export function coastLeg(tick){
  return Math.max(0,Math.min(COAST_LEGS.length-1,Math.floor((tick-1)/legTicks)))
}
export function describeCoastRoute(ticks,position,heightAt,hz=COAST_BENCH.hz){
  if((hz!==COAST_BENCH.hz&&hz!==SIM_HZ)||ticks.length!==COAST_SECONDS*hz||ticks.some((t,i)=>t!==(i+1)*SIM_HZ/hz))
    throw Error('The 90 s coast launch did not submit every prescribed pose')
  const legs=COAST_LEGS.map((name,i)=>({name,startSeconds:i*legTicks/SIM_HZ,
    endSeconds:(i+1)*legTicks/SIM_HZ,values:[],distanceMetres:0,meadowAltitudePoses:0}))
  let last=null
  ticks.forEach((tick,i)=>{
    const p=position(i),[x,y,z]=p,h=heightAt(x,z),agl=y-h,leg=legs[coastLeg(tick)]
    if(!p.every(Number.isFinite)||!Number.isFinite(h)||agl<10||x<=WORLD.x0||x>=WORLD.x1||z<=WORLD.z0||z>=WORLD.z1)
      throw Error('Rocky benchmark flight left its safe route at tick '+tick)
    leg.values.push(agl)
    if(agl<MEADOW_MAX_AGL)leg.meadowAltitudePoses++
    if(last)leg.distanceMetres+=Math.hypot(x-last[0],y-last[1],z-last[2])
    last=p
  })
  const measured=legs.map(({values,...rest})=>{
    values.sort((a,b)=>a-b)
    const middle=values.length/2
    return {...rest,submitted:values.length,minAGL:values[0],maxAGL:values.at(-1),
      medianAGL:(values[Math.floor(middle)]+values[Math.ceil(middle)-1])/2}
  })
  if(!(measured[1].medianAGL>measured[0].medianAGL+130&&
       measured[1].medianAGL>measured[2].medianAGL+130&&
       measured[3].medianAGL>measured[2].medianAGL+160&&
       measured[0].minAGL<100&&measured[2].meadowAltitudePoses>=hz/2))
    throw Error('The Rocky flight did not retain its low–high–low–high altitude profile')
  return {worldSizeMetres:[WORLD.size,WORLD.size],areaKm2:WORLD.areaKm2,legs:measured,
    travelledMetres:measured.reduce((sum,q)=>sum+q.distanceMetres,0),cameraCuts:0}
}

const course=Object.freeze({
  title:'Rocky coast',kind:'cloudsurf-rocky-performance/1',streamed:true,
  source:'one continuous recorded V8 wing flight with two native thermals and three short boost inputs',
  domain:backend=>backend.domain,
  checkScene(backend){
    if(backend.surfaceProfile!==COAST_BENCH.surface||backend.domain?.environment.seed!==COAST_BENCH.seed||
      backend.domain?.site!=='ridge'||backend.clouds?.id!==CLOUD.id||backend.clouds?.preset!=='Cloudy'||
      backend.ocean?.name!=='clearwater-fft/1'||backend.coastWorkload?.workers!==4||
      !backend.coastWorkload?.stagesAllPlantRoles)
      throw Error('This run needs the fixed Rocky 20 km, full vegetation, four-worker, Cloudy and FFT profile.')
  },
  checkOpening(opening){
    if(opening.stage!=='opening-view/1'||!(opening.terrainCells>0)||
      !(opening.woodland?.placed>0)||opening.water!=='clearwater-fft/1'||
      opening.allPlantRoles!==TREE_ROLES.length+2||opening.meadowWorkers!==COAST_BENCH.workers)
      throw Error('The timed Rocky opening is missing the populated world or FFT.')
  },
  checkFrame(outcome,tick){
    if(!(outcome.stream?.active>0)||outcome.grass?.workers!==COAST_BENCH.workers)
      throw Error('Missing visible Rocky terrain or meadow worker receipt at world tick '+tick)
    // Optional fine streaming jobs can run just as they do in play. Their
    // pending counters are exported; a missing crown role fails in the shared runner.
  },
  routeEvidence({backend,final,ticks,posed,samples,settings}){
    if(final.contactTicks||final.pulses!==3)
      throw Error('The fixed Rocky tape no longer follows the verified wing physics')
    const path=describeCoastRoute(ticks,i=>[posed.getFloat64(i*72+8,true),posed.getFloat64(i*72+16,true),posed.getFloat64(i*72+24,true)],
      backend.heightAt,settings.hz)
    const pressure=path.legs.map(()=>({terrainPendingFrames:0,meadowPendingFrames:0,queueRejected:0}))
    for(const frame of samples){
      const p=pressure[coastLeg(frame.endTick)]
      if(frame.outcome==='queue backpressure')p.queueRejected++
      if(frame.outcome!=='submitted')continue
      if(frame.work?.terrainPending>0)p.terrainPendingFrames++
      if(frame.work?.meadowPending)p.meadowPendingFrames++
    }
    path.legs.forEach((leg,i)=>Object.assign(leg,pressure[i]))
    path.meadow={altitudeLimitMetres:MEADOW_MAX_AGL,drawnFrames:samples.filter(f=>f.outcome==='submitted'&&f.counters?.grass?.draws>0).length,
      completedPatches:samples.filter(f=>f.outcome==='submitted'&&f.worker).map(f=>({tick:f.endTick,...f.worker}))}
    path.pinnedScene={...settings,foliageRoles:TREE_ROLES.length+2,camera:'pilot pose, 53.13° vertical',thermalVision:false,cloudDiagnostics:false}
    return path
  }
})
export const coastBenchmarkTape=pinned
// Inspect completed submissions only, after the GPU meter has drained.
// Backpressure can retry a pose. Optional streaming can finish on different ticks.
export function checkCoastFunctionality(report,expected){
  const {route,summary,graphics,opening,journal}=report
  const columns=journal.columns.frames
  const index=name=>{
    const i=columns.indexOf(name)
    if(i<0)throw Error('Missing Rocky benchmark column '+name)
    return i
  }
  const outcome=index('outcome'),tick=index('world-tick')
  const frames=journal.frames.filter(row=>journal.names[row[outcome]]==='submitted')
  const count=name=>{
    const i=index(name)
    return frames.filter(row=>row[i]>0).length
  }
  const profile=benchmarkProfile(COAST_BENCH,route.hz===SIM_HZ?SIM_HZ:COAST_BENCH.hz)
  const total=COAST_SECONDS*profile.hz,step=SIM_HZ/profile.hz
  const cloudSDF=!!graphics.clouds?.cloudSDF
  const checks=[]
  const check=(name,passed,observed)=>checks.push({name,passed:Boolean(passed),observed})
  check('Renderer',report.adapter.isFallbackAdapter===false&&graphics.renderer==='resident'&&
    graphics.terrain===COAST_BENCH.surface&&graphics.matter===expected.matter&&graphics.sunTaps===expected.sunTaps&&
    Boolean(graphics.sharedSea)===Boolean(expected.sharedSea)&&Boolean(graphics.tileReuse)===Boolean(expected.tileReuse)&&
    Boolean(graphics.performance120)===Boolean(expected.performance120)&&
    (expected.cloudSDF===undefined||cloudSDF===expected.cloudSDF)&&
    report.viewport[0]===COAST_BENCH.width&&report.viewport[1]===COAST_BENCH.height,
    {renderer:graphics.renderer,matter:graphics.matter,sunTaps:graphics.sunTaps,sharedSea:graphics.sharedSea,
      tileReuse:graphics.tileReuse,performance120:graphics.performance120,cloudSDF,viewport:report.viewport,expected})
  check('Route',report.protocol===profile.id&&route.hz===profile.hz&&route.pinnedScene?.hz===profile.hz&&
    frames.length===total&&route.expected===total&&route.submitted===total&&summary.accepted===total&&
    frames.every((row,i)=>row[tick]===(i+1)*step)&&route.cameraCuts===0&&
    route.legs.length===4&&route.legs.every(leg=>leg.submitted===total/4),
    {hz:route.hz,poses:frames.length,legs:route.legs.map(leg=>leg.submitted),cameraCuts:route.cameraCuts})
  const {pulses,contactTicks,positiveThermalTicks}=route.final
  check('Flight controls',route.final.tick===COAST_SECONDS*SIM_HZ&&pulses===3&&contactTicks===0&&positiveThermalTicks>0,
    {pulses,contactTicks,positiveThermalTicks})
  for(const [name,column] of [['Terrain','view-terrain-triangles'],['Reflections','reflection-terrain-triangles'],
    ['Near shadows','near-sun-terrain-triangles'],['Far shadows','far-sun-terrain-triangles'],['Irradiance','gi-ready']]){
    const active=count(column)
    check(name,active===total,{activeFrames:active})
  }
  const crowns=count('primary-impostors'),grass=count('meadow-draws')
  check('Vegetation',opening.woodland.placed>0&&opening.meadowWorkers===COAST_BENCH.workers&&
    crowns>0&&grass>0&&count('grass-blades')>0,{woodlandFrames:crowns,meadowFrames:grass})
  // Ocean time is 60 Hz at both presentation rates. Validate the exact
  // 0/1 cadence on submitted frames independently of the route tick check.
  const fft=index('FFT-steps'),ocean=count('FFT-steps')
  check('FFT ocean',graphics.ocean.name==='clearwater-fft/1'&&ocean===COAST_SECONDS*60&&
    frames.every((row,i)=>row[fft]===Number(((i+1)*step)%2===0)),{activeFrames:ocean})
  if(graphics.trickle||report.distanceStream){
    const s=report.distanceStream
    check('Preflight residency',opening.preflight?.stable>=2&&opening.stream?.pending===0&&
      opening.resident?.pages===WORLD.side**2&&opening.preflight?.directions===6,
      {pages:opening.resident?.pages,pending:opening.stream?.pending,stable:opening.preflight?.stable})
    check('Distance streaming',s?.plants?.misses===0&&s?.terrain?.delayed===0&&
      !s?.stones?.misses&&count('compulsory-terrain-builds')===0&&count('terrain-pending')===0,
      {terrainLate:s?.terrain?.delayed,plantMisses:s?.plants?.misses,stoneMisses:s?.stones?.misses,
        pendingFrames:count('terrain-pending'),compulsory:count('compulsory-terrain-builds')})
    const low=route.legs.reduce((sum,leg)=>sum+leg.meadowAltitudePoses,0)
    check('Meadow coverage',low>0&&grass===low&&count('meadow-pending')===0&&
      s?.meadow?.late===0&&s?.meadow?.uncovered===0,
      {low,drawn:grass,pending:count('meadow-pending'),late:s?.meadow?.late,uncovered:s?.meadow?.uncovered})
  }
  return {kind:'cloudsurf-rocky-functionality/1',passed:checks.every(c=>c.passed),checks}
}
export async function runCoastBenchmark({expectedGraphics={matter:null,sunTaps:9},...options}){
  if(pinned.profile!==PITCH_PROFILE||pinned.ticks!==COAST_SECONDS*SIM_HZ)throw Error('Invalid pinned coast flight')
  const report=await runFlightBenchmark({...options,record:pinned,seconds:COAST_SECONDS,settings:COAST_BENCH,course})
  report.functionality=checkCoastFunctionality(report,expectedGraphics)
  if(report.route.hz===SIM_HZ)report.budget120=check120(report)
  return report
}
