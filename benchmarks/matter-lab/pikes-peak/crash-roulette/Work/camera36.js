  if(!hasGPU)throw Error('WebGPU unavailable');
  await device.queue.onSubmittedWorkDone();
  window.ready36=true;
  window.shoot36=async o=>{
    const {w,h,s,x,angle,along,left,y,look,fov,wx,g,rivals}=o;
    const kit=0,pan=0,exposure=1,time=8.72,l=0;
    const models=[[0,x,angle,kit],...rivals].map(([ds,k,a,i],j)=>{
      const m=new Car();m.reset(s+ds,1);m.x=k;m.course=0;m.yaw=a;m.rrKit=i;m.netId=j+1;
      m.settle(true);m.wheels[0].steer=m.wheels[1].steer=-a*.86;m.rpm=5800;
      return m
    });
    const t=road(s),car36=models[0],base=at(t,x,.035);
    const eye=Vadd(Vadd(Vadd(base,Vmul(t.d,along)),Vmul(t.right,-left)),[0,y,0]);
    const target=Vadd(Vadd(base,Vmul(t.right,pan)),[0,look,0]);
    const drone={eye,aim:Vnorm(Vsub(target,eye)),fov};
    const lens={...cam,photo:true,photoGravel:true,deepSnow:wx===5,mode:0,drone,exposure,light:l,opponents:models.slice(1),air:0,graphics:{...cam.graphics}};
    coating.set(wx); const format=navigator.gpu.getPreferredCanvasFormat();
    const tex=device.createTexture({size:[w,h],format,usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});
    device.pushErrorScope('validation');
    renderer.render(tex.createView(),w,h,car36,lens,g,time,0,null);
    const stride=Math.ceil(w/64)*256,buf=device.createBuffer({size:stride*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
    const enc=device.createCommandEncoder();enc.copyTextureToBuffer({texture:tex},{buffer:buf,bytesPerRow:stride},[w,h]);device.queue.submit([enc.finish()]);
    console.log('Submitted',w,h,wx,g);
    const issue=await device.popErrorScope();if(issue)throw Error(issue.message);
    await buf.mapAsync(GPUMapMode.READ);
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const ctx=c.getContext('2d'),img=ctx.createImageData(w,h),px=new Uint8Array(buf.getMappedRange());
    for(let i=0;i<h;i++)img.data.set(px.subarray(i*stride,i*stride+w*4),i*w*4);
    if(format.startsWith('bgra'))for(let i=0;i<img.data.length;i+=4){const r=img.data[i];img.data[i]=img.data[i+2];img.data[i+2]=r}
    ctx.putImageData(img,0,0);buf.unmap();buf.destroy();tex.destroy();coating.set(0);
    return c.toDataURL().split(',')[1]
  };
  console.log('Ready',JSON.stringify(cam.graphics));
  return;
