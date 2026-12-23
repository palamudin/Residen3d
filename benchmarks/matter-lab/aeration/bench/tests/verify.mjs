// Run in the project directory with a WebGPU-capable adapter.
//   npm install --no-save webgpu@0.6.2
//   node tests/verify.mjs
//   node tests/verify.mjs --max   (also smoke-test 8,388,608 pockets)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { create, globals } from 'webgpu';

Object.assign(globalThis, globals);
const source = file => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
const createGas = Function('SHADERS', source('gas.js') + '\nreturn createGas;')({
  common: source('common.wgsl'), gas: source('gas.wgsl')
});

// Keep the Dawn instance alive through the last mapAsync.
globalThis.gpu = create([]);
const adapter = await gpu.requestAdapter();
assert(adapter, 'No WebGPU adapter. Check graphics drivers or the Vulkan ICD.');
const device = await adapter.requestDevice();
device.addEventListener('uncapturederror', event => {
  console.error(event.error.message);
  process.exit(1);
});
const G = GPUBufferUsage;
const uniform = device.createBuffer({ size: 256, usage: G.UNIFORM | G.COPY_DST });
const packet = new Float32Array(36);
const words = new Uint32Array(packet.buffer);
const seed = 218, N = 32768, cells = 512 * 512;
const filmBytes = cells * 16;
const film = device.createBuffer({ size: filmBytes, usage: G.STORAGE | G.COPY_SRC });
const staging = device.createBuffer({
  size: 16 + N * 16 + filmBytes, usage: G.COPY_DST | G.MAP_READ
});

// Read the public ping-pong views directly, converting half floats to f32.
const probe = await device.createComputePipelineAsync({
  layout: 'auto',
  compute: { entryPoint: 'readFilm', module: device.createShaderModule({ code: `
    @group(0) @binding(0) var src: texture_2d<f32>;
    @group(0) @binding(1) var<storage,read_write> dst: array<vec4f>;
    @compute @workgroup_size(8,8)
    fn readFilm(@builtin(global_invocation_id) id:vec3u) {
      dst[id.x + id.y*512u] = textureLoad(src,vec2i(id.xy),0);
    }` }) }
});

function inspectFilm(data, tick) {
  let sum = 0, cover = 0, center = 0, centerCover = 0, wet = 0, energy = 0;
  for (let i = 0; i < cells; i++) {
    const r = data[4*i], w = data[4*i+1], a = data[4*i+2], h = data[4*i+3];
    if (!(r >= 0 && r <= 1 && w >= 0 && w <= 1 && a >= 0 && a <= 1 && Math.abs(h) <= .02002)) {
      assert.fail(`Invalid film at tick ${tick}, texel ${i}: ${[r,w,a,h]}`);
    }
    sum += r;
    wet += w;
    energy += h*h;
    cover += r > .5;
    if (Math.abs((i % 512)-256) < 173 && Math.abs((i >> 9)-256) < 147) {
      center++;
      centerCover += r > .5;
    }
  }
  const fraction = cover/cells;
  console.log(`tick ${tick}  mean ${(sum/cells).toFixed(4)}  coverage > 0.5 ${(100*fraction).toFixed(1)}%  center ${(100*centerCover/center).toFixed(1)}%  wetness ${(wet/cells).toFixed(4)}`);
  assert(energy > 0 && wet > 0 && wet < cells);
  assert(fraction > .15 && fraction < .89, 'The tidal film lost its open water or foam');
  return data;
}

async function run(count, smoke) {
  const gas = await createGas(device, uniform, count);
  const groups = gas.fields.map(resource => device.createBindGroup({
    layout: probe.getBindGroupLayout(0),
    entries: [{binding:0, resource}, {binding:1, resource:{buffer:film}}]
  }));
  console.log(`Testing ${count} slots, seed ${seed}`);
  assert.equal(gas.particles.size, 16*count);
  const dt = smoke ? 1/120 : 1/60;
  async function step(tick, {brush=0, air=.72, sample=false, field=false} = {}) {
    packet.set([tick*dt, tick ? dt : 0], 2);
    packet.set([air,.48,.6,.62, 0,0,.23,brush], 20);
    words.set([count,seed,0,tick], 28);
    device.queue.writeBuffer(uniform, 0, packet);
    const enc = device.createCommandEncoder();
    const index = gas.step(enc, tick === 0);
    assert.equal(index, tick % 2);
    enc.copyBufferToBuffer(gas.counters, 0, staging, 0, 16);
    if (sample) enc.copyBufferToBuffer(gas.particles, 0, staging, 16, N*16);
    if (field) {
      const pass = enc.beginComputePass();
      pass.setPipeline(probe);
      pass.setBindGroup(0, groups[index]);
      pass.dispatchWorkgroups(64, 64);
      pass.end();
      enc.copyBufferToBuffer(film, 0, staging, 16 + N*16, filmBytes);
    }
    device.queue.submit([enc.finish()]);
    const bytes = field ? staging.size : sample ? 16+N*16 : 16;
    await staging.mapAsync(GPUMapMode.READ, 0, bytes);
    try {
      const raw = staging.getMappedRange(0, bytes);
      const [live, arrivals, born, popped] = new Uint32Array(raw, 0, 4);
      const particles = sample && new Float32Array(raw, 16, N*4).slice();
      const density = field && inspectFilm(new Float32Array(raw, 16+N*16).slice(), tick);
      return {live, arrivals, born, popped, particles, density};
    } finally {
      staging.unmap();
    }
  }

  try {
    const initial = await step(0, {sample:true, field:!smoke});
    assert.deepEqual([initial.live, initial.arrivals, initial.born, initial.popped], [count,0,0,0]);
    let total = 0;
    for (let tick = 1; tick <= (smoke ? 1 : 300); tick++) {
      const s = await step(tick, {sample:tick === 1, field:tick % 60 === 0});
      assert.equal(s.live, count);
      assert.equal(s.popped, 0);
      assert.equal(s.arrivals, s.born);
      total += s.arrivals;
      if (tick === 1) {
        let recycled = 0;
        for (let i = 0; i < N*4; i += 4) {
          const p = s.particles, prev = initial.particles;
          assert(Math.abs(p[i]) <= 1 && Math.abs(p[i+2]) <= 1);
          assert(p[i+1] >= -1 && p[i+1] < 0 && p[i+3] > 0 && p[i+3] <= .0171);
          if (p[i+1] < prev[i+1]) recycled++;
          else {
            assert(p[i+1] > prev[i+1], 'A pocket stopped rising');
            assert(p[i+3] > prev[i+3], 'A rising pocket failed to expand');
          }
        }
        if (!smoke) assert.equal(recycled, s.arrivals);
      }
      if (tick === 300) assert.notDeepEqual(s.density, initial.density);
    }
    assert(total > 0);
    console.log(`${total} arrivals and matching respawns`);
    if (smoke) return;

    const replay = await step(0, {sample:true});
    assert.deepEqual(replay.particles, initial.particles, 'Seeded reset diverged');
    const burst = await step(1, {brush:-1, field:true});
    assert(burst.popped > 0);
    assert.equal(burst.live, count - burst.popped);
    assert.equal(burst.density[(256*512+256)*4], 0);
    const inject = await step(2, {brush:1, field:true});
    assert(inject.born > inject.arrivals);
    assert(inject.density[(256*512+256)*4] > .2);
    const drain = await step(3, {air:0});
    assert.equal(drain.born, 0);
    assert(drain.arrivals > 0);
    assert.equal(drain.live, inject.live - drain.arrivals);
    console.log(`Burst ${burst.popped}, injected ${inject.born-inject.arrivals}, drained ${drain.arrivals}`);
  } finally {
    gas.destroy();
  }
}

try {
  await run(N, false);
  if (process.argv.includes('--max')) await run(8388608, true);
  console.log('Gas and film checks passed.');
} finally {
  uniform.destroy();
  film.destroy();
  staging.destroy();
  device.destroy();
  delete globalThis.gpu;
}
