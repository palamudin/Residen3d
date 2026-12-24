// node qa/whitecaps.cjs · 24 m material crop at production 12.5 cm spacing.
// Verify rising source, independent drainage and shut-off without drawing a scene.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {create,globals}=require('webgpu')
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8')
const makeSpectrum=Function(read('spectrum.js')+'\nreturn makeSpectrum')()
const N=192
const shader=`
struct Weather { eye: vec4f, met: vec4f, surf:vec4f }
struct SkyV { @builtin(position) clip:vec4f }
@group(0) @binding(0) var<uniform> C: Weather;
@group(0) @binding(2) var sm:sampler;
@group(0) @binding(7) var clampSam:sampler;
@vertex fn vs(@builtin(vertex_index) i:u32)->SkyV{
 return SkyV(vec4f(f32(i%2u)*4.-1.,f32(i/2u)*4.-1.,0.,1.));
}
${read('chop.wgsl')}
${read('offshore.wgsl').split('fn surfaceCap')[0].replace('const capOrigin=vec2f(-48.,-88.);','const capOrigin=vec2f(-8.,-34.);').replace('const capSpan=96.;','const capSpan=24.;')}
`
async function run(){
 Object.assign(globalThis,globals)
 const backend=process.env.DAWN_BACKEND
 const gpu=create(backend?['backend='+backend]:[])
 const adapter=await gpu.requestAdapter(backend==='opengl'?{featureLevel:'compatibility'}:{})
 const d=await adapter.requestDevice(),B=GPUBufferUsage,T=GPUTextureUsage
 d.addEventListener('uncapturederror',event=>{throw Error(event.error.message)})
 const fft=await makeSpectrum(d),module=d.createShaderModule({code:shader})
 const buffer=(size,usage)=>d.createBuffer({size,usage})
 const params=buffer(48,B.UNIFORM|B.COPY_DST),delta=buffer(16,B.UNIFORM|B.COPY_DST)
 const readback=buffer(N*N*8,B.MAP_READ|B.COPY_DST)
 const sampler=d.createSampler({addressModeU:'repeat',addressModeV:'repeat',magFilter:'linear',minFilter:'linear'})
 const clamp=d.createSampler({magFilter:'linear',minFilter:'linear'})
 const texture=()=>d.createTexture({size:[N,N],format:'rgba16float',usage:T.TEXTURE_BINDING|T.COPY_SRC|T.COPY_DST|T.RENDER_ATTACHMENT})
 const orbits=texture(),history=texture(),result=texture()
 const resources={0:{buffer:params},2:sampler,7:clamp,23:fft.view,38:history.createView(),39:orbits.createView(),40:{buffer:delta}}
 const make=async (entryPoint,ids,target)=>{
   const pipeline=await d.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'vs'},fragment:{module,entryPoint,targets:[{format:'rgba16float'}]}})
   const group=d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:ids.map(binding=>({binding,resource:resources[binding]}))})
   return enc=>{
      const pass=enc.beginRenderPass({colorAttachments:[{view:target.createView(),loadOp:'clear',clearValue:[0,0,0,0],storeOp:'store'}]})
      pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(3);pass.end()
   }
 }
 const op=await make('orbitMap',[0,2,23],orbits),step=await make('capStep',[0,7,38,39,40],result)
 const hz=+process.env.HZ||60, fourSeconds=[]
 assert(Number.isInteger(hz)&&hz>0)
 for(const wind of [1.1,6.8,13])for(let k=0;k<=hz*5;k++){
   const t=2.75+k/hz

   d.queue.writeBuffer(params,0,new Float32Array([0,0,0,t,0,wind,0,0,0,0,3.5,0]))
   d.queue.writeBuffer(delta,0,new Float32Array([k?1/hz:.15,k?0:1,+(k<=hz*4),0]))
   const enc=d.createCommandEncoder()
   fft.update(enc,t,wind)
   op(enc);step(enc)
   enc.copyTextureToTexture({texture:result},{texture:history},[N,N])
   if(k%hz!==0){d.queue.submit([enc.finish()]);continue}
   enc.copyTextureToBuffer({texture:result},{buffer:readback,bytesPerRow:8*N,rowsPerImage:N},[N,N,1])
   d.queue.submit([enc.finish()]);await readback.mapAsync(GPUMapMode.READ)
   const a=new Float16Array(readback.getMappedRange())
   let red=0,green=0,big=0,small=0,total=0,max=0
   for(let x=12;x<N-12;x++)for(let y=12;y<N-12;y++){
    const i=4*(y*N+x),s=a[i]+a[i+1]
    red+=a[i];green+=a[i+1];max=Math.max(max,s)
    big+=+(s>.5);small+=+(s>.1);total++
   }
   const fresh=red/total,drained=green/total
   console.log(JSON.stringify({wind,t:k/hz,hz,fresh,drained,aboveHalf:big/total,aboveTenth:small/total,max}))
   assert(max<=1.001 && fresh>=0 && drained>=0)
   if(wind===1.1)assert.equal(fresh+drained,0)
   if(k===0)assert.equal(drained,0)
   if(k===4*hz)fourSeconds.push(fresh)
   if(k===5*hz&&wind>=6.8){
     assert(fresh<fourSeconds.at(-1)*.1,'Fresh foam persisted after source cut')
     assert(drained>fresh,'No residual film')
   }
   readback.unmap()
 }
 assert(fourSeconds[1]>0 && fourSeconds[2]>fourSeconds[1],'No wind response')
 d.destroy()
}
run().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
