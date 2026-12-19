export const poseStride = 64;

function asBytes(input) {
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  throw new TypeError("Expected packed Float64LE route bytes");
}

export async function createWasmFlight(routeBytes, wasmBytes) {
  if (!wasmBytes) {
    const response = await fetch(new URL("./flight.wasm", import.meta.url));
    if (!response.ok) throw new Error("Could not load the Residen3d Wasm flight driver: HTTP " + response.status);
    wasmBytes = await response.arrayBuffer();
  }
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  const ex = instance.exports;
  const src = asBytes(routeBytes), count = src.byteLength / poseStride;
  if (!Number.isInteger(count) || count < 2 || count > ex.max_poses()) {
    throw new RangeError("Invalid replay length");
  }
  if (new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1) throw new Error("Little-endian host required");
  const ptr = ex.route_ptr();
  new Uint8Array(ex.memory.buffer, ptr, src.byteLength).set(src);
  if (ex.seal_route(count) !== count) throw new RangeError("Non-finite or invalid camera pose");
  // Create each index view at setup time so frame lookup is allocation-free.
  // WebAssembly flight module cannot grow memory and the camera must not mutate these views.
  const views = Array.from({ length: count }, (_, i) =>
    new Float64Array(ex.memory.buffer, ptr + i * poseStride, 8));
  function viewForFrame(index) {
    if (!Number.isInteger(index) || index < 0 || index >= count) throw new RangeError("Invalid replay index");
    const addr = ex.frame_ptr(index);
    if (!addr) throw new RangeError("Wasm rejected replay index");
    return views[(addr - ptr) / poseStride];
  }
  function frameForElapsed(elapsedMs, durationMs) {
    if (!Number.isInteger(elapsedMs) || elapsedMs < 0 || elapsedMs > 0xffffffff ||
        !Number.isInteger(durationMs) || durationMs < 1 || durationMs > 0xffffffff)
      throw new RangeError("Replay time and duration must be integer milliseconds");
    return ex.frame_for_elapsed(elapsedMs, durationMs);
  }
  return Object.freeze({ count, viewForFrame, frameForElapsed,
    viewForElapsed(elapsedMs, durationMs) { return viewForFrame(frameForElapsed(elapsedMs, durationMs)); } });
}
