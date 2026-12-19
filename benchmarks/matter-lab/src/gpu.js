// Persistent WebGPU resources. Only the 256-byte view/lighting packet changes
// during ordinary orbit. Film uploads never touch the mineral field.
async function makeGPU(device,core,format,code){
 const shader=device.createShaderModule({label:'Matter Lab • optical model',code});
 const present=device.createShaderModule({code:`
 @group(0) @binding(0) var<uniform> packet:array<vec4f,16>;
 @group(0) @binding(1) var<storage,read> image:array<u32>;
 @vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
   return vec4f(f32(i&1u)*4.0-1.0,f32(i>>1u)*4.0-1.0,0.0,1.0);
 }
 @fragment fn fs(@builtin(position) pos:vec4f)->@location(0) vec4f{
   return unpack4x8unorm(image[u32(pos.x)+u32(pos.y)*u32(packet[3].x)]);
 }`});
 const N=98304*16;
 const sizes=[256,baseBytes,filmBytes,N*3,N,N,N,4194304*4,N*5+6528*16];
 const buffers=sizes.map((size,i)=>device.createBuffer({size,usage:GPUBufferUsage.COPY_DST|(i?GPUBufferUsage.STORAGE:GPUBufferUsage.UNIFORM)}));
 const layout=device.createBindGroupLayout({entries:buffers.map((b,binding)=>({binding,visibility:GPUShaderStage.COMPUTE,buffer:{type:binding===0?'uniform':binding<3?'read-only-storage':'storage'}}))});
 const bg=device.createBindGroup({layout,entries:buffers.map((buffer,binding)=>({binding,resource:{buffer}}))});
 const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[layout]});
 const pipes=await Promise.all(['materialPass','lightingPass','bounceOne','bounceTwo','quarterPass','widePass','rasterPass'].map(entryPoint=>
   device.createComputePipelineAsync({label:entryPoint,layout:pipelineLayout,compute:{module:shader,entryPoint}})));
 const final=await device.createRenderPipelineAsync({layout:'auto',vertex:{module:present,entryPoint:'vs'},fragment:{module:present,entryPoint:'fs',targets:[{format}]}});
 const frameGroup=device.createBindGroup({layout:final.getBindGroupLayout(0),entries:[buffers[0],buffers[7]].map((buffer,binding)=>({binding,resource:{buffer}}))});
 const ring=createStagingRing(device,filmBytes),timer=gpuTimer(device);
 const refresh=cachedGraph();
 let revision=-1,serial=-1,pending=0;
 const stats={bytes:0,passes:0,update:0,get ms(){return timer?.ms}};
 function draw(view,w,h){
   const update=refresh(core),queue=device.queue;
   const enc=device.createCommandEncoder();
   let bytes=256;
   if(revision!==core.revision){
     queue.writeBuffer(buffers[1],0,core.heap,core.body,baseBytes);
     revision=core.revision;bytes+=baseBytes;
   }
   if(core.packet[15]&&serial!==core.filmSerial){
     ring.stage(buffers[2],core.heap,core.waterAddr);
     serial=core.filmSerial;bytes+=filmBytes;
   }
   ring.encodeCopy(enc);
   queue.writeBuffer(buffers[0],0,core.heap,core.cmd,256);
   const pass=enc.beginComputePass(timer?{timestampWrites:{querySet:timer.qs,beginningOfPassWriteIndex:0}}:{});
   pass.setBindGroup(0,bg);
   const start=update===2?0:update===1?1:6;
   for(let j=start;j<6;j++){pass.setPipeline(pipes[j]);pass.dispatchWorkgroups(j===5?3:j===4?48:768)}
   pass.setPipeline(pipes[6]);pass.dispatchWorkgroups(Math.ceil(w/8),Math.ceil(h/8));pass.end();
   const desc={colorAttachments:[{view,loadOp:'clear',clearValue:[0,0,0,1],storeOp:'store'}]};
   if(timer)desc.timestampWrites={querySet:timer.qs,endOfPassWriteIndex:1};
   const rp=enc.beginRenderPass(desc);rp.setPipeline(final);rp.setBindGroup(0,frameGroup);rp.draw(3);rp.end();
   const rb=timer?.resolve(enc);
   queue.submit([enc.finish()]);ring.reclaim();timer?.collect(rb);
   pending++;
   queue.onSubmittedWorkDone().then(()=>pending--,()=>pending--);
   stats.bytes=bytes;stats.passes=8-start;stats.update=update;
   return stats;
 }
 return {draw,stats,busy(){return pending>=2},dispose(){ring.dispose();timer?.dispose();buffers.forEach(b=>b.destroy())}}
}
