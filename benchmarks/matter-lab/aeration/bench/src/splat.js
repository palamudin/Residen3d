// Gas remains in the solver's buffer. Only a compact array of indices and
// the four drawIndirect words cross from compute to the vertex stage.
async function createSplats(device, uniform, particles, capacity, opticView) {
  const module = device.createShaderModule({
    label: 'Gas visibility and optical thickness',
    code: SHADERS.common + '\n' + SHADERS.splat,
  });
  const format = 'rgba16float';
  const add = {srcFactor:'one', dstFactor:'one', operation:'add'};
  const [compact, spheres, resolve] = await Promise.all([
    device.createComputePipelineAsync({
      label: 'Project gas and compact resolved spheres', layout: 'auto',
      compute: {module, entryPoint:'compact'},
    }),
    device.createRenderPipelineAsync({
      label: 'Integrate sphere optics', layout: 'auto',
      vertex: {module, entryPoint:'quad'},
      fragment: {module, entryPoint:'bubble', targets:[{format, blend:{color:add, alpha:add}}]},
      primitive: {topology:'triangle-strip'},
    }),
    device.createRenderPipelineAsync({
      label: 'Resolve underwater scattering', layout: 'auto',
      vertex: {module, entryPoint:'screen'},
      fragment: {module, entryPoint:'combine', targets:[{format}]},
    }),
  ]);

  const G = GPUBufferUsage;
  const visible = device.createBuffer({label:'Resolved gas indices', size:capacity*4, usage:G.STORAGE});
  const args = device.createBuffer({
    label:'Gas instances', size:16, usage:G.STORAGE|G.INDIRECT|G.COPY_DST|G.COPY_SRC,
  });
  device.queue.writeBuffer(args, 0, new Uint32Array([4,0,0,0]));

  const group = (pipeline, entries) => device.createBindGroup({
    layout:pipeline.getBindGroupLayout(0),
    entries:entries.map(([binding,resource]) => ({binding,resource})),
  });
  const frame = [0,{buffer:uniform}];
  const gas = [1,{buffer:particles}];
  const sphereGroup = group(spheres,[frame,gas,[5,{buffer:visible}],[9,opticView]]);
  let mist, large, output, outputView, compactGroup, resolveGroup, spherePass, resolvePass;
  function releaseImages() {
    mist?.destroy();
    large?.destroy();
    output?.destroy();
  }
  function resize(width, height) {
    if (output?.width === width && output.height === height) return outputView;
    releaseImages();
    mist = device.createBuffer({
      label:'Subpixel optical depth', size:width*height*4, usage:G.STORAGE|G.COPY_DST,
    });
    const texture = label => device.createTexture({
      label, size:[width,height], format,
      usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING,
    });
    large = texture('Gas radiance and optical depth');
    output = texture('Premultiplied gas layer');
    const largeView = large.createView();
    outputView = output.createView();
    compactGroup = group(compact,[
      frame,gas,[2,{buffer:mist}],[3,{buffer:visible}],[4,{buffer:args}],
    ]);
    resolveGroup = group(resolve,[frame,[6,{buffer:mist}],[7,largeView]]);
    const target = view => ({colorAttachments:[{view,loadOp:'clear',storeOp:'store'}]});
    spherePass = target(largeView);
    resolvePass = target(outputView);
    return outputView;
  }

  function draw(encoder) {
    encoder.clearBuffer(mist);
    encoder.clearBuffer(args,4,4);
    const comp = encoder.beginComputePass();
    comp.setPipeline(compact);
    comp.setBindGroup(0,compactGroup);
    comp.dispatchWorkgroups(Math.ceil(capacity/256));
    comp.end();
    const draw = encoder.beginRenderPass(spherePass);
    draw.setPipeline(spheres);
    draw.setBindGroup(0,sphereGroup);
    draw.drawIndirect(args,0);
    draw.end();
    const finish = encoder.beginRenderPass(resolvePass);
    finish.setPipeline(resolve);
    finish.setBindGroup(0,resolveGroup);
    finish.draw(3);
    finish.end();
  }

  function destroy() {
    releaseImages();
    visible.destroy();
    args.destroy();
  }
  return {resize,draw,destroy,args};
}
