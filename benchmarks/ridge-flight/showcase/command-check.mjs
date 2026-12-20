// Execute the real host branches and asset staging on stubbed GPU endpoints.
// Nothing rasterizes, creates a real GPU device or presents any pixels.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import test from 'node:test'
import {createResidentGraph} from '../graph/bridge.mjs'
import {createPilot,IDLE} from '../flight/controller.mjs'
import {expandedBackend} from './native.mjs'
import {ridgeShowcase} from './ridge.mjs'
import {contactWeather} from './lighting/contact-gpu.mjs'
import {withOpenOcean} from './ocean/weather-adapter.mjs'
import {seaPass} from './weather.mjs'
import {createCloudLayer} from './cloud-gpu.mjs'
import {underbaseStart} from './cloud-underbase.mjs'
import {RIDGE_MATERIALS,ridgeMaterialArrays} from './ridge-materials.mjs'
import {RIDGE_ROSTER,RIDGE_SURFACE,ridgeThermalStart} from './ridge-region.mjs'
import {openGPU} from '../vendor/ridge/src/coast/gpu.js?resident-bench'
import {createLiveGpuMeter} from '../flight/live-gpu-meter.mjs'
import {createFlightPerformance} from '../flight/performance.mjs'
import {createStockCamera} from '../graph/camera-stock.mjs'
import {createRegion} from './region.mjs'
import {buildTerrainTransport,lightOrigin} from './lighting/transport.mjs'

const sha=b=>createHash('sha256').update(b).digest('hex'),bytes=a=>ArrayBuffer.isView(a)?new Uint8Array(a.buffer,a.byteOffset,a.byteLength):new Uint8Array(a)
const naga=process.env.RESIDENT_WGSL_VALIDATOR_PATH
  ? await import(pathToFileURL(process.env.RESIDENT_WGSL_VALIDATOR_PATH)):null
const semantic=new Set()
function validateModule({label='unnamed',code}){
  const hash=sha(code)
  if(!naga||semantic.has(hash))return
  try{
    const module=naga.parseWgsl(code)
    try{naga.validate(module).free()}finally{module.free()}
    semantic.add(hash)
  }catch(e){throw Error(label+': '+(e.formatted??e.message))}
}
test('weather composition is identical for LF and Windows CRLF, including FFT and headroom',async()=>{
  const source=(await readFile(new URL('./weather.wgsl',import.meta.url),'utf8')).replaceAll('\r\n','\n')
  for(const ocean of [false,true])for(const headroom of [false,true])for(const shared of ocean?[false,true]:[false]){
    const compose=raw=>contactWeather(ocean?withOpenOcean(raw,shared):raw,shared?7:ocean?6:5,headroom)
    assert.equal(compose(source.replaceAll('\n','\r\n')),compose(source))
    assert.match(compose(source),headroom?/if travel<176\./:/let share=textureLoad\(contactIndirect/)
    assert.throws(()=>compose(source.replace('color=color*sc.a+sc.rgb','color=sc.rgb')),/Contact composition seam moved/)
  }
})
// Mirror WebGPU's entry-point selection rule at pipeline creation, not
// shader parsing: a valid module can expose several functions per stage.
function pipelineStage(stage,descriptor){
  const {module,entryPoint}=descriptor
  const code=module.code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,'')
  const names=Array.from(code.matchAll(new RegExp('@'+stage+'\\b(?:\\s|@[a-zA-Z_][\\w]*(?:\\([^)]*\\))?)*fn\\s+([a-zA-Z_]\\w*)','g')),m=>m[1])
  if(entryPoint===undefined)assert.equal(names.length,1,
    (module.label??'unnamed')+' '+stage+' entry point omitted: '+names.join(', '))
  else assert.ok(names.includes(entryPoint),
    (module.label??'unnamed')+' '+stage+' entry point '+entryPoint+' not found')
  return entryPoint??names[0]
}
function fake({timestamps=false}={}){
  const commands=[]
  let clock=10000n
  const texture=d=>{
    const size=d.size??[1920,1080,1]
    return {...d,width:size.width??size[0],height:size.height??size[1],depthOrArrayLayers:size.depthOrArrayLayers??size[2]??1,
      mipLevelCount:d.mipLevelCount??1,sampleCount:d.sampleCount??1,tag:d.label??d.format,
      createView(options){return {tag:this.tag,options}},destroy(){}}
  }
  const pipeline=d=>{
    const stages={}
    for(const name of ['vertex','fragment','compute'])if(d[name])stages[name]=pipelineStage(name,d[name])
    commands.push(['pipeline-descriptor',d.label??d.fragment?.module?.label,stages,d.fragment?.entryPoint,d.layout?.bindGroupLayouts?.[1]?.entries,d.compute?.constants])
    return {label:d.label??d.fragment?.module?.label,entry:d.compute?.entryPoint??'raster',getBindGroupLayout:i=>i}
  }
  const device={
    addEventListener(){},removeEventListener(){},lost:new Promise(()=>{}),destroy(){},
    features:new Set(['core-features-and-limits',...(timestamps?['timestamp-query']:[])]),limits:{maxColorAttachments:8},
    pushErrorScope(){},async popErrorScope(){return null},
    createTexture:texture,
    createBuffer(d){
      const alloc=d.mappedAtCreation||timestamps?new ArrayBuffer(d.size):null
      return {...d,alloc,getMappedRange:()=>alloc,async mapAsync(){},unmap(){if(alloc)this.sha=sha(bytes(alloc))},destroy(){}}
    },
    createSampler:x=>x,
    createQuerySet:d=>({...d,values:new BigUint64Array(d.count),destroy(){}}),
    createBindGroupLayout:x=>x,
    createPipelineLayout:x=>x,
    createBindGroup:x=>x,
    createShaderModule:d=>{validateModule(d);commands.push(['shader',d.label??'unnamed',sha(d.code)]);return {...d,getCompilationInfo:async()=>({messages:[]})}},
    createRenderPipeline:pipeline,createRenderPipelineAsync:async d=>pipeline(d),createComputePipelineAsync:async d=>pipeline(d),
    createCommandEncoder(){
      const state=[]
      function pass(type,desc){
        state.push([type,{...desc,colorAttachments:desc.colorAttachments?.map(x=>({...x})),
          depthStencilAttachment:desc.depthStencilAttachment?{...desc.depthStencilAttachment}:undefined}])
        return {setViewport(){},setScissorRect(){},setStencilReference(){},setBlendConstant(){},setPipeline:p=>state.push(['pipeline',p.label,p.entry]),setBindGroup:(id,bg)=>state.push(['bind',id,bg.entries.map(x=>[x.binding,x.resource?.tag??x.resource?.buffer?.size??null])]),
          setVertexBuffer:(id,b)=>state.push(['vertex',id,b.sha,b.size]),setIndexBuffer:(b,f)=>state.push(['index',b.sha,f]),
          draw:(n,inst=1,first=0)=>state.push(['draw',n,inst,first]),drawIndexed:(n,inst=1)=>state.push(['indices',n,inst]),dispatchWorkgroups:(x,y)=>state.push(['dispatch',x,y]),end(){}}
      }
      return {beginRenderPass:d=>pass('raster command descriptor',d),beginComputePass:d=>pass('compute command descriptor',d),
        clearBuffer(b){state.push(['clear',b.size])},
        resolveQuerySet(q,start,n,buffer,offset){state.push(['fixture-resolve',q,start,n,buffer,offset])},
        copyBufferToBuffer(a,off,b,end,n){state.push(['fixture-copy',a,off,b,end,n])},
        finish:()=>state}
    },
    queue:{
      submit(rows){
        commands.push([...rows])
        if(timestamps)for(const enc of rows)for(const cell of enc){
          const w=cell[1]?.timestampWrites
          if(w){
            w.querySet.values[w.beginningOfPassWriteIndex]=clock;clock+=120000n
            w.querySet.values[w.endOfPassWriteIndex]=clock
          }else if(cell[0]==='fixture-resolve'){
            const [,q,start,n,b,offset]=cell
            const out=new DataView(b.alloc)
            for(let i=0;i<n;i++)out.setBigUint64(offset+i*8,q.values[start+i],true)
          }else if(cell[0]==='fixture-copy'){
            const [,a,start,b,end,n]=cell
            new Uint8Array(b.alloc,end,n).set(new Uint8Array(a.alloc,start,n))
          }
        }
      },
      writeBuffer(buffer,offset,data){assert.equal(offset,0);commands.push(['write',buffer.size,sha(bytes(data))])},
      writeTexture({texture:t,mipLevel},data,layout,ext){commands.push(['texture',t.tag,mipLevel,sha(bytes(data)),layout,ext])},
      copyExternalImageToTexture({source},{texture:t,origin}){commands.push(['bitmap',sha(source.bytes),t.tag,origin??null])},
      async onSubmittedWorkDone(){}
    }
  }
  const canvas={width:1920,height:1080,style:{},addEventListener(){},removeEventListener(){},setAttribute(){},getContext:()=>({configure(){},getCurrentTexture:()=>texture({format:'bgra8unorm'})})}
  return {device,canvas,commands}
}
test('20 km scene replays identical terrain, volume and pass inputs on JS and C host branches',async t=>{
  globalThis.GPUTextureUsage={TEXTURE_BINDING:1,COPY_DST:2,RENDER_ATTACHMENT:4,STORAGE_BINDING:8,COPY_SRC:16}
  globalThis.GPUBufferUsage={STORAGE:1,COPY_DST:2,VERTEX:4,INDEX:8,UNIFORM:16}
  globalThis.GPUShaderStage={VERTEX:1}
  globalThis.Worker=class {terminate(){};postMessage(){throw Error('This test does not create authored atlases')}}
  globalThis.createImageBitmap=async blob=>({width:64,height:64,bytes:bytes(await blob.arrayBuffer()),close(){}})
  globalThis.fetch=async url=>new Response(await readFile(typeof url==='string'?
    new URL(url.startsWith('./coast')?'../vendor/ridge/public/'+url.slice(2):url,import.meta.url):url))
  const wasm=await readFile(new URL('../graph/graph.wasm',import.meta.url))
  const region=createRegion(),giPage=buildTerrainTransport(region,lightOrigin(3180,7750),{flora:true})
  const baselineByWater=new Map()
  for(const haveFFT of [false,true])for(const sharedSea of haveFFT?[false,true]:[false])for(const headroom of [false,true]){
  const traces=[]
  for(const branch of ['stock','resident']){
    const {canvas,device,commands}=fake()
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{
      requestAdapter:async()=>({info:{isFallbackAdapter:false},requestDevice:async()=>device}),
      getPreferredCanvasFormat:()=> 'bgra8unorm'
    }}})
    const staged=[]
    const oceanFactory=haveFFT?async gpu=>{
      const buffer=()=>gpu.createBuffer({size:16})
      return {profile:'command-fixture',params:buffer(),surface:gpu.createBuffer({size:6*65536*16}),foam:[buffer(),buffer()],caustics:buffer(),release(){},
        async advance(tick,x,z){staged.push([tick,x,z]);return {tick}}}
    }:null
    const backend=await expandedBackend(canvas,{wantProof:true,headroom,sharedSea,cloudPreset:1,region,giPage,oceanFactory,residentGraph:branch==='resident'?await createResidentGraph(wasm):null})
    assert.equal(backend.sharedSea,sharedSea)
    assert.equal(backend.seaBytes,sharedSea?3*65536*16+4+1920*1080*4:0)
    const pilot=createPilot({domain:backend.domain,heightAt:backend.heightAt})
    const setup=[]
    for(const s of commands)if(s[0]==='texture'||s[0]==='bitmap'||s[0]==='shader')setup.push(s)
    const frames=[]
    for(const target of [0,8,20,45]){
      while(pilot.tick<target)pilot.step(pilot.tick>20?[24,-17,0,0,0,0,0,0,0]:IDLE)
      commands.length=0
      const proof=await backend.frame(pilot.pose(),pilot.tick/120,{workload:true,worldTick:pilot.tick})
      const [last]=commands.slice(-1)
      const commandsUsed=last[0]
      if(haveFFT){
        assert.equal(proof.water.tick,Math.floor(target/2))
        const pass=commandsUsed.findIndex(x=>x[0]==='pipeline'&&x[1]==='weather')
        assert.ok(pass>=0)
        assert.deepEqual(commandsUsed[pass+1][2].map(x=>x[0]),sharedSea?[0,1,2,3,4,5,6,7,8,9]:[0,1,2,3,4,5,6,7,8])
        assert.ok(commandsUsed.find(x=>x[0]==='bind'&&x[1]===0&&x[2].length===15))
      }else assert.equal(proof.water,null)
      const labels=commandsUsed.filter(x=>x[0]==='compute command descriptor').map(x=>x[1].label)
      assert.deepEqual(labels,[...(sharedSea?[seaPass]:[]),'Contact ambient horizon','Cloud view and sea radiation'])
      if(sharedSea){
        const first=commandsUsed.findIndex(x=>x[1]?.label===seaPass)
        assert.deepEqual(commandsUsed[first-1],['clear',4])
        assert.deepEqual(commandsUsed.slice(first,first+7).filter(x=>x[0]==='dispatch'),
          [['dispatch',256,undefined],['dispatch',240,135]])
      }
      const done=commands.filter(q=>Array.isArray(q[0])).flat(2).filter(c=>c[0]==='compute command descriptor').map(x=>x[1].label)
      if(target===0||target>8)assert.ok(done.includes('Terrain diffuse bounce two'))
      assert.ok(proof.lighting?.ready)
      const shadows=commands.filter(q=>Array.isArray(q[0])).flat(2).filter(c=>c[0]==='raster command descriptor'&&c[1].label?.startsWith('World sun depth'))
      assert.equal(shadows.length,2)
      assert.deepEqual(shadows.map(x=>x[1].depthStencilAttachment.view.options.baseArrayLayer),[0,1])
      assert.ok(proof.shadow.submitted.every(v=>v.cells>0))
      const additional=commandsUsed.filter(x=>x[0]==='raster command descriptor'&&x[1].colorAttachments.length===2)
      assert.deepEqual(additional.map(x=>x[1].colorAttachments[1].view.tag),
        ['rgba8unorm','MSAA opaque ambient fraction','rgba16float'])
      const formats=commandsUsed.filter(x=>x[0]==='raster command descriptor').map(x=>x[1].colorAttachments[0].view.tag)
      assert.equal(formats.at(-1),'bgra8unorm')
      assert.ok(formats.slice(0,-1).every(x=>x==='rgba16float'))
      assert.ok(proof.stream.active>80&&proof.stream.triangles>5000)
      assert.equal(proof.uniforms.length,3)
      const triangles=proof.trace.filter(row=>Array.isArray(row)&&row[0]==='drawIndexed')
        .reduce((n,row)=>n+row[1]/3,0)
      // Submission order of the same writes may differ; consumption follows
      // each separated pass and the shader/terrain paths must match exactly.
      frames.push({triangles,traceHash:sha(JSON.stringify(proof.trace)),input:proof.uniforms.map(sha),
        stream:proof.stream,position:pilot.snapshot().position,shadow:proof.shadow,
        hostDispatches:commands.flat(1).filter(a=>typeof a[0]==='object').map(a=>a.filter(x=>x[0]==='dispatch')),
        textureIds:labels})
    }
    setup.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))
    const originalVol=setup.filter(x=>x[1]==='Tarmac 3D billow & pore density')
    assert.equal(backend.headroom,headroom)
    assert.equal(originalVol.length,6)
    assert.equal(originalVol[0][3],'3441013b2811e84804da9b31f6a3a0bf7e839f836e3dfdc7837ea86e83370d17')
    traces.push({setup,frames,staged,clouds:backend.clouds})
    backend.dispose()
  }
  assert.deepEqual(traces[0],traces[1])
  const triangles=traces[0].frames.map(f=>f.triangles)
  if(!headroom)baselineByWater.set(haveFFT,triangles)
  else{
    const old=baselineByWater.get(haveFFT)
    assert.ok(triangles.every((value,i)=>value<=old[i]))
    assert.ok(triangles.some((value,i)=>value<old[i]))
  }
  t.diagnostic(JSON.stringify({scope:'Host, command and attachment recording only, not WGSL execution, frame timing or pixels',
    FFTBindings:haveFFT,headroom,sharedSea,frames:traces[0].frames.map(f=>({sha:f.traceHash,drawnBoth:f.triangles,cells:f.stream.active,triangles:f.stream.triangles,dispatches:f.hostDispatches})),profile:traces[0].clouds}))
  }
  const {canvas,device,commands}=fake()
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{
    requestAdapter:async()=>({info:{isFallbackAdapter:false},requestDevice:async()=>device}),
    getPreferredCanvasFormat:()=> 'bgra8unorm'
  }}})
  const prepared=await expandedBackend(canvas,{wantProof:true,region,giPage,flora:true,meadowPool:async count=>({count,close(){}})})
  const stages=['forest','author depth atlas','meadow','Foliage alpha sun caster',
    'Foliage reconstructed depth sun caster','Meadow wind-bent sun caster']
  for(const name of stages)assert.ok(commands.some(c=>c[0]==='shader'&&c[1]===name))
  const descriptor=label=>commands.find(c=>c[0]==='pipeline-descriptor'&&c[1]===label)
  const entry=label=>descriptor(label)?.slice(2,4)
  assert.deepEqual(descriptor('author depth atlas')[4].map(x=>[x.binding,x.texture.viewDimension]),
    [[0,'2d'],[1,'2d'],[2,'2d'],[3,'2d'],[4,'3d']])
  assert.deepEqual(descriptor('Foliage reconstructed depth sun caster')[4].map(x=>x.binding),[0,1])
  assert.deepEqual(entry('author depth atlas'),[{vertex:'vertex',fragment:'pixel'},'pixel'])
  assert.deepEqual(entry('Foliage reconstructed depth sun caster'),[{vertex:'vertex',fragment:'shadowPixel'},'shadowPixel'])
  prepared.dispose()
  if(naga)t.diagnostic('CPU Naga semantically validated '+semantic.size+' distinct modules, including actual foliage color and depth pipeline modules.')
})

test('real Three opaque draw and native post pipeline use the same live terrain geometry and targets',async()=>{
  globalThis.GPUColorWrite={ALL:15,RED:1,GREEN:2,BLUE:4,ALPHA:8}
  globalThis.GPURenderBundleEncoder=class {}
  globalThis.self={requestAnimationFrame(){return 1},cancelAnimationFrame(){}}
  const region=createRegion(),preset=0,data=buildTerrainTransport(region,lightOrigin(3180,7750))
  const results=[],wasm=await readFile(new URL('../graph/graph.wasm',import.meta.url))
  for(const threeOpaque of [false,true]){
    const {device,canvas,commands}=fake()
    globalThis.document={createElement:()=>canvas}
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{
      requestAdapter:async()=>({info:{isFallbackAdapter:false},features:device.features,requestDevice:async()=>device}),
      getPreferredCanvasFormat:()=> 'bgra8unorm'
    }}})
    const backend=await expandedBackend(canvas,{threeOpaque,region,cloudPreset:preset,giPage:data,wantProof:true,coreMatch:true,residentGraph:threeOpaque?null:await createResidentGraph(wasm)})
    try{
      assert.equal(Boolean(backend.engine),threeOpaque)
      const pilot=createPilot({domain:backend.domain,heightAt:backend.heightAt})
      for(const target of [0,8,45]){
        while(pilot.tick<target)pilot.step(IDLE)
        commands.length=0
        const result=await backend.frame(pilot.pose(),pilot.tick/120,{workload:true,semanticOpaque:true})
        const real=commands.filter(c=>Array.isArray(c[0]))
        const blob=real.flat(2)
        const heads=blob.reduce((a,q,i)=>Array.isArray(q)&&q[0]==='raster command descriptor'?a.concat(i):a,[])
        // Native both stages index the same terrain position, irrespective
        // of different Three pipeline cache/index-bind command elision.
        const op=heads.find(i=>blob[i][1].colorAttachments[1]?.view.tag==='MSAA opaque ambient fraction')
        assert.ok(Number.isInteger(op),JSON.stringify({threeOpaque,target,passes:heads.map(j=>blob[j][1].colorAttachments?.map(a=>a.view.tag))}))
        const end=heads.find(i=>i>op)??blob.length
        const opaque=blob.slice(op,end).filter(c=>c[0]==='indices'||c[0]==='vertex')
        const signatures=opaque.map(q=>q[0]==='indices'?q.slice(0,3):q.slice(0,4))
        results.push({threeOpaque,target,signature:sha(JSON.stringify(signatures)),draws:opaque.filter(q=>q[0]==='indices').length,
          sharedTrace:sha(JSON.stringify(result.trace)),uniforms:result.uniforms.map(sha),shader:result.contact.id,pixels:false})
      }
    }finally{backend.dispose()}
  }
  for(let i=0;i<3;i++)assert.deepEqual({...results[i],threeOpaque:true},results[i+3])
})

test('coast review runs one lane at a time, checks complete staged work and detects a real pixel mismatch fixture',async()=>{
  globalThis.document={hidden:false}
  const {reviewExpanded}=await import('./review.mjs')
  const {flightDomain}=await import('./world-flight.mjs')
  const c={width:1920,height:1080},signal=new AbortController().signal,region=createRegion()
  const init=new Uint8Array(c.width*c.height*4)
  for(let i=0;i<init.length;i++)init[i]=(i*19+Math.floor(i/16))&255
  const diff=init.slice();diff[48002]^=255
  for(const engineProof of [false,true]){
  const calls=[],plan={profile:'mock'},work={trace:[['drawIndexed',64]],uniforms:[new Uint8Array(160),new Uint8Array(160),new Uint8Array(80)]}
  let active=0
  const result=await reviewExpanded({canvas:()=>c,region,cloudPreset:1,flora:true,fft:true,engineProof,signal,capture:()=>new Blob([]),
    makeGraph:async()=>({mock:true}),async backend(_view,{residentGraph,wantProof,threeOpaque,coreMatch}){
      assert.ok(wantProof);assert.equal(++active,1)
      assert.equal(coreMatch,engineProof)
      const lane=residentGraph?'resident':threeOpaque?'three':'stock'
      let records=0,last=-1
      return {adapter:{isFallbackAdapter:false},domain:flightDomain(region,1,true,true),
        reset(){last=-1},
        async frame(_position,_clock,flags){
          assert.ok(flags.settle)
          assert.ok(flags.workload)
          assert.equal(flags.semanticOpaque,engineProof)
          assert.ok(flags.worldTick>last);last=flags.worldTick
          const corrupt=flags.proof&&++records===6&&lane==='resident'
          return {...work,width:c.width,height:c.height,format:'bgra8unorm',pixels:corrupt?diff:init,shadow:plan,contact:plan,
            stream:{ready:true,active:3,triangles:48},lighting:{ready:true},flora:{missing:0},grass:{waiting:false}}
        },
        dispose(){active--;calls.push(lane)}
      }
    }})
  const left=engineProof?'three':'stock'
  assert.deepEqual(calls,[left,'resident'])
  assert.equal(result.images[left].length,9)
  assert.equal(result.images.resident.length,9)
  assert.equal(result.receipt.proof.passed,false)
  assert.deepEqual(result.receipt.proof.failures,['woodland / 270: pixels'])
  }
})

for(const [profile,matter=null] of [['watershed'],['rocky'],['rocky','adaptive']])test(
  profile+(matter?' Matter':'')+' profile supplies identical mesh and PBR inputs to JS, Residen3d, and actual Three opaque setup',async t=>{
  globalThis.GPUColorWrite={ALL:15,RED:1,GREEN:2,BLUE:4,ALPHA:8}
  globalThis.GPURenderBundleEncoder=class {}
  globalThis.self={requestAnimationFrame(){return 1},cancelAnimationFrame(){}}
  const region=createRegion(undefined,profile),data=buildTerrainTransport(region,lightOrigin(3180,7750))
  const wasm=await readFile(new URL('../graph/graph.wasm',import.meta.url)),lanes=[]
  for(const mode of ['stock','resident','three']){
    const {canvas,device,commands}=fake(),isThree=mode==='three'
    globalThis.document={createElement:()=>canvas}
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{requestAdapter:async()=>({info:{isFallbackAdapter:false},
      features:device.features,requestDevice:async()=>device}),getPreferredCanvasFormat:()=> 'bgra8unorm'}}})
    const backend=await expandedBackend(canvas,{region,matter,pairedSun:!!matter,site:profile==='rocky'?'rock':'ridge',giPage:data,wantProof:true,coreMatch:true,threeOpaque:isThree,
      residentGraph:mode==='resident'?await createResidentGraph(wasm):null})
    try{
      assert.equal(backend.domain.surfaceProfile,profile)
      assert.equal(backend.matter,matter)
      assert.equal(backend.pairedSun,!!matter)
      const strata=commands.filter(c=>c[0]==='bitmap'&&c[2]?.startsWith('strata'))
      assert.equal(strata.length,matter?0:2)
      const atlases=commands.filter(c=>c[0]==='texture'&&c[1]?.startsWith('Watershed'))
      assert.equal(atlases.length,2)
      assert.ok(atlases[0][3]!==atlases[1][3])
      const pilot=createPilot({heightAt:backend.heightAt,domain:backend.domain}),records=[]
      for(const tick of [0,55]){
        while(pilot.tick<tick)pilot.step(IDLE)
        const result=await backend.frame(pilot.pose(),tick/120,{worldTick:tick,workload:true,semanticOpaque:true})
        const commands=result.trace.filter(v=>Array.isArray(v)&&v[0]==='opaque-draw')
        assert.ok(commands.length>100)
        assert.equal(result.stream.active,commands.length)
        records.push({tick,geometry:commands,uniforms:result.uniforms.map(sha),terrain:result.stream})
      }
      lanes.push({atlases,records})
    }finally{backend.dispose()}
  }
  assert.deepEqual(lanes[0],lanes[1]);assert.deepEqual(lanes[0],lanes[2])
  if(naga)t.diagnostic('CPU Naga accepted '+semantic.size+' modules including the candidate material and vertex-stride paths')
})

for(const profile of ['original','watershed'])test(profile+' woodland submits the same real far records and cascade subsets across host lanes',async()=>{
  const {forestRow}=await import('./forest-pages.mjs')
  const region=createRegion(undefined,profile),world=forestRow(region,15,12,14),giPage=buildTerrainTransport(region,lightOrigin(3180,7750))
  const wasm=await readFile(new URL('../graph/graph.wasm',import.meta.url)),lanes=[]
  globalThis.GPUTextureUsage={TEXTURE_BINDING:1,COPY_DST:2,RENDER_ATTACHMENT:4,STORAGE_BINDING:8,COPY_SRC:16}
  globalThis.GPUBufferUsage={STORAGE:1,COPY_DST:2,VERTEX:4,INDEX:8,UNIFORM:16}
  globalThis.GPUShaderStage={VERTEX:1}
  for(const branch of ['stock','resident','three']){
    const {canvas,device,commands}=fake()
    globalThis.document={createElement:()=>canvas}
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{requestAdapter:async()=>({info:{isFallbackAdapter:false},
      features:device.features,requestDevice:async()=>device}),getPreferredCanvasFormat:()=> 'bgra8unorm'}}})
    const backend=await expandedBackend(canvas,{
      wantProof:true,region,giPage,flora:true,coreMatch:true,threeOpaque:branch==='three',residentGraph:branch==='resident'?await createResidentGraph(wasm):null,
      meadowPool:async count=>({count,close(){}}),
      forestFactory:(seed,_signal,_progress,want)=>{
        assert.equal(seed,region.seed);assert.equal(want,profile)
        return world.map(p=>({...p,entries:p.entries.map(v=>({...v}))}))
      },
      plantAssetFactory(_role,gpu,{depthPipeline,atlasSun}){
        const phantom=device.createTexture({label:'non-raster fixture atlas'}).createView()
        return {packets:[],choose:()=>3,threshold:6,atlasBounds:[0,.5,0,1],
          depth:depthPipeline.bind([phantom,phantom,phantom,phantom,phantom]),shadow:atlasSun.bind([phantom,phantom]),dispose(){}}
      }
    })
    try{
      await backend.prepareFlight()
      const pilot=createPilot({heightAt:backend.heightAt,domain:backend.domain}),frames=[]
      for(const tick of [0,80,175]){
        while(pilot.tick<tick)pilot.step([0,0,0,0,-29,0,0,0,0])
        commands.length=0
        const out=await backend.frame(pilot.pose(),tick/120,{worldTick:tick,workload:true,semanticOpaque:true})
        assert.ok(out.flora.pastOldRadius>0&&out.flora.staticDraws>0)
        const exact=out.trace.filter(v=>Array.isArray(v)&&v[0]==='opaque-draw'&&v[1]==='author depth atlas')
        assert.ok(exact.length>0)
        const sun=[]
        for(const q of commands.filter(v=>Array.isArray(v[0])).flat(2)){
          if(q[0]==='raster command descriptor'&&q[1].label?.startsWith('World sun depth'))sun.push({pass:q[1].label,ops:[]})
          if(q[0]==='raster command descriptor'&&!q[1].label?.startsWith('World sun depth'))break
          if(sun.length&&['draw','indices','vertex','pipeline'].includes(q[0]))sun.at(-1).ops.push(q)
        }
        assert.equal(sun.length,2)
        frames.push({ticks:tick,exact,stats:out.flora,sun,uniforms:out.uniforms.map(sha)})
      }
      lanes.push(frames)
    }finally{backend.dispose()}
  }
  assert.deepEqual(lanes[0],lanes[1]);assert.deepEqual(lanes[0],lanes[2])
})

test('coast heat vision follows the resolved depth, does no GPU scene work with Ctrl released, and both graph lanes submit the same diagnostic',async t=>{
  const {SURF_PROFILE}=await import('../flight/controller.mjs')
  const wasm=await readFile(new URL('../graph/graph.wasm',import.meta.url)),region=createRegion(undefined,'rocky'),lanes=[]
  for(const lane of ['stock','resident']){
    const {canvas,device,commands}=fake()
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{requestAdapter:async()=>({info:{isFallbackAdapter:false},
      features:device.features,requestDevice:async()=>device}),getPreferredCanvasFormat:()=> 'bgra8unorm'}}})
    const backend=await expandedBackend(canvas,{region,site:'thermal',heat:true,liveGI:false,oceanFactory:null,
      residentGraph:lane==='resident'?await createResidentGraph(wasm):null})
    const pilot=createPilot({domain:backend.domain,heightAt:backend.heightAt,profile:SURF_PROFILE}),records=[]
    try{
      assert.ok(commands.some(c=>c[0]==='shader'&&c[1]==='Thermal navigation streaks'))
      assert.ok(commands.some(c=>c[0]==='shader'&&c[1]==='Temporal AA'))
      const cmd=()=>commands.filter(v=>Array.isArray(v[0])).flat(2)
      commands.length=0
      await backend.frame(pilot.pose(),0)
      assert.ok(!cmd().some(c=>c[0]==='raster command descriptor'&&c[1].label?.startsWith('Thermal navigation')))
      assert.ok(!commands.some(c=>c[0]==='texture'&&c[1]==='Pilot vertical wind volume'))
      for(let f=1;f<=9;f++){
        commands.length=0
        const out=await backend.frame(pilot.pose(),f/60,{heatWind:pilot.wind})
        const heatDraw=cmd().findIndex(c=>c[0]==='raster command descriptor'&&c[1].label==='Thermal navigation after history')
        const up=commands.find(c=>c[0]==='texture'&&c[1]==='Pilot vertical wind volume')
        assert.equal(Boolean(up),f===8)
        if(f>=8){
          assert.ok(out.heat.ready&&out.heat.particles>20&&heatDraw>0)
          assert.ok(cmd().slice(0,heatDraw).some(c=>c[0]==='pipeline'&&c[1]==='Temporal AA'),'Motes must not enter temporal history')
          assert.ok(cmd().slice(heatDraw).some(c=>c[0]==='draw'&&c[1]===6&&c[2]===out.heat.particles))
        }else assert.equal(heatDraw,-1)
        records.push({status:out.heat,texture:up?.[3],moteDraw:heatDraw!==-1})
      }
      commands.length=0
      assert.equal((await backend.frame(pilot.pose(),.165)).heat,null)
      assert.ok(!cmd().some(c=>c[0]==='raster command descriptor'&&c[1].label?.startsWith('Thermal navigation')))
      assert.ok(!commands.some(c=>c[0]==='texture'&&c[1]==='Pilot vertical wind volume'))
      assert.ok(cmd().some(c=>c[0]==='bind'&&c[1]===1&&c[2].some(b=>b[0]===5&&b[1]===48)&&c[2].some(b=>b[0]===6&&b[1]==='Pilot vertical wind volume')))
      lanes.push(records)
    }finally{backend.dispose()}
  }
  assert.deepEqual(lanes[0],lanes[1])
  if(naga)t.diagnostic('CPU Naga validated heat-volume composite and the independently depth-clipped streak stages.')
})

test('hidden live launch stages native terrain and GPU resources before its first RAF, and an invalidated frame is not presented',async()=>{
  globalThis.GPUTextureUsage={TEXTURE_BINDING:1,COPY_DST:2,RENDER_ATTACHMENT:4,STORAGE_BINDING:8,COPY_SRC:16}
  globalThis.GPUBufferUsage={STORAGE:1,COPY_DST:2,VERTEX:4,INDEX:8,UNIFORM:16}
  globalThis.GPUShaderStage={VERTEX:1}
  const {canvas,device,commands}=fake(),prior=globalThis.document,raf=globalThis.requestAnimationFrame
  const fetchBefore=globalThis.fetch,bitmapBefore=globalThis.createImageBitmap
  globalThis.fetch=async input=>new Response(await readFile(typeof input==='string'?
    new URL(input.startsWith('./coast')?'../vendor/ridge/public/'+input.slice(2):input,import.meta.url):input))
  globalThis.createImageBitmap=async blob=>({width:64,height:64,bytes:bytes(await blob.arrayBuffer()),close(){}})
  globalThis.document={hidden:true};globalThis.requestAnimationFrame=()=>assert.fail('Startup must not consume a presentation frame')
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{requestAdapter:async()=>({info:{isFallbackAdapter:false},
    features:device.features,requestDevice:async()=>device}),getPreferredCanvasFormat:()=> 'bgra8unorm'}}})
  const backend=await expandedBackend(canvas,{region:createRegion(),liveGI:false,oceanFactory:null,smoothStream:true,tileReuse:true})
  try{
    const pilot=createPilot({domain:backend.domain,heightAt:backend.heightAt}),position=pilot.pose()
    commands.length=0
    await backend.prepareFlight({pose:position,clock:0,worldTick:0})
    assert.equal(pilot.tick,0);assert.deepEqual(pilot.pose(),position)
    const hadFramebufferWork=()=>commands.filter(v=>Array.isArray(v[0])).flat(2).some(v=>v[0]==='raster command descriptor')
    assert.equal(hadFramebufferWork(),false)
    const hold=await backend.frame(position,0,{worldTick:0,presentPermit:()=>false})
    assert.equal(hold.paused,true);assert.equal(hadFramebufferWork(),false)
    assert.equal(pilot.tick,0)
    const first=await backend.frame(position,0,{worldTick:0,presentPermit:()=>true})
    assert.ok(first.stream.active>100);assert.equal(first.stream.upgrades,0);assert.equal(first.stream.vertexBudget,6000)
    assert.ok(backend.tileSampleStats().generated>0)
    assert.ok(backend.tileSampleStats().bytes<=16*1024*1024)
    assert.equal(hadFramebufferWork(),true)
  }finally{backend.dispose();globalThis.document=prior;globalThis.requestAnimationFrame=raf;globalThis.fetch=fetchBefore;globalThis.createImageBitmap=bitmapBefore}
})

test('the hidden opening frame consumes ready seeded near trees, far impostors and meadow before reveal',async t=>{
  globalThis.GPUTextureUsage={TEXTURE_BINDING:1,COPY_DST:2,RENDER_ATTACHMENT:4,STORAGE_BINDING:8,COPY_SRC:16}
  globalThis.GPUBufferUsage={STORAGE:1,COPY_DST:2,VERTEX:4,INDEX:8,UNIFORM:16}
  globalThis.GPUShaderStage={VERTEX:1}
  globalThis.createImageBitmap=async blob=>({width:64,height:64,bytes:bytes(await blob.arrayBuffer()),close(){}})
  globalThis.fetch=async url=>new Response(await readFile(typeof url==='string'?
    new URL(url.startsWith('./coast')?'../vendor/ridge/public/'+url.slice(2):url,import.meta.url):url))
  const previous=globalThis.requestAnimationFrame,doc=globalThis.document
  globalThis.requestAnimationFrame=()=>assert.fail('Opening frame must not depend on RAF')
  globalThis.document={hidden:true}
  const {Worker}=await import('node:worker_threads')
  const {forestRow,TREE_ROLES}=await import('./forest-pages.mjs')
  const {createMeadowPool}=await import('./meadow-pool.mjs')
  const region=createRegion(undefined,'rocky'),world=[11,10,9].flatMap(z=>forestRow(region,z,11,14))
  // Exact locally seeded patch and a v5 camera checkpoint, exercised at a
  // zero launch tick. Host stubs do not load artwork or rasterize.
  const pose=[2197.665828226771,212.30618656212877,1522.0600084395267,-.12524442867185565,.049584639677648694,.006267445175257961,.9908662451237672,53.13010419938223]
  const page=buildTerrainTransport(region,lightOrigin(pose[0],pose[2]),{flora:true})
  const wasm=await readFile(new URL('../graph/graph.wasm',import.meta.url))
  const {canvas,device,commands}=fake()
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{requestAdapter:async()=>({info:{isFallbackAdapter:false},
    features:device.features,requestDevice:async()=>device}),getPreferredCanvasFormat:()=> 'bgra8unorm'}}})
  const readyRoles=[]
  const renderer=await expandedBackend(canvas,{region,giPage:page,flora:true,cloudPreset:1,coastBenchmark:true,
    residentGraph:await createResidentGraph(wasm),
    oceanFactory:async gpu=>{
      const buffer=()=>gpu.createBuffer({size:16})
      return {profile:{name:'clearwater-fft/1'},params:buffer(),surface:buffer(),foam:[buffer(),buffer()],caustics:buffer(),release(){},
        advance:async tick=>({tick,profile:'clearwater-fft/1',cascades:[0,1,2]})}
    },
    forestFactory:()=>world.map(p=>({...p,entries:p.entries.map(v=>({...v}))})),
    meadowPool:count=>createMeadowPool(count,{requireIsolation:false,makeWorker(){
      const worker=new Worker(new URL('./meadow-node-worker.mjs',import.meta.url),{execArgv:[]})
      let error,message
      worker.on('error',e=>error?.(e));worker.on('message',e=>message?.(e))
      return {send:v=>worker.postMessage(v),onError:fn=>{error=fn},onMessage:fn=>{message=fn},close:()=>worker.terminate()}
    }}),
    plantAssetFactory(role,gpu,{depthPipeline,atlasSun,meshPipeline,meshSun}){
      readyRoles.push(role)
      const t=device.createTexture({label:'non-raster startup texture'}).createView()
      const vertex=gpu.buffer(new Float32Array(36)),index=gpu.buffer(new Uint16Array([0,1,2]),GPUBufferUsage.INDEX)
      const packet={vertex,index,indexType:'uint16',count:3,material:{main:meshPipeline.bind([t,t,t,t]),sun:meshSun.bind([t])}}
      return {packets:[[packet],[packet],[packet]],choose:f=>f*100>1.7?0:3,threshold:1.7,
        atlasBounds:[0,.5,0,1],depth:depthPipeline.bind([t,t,t,t,t]),shadow:atlasSun.bind([t]),dispose(){vertex.destroy();index.destroy()}}
    }
  })
  try{
    const staged={pose,clock:0,worldTick:0}
    commands.length=0;await renderer.prepareFlight(staged)
    const draws=()=>commands.filter(x=>Array.isArray(x[0])).flat(2).filter(row=>row[0]==='draw'||row[0]==='indices')
    assert.equal(draws().length,0)
    const first=await renderer.prepareOpeningView(staged)
    assert.equal(first.worldTick,0)
    assert.deepEqual(readyRoles,[...TREE_ROLES,'meadowFlower','alpineFlower'])
    assert.equal(first.allPlantRoles,readyRoles.length)
    assert.equal(first.meadowWorkers,4)
    assert.equal(first.water,'clearwater-fft/1')
    assert.ok(first.woodland.near>0&&first.woodland.impostors>0&&first.woodland.farPages>0&&first.woodland.grassBlades>100000)
    assert.ok(draws().length>first.woodland.viewDraws*2)
    const moving=await renderer.frame(pose,2/120,{worldTick:2,interactive:true,perf:{
      span(_name,fn){return fn()},wait(_name,fn){return fn()}
    }})
    assert.equal(moving.cloudReady,first.cloud)
    assert.equal(moving.water.tick,1)
    assert.equal(moving.shadow.submitted.length,2)
    assert.equal(moving.grass.workers,4)
    assert.ok(moving.stream.active>0)
    t.diagnostic(JSON.stringify({scope:'Submitted non-raster opening frame; no hardware pixels',...first}))
  }finally{renderer.dispose();globalThis.requestAnimationFrame=previous;globalThis.document=doc}
})

test('native and expanded through-entry frames report real submit acceptance and separately scoped GPU passes despite queue rejection',async t=>{
  globalThis.GPUTextureUsage={TEXTURE_BINDING:1,COPY_DST:2,RENDER_ATTACHMENT:4,STORAGE_BINDING:8,COPY_SRC:16}
  globalThis.GPUBufferUsage={STORAGE:1,COPY_DST:2,VERTEX:4,INDEX:8,UNIFORM:16,QUERY_RESOLVE:32,COPY_SRC:64,MAP_READ:128}
  globalThis.GPUMapMode={READ:1}
  globalThis.GPUShaderStage={VERTEX:1}
  globalThis.createImageBitmap=async blob=>({width:64,height:64,bytes:bytes(await blob.arrayBuffer()),close(){}})
  globalThis.fetch=async url=>new Response(await readFile(typeof url==='string'?
    new URL(url.startsWith('./coast')?'../vendor/ridge/public/'+url.slice(2):url,import.meta.url):url))
  const native=async ({canvas,device})=>{
    const g=await openGPU(canvas,{createLiveMeter:createLiveGpuMeter})
    g.resize()
    const view=createStockCamera(canvas.width,canvas.height)
    return {liveMeter:g.liveMeter,dispose(){g.liveMeter.close()},
      async frame(pose,clock,perf){
        const flags={interactive:true,perf,reportSubmit:true,cpuStarted:performance.now()}
        return g.draw(view.prepare(pose,clock).uniforms,[],[],flags)
      }}
  }
  const coast=async ({canvas,device})=>{
    const region=createRegion(undefined,'rocky'),giPage=buildTerrainTransport(region,lightOrigin(3180,7750))
    const shell=await expandedBackend(canvas,{region,giPage,createLiveMeter:createLiveGpuMeter,
      oceanFactory:async d=>{
        const make=()=>d.createBuffer({size:16})
        return {params:make(),surface:make(),foam:[make(),make()],caustics:make(),profile:{name:'test FFT'},
          async advance(tick){const cmd=d.createCommandEncoder()
            cmd.beginComputePass({label:'FFT fixture dispatch'}).end()
            d.queue.submit([cmd.finish()]);return {tick,prepared:1}},
          release(){}}
      }})
    return {...shell,frame:(pose,clock,perf)=>shell.frame(pose,clock,{worldTick:0,interactive:true,perf})}
  }
  for(const [label,make] of [['Authored Ridge main draw seam',native],['actual expanded coast',coast]]){
    const f=fake({timestamps:true})
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{
      requestAdapter:async()=>({info:{isFallbackAdapter:false},features:new Set(['timestamp-query']),requestDevice:async()=>f.device}),
      getPreferredCanvasFormat:()=> 'bgra8unorm'
    }}})
    const backend=await make(f),meter=backend.liveMeter,perf=createFlightPerformance()
    perf.enable(true,0)
    const pose=[3180,1050,7750,0,0,0,1,53.13010419938223]
    for(let i=0;i<3;i++){
      const transaction=perf.start(i*9,i*2,'stock',meter)
      const frame=i===1?{submitted:false,backpressure:true,queueDepth:2}:await backend.frame(pose,i/60,transaction)
      transaction.finish({...frame,tick:i*2})
    }
    await meter.drain()
    const got=perf.snapshot(meter.status()),receipt=perf.export(meter.status())
    assert.equal(got.accepted,2);assert.equal(got.rejected,1)
    assert.equal(got.submitted.count,1);assert.equal(got.callbacks.count,2)
    assert.equal(got.gpu.complete,2)
    assert.equal(receipt.frames[1].gpu.passes.length,0)
    const actual=got.gpu.passes.map(p=>p.name)
    for(const p of ['View opaque (terrain + vegetation)','Reflection opaque (terrain + vegetation)','Reflection mip chain','Sky + sea color (shared)','Temporal resolve + grade'])
      assert.ok(actual.includes(p),label+': '+p)
    if(label==='actual expanded coast')for(const p of ['FFT fixture dispatch','Cloud solar transmission','Cloud view and sea radiation',
      'Terrain diffuse bounce two','World sun depth 1','Contact ambient horizon'])assert.ok(actual.includes(p),label+': '+p)
    const ids=receipt.frames.flatMap(r=>r.gpu.passes.map(p=>p.id))
    assert.equal(new Set(ids).size,ids.length)
    backend.dispose()
    t.diagnostic(JSON.stringify({label,accepted:got.accepted,rejected:got.rejected,scopes:actual,mode:'CPU fake queue, not GPU timings'}))
  }
})

test('integrated Ridge first visible view submits real authored geometry, populations and Cloudsurf lighting and water',async t=>{
  // Earlier Three fixtures install a mock DOM without a browser location.
  // This host-only check must exercise the procedural pilot as in isolation.
  const dom=globalThis.document
  delete globalThis.document
  t.after(()=>{if(dom)globalThis.document=dom})
  globalThis.GPUTextureUsage={TEXTURE_BINDING:1,COPY_DST:2,RENDER_ATTACHMENT:4,STORAGE_BINDING:8,COPY_SRC:16}
  globalThis.GPUBufferUsage={STORAGE:1,COPY_DST:2,VERTEX:4,INDEX:8,UNIFORM:16}
  globalThis.GPUShaderStage={VERTEX:1}
  globalThis.ProgressEvent??=class extends Event {constructor(type,init){super(type);Object.assign(this,init)}}
  globalThis.fetch=async input=>new Response(await readFile(typeof input==='string'?
    new URL(input.startsWith('./coast')?'../vendor/ridge/public/'+input.slice(2):input,import.meta.url):input))
  globalThis.createImageBitmap=async blob=>({width:64,height:64,bytes:bytes(await blob.arrayBuffer()),close(){}})
  const {device,canvas,commands}=fake()
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{requestAdapter:async()=>({info:{isFallbackAdapter:false},
    features:device.features,requestDevice:async()=>device}),getPreferredCanvasFormat:()=> 'bgra8unorm'}}})
  const graph=await createResidentGraph(await readFile(new URL('../graph/graph.wasm',import.meta.url)))
  const stages=[],outcomes=[]
  let realRegion
  const detail=process.env.RESIDENT_RIDGE_DETAIL_PROOF==='1'
  const backend=await ridgeShowcase(canvas,{
    cloudPreset:2,flora:true,residentGraph:graph,headroom:true,detail,
    onProgress:stage=>stages.push(stage),giPage:region=>{
      realRegion=region
      return buildTerrainTransport(region,lightOrigin(0,-75),{flora:true})
    },
    makeMaterials:(device,options)=>ridgeMaterialArrays(device,{...options,load:async name=>{
      const {size}=RIDGE_MATERIALS.find(x=>x.names.includes(name))
      const raw=await readFile(new URL('../vendor/ridge/public/coast/'+name+'.webp',import.meta.url))
      return {width:size,height:size,bytes:raw,close(){}}
    }}),
    oceanFactory:async device=>{
      const buffer=()=>device.createBuffer({size:16})
      return {profile:{name:'FFT host binding fixture'},params:buffer(),surface:buffer(),foam:[buffer(),buffer()],
        caustics:buffer(),release(){},async advance(tick,x,z){outcomes.push({tick,x,z});return {tick,profile:'fixture FFT'}}}
    },
    plantAssetFactory(_role,_gpu,{depthPipeline,atlasSun}){
      const phantom=device.createTexture({label:'fixture intrinsic crown atlas'}).createView()
      return {packets:[],choose:()=>3,threshold:6,atlasBounds:[0,.5,0,1],
        depth:depthPipeline.bind([phantom,phantom,phantom,phantom,phantom]),shadow:atlasSun.bind([phantom,phantom]),dispose(){}}
    }
  })
  try{
    assert.equal(backend.name,'Ridge — Cloudsurf')
    assert.equal(backend.surfaceProfile,RIDGE_SURFACE)
    const all=realRegion.pages.flatMap(x=>x.entries)
    assert.deepEqual([...new Set(all.map(x=>x.role))].sort(),[...RIDGE_ROSTER].sort())
    assert.equal(all.reduce((s,x)=>s+x.count,0),360+backend.groveFill)
    assert.ok(detail?backend.groveFill>=20:backend.groveFill===0)
    const {replayer}=await import('../flight/tape.mjs')
    const route=replayer(JSON.parse(await readFile(new URL('../flight/ridge-flight-controls.json',import.meta.url),'utf8')),backend.heightAt)
    const landmarks=Array.from({length:94},(_,i)=>route.advance(i*120).slice(0,3))
    assert.ok(Math.max(...landmarks.map(p=>p[2]))-Math.min(...landmarks.map(p=>p[2]))>1500)
    assert.ok(Math.max(...landmarks.map(p=>p[0]))-Math.min(...landmarks.map(p=>p[0]))>120)
    assert.ok(landmarks.every(p=>p.every(Number.isFinite)&&p[1]>=backend.heightAt(p[0],p[2])))
    assert.equal(route.pilot.tick,11160)
    const dry=backend.groundStart()
    const underbase=underbaseStart(backend.domain,backend.heightAt,false)
    assert.ok(underbase.y-backend.heightAt(underbase.x,underbase.z)>500)
    assert.ok(backend.heightAt(dry.x,dry.z)>=4)
    const setup=commands.filter(x=>x[0]==='bitmap'&&/^Authored Ridge/.test(x[2]))
    assert.equal(setup.length,15)
    assert.deepEqual(setup.filter(x=>x[2].includes('1024')).map(x=>x[3][2]),Array.from({length:9},(_,i)=>i))
    assert.deepEqual(setup.filter(x=>x[2].includes('2048')).map(x=>x[3][2]),Array.from({length:6},(_,i)=>i))
    const land=commands.find(q=>q[0]==='pipeline-descriptor'&&q[1]==='ridge-land')
    assert.deepEqual(land[4].map(q=>q.texture.viewDimension),['2d-array','2d-array','2d'])
    assert.ok(stages.some(s=>s.includes('authored Ridge terrain')))
    const {PITCH_PROFILE,PITCH_IDLE}=await import('../flight/controller.mjs')
    const thermal=ridgeThermalStart(backend.heightAt,backend.domain)
    assert.ok(thermal.y===920&&thermal.x>-790&&thermal.x<-690&&thermal.z>-420&&thermal.z<-310)
    const glider=createPilot({domain:backend.domain,heightAt:backend.heightAt,profile:PITCH_PROFILE,start:thermal})
    let clearance=Infinity
    for(let i=0;i<900;i++){
      glider.step(PITCH_IDLE)
      const [x,y,z]=glider.snapshot().position
      clearance=Math.min(clearance,y-backend.heightAt(x,z))
    }
    const finish=glider.snapshot()
    assert.ok(finish.position[1]-thermal.y>150&&finish.positiveThermalTicks>710&&finish.boostTicks===0&&clearance>700)
    assert.equal(backend.domain.start.y,187)
    t.diagnostic(JSON.stringify({scope:'actual authored Ridge GLB and native wind/pilot, CPU flight only',thermal,finish:finish.position,
      climbM:finish.position[1]-thermal.y,positiveSeconds:finish.positiveThermalTicks/120,clearanceM:clearance}))
    const pilot=createPilot({domain:backend.domain,heightAt:backend.heightAt,profile:PITCH_PROFILE,start:dry})
    const start={pose:pilot.pose(),clock:0,worldTick:0}
    await assert.rejects(backend.prepareOpeningView(start),/settled resources/)
    await backend.prepareFlight(start)
    commands.length=0
    const open=await backend.prepareOpeningView(start)
    assert.equal(open.stage,'ridge-cloudsurf-opening/1')
    assert.ok(open.terrainBatches>12&&open.flora.worldTrees===360+backend.groveFill)
    assert.ok(open.flora.primaryExpected>0&&open.flora.primaryImpostors>0&&open.grass.primaryBlades>1000)
    assert.equal(open.water,'fixture FFT')
    assert.equal(outcomes.length,2)
    const actual=commands.filter(q=>Array.isArray(q[0])).flat(2)
    const pipes=actual.filter(q=>q[0]==='pipeline').map(q=>q[1])
    for(const label of ['Ridge exact terrain and prop sun caster','Ridge author meadow wind-bent sun caster',
      'ridge-land','author depth atlas','grass','weather','Temporal AA','Contact ambient horizon','Tarmac supported volume ray and water reflection',
      'Terrain diffuse bounce two'])assert.ok(pipes.includes(label)||actual.some(q=>q[1]?.label===label),label+' '+pipes.join(', '))
    const observed=await backend.frame(start.pose,start.clock,{worldTick:0})
    const geometry=observed.perfCounters.geometry,total=observed.perfCounters.terrain.triangles
    assert.ok(observed.perfCounters.foliage.instanceReusedBytes>0,'an identical held Ridge view must reuse at least one plant batch')
    t.diagnostic(JSON.stringify({detail,stableViewBytes:observed.perfCounters.foliage.instanceReusedBytes,
      writtenBytes:observed.perfCounters.foliage.instanceUploadBytes}))
    // The same live body stage is opt-in by frame. Bench/startup leave it absent.
    assert.ok(!commands.flat(2).some(row=>row[1]?.label==='First-person flyer and cloth'))
    await backend.prepareFlyer()
    const body=pilot.flyerState()
    commands.length=0
    await backend.frame(start.pose,start.clock,{worldTick:0,flyer:body})
    const queue=commands.flat(2)
    const post=queue.findIndex(row=>row[1]?.label==='Temporal resolve + grade')
    const suit=queue.findIndex(row=>row[1]?.label==='First-person flyer and cloth')
    assert.ok(post>=0&&suit>post)
    assert.equal(queue.filter(row=>row[1]?.label==='First-person flyer and cloth').length,1)
    assert.equal(total,19644162)
    assert.ok(geometry.viewTriangles>0&&geometry.viewTriangles<=total)
    assert.ok(geometry.reflectionTriangles>0&&geometry.reflectionTriangles<=total)
    assert.ok(geometry.sunTriangles.every(x=>x>0&&x<total))
    assert.ok(geometry.viewTriangles+geometry.reflectionTriangles+geometry.sunTriangles.reduce((a,b)=>a+b,0)<total*4)
    t.diagnostic(JSON.stringify({scope:'original GLB/material bytes, exact authored terrain and placement; fake GPU, atlas pixel fixtures; no rendering',open,outcomes,total,geometry}))

  }finally{backend.dispose()}
})


test('cloud-base pipeline shares densities with direct sunlight and changes no live command budget',async()=>{
  globalThis.GPUTextureUsage={TEXTURE_BINDING:1,COPY_DST:2,RENDER_ATTACHMENT:4,STORAGE_BINDING:8,COPY_SRC:16}
  globalThis.GPUBufferUsage={STORAGE:1,COPY_DST:2,VERTEX:4,INDEX:8,UNIFORM:16}
  const region={size:20000,x0:-10000,z0:-10000,heightAt:()=>0}
  const outcomes=[]
  for(const variant of [null,'shape','light','both']){
    const {device,commands}=fake(),clouds=await createCloudLayer(device,region,1920,1080,2,{baseVariant:variant})
    const pipeline=name=>commands.find(q=>q[0]==='pipeline-descriptor'&&q[1].includes(name))
    const ray=pipeline('supported volume'),ground=pipeline('cloud-to-ground')
    const tinted=variant==='light'||variant==='both',fold=variant==='shape'||variant==='both'
    assert.deepEqual(ray[2],{compute:'rayField'})
    assert.deepEqual(ground[2],{compute:'sunMap'})
    assert.deepEqual(ray[5],variant?{...(fold?{CLOUD_BASE_SHAPE:1}:null),...(tinted?{CLOUD_BASE_LIGHT:1}:null)}:undefined)
    assert.deepEqual(ground[5],fold?{CLOUD_BASE_SHAPE:1}:undefined)
    assert.equal(clouds.description.baseRelief,fold)
    assert.equal(clouds.description.baseDiffuse,tinted)
    assert.equal(clouds.description.coverage,.75)
    assert.deepEqual(clouds.description.screen,[960,540])
    clouds.bindDepth(device.createTexture({label:'Opaque fixture'}).createView())
    const uniform=new Float32Array(40)
    uniform[35]=7/8
    clouds.frame(uniform)
    const enc=device.createCommandEncoder()
    clouds.encode(enc)
    device.queue.submit([enc.finish()])
    outcomes.push(commands.filter(c=>c[0]!=='pipeline-descriptor'))
    clouds.dispose()
  }
  outcomes.slice(1).forEach(rows=>assert.deepEqual(rows,outcomes[0]))
})

test('120 Rocky flight keeps all camera passes and repacks shared FFT heights only on changed ocean ticks',async()=>{
  const {flightProfile}=await import('../flight/target-120.mjs')
  const settings=flightProfile(new URLSearchParams('profile=120'),true)
  globalThis.GPUTextureUsage={TEXTURE_BINDING:1,COPY_DST:2,RENDER_ATTACHMENT:4,STORAGE_BINDING:8,COPY_SRC:16}
  globalThis.GPUBufferUsage={STORAGE:1,COPY_DST:2,VERTEX:4,INDEX:8,UNIFORM:16}
  globalThis.GPUShaderStage={VERTEX:1}
  globalThis.createImageBitmap=async blob=>({width:64,height:64,bytes:bytes(await blob.arrayBuffer()),close(){}})
  globalThis.fetch=async url=>new Response(await readFile(typeof url==='string'?
    new URL(url.startsWith('./coast')?'../vendor/ridge/public/'+url.slice(2):url,import.meta.url):url))
  const {canvas,device,commands}=fake()
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{
    requestAdapter:async()=>({info:{isFallbackAdapter:false},requestDevice:async()=>device}),
    getPreferredCanvasFormat:()=> 'bgra8unorm'
  }}})
  const region=createRegion(undefined,'rocky'),giPage=buildTerrainTransport(region,lightOrigin(3180,7750))
  const residentGraph=await createResidentGraph(await readFile(new URL('../graph/graph.wasm',import.meta.url)))
  const oceanFactory=async gpu=>{
    const buffer=()=>gpu.createBuffer({size:16})
    return {profile:{name:'fixture'},params:buffer(),surface:gpu.createBuffer({size:6*65536*16}),foam:[buffer(),buffer()],caustics:buffer(),
      release(){},surfaceTick:null,async advance(tick){this.surfaceTick=tick;return {tick}}}
  }
  const backend=await expandedBackend(canvas,{...settings,region,cloudPreset:1,giPage,residentGraph,oceanFactory})
  try{
    const pilot=createPilot({domain:backend.domain,heightAt:backend.heightAt})
    assert.equal(backend.clouds.cloudSDF,true)
    assert.equal(backend.performance120,true)
    assert.equal(backend.matter,'adaptive')
    assert.equal(backend.sharedSea,true)
    assert.ok(backend.tilePrefetchStats)
    for(let tick=0;tick<4;tick++){
      if(tick)pilot.step(IDLE)
      commands.length=0
      const frame=await backend.frame(pilot.pose(),tick/120,{interactive:true,worldTick:tick})
      assert.equal(frame.submitted,true)
      assert.equal(frame.shadow.submitted.length,2)
      assert.equal(frame.water.tick,Math.floor(tick/2))
      assert.ok(frame.stream.active>0&&frame.lighting.ready)
      const ops=commands.at(-1)[0]
      const labels=ops.filter(x=>x[0]==='compute command descriptor').map(x=>x[1].label)
      assert.deepEqual(labels,[seaPass,'Contact ambient horizon','Cloud view and sea radiation'])
      const sea=ops.findIndex(x=>x[1]?.label===seaPass)
      const end=ops.findIndex(x=>x[1]?.label==='Contact ambient horizon')
      const calls=ops.slice(sea,end).filter(x=>x[0]==='dispatch')
      assert.deepEqual(calls,tick%2?[['dispatch',240,135]]:[['dispatch',256,undefined],['dispatch',240,135]])
    }
  }finally{backend.dispose()}
})

test('streamed meadow publishes complete tiles together and reuses them through a reversal',async t=>{
  const {createMeadowCover}=await import('./meadow-gpu.mjs')
  const previous=globalThis.GPUBufferUsage
  globalThis.GPUBufferUsage={VERTEX:4,COPY_DST:2}
  t.after(()=>{globalThis.GPUBufferUsage=previous})
  let id=0,writes=0,started=0
  const disposed=[]
  const buffer=()=>({id:++id,destroy(){disposed.push(this.id)}})
  const pipe={program:{},bind:()=>({})}
  const gpu={pipeline:async()=>pipe,depthPipeline:async()=>pipe,bufferParts:buffer,
    device:{createBuffer:buffer,queue:{writeBuffer(_,offset,src,start,size){assert.ok(size<=512*1024);writes++}}}}
  const old=await createMeadowCover(gpu,{heightAt:()=>0,seed:1,profile:'rocky'},{shadow:{}},{
    makePool:async()=>({count:4,close(){},async prepare(seed,anchor,profile,tiled){
      started++;assert.ok(tiled)
      const [x,z]=anchor,parts=[new Float32Array(32768*8)],heads=[new Float32Array(8)]
      const blocks=[{x0:x-8,x1:x+8,z0:z-8,z1:z+8,first:0,n:32768,head:0,m:1}]
      return {anchor,blades:32768,parts,heads,blocks}
    }})})
  const meadow=await old.startTiles()
  const getBuffers=draw=>{
    const ids=[]
    draw({setPipeline(){},setBindGroup(){},setVertexBuffer(slot,b){ids.push(b.id)},draw(){}})
    return ids
  }
  const pose=x=>[x,1,0]
  await meadow.prime(pose(0))
  const launch=started,shown=getBuffers(meadow.prepare(pose(0)).draw)
  assert.ok(launch>10&&shown.length>=8)
  assert.equal(writes,3*launch)
  assert.equal(meadow.streamStats().pending,0)
  const atEdge=meadow.prepare(pose(15))
  assert.equal(atEdge.stats.waiting,false)
  const stable=getBuffers(atEdge.draw)
  assert.equal(meadow.pump(),true)
  assert.equal(meadow.pump(),true)
  await new Promise(r=>setImmediate(r))
  assert.equal(started,launch+1)
  meadow.pump()
  assert.equal(writes,3*launch+1)
  assert.deepEqual(getBuffers(meadow.prepare(pose(15)).draw),stable)
  meadow.pump();meadow.pump()
  assert.equal(writes,3*launch+3)
  assert.deepEqual(getBuffers(meadow.prepare(pose(0)).draw),shown)
  assert.equal(meadow.streamStats().late,0)
  assert.deepEqual(disposed,[])
  assert.ok(meadow.prepare(pose(1000)).stats.waiting)
  assert.equal(meadow.streamStats().uncovered,1)
  meadow.dispose()
  assert.equal(disposed.length,id)
  assert.equal(new Set(disposed).size,id)
})
