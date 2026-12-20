import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {Worker} from 'node:worker_threads'
import {createRegion} from './region.mjs'
import {flightDomain} from './world-flight.mjs'
import {reviewSequence} from './review-path.mjs'
import {createMeadowPool} from './meadow-pool.mjs'
import {grassAnchor,meadowPatch} from './grass-patch.mjs'

function endpoint(){
  const thread=new Worker(new URL('./meadow-node-worker.mjs',import.meta.url),{execArgv:[]})
  let error,msg
  thread.on('message',x=>msg?.(x))
  thread.on('error',e=>error?.(e))
  return {send:q=>thread.postMessage(q),onMessage:cb=>{msg=cb},onError:cb=>{error=cb},close:()=>thread.terminate()}
}
const digest=parts=>{
  const h=createHash('sha256')
  for(const p of parts)h.update(new Uint8Array(p.buffer,p.byteOffset,p.byteLength))
  return h.digest('hex')
}
test('4 and 8 actual WorkerThreads prepare the same real moving coast grass workload as serial',async t=>{
  const region=createRegion(),height=(x,z)=>Math.max(0,region.heightAt(x,z))
  const route=reviewSequence('woodland',flightDomain(region,1,true,true),height)
  // Actual displayed pilot positions: distinct nearby grass anchors. No
  // empty-ocean tiles or duplicated jobs to make a worker look occupied.
  const positions=[...new Map(route.sequence.filter(p=>p.agl<39)
    .map(f=>{const a=grassAnchor(f.pose[0],f.pose[2]);return [a.join(','),a]})).values()]
  const sample=[positions[0],positions[5],positions[12],positions.at(-1)]
  assert.equal(new Set(sample.map(p=>p.join(','))).size,4)
  const expected=sample.map(p=>{
    const q=meadowPatch(region,...p)
    return {candidates:q.candidates,blades:q.blades.length/8,heads:q.heads.length/8,
      hash:digest([q.blades,q.heads])}
  })
  const result=[]
  for(const count of [4,8]){
    const pool=await createMeadowPool(count,{makeWorker:endpoint,requireIsolation:false})
    try{
      for(const [i,anchor] of sample.entries()){
        const packet=await pool.prepare(region.seed,anchor)
        const items=packet.rows.map(v=>v.floats/8)
        const actual={candidates:packet.candidates,blades:packet.blades,
          heads:packet.rows.reduce((n,v)=>n+v.heads,0),hash:digest([...packet.parts,...packet.heads])}
        assert.equal(packet.workerCount,count)
        assert.ok(packet.sharedArrayBuffer)
        assert.deepEqual(actual,expected[i])
        assert.equal(new Set(packet.parts.map(p=>p.byteOffset)).size,count)
        assert.ok(packet.parts.every(part=>part.buffer===packet.parts[0].buffer))
        assert.ok(items.every(n=>n>1000))
        assert.ok(packet.rows.every((row,i)=>row.last>row.first&&(i===0||packet.rows[i-1].last===row.first)))
        result.push({anchor,workers:count,...actual,items})
      }
    }finally{pool.close()}
  }
  t.diagnostic(JSON.stringify({scope:'Exact moving coast grass streamer output, not browser/GPU timing',cases:result}))
})

test('world tiles preserve every live blade and seed head across four tile edges with 4 and 8 workers',async()=>{
  const region=createRegion(undefined,'rocky')
  const [x,z]=[5648,3312]
  const whole=meadowPatch(region,x,z)
  // Compare complete records, independent of the worker and tile draw order.
  const stamp=parts=>{
    const data=new Float32Array(parts.reduce((n,p)=>n+p.length,0))
    let size=0
    for(const part of parts)for(let k=0;k<part.length;k+=8){
      if((part[k]-x)**2+(part[k+2]-z)**2>20.005**2)continue
      data.set(part.subarray(k,k+8),size)
      size+=8
    }
    const order=Uint32Array.from({length:size/8},(_,k)=>8*k)
    order.sort((a,b)=>data[a+2]-data[b+2]||data[a]-data[b])
    const sorted=new Float32Array(size)
    for(let i=0;i<order.length;i++)sorted.set(data.subarray(order[i],order[i]+8),8*i)
    return [size/8,digest([sorted])]
  }
  const blades=stamp([whole.blades]),heads=stamp([whole.heads])
  assert.ok(blades[0]>200000&&heads[0]>2000)
  for(const count of [4,8]){
    const pool=await createMeadowPool(count,{makeWorker:endpoint,requireIsolation:false})
    const grass=[],seeds=[]
    try{
      for(let i=-2;i<2;i++)for(let j=-2;j<2;j++){
        const tile=await pool.prepare(region.seed,[x+i*16+8,z+j*16+8],'rocky',true)
        assert.equal(tile.blocks.length,4*count)
        let n=0,m=0
        for(const b of tile.blocks){
          assert.equal(b.first,n);assert.equal(b.head,m)
          n+=b.n;m+=b.m
        }
        assert.equal(n,tile.blades);assert.equal(m*8,tile.heads.reduce((s,v)=>s+v.length,0))
        grass.push(...tile.parts.map(part=>part.slice()))
        seeds.push(...tile.heads)
      }
      assert.deepEqual(stamp(grass),blades)
      assert.deepEqual(stamp(seeds),heads)
    }finally{pool.close()}
  }
})
