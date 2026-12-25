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
const canvas=()=>api({measureText:t=>({width:String(t).length*8}),getImageData:(x,y,w,h)=>image(w,h),createImageData:image,createRadialGradient:()=>api(),createLinearGradient:()=>api(),createPattern:()=>api(),getCurrentTexture:()=>texture({size:[1280,720]})});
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
 indexedDB:db,localStorage:storage,sessionStorage:storage,Option:class{constructor(t,v){this.value=v;this.text=t}},Path2D:class{constructor(){return api()}},ResizeObserver:class{observe(){}},matchMedia:()=>api({matches:false}),GPUTextureUsage:enumObj,GPUBufferUsage:enumObj,GPUShaderStage:enumObj,GPUMapMode:enumObj,Image:class{constructor(){throw Error('Lite renderer requested after WebGPU error')} }});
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
 assert(queue.length&&submits&&draws);

 if(process.argv[3]?.includes('impact=contact')){
  const c=globalThis.viewCar,w=c.wheels[1],banner=nodes.looseCorners;
  console.log('Contact inspection',c.kit.name,c.grounded,w.hubDamage,w.contact?.type,w.contact?.gap,banner.textContent);
  assert.equal(nodes.inspection.hidden,false);
  assert.equal(c.kit.name,'Chains');assert.equal(w.contact.type,'air');
  assert(w.contact.gap>.025&&!w.load&&w.contact.grip===0);
  assert(banner.textContent.includes('FR air'));const text=banner.textContent;
  nodes.pristine.click();await step(2);assert.equal(banner.textContent,'');
  nodes.pristine.click();await step(2);assert.equal(banner.textContent,text);
  assert(!failures.length);console.log('PASS. Bent FR chained tyre over snow. Inspection compare and restore. Mock WebGPU.');process.exit(0);
 }
 if(process.argv[3]?.includes('impact=tear')){
  const c=globalThis.viewCar;assert(c);
  assert.equal(c.hubMask,3);assert.equal(c.partMask,513);
  assert.equal(c.fragments.filter(Boolean).length,4);
  assert.equal(nodes.inspection.hidden,false);
  const text=nodes.deformationInfo.textContent;
  assert(text.includes('4 parts off'),text);
  nodes.pristine.click();await step(2);assert.equal(nodes.deformationInfo.textContent,'Original geometry');
  nodes.pristine.click();await step(2);assert.equal(nodes.deformationInfo.textContent,text);
  assert(!failures.length);console.log('PASS. Inspect, restore stock geometry and compare. Mock WebGPU.',text);process.exit(0);
 }
 nodes.course.click();nodes.freeWeather.selectedIndex=3;nodes.startFree.click();await step(5);
 const c=globalThis.viewCar;assert(c);
 c.netId=2;
 const rivals=globalThis.peakRivals=[];
 for(const [i,z] of [8,14,29,34,-9,-14,-19].entries()){
  const r=new Car();r.reset(c.s+c.direction*z,c.direction);
  r.netId=(i+2)%8+1;r.x=i%2?1:-1;r.settle(false);r.brake=.59;
  rivals.push(r)
 }
 gameCam.mode=7;
 const reset=()=>{stats.draw.length=stats.packets.length=stats.viewport.length=stats.compute=0};
 reset();await step(6);
 console.log('local',c.s,c.direction,gameCam.mode,'peers',gpuSlots.length,'shadow viewports',stats.viewport.slice(0,8));
 console.log('visible',gpuSlots.map(a=>[a.id,a.main,a.mirror,a.tile,a.pose.p.map(v=>v.toFixed(2))]));
 assert.equal(gpuSlots.length,7);
 assert.equal(gpuSlots.filter(a=>a.main).length,4);assert.equal(gpuSlots.filter(a=>a.mirror).length,3);
 const seen=new Set(stats.packets.map(b=>b[180]));
 assert.equal(seen.size,8);
 const tiles=stats.viewport.slice(0,8);
 for(let i=0;i<8;i++)for(let j=i+1;j<8;j++){
  const [x,y,w,h]=tiles[i],[u,v,a,b]=tiles[j];
  assert(x+w<=u||u+a<=x||y+h<=v||v+b<=y);
 }
 for(const b of stats.packets){
  const slot=b[182];if(!slot)continue;
  assert.equal(b[181],8);
  assert(rivals.some(r=>r.netId===b[180]&&Math.abs(r.s-b[108])<.0005));
  assert(Math.abs(b[71]-.59)<1e-5);assert.equal(b[183],c.s);assert.equal(b[184+slot*12],b[68]);
 }
 console.log('peer actual draws',stats.draw.filter(n=>[198474,49896,522294,770934].includes(n)));
 reset();
 for(const r of rivals.slice(0,2)){r.dent([.66,.05,2.21],28000,[0,0,-1]);r.structure.flush()}
 await step(6);
 assert(gpuSlots[0].deform&&gpuSlots[1].deform);
 assert(gpuSlots[0].geometry!==gpuSlots[1].geometry&&gpuSlots[1].geometry!==gpuSlots[2].geometry);
 assert.equal(gpuSlots[2].geometry,gpuSlots[3].geometry);
 console.log('independent damage buffers',gpuSlots.slice(0,3).map(s=>s.geometry.size));
 const first=rivals[0];
 first.reset(first.s,c.direction);first.settle(false);await step(6);
 assert.equal(gpuSlots[0].geometry,gpuSlots[2].geometry);
 gameCam.mode=0;reset();await step(6);
 assert(stats.packets.some(b=>b[180]===2));
 c.netId=0;globalThis.peakRivals=[];reset();await step(6);
 assert(!stats.viewport.length);assert(!gpuSlots.length);
 console.log('PASS. Mock GPU. Rear and direct pose routing, no overlapping shadow tiles, distinct damage streams, repair, leave.');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
