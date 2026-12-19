// Replay both terrain pagers with the same pilot, Wasm camera, reflection
// and shadow frusta. Optionally check two full Rocky exports against them.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {createRegion} from '../region.mjs'
import {createTerrainPager,visibleCellIds} from '../cells.mjs'
import {sunFrames} from '../lighting/sun-frame.mjs'
import {flightDomain} from '../world-flight.mjs'
import {createResidentCamera} from '../../graph/camera-bridge.mjs'
import {replayer} from '../../flight/tape.mjs'
import {COAST_BENCH,coastBenchmarkTape,COAST_SECONDS} from '../../flight/coast-benchmark.mjs'
import {SIM_HZ} from '../../flight/controller.mjs'

const [original,cached,out]=process.argv.slice(2)
if(original&&!cached)throw Error('Supply both the reference and cached Rocky JSON, or neither')
const expected=COAST_BENCH.hz*COAST_SECONDS
const region=createRegion(COAST_BENCH.seed,'rocky'),heightAt=(x,z)=>Math.max(0,region.heightAt(x,z))
const flight=replayer(coastBenchmarkTape,heightAt,flightDomain(region,1,true,true,'ridge'))
const camera=await createResidentCamera(readFileSync(new URL('../../graph/camera.wasm',import.meta.url)),
  COAST_BENCH.width,COAST_BENCH.height,{near:.8,far:34000})
function lane(tileReuse){
  const hash=createHash('sha256')
  const pager=createTerrainPager(region,{tileReuse,upload(g){
    hash.update(JSON.stringify([g.id,g.lod,g.mask,g.stride,g.low,g.high])).update(g.float).update(g.index)
    return {id:g.id,lod:g.lod,mask:g.mask,triangles:g.index.length/3}
  },release(){}})
  return {pager,hash}
}

const reference=lane(false),candidate=lane(true),work=[]
let warm
for(let i=0;i<=expected;i++){
  const tick=i*SIM_HZ/COAST_BENCH.hz,pose=i?flight.advance(tick):flight.pilot.pose()
  const {clip,uniforms}=camera.prepare(pose,flight.pilot.environment.skyStart+tick/SIM_HZ)
  const primary=clip.elements,mirror=Array.from(primary)
  for(let j=4;j<8;j++)mirror[j]*=-1
  const bands=sunFrames(pose,uniforms,heightAt).frames.map(q=>q.light)
  const views=[primary,mirror,...bands]
  const draw=lane=>lane.pager.plan(pose[0],pose[2],views,{warm:i===0})
  const a=draw(reference),b=draw(candidate)
  assert.deepEqual(a.stats,b.stats)
  assert.equal(a.draws.length,b.draws.length)
  const visible=visibleCellIds(pose[0],pose[2],[primary,mirror])
  let cells=0,triangles=0
  for(const [j,v] of a.draws.entries()){
    const w=b.draws[j]
    assert.ok(v.id===w.id&&v.lod===w.lod&&v.mask===w.mask&&v.triangles===w.triangles)
    if(visible.has(v.id)){cells++;triangles+=v.triangles}
  }
  if(i)work.push([tick,cells,triangles,a.stats.upgradeVertices,a.stats.compulsoryVertices])
  else warm=candidate.pager.sampleStats()
}
const geometrySha256=reference.hash.digest('hex')
assert.equal(candidate.hash.digest('hex'),geometrySha256,'Terrain buffers or height bounds differ')
const final=candidate.pager.sampleStats()
reference.pager.dispose();candidate.pager.dispose()
const report={kind:'residen3d-terrain-samples/1',poses:work.length,geometrySha256,warm,final,
  scope:'Exact terrain vertex and index bytes, bounds and draw order on the Rocky route. CPU stage times and submission intervals come only from the optional browser exports.'}

function readRun(file,reuse){
  const data=JSON.parse(readFileSync(file,'utf8'))
  const r=data.coast??data
  assert.equal(r.kind,'cloudsurf-rocky-performance/1')
  assert.ok(r.timing.fullWorkload&&r.timing.hardware&&r.functionality.passed)
  assert.equal(r.graphics.tileReuse,reuse)
  if(reuse)assert.deepEqual(r.tileSamples,{warm,final})
  const {names,columns,frames}=r.journal
  const indexes=['world-tick','visible-terrain-cells','terrain-triangles','terrain-upgrade-vertices',
    'compulsory-terrain-vertices'].map(k=>columns.frames.indexOf(k))
  const submitted=frames.filter(f=>names[f[7]]==='submitted')
  assert.deepEqual(submitted.map(f=>indexes.map(k=>f[k])),work,'Browser workload differs from replay')
  return r
}
if(original){
  const a=readRun(original,false),b=readRun(cached,true)
  for(const k of ['adapter','browser','sourceSha256','viewport','protocol'])assert.deepEqual(a[k],b[k],k)
  for(const k of ['poseSha256','controlsSha256','scheduleSha256'])assert.equal(a.route[k],b.route[k],k)
  const profile=({tileReuse,optimization,...other})=>other
  assert.deepEqual(profile(a.graphics),profile(b.graphics),'Other graphics settings changed')
  report.sourceSha256=a.sourceSha256
  report.poseSha256=a.route.poseSha256
  report.adapter=a.adapter
  report.browser=a.browser
  report.flights=[a,b].map(r=>{
    const terrain=r.summary.cpu.find(p=>p.name==='Terrain paging and uploads'&&p.scope==='app')
    assert.equal(terrain.count,expected)
    const {count,mean,p50,p95,p99,p999}=terrain
    return {settings:r.graphics.optimization,observedWorkSha256:r.route.observedWorkSha256,
      terrainMs:{count,mean,p50,p95,p99,p999},submitted:r.summary.submitted}
  })
}
const text=JSON.stringify(report,null,2)+'\n'
if(out)writeFileSync(out,text,{flag:'wx'})
process.stdout.write(text)
