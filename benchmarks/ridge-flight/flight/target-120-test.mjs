import test from 'node:test'
import assert from 'node:assert/strict'
import {register} from 'node:module'
import {flightProfile,budgetStats,check120,frameBudgetMs} from './target-120.mjs'
import {cadence,createFlightPerformance} from './performance.mjs'

test('120 profile enables independent scene optimizations and respects the comparison switches',()=>{
  const get=(q,fft=true,mode)=>flightProfile(new URLSearchParams(q),fft,mode)
  assert.deepEqual(get(''),{performance120:false,cloudSDF:false,crownSDF:false,packedCrowns:false,sharedSea:false,tileReuse:false,headroom:false,matter:null,hz:60})
  assert.deepEqual(get('profile=120'),{performance120:true,cloudSDF:true,crownSDF:true,packedCrowns:true,sharedSea:true,tileReuse:true,headroom:true,matter:'adaptive',hz:120})
  assert.deepEqual(get('benchhz=120'),{...get(''),hz:120})
  assert.deepEqual(get('profile=120&cloudsdf=0&crownsdf=0&crownpack=0&tilereuse=0&seavis=0&renderopt=0&matter=full&benchhz=60'),
    {...get(''),performance120:true,matter:'full'})
  assert.equal(get('profile=120',false).sharedSea,false)
  assert.equal(get('profile=120&matter=0').matter,null)
  assert.deepEqual(get('profile=120',true,false),get(''))
  assert.equal(get('cloudsdf=1').cloudSDF,true)
})

test('budget distinguishes isolated jitter and long gaps, and declines incomplete evidence',()=>{
  const raw=[frameBudgetMs,8.334,9,8,12.5,7,7]
  assert.deepEqual(budgetStats(raw),{max:12.5,overBudget:3,gaps:1,longestOverBudget:2})
  assert.equal(cadence(raw).longestOverBudget,2)
  const report={
    timing:{hardware:true,fullWorkload:true,submissionCadenceAvailable:true,gpuFrameTotalsComplete:true},
    route:{hz:120,expected:10800},
    summary:{accepted:10800,skipped:0,rejected:0,submitted:cadence(Array(10799).fill(8)),cpu:[],
      frameWall:cadence(Array(10800).fill(6)),gpu:{passes:[],frame:cadence(Array(10800).fill(7))}}
  }
  assert.equal(check120(report).verdict,'within budget')
  for(const key of Object.keys(report.timing)){
    assert.equal(check120({...report,timing:{...report.timing,[key]:false}}).verdict,'incomplete')
  }
  assert.equal(check120({...report,functionality:{passed:false}}).verdict,'incomplete')
  assert.equal(check120({...report,route:{...report.route,hz:60}}).verdict,'incomplete')
  report.summary.submitted=cadence([16,...Array(10798).fill(7)])
  assert.ok(report.summary.submitted.fps>120)
  assert.equal(check120(report).verdict,'over budget')
  report.summary.submitted=cadence(Array(10799).fill(8))
  report.summary.gpu.frame=cadence([9,...Array(10799).fill(5)])
  assert.equal(check120(report).verdict,'over budget')
  report.summary.gpu.frame=cadence(Array(10800).fill(5))
  report.summary.rejected=1
  report.summary.frameWall=cadence(Array(10801).fill(6))
  assert.equal(check120(report).verdict,'over budget')
})

test('HUD limits per-phase detail without truncating aggregate timings or exported data',()=>{
  let now=0
  const perf=createFlightPerformance({now:()=>++now})
  const gpu={open(){},phase(){},end(){return {passes:[{name:'rays',status:'valid',nanos:1200000}],submissions:[]}}}
  perf.enable(true,0)
  for(let i=0;i<144;i++){
    const sample=perf.start(8*i,i,'resident',gpu)
    sample.span('pilot',()=>{})
    sample.finish({submitAt:8*i})
  }
  const hud=perf.snapshot(null,undefined,120),exported=perf.export(null).summary
  assert.deepEqual(hud.submitted,exported.submitted)
  assert.deepEqual(hud.gpu.frame,exported.gpu.frame)
  for(const [s,count] of [[hud,120],[exported,144]]){
    assert.equal(s.cpu[0].count,count)
    assert.equal(s.gpu.passes[0].count,count)
    assert.equal(s.gpu.passes[0].share,1)
    assert.equal(s.gpu.complete,144)
  }
})

test('FFT heights are packed once per submitted ocean state while every camera is classified',async()=>{
  register('../graph/wgsl-loader.mjs',import.meta.url)
  const {createSeaVisibility}=await import('../showcase/weather.mjs')
  globalThis.GPUBufferUsage={STORAGE:1,COPY_DST:2}
  globalThis.GPUTextureUsage={STORAGE_BINDING:1,TEXTURE_BINDING:2}
  const device={
    createShaderModule:()=>({getCompilationInfo:async()=>({messages:[]})}),
    createComputePipelineAsync:async d=>({getBindGroupLayout:()=>({}),name:d.compute.entryPoint}),
    createBuffer:d=>({...d,destroy(){}}),createTexture:()=>({createView:()=>({}),destroy(){}}),createBindGroup:x=>x
  }
  const ocean={surface:{size:6*65536*16}}
  for(const reuse of [false,true]){
    const sea=await createSeaVisibility({device,ocean},{width:1920,height:1080},{cameraBuffer:{}},{},reuse)
    const record=(tick,submitted,pack)=>{
      const trace=[]
      ocean.surfaceTick=tick
      sea.encode({clearBuffer(){trace.push('clear')},beginComputePass(){return {
        setPipeline:p=>trace.push(p.name),setBindGroup(){},dispatchWorkgroups(){},end(){}}}})
      assert.deepEqual(trace,pack||!reuse?['clear','packWaves','classifySea']:['classifySea'])
      if(submitted)sea.submitted()
    }
    record(0,false,true);record(0,true,true);record(0,true,false)
    record(1,true,true);record(1,true,false)
    record(5,true,true);record(undefined,true,true);record(undefined,true,true)
    sea.dispose()
  }
})
