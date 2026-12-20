import test from 'node:test'
import {register} from 'node:module'
import assert from 'node:assert/strict'
import {CLOUD,cloudRatio,cloudSun,cloudTextures,smooth} from './cloud-field.mjs'
import {cloudBins,cloudLod} from './cloud-march.mjs'
import {opticalDensity} from './cloud-oracle.mjs'
import {prepareCloudSupport,SUPPORT_SIZE} from './cloud-support.mjs'

// CPU mirror of the single nearest support fetch, independent of the bake.
function empty(atlas,x,h,z){
  if(Math.max(Math.abs(x),Math.abs(z))>2048)return false
  const tile=x=>Math.min(SUPPORT_SIZE-1,Math.floor((x/32-Math.floor(x/32))*SUPPORT_SIZE))
  const k=4*(tile(x)+SUPPORT_SIZE*tile(z))
  const sd=i=>Math.max(.02*atlas[k+i]-h,h-.02*atlas[k+i+1])
  return Math.min(sd(0),sd(2))>.0001
}

test('advected signed distance rejects only zero-density cells on camera and sun rays',async t=>{
  const textures=cloudTextures(),sun=cloudSun()
  for(let preset=0;preset<3;preset++){
    const {flatness}=cloudRatio(preset),atlas=await prepareCloudSupport(textures,preset)
    let queries=0,probes=0,rejected=0,dense=0
    const density=(p,eye,time,footprint)=>{
      const h=p[1]*.001
      if(h<=.6||h>=4.78||h>=3.48-1.42*flatness&&h<=3.54)return 0
      const drift=time*.001*(1+.24*smooth(3.54,3.80,h))
      const x=p[0]*.001+4.7+8*drift,z=-p[2]*.001+10.8+1.6*drift
      const [coarse,detail]=cloudLod(Math.hypot(p[0]-eye[0],p[2]-eye[2]),footprint)
      const rho=opticalDensity(textures,x,h,z,preset,{coarse,detail})
      probes++
      if(preset!==2||h>3.54){
        queries++
        if(empty(atlas,x,h,z)){rejected++;assert.equal(rho,0)}
      }
      if(rho>0)dense++
      return rho
    }
    for(const [x,y,z,time] of [[0,0,0,0],[250,740,970,13],[1200,1410,-4305,63],[-6150,105,4300,89],[-735,3910,4000,125]]){
      const eye=[x,y,z]
      for(const pitch of [-.52,-.17,-.024,0,.008,.032,.085,.20,.41,.73])for(let i=0;i<16;i++){
        const yaw=i*Math.PI/8,dy=Math.sin(pitch),dx=Math.cos(pitch)*Math.sin(yaw),dz=Math.cos(pitch)*Math.cos(yaw)
        const range=i%5===0?17425:36000
        let T=1
        for(const cell of cloudBins(y,dy,range,flatness)){
          const step=cell.end-cell.begin,d=(cell.end+cell.begin)*.5
          const p=[x+dx*d,y+dy*d,z+dz*d]
          const rho=density(p,eye,time,step)
          if(rho<.003)continue
          for(let j=0;j<5;j++)density(p.map((v,k)=>v+sun[k]*(90+190*j+45*j*j)),eye,time,step)
          T*=Math.exp(-rho*.0086*step)
          if(T<.007)break
        }
      }
    }
    const weather=3+Number(preset===1)
    const before=probes*weather,after=queries+(probes-rejected)*weather
    t.diagnostic(JSON.stringify({scope:'CPU midpoint ray probes vs headroom, weather taps including SDF only',preset,probes,dense,rejected,before,after}))
    assert.ok(dense>1000&&rejected>0&&after<before)
  }
})

test('negative repeats, tile seams, fold, uniform baseline and coordinate fallback',async()=>{
  const source=cloudTextures()
  assert.equal(CLOUD.erosion,1.40)
  assert.equal(SUPPORT_SIZE,384)
  for(const preset of [0,1,2])for(const baseline of [false,true]){
    const opts={fold:true,baseline},atlas=await prepareCloudSupport(source,preset,opts)
    assert.equal(atlas.byteLength,589824)
    assert.equal(empty(atlas,2049,3.5,0),false)
    for(const delta of [-1e-7,0,1e-7])for(let i=-192;i<=192;i++){
      const x=(i%2?-32:32)+delta,z=i/12-delta
      for(const h of [.601,.72,1.335,1.44,1.88,2.08,3.54,3.8,4.16,4.765]){
        if(empty(atlas,x,h,z))assert.equal(opticalDensity(source,x,h,z,preset,opts),0)
      }
    }
  }
  await assert.rejects(prepareCloudSupport(source,1,{},null,AbortSignal.abort()),{name:'AbortError'})
})

test('both GPU passes bind the original weather, support uploads once and adds no binding or dispatch',async()=>{
  register('../graph/wgsl-loader.mjs',import.meta.url)
  const {createCloudLayer}=await import('./cloud-gpu.mjs')
  globalThis.GPUTextureUsage={TEXTURE_BINDING:1,COPY_DST:2,STORAGE_BINDING:4}
  globalThis.GPUBufferUsage={STORAGE:1,COPY_DST:2,UNIFORM:4}
  const scenes=[]
  for(const cloudSDF of [false,true]){
    const puts=[],stages=[],binds=[],work=[]
    const encoder={
      beginComputePass:({label})=>({setPipeline(){},setBindGroup(){},dispatchWorkgroups:(x,y)=>work.push([label,x,y]),end(){}}),
      finish(){}
    }
    const device={
      createShaderModule:()=>({getCompilationInfo:async()=>({messages:[]})}),
      createComputePipelineAsync:async({compute})=>{
        stages.push(compute)
        return {getBindGroupLayout:i=>i}
      },
      createBindGroup:({entries})=>binds.push(entries.map(e=>e.binding)),
      createBuffer:({size})=>({getMappedRange:()=>new ArrayBuffer(size),unmap(){},destroy(){}}),
      createTexture:d=>({...d,createView:()=>d,destroy(){}}),
      createSampler(){},createCommandEncoder:()=>encoder,
      queue:{writeTexture:(dest,bytes)=>puts.push([dest,bytes]),writeBuffer(){},submit(){}}
    }
    const area={size:20000,x0:-10000,z0:-10000,heightAt:()=>0}
    const layer=await createCloudLayer(device,area,1920,1080,1,{baseVariant:'both',headroom:true,cloudSDF})
    layer.bindDepth({})
    assert.deepEqual(stages.map(s=>s.entryPoint),['rayField','sunMap'])
    for(const {constants} of stages){
      assert.equal(constants.CLOUD_BASE_SHAPE,1)
      assert.equal(constants.CLOUD_SKIP_EMPTY_SUPPORT,1)
      assert.equal(!!constants.CLOUD_SUPPORT_SDF,cloudSDF)
    }
    const count=puts.length
    assert.equal(count,cloudTextures().volume.length+1+Number(cloudSDF))
    const [weather,raw]=puts.at(-1)
    assert.equal(weather.mipLevel??0,Number(cloudSDF))
    assert.equal(weather.texture.mipLevelCount,1+Number(cloudSDF))
    assert.equal(raw,cloudTextures().weather)
    if(cloudSDF){
      const [atlas,bytes]=puts.at(-2)
      assert.equal(atlas.texture,weather.texture)
      assert.deepEqual(bytes,await prepareCloudSupport(cloudTextures(),1,{fold:true}))
      assert.equal(layer.description.cloudSupportBytes,bytes.byteLength)
    }
    const input=new Float32Array(40)
    for(let i=0;i<32;i++){input[35]=i/120;layer.frame(input);layer.encode(encoder)}
    assert.equal(puts.length,count)
    assert.equal(work.length,32+3)
    scenes.push({work,binds})
    layer.dispose()
  }
  assert.deepEqual(scenes[0],scenes[1])
})
