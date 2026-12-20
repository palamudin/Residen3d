import test from 'node:test'
import assert from 'node:assert/strict'
import {afterFrame} from './after-frame.mjs'
import {settleCamera} from './preflight.mjs'
const signal=new AbortController().signal
const start={pose:[24,52,31,0,0,0,1,55],clock:12,worldTick:516}
const frame=()=>({submitted:true,stream:{ready:true},lighting:{ready:true},shadow:{submitted:[{},{}]},
  cloudReady:'cloud',water:{tick:258,prepared:0},flora:{missing:0,instanceUploadBytes:0},grass:{waiting:false}})
test('preflight renders physical directions, resets survey history and waits for two stable launch views',async()=>{
  const views=[],suit={airborne:true}
  let resets=0
  const backend={ocean:true,headroom:true,reset(){resets++},async frame(p,c,flags){
    assert.equal(c,start.clock);assert.equal(flags.worldTick,start.worldTick)
    assert.equal(flags.interactive,undefined);assert.ok(flags.settle&&flags.startup)
    assert.deepEqual(p.slice(0,3),start.pose.slice(0,3))
    assert.equal(p[7],55);assert.ok(Math.abs(Math.hypot(...p.slice(3,7))-1)<1e-7)
    views.push({p,flags})
    const f=frame()
    if(views.length===7)f.flora.instanceUploadBytes=512
    return f
  }}
  const warm=await settleCamera(backend,start,signal,suit)
  assert.equal(warm.stable,2);assert.equal(warm.completedDraws,9)
  assert.equal(warm.instanceUploadBytes,512);assert.equal(resets,7)
  assert.equal(new Set(views.slice(0,6).map(x=>x.p.join())).size,6)
  assert.equal(views.filter(x=>x.flags.flyer===suit).length,1)
  for(const v of views.slice(6))assert.deepEqual(v.p,start.pose)
})
test('missing, stale, aborted or continuously changing resources block launch',async()=>{
  const base={reset(){},ocean:true,headroom:true}
  for(const failure of [{submitted:false},{flora:{missing:3}},{water:{tick:257}},{grass:{waiting:true}},
    {stream:{ready:false}},{lighting:null},{shadow:{submitted:[]}},{flora:{instanceUploadBytes:32}}]){
    await assert.rejects(settleCamera({...base,frame:async()=>({...frame(),...failure})},start,signal),/incomplete|did not settle/)
  }
  const c=new AbortController()
  await assert.rejects(settleCamera({...base,frame:async()=>{c.abort();return frame()}},start,c.signal),{name:'AbortError'})
})
test('post-render work is bounded, coalesced and loses priority to a newer frame or a pause',()=>{
  const tasks=[]
  let t=100,steps=0,busy=false,ok=true
  const work=afterFrame(()=>{steps++;t+=.16;return true},{now:()=>t,request:f=>tasks.push(f),busy:()=>busy})
  const submit=()=>work.begin(t,()=>ok)
  const old=submit();t+=8.33
  const current=submit()
  old();assert.equal(tasks.length,0)
  current();assert.equal(steps,0)
  t+=8.33;submit()()
  assert.equal(tasks.length,1)
  tasks.shift()();assert.equal(steps,3)
  submit()();t+=8;tasks.shift()();assert.equal(steps,3)
  submit()();ok=false;tasks.shift()()
  ok=true;busy=true;submit()();assert.equal(tasks.length,0)
  busy=false;submit()();work.dispose();tasks.shift()()
  assert.equal(steps,3)
  assert.equal(work.stats().skipped,4)
})
