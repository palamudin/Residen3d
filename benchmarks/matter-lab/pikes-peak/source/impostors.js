// Rings from the equator towards each pole. The horizon gets more angular
// samples than a latitude/longitude grid. 16 + 2 * (12 + 8 + 3 + 1) = 64.
function crownViews(){
 const basis=new Float32Array(64*4);
 let k=0;
 for(const [level,n] of [16,12,8,3,1].entries()){
  for(const sign of level?[1,-1]:[1]){
   const pitch=level*sign*Math.PI/8;
   for(let j=0;j<n;j++){
    const a=2*Math.PI*j/n;
    basis.set([Math.cos(a),Math.sin(a),Math.cos(pitch),Math.sin(pitch)],k);
    k+=4
   }
  }
 }
 return basis
}

// Two resident sheets of 32 x 32 tiles. Never read the bake back to the CPU.
// Each tree has 64 orthographic colour/coverage and normal/depth images.
// Keep the high-frequency needle art separate, shared with close SDF pines.
async function makeCrownAtlas(d,code,bindings,small){
 const T=GPUTextureUsage,usage=T.TEXTURE_BINDING|T.RENDER_ATTACHMENT;
 const wide=small?64:112,tall=small?112:192,levels=5;
 const size=[32*wide,32*tall];
 const target={format:'rgba8unorm'},targets=[target,target];
 const sheets=['Conifer albedo and cutout','Conifer normal and relief'].map(label=>
  d.createTexture({label,size,usage,format:target.format,mipLevelCount:levels}));
 bindings[29]=sheets[0].createView();
 bindings[30]=sheets[1].createView();
 const basis=crownViews();
 const angles=d.createBuffer({size:basis.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
 d.queue.writeBuffer(angles,0,basis);
 const pipes=Promise.all([d.createRenderPipelineAsync({label:'Capture the 16 pine recipes',layout:'auto',
  vertex:{module:code,entryPoint:'imprintCrown'},fragment:{module:code,entryPoint:'bakeCrown',targets},
  depthStencil:{format:'depth24plus',depthWriteEnabled:true,depthCompare:'less'}}),
 d.createRenderPipelineAsync({label:'Crown footprint mips',layout:'auto',vertex:{module:code,entryPoint:'fullscreen'},
  fragment:{module:code,entryPoint:'crownMip',targets}})]);
 return {async bake(resources){
  const [shape,mip]=await pipes;
  const z=d.createTexture({size,usage:T.RENDER_ATTACHMENT,format:'depth24plus'});
  const view=(s,i)=>s.createView({baseMipLevel:i,mipLevelCount:1});
  const enc=d.createCommandEncoder();
  for(let i=0;i<levels;i++){
   const pipeline=i?mip:shape;
   const entries=i?sheets.map((s,j)=>({binding:29+j,resource:view(s,i-1)})):
    [{binding:2,resource:bindings[2]},{binding:31,resource:{buffer:angles}},...resources];
   const pass=enc.beginRenderPass({colorAttachments:sheets.map(s=>({
    view:view(s,i),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,0]})),
    depthStencilAttachment:i?undefined:{view:z.createView(),depthLoadOp:'clear',depthClearValue:1,depthStoreOp:'discard'}});
   pass.setPipeline(pipeline);
   pass.setBindGroup(0,d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries}));
   if(!i)pass.draw(6*1024,64*16);else pass.draw(3);
   pass.end()
  }
  d.queue.submit([enc.finish()]);
  // Destruction releases the transient resources once their commands retire.
  angles.destroy();z.destroy()
 }}
}
