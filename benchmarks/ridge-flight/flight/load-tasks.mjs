import {settleCamera} from './preflight.mjs'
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
  const start={pose:flight.openingPose??pilot.pose(),clock:pilot.environment.skyStart+pilot.tick/SIM_HZ,worldTick:pilot.tick,onProgress}
  await backend.prepareFlyer?.(signal)
  signal.throwIfAborted()
  if(backend.preflight)start.preflight=true
  await backend.prepareFlight?.(start)
  signal.throwIfAborted()
  const warm=backend.preflight?await settleCamera(backend,start,signal,pilot.flyerState?.()):null
  const opening=await backend.prepareOpeningView?.(start)
  if(warm&&opening)opening.preflight=warm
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

// Some driver promises cannot be cancelled by the browser. Stop waiting in
// the menu, but dispose any device that subsequently finishes opening.
export function awaitPreparation(signal,work,discard){
  if(signal?.aborted)return Promise.reject(signal.reason??noAbort())
  if(!signal)return Promise.resolve().then(work)
  return new Promise((resolve,reject)=>{
    const stop=()=>reject(signal.reason??noAbort())
    signal.addEventListener('abort',stop,{once:true})
    Promise.resolve().then(()=>{
      signal.throwIfAborted()
      return work()
    }).then(value=>{
      signal.removeEventListener('abort',stop)
      if(signal.aborted){
        try{discard?.(value)}catch(error){console.warn('Error retiring aborted scene preparation',error)}
        return
      }
      resolve(value)
    },error=>{
      signal.removeEventListener('abort',stop)
      reject(error)
    })
  })
}

export function watchPreparation(controller,display,{interval=150000,schedule=setTimeout,unschedule=clearTimeout}={}){
  let timer=null
  const hold=()=>{if(timer!==null)unschedule(timer);timer=null}
  return {
    note(stage,{waitingForFocus=false}={}){
      hold()
      if(controller.signal.aborted)return
      display(stage)
      if(!waitingForFocus)timer=schedule(()=>{
        controller.abort(Error('Benchmark preparation stalled: '+stage+' Reload this tab before retrying.'))
      },interval)
    },
    hold
  }
}

// Let a visible loading state reach a paint before a heavier phase. The
// short fallback and visibility event keep boot independent of tab focus.
export function yieldToMenuPaint(signal,page=document){
  if(page.hidden||typeof requestAnimationFrame!=='function')return cooperate(signal)
  if(signal?.aborted)return Promise.reject(signal.reason??noAbort())
  return new Promise((resolve,reject)=>{
    let raf=0,timer=0,finished=false
    const finish=()=>{
      if(finished)return
      finished=true
      cancelAnimationFrame(raf);clearTimeout(timer)
      page.removeEventListener('visibilitychange',visibility)
      signal?.removeEventListener('abort',finish)
      if(signal?.aborted)reject(signal.reason??noAbort());else resolve()
    }
    const visibility=()=>{if(page.hidden)finish()}
    page.addEventListener('visibilitychange',visibility)
    signal?.addEventListener('abort',finish,{once:true})
    raf=requestAnimationFrame(()=>{raf=requestAnimationFrame(finish)})
    timer=setTimeout(finish,85)
  })
}
