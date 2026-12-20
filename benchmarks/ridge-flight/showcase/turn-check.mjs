// Run from benchmarks/ridge-flight with node showcase/turn-check.mjs.
// A controlled 360° pan followed by rapid alternating views. No GPU required.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createResidentCamera} from '../graph/camera-bridge.mjs'
import {createRegion} from './region.mjs'
import {createTerrainPager,geometricError} from './cells.mjs'
import {terrainSite} from './world-flight.mjs'
import {sunFrames} from './lighting/sun-frame.mjs'

const region=createRegion(undefined,'rocky')
const camera=await createResidentCamera(readFileSync(new URL('../graph/camera.wasm',import.meta.url)),
  1920,1080,{near:.8,far:34000})
const start=terrainSite(region,'rock'),heightAt=(x,z)=>Math.max(0,region.heightAt(x,z))
geometricError(region)
function step(i){
  const {x,y,z}=start,yaw=i<=360?i*Math.PI/180:Math.sin(i*.05)*2.5
  const a=Math.sin(-.095),b=Math.cos(-.095),s=Math.sin(yaw/2),c=Math.cos(yaw/2)
  const pose=[x,y,z,c*a,s*b,-s*a,c*b,53.13010419938223]
  const {clip,uniforms}=camera.prepare(pose,i/120)
  const primary=clip.elements,mirror=Array.from(primary)
  for(let j=4;j<8;j++)mirror[j]*=-1
  return [primary,mirror,...sunFrames(pose,uniforms,heightAt).frames.map(q=>q.light)]
}

async function lane(turnCache){
  const uploads=[],times=[]
  const pager=createTerrainPager(region,{tileReuse:true,performance120:true,turnCache,
    upload(g){uploads.push(g);return g},release(){}})
  let compulsory=0
  const startAt=performance.now()
  const staged=await pager.primeTurns(start.x,start.z,async()=>{})
  const plan=(clips,warm=false)=>{
    const begin=performance.now()
    const result=pager.plan(start.x,start.z,clips,{viewCount:2,warm})
    if(!warm){times.push(performance.now()-begin);compulsory+=result.stats.compulsoryBuilds}
    // Hash outside the frame timer, once per uploaded geometry.
    for(const g of uploads)g.key=g.id+'/'+g.lod+'/'+g.mask+'/'+createHash('sha256').update(g.float).update(g.index).digest('hex')
    uploads.length=0
    return result
  }
  plan(step(0),true)
  const launchWithChecksMs=performance.now()-startAt
  return {plan,report(){
    const stats=pager.sampleStats()
    pager.dispose()
    times.sort((a,b)=>a-b)
    const p=x=>times[Math.ceil(x*times.length)-1]
    return {staged,launchWithChecksMs,compulsory,samplePeakBytes:stats.peak,
      frameMs:{p50:p(.5),p95:p(.95),p99:p(.99),max:p(1),over8ms:times.filter(t=>t>1000/120).length}}
  }}
}
const a=await lane(false),b=await lane(true)
for(let i=1;i<=720;i++){
  const clips=step(i)
  const p=(i%2?a:b).plan(clips),q=(i%2?b:a).plan(clips)
  for(const k of ['draws','viewDraws'])assert.deepEqual(p[k].map(g=>g.key),q[k].map(g=>g.key),'Geometry at frame '+i)
}
const baseline=a.report(),staged=b.report()
assert.equal(staged.compulsory,0)
console.log(JSON.stringify({scope:'CPU terrain planning and generation over 720 poses at a fixed point. All ordered geometry matches. No GPU uploads or rendering.',baseline,staged},null,2))
