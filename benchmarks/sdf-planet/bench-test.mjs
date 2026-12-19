import test from 'node:test'
import assert from 'node:assert/strict'
import {runSurvey} from './bench.mjs'
import {tour,SHOTS,DURATION} from './camera.mjs'

function fixture(t){
  const page=new EventTarget(),tasks=new Map(),callbacks=[],draws=[]
  let clock=0,id=0
  page.hidden=false
  t.mock.method(performance,'now',()=>clock)
  for(const [key,value] of Object.entries({
    document:page,
    requestAnimationFrame:fn=>{
      const key=++id
      tasks.set(key,fn)
      queueMicrotask(()=>{if(tasks.delete(key)){clock+=10;fn(clock)}})
      return key
    },
    cancelAnimationFrame:key=>tasks.delete(key)
  })){
    const original=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{if(original)Object.defineProperty(globalThis,key,original);else delete globalThis[key]})
  }
  const renderer={adapter:{vendor:'fixture'},timestamps:true,
    async drain(){
      clock+=1
      while(callbacks.length)callbacks.pop()()
    }}
  function drawFrame({camera,time,frame,onTiming}){
    draws.push({camera,time,frame})
    clock+=frame<0?50:2
    if(renderer.timestamps)callbacks.push(()=>{
      if(frame<0){onTiming(900,frame);return}
      onTiming(99,frame+1)
      onTiming(NaN,frame)
      onTiming(-1,frame)
      if(frame%3!==1){onTiming(frame,frame);onTiming(150,frame)}
    })
  }
  return {page,tasks,draws,callbacks,options:{renderer,drawFrame}}
}

test('the entire fixed tour includes every shot and ignores warmup and stale timings',async t=>{
  const {options,draws,callbacks}=fixture(t),progress=[],settings={quality:2}
  const result=await runSurvey({...options,settings,onProgress:(done,total)=>progress.push([done,total])})
  settings.quality=1
  assert.equal(result.settings.quality,2)
  assert.equal(result.frames,360)
  assert.equal(result.durationSeconds,DURATION)
  assert.equal(draws.length,384)
  assert.equal(callbacks.length,0)
  assert.deepEqual(progress[0],[0,360])
  assert.deepEqual(progress.at(-1),[360,360])
  const frames=draws.slice(result.warmup)
  assert.equal(result.stations.length,SHOTS.length)
  let start=0
  for(const [i,leg] of result.stations.entries()){
    assert.equal(leg.name,SHOTS[i].name)
    assert.equal(frames[start].time,SHOTS[i].time)
    assert.deepEqual(frames[start].camera,tour(SHOTS[i].time))
    assert.equal(leg.cpu.count,leg.frames)
    assert.equal(leg.gpu.coverage,leg.gpu.count/leg.frames)
    start+=leg.frames
  }
  assert.equal(start,360)
  for(const [i,[time,cpu,gpu]] of result.samples.entries()){
    if(i>0)assert.ok(time>frames[i-1].time)
    assert.ok(time<DURATION)
    assert.deepEqual([cpu,gpu],[2,i%3===1?null:i])
  }
  assert.deepEqual(result.cpu,{count:360,mean:2,p50:2,p95:2})
  assert.equal(result.gpu.count,240)
  assert.equal(result.gpu.coverage,2/3)
  assert.equal(result.gpu.mean,179.5)
  assert.equal(result.gpu.p50,179.5)
  assert.ok(result.gpu.p95>340&&result.gpu.p95<343)
  assert.deepEqual(JSON.parse(JSON.stringify(result)),result)
})

test('without timestamps the result reports missing GPU data and separate paced wall time',async t=>{
  const {options}=fixture(t)
  options.renderer.timestamps=false
  const frames=SHOTS.length
  const result=await runSurvey({...options,frames,warmup:0})
  assert.deepEqual(result.gpu,{available:false,count:0,coverage:0,mean:null,p50:null,p95:null})
  assert.equal(result.wallMs,frames*12+1)
  assert.deepEqual(result.samples.map(row=>row[0]),SHOTS.map(s=>s.time))
  await assert.rejects(runSurvey({...options,frames:frames-1}),RangeError)
})

test('the survey counts actual checkerboard submissions after warmup, including CPU-only runs',async t=>{
  const {options,draws}=fixture(t)
  options.renderer.timestamps=false
  options.renderer.pixelStats=()=>{
    const frame=draws.at(-1).frame
    if(frame<0)return {bytes:1000}
    return frame%2?null:{bytes:100+frame}
  }
  const result=await runSurvey({...options,frames:8,warmup:2})
  assert.equal(result.checkerFrames,4)
  assert.equal(result.checkerBytes,106)
  assert.equal(result.gpu.count,0)
})

test('cancelled, hidden and lost-device runs never return a partial result',async t=>{
  const {options,page,tasks,draws}=fixture(t)
  const stop=new AbortController()
  stop.abort()
  await assert.rejects(runSurvey({...options,signal:stop.signal}),{name:'AbortError'})
  assert.equal(draws.length,0)
  await assert.rejects(runSurvey({...options,warmup:0,onProgress:done=>{
    if(done===2)queueMicrotask(()=>{page.hidden=true;page.dispatchEvent(new Event('visibilitychange'))})
  }}),/hidden/)
  assert.equal(tasks.size,0)
  assert.equal(draws.length,2)
  page.hidden=false
  options.renderer.drain=async()=>{throw Error('Device lost')}
  await assert.rejects(runSurvey(options),/Device lost/)
  const abort=new AbortController()
  options.renderer.drain=()=>new Promise(()=>{})
  const pending=runSurvey({...options,signal:abort.signal})
  abort.abort()
  await assert.rejects(pending,{name:'AbortError'})
})
