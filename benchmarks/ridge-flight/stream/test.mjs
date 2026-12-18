import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import {Worker} from 'node:worker_threads'
import {createHash} from 'node:crypto'
import {originalHeights,routeTileCorpus,tileDigest} from './corpus.mjs'
import {createDensePool} from './pool.mjs'
function endpoint(){
  const w=new Worker(new URL('node-grass-worker.mjs',import.meta.url),{execArgv:[]})
  let onMessage=()=>{},onError=()=>{}
  w.on('message',data=>onMessage(data));w.on('error',e=>onError(e))
  return {send:data=>w.postMessage(data),onMessage:f=>{onMessage=f},onError:f=>{onError=f},close:()=>w.terminate()}
}
test('browser pool refuses missing cross-origin isolation rather than claiming threads',async()=>{
  await assert.rejects(createDensePool(4,new Uint8Array(),{makeWorker:()=>{throw Error('started')}}),/COOP same-origin/)
})
test('4 and 8 real workers generate exact native grass/flowers of dense author terrain',async t=>{
  const read=path=>readFile(new URL(path,import.meta.url))
  const raw=gunzipSync(await read('../vendor/ridge/public/coast/coast.glb.bin'))
  const buffer=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)
  const heights=await originalHeights(buffer(raw)),corpus=routeTileCorpus(heights,buffer(await read('../ridge-route-1.f64le')))
  const expected=[]
  for(const job of corpus.jobs){
    const paint=corpus.stock(job)
    expected.push(await tileDigest(paint.blades,paint.flowers))
  }
  const sha=x=>createHash('sha256').update(x).digest('hex'),wasm=await read('../graph/grass.wasm'),reports=[]
  for(const n of [4,8]){
    const pool=await createDensePool(n,wasm,{makeWorker:endpoint,requireIsolation:false})
    try{
      await assert.rejects(pool.run(Array(n).fill(corpus.jobs[0])),/cannot duplicate/)
      const measured=await pool.run(corpus.jobs,{consume:async(k,b,f)=>assert.equal(await tileDigest(b,f),expected[k],'mismatch at tile '+k)})
      assert.equal(measured.tiles,expected.length)
      assert.equal(measured.stats.length,n)
      assert.equal(new Set(measured.stats.map(s=>s.threadId)).size,n)
      assert.equal(new Set(measured.stats.flatMap(s=>s.ids)).size,expected.length)
      assert.ok(measured.items>3000000)
      reports.push({n,owners:measured.stats.map(s=>s.jobs),instances:measured.items,peakPending:measured.peakInUse})
    }finally{pool.close()}
  }
  assert.equal(reports[0].instances,reports[1].instances)
  t.diagnostic(JSON.stringify({scope:'Node WorkerThreads, CPU output only; no renderer/GPU measurements',id:corpus.id,frames:corpus.cameraFrames,bounds:corpus.bounds,tiles:expected.length,sha256:sha(expected.join('\n')),reports}))
})
