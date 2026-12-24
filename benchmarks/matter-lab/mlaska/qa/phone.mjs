// Run with Node and the webgpu package. Dawn's null backend checks commands
// and bindings. This test cannot predict real phone memory limits or frame time.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {Worker as NodeWorker} from 'node:worker_threads'
import {setTimeout as sleep} from 'node:timers/promises'
import {create,globals} from 'webgpu'

// --safe simulates reloading after an interrupted startup. --full exercises
// auto-detection in the universal offline pack using the same touch viewport.
const path=new URL(process.argv.includes('--full')?'../Camp-Mlaska-12.1.html':'../Camp-Mlaska-12.1-Phone.html',import.meta.url)
const recovery=process.argv.includes('--safe'),bootKey='mlaska-12.1-starting'
const store=new Map(recovery?[[bootKey,'phone']]:[])
const sessionStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
const html=fs.readFileSync(path,'utf8')
const js=html.split('<script>')[1].split('</script>')[0]
const backend=create(['backend=null'])
const adapter=await backend.requestAdapter()
const device=await adapter.requestDevice()
const queue=device.queue
const submit=queue.submit.bind(queue),finished=queue.onSubmittedWorkDone.bind(queue)
const texture=device.createTexture.bind(device)
const buffer=device.createBuffer.bind(device)
let bytes=0
device.createBuffer=desc=>{bytes+=desc.size;return buffer(desc)}
const workers=[],blobs=new Map(),frames=new Map(),nodes=new Map()
let draws=0,presents=0,simRequests=0,simTick=0,id=0,gate=null,failed=null
const sizes=new Set()
let rejectBoot
const workerError=new Promise((_,reject)=>rejectBoot=reject)
function workerFailed(e){failed=e;rejectBoot(e)}

// Hold a completion until several animation callbacks have passed. A driver
// stall must never cause the renderer to submit a second frame behind it.
queue.submit=commands=>{submit(commands);draws++}
queue.onSubmittedWorkDone=()=>{
 const done=finished()
 return gate?Promise.all([done,gate]).then(()=>{}):done
}
device.createTexture=desc=>{
 assert.equal(desc.sampleCount??1,1,'MSAA allocated on phone')
 const tex=texture(desc)
 const bpp={rgba16float:8,r8unorm:1,rg8unorm:2}[tex.format]??4
 for(let j=0;j<tex.mipLevelCount;j++){
  bytes+=Math.max(1,tex.width>>j)*Math.max(1,tex.height>>j)*tex.depthOrArrayLayers*bpp
 }
 return tex
}
const gpu={
 getPreferredCanvasFormat:()=> 'bgra8unorm',
 requestAdapter:async()=>({requestDevice:async()=>device,features:device.features,
   limits:device.limits,info:adapter.info})
}
class Worker{
 constructor(url){
  this.waiting=[]
  blobs.get(url).text().then(source=>{
   const worker=this.thread=new NodeWorker(`
    const {parentPort}=require('node:worker_threads')
    global.self={postMessage:(data,list)=>parentPort.postMessage(data,list)}
    parentPort.on('message',data=>self.onmessage({data}))
   `+source,{eval:true,execArgv:[]})
   workers.push(worker)
   worker.on('error',workerFailed)
   worker.on('message',data=>{
    if(Number.isFinite(data.tick))simTick=data.tick
    this.onmessage({data})
   })
   for(const args of this.waiting)worker.postMessage(...args)
   this.waiting.length=0
  }).catch(workerFailed)
 }
 terminate(){this.thread.terminate()}
 postMessage(data,list){
  if(data?.tick!==undefined)simRequests++
  if(this.thread)this.thread.postMessage(data,list)
  else this.waiting.push([data,list])
 }
}
function element(){
 return {children:[],hidden:false,textContent:'',value:'',classList:{toggle(){}},
   style:{},dataset:{},blur(){},setAttribute(){},appendChild(b){this.children.push(b)}}
}
for(const match of html.split('<script>')[0].matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)){
 const [tag,key]=match
 nodes.set(key,{...element(),id:key,checked:/\bchecked\b/.test(tag),hidden:/\bhidden\b/.test(tag)})
}
const el=key=>nodes.get(key)
const canvas=el('bay')
canvas.getContext=()=>({configure(){},getCurrentTexture(){
 const {width,height}=canvas
 assert(width>0&&height>0&&width*height<=(recovery?132000:360000),'Phone resolution exceeds budget: '+width+'×'+height)
 sizes.add(width+'×'+height)
 presents++
 return texture({size:[width,height],format:'bgra8unorm',usage:globals.GPUTextureUsage.RENDER_ATTACHMENT})
}})
const listeners=()=>{
 const events={}
 return {addEventListener:(key,fn)=>(events[key]??=[]).push(fn),
   emit:(key,e={})=>{for(const fn of events[key]??[])fn(e)}}
}
const document={...listeners(),hidden:false,visibilityState:'visible',
 documentElement:{dataset:{}},getElementById:el,createElement:element}
const screen={width:390,height:844}
const location=new URL(path)
class BlobURL extends URL{
 static createObjectURL(blob){const url='blob:test/'+(++id);blobs.set(url,blob);return url}
 static revokeObjectURL(url){blobs.delete(url)}
}
const ctx=vm.createContext({...globals,...listeners(),screen,document,console,performance,Worker,location,sessionStorage,
 Blob,URL:BlobURL,URLSearchParams,Response,DecompressionStream,atob,setTimeout,clearTimeout,
 navigator:{gpu,maxTouchPoints:5,hardwareConcurrency:8,deviceMemory:4,userAgentData:{mobile:true},
  userAgent:'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36'},
 matchMedia:q=>({matches:/coarse|hover:\s*none/.test(q)}),innerWidth:390,innerHeight:844,devicePixelRatio:3,
 requestAnimationFrame:f=>{frames.set(++id,f);return id},cancelAnimationFrame:n=>frames.delete(n)})
ctx.window=ctx
let now=performance.now()
async function step(count=1){
 for(let i=0;i<count;i++){
  now+=35
  const next=[...frames.values()]
  frames.clear()
  for(const cb of next)cb(now)
  await sleep(10)
  if(failed)throw failed
 }
}
async function advance(n){
 const goal=presents+n
 for(let i=0;i<40&&presents<goal;i++)await step()
 assert(presents>=goal,'Frame loop stopped. '+el('message').textContent)
}
function visible(on){
 document.hidden=!on
 document.visibilityState=on?'visible':'hidden'
 document.emit('visibilitychange')
}
async function check(){
 device.pushErrorScope('validation')
 await Promise.race([vm.runInContext(js,ctx),workerError])
 assert(frames.size,'No initial callback. '+el('message').textContent)
 let unblock
 gate=new Promise(resolve=>{unblock=resolve})
 await advance(1)
 const stalled=draws,initial=simRequests
 // Logical sizes. Excludes the canvas, alignment and private driver allocations.
 assert(bytes<=76*1024*1024,'Excessive first-frame texture and buffer sizes')
 console.log('First frame resources',bytes,'bytes')
 assert.equal(document.documentElement.dataset.phone,recovery?'safe':'phone')
 assert.equal(store.get(bootKey),'phone','Startup marker missing')
 assert(canvas.width<canvas.height,'Expected portrait')
 await step(8)
 assert.equal(simRequests,initial,'Simulated past a blocked first frame')
 assert.equal(draws,stalled,'Submitted another frame during a GPU stall')
 assert(!el('splash').hidden,'Splash closed without a completed frame')
 gate=null
 unblock()
 await advance(3)
 assert(el('splash').hidden,el('message').textContent)
 el('scale').onchange({target:{value:'1'}})
 await advance(1)
 const before=simTick
 ctx.innerWidth=screen.width=844
 ctx.innerHeight=screen.height=390
 ctx.emit('resize')
 await advance(3)
 assert(canvas.width>canvas.height,'Expected landscape')
 el('climate').value='3'
 el('climate').onchange({target:el('climate')})
 ctx.emit('keydown',{code:'KeyK',target:{tagName:'BODY'}})
 ctx.emit('keyup',{code:'KeyK'})
 assert.equal(el('spot').textContent,'Rock wake')
 assert.equal(el('windSpeed').textContent,'13.0 m/s')
 for(let i=0;i<100&&simTick<=before;i++)await step()
 assert(simTick>before,'Solver stopped')
 visible(false)
 const hiddenDraws=draws,hiddenRequests=simRequests
 await step(8)
 assert.equal(draws,hiddenDraws,'GPU work submitted while hidden')
 assert.equal(simRequests,hiddenRequests,'Solver advanced while hidden')
 visible(true)
 await advance(3)
 el('pause').onclick()
 assert.equal(el('pause').textContent,'Play')
 const stopped=simRequests
 await step(5)
 assert.equal(simRequests,stopped,'Pause requested more solver work')
 el('pause').onclick()
 assert.equal(el('pause').textContent,'Pause')
 await advance(3)
 for(let i=0;i<100&&simRequests===stopped;i++)await step()
 assert(simRequests>stopped,'Play failed to restart the solver')
 await finished()
 assert(!store.has(bootKey),'Startup marker still present after eight completions')
 const err=await device.popErrorScope()
 assert(!err,err?.message)
 assert(el('splash').hidden,el('message').textContent)
 console.log('Phone validation OK ·',Array.from(sizes).join(', '),'·',presents,'frames · tick',simTick)
}
const timeout=setTimeout(()=>{console.error(failed||el('message').textContent);process.exit(1)},120000)
try{await check()}catch(e){console.error(e);process.exitCode=1}
finally{
 clearTimeout(timeout)
 await Promise.all(workers.map(worker=>worker.terminate()))
 device.destroy()
}
process.exit(process.exitCode||0)
