/* Residen3d, src/index.html. Adapted for Matter Lab.
MIT License

Copyright (c) 2026 palamudin

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
/* ---------- Hardware Timestamp Query Helper ---------- */
function gpuTimer(device) {
  if (!device.features.has('timestamp-query')) return null;
  const qs = device.createQuerySet({ type: 'timestamp', count: 2 });
  const res = device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
  const pool = [];
  let live = 0, ms = NaN, dead = false;
  return {
    qs, get ms() { return ms; },
    resolve(enc) {
      if (dead || (!pool.length && live >= 4)) return null;
      const rb = pool.pop() || device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
      live++;
      enc.resolveQuerySet(qs, 0, 2, res, 0);
      enc.copyBufferToBuffer(res, 0, rb, 0, 16);
      return rb;
    },
    collect(rb) {
      rb?.mapAsync(GPUMapMode.READ).then(() => {
        if (dead) { rb.destroy(); return; }
        const a = new BigUint64Array(rb.getMappedRange());
        if (a[1] >= a[0]) ms = Number(a[1] - a[0]) / 1e6;
        rb.unmap(); pool.push(rb); live--;
      }).catch(() => {});
    },
    dispose() { dead = true; qs.destroy(); res.destroy(); pool.forEach(b => b.destroy()); pool.length = 0; }
  };
}

/* ---------- Triple-Buffered MAP_WRITE Staging Ring ---------- */
function createStagingRing(device, bytes) {
  const ready = [];
  let dead = false;
  for (let i = 0; i < 3; i++) {
    ready.push(device.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_WRITE | GPUBufferUsage.COPY_SRC, mappedAtCreation: true }));
  }
  let staged = null;
  return {
    stage(dstBuf, srcBuffer, srcOffset) {
      if (ready.length > 0) {
        const sb = ready.pop();
        new Uint8Array(sb.getMappedRange(), 0, bytes).set(new Uint8Array(srcBuffer, srcOffset, bytes));
        sb.unmap();
        staged = { sb, dstBuf };
      } else {
        device.queue.writeBuffer(dstBuf, 0, srcBuffer, srcOffset, bytes);
        staged = null;
      }
    },
    encodeCopy(enc) {
      if (staged) enc.copyBufferToBuffer(staged.sb, 0, staged.dstBuf, 0, bytes);
    },
    reclaim() {
      if (!staged) return;
      const sb = staged.sb;
      staged = null;
      sb.mapAsync(GPUMapMode.WRITE).then(() => {
        if (dead) sb.destroy();
        else ready.push(sb);
      }).catch(() => {});
    },
    dispose() {
      dead = true;
      if (staged) { staged.sb.destroy(); staged = null; }
      while (ready.length) ready.pop().destroy();
    }
  };
}

