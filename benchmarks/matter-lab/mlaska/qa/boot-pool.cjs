// Run with Node 24+. Compares the actual offline and served payloads with
// sequential gzip and spectrum generation, independent of GPU availability.
'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {join}=require('node:path')
const {Worker}=require('node:worker_threads')
const {createServer}=require('node:http')
const {once}=require('node:events')
const {gunzipSync}=require('node:zlib')
const read=f=>fs.readFileSync(join(__dirname,'..',f))
const {prepareMlaska,spectrumBank}=Function(read('spectrum.js')+'\n'+read('boot-pool.js')+'\nreturn {prepareMlaska,spectrumBank}')()
const seeds=spectrumBank()
const refs=JSON.parse(read('index.html').toString().match(/^const assets=(.+);$/m)[1])
const names=Object.keys(refs).filter(n=>n!=='sim')
const packed=Object.fromEntries(names.map(k=>[k,read(refs[k].src).toString('base64')]))
const inflated=k=>gunzipSync(Buffer.from(packed[k],'base64'))
let live=0,peak=0
function spawn(code){
 const w=new Worker(`
 const {parentPort}=require('node:worker_threads')
 global.self={postMessage:(d,t)=>parentPort.postMessage(d,t)}
 parentPort.on('message',v=>self.onmessage({data:v}))
 `+code,{eval:true})
 peak=Math.max(peak,++live)
 const api={postMessage:x=>w.postMessage(x),terminate(){live--;return w.terminate()}}
 w.on('message',data=>api.onmessage({data}))
 w.on('error',e=>api.onerror(e))
 return api
}
async function trial(assets,threads,factory=spawn){
 const t=performance.now()
 let count=0
 const r=await prepareMlaska(assets,factory,bytes=>{
   assert(Buffer.from(bytes).equals(inflated('bed')))
   count++
 },threads)
 const ms=Math.round(performance.now()-t)
 assert.equal(count,1)
 assert.equal(live,0)
 assert(Buffer.from(r.bank.buffer).equals(Buffer.from(seeds.buffer)))
 const s=r.stats
 assert.equal(s.workerJobs+s.localJobs,19)
 if(factory===spawn){
  assert.equal(s.fallbacks,0)
  assert.equal(s.workers,Math.max(0,Math.min(19,threads-3)))
  assert.equal(s.workerJobs,threads>3?19:0)
 }else assert(s.fallbacks>0)
 for(const name of names){
  if(name==='bed')continue
  assert(Buffer.from(await r.unpack(name)).equals(inflated(name)),name)
 }
 console.log(assets===refs?'served':'bundled',ms+' ms',s)
}
async function test(){
 const server=createServer((req,res)=>{
   const key=names.find(k=>req.url==='/mlaska/'+refs[k].src)
   if(!key){res.writeHead(404);res.end();return}
   res.end(Buffer.from(packed[key],'base64'))
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 try{
   global.location=new URL('http://127.0.0.1:'+server.address().port+'/mlaska/index.html')
   await trial(packed,2)
   await trial(packed,9)
   await trial(refs,7)
   await trial(packed,4,()=>{throw Error('Worker unavailable')})
   await assert.rejects(prepareMlaska({...refs,bed:{src:'missing.bin'}},spawn,()=>{},4),/404/)
   assert.equal(live,0)
   assert.equal(peak,6)
   console.log('All 15 banks and four wind spectra match byte for byte.')
 }finally{server.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})
