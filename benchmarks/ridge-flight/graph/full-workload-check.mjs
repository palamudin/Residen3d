// Headless command/resource parity for the actual original Ridge scene assembly.
// No software rasterizer, FPS, or visual claims. Run with the local WGSL loader.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { createResidentGraph } from './bridge.mjs'
import { createResidentForest } from './forest-bridge.mjs'
import { createResidentGrass } from './grass-bridge.mjs'
import { transformRidgeGpu } from './gpu-transform.mjs'
import { poses, frames, fps, width, height } from '../route.js'
import {createStockCamera} from './camera-stock.mjs'
import {createResidentCamera} from './camera-bridge.mjs'

const at=p=>new URL(p,new URL('../vendor/ridge/',import.meta.url))
const {openGPU}=await import(at('src/coast/gpu.js'))
const {buildLand}=await import(at('src/coast/land.js'))
const {forest}=await import(at('src/coast/forest.js'))
const {forest:residentForest}=await import(at('src/coast/forest.js?resident-bench'))
const {meadow}=await import(at('src/coast/meadow.js'))
const {meadow:residentMeadow}=await import(at('src/coast/meadow.js?resident-bench'))
const {sea}=await import(at('src/coast/sea.js'))
const {default:sky}=await import(at('src/coast/weather.wgsl?raw'))
const src=transformRidgeGpu(await readFile(at('src/coast/gpu.js'),'utf8'))
  .replace(/ from '([^']+)'/g,(_,p)=>' from '+JSON.stringify(new URL(p,at('src/coast/gpu.js')).href))
const {openGPU:openC}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))
const graph=await createResidentGraph(await readFile(new URL('./graph.wasm',import.meta.url)))
const route=await readFile(new URL('../ridge-route-1.f64le',import.meta.url))
const cameraPose=poses(route.buffer.slice(route.byteOffset,route.byteOffset+route.byteLength))

globalThis.GPUBufferUsage={VERTEX:1,UNIFORM:2,COPY_DST:4,STORAGE:8,INDEX:16}
globalThis.GPUTextureUsage={TEXTURE_BINDING:1,COPY_DST:2,RENDER_ATTACHMENT:4}
globalThis.GPUShaderStage={VERTEX:1}
globalThis.fetch=async url=>new Response(await readFile(at('public/coast/'+url.split('/').at(-1))))
const hash=b=>createHash('sha256').update(b).digest('hex')
const byteView=a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength)
globalThis.createImageBitmap=async blob=>{
  const bytes=Buffer.from(await blob.arrayBuffer())
  let width,height
  if(bytes[0]===137&&bytes.toString('ascii',12,16)==='IHDR'){
    width=bytes.readUInt32BE(16);height=bytes.readUInt32BE(20)
  }else{
    assert.equal(bytes.toString('ascii',8,12),'WEBP')
    const t=bytes.toString('ascii',12,16)
    if(t==='VP8X'){width=1+bytes.readUIntLE(24,3);height=1+bytes.readUIntLE(27,3)}
    else if(t==='VP8L'){
      const bits=bytes.readUInt32LE(21);width=1+(bits&0x3fff);height=1+((bits>>>14)&0x3fff)
    }else{
      assert.equal(t,'VP8 ')
      width=bytes.readUInt16LE(26)&0x3fff;height=bytes.readUInt16LE(28)&0x3fff
    }
  }
  assert.ok(width>0&&height>0)
  return {width,height,digest:hash(bytes),close(){}}
}
function mock(){
  let trace=null,triangles=0,firstBuffer=0
  const viewFrom=({label='',size=[],sampleCount=1,format='',mipLevelCount=1,usage=0},mips,digest='')=>
    ({label,size,sampleCount,format,usage,mips:mips??{count:mipLevelCount},digest})
  const texture=desc=>({
    ...desc,mipLevelCount:desc.mipLevelCount??1,digest:'',
    createView(opts){return viewFrom(this,opts,this.digest)},destroy(){}
  })
  const pipeline=desc=>({label:desc.label??'',shader:desc.vertex.module.sha,getBindGroupLayout(){return null}})
  const simplifyBinding=({resource:r})=>r?.buffer?[r.buffer.size,r.buffer.digest??'queued']:r
  const device={
    createTexture:texture,
    createBuffer({size,mappedAtCreation}){
      let data=mappedAtCreation?new ArrayBuffer(size):null
      return {size,id:++firstBuffer,getMappedRange:()=>data,
        unmap(){this.digest=hash(new Uint8Array(data));data=null},destroy(){}}
    },
    createSampler:x=>x,
    createBindGroupLayout:x=>x,
    createPipelineLayout:x=>x,
    createBindGroup({entries}){return entries},
    createShaderModule:({code})=>({sha:hash(code),getCompilationInfo:async()=>({messages:[]})}),
    createRenderPipeline:pipeline,createRenderPipelineAsync:async d=>pipeline(d),
    createCommandEncoder(){return {
      beginRenderPass(desc) {
        trace?.push(['pass',desc])
        let program
        return {
          setPipeline(p){program=p;trace?.push(['pipeline',p.label,p.shader])},
          setBindGroup(i,g){trace?.push(['bind',i,g.map(simplifyBinding)])},
          setVertexBuffer(i,b){trace?.push(['vertex',i,b.size,b.digest])},
          setIndexBuffer(b,format){trace?.push(['index',b.size,b.digest,format])},
          draw(n,instances=1,...args){
            trace?.push(['draw',n,instances,...args])
            if(program?.label==='sea'||program?.label==='meadow')triangles+=(n-2)*instances
            else triangles+=Math.floor(n/3)*instances
          },
          drawIndexed(n,instances=1,...args){trace?.push(['drawIndexed',n,instances,...args]);triangles+=Math.floor(n/3)*instances},
          end(){trace?.push(['end'])}
        }
      },finish(){return 1}
    }},
    queue:{
      // Both lanes enqueue these before submit; compare the uploaded bytes at the corresponding consuming bind instead of comparing CPU call positions.
      writeBuffer(buffer,offset,data){
        assert.equal(offset,0);buffer.digest=hash(byteView(data))
      },
      writeTexture({texture},data){texture.digest=hash(byteView(data))},
      copyExternalImageToTexture({source},{texture}){texture.digest=source.digest},
      submit(){},
      async onSubmittedWorkDone(){}
    }
  }
  const canvas={width,height,getContext:()=>({configure(){},getCurrentTexture:()=>texture({label:'display',size:[width,height],format:'bgra8unorm'})})}
  return {
    device,canvas,begin(){trace=[];triangles=0},finish(){const result={hash:hash(JSON.stringify(trace)),triangles};trace=null;return result}
  }
}
async function prepared(mode){
  const {device,canvas,begin,finish}=mock()
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{gpu:{
    requestAdapter:async()=>({info:{isFallbackAdapter:false},requestDevice:async()=>device}),
    getPreferredCanvasFormat:()=> 'bgra8unorm'
  }}})
  const gpu=mode==='stock'?await openGPU(canvas):await openC(canvas,{residentGraph:graph})
  const [land,weather]=await Promise.all([buildLand(gpu),gpu.pipeline('weather',sky,[],2)])
  const water=await sea(gpu,land.shore)
  const director=mode==='resident'?await createResidentForest(await readFile(new URL('./forest.wasm',import.meta.url))):null
  const grow=director?await createResidentGrass(await readFile(new URL('./grass.wasm',import.meta.url))):null
  const [trees,grass]=await Promise.all([director?residentForest(gpu,land.stands,director):forest(gpu,land.stands),grow?residentMeadow(gpu,land.heights,grow):meadow(gpu,land.heights)])
  const [scenery,reflection]=gpu.resize()
  const material=weather.bind([scenery,trees.canopy,gpu.terrainDepth().createView()])
  water.resize(reflection)
  function skyAndSea(pass){
    pass.setPipeline(weather.program);pass.setBindGroup(1,material);pass.draw(3);water.draw(pass)
  }
  const view=director?await createResidentCamera(await readFile(new URL('./camera.wasm',import.meta.url)),width,height):createStockCamera(width,height)
  async function run(index){
    const {camera,clip,uniforms}=view.prepare(cameraPose(index),index/fps)
    begin()
    await gpu.draw(uniforms,[land.draw,trees.draw(clip),grass(camera)],[skyAndSea])
    return finish()
  }
  return {run,director,grow,view,reset:()=>gpu.resetHistory(),instanceCount:Object.values(land.stands).reduce((a,a2)=>a+a2.length,0)}
}
const all=Object.create(null)
const limit=process.argv[2] ? Number(process.argv[2]):frames
assert.ok(Number.isInteger(limit)&&limit>0&&limit<=frames)
for(const mode of ['stock','resident']){
  const demo=await prepared(mode)
  const hashes=[]
  let peakTriangles=0
  for(let i=0;i<60;i++)await demo.run(0)
  demo.reset()
  for(let i=0;i<limit;i++){
    const record=await demo.run(i)
    if(mode==='resident')assert.equal(record.hash,all.stock.hashes[i],'actual workload mismatch at pose '+i)
    hashes.push(record.hash)
    peakTriangles=Math.max(peakTriangles,record.triangles)
  }
  if(demo.director)assert.equal(demo.director.preparedFrames,limit+60,'Expected real C/wasm forest preparation on every pose plus warmup')
  if(demo.grow)assert.ok(demo.grow.generated>0,'Expected original author grass and flowers from C/Wasm')
  if(demo.director)assert.equal(demo.view.preparedFrames,limit+60,'Expected real C/Wasm camera prep on every pose plus warmup')
  all[mode]={hashes,peakSubmittedTriangles:peakTriangles,sceneTrees:demo.instanceCount,residentForestFrames:demo.director?.preparedFrames||0,residentGrassTiles:demo.grow?.generated||0,residentCameraFrames:demo.view.preparedFrames||0}
  console.error(mode,limit,'actual-scene recorder frames')
}
assert.deepEqual({...all.stock,residentForestFrames:0,residentGrassTiles:0,residentCameraFrames:0},{...all.resident,residentForestFrames:0,residentGrassTiles:0,residentCameraFrames:0})
console.log(JSON.stringify({scope:'Original Ridge WGSL and authored resources with actual C camera, forest, grass and frame graph preparation; command recorder only, no draw execution or pixels',source:'30f8c61b7792fc2c0132566a1474a122bf1fc036',frames:limit,exactWorkloadMatches:limit,sceneTrees:all.stock.sceneTrees,residentForestPreparedFrames:all.resident.residentForestFrames,residentGrassTiles:all.resident.residentGrassTiles,residentCameraPreparedFrames:all.resident.residentCameraFrames,warmupFrames:60,peakSubmittedTriangles:all.stock.peakSubmittedTriangles,traceSha256:hash(all.stock.hashes.join('\n'))},null,2))
