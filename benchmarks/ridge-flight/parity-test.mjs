import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { compareProof, describeCapture, protocols, schedule, adjudicate, checkpoints } from './acceptance.js'
import { verifyContinuous } from './pair.js'
import { transformRidgeGpu } from './graph/gpu-transform.mjs'
import {transformRidgeForest} from './graph/forest-transform.mjs'
import {transformRidgeGrass} from './graph/grass-transform.mjs'
import {depthAwareMudHistory} from './world/mud-history.mjs'
const bytes=p=>readFileSync(new URL(p,import.meta.url))
test('proof distinguishes pixels, draws and uniforms and refuses blank images',async()=>{
  const px=new Uint8Array(16*16*4)
  for(let i=0;i<256;i++){px.set([i,(i*7)%256,(i*109)%256,255],i*4)}
  const uniforms=[new Uint8Array(160),new Uint8Array(160),new Uint8Array(80)]
  const trace=['opaque',['draw',3,2]]
  const ref={width:16,height:16,format:'bgra8unorm',pixels:px,trace,uniforms}
  const c={name:'control',tick:0,...await describeCapture(ref)}
  assert.equal(compareProof([c],[c]).passed,true)
  px[0]=255
  assert.equal(compareProof([c],[{...c,...await describeCapture(ref)}]).passed,false)
  px[0]=0;trace[1][2]=1
  assert.equal(compareProof([c],[{...c,...await describeCapture(ref)}]).passed,false)
  trace[1][2]=2;uniforms[1][7]=127
  assert.equal(compareProof([c],[{...c,...await describeCapture(ref)}]).passed,false)
  await assert.rejects(describeCapture({...ref,pixels:new Uint8Array(px.length)}),/blank/)
})
test('a performance report requires full ABBA, identical inputs and real hardware',async()=>{
  const sched=await schedule(93)
  const records=protocols.order.map(mode=>({
    mode,count:sched.ticks.length,firstPose:sched.ticks[0],lastPose:sched.ticks.at(-1),schedule:sched.hash,
    adapter:{isFallbackAdapter:false},gpu:{statistics:{count:sched.ticks.length}}
  }))
  const full={passed:true,kind:'continuous',coverage:sched.ticks.length,schedule:sched.hash}
  assert.equal(adjudicate(records,full,93).eligible,true)
  assert.equal(adjudicate(records,{...full,kind:'local-checkpoints'},93).eligible,false)
  assert.equal(adjudicate(records,{...full,coverage:900},93).eligible,false)
  assert.equal(adjudicate(records,full,15).eligible,false)
  assert.equal(adjudicate(records,{passed:false},93).eligible,false)
  assert.equal(adjudicate(records.slice(1),full,93).eligible,false)
  assert.equal(adjudicate(records.map(r=>({...r,adapter:{isFallbackAdapter:true}})),full,93).eligible,false)
})
test('bench transform is fail-closed against unrecognized upstream',()=>{
  const stock=bytes('./vendor/ridge/src/coast/gpu.js').toString()
  assert.ok(transformRidgeGpu(stock).includes('activeGraph.schedule'))
  assert.throws(()=>transformRidgeGpu(stock.replace('export async function openGPU','export async function develop')),/anchor/)
})

test('Windows or Unix checkout line endings produce the same pinned Ridge adapters',()=>{
  for(const [file,adapter] of [['gpu.js',transformRidgeGpu],['forest.js',transformRidgeForest],['meadow.js',transformRidgeGrass],['temporal.wgsl',depthAwareMudHistory]]){
    const lf=bytes('./vendor/ridge/src/coast/'+file).toString().replace(/\r\n/g,'\n')
    assert.equal(adapter(lf.replace(/\n/g,'\r\n')),adapter(lf),file)
  }
})

test('continuous proof detects one changed in-between workload without a camera cut',async()=>{
  const ticks=[0,1,...checkpoints.slice(1).map(p=>p.tick)]
  async function attempt(alter){
    const cuts={}, calls={}
    const open=async mode=>({
      adapter:{isFallbackAdapter:false},
      reset(){ cuts[mode]=(cuts[mode]??0)+1 },
      dispose(){},
      async frame(p,t,{proof=false,workload=false}={}){
        if(!workload)return
        (calls[mode]??=[]).push(p)
        const uniforms=[new Uint8Array(160),new Uint8Array(160),new Uint8Array(80)]
        uniforms[0][0]=alter&&mode==='resident'&&p===1?1:0
        const data={trace:['opaque',['draw',3,4]],uniforms}
        if(!proof)return data
        const pixels=new Uint8Array(16*16*4)
        for(let i=0;i<256;i++)pixels.set([i,(i*7)%256,(i*109)%256,255],i*4)
        return {...data,pixels,width:16,height:16,format:'bgra8unorm'}
      }
    })
    const result=await verifyContinuous({open,pose:i=>i,check:()=>{},tickFrame:async()=>{},progress:()=>{},plan:{ticks,hash:'fixture'}})
    assert.deepEqual(cuts,{stock:1,resident:1})
    assert.deepEqual(calls,{stock:ticks,resident:ticks})
    return result
  }
  const same=await attempt(false)
  assert.equal(same.passed,true)
  assert.equal(same.captures.stock.frames.length,9)
  const wrong=await attempt(true)
  assert.equal(wrong.passed,false)
  assert.equal(wrong.mismatchedPoses,1)
  assert.ok(wrong.failures.includes('Workload differs at pose 1'))
})
