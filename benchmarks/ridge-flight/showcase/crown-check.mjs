// CPU-only comparison on the Rocky benchmark's real forest, camera and sun.
// Node --experimental-loader ./graph/wgsl-loader.mjs showcase/crown-check.mjs
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {selectTreeLOD} from 'threejs-tree-gen'
import {createResidentCamera} from '../graph/camera-bridge.mjs'
import {replayer} from '../flight/tape.mjs'
import tape from '../flight/coast-benchmark-controls.json' with {type:'json'}
import {createRegion} from './region.mjs'
import {flightDomain} from './world-flight.mjs'
import {FOREST_SIDE,forestRow} from './forest-pages.mjs'
import {authorGeometry} from './plant-source.mjs'
import {createWorldPlants} from './plants-gpu.mjs'
import {sunFrames} from './lighting/sun-frame.mjs'

globalThis.GPUBufferUsage={VERTEX:4,COPY_DST:2}
const region=createRegion(undefined,'rocky'),pages=[]
for(let j=0;j<FOREST_SIDE;j++)pages.push(...forestRow(region,j))
const domain=flightDomain(region,1,true,true,'ridge'),run=replayer(tape,region.heightAt,domain)
const camera=await createResidentCamera(await readFile(new URL('../graph/camera.wasm',import.meta.url)),1920,1080,{near:.8,far:34000})
const frames=[]
function add(pose){
  const {uniforms}=camera.prepare(pose,0)
  const view=uniforms.slice(0,16),mirror=view.slice()
  for(let k=4;k<8;k++)mirror[k]*=-1
  frames.push([pose,[view,mirror,...sunFrames(pose,uniforms,region.heightAt).frames.map(f=>f.light)],uniforms[39]])
}
// Short continuous stretches, long jumps and a stationary 360 degree turn.
for(let t=1;t<=tape.ticks;t+=540)for(let i=0;i<18;i++)add(run.advance(t+i))
for(let i=0;i<120;i++){
  const a=Math.PI*i/120
  add([tape.start.x,tape.start.y,tape.start.z,0,Math.sin(a),0,Math.cos(a),53.13010419938223])
}

const assets=new Map()
function makeAsset(role){
  if(!assets.has(role)){
    const tree=authorGeometry(role),{plan}=tree
    try{
      const packets=tree.geometry.map((g,l)=>g.children.map((m,i)=>({count:m.geometry.index.count,
        vertex:{},index:{},indexType:'uint32',material:{main:role+l+'-'+i,sun:role+l+'-'+i}})))
      assets.set(role,{role,packets,threshold:plan.thresholds.at(-1),hysteresis:plan.hysteresis,
        choose:(fraction,prior)=>selectTreeLOD(plan,fraction*100,prior),atlasBounds:[0,.5,0,1],depth:role,shadow:role,dispose(){}})
    }finally{tree.dispose()}
  }
  return assets.get(role)
}
async function stage(crownSDF){
  const device={createBuffer(d){return {...d,destroy(){}}},queue:{writeBuffer(b,offset,data){
    assert.equal(offset,0)
    b.data=data.slice()
  }}}
  const gpu={device,buffer(data){return {hash:createHash('sha256').update(data).digest('hex'),destroy(){}}},
    pipeline:async label=>({program:label}),depthPipeline:async label=>({program:label})}
  const plants=await createWorldPlants(gpu,region,{},{
    reuseUploads:true,crownSDF,makeAsset,makeForest:()=>pages.map(p=>({...p,entries:p.entries.map(q=>({...q}))}))
  })
  await plants.prepareAllRoles()
  return plants
}
function digest(hash,plan){
  let program,material,buffer
  function draw(vertices,count){
    hash.update(JSON.stringify([program,material,vertices,count]))
    if(buffer.hash)hash.update(buffer.hash)
    else hash.update(buffer.data)
  }
  const pass={setPipeline(p){program=p},setBindGroup(i,m){material=m},
    setVertexBuffer(i,b){if(i===1||b.hash||b.data)buffer=b},setIndexBuffer(){},draw,drawIndexed:draw}
  for(const purpose of ['view','near','far']){
    hash.update(purpose)
    if(purpose==='view')plan.draw(pass)
    else plan.depthDraw(pass,Number(purpose==='far'))
  }
}
const reference=await stage(false),candidate=await stage(true)
function compare(a,b){
  const before=createHash('sha256'),after=createHash('sha256')
  let prepared=0,reused=0
  for(const args of frames){
    const old=a.prepare(...args),fast=b.prepare(...args)
    assert.deepEqual(fast.stats,old.stats)
    digest(before,old);digest(after,fast)
    prepared+=old.stats.instanceUploadBytes;reused+=old.stats.instanceReusedBytes
  }
  const sha256=before.digest('hex')
  assert.equal(after.digest('hex'),sha256,'Tree order or packet bytes changed')
  return {sha256,prepared,reused}
}
function measure(plants){
  const times=[]
  for(const args of frames){
    const start=performance.now()
    plants.prepare(...args)
    times.push(performance.now()-start)
  }
  return times
}
function stats(times){
  times.sort((a,b)=>a-b)
  const at=p=>+times[Math.ceil(times.length*p)-1].toFixed(3)
  return {p50:at(.5),p95:at(.95),p99:at(.99),max:at(1)}
}
try{
  const parity=compare(reference,candidate)
  const a=measure(reference),b=measure(candidate)
  b.push(...measure(candidate));a.push(...measure(reference))
  console.log(JSON.stringify({scope:'CPU planning with mocked queue copies, no rasterization',frames:frames.length,...parity,
    measuredPerVersion:a.length,originalMs:stats(a),signedDistanceMs:stats(b)}))
}finally{reference.dispose();candidate.dispose()}
