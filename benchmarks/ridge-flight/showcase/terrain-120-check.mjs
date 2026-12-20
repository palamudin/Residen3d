// CPU-only parity and cost of the two planners. Uses real camera and
// controls. Timers include terrain generation and exclude GPU uploads,
// per-upload hashing, assertions and flight/camera simulation.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createRegion} from './region.mjs'
import {createTerrainPager,visibleCellIds,geometricError} from './cells.mjs'
import {sunFrames} from './lighting/sun-frame.mjs'
import {flightDomain} from './world-flight.mjs'
import {createResidentCamera} from '../graph/camera-bridge.mjs'
import {replayer} from '../flight/tape.mjs'
import {COAST_BENCH,coastBenchmarkTape,COAST_SECONDS} from '../flight/coast-benchmark.mjs'
import {SIM_HZ} from '../flight/controller.mjs'

const hz=Number(process.argv[2]??SIM_HZ)
assert.ok(hz===60||hz===120)
const region=createRegion(COAST_BENCH.seed,'rocky')
const heightAt=(x,z)=>Math.max(0,region.heightAt(x,z))
const flight=replayer(coastBenchmarkTape,heightAt,flightDomain(region,1,true,true,'ridge'))
const camera=await createResidentCamera(readFileSync(new URL('../graph/camera.wasm',import.meta.url)),
  COAST_BENCH.width,COAST_BENCH.height,{near:.8,far:34000})
function lane(performance120){
  const hash=createHash('sha256'),times=[],uploads=[],releases=[]
  const pager=createTerrainPager(region,{tileReuse:true,performance120,upload(g){
    uploads.push(g)
    return g.id*256+g.lod*16+g.mask
  },release:id=>releases.push(id)})
  let launchMs,launchSamples
  function plan(pose,views,warm){
    const start=performance.now()
    const p=pager.plan(pose[0],pose[2],views,{warm,viewCount:2})
    if(!warm)times.push(performance.now()-start)
    else {launchMs=performance.now()-start;launchSamples=pager.prefetchStats?.()}
    for(const g of uploads)hash.update(JSON.stringify([g.id,g.lod,g.mask,g.stride,g.low,g.high])).update(g.float).update(g.index)
    const result={...p,uploaded:uploads.length,releases:releases.slice()}
    uploads.length=0;releases.length=0
    return result
  }
  function report(){
    times.sort((a,b)=>a-b)
    const p=q=>times[Math.ceil(q*times.length)-1]
    return {launchMs,launchSamples,count:times.length,mean:times.reduce((sum,v)=>sum+v,0)/times.length,p50:p(.5),p95:p(.95),p99:p(.99),
      p999:p(.999),max:p(1),overBudget:times.filter(t=>t>1000/120).length}
  }
  return {pager,plan,report,hash}
}
geometricError(region) // Shared initial envelope computation outside both timers.
const a=lane(false),b=lane(true)
for(let i=0;i<=hz*COAST_SECONDS;i++){
  const tick=i*SIM_HZ/hz,pose=i?flight.advance(tick):flight.pilot.pose()
  const {clip,uniforms}=camera.prepare(pose,flight.pilot.environment.skyStart+tick/SIM_HZ)
  const primary=clip.elements,mirror=Array.from(primary)
  for(let j=4;j<8;j++)mirror[j]*=-1
  const bands=sunFrames(pose,uniforms,heightAt).frames.map(q=>q.light)
  const views=[primary,mirror,...bands]
  const first=i%2?a:b,second=i%2?b:a
  const left=first.plan(pose,views,i===0),right=second.plan(pose,views,i===0)
  assert.deepEqual(left,right,'Terrain pager mismatch at tick '+tick)
  if((i%hz)===0){
    const shaded=visibleCellIds(pose[0],pose[2],[primary,mirror])
    assert.deepEqual(left.viewDraws,left.draws.filter(code=>shaded.has(code>>8)))
  }
}
const geometrySha256=a.hash.digest('hex')
assert.equal(b.hash.digest('hex'),geometrySha256,'Uploaded geometry differs')
assert.deepEqual(a.pager.sampleStats(),b.pager.sampleStats())
console.log(JSON.stringify({hz,node:process.version,geometrySha256,prefetch:b.pager.prefetchStats(),referenceMs:a.report(),residentMs:b.report(),
  scope:'Rocky terrain planning, sample cache and CPU mesh generation only. No GPU uploads or rendering.'},null,2))
a.pager.dispose();b.pager.dispose()
