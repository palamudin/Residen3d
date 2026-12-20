import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlightPerformance,cadence} from './performance.mjs'
import {createLiveGpuMeter,gpuPair} from './live-gpu-meter.mjs'

function mockGPU({nextPair=null,delay=false}={}){
  globalThis.GPUBufferUsage={QUERY_RESOLVE:1,COPY_SRC:2,MAP_READ:4,COPY_DST:8}
  globalThis.GPUMapMode={READ:1}
  let ticks=400n
  const pending=[],runs=[],desc=[],queries=[],buffers=[]
  const device={
    createQuerySet(d){
      const set={label:d.label,items:new BigUint64Array(d.count),destroy(){}}
      queries.push(set);return set
    },
    createBuffer(d){
      const data=new ArrayBuffer(d.size),view=new DataView(data)
      const b={data,view,
        mapAsync(){return delay?new Promise(r=>pending.push(r)):Promise.resolve()},
        getMappedRange(){return data},unmap(){},destroy(){}}
      buffers.push(b);return b
    },
    createCommandEncoder(d){
      const list=[]
      function begin(spec){
        desc.push(spec)
        list.push(()=>{
          const w=spec?.timestampWrites
          if(!w)return
          const pair=nextPair?nextPair():[ticks,ticks+=131n]
          w.querySet.items[w.beginningOfPassWriteIndex]=pair[0]
          w.querySet.items[w.endOfPassWriteIndex]=pair[1]
        })
        return {end(){}}
      }
      return {
        beginRenderPass:begin,beginComputePass:begin,
        resolveQuerySet(q,first,count,b,offset){list.push(()=>{
          for(let i=0;i<count;i++)b.view.setBigUint64(offset+i*8,q.items[first+i],true)
        })},copyBufferToBuffer(a,ao,b,bo,n){list.push(()=>{
          new Uint8Array(b.data,bo,n).set(new Uint8Array(a.data,ao,n))
        })},
        finish(){return {d,list}}
      }
    },
    queue:{submit(commands){runs.push(commands);for(const c of commands)for(const work of c.list)work()}}
  }
  return {device,pending,runs,desc,queries,buffers}
}

function issue(device,name='Real visible geometry',submit=true){
  const enc=device.createCommandEncoder()
  enc.beginRenderPass({label:name}).end()
  const command=enc.finish()
  if(submit)device.queue.submit([command])
  return command
}

test('zero/missing/invalid/duplicate timestamps are honestly distinct; no previous value is replayed',()=>{
  const seen=new Set()
  assert.deepEqual(gpuPair(5n,8n,seen),{status:'valid',nanos:3})
  assert.deepEqual(gpuPair(5n,8n,seen),{status:'repeated',nanos:null})
  assert.deepEqual(gpuPair(8n,5n),{status:'invalid',nanos:null})
  assert.deepEqual(gpuPair(8n,8n),{status:'quantized-zero',nanos:0})
  assert.deepEqual(gpuPair(0n,0n),{status:'missing-pair',nanos:null})
})

test('H off does no monkey-patching or allocation; H captures unique pass IDs at real submissions, with one copy per bank',async()=>{
  const f=mockGPU(),device=f.device,orig=[device.createCommandEncoder,device.queue.submit]
  const m=createLiveGpuMeter(device,{timestamps:true,cap:4,batch:2,banks:2})
  assert.deepEqual([device.createCommandEncoder,device.queue.submit],orig)
  assert.equal(f.queries.length+f.buffers.length,0)
  issue(device)
  assert.equal(f.desc[0].timestampWrites,undefined)
  m.open(4);issue(device)
  issue(device,'encoded only',false)
  const first=m.end()
  assert.equal(first.passes[1].status,'not-submitted')
  assert.equal(first.passes[0].status,'pending')
  assert.equal(f.runs.length,2,'no copy submission before a complete bank')
  m.open(7);issue(device,'Another pass');const second=m.end()
  assert.equal(f.runs.length,4,'one copy covers both captured frames')
  await m.drain()
  assert.deepEqual([device.createCommandEncoder,device.queue.submit],orig)
  assert.equal(first.passes[0].status,'valid')
  assert.equal(second.passes[0].status,'valid')
  assert.deepEqual([first.passes[0].id,second.passes[0].id],['4/0','7/0'])
  assert.deepEqual([first.passes[0].submissionId,second.passes[0].submissionId],[1,2])
  assert.notDeepEqual(first.passes[0].query,second.passes[0].query)
  assert.equal(m.status().readbackBatches,1)
  assert.equal(m.status().hardwareOccupancy,'not exposed by WebGPU')
  assert.throws(()=>m.open(7),/repeated/)
  m.close()
})

test('held bank does not block the next frame; failed, capped, duplicate and fallback evidence never becomes GPU time',async()=>{
  const f=mockGPU({nextPair:()=>[901n,990n],delay:true}),m=createLiveGpuMeter(f.device,{timestamps:true,cap:1,batch:2,banks:1})
  m.open(1);issue(f.device);issue(f.device,'over cap');const one=m.end()
  m.open(2);issue(f.device);const two=m.end()
  await Promise.resolve()
  assert.equal(f.pending.length,1)
  assert.equal(two.passes[0].status,'pending')
  m.open(3);issue(f.device);const three=m.end()
  assert.equal(three.passes[0].status,'readback-busy')
  assert.equal(one.passes[1].status,'capped')
  f.pending.pop()();await m.drain()
  assert.equal(one.passes[0].status,'valid')
  assert.equal(two.passes[0].status,'repeated')
  assert.equal(two.passes[0].nanos,null)
  assert.equal(m.status().readbackBusyFrames,1)
  m.close()

  const soft=mockGPU(),no=createLiveGpuMeter(soft.device,{reason:'Fallback adapter'})
  no.open(1);issue(soft.device);const row=no.end();await no.drain()
  assert.equal(row.passes[0].status,'unavailable')
  assert.equal(row.passes[0].submissionId,1)
  assert.equal(soft.queries.length,0)
  assert.equal(no.status().reason,'Fallback adapter')
  no.close()
})

test('FPS, 1% and 0.1% use exact actual cadence denominators, with no invented short-window tails',()=>{
  assert.equal(cadence(Array(99).fill(10)).low1,null)
  assert.equal(cadence(Array(100).fill(10)).low1,100)
  assert.equal(cadence(Array(999).fill(10)).low01,null)
  const tails=cadence([...Array(996).fill(8),50,65,80,100])
  assert.equal(tails.count,1000)
  assert.equal(tails.low01,10)
  assert.equal(tails.low1,1000/34.3)
  assert.equal(tails.p50,8);assert.equal(tails.p95,8)
  const known=cadence([...Array(990).fill(10),...Array(9).fill(20),100])
  assert.equal(known.mean,10.18);assert.equal(known.p99,10);assert.equal(known.p999,20)
  assert.ok(Math.abs(known.low1-35.714285714285715)<1e-10);assert.equal(known.low01,10)
})

test('rejected callbacks differ from submits, world/renderer changes cut intervals and the rolling journal is bounded',()=>{
  let n=0
  const r=createFlightPerformance({capacity:12,now:()=>++n})
  function sample(i,data={}){
    const a=r.start(i*8,i,'resident')
    if(!a)return null
    a.span('sim',()=>{})
    return a.finish(data)
  }
  assert.equal(sample(0),null)
  r.enable(true,0)
  sample(1,{submitAt:11,queueDepth:0})
  sample(2,{backpressure:true,queueDepth:2})
  sample(3,{submitAt:28,queueDepth:1,grassPreparation:{cpuWallMs:8,rows:[{id:1,computeMs:3},{id:2,computeMs:5}]}})
  const a=r.snapshot()
  assert.equal(a.callbacks.mean,8)
  assert.equal(a.submitted.mean,17)
  assert.equal(a.accepted,2);assert.equal(a.rejected,1)
  assert.equal(a.queue.slotFraction,.5)
  assert.equal(a.workers.duty,.5)
  assert.deepEqual(a.workers.perWorker.map(x=>x.mean),[3,5])
  r.cut('visibility',3)
  sample(100,{submitAt:820,queueDepth:1})
  assert.equal(r.snapshot().submitted.mean,null)
  const stop=r.start(815,105,'resident')
  r.cut('pause',105)
  assert.equal(stop.finish({submitAt:900}),null)
  for(let i=110;i<135;i++)sample(i,{submitAt:i*8+(i%2?1:0),queueDepth:1})
  const updated=r.snapshot()
  assert.equal(updated.accepted,12);assert.equal(updated.submitted.count,11)
  r.enable(false,135)
  assert.equal(r.export().frames.length,12);assert.equal(r.snapshot().submitted.count,0)
  assert.equal(r.export().summary.submitted.count,11)
})

test('timestamp duplicate tracking evicts exactly the oldest valid pair at circular wrap',async()=>{
  let n=0
  const f=mockGPU({nextPair(){
    const k=++n===8193?8192:n===8194?8193:n===8195?1:n===8196?8192:n
    return [BigInt(k*10),BigInt(k*10+1)]
  }})
  const m=createLiveGpuMeter(f.device,{timestamps:true,cap:128,batch:8,banks:2})
  for(let i=0;i<64;i++){
    m.open(i)
    for(let j=0;j<128;j++)issue(f.device)
    m.end()
    if(i%8===7)await m.drain()
  }
  m.open(64)
  for(let j=0;j<4;j++)issue(f.device)
  const r=m.end()
  await m.drain()
  assert.deepEqual(r.passes.map(p=>p.status),['repeated','valid','valid','repeated'])
  assert.equal(m.status().positivePairs,8194)
  m.close()
})
