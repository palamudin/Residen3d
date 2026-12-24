import {create,globals} from 'webgpu'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {Worker as NodeWorker} from 'node:worker_threads'
const t=fs.readFileSync(new URL('../Camp-Mlaska-17.html',import.meta.url),'utf8'),js=t.split('<script>')[1].split('</script>')[0]
const g=create(['backend=null']),a=await g.requestAdapter(),can=process.argv[2]!=='wall'&&a.features.has('timestamp-query')
const d=await a.requestDevice({requiredFeatures:can?['timestamp-query']:[]})
const fake={getPreferredCanvasFormat:()=> 'bgra8unorm',requestAdapter:async()=>({requestDevice:async()=>d,features:d.features,info:a.info})}
let nodes={},events={},queue=[],exception=null
const control=()=>({classList:{toggle(){}},attrs:{},setAttribute(k,v){this.attrs[k]=v},focus(){},blur(){}})
const el=id=>nodes[id]??={...control(),id,children:[],hidden:true,value:0,appendChild(o){this.children.push(o)},getContext(){return {configure(){},getCurrentTexture:()=>d.createTexture({size:[this.width,this.height],format:'bgra8unorm',usage:globals.GPUTextureUsage.RENDER_ATTACHMENT})}}}
const blobs=[]
class Worker{
 constructor(blob){
   blobs[+blob].text().then(s=>{
    let w=this.w=new NodeWorker(`const {parentPort}=require('node:worker_threads')
global.self={postMessage:(d,t)=>parentPort.postMessage(d,t)}
parentPort.on('message',v=>self.onmessage({data:v}))
`+s,{eval:true})
    w.on('error',e=>{console.error(e);exception=e})
    w.on('message',data=>this.onmessage({data}))
    for(let [d,t] of this.list)w.postMessage(d,t)
   })
   this.list=[]
 }
 terminate(){this.w.terminate()}
 postMessage(d,t){if(this.w)this.w.postMessage(d,t);else this.list.push([d,t])}
}
let ctx=vm.createContext({...globals,performance,Blob,Response,DecompressionStream,atob,Worker,URL:{createObjectURL:o=>String(blobs.push(o)-1),revokeObjectURL(){}},navigator:{gpu:fake},document:{getElementById:el,createElement:control},innerWidth:960,innerHeight:540,devicePixelRatio:1,requestAnimationFrame:f=>queue.push(f),addEventListener:(id,f)=>events[id]=f,console})
d.pushErrorScope('validation')
ctx.bakes=0
// Inspect the scheduled commands independently of the in-app benchmark.
let previousSea,previousWind
let above=0,dives=0,draws=0,pausedTime=null
const labels=[],clocks=[]
const begin=globals.GPUCommandEncoder.prototype.beginRenderPass
globals.GPUCommandEncoder.prototype.beginRenderPass=function(desc){
 labels.push(desc.label)
 return begin.call(this,desc)
}
const write=globals.GPUQueue.prototype.writeBuffer
globals.GPUQueue.prototype.writeBuffer=function(buffer,offset,data,...rest){
 if(buffer.size===272&&data.length===68&&data[35]!==0)clocks.push(Array.from(data))
 return write.call(this,buffer,offset,data,...rest)
}
function checkViews(){
 if(!labels.includes('Finish'))return
 const direct=clocks[0],mirrors=clocks.filter(m=>m[31]===1)
 const aboveWater=direct[17]>=0
 const required=aboveWater?1:0
 const count=key=>labels.filter(x=>x===key).length
 if(count('Camp')!==1||count('Bay reflection')!==required||
    count('Mirror footprint 2')!==required||mirrors.length!==required||
    labels.indexOf('Camp')>labels.indexOf('STING · moving shore')||
    (required&&labels.indexOf('Mirror footprint 2')>labels.indexOf('Camp')))
     throw Error('Unpaired commands '+labels.join(', '))
 const t=direct[19]
 const refresh=previousSea!==t||previousWind!==direct[41]
 const n=Number(refresh)
 if(count('orbitMap')!==n||count('capStep')!==n||
    (refresh&&!(labels.indexOf('orbitMap')<labels.indexOf('capStep')&&labels.indexOf('capStep')<labels.indexOf('Camp'))))
    throw Error('Out-of-sync offshore film '+labels)
 previousSea=t;previousWind=direct[41]
 if(t!==direct[51]||mirrors.some(v=>v[19]!==t||v[51]!==t||v[17]!==-direct[17]))throw Error('Skew in camera, FFT or wind time')
 if(direct[44]===2){
    if(pausedTime!==null&&t!==pausedTime)throw Error('Solver advanced during Still')
    pausedTime=t
 }
 draws++
 if(aboveWater)above++;else dives++
}
// Count full, coherent sky publications without changing any draw parameters.
await vm.runInContext(js.replace('if(slice===12){','if(slice===12){globalThis.bakes++;'),ctx)
if(!queue.length)throw Error(nodes.message.textContent)
console.log('startup OK',can)
const nav=el('shots').children
assert.deepEqual(nav.map(b=>b.attrs['aria-label']),['Velika Mlaska','Shingle','Camp shade','Breakwater','Mala Mlaska','Counterflow','Drone'])
const weather=el('weatherList').children,mark=el('weatherMark'),picker=el('climate')
assert.equal(weather.length,9)
const art=new Set()
for(const i of [0,2,3,4,5,6,7,8,1]){
  picker.onclick()
  assert.equal(el('weatherPanel').hidden,false)
  weather[i].onclick()
  assert.equal(el('weatherPanel').hidden,true)
  assert.equal(weather[i].attrs['aria-pressed'],'true')
  assert.equal(picker.value,String(i))
  assert.match(mark.innerHTML,/<svg/)
  art.add(mark.innerHTML)
}
assert.equal(art.size,9)
const day=mark.innerHTML
el('solar').value='22.5';el('solar').oninput()
assert.equal(el('clock').textContent,'22:30')
assert.notEqual(mark.innerHTML,day)
el('hour').value='15.6';el('hour').oninput()
assert.equal(el('solarTime').textContent,'15:36')
assert.equal(mark.innerHTML,day)
nav[6].onclick()
const canvas=el('bay')
canvas.setPointerCapture=()=>{}
canvas.clientHeight=540
canvas.getBoundingClientRect=()=>({left:0,top:0,width:960,height:540})
const droneInfo=()=>el('droneInfo').textContent
const start=droneInfo()
assert.match(start,/94.0 m range/)
canvas.onwheel({deltaY:-240,preventDefault(){}})
assert.notEqual(droneInfo(),start)
const pointer=(x,y,t,button=0)=>({clientX:x,clientY:y,timeStamp:t,pointerId:1,button})
const drag=(button,dx,dy)=>{
  canvas.onpointerdown(pointer(480,270,0,button))
  canvas.onpointermove(pointer(480+dx,270+dy,100,button))
  canvas.onpointerup(pointer(480+dx,270+dy,110,button))
}
drag(0,40,180);drag(2,35,13)
const orbit=droneInfo()
events.keydown({code:'KeyZ',target:{tagName:'BODY'}})
assert.notEqual(droneInfo(),orbit)
events.keydown({code:'Home',target:{tagName:'BODY'}})
assert.equal(droneInfo(),start)
nav[1].onclick()
assert.equal(el('droneInfo').hidden,true)
console.log('verified seven cameras, drone input, nine distinct weather marks and clock sync')
let now=performance.now()
for(let j=0;j<300;j++){
 let cb=queue.shift()
 if(!cb)throw Error('Stopped '+nodes.message.textContent)
 if(j<33&&j%4===2)events.keydown({code:'Digit'+((Math.floor(j/4)%8)+1),key:((Math.floor(j/4)%8)+1),target:{tagName:'BODY'}})
 if(j===6||j===11)events.keydown({code:j===6?'Digit9':'Digit0',target:{tagName:'BODY'}})
 if(j===6||j===11||j===17)el("climate").onchange({target:{value:j===6?0:j===11?6:7}})
 if(j===18||j===20){
   events.keydown({code:j===18?'KeyT':'KeyR',target:{tagName:'BODY'}})
   if(el('spot').textContent!==(j===18?'Shallows':'Quay'))throw Error('New camera shortcut failed')
 }
 if(j===21||j===23){
   events.keydown({code:j===21?'KeyG':'KeyB',target:{tagName:'BODY'}})
   if(el('spot').textContent!==(j===21?'Footfalls':'Bark'))throw Error('Detail shortcut failed')
 }
 if(j===1){
   events.keydown({code:'KeyL',target:{tagName:'BODY'}})
   if(el('spot').textContent!=='Foam')throw Error('L camera missing')
   el('wind').value=16;el('wind').oninput()
   el('wave').onchange({target:{value:1.32}})
   el('entrainment').oninput({target:{value:0}})
   el('halfLife').oninput({target:{value:4.5}})
   el('foamView').onchange({target:{value:3}})
 }
 if(j===4||j===5){
   events.keydown({code:j===4?'KeyK':'KeyI',target:{tagName:'BODY'}})
   if(el('spot').textContent!==(j===4?'Rock wake':'Windward'))throw Error('Missing inspection camera')
 }
 if(j===2){
   el('wave').onchange({target:{value:1}})
   el('entrainment').oninput({target:{value:1}})
   el('foamView').onchange({target:{value:0}})
 }
 if(j===3)el('test').onclick()
 if(j===12){
   events.keydown({code:'KeyY',target:{tagName:'BODY'}})
   if(el('spot').textContent!=='Moorings')throw Error('Missing reflection camera')
 }
 if(j===7){
   events.keydown({code:'KeyJ',target:{tagName:'BODY'}})
   if(el('spot').textContent!=='Tufts')throw Error('Missing close grass camera')
 }
 if(j===8){
   events.keydown({code:'KeyP',target:{tagName:'BODY'}})
   if(el('spot').textContent!=='Impact')throw Error('Missing impact camera')
 }
 if(j===9){
   events.keydown({code:'KeyU',target:{tagName:'BODY'}})
   if(el('spot').textContent!=='Curl')throw Error('Missing curl camera')
 }
 if(j===13||j===15){
   events.keydown({code:j===13?'KeyN':'KeyO',target:{tagName:'BODY'}})
   if(el('spot').textContent!==(j===13?'Surface':'Drift'))throw Error('Open-water camera shortcut')
 }
 if(j===19)events.resize()
 if(j===25)now+=21000
 if(j===29)el('pause').onclick()
 if(j===27||j===30)el("mode").onchange({target:{value:j===27?1:2}})
 if(j===28||j===32)el("climate").onchange({target:{value:j===28?3:2}})
 if(j===164&&!el('progress').textContent.includes('128 / 128'))throw Error('History did not converge')
 if(j===166&&!el('progress').textContent.includes(' 1 / 128'))throw Error('History reset failed')
 if(j===164)console.log("path",el("progress").textContent)
 if(j===165){events.resize();el("rain").oninput()}
 if(j===166)console.log("reset",el("progress").textContent)
 if(j===169)el("pause").onclick()
 if(j===171||j===173)el("msaa").onchange({target:{checked:j===173}})
 if(j>181&&ctx.bakes>=2)break
 labels.length=clocks.length=0
 cb(now+=12)
 checkViews()
 await new Promise(r=>setTimeout(r,12))
}
if(!above||!dives||!draws)throw Error('Missing view test')
const report=JSON.parse(await blobs[Number(el('json').href)].text())
if(!report.pacing.draws||report.pacing.unpairedOrStale||report.pacing.maxUniformSkewMs||
   report.pacing.aboveWater!==report.pacing.mirrorDraws)throw Error('Pacing audit failed')
console.log('verified submissions', {draws,above,dives},'max clock skew',report.pacing.maxUniformSkewMs)
if(!ctx.bakes)throw Error("Missing sky cache publish")
console.log("verified sky publications",ctx.bakes)
let err=await d.popErrorScope();console.log('validation:',err?.message||'ok',nodes.solver.textContent,nodes.status.textContent,nodes.splash.hidden)
d.destroy();process.exit(err||exception||!nodes.splash.hidden?1:0)
