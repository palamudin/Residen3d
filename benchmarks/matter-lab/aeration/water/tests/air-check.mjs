// Run node tests/air-check.mjs after building index.html. DAWN_NODE may point
// at webgpu/index.js. Use a numerical backend (DAWN_BACKEND defaults to vulkan).
// Fixed water and velocity fields isolate the two real GPU gas passes.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const read=path=>readFileSync(new URL(path,import.meta.url),'utf8')
const html=read('../index.html')
const W_SIM=html.match(/const W_SIM=\x60([\s\S]*?)\x60;/)[1]
const code=runInNewContext(read('../src/air.js')+'\nW_AIR',{W_SIM})
const {create,globals:{GPUBufferUsage:U,GPUMapMode}}=await import(process.env.DAWN_NODE||'webgpu')
const backend=process.env.DAWN_BACKEND||'vulkan'
assert.notEqual(backend,'null','These tests require numerical GPU execution')
const gpu=create(['backend='+backend])
const adapter=await gpu.requestAdapter()
assert(adapter,'No adapter for '+backend)
const device=await adapter.requestDevice()
const failures=[]
device.addEventListener('uncapturederror',e=>failures.push(e.error.message))
device.pushErrorScope('validation')

const nx=10,ny=16,nz=8,top=11,n=nx*ny*nz,bytes=n*16,FPM=1e7
const sec=Math.sqrt(.1*.008/9.81),ms=.008/sec,sigma=.0727*4/(998.2*ms*ms*.008)
const idx=(x,y,z)=>(x*ny+y)*nz+z
const buf=(size,usage=U.STORAGE|U.COPY_DST|U.COPY_SRC)=>device.createBuffer({size,usage})
const sim=buf(176,U.UNIFORM|U.COPY_DST),grid=buf(bytes),gas=buf(bytes)
const scratch=buf(bytes),bed=buf(nx*nz*4),budget=buf(bytes)
const out=buf(2*bytes,U.MAP_READ|U.COPY_DST)
const module=device.createShaderModule({code})
const errors=(await module.getCompilationInfo()).messages.filter(e=>e.type==='error')
assert.equal(errors.length,0,errors.map(e=>e.lineNum+': '+e.message).join('\n'))
async function kernel(entryPoint,bindings){
  const p=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint}})
  const entries=bindings.flatMap((buffer,binding)=>buffer?[{binding,resource:{buffer}}]:[])
  const group=device.createBindGroup({layout:p.getBindGroupLayout(0),entries})
  return pass=>{pass.setPipeline(p);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(n/64))}
}
const react=await kernel('react',[sim,grid,gas,scratch,bed,null,budget])
const transport=await kernel('transport',[sim,grid,gas,scratch])
const setupError=await device.popErrorScope()
if(setupError)throw Error(setupError.message)
device.pushErrorScope('validation')
const still=()=>[0,0,0],pool=(_,y)=>y<top ? .8 : y===top ? .45 : 0
const impact=x=>[x<5 ? .8 : -.8,0,0]
const sum=v=>v.reduce((a,b)=>a+b,0)
const close=(a,b,tol,what)=>assert(Math.abs(a-b)<=tol,what+' got '+a+' expected '+b)
const results={backend,adapter:adapter.info.description,grid:[nx,ny,nz],maxBudgetError:0}

// Flow inputs are m/s. Seed channels are fine, coarse, wet and dry gas
// volumes in units of one grid cell. The ledger accumulates across steps.
async function run(name,{flow=still,fill=pool,seed=[],at=[5,5,4],steps=1,dt=.1,
    half=.55,dryHalf=.24,entrain=1,slip=1,breakup=1,g=.1,ready=1}={}){
  const s=new Float32Array(44),G=new Int32Array(n*4),A=new Float32Array(n*4)
  s.set([nx,ny,nz,dt,g,0,4]);s[13]=FPM;s[22]=ready
  s.set([sigma,sec,ms,Math.LN2*sec/half],32);s.set([entrain,dryHalf,slip,breakup],40)
  A.set(seed,4*idx(...at))
  for(let x=0;x<nx;x++)for(let y=0;y<ny;y++)for(let z=0;z<nz;z++){
    const f=fill(x,y,z)
    if(f)G.set([...flow(x,y,z).map(v=>Math.round(v*FPM/ms)),Math.round(4*f*FPM)],4*idx(x,y,z))
  }
  const q=device.queue
  q.writeBuffer(sim,0,s);q.writeBuffer(grid,0,G);q.writeBuffer(gas,0,A)
  const cmd=device.createCommandEncoder()
  cmd.clearBuffer(budget)
  const pass=cmd.beginComputePass()
  for(let t=0;t<steps;t++){react(pass);transport(pass)}
  pass.end()
  cmd.copyBufferToBuffer(budget,0,out,bytes,bytes)
  cmd.copyBufferToBuffer(gas,0,out,0,bytes)
  q.submit([cmd.finish()])
  await out.mapAsync(GPUMapMode.READ)
  const a=new Float32Array(out.getMappedRange())
  const phase=[0,0,0,0],ledger=[0,0,0,0]
  let yMoment=0,zMoment=0
  for(let j=0;j<a.length;j++){
    const v=a[j]
    assert(Number.isFinite(v)&&v>=0,name+' invalid value '+v+' at '+j)
    if(j>=n*4){ledger[j%4]+=v;continue}
    phase[j%4]+=v
    yMoment+=v*(Math.floor(j/(4*nz))%ny)
    zMoment+=v*(Math.floor(j/4)%nz)
  }
  out.unmap()
  const total=sum(phase),[made,lost,surfaced,broken]=ledger
  const initial=sum(seed),expected=initial+made-lost
  close(total,expected,2e-5*(initial+made)+1e-8,name+' gas balance')
  results.maxBudgetError=Math.max(results.maxBudgetError,Math.abs(total-expected))
  return {total,phase,made,lost,surfaced,broken,y:total?yMoment/total:null,z:total?zMoment/total:null}
}

async function check(){
  results.zero=[]
  for(const [name,options] of Object.entries({
    rest:{steps:6},translation:{flow:()=>[1.5,-2,.8]},
    rigidRotation:{flow:(x,y)=>[-.2*(y-top),.2*(x-5),0]},
    weakStrain:{flow:x=>[.02*(5-x),0,0]},
    buried:{flow:(x,y)=>y<top-4?impact(x):still()},
    noBody:{flow:impact,fill:(_,y)=>y===top ? .45 : 0},
    zeroGravity:{flow:impact,g:0},settling:{flow:impact,ready:.9},
    disabled:{flow:impact,entrain:0}
  })){
    const r=await run(name,options)
    assert.equal(r.made,0,name+' generated gas')
    assert.equal(r.total,0,name+' retained gas')
    results.zero.push(name)
  }
  const hit=await run('convergence',{flow:impact})
  assert(hit.made>0&&hit.phase[2]>0,'Converging surface layers must entrain gas and create wet foam')
  const shifted=await run('boosted convergence',{flow:x=>[impact(x)[0]+1,.5,-.5]})
  close(shifted.made,hit.made,hit.made*1e-5,'Entrainment under a rigid velocity offset')
  const shear=await run('surface shear',{flow:(_,y)=>[y===top ? 1.5 : 0,0,0]})
  assert(shear.made>0,'Strong tangential strain must entrain gas')
  results.impact={generated:hit.made,wet:hit.phase[2],boosted:shifted.made,shear:shear.made}

  const fine=[.04,0,0,0],coarse=[0,.04,0,0]
  const stopped=await run('no slip',{seed:coarse,steps:16,slip:0})
  const small=await run('fine rise',{seed:fine,steps:16})
  const large=await run('coarse rise',{seed:coarse,steps:16})
  close(stopped.y,5,1e-5,'zero slip')
  assert(large.y>small.y&&small.y>stopped.y,'Coarse gas must rise faster than fine gas')
  results.riseCells={stopped:stopped.y-5,fine:small.y-5,coarse:large.y-5}
  const carried=await run('advection',{seed:fine,slip:0,flow:()=>[0,0,.6]})
  close(carried.z-4,.6*.1/ms,1e-6,'bulk transport')
  const seam=await run('periodic seam',{seed:fine,at:[5,5,nz-1],slip:0,flow:()=>[0,0,.6]})
  close(1-seam.z/(nz-1),carried.z-4,1e-6,'wrap from last to first Z layer')
  const jet=await run('fast jet',{seed:coarse,flow:()=>[9,10,-11],steps:4})
  assert(jet.y>5&&jet.z<4,'Limited transport must retain the direction of the jet')
  results.advectionCells=carried.z-4

  const steps=56,half=.05
  const duration={steps,dt:half/(steps*sec)},dry=[0,0,0,.04]
  const decay=await run('gas lifetime',{seed:fine,slip:0,half,...duration})
  const pop=await run('dry lifetime',{seed:dry,at:[5,top,4],dryHalf:half,...duration})
  close(decay.total,.02,2e-6,'Gas half-life')
  close(pop.phase[3],.02,2e-6,'Dry foam half-life')
  results.halfLifeFraction={bulk:decay.total/.04,dry:pop.phase[3]/.04}
  const strain={seed:coarse,slip:0,flow:impact,entrain:0}
  const control=await run('breakup off',{...strain,breakup:0})
  const split=await run('breakup on',strain)
  assert.equal(control.broken,0)
  assert(split.broken>0&&split.phase[0]>control.phase[0]&&split.phase[1]<control.phase[1],
    'Strain must convert coarse gas to fine gas')
  results.fragmented=split.broken
  const raft=await run('surfacing',{seed:coarse,at:[5,top,4],steps:8})
  assert(raft.surfaced>0&&raft.phase[2]>0&&raft.phase[3]>0,'Surface gas must form wet foam and drain')
  const folded=await run('submerged foam',{seed:dry})
  assert(folded.phase[0]>0&&folded.phase[3]<.04,'Buried dry foam must return to suspension')
  const vent=await run('lost carrier',{seed:coarse,at:[5,top+1,4]})
  assert.equal(vent.total,0)
  close(vent.lost,.04,1e-7,'Vented volume')
  results.surface={converted:raft.surfaced,wet:raft.phase[2],dry:raft.phase[3],
    resuspended:folded.phase[0],vented:vent.lost}
}

try{
  await check()
  const error=await device.popErrorScope()
  if(error)failures.push(error.message)
  assert.deepEqual(failures,[])
  console.log(JSON.stringify({...results,ok:true},null,2))
}finally{device.destroy()}
