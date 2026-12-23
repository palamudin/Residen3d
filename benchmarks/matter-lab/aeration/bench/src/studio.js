// 512 shared optical states. Interpolating in angle is unnecessary here;
// access by view cosine with one nearest texel fetch (also works without float32-filterable).
function glassTable(device) {
  const table = new Float32Array(512 * 4);
  function interfaceAt(c,eta) {
    const s = Math.sqrt(Math.max(0,1-c*c))*eta;
    if(s>=1) return [1,0,0];
    const t = Math.sqrt(Math.max(0,1-s*s));
    const rs = (eta*c-t)/(eta*c+t), rp = (eta*t-c)/(eta*t+c);
    return [(rs*rs+rp*rp)*.5, t, Math.sin(2*Math.abs(Math.acos(t)-Math.acos(c)))];
  }
  for(let i=0;i<512;i++) {
    const c=i/511, a=interfaceAt(c,1.333), b=interfaceAt(c,1/1.333);
    table.set([a[0],a[1],a[2],b[0]],i*4);
  }
  const t=device.createTexture({label:'Shared water / gas interface',size:[512,1],format:'rgba16float',
    usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});
  // Positive normalised values only. No dependency on Float16Array support.
  const hw=new Uint16Array(table.length);
  for(let j=0;j<table.length;j++){
    const x=table[j], e=Math.max(-14,Math.floor(Math.log2(x)));
    hw[j]=(e+14)*1024+Math.round(x*2**(10-e));
  }
  device.queue.writeTexture({texture:t},hw,{bytesPerRow:4096},[512,1]);
  return t.createView();
}
async function makeStudio(device,format,context,timed) {
  const G=GPUBufferUsage;
  const buffer=(label,size,usage)=>device.createBuffer({label,size,usage});
  const uniform=buffer('Resident frame packet',256,G.UNIFORM|G.COPY_DST);
  const glass=glassTable(device);
  const sampler=device.createSampler({magFilter:'linear',minFilter:'linear',addressModeU:'repeat',addressModeV:'repeat'});
  const module=device.createShaderModule({
    label:'Foam optics',code:[SHADERS.common,SHADERS.cells,SHADERS.surface].join('\n')
  });
  const render=(entryPoint,format)=>device.createRenderPipelineAsync({
    layout:'auto',label:entryPoint,vertex:{module,entryPoint:'fullscreen'},
    fragment:{module,entryPoint,targets:[{format}]}
  });
  const [bin,shade,finish]=await Promise.all([
    device.createComputePipelineAsync({layout:'auto',label:'Cap shortlist',compute:{module,entryPoint:'classify'}}),
    render('shade','rgba16float'),render('compose',format)
  ]);
  const caps=buffer('Analytic foam caps',128*128*16,G.STORAGE);
  const counts=buffer('Cap counts',16,G.STORAGE|G.COPY_SRC|G.COPY_DST);
  const bind=(p,res)=>device.createBindGroup({layout:p.getBindGroupLayout(0),
    entries:Object.entries(res).map(([binding,resource])=>({binding:+binding,resource}))});
  const timers=timed?device.createQuerySet({type:'timestamp',count:4}):null;
  const stamps=timed?buffer('Frame timings',256,G.QUERY_RESOLVE|G.COPY_SRC):null;
  const samples=Array.from({length:4},()=>({free:true,b:buffer('Asynchronous counters',96,G.MAP_READ|G.COPY_DST)}));
  let gas,splat,tiles,film,view,pack,finalGroup,capacity=0,width=0,height=0,index=0;
  const frame={buffer:uniform};
  async function reset(n){
    if(n===capacity) return;
    const newGas=await createGas(device,uniform,n);
    const newSplat=await createSplats(device,uniform,newGas.particles,n,glass);
    gas?.destroy();splat?.destroy();
    gas=newGas;splat=newSplat;capacity=n;index=0;pack=null;
  }
  function resize(w,h) {
    if(w===width&&h===height&&pack) return;
    const splatImage=splat.resize(w,h);
    if(w!==width||h!==height){
      width=w;height=h;
      film?.destroy();tiles?.destroy();
      tiles=buffer('8 px tiles · four candidates',Math.ceil(w/8)*Math.ceil(h/8)*16,G.STORAGE|G.COPY_DST);
      film=device.createTexture({label:'Liquid and cellular film',format:'rgba16float',size:[w,h],
        usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING});
      view=film.createView();
    }
    pack=gas.fields.map(f=>({
      bin:bind(bin,{0:frame,1:f,3:sampler,4:{buffer:caps},5:{buffer:tiles},8:{buffer:counts}}),
      shade:bind(shade,{0:frame,1:f,2:splatImage,3:sampler,7:glass})
    }));
    finalGroup=bind(finish,{0:frame,3:sampler,4:{buffer:caps},5:{buffer:tiles},6:view,7:glass});
  }
  function submit(data,init,run,measure,report) {
    const p=new Float32Array(data);
    const [w,h]=p;
    const mode=p[32];resize(w,h);
    device.queue.writeBuffer(uniform,0,data);
    const e=device.createCommandEncoder();
    const slot=measure&&samples.find(r=>r.free);
    const clock=timed&&slot&&(run||init);
    if(run||init)index=gas.step(e,init,clock?{querySet:timers,beginningOfPassWriteIndex:0,endOfPassWriteIndex:1}:undefined);
    if(mode!==3)splat.draw(e);
    e.clearBuffer(counts);
    if(mode<2){
      e.clearBuffer(tiles);
      const c=e.beginComputePass();
      c.setPipeline(bin);c.setBindGroup(0,pack[index].bin);c.dispatchWorkgroups(128);c.end();
    }
    const draw=(target,pipe,group,ts)=>{
      const pass=e.beginRenderPass({colorAttachments:[{view:target,loadOp:'clear',storeOp:'store'}],timestampWrites:ts});
      pass.setPipeline(pipe);pass.setBindGroup(0,group);pass.draw(3);pass.end();
    };
    draw(view,shade,pack[index].shade,clock?{querySet:timers,beginningOfPassWriteIndex:2}:undefined);
    draw(context.getCurrentTexture().createView(),finish,finalGroup,clock?{querySet:timers,endOfPassWriteIndex:3}:undefined);
    if(slot){
      slot.free=false;
      e.copyBufferToBuffer(gas.counters,0,slot.b,0,16);
      e.copyBufferToBuffer(counts,0,slot.b,16,16);
      if(splat.args && mode!==3)e.copyBufferToBuffer(splat.args,0,slot.b,32,16);
      if(clock){e.resolveQuerySet(timers,0,4,stamps,0);e.copyBufferToBuffer(stamps,0,slot.b,64,32);}
    }
    device.queue.submit([e.finish()]);
    if(!slot)return;
    slot.b.mapAsync(GPUMapMode.READ).then(()=>{
      const arr=slot.b.getMappedRange();
      const [live,hits,born,popped,visible,overflow,,,vertices,big]=new Uint32Array(arr);
      const [a,b,c,d]=new BigUint64Array(arr,64,4);
      const ok=clock&&d>a&&b>=a&&c>=b&&d>=c;
      report({live,hits,born,popped,visible,overflow,big:mode===3?0:big,width:w,height:h,
        gpu:ok?Number(d-a)/1e6:null,solver:ok?Number(b-a)/1e6:null,surface:ok?Number(d-c)/1e6:null});
    }).catch(err=>console.warn(err)).finally(()=>{slot.b.unmap();slot.free=true;});
  }
  return {reset,submit};
}
