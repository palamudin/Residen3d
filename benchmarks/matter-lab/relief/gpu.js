async function renderer(canvas,core){
 if(!navigator.gpu)throw Error("WebGPU is unavailable. Open this file in a current desktop Chrome, Edge or Brave with graphics acceleration enabled.");
 const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
 if(!adapter)throw Error("WebGPU could not find a GPU adapter. Check graphics acceleration and browser settings.");
 const timed=adapter.features.has('timestamp-query');
 const device=await adapter.requestDevice({requiredFeatures:timed?['timestamp-query']:[]});
 device.onuncapturederror=e=>fail(e.error);
 device.lost.then(e=>fail(Error('Graphics device lost. Reload to reconnect. '+e.message)));
 const q=device.queue,ctx=canvas.getContext('webgpu'),format=navigator.gpu.getPreferredCanvasFormat();
 ctx.configure({device,format,alphaMode:'opaque'});
 const U=GPUBufferUsage,buf=(size,usage)=>device.createBuffer({size,usage});
 const buffers=[256,core.field.byteLength,core.atlas.byteLength,192*192*4,192*192*16,24*24*4].map((bytes,i)=>buf(bytes,U.COPY_DST|(i?U.STORAGE:U.UNIFORM)));
 const layout=device.createBindGroupLayout({entries:buffers.map((_,binding)=>({binding,visibility:3,buffer:{type:binding?'read-only-storage':'uniform'}}))});
 const group=(layout,ids)=>device.createBindGroup({layout,entries:ids.map((id,binding)=>({binding,resource:{buffer:buffers[id]}}))});
 const shared=group(layout,[0,1,2,3,4,5]);
 const pl=device.createPipelineLayout({bindGroupLayouts:[layout]});
 async function compile(id){
  let m=device.createShaderModule({code:document.getElementById(id).textContent,label:id});
  let errors=(await m.getCompilationInfo()).messages.filter(x=>x.type==='error');
  if(errors.length)throw Error(errors.map(x=>id+' '+x.lineNum+' '+x.message).join('\n'));
  return m
 }
 const [module,cacher]=await Promise.all(['render','cache'].map(compile));
 const make=(vertex,fragment)=>device.createRenderPipelineAsync({layout:pl,vertex:{module,entryPoint:vertex},
 fragment:{module,entryPoint:fragment,targets:[{format}]},primitive:{topology:'triangle-list'},
 depthStencil:{format:'depth32float',depthCompare:fragment==='trace'?'always':'less',depthWriteEnabled:fragment!=='background'}});
 const [ray,strip,ref,bg,fit]=await Promise.all([make('fullscreen','trace'),make('bar','stripe'),make('reference','dense'),make('fullscreen','background'),device.createComputePipelineAsync({layout:'auto',compute:{module:cacher,entryPoint:'refit'}})]);
 const cacheGroup=group(fit.getBindGroupLayout(0),[1,4,5]);
 let depth,idx,n=0,steps=0,transferred=0;
 function mesh(){
  const data=new Uint16Array(6*191*(191+4));
  for(let j=0;j<195;j++)for(let i=0;i<191;i++){
   let a=(j>=191?36864+(j-191)*384:j*192)+i;
   data[n++]=a;data[n++]=a+192;data[n++]=a+1;data[n++]=a+1;data[n++]=a+192;data[n++]=a+193;
  }
  idx=buf(data.byteLength,U.COPY_DST|U.INDEX);q.writeBuffer(idx,0,data)
 }
 const qs=timed?device.createQuerySet({type:'timestamp',count:2}):null;
 const resolve=timed?buf(256,U.QUERY_RESOLVE|U.COPY_SRC):null;
 const read=timed?buf(16,U.COPY_DST|U.MAP_READ):null;
 function draw({newAtlas=false,changed=false,relight=false,dense=false,probe=false,measure=false}={}){
  const cmd=device.createCommandEncoder();
  transferred=0;
  const put=(i,src)=>{q.writeBuffer(buffers[i],0,src);transferred+=src.byteLength};
  put(0,core.cam);
  if(newAtlas)put(2,core.atlas);
  if(changed||relight)put(3,new Float32Array(core.heap,core.w.shadowMap(),192*192));
  if(changed){
   put(1,core.field);
   const cp=cmd.beginComputePass();cp.setPipeline(fit);cp.setBindGroup(0,cacheGroup);cp.dispatchWorkgroups(24,24);cp.end();steps++;
  }
  if(!depth||depth.width!==canvas.width||depth.height!==canvas.height){
   depth?.destroy();depth=device.createTexture({size:[canvas.width,canvas.height],format:'depth32float',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC})
  }
  const desc={colorAttachments:[{view:ctx.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}],
    depthStencilAttachment:{view:depth.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'store'}};
  if(measure&&timed)desc.timestampWrites={querySet:qs,beginningOfPassWriteIndex:0,endOfPassWriteIndex:1};
  const pass=cmd.beginRenderPass(desc);pass.setBindGroup(0,shared);
  if(dense){
   if(!idx)mesh();
   pass.setPipeline(ref);pass.setIndexBuffer(idx,'uint16');pass.drawIndexed(n);
   pass.setPipeline(bg);pass.draw(3);
  }else{pass.setPipeline(ray);pass.draw(3)}
  if(probe){pass.setPipeline(strip);pass.draw(6)}
  pass.end();
  if(measure&&timed){cmd.resolveQuerySet(qs,0,2,resolve,0);cmd.copyBufferToBuffer(resolve,0,read,0,16)}
  q.submit([cmd.finish()]);
 }
 async function sample(dense){
  const start=performance.now();draw({dense,measure:true});
  if(!timed){await q.onSubmittedWorkDone();return performance.now()-start}
  await read.mapAsync(GPUMapMode.READ);
  const t=new BigUint64Array(read.getMappedRange());
  const dt=Number(t[1]-t[0])*1e-6;read.unmap();return dt
 }
 return {draw,sample,timed,device,get depth(){return depth},get transferred(){return transferred},get steps(){return steps}}
}
