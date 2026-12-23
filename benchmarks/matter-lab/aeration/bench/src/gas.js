// Resident gas and film. Dispatch order gives a device-wide boundary between
// arrival accumulation and the film gather. Only four totals need readback.
async function createGas(device, uniform, capacity) {
  const module = device.createShaderModule({
    label: 'Rising gas and surface transport',
    code: SHADERS.common + '\n' + SHADERS.gas
  });
  const [seedGas, rise, seedFilm, advectFilm] = await Promise.all(
    ['seedGas', 'rise', 'seedFilm', 'advectFilm'].map(entryPoint =>
      device.createComputePipelineAsync({
        label: entryPoint, layout: 'auto', compute: {module, entryPoint}
      }))
  );
  const storage = (label, size) => device.createBuffer({
    label, size,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
  });
  const particles = storage('Gas · xyz and radius', capacity * 16);
  const counters = storage('Gas · live, arrivals, births, bursts', 16);
  const flux = storage('Gas · interface transfer', 4 * (512 * 512 + 64 * 64));
  const waves = storage('Film · vertical velocity', 4 * 512 * 512);
  const textures = [0, 1].map(i => device.createTexture({
    label: 'Film · ' + i, size: [512, 512], format: 'rgba16float',
    usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC
  }));
  const fields = textures.map(t => t.createView());
  const sampler = device.createSampler({
    addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear'
  });
  const bind = (pipe, bindings) => device.createBindGroup({
    layout: pipe.getBindGroupLayout(0),
    entries: Object.entries(bindings).map(([binding, resource]) => ({binding: +binding, resource}))
  });
  const gasBindings = {0:{buffer:uniform}, 1:{buffer:particles}, 2:{buffer:counters}, 3:{buffer:flux}};
  const gasGroups = [bind(seedGas, gasBindings), bind(rise, gasBindings)];
  const filmBindings = {0:{buffer:uniform}, 7:{buffer:waves}};
  const initGroup = bind(seedFilm, {...filmBindings, 5:fields[0]});
  const filmGroups = fields.map((src, i) => bind(advectFilm, {
    ...filmBindings, 3:{buffer:flux}, 4:src, 5:fields[1-i], 6:sampler
  }));
  let index = 0;
  function step(encoder, init, timestampWrites) {
    encoder.clearBuffer(counters);
    encoder.clearBuffer(flux);
    const pass = encoder.beginComputePass({label: 'Gas to surface', timestampWrites});
    pass.setPipeline(init ? seedGas : rise);
    pass.setBindGroup(0, gasGroups[init ? 0 : 1]);
    pass.dispatchWorkgroups(Math.ceil(capacity / 256));
    pass.setPipeline(init ? seedFilm : advectFilm);
    pass.setBindGroup(0, init ? initGroup : filmGroups[index]);
    pass.dispatchWorkgroups(64, 64);
    pass.end();
    index = init ? 0 : 1 - index;
    return index;
  }
  function destroy() {
    for (const resource of [particles, counters, flux, waves, ...textures]) resource.destroy();
  }
  return {particles, fields, counters, step, destroy};
}
