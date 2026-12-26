// Node 24 smoke test. Real application code, WASM, asset banks, world and
// worker threads. DOM and device are stand-ins; no pixels are rasterized.
const fs=require('node:fs'),vm=require('node:vm'),A=require('node:assert/strict')
const {Worker:NodeWorker}=require('node:worker_threads'),{resolveObjectURL}=require('node:buffer')
const html=fs.readFileSync(process.argv[2]||'ready/Camp-Mlaska-24.html','utf8')
A.match(html,/<input id="pebbleDensity"[^>]+min="1" max="20" step="1"/)
A(!/id="grains[0-9]/.test(html))
// Check direct hosted links, migration from old saved tiers, storage blocked.
const tierSetup=html.slice(html.indexOf(" const togglePebbles="),html.indexOf(" const drawLayers="))
const startTier=Function('by','localStorage','location',tierSetup+';return selectedLevel()')
for(const preset of [0,...Array.from({length:20},(_,i)=>i+1),21]){
 const ui={},by=k=>ui[k]??={setAttribute(){}}
 const actual=startTier(by,{getItem(){throw Error('unavailable')}},{search:'?pebbles='+preset})
 A.equal(actual,Math.min(20,preset))
 A.equal(ui.pebbles.checked,!!preset)
 if(preset)A.equal(+ui.pebbleDensity.value,Math.min(20,preset))
}
for(const n of [1,2,4,8]){
 const saved={'mlaska-pebbles':'1','mlaska-granularity':String(n)}
 A.equal(startTier(()=>({setAttribute(){}}),{getItem:k=>saved[k]},{search:''}),n)
}
console.log('Passed all 20 hosted levels, disabled, clamped, blocked storage and legacy preferences.')
const tiers=[3,9,20,7,0,19,1],requested=[]
let tab=0,nextChange=13,stable=0,workerIdentities=new Set(),packetsByDensity=new Set()
const cores=Number(process.argv[3]||6)
const idle=()=>{},empty=()=>new Proxy({},{get:(o,p)=>p in o?o[p]:idle})
let frame=0,loose=0,staticDraws=0,calls=[],last=''
const gpuPass=()=>Object.assign(empty(),{
 setPipeline(p){last=p.label},
 drawIndexed(_,n){if(last.startsWith('loose'))loose+=n;if(last.startsWith('grit'))staticDraws+=n}
})
const image=()=>({createView:()=>({}),destroy:idle})
const dev={
 limits:{maxTextureDimension2D:8192},features:new Set(), lost:new Promise(idle),
 createTexture:opt=>({...image(),width:opt.size[0],height:opt.size[1]}),createBuffer:opt=>opt,createSampler:()=>({}),
 createShaderModule:()=>({getCompilationInfo:async()=>({messages:[]})}),
 createRenderPipelineAsync:async opt=>({label:opt.label,getBindGroupLayout:()=>({})}),
 createComputePipelineAsync:async opt=>({label:opt.label,getBindGroupLayout:()=>({})}),
 createBindGroup:({entries})=>{for(let e of entries)A(e.resource,'missing slot '+e.binding);return {}},
 createCommandEncoder:()=>Object.assign(empty(),{beginRenderPass:gpuPass,beginComputePass:gpuPass}),
 queue:{submit:idle,onSubmittedWorkDone:async()=>{},writeTexture:idle,
  writeBuffer(dst,base,src,from=0,n){
    let stride=src.BYTES_PER_ELEMENT||1
    const bytes=n===undefined?src.byteLength-stride*from:n*stride
    A(base+bytes<=dst.size&&stride*from+bytes<=src.byteLength,'buffer overrun')
  }}
}
const gpu={requestAdapter:async()=>({features:new Set(),requestDevice:async()=>dev}),getPreferredCanvasFormat:()=>''}
const ui={},saved={}
function element(id){
 const tag=html.match(new RegExp('<[^>]* id="'+id+'"[^>]*>'))?.[0]||''
 return {id,value:tag.match(/value="([^"]+)"/)?.[1]||'1',checked:tag.includes('checked'),
 children:[],setAttribute:idle,appendChild(b){this.children.push(b)},classList:{toggle:idle},addEventListener:idle,
 style:{},dataset:{},focus:idle,blur:idle,contains:()=>false,getContext:()=>({configure:idle,getCurrentTexture:image})}
}
class Worker {
 constructor(url){
  const source=resolveObjectURL(url)
  this.worker=new NodeWorker(`
   const {parentPort}=require('node:worker_threads')
   globalThis.self=globalThis
   globalThis.postMessage=(obj,tx)=>parentPort.postMessage(obj,tx)
   parentPort.once("message",src=>{
     new Function(src)()
     parentPort.on("message",data=>self.onmessage({data}))
   })`,{eval:true})
  this.worker.on('message',data=>this.onmessage?.({data})).on('error',e=>{throw e})
  this.ready=source.text().then(src=>this.worker.postMessage(src))
 }
 postMessage(obj,tx){
  if(obj.init!==undefined)workerIdentities.add(this)
  if(obj.layers)packetsByDensity.add(obj.level)
  this.ready.then(()=>this.worker.postMessage(obj,tx))}
 terminate(){this.worker.terminate()}
}
Object.defineProperty(globalThis,'navigator',{value:{gpu,hardwareConcurrency:cores}})
Object.assign(globalThis,{window:globalThis,self:globalThis,Worker,
 GPUBufferUsage:{},GPUTextureUsage:{},innerHeight:800,innerWidth:1280,devicePixelRatio:1,
 location:{protocol:'file:',search:''},localStorage:{getItem:k=>saved[k],setItem:(k,v)=>saved[k]=v},
 document:{getElementById:id=>ui[id]??=element(id),createElement:()=>element(''),addEventListener:idle},
 addEventListener:idle,requestAnimationFrame(fn){
  setTimeout(()=>{
   frame++
   if(frame===1)ui.shots.children[1].onclick()
   if(frame===3||frame===7){
    ui.pebbles.checked=frame===3
    ui.pebbles.onchange()
    A.equal(saved['mlaska-pebbles'],frame===3?'1':'0')
    A(ui.stones.textContent.includes(frame===3?'96,000':'28,672'))
   }
   if(frame===4||frame===8){ui.msaa.checked=frame===4;ui.msaa.onchange({target:ui.msaa})}
   loose=staticDraws=0
   fn(performance.now())
   calls.push({loose,staticDraws})
   if(frame===10){
    for(let slider=1;slider<=20;slider++){
     ui.pebbleDensity.value=String(slider);ui.pebbleDensity.oninput()
     A.equal(ui.densityValue.textContent,slider+'×')
     A(ui.pebbleLabel.textContent.includes((96000*slider).toLocaleString('en')))
     A.equal(saved['mlaska-pebbles'],'0')
    }
    A.equal(workerIdentities.size,1)
    ui.pebbleDensity.onblur()
   }
   if(frame>=nextChange&&tab<tiers.length){
    const n=tiers[tab]
    if(!stable){
      if(!n){ui.pebbles.checked=false;ui.pebbles.onchange()}
      else{
       ui.pebbleDensity.value=String(n);ui.pebbleDensity.oninput();ui.pebbleDensity.onchange()
       A.equal(saved['mlaska-granularity'],String(n))
      }
      A.equal(saved['mlaska-pebbles'],n?'1':'0')
      stable=1
    }else if(loose===(n?96000*n:28672)&&packetsByDensity.has(n)){
     if(++stable>=5){
      requested.push(n)
      console.log('Drawn',loose,'with',workerIdentities.size,'created workers')
      stable=0;tab++;nextChange=frame+4
     }
    }
   }
   if(tab===tiers.length){
    A.deepEqual(requested,tiers)
    A.equal(workerIdentities.size,Math.min(20,Math.max(1,cores-2)))
    const counts=[...new Set(calls.map(c=>c.loose))]
    console.log('Draw counts',counts)
    for(const n of [28672,96000,288000,864000,1920000])A(counts.includes(n),'did not draw '+n)
    A.equal(calls.at(-1).loose,96000)
    A.equal(calls[1].loose,28672);A.equal(calls[3].loose,96000);A.equal(calls[8].loose,28672)
    A(calls[3].staticDraws>calls[1].staticDraws)
    A.equal(calls[1].staticDraws,calls[8].staticDraws)
    console.log('PASS application startup, Shingle preset, scrubbing, 20×, arbitrary tiers, switch both ways and MSAA with '+cores+' reported cores. Mock DOM and GPU.')
    process.exit(0)
   }
  },26)
 }})
setTimeout(()=>{throw Error('Startup timeout at '+ui.message?.textContent)},120000)
console.error=(e)=>{console.log(e.stack||e);process.exit(1)}
vm.runInThisContext(html.split('<script>')[1].split('</script>')[0],{filename:'mlaska-inline.js'})
