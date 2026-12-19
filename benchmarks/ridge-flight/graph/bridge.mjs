// Residen3d owns frame graph and temporal inputs. Shared pinned Ridge builds
// resources and per-draw callbacks; the Browser owns WebGPU handles/queues.
export async function createResidentGraph(wasmBytes) {
  const { instance: { exports: ex } } = await WebAssembly.instantiate(wasmBytes, {});
  const mem=ex.memory.buffer, input=new Float32Array(mem,ex.input_ptr(),40);
  const reflected=new Float32Array(mem,ex.reflection_ptr(),40);
  const previous=new Float32Array(mem,ex.temporal_ptr(),20);
  const stream=new Uint32Array(mem,ex.graph_ptr(),33);
  return Object.freeze({
    reflected, previous, stream,
    schedule(data,mipCount,world=false){
      input.set(data);
      const n=ex.plan(mipCount,Number(world));
      if(n!==mipCount+3+Number(world)) throw Error('Residen3d frame graph refused reflection mip count '+mipCount);
      return n;
    },
    cut(){ex.cut()},
    // Upstream resize discards history contents but retains ping-pong direction.
    resetOnResize(){ex.cut()},
    resetAll(){ex.reinitialize()}
  });
}
