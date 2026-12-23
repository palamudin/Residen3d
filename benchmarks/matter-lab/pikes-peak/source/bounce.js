// History is camera-local. Keep eye-relative transforms so millimetre-scale
// depth differences survive even several kilometres from the origin.
function bounceCamera(){
 const last=new Float32Array(48),packet=new Float32Array(16);
 let valid=false,phase=0,mode,section,lamp,cameraCut,transmission;
 function step(frame,cam){
  const dx=frame[32]-last[32],dy=frame[33]-last[33],dz=frame[34]-last[34];
  const dt=frame[35]-last[35];
  const facing=frame[36]*last[36]+frame[37]*last[37]+frame[38]*last[38];
  const next=cam.rear?8:cam.inspect?9:cam.mode;
  const hold=valid&&mode===next&&lamp===cam.light&&section===cam.section&&transmission===frame[155]&&
   cameraCut===frame[110]&&frame[47]===last[47]&&dx*dx+dy*dy+dz*dz<9&&
   facing>.96&&Math.abs(frame[39]-last[39])<.024&&dt>=0&&dt<.14;
  // Rows 0, 1 and 3 of last frame's perspective projection. The third
  // component of the transformed point is positive view-space depth.
  for(let i=0;i<3;i++){
   const r=i===2?3:i;
   const x=last[r],y=last[r+4],z=last[r+8];
   packet[4*i]=x;packet[4*i+1]=y;packet[4*i+2]=z;
   packet[4*i+3]=x*dx+y*dy+z*dz
  }
  phase=hold?(phase+1)&31:0;
  packet[12]=hold?.84*Math.max(0,1-Math.max(0,dt-.017)*8):0;
  packet[13]=((phase*13)&31)/32;
  packet[14]=Math.cos(phase*2.399963);
  packet[15]=Math.sin(phase*2.399963);
  last.set(frame.subarray(0,48));section=cam.section;lamp=cam.light;
  mode=next;cameraCut=frame[110];transmission=frame[155];valid=true;
  return packet
 }
 return {step,reset(){valid=false}}
}

// One sixteenth as many pixels as the scene. Two sets of bind groups
// allow the GPU to consume the history without a copy or CPU readback.
async function makeBounce(d,code,bindings){
 const shader=await d.createRenderPipelineAsync({
  label:'Indirect light and forest air',layout:'auto',
  vertex:{module:code,entryPoint:'fullscreen'},
  fragment:{module:code,entryPoint:'bounceFS',targets:[{format:'rgba16float'}]}
 });
 const camera=bounceCamera(),uniform=d.createBuffer({size:64,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
 const stages=[],textures=[],views=[],groups=[];
 const ids=[0,2,6,7,8,9,40,41];
 let w,h,index=0,mode=-1,shadow;
 function clear(){
  for(const t of textures)t.destroy();
  textures.length=views.length=groups.length=0;
  camera.reset();mode=-1;index=0;shadow=null
 }
 function resize(width,height,a,b){
  const x=Math.ceil(width/4),y=Math.ceil(height/4);
  if(w!==x||h!==y)clear();
  w=x;h=y;stages[0]=a;stages[1]=b;
  // Rebind on a new scene texture even for a one-pixel resize.
  mode=-1;camera.reset();shadow=null
 }
 function setup(active){
  if(!active){
   if(textures.length)clear();
   // Finish never reads history in Standard mode. Use a compatible
   // read-only resource that is already resident.
   bindings[40]=bindings[8];stages[0].link()
  }else{
   for(let i=0;i<2;i++){
    if(!textures[i]){
     const t=d.createTexture({label:'Diffuse history '+i,size:[w,h],format:'rgba16float',
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});
     textures[i]=t;views[i]=t.createView()
    }
    bindings[40]=views[i];stages[i].link()
   }
  }
  mode=active
 }
 function render(enc,frame,cam,timing){
  const active=frame[148]>.5;
  if(active!==mode)setup(active);
  if(!active)return stages[0];
  if(shadow!==bindings[6]){
   shadow=bindings[6];camera.reset();
   for(let i=0;i<2;i++){
    groups[i]=d.createBindGroup({layout:shader.getBindGroupLayout(0),
     entries:ids.map(binding=>({binding,resource:binding===41?{buffer:uniform}:binding===40?views[1-i]:bindings[binding]}))})
   }
  }
  d.queue.writeBuffer(uniform,0,camera.step(frame,cam));
  const pass=enc.beginRenderPass({label:'Indirect light and forest air',timestampWrites:timing?.stamp('bounce'),
    colorAttachments:[{view:views[index],loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]}]});
  pass.setPipeline(shader);pass.setBindGroup(0,groups[index]);pass.draw(3);pass.end();
  const out=stages[index];index=1-index;
  return out
 }
 return {resize,render}
}
