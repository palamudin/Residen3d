import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile,access} from 'node:fs/promises'
import {initializeOpenOcean} from './fft-driver.mjs'

// Runs the pinned author's actual GpuRuntime and scalar/buffer packing; GPU
// entry points are strict descriptor recorders, not a device or a renderer.
test('the integrated solver binds and submits its exact artifacts through Clearwater’s real GpuRuntime',async t=>{
  const vendor=new URL('../../vendor/clearwater/vendor/cuda-webshader/runtime/runtime.js',import.meta.url)
  const generated=new URL('./kernels.generated.json',import.meta.url)
  try{await access(vendor);await access(generated)}catch{t.skip('Generate exact kernels first with --showcase-fft --setup-only');return}
  const {GpuRuntime}=await import(vendor)
  const artifacts=JSON.parse(await readFile(generated,'utf8'))
  globalThis.GPUShaderStage={COMPUTE:4}
  globalThis.GPUBufferUsage={STORAGE:1,COPY_DST:2,COPY_SRC:4,UNIFORM:8}
  const log=[],official=new Set(),written=[]
  const gpu={
    limits:{maxStorageBufferBindingSize:128*1024*1024,minUniformBufferOffsetAlignment:256,
      maxComputeInvocationsPerWorkgroup:256,maxComputeWorkgroupSizeX:256,maxComputeWorkgroupSizeY:256,
      maxComputeWorkgroupSizeZ:64,maxComputeWorkgroupsPerDimension:65535,maxStorageBuffersPerShaderStage:8},
    features:new Set(),lost:new Promise(()=>{}), addEventListener(){},removeEventListener(){},
    pushErrorScope(){},async popErrorScope(){return null},
    createBindGroupLayout:d=>d,createPipelineLayout:d=>d,createBindGroup(d){
      for(const e of d.entries)assert.ok(e.resource.offset+e.resource.size<=e.resource.buffer.size)
      return d
    },
    createBuffer(d){
      assert.ok(d.size>0)
      const memory=d.mappedAtCreation?new ArrayBuffer(d.size):null
      return {...d,getMappedRange(){return memory},unmap(){},destroy(){}}
    },
    createShaderModule:d=>({...d,getCompilationInfo:async()=>({messages:[]})}),
    async createComputePipelineAsync(d){official.add(d.label);return d},
    createCommandEncoder(){
      const commands=[]
      return {beginComputePass(){
        let active=null
        return {setPipeline(p){active=p},setBindGroup(_i,_b,offsets){
          if(offsets.length)assert.equal(offsets[0]%256,0)
        },dispatchWorkgroups(...d){commands.push([active.label,...d])},end(){}}
      },finish:()=>commands}
    },
    queue:{writeBuffer(b,o,d,r=0,sz=d.byteLength){
      assert.ok(o+sz<=b.size&&r+sz<=d.byteLength)
      written.push(b.label)
    },submit(batch){log.push(...batch)},async onSubmittedWorkDone(){}}
  }
  const ocean=await initializeOpenOcean(gpu,1,artifacts,opts=>GpuRuntime.create(opts))
  const a=await ocean.advance(0,0,21),b=await ocean.advance(7,10,-32)
  assert.equal(a.tick,0);assert.equal(b.tick,7);assert.equal(b.foamBuffer,0)
  assert.equal(official.size,13)
  assert.equal(log.flat().filter(x=>x[0]==='fft_pass').length,8*32)
  assert.equal(log.flat().filter(x=>x[0]==='ocean_foam').length,8)
  assert.equal(log.flat().filter(x=>x[0]==='trace_caustics').length,2)
  assert.ok(written.filter(l=>l==='CUDA WebShader uniform snapshot arena').length>=8)
  ocean.release()
})
