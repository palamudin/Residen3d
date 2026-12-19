// Exercise the actual timer without requiring WebGPU or a browser.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const src = readFileSync('src/index.html', 'utf8');
const timerSource = src.match(/function gpuTimer\(device,[\s\S]*?\n\}/)[0];
const gpuTimer = runInNewContext('(' + timerSource + ')', { GPUBufferUsage: {}, GPUMapMode: {} });

test('GPU timings belong to one frame, including when the pool fills or a readback fails', async () => {
  const pending = [];
  const device = {
    features: new Set(['timestamp-query']),
    createQuerySet: () => ({ destroy() {} }),
    createBuffer: () => ({
      mapState: 'unmapped',
      async mapAsync() {
        this.times = await new Promise((resolve, reject) => pending.push({ resolve, reject }));
        this.mapState = 'mapped';
      },
      getMappedRange() { return this.times.buffer; },
      unmap() { this.mapState = 'unmapped'; },
      destroy() {}
    })
  };
  const timer = gpuTimer(device, 2);
  const frame = () => {
    timer.collect(timer.resolve({ resolveQuerySet() {}, copyBufferToBuffer() {} }));
    return timer.sample;
  };
  const times = new BigUint64Array([0n, 1000000n, 2000000n, 5000000n]);
  const warmup = frame();
  pending.shift().resolve(times);
  assert.equal((await warmup).ms, 5);
  const frames = [frame(), frame(), frame(), frame()];
  assert.equal(frame(), null, 'must not repeat warm-up when all slots are busy');
  pending.splice(0).forEach(r => r.reject(Error('mapping failed')));
  assert.deepEqual(await Promise.all(frames), [null, null, null, null]);
  const retry = frame();
  assert.equal(pending.length, 1, 'failed reads must free their slots');
  pending.shift().resolve(times);
  const measured = await retry;
  assert.equal(measured.ms, 5);
  assert.deepEqual([...measured.passMs], [1, 3]);
  const invalid = frame();
  pending.shift().resolve(new BigUint64Array([0n, 1n, 3n, 2n]));
  assert.equal(await invalid, null, 'reversed pass times must not enter the mean');
  timer.dispose();
});
