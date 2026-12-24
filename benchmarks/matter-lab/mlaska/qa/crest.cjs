// Run "node qa/crest.cjs" with the webgpu package installed. Requires a
// rendering backend. DAWN_BACKEND=opengl selects the compatibility profile.
// Uniform-depth test of the continuous map, independent of camera and rasterization.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {create,globals}=require('webgpu')
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8')
const makeSpectrum=Function(read('spectrum.js')+'\nreturn makeSpectrum')()
const storm=process.argv.includes('--storm'),count=storm?32768:8192
const times=storm?[2.75,6.5,12.125,20,30,45]:[2.75,6.5,12.125]
const winds=storm?[20,17,15,13,6.8]:[3.3,6.8,9,13,20]
const shader=`
struct Weather { eye: vec4f, met: vec4f }
@group(0) @binding(0) var<uniform> C: Weather;
@group(0) @binding(2) var sm:sampler;
${read('chop.wgsl')}
${read('offshore.wgsl').split('fn detailedSea')[0]}
struct Pair { base: vec4f, detail: vec4f }
@group(0) @binding(1) var<storage,read_write> samples:array<Pair>;
@compute @workgroup_size(64)
fn probe(@builtin(global_invocation_id) id:vec3u){
 let u=fract(vec2f(.754877666,.569840291)*f32(id.x/5u));
 let shift=array<vec2f,5>(vec2f(0),vec2f(-1,0),vec2f(1,0),vec2f(0,-1),vec2f(0,1));
 let q=(u-.5)*vec2f(168.,106.)-vec2f(0.,60.)+.025*shift[id.x%5u];
 let d=crestOrbit(q,4.5,1.,1.);
 samples[id.x]=Pair(vec4f(swell(q,4.5),0.),d.yxzw);
}`
function stats(cards,offset){
 const jac=[],compression=[],slopes=[]
 let heights=0,squares=0
 for(const a of cards)for(let i=offset;i<a.length;i+=40){
   // Central 5 cm stencil. The horizontal map is q + D(q).
   const dx=k=>(a[i+16+k]-a[i+8+k])/.05,dz=k=>(a[i+32+k]-a[i+24+k])/.05
   const xx=1+dx(0),xz=dz(0),zx=dx(2),zz=1+dz(2)
   const J=xx*zz-xz*zx
   jac.push(J)
   compression.push(1-.5*(xx+zz-Math.hypot(xx-zz,xz+zx)))
   slopes.push(Math.hypot(zz*dx(1)-zx*dz(1),xx*dz(1)-xz*dx(1))/Math.abs(J))
   heights+=a[i+1];squares+=a[i+1]**2
 }
 const n=jac.length
 const quantile=(a,p)=>a.sort((a,b)=>a-b)[Math.floor(p*n)]
 assert([...jac,...compression,...slopes,heights,squares].every(Number.isFinite))
 return {height4sigma_m:4*Math.sqrt(squares/n-(heights/n)**2),
   areaP01:quantile(jac,.01),compressionP99:quantile(compression,.99),
   slopeP99:quantile(slopes,.99),minJ:jac[0],folds:jac.filter(x=>x<=0).length}
}
async function run(){
 Object.assign(globalThis,globals)
 const backend=process.env.DAWN_BACKEND
 const gpu=create(backend?['backend='+backend]:[])
 const adapter=await gpu.requestAdapter(backend==='opengl'?{featureLevel:'compatibility'}:{})
 assert(adapter,'No WebGPU adapter')
 const d=await adapter.requestDevice(),B=GPUBufferUsage
 d.addEventListener('uncapturederror',event=>{throw Error(event.error.message)})
 const fft=await makeSpectrum(d),module=d.createShaderModule({code:shader})
 const pipeline=await d.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'probe'}})
 const buffer=(size,usage)=>d.createBuffer({size,usage})
 const params=buffer(32,B.UNIFORM|B.COPY_DST),out=buffer(32*count*5,B.STORAGE|B.COPY_SRC)
 const readback=buffer(out.size,B.MAP_READ|B.COPY_DST)
 const sampler=d.createSampler({addressModeU:'repeat',addressModeV:'repeat',magFilter:'linear',minFilter:'linear'})
 const group=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
  {binding:0,resource:{buffer:params}},{binding:1,resource:{buffer:out}},
  {binding:2,resource:sampler},{binding:23,resource:fft.view}
 ]})
 for(const wind of winds){
  const cards=[]
  for(const t of times){
   d.queue.writeBuffer(params,0,new Float32Array([0,0,0,t,+storm,wind,0,0]))
   const encoder=d.createCommandEncoder()
   fft.update(encoder,t,wind)
   const pass=encoder.beginComputePass()
   pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(count*5/64);pass.end()
   encoder.copyBufferToBuffer(out,0,readback,0,out.size)
   d.queue.submit([encoder.finish()]);await readback.mapAsync(GPUMapMode.READ)
   cards.push(new Float32Array(readback.getMappedRange()).slice());readback.unmap()
  }
  const base=stats(cards,0),detail=stats(cards,4)
  console.log(JSON.stringify({wind,rain:+storm,samples:count*times.length,base,detail}))
  assert.equal(detail.folds,0,'Overturned samples in the close-range chart')
  assert(detail.slopeP99>base.slopeP99 && detail.compressionP99>base.compressionP99,
    'The close-range chart lost its short crests')
  assert(Math.abs(detail.height4sigma_m/base.height4sigma_m-1)<.1,
    'Short waves changed the long-wave height budget by over 10%')
 }
 d.destroy()
}
run().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
