import {cooperate} from '../flight/load-tasks.mjs'

// Three r187 async pixel readback uses a recurring timer to probe its WebGL
// fence. Poll only a bounded number of *tasks*, then let the driver complete
// the single synchronous read on this private author-bake context if needed.
// No timers, RAF, JS busy wait, fidelity change, or finish() on the game GPU.
export async function waitAtlasFence(gl,signal,task=cooperate){
  signal?.throwIfAborted()
  const fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  if(!fence)throw Error('Author atlas WebGL fence could not be created')
  try{
    gl.flush()
    for(let i=0;i<8;i++){
      await task(signal)
      signal?.throwIfAborted()
      const ready=gl.clientWaitSync(fence,0,0)
      if(ready===gl.ALREADY_SIGNALED||ready===gl.CONDITION_SATISFIED)return true
      if(ready!==gl.TIMEOUT_EXPIRED)throw Error('Author atlas WebGL fence failed')
    }
    return false
  }finally{gl.deleteSync(fence)}
}

export async function readAuthorAtlas(renderer,atlas,signal,task=cooperate,extra=false){
  const {size,target}=atlas
  if(target.textures?.length!==(extra?3:2)||target.width!==size||target.height!==size)
    throw Error('Author atlas MRT dimensions changed')
  const color=new Uint8Array(size*size*4),surface=new Uint8Array(size*size*4)
  await waitAtlasFence(renderer.getContext(),signal,task)
  signal?.throwIfAborted()
  renderer.readRenderTargetPixels(target,0,0,size,size,color,undefined,0)
  await task(signal)
  signal?.throwIfAborted()
  renderer.readRenderTargetPixels(target,0,0,size,size,surface,undefined,1)
  if(!extra)return {color,surface}
  const material=new Uint8Array(size*size*4)
  await task(signal)
  signal?.throwIfAborted()
  renderer.readRenderTargetPixels(target,0,0,size,size,material,undefined,2)
  return {color,surface,material}
}
