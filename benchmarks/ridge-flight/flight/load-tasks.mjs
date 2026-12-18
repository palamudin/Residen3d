import {SIM_HZ} from './controller.mjs'
// A cooperative browser task, not an animation frame or a timer. Fetch,
// workers and GPU completion remain independent of tab visibility. The
// browser can still freeze/discard a page under its own memory/power policy.
let pipe=null
const noAbort=()=>new DOMException('Stopped','AbortError')
export function cooperate(signal){
  if(signal?.aborted)return Promise.reject(signal.reason??noAbort())
  if(!pipe){
    const channel=new MessageChannel(),jobs=[],take=()=>jobs.shift()?.()
    channel.port1.onmessage=take
    channel.port1.unref?.();channel.port2.unref?.()
    pipe={send(job){jobs.push(job);channel.port1.ref?.();channel.port2.postMessage(null)},
      release(){if(jobs.length===0)channel.port1.unref?.()}}
  }
  return new Promise((resolve,reject)=>{
    const abort=()=>reject(signal.reason??noAbort())
    signal?.addEventListener('abort',abort,{once:true})
    pipe.send(()=>{
      signal?.removeEventListener('abort',abort)
      pipe.release()
      if(signal?.aborted)reject(signal.reason??noAbort());else resolve()
    })
  })
}

// Exactly the same staged assets for foreground/background. Work may await
// browser APIs, but removing the RAF consumer must not cancel this phase.
export async function prepareLive(scene,makePilot,signal,onProgress){
  signal.throwIfAborted()
  const backend=await scene(),flight=makePilot(backend),{pilot}=flight
  signal.throwIfAborted()
  const start={pose:pilot.pose(),clock:pilot.environment.skyStart+pilot.tick/SIM_HZ,worldTick:pilot.tick,onProgress}
  await backend.prepareFlight?.(start)
  signal.throwIfAborted()
  const opening=await backend.prepareOpeningView?.(start)
  signal.throwIfAborted()
  return {backend,...flight,opening:opening??null}
}

// Used only after the untimed proof, before starting a foreground benchmark.
// Visibility is an event, not a poll or a precondition for preparing assets.
export function waitForVisible(page,signal){
  if(signal.aborted)return Promise.reject(signal.reason??noAbort())
  if(!page.hidden)return Promise.resolve()
  return new Promise((resolve,reject)=>{
    const cleanup=()=>{page.removeEventListener('visibilitychange',visible);signal.removeEventListener('abort',abort)}
    const abort=()=>{cleanup();reject(signal.reason??noAbort())}
    const visible=()=>{if(!page.hidden){cleanup();resolve()}}
    page.addEventListener('visibilitychange',visible)
    signal.addEventListener('abort',abort,{once:true})
  })
}
