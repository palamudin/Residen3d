import assert from 'node:assert/strict'
import test from 'node:test'
import {createHash} from 'node:crypto'
import {readFileSync as read} from 'node:fs'
import {createTerrainLane} from './terrain-lane.mjs'
import {createRegion} from '../region.mjs'
import {forestShading,meadowShading,atlasLighting} from '../shader-sources.mjs'
import {cellMesh} from '../cells.mjs'

const sha=data=>createHash('sha256').update(new Uint8Array(data.buffer??data,data.byteOffset??0,data.byteLength)).digest('hex')
function strictRecorder(){
  globalThis.GPUBufferUsage={MAP_READ:1,MAP_WRITE:2,COPY_SRC:4,COPY_DST:8,INDEX:16,VERTEX:32,UNIFORM:64,STORAGE:128,INDIRECT:256,QUERY_RESOLVE:512}
  globalThis.GPUTextureUsage={COPY_SRC:1,COPY_DST:2,TEXTURE_BINDING:4,STORAGE_BINDING:8,RENDER_ATTACHMENT:16}
  globalThis.GPUShaderStage={VERTEX:1,FRAGMENT:2,COMPUTE:4}
  globalThis.GPUColorWrite={ALL:15,RED:1,GREEN:2,BLUE:4,ALPHA:8}
  globalThis.GPURenderBundleEncoder=class {}
  globalThis.self={requestAnimationFrame(){return 1},cancelAnimationFrame(){}}
  const submitted=[],programs=[],pipelines=[],buffers=[]
  // Only accepts descriptors/command data. No canvas surface, adapter or GPU.
  const texture=d=>{
    const copy=structuredClone(d)
    const size=copy.size
    return {...copy,width:size.width??size[0],height:size.height??size[1],
      depthOrArrayLayers:size.depthOrArrayLayers??size[2]??1,mipLevelCount:copy.mipLevelCount??1,sampleCount:copy.sampleCount??1,
      createView(opts){return {texture:this,opts:structuredClone(opts)}},destroy(){}}
  }
  const device={
    features:new Set(['core-features-and-limits']),limits:{maxColorAttachments:8},
    lost:new Promise(()=>{}),pushErrorScope(){},async popErrorScope(){return null},
    createTexture:texture,
    createShaderModule(d){const stage={code:d.code,label:d.label};programs.push(stage);return {...stage,getCompilationInfo:async()=>({messages:[]})}},
    createPipelineLayout(d){return {groups:[...d.bindGroupLayouts]}},
    createRenderPipeline(d){const info=JSON.parse(JSON.stringify(d));pipelines.push(info);return info},
    createBuffer(d){
      const data=new Uint8Array(d.size)
      const target={size:d.size,usage:d.usage,label:d.label,data,getMappedRange:()=>data.buffer,unmap(){},destroy(){}}
      buffers.push(target);return target
    },
    createCommandEncoder(){
      const commands=[]
      return {beginRenderPass(d){
        commands.push(['open',d.colorAttachments.map(a=>[a.view.texture.format,a.view.texture.sampleCount,a.resolveTarget!=null,a.clearValue]),
          d.depthStencilAttachment?.view.texture.format])
        return {setViewport(){},setScissorRect(){},setBlendConstant(){},setStencilReference(){},setPipeline:p=>commands.push(['program',p.label]),
          setBindGroup:(id,g)=>commands.push(['bind',id,g.name]),
          setIndexBuffer:(b,fmt)=>commands.push(['index',fmt,sha(b.data)]),
          setVertexBuffer:(id,b)=>commands.push(['vertex',id,sha(b.data)]),
          drawIndexed:(...args)=>commands.push(['drawIndexed',...args]),
          draw:(...args)=>commands.push(['draw',...args]),end:()=>commands.push(['end'])}
      },finish:()=>commands}
    },
    queue:{
      submit(commands){submitted.push(...commands)},
      writeBuffer(b,off,d,dOff=0,byteLength=d.byteLength){
        const data=new Uint8Array(d.buffer??d,(d.byteOffset??0)+dOff,byteLength)
        b.data.set(data,off)
      }
    }
  }
  const ctx={configure(){},getCurrentTexture:()=>texture({format:'bgra8unorm',size:[1920,1080]})}
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{getPreferredCanvasFormat:()=> 'bgra8unorm'}}})
  const canvas={width:1920,height:1080,style:{},getContext:()=>ctx,addEventListener(){},removeEventListener(){},setAttribute(){}}
  return {device,canvas,submitted,programs,pipelines,buffers}
}

test('Three WebGPURenderer generates real terrain draw commands with exact unchanged Residen3d MRT shader and packed inputs',async()=>{
  const gpu=strictRecorder()
  const base=new URL('../../',import.meta.url)
  const shader= ['vendor/ridge/src/coast/shared.wgsl','showcase/lighting/sample.wgsl',
    'showcase/lighting/sun-sample.wgsl','showcase/lighting/contact-out.wgsl','showcase/terrain.wgsl']
    .map(f=>read(new URL(f,base),'utf8')).join('\n')
  const groups=[0,1].map(i=>({layout:{name:'layout '+i},group:{name:'scene '+i}}))
  const lane=await createTerrainLane({...gpu,shader,groups})
  try{
    const region=createRegion(),p=cellMesh(region,19,23,2,0),q=cellMesh(region,20,23,2,0)
    const outputs=lane.frame([p,q])
    assert.equal(outputs.color.sampleCount,4);assert.equal(outputs.ambient.format,'rgba8unorm')
    assert.equal(outputs.depth.format,'depth24plus')
    assert.ok(gpu.programs.length>=2&&gpu.programs.every(program=>program.code===shader))
    assert.equal(gpu.pipelines.length,1)
    const [{vertex,fragment,depthStencil,multisample,primitive,layout}]=gpu.pipelines
    assert.deepEqual(layout.groups,groups.map(g=>g.layout))
    assert.equal(vertex.entryPoint,'vertex');assert.equal(fragment.entryPoint,'pixel');assert.equal(depthStencil.depthCompare,'less-equal')
    assert.equal(primitive.cullMode,'none');assert.equal(multisample.count,4)
    assert.deepEqual(fragment.targets.map(t=>t.format),['rgba16float','rgba8unorm'])
    assert.deepEqual(vertex.buffers[0].attributes.map(x=>[x.shaderLocation,x.offset,x.format]),
      [[0,0,'float32x3'],[1,12,'float32x3'],[2,24,'float32x3'],[3,36,'float32x3']])
    const all=gpu.submitted.flat()
    assert.deepEqual(all.filter(v=>v[0]==='vertex').map(v=>v[2]),[sha(p.float),sha(q.float)])
    assert.deepEqual(all.filter(v=>v[0]==='index').map(v=>v.slice(1)),[['uint16',sha(p.index)]])
    assert.deepEqual(all.filter(v=>v[0]==='drawIndexed').map(v=>v[1]),[p.index.length,q.index.length])
    const draw=all.find(v=>v[0]==='open')
    assert.ok(draw[1].every(v=>v[2]===false),'no extra resolved colour buffer in Three lane')
    assert.ok(draw[1].every(v=>v[3].a===0),'native alpha zero for both clear values')
    const buffers=gpu.buffers.length
    lane.frame([q,p])
    assert.equal(gpu.buffers.length,buffers,'retained across reordered/camera-culled pages')
    lane.evict(p)
    lane.frame([q])
    assert.equal(gpu.buffers.length,buffers,'evicting a page did not invalidate the shared LOD index')
  }finally{lane.dispose()}
})

test('Three emits instanced indexed foliage, depth impostors and non-indexed seedheads with the exact foreign resources',async()=>{
  const {opaquePackets}=await import('./packets.mjs')
  const gpu=strictRecorder()
  const groups=[0,1,2,3].map(i=>({layout:{name:'layout '+i},group:{name:'scene '+i}}))
  const root=new URL('../../',import.meta.url)
  const include=['vendor/ridge/src/coast/shared.wgsl','showcase/lighting/sample.wgsl',
    'showcase/lighting/sun-sample.wgsl','showcase/lighting/contact-out.wgsl'].map(p=>read(new URL(p,root),'utf8')).join('\n')+'\n'
  const code=f=>include+read(new URL(f,root),'utf8')
  const terrain=code('showcase/terrain.wgsl')
  const atlas=include+atlasLighting(read(new URL('showcase/author-depth.wgsl',root),'utf8'))
  const meadow=include+meadowShading(read(new URL('vendor/ridge/src/coast/meadow.wgsl',root),'utf8'))
  const forest=include+forestShading(read(new URL('vendor/ridge/src/coast/forest.wgsl',root),'utf8'))
  const mesh={name:'authored foliage',source:forest,topology:'triangle-list',
    attributes:[['vertex',3,3,2,4],['instance',4,4,4]]}
  const cloud={name:'authored depth impostors',source:atlas,topology:'triangle-list',attributes:[['instance',4,4,4,4]]}
  const blade={name:'native grass',source:meadow,topology:'triangle-strip',attributes:[['instance',4,4]]}
  function owned(tag,data,usage){
    return {...gpu.device.createBuffer({size:data.byteLength,usage,label:tag}),data:new Uint8Array(data.buffer),destroy(){throw Error('Three destroyed imported scene resource')}}
  }
  const buffers=[
    owned('author mesh',new Float32Array(72).fill(.5),GPUBufferUsage.VERTEX),
    owned('author roots',new Float32Array(36).fill(1),GPUBufferUsage.VERTEX),
    owned('native mesh topology',new Uint16Array([0,1,2,3,4,5]),GPUBufferUsage.INDEX),
    owned('impostor atlas boxes',new Float32Array(80).fill(3),GPUBufferUsage.VERTEX),
    owned('native dense grass',new Float32Array(112).fill(7),GPUBufferUsage.VERTEX)
  ]
  const draws=[
    p=>{p.setPipeline(mesh);p.setBindGroup(1,groups[1]);p.setVertexBuffer(0,buffers[0]);p.setVertexBuffer(1,buffers[1]);p.setIndexBuffer(buffers[2],'uint16');p.drawIndexed(6,3)},
    p=>{p.setPipeline(cloud);p.setBindGroup(1,groups[2]);p.setVertexBuffer(0,buffers[3]);p.draw(6,5)},
    p=>{p.setPipeline(blade);p.setBindGroup(1,groups[3]);p.setVertexBuffer(0,buffers[4]);p.draw(16,14);p.draw(108,10,16)}
  ]
  const packets=opaquePackets(draws,x=>x,x=>x)
  const attachments=Object.fromEntries([['color','rgba16float'],['ambient','rgba8unorm'],['depth','depth24plus']].map(([key,format])=>
    [key,gpu.device.createTexture({size:[1920,1080],sampleCount:4,format,usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT})]))
  let disposedAttachments=0
  for(const texture of Object.values(attachments))texture.destroy=()=>{disposedAttachments++}
  const lane=await createTerrainLane({...gpu,shader:terrain,groups:groups.slice(0,2),attachments})
  try{
    const outputs=lane.frame(packets)
    assert.equal(outputs.color,attachments.color);assert.equal(outputs.ambient,attachments.ambient);assert.equal(outputs.depth,attachments.depth)

    const result=gpu.submitted.flat()
    assert.deepEqual(result.filter(c=>c[0]==='draw'||c[0]==='drawIndexed'),[
      ['drawIndexed',6,3,0,0,0],['draw',6,5,0,0],['draw',16,14,0,0],['draw',108,10,16,0]])
    assert.deepEqual(result.filter(c=>c[0]==='bind').map(c=>c.slice(1)),[[0,'scene 0'],[1,'scene 1'],[1,'scene 2'],[1,'scene 3']])
    const expected=[0,1,3,4,4]
    assert.deepEqual(result.filter(c=>c[0]==='vertex').map(c=>c[2]),expected.map(i=>sha(buffers[i].data)))
    assert.equal(gpu.pipelines.find(p=>p.label.includes('native grass')).primitive.topology,'triangle-strip')
    assert.equal(gpu.pipelines.find(p=>p.label.includes('native grass')).vertex.buffers[0].stepMode,'instance')
    assert.deepEqual(new Set(gpu.programs.map(v=>v.code)),new Set([forest,atlas,meadow]))
    assert.equal(gpu.buffers.length,buffers.length,'all foreign scene buffers remapped directly, no duplicate uploads')
    assert.throws(()=>opaquePackets([p=>{draws[1](p);p.draw(16,3,0,7)}],x=>x,x=>x),/base instance/)
  }finally{lane.dispose()}
  assert.equal(disposedAttachments,0)
})
