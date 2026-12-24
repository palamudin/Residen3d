// node qa/swell.cjs [--gpu]. Optional GPU check needs the 'webgpu' package.
// Follow the second incoming group across the join into the real solver.
// Sample the WGSL bay height separately from the superimposed wind chop.
'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')
const boot=Function(read('solver.js')+';return {w,advanceTo,roll,GATE,DX,NZ,shore}')
const {w,advanceTo,roll,GATE,DX,NZ,shore}=boot()
const j=20
const quiet=shore({...w.opt,first:0,power:0,foam:false})
for(let i=0;i<1300;i++)quiet.step()
assert(Math.max(...quiet.q.map(Math.abs))<1e-10,'an independent beach pulse survived')
w.opt.first=w.opt.power=.91
const phases=[],records=[],size=104*NZ
const inner=[-4.8,-4.4,-3.4,-2.5,-1.8]
for(let tick=500;tick<=1780;tick+=5){
 advanceTo(tick)
 const chart=w.swell.publish(w.t)
 for(let i=0;i<NZ;i++){
  assert.equal(chart[4*NZ+i],Math.fround(w.opt.first*w.swell.read(w.t,i)))
  // In an unchanging sea the same phase must cross the inlet precisely
  // one second after being visible ten chart columns offshore.
  if(phases.length>=40)assert(Math.abs(chart[4*NZ+i]-phases.at(-40)[14*NZ+i])<1e-6)
 }
 phases.push(chart.slice())
 const cells=inner.map(x=>j*w.stride+1+Math.round((x-GATE)/DX))
 records.push({t:w.t,y:cells.map(i=>w.h[i]+w.bed[i]),eta:chart[4*NZ+j]})
}
function peak(height,lo,hi){
 let best=-Infinity,at=-1
 for(const [i,r] of records.entries())if(r.t>=lo&&r.t<=hi){
   const value=height(r,i)
   if(value>best){best=value;at=r.t}
 }
 assert(best>.08,'missing incident crest at '+lo)
 return +at.toFixed(3)
}
const gate=peak(r=>r.eta,5.5,7.5)
const local=inner.map((u,i)=>peak(r=>r.y[i],6.16,8.09))
assert(Math.abs(local[0]-gate)<.15)
assert(local.every((t,i)=>!i||t>local[i-1]),'inshore arrival order')
const hit=roll.lanes[j].contact1
assert(hit>local.at(-1))
console.log({gate,inner,local,hit,noIndependentPulse:true,oneSecondTransport:true})
async function validateBay(){
 const {create,globals}=require('webgpu')
 const backend=process.env.DAWN_BACKEND
 const gpu=create(backend?['backend='+backend]:[])
 const adapter=await gpu.requestAdapter(backend==='opengl'?{featureLevel:'compatibility'}:{})
 assert(adapter,'WebGPU adapter required for --gpu')
 const d=await adapter.requestDevice(),B=globals.GPUBufferUsage
 try{
  // Offset the input by one chart per invocation to check all 257
  // publications with one compute pass. Otherwise use the production WGSL.
  const code='var<private> startIndex:u32;\n'+read('offshore.wgsl').split('// Material coordinates')[0]
    .replaceAll('incomingHeight[o+', 'incomingHeight[startIndex+o+')+`
@group(0) @binding(1) var<storage,read_write> result:array<f32>;
@compute @workgroup_size(32)
fn probe(@builtin(global_invocation_id) id:vec3u){
 if(id.x>=${phases.length}u){return;}
 startIndex=id.x*4160u;
 let gauges=array<f32,5>(-16.,-12.,-9.,-6.,-4.8);
 for(var i=0u;i<5u;i++){
   result[5u*id.x+i]=baySwell(vec2f(0.,gauges[i]),.38+.085*max(0.,-gauges[i]-4.8));
 }
}`
  const module=d.createShaderModule({code})
  const pipe=await d.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'probe'}})
  const n=phases.length,atlas=new Float32Array(n*size)
  phases.forEach((a,i)=>atlas.set(a,i*size))
  const buf=(size,usage)=>d.createBuffer({size,usage})
  const arg=buf(atlas.byteLength,B.STORAGE|B.COPY_DST),bytes=n*5*4
  const result=buf(bytes,B.STORAGE|B.COPY_SRC),copy=buf(bytes,B.COPY_DST|B.MAP_READ)
  d.queue.writeBuffer(arg,0,atlas)
  const group=d.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[
    {binding:41,resource:{buffer:arg}},{binding:1,resource:{buffer:result}}]})
  const enc=d.createCommandEncoder(),pass=enc.beginComputePass()
  pass.setPipeline(pipe);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(n/32));pass.end()
  enc.copyBufferToBuffer(result,0,copy,0,bytes);d.queue.submit([enc.finish()])
  await copy.mapAsync(globals.GPUMapMode.READ)
  const data=new Float32Array(copy.getMappedRange())
  const outer=[-16,-12,-9,-6,-4.8]
  const times=outer.map((x,k)=>peak((r,i)=>data[5*i+k],2.5,7.45))
  const mismatch=Math.max(...records.map((r,i)=>Math.abs(data[5*i+4]-r.eta)))
  assert(mismatch<1e-5)
  assert(times.every((t,i)=>!i||t>times[i-1]))
  assert.equal(times.at(-1),gate)
  console.log({outer,times,mismatch})
  copy.unmap()
 }finally{d.destroy()}
}
if(process.argv.includes('--gpu'))validateBay().catch(e=>{console.error(e);process.exitCode=1})
