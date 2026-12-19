// Adapter for Residen3d's checked-in sim_st.wasm (src/sim.c build_cmd_frame).
// The C module writes six normalized WebGPU-depth planes; the host tests
// Ridge's original sphere bounds and the upstream renderer still draws them.
export async function createResidentTreeFrustum(wasmBytes) {
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  const ex = instance.exports;
  if (ex.cmd_bytes() !== 384) throw new Error("Unsupported Residen3d command ABI");
  const vp = new Float32Array(ex.memory.buffer, ex.vp_ptr(), 16);
  const planes = new Float32Array(ex.memory.buffer, ex.cmd_ptr(), 24);
  let ready = false;
  return Object.freeze({
    setFromProjectionMatrix(matrix, preserveRidgeDepth = true) {
      const m = matrix.elements;
      if (m.length !== 16 || !m.every(Number.isFinite)) throw new Error("Invalid clip matrix");
      vp.set(m);
      // Ridge on the pinned revision passes a WebGPU clip matrix to
      // Three.Frustum while retaining its default [-w,+w] depth check.
      // Converting z'=(z+w)/2 makes C's [0,w] inequalities equivalent.
      if (preserveRidgeDepth) for (let i = 2; i < 16; i += 4) vp[i] = 0.5 * (m[i] + m[i+1]);
      ex.build_cmd_frame(0, 0, 0, 0, 0, 0, 0, 1);
      ready = true;
    },
    intersectsSphere(sphere) {
      if (!ready) throw new Error("Frustum clip matrix not set");
      const { x, y, z } = sphere.center;
      for (let j = 0; j < 24; j += 4) {
        if (planes[j]*x + planes[j+1]*y + planes[j+2]*z + planes[j+3] < -sphere.radius) return false;
      }
      return true;
    }
  });
}
