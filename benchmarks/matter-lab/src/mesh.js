function makeMesh(core,model){
 const {particles,faces,form,dims}=model,[W,H,D]=dims,n=particles.length;
 const buffer=new Float32Array(core.heap,core.wasm.vertices_ptr(),370000*8);
 const camera=new Float32Array(core.heap,core.wasm.eye_ptr(),32);
 const poses=core.poses;
 let count=0;
 const unit=([x,y,z])=>{let u=Math.hypot(x,y,z)||1;return [x/u,y/u,z/u]};
 function face(id,poly,normal,facet,origin){
   const point=p=>{
     buffer[count++]=p[0]-origin[0];buffer[count++]=p[1]-origin[1];buffer[count++]=p[2]-origin[2];buffer[count++]=id;
     buffer[count++]=normal[0];buffer[count++]=normal[1];buffer[count++]=normal[2];buffer[count++]=facet
   };
   for(let i=2;i<poly.length;i++){point(poly[0]);point(poly[i-1]);point(poly[i])}
 }
 for(const f of faces)face(f.id,f.verts,f.normal,f.j>=0?f.link:f.j===-7?-2:-1,particles[f.id].pos);
 const fixtures=[];
 const ground=-H*.5-(form===0?W*.285:0);
 function box(x,y,z,sx,sy,sz,moving=false,mark=false){
   const id=n+fixtures.length,center=[x,y,z];fixtures.push({y,moving});
   poses.set([x,y,z,1,0,0,0,1,0,0,0,0,x,y,z,.5],16*id);
   const r=Math.min(.18,sy*.19,sx*.1,sz*.1);
   const layer=(b,height)=>{
     let l=sx*.5-b,d=sz*.5-b,a=r*.8;
     return [[-l+a,d],[l-a,d],[l,d-a],[l,-d+a],[l-a,-d],[-l+a,-d],[-l,-d+a],[-l,d-a]].map(([u,v])=>[x+u,y+height,z+v])
   };
   const layers=[layer(r,-sy*.5),layer(0,-sy*.5+r),layer(0,sy*.5-r),layer(r,sy*.5)];
   function emit(a){
     const u=a[1].map((x,k)=>x-a[0][k]),v=a[2].map((x,k)=>x-a[0][k]);
     const norm=unit([u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]);
     face(id,a,norm,mark?-4:-3,center)
   }
   emit(layers[0].slice().reverse());emit(layers[3]);
   for(let i=0;i<3;i++)for(let j=0;j<8;j++){
     const a=layers[i],b=layers[i+1],k=(j+1)%8;emit([a[j],a[k],b[k],b[j]])
   }
 }
 if(form===0){
   const h=-H/2-ground;
   for(let d of [-1,1]){
     box(.386*W*d,ground+h/2,0,.10*W,h,D*1.34);
     box(.386*W*d,ground+.5,0,.16*W,1,D*1.65);
     box(.386*W*d,-H/2-.68,D*.677,.076*W,.068,.05,false,true)
   }
   box(0,H*.5+.79,0,.122*W,1.58,D*1.37,true);
   box(0,H*.5+2.87,0,.085*W,2.6,D*.79,true);
   box(0,H*.5+.81,D*.69,.1*W,.081,.067,true,true)
 }else if(form!==3){
   let w=form===1?W*1.22:W*2.23,d=form===1?D*1.22:D*2.23;
   box(0,-H*.5-.66,0,w,1.32,d);
   box(0,H*.5+.66,0,w,1.32,d,true);
   box(0,H*.5+1.83,0,.62*w,1.05,d*.62,true);
   for(let s of [-1,1])box(.398*w*s,H*.5+.7,d*.5+.02,.12*w,.074,.074,true,true)
 }
 if(count>buffer.length)throw Error('Exceeded triangle buffer');
 core.wasm.noise_init((model.seed*27919+123439)>>>0);
 function reset(){
   return {yaw:[-.42,.56,.59,.62][form],tilt:[.39,.41,.20,.57][form],dx:0,dy:0,zoom:1,mode:0,section:0,hide:0,light:-.81}
 }
 function setup(cam,w,h,travel){
   let c=Math.cos(cam.yaw),s=Math.sin(cam.yaw),e=Math.sin(cam.tilt),f=Math.cos(cam.tilt);
   const v=[s*f,e,c*f],l=unit([Math.sin(cam.light),1.24,Math.cos(cam.light)]);
   const frameHeight=[W*.68,H*2.06,H*1.56,H*2.70][form];
   const frameWidth=[W*1.23,W*1.96,W*3.7,W*1.92][form];
   const scale=cam.zoom*Math.min(w/frameWidth,h/frameHeight);
   const half=unit(v.map((a,i)=>a+l[i])),cy=h*(form===0?.40:.50);
   camera.set([c,0,-s,scale,-s*e,f,-c*e,ground-(form===0||form===3?0:1.33),...v,100/Math.max(W,H),w,h,w*(.5+cam.dx),cy+h*cam.dy,cam.mode,model.material,cam.section,cam.hide,...l,0,...half,0]);
   fixtures.forEach((p,i)=>poses[(n+i)*16+1]=p.y-(p.moving?travel:0));
   core.wasm.shadow()
 }
 return {reset,setup,buffer:buffer.subarray(0,count),camera,n,poseBytes:64*(n+fixtures.length),count:count/8}
}
async function meshGPU(device,format,code,core){
 const shader=device.createShaderModule({code});
 const usage=GPUBufferUsage;
 const sizes=[128,2048*64,262144*4,65536*4];
 const storage=sizes.map((size,i)=>device.createBuffer({size,usage:usage.COPY_DST|(i?usage.STORAGE:usage.UNIFORM)}));
 const layout=device.createBindGroupLayout({entries:storage.map((b,binding)=>({binding,visibility:GPUShaderStage.VERTEX|GPUShaderStage.FRAGMENT,buffer:{type:binding?'read-only-storage':'uniform'}}))});
 const bind=device.createBindGroup({layout,entries:storage.map((buffer,binding)=>({binding,resource:{buffer}}))});
 const pipelineLayout=device.createPipelineLayout({bindGroupLayouts:[layout]});
 const pipelines=await Promise.all([0,1].map(mesh=>device.createRenderPipelineAsync({layout:pipelineLayout,
  vertex:{module:shader,entryPoint:mesh?'mesh':'quad',buffers:mesh?[{arrayStride:32,attributes:[{shaderLocation:0,format:'float32x4',offset:0},{shaderLocation:1,format:'float32x4',offset:16}]}]:[]},
  fragment:{module:shader,entryPoint:mesh?'solid':'floorFrag',targets:[{format}]},
  primitive:{topology:'triangle-list',cullMode:mesh?'back':'none'},depthStencil:{format:'depth24plus',depthCompare:'less',depthWriteEnabled:!!mesh},multisample:{count:4}
 })));
 const timer=gpuTimer(device);
 let model=null,vertex=null,depth=null,color=null,ring=null,pending=0,version=-1;
 function draw(view,w,h,geo,revision){
   const q=device.queue,wasm=core.wasm,enc=device.createCommandEncoder();
   if(model!==geo){
     model=geo;vertex?.destroy();ring?.dispose();
     vertex=device.createBuffer({size:geo.buffer.byteLength,usage:usage.VERTEX|usage.COPY_DST});q.writeBuffer(vertex,0,geo.buffer);
     q.writeBuffer(storage[2],0,core.heap,wasm.field_ptr(),sizes[2]);
     ring=createStagingRing(device,geo.poseBytes);version=-1
   }
   if(version!==revision){
     ring.stage(storage[1],core.heap,wasm.poses());ring.encodeCopy(enc);version=revision
   }
   if(!color||color.width!==w||color.height!==h){
     color?.destroy();depth?.destroy();
     const tex=f=>device.createTexture({size:[w,h],format:f,sampleCount:4,usage:GPUTextureUsage.RENDER_ATTACHMENT});
     color=tex(format);depth=tex('depth24plus')
   }
   q.writeBuffer(storage[0],0,geo.camera);
   q.writeBuffer(storage[3],0,core.heap,wasm.shadow_ptr(),sizes[3]);
   const d={colorAttachments:[{view:color.createView(),resolveTarget:view,loadOp:'clear',storeOp:'discard',clearValue:[0,0,0,1]}],
    depthStencilAttachment:{view:depth.createView(),depthLoadOp:'clear',depthStoreOp:'discard',depthClearValue:1}};
   if(timer)d.timestampWrites={querySet:timer.qs,beginningOfPassWriteIndex:0,endOfPassWriteIndex:1};
   const pass=enc.beginRenderPass(d);pass.setBindGroup(0,bind);pass.setPipeline(pipelines[0]);pass.draw(3);
   pass.setPipeline(pipelines[1]);pass.setVertexBuffer(0,vertex);pass.draw(geo.count);pass.end();
   let rb=timer?.resolve(enc);q.submit([enc.finish()]);ring.reclaim();timer?.collect(rb);
   pending++;q.onSubmittedWorkDone().then(()=>pending--,()=>pending--)
 }
 return {draw,busy:()=>pending>=2,get ms(){return timer?.ms},dispose(){timer?.dispose();ring?.dispose();vertex?.destroy();depth?.destroy();color?.destroy();storage.forEach(b=>b.destroy())}}
}
