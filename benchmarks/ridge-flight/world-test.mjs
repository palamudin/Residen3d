import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {createResidentGraph} from './graph/bridge.mjs'
import {createFireClock} from './world/fire-clock.mjs'
import {liftOriginalVolume} from './world/volume-source.mjs'

test('the C graph owns the optional world pass after weather and before temporal resolve',async()=>{
  const c=await createResidentGraph(readFileSync(new URL('./graph/graph.wasm',import.meta.url)))
  const frame=new Float32Array(40)
  const schedule=(world)=>{
    const n=c.schedule(frame,7,world)
    return Array.from(c.stream.subarray(0,n*3)).filter((_,i)=>i%3===0)
  }
  assert.deepEqual(schedule(false),[1,2,2,2,2,2,2,3,4,5])
  assert.deepEqual(schedule(true),[1,2,2,2,2,2,2,3,4,6,5])
  c.resetAll()
  c.schedule(frame,1,true)
  assert.deepEqual(Array.from(c.stream.subarray(0,15)),[1,0,0,3,0,0,4,0,0,6,0,0,5,1,0])
})

test('two original solvers share one clock; mode replays never add or skip a simulation step',()=>{
  const mock=()=>({steps:0,resets:0,step(){this.steps++},reset(){this.resets++;this.steps=0}})
  const a=mock(), b=mock()
  const clock=createFireClock([a,b],1/60)
  assert.equal(clock.advance(0),1)
  assert.equal(clock.advance(0),1)
  assert.equal(clock.advance(48/60),48)
  // Switch to the other frame graph on the same physical frame.
  assert.equal(clock.advance(48/60,48),48)
  assert.equal(a.steps,48);assert.equal(b.steps,48)
  assert.equal(clock.advance(49/60),49)
  assert.equal(clock.advance(4/60),4)
  assert.equal(a.resets,1);assert.equal(b.resets,1)
  assert.equal(a.steps,4);assert.equal(b.steps,4)
  assert.throws(()=>clock.advance(0,-1),/Invalid/)
})
const vendor=new URL('./vendor/real-fire/src/quality.js',import.meta.url)
test('pinned author High optical integration remains verbatim in the world pass',{skip:!existsSync(vendor)},async()=>{
  globalThis.location={search:'?quality=high'}
  globalThis.matchMedia=()=>({matches:false})
  globalThis.innerWidth=1920
  const {volumeFn}=await import(new URL('./vendor/real-fire/src/volume.js',import.meta.url))
  const {FireSimulation}=await import(new URL('./vendor/real-fire/src/simulation.js',import.meta.url))
  const lifted=liftOriginalVolume(volumeFn), raw=volumeFn.code
  assert.equal(lifted.opticalBody,raw.slice(raw.indexOf(' let inv=1.0/rd;'),raw.indexOf(' var color=light+bg*trans;')))
  assert.ok(lifted.wgsl.includes('shadow+=sampleField'))
  assert.ok(lifted.wgsl.includes('let step=0.0350000000;'))
  assert.ok(lifted.wgsl.includes('k<=4;'))
  let submits=0,commands=0
  const sim=new FireSimulation({compute(sequence){submits++;commands=sequence.length}})
  assert.deepEqual([sim.grid.x,sim.grid.y,sim.grid.z],[64,128,64])
  sim.step()
  assert.equal(submits,1)
  assert.equal(commands,28)
  const windows=node=>({code:node.code.replace(/\r?\n/g,'\r\n'),includes:(node.includes??[]).map(windows)})
  assert.deepEqual(liftOriginalVolume(windows(volumeFn)),lifted)
  assert.throws(()=>liftOriginalVolume({code:raw.replace(' let inv=1.0/rd;',' let inv=rd;'),includes:volumeFn.includes}),/anchor/)
})

test('hidden effect catch-up cannot submit thousands of synchronous fire steps',async()=>{
  const model=()=>({stepCalls:0,step(){this.stepCalls++},reset(){this.stepCalls=0}})
  const a=model(),b=model(),clock=createFireClock([a,b],1/60)
  clock.advance(0,48)
  let bursts=0,largest=0,last=96,progress=0
  await clock.advanceBatched(0,5579,{batch:8,
    between:async()=>{bursts++;const at=a.stepCalls+b.stepCalls;largest=Math.max(largest,at-last);last=at;
      await Promise.resolve();},progress:()=>progress++})
  assert.equal(a.stepCalls+b.stepCalls-96,11062)
  assert.equal(a.stepCalls,b.stepCalls)
  assert.ok(bursts>600&&largest<=16)
  assert.equal(progress,bursts+1)
  const snapshot=last=a.stepCalls+b.stepCalls
  await clock.advanceBatched(0,5579,{between:()=>{throw Error('A frozen renderer switch must not advance either solver')}})
  assert.equal(a.stepCalls+b.stepCalls,snapshot)
})
