'use strict';
// Run application JS from a trusted Pikes Peak build in Node 24. Stub DOM,
// canvas, data cache and GPU methods, but keep real body, WASM and terrain.
const fs=require('node:fs'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||'release/Pikes-Peak-Surface-06.html','utf8');
const js=html.split('<script>')[1].split('</script>')[0]
.replace('  stageGrid(car,rivals,rigCam,h);','  stageGrid(car,rivals,rigCam,h);globalThis.gpuSlots=peers;globalThis.frameCar=car;')
.replace("const car=new Car(),motor=new MotorAudio(),cam=", "const car=globalThis.viewCar=new Car(),motor=new MotorAudio(),cam=globalThis.gameCam=");
const noop=()=>{},keys={},queue=[],nodes={},failures=[];
let now=5000,submits=0,draws=0,writes=0;
const clean=()=>new Promise(k=>setImmediate(k));
function api(obj={}){return new Proxy(obj,{get:(o,k)=>k==='then'?undefined:k in o?o[k]:noop})}
const enumObj=new Proxy({},{get:()=>1});
const image=(w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h});
const images=[];const canvas=()=>api({drawImage(pic,...args){if(pic instanceof Image){images.push([this.filter,args]);draws++}},measureText:t=>({width:String(t).length*8}),getImageData:(x,y,w,h)=>image(w,h),createImageData:image,createRadialGradient:()=>api(),createLinearGradient:()=>api(),createPattern:()=>api(),getCurrentTexture:()=>texture({size:[1280,720]})});
class E{
 constructor(tag='div',id=''){
  this.previousElementSibling={};this.tagName=tag.toUpperCase();this.id=id;this.style=api();this.classList=api();this.options=[];this.children=[];this.dataset={};this.attrs={};this.selectedIndex=0;this.value='0';this.textContent='';this.hidden=false;
  this.width=this.clientWidth=640;this.height=this.clientHeight=360;this.parentElement={clientWidth:1280,clientHeight:720};this.events={}
 }
 setAttribute(k,v){this.attrs[k]=String(v)}
 getAttribute(k){return this.attrs[k]||null}
 removeAttribute(k){delete this.attrs[k]}
 get firstElementChild(){return this.children[0]??(this.children[0]=new E())}
 get firstChild(){return this.firstElementChild}
 get lastChild(){return this.children.at(-1)??this.firstChild}
 getContext(){return this.ctx??=canvas()}
 getBoundingClientRect(){return {left:0,top:0,x:0,y:0,width:this.width,height:this.height}}
 append(...e){this.children.push(...e)}
 appendChild(e){this.append(e);return e}
 replaceChildren(...e){this.children=e}
 add(e){this.options.push(e)}
 addEventListener(k,f){(this.events[k]??=[]).push(f)}
 querySelector(){return new E()}
 querySelectorAll(){return []}
 focus(){} remove(){} blur(){} scrollIntoView(){}
 click(){this.onclick?.({preventDefault:noop});for(const f of this.events.click||[])f({preventDefault:noop})}
}
for(const [s,tag,id] of html.split('<script>')[0].matchAll(/<(\w+)\b[^>]*?\bid="([^"]+)"[^>]*>/g)){
 let el=nodes[id]=new E(tag,id);el.hidden=/\bhidden\b/.test(s);el.value=s.match(/\bvalue="([^"]*)"/)?.[1]??'0'
}
for(const [,tag,opts] of html.split('<script>')[0].matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/g)){
 const id=tag.match(/id="([^"]+)"/)?.[1];if(!id)continue;
 let e=nodes[id];
 for(const [,attrs,label] of opts.matchAll(/<option\b([^>]*)>([^<]*)/g)){let o=new E();o.value=attrs.match(/value="([^"]+)"/)?.[1]??label;if(attrs.includes('selected'))e.selectedIndex=e.options.length;e.add(o)}
 e.value=e.options[e.selectedIndex]?.value||'0';
}
const document=api({body:new E('body'),hidden:false,createElement:t=>new E(t),getElementById:id=>{if(!nodes[id])throw Error('Missing actual HTML element #'+id);return nodes[id]},querySelectorAll:()=>[]});
const texture=o=>api({width:o.size[0]||o.size.width,height:o.size[1]||o.size.height,createView:()=>({})});
const pipeline=()=>api({getBindGroupLayout:()=>({})});
const stats={viewport:[],draw:[],packets:[],compute:0};
const pass=()=>api({setViewport(...args){stats.viewport.push(args)},setVertexBuffer(b,buf){assert(buf,'missing vertex buffer')},dispatchWorkgroups(){stats.compute++},draw(){draws++},drawIndexed(n){draws++;stats.draw.push(n)}});
const context=api({onSubmittedWorkDone:()=>Promise.resolve(),submit(){submits++},writeBuffer(b,o,data){writes++;if(o===0&&data instanceof Float32Array&&data.length===280){stats.packets.push(data.slice());assert(data.every(Number.isFinite),"Non-finite frame uniform")}},writeTexture(){writes++}});
const device=api({limits:{maxTextureDimension2D:8192},queue:context,features:new Set(),popErrorScope:async()=>null,lost:new Promise(noop),createCommandEncoder:()=>api({beginComputePass:pass,beginRenderPass:pass,finish:()=>({})}),
 createShaderModule:()=>({getCompilationInfo:async()=>({messages:[]})}),createTexture:texture,
 createBuffer:o=>api({size:o.size,mapAsync:async()=>{},getMappedRange:(offset=0,n=o.size)=>new ArrayBuffer(n)}),
 createBindGroup:()=>({}),createSampler:()=>({}),createComputePipelineAsync:async()=>pipeline(),createRenderPipelineAsync:async()=>pipeline(),createRenderPipeline:pipeline});
const gpu={requestAdapter:async()=>({features:new Set(),requestDevice:async()=>device}),getPreferredCanvasFormat:()=>'bgra8unorm'};
let csv;const files=new Map();
URL.createObjectURL=blob=>{if(blob.type==='text/csv')csv=blob;const id='blob:'+Math.random();files.set(id,blob);return id};
URL.revokeObjectURL=id=>files.delete(id);
if(!process.env.NO_WORKERS){
 const {Worker}=require('node:worker_threads');
 globalThis.Worker=class WorkerFacade{
  constructor(url){
   this.queue=[];this.dead=false;
   files.get(url).text().then(src=>{
    if(this.dead)return;
    const code='const {parentPort}=require("node:worker_threads");let onmessage;const self=globalThis;function postMessage(data,transfer){parentPort.postMessage(data,transfer)};\n'+src+'\nparentPort.on("message",data=>onmessage({data}));';
    this.w=new Worker(code,{eval:true});this.w.on('message',data=>this.onmessage?.({data}));
    this.w.on('error',err=>{if(!this.dead){console.error(err);this.onerror?.({preventDefault:noop,message:err.message})}});
    for(const a of this.queue)this.w.postMessage(...a);
    this.queue.length=0;
   })
  }
  terminate(){this.dead=true;this.w?.terminate()}
  postMessage(...a){if(!this.w)this.queue.push(a);else this.w.postMessage(...a)}
 }
}
const actions={};const nav={gpu,getGamepads:()=>[],deviceMemory:8,hardwareConcurrency:8};
Object.defineProperty(globalThis,'navigator',{value:nav,configurable:true});
const cachekey=js.match(/async function bakeRoadTexture\(\)\{\s*const key='([^']+)'/)[1];
const db={open(name){const req={};queueMicrotask(()=>{if(name!=='surface-shift-materials'){req.onerror?.();return}
 req.result={close:noop,transaction(){const tx={objectStore:()=>({get:()=>({result:{key:cachekey,pixels:new Uint8Array(8388608)}})})};queueMicrotask(()=>tx.oncomplete?.());return tx}};req.onsuccess()});return req}};
const storage={getItem:()=>null,setItem:noop,removeItem:noop};
Object.assign(globalThis,{document,window:globalThis,innerWidth:1280,innerHeight:720,devicePixelRatio:1,location:{search:process.argv[3]||'',href:'https://example.invalid/run.html'},performance:{now:()=>now},requestAnimationFrame:f=>queue.push(f),cancelAnimationFrame:noop,addEventListener:(k,f)=>(keys[k]??=[]).push(f),removeEventListener:noop,
 indexedDB:db,localStorage:storage,sessionStorage:storage,Option:class{constructor(t,v){this.value=v;this.text=t}},Path2D:class{constructor(){return api()}},ResizeObserver:class{observe(){}},matchMedia:()=>api({matches:false}),GPUTextureUsage:enumObj,GPUBufferUsage:enumObj,GPUShaderStage:enumObj,GPUMapMode:enumObj,Image:class{constructor(){this.width=2048;this.height=3072}async decode(){} }});
for(const name of ['warn','error']){
 const fn=console[name];console[name]=(...a)=>{fn(...a.map(v=>v instanceof Error?v.stack:v));if(name==='error'||a[0] instanceof Error)failures.push(a[0])}
}
const fire=(type,code)=>{for(const f of keys[type]||[])f({code,key:code,preventDefault:noop,stopPropagation:noop,ctrlKey:code==='ControlLeft'})};
async function step(n=1,ms=1000/120){
 for(let i=0;i<n;i++){
  now+=ms;const batch=queue.splice(0);assert(batch.length,'no frame scheduled');for(const f of batch)f(now);await clean();
  if(failures.length)throw failures[0]
 }
}
async function tap(code){fire('keydown',code);fire('keyup',code);await step(2);console.log(code,nodes.surfaceName.textContent)}
(async()=>{
 await (0,eval)(js);await clean();
 console.log('boot',nodes.status.textContent,queue.length,submits,draws);
 if(failures.length)throw failures[0];
 assert(queue.length);

 const mud=process.argv[3]?.includes('weather=mud');
 nodes.course.click();nodes.freeWeather.selectedIndex=mud?4:3;nodes.freeRoad.selectedIndex=0;nodes.startFree.click();await step(5);
 if(mud){
  assert.equal(nodes.surfaceName.textContent,'Mud · Tarmac');
  await tap('ControlLeft');assert.equal(nodes.surfaceName.textContent,'Mud · Gravel');
  await tap('ControlRight');assert.equal(nodes.surfaceName.textContent,'Mud · Tarmac')
 }
 const c=globalThis.viewCar;assert(c);
 c.netId=2;
 const rivals=globalThis.peakRivals=[];
 for(const [i,z] of [8,14,29,34,-9,-14,-19].entries()){
  const r=new Car();r.reset(c.s+c.direction*z,c.direction);
  r.netId=(i+2)%8+1;r.x=i%2?1:-1;r.settle(false);r.brake=.59;
  rivals.push(r)
 }

 gameCam.mode=2;images.length=0;
 await step(2,240);console.log('front',images.length,images.map(a=>a[0]));
 assert(images.length);assert(images.some(a=>a[0]==='hue-rotate(40deg)'));
 images.length=0;fire('keydown','KeyX');await step(2,240);fire('keyup','KeyX');
 console.log('rear',images.length,images.map(a=>a[0]));
 assert(images.some(a=>a[0]==='hue-rotate(181deg)'));
 console.log('PASS. Actual Lite projection. Mock Canvas.');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
