import {create,globals} from 'webgpu'
import fs from 'node:fs'
import vm from 'node:vm'
import {Worker as NodeWorker} from 'node:worker_threads'
const t=fs.readFileSync(new URL('../Camp-Mlaska-12.1.html',import.meta.url),'utf8'),js=t.split('<script>')[1].split('</script>')[0]
const g=create(['backend=null']),a=await g.requestAdapter(),can=process.argv[2]!=='wall'&&a.features.has('timestamp-query')
const d=await a.requestDevice({requiredFeatures:can?['timestamp-query']:[]})
const fake={getPreferredCanvasFormat:()=> 'bgra8unorm',requestAdapter:async()=>({requestDevice:async()=>d,features:d.features,info:a.info})}
let nodes={},events={},queue=[],exception=null
const el=id=>nodes[id]??={id,children:[],hidden:true,value:0,classList:{toggle(){}},appendChild(o){this.children.push(o)},getContext(){return {configure(){},getCurrentTexture:()=>d.createTexture({size:[this.width,this.height],format:'bgra8unorm',usage:globals.GPUTextureUsage.RENDER_ATTACHMENT})}}}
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
let ctx=vm.createContext({...globals,performance,Blob,Response,DecompressionStream,atob,Worker,URL:{createObjectURL:o=>String(blobs.push(o)-1),revokeObjectURL(){}},navigator:{gpu:fake},document:{getElementById:el,createElement:()=>({classList:{toggle(){}}})},innerWidth:960,innerHeight:540,devicePixelRatio:1,requestAnimationFrame:f=>queue.push(f),addEventListener:(id,f)=>events[id]=f,console})
d.pushErrorScope('validation')
ctx.bakes=0
// Count full, coherent sky publications without changing any draw parameters.
await vm.runInContext(js.replace('if(slice===12){','if(slice===12){globalThis.bakes++;'),ctx)
if(!queue.length)throw Error(nodes.message.textContent)
console.log('startup OK',can)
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
 cb(now+=12)
 await new Promise(r=>setTimeout(r,12))
}
if(!ctx.bakes)throw Error("Missing sky cache publish")
console.log("verified sky publications",ctx.bakes)
let err=await d.popErrorScope();console.log('validation:',err?.message||'ok',nodes.solver.textContent,nodes.status.textContent,nodes.splash.hidden)
d.destroy();process.exit(err||exception||!nodes.splash.hidden?1:0)
