import {WebGPURenderer} from '../vendor/real-fire/node_modules/three/build/three.webgpu.js'
import {FireSimulation} from '../vendor/real-fire/src/simulation.js'
import {volumeFn} from '../vendor/real-fire/src/volume.js'
import {quality,qualityName,NX,NY,NZ,DT} from '../vendor/real-fire/src/quality.js'
import {createFireClock} from './fire-clock.mjs'
import {liftOriginalVolume} from './volume-source.mjs'
import {createWorldFireCompositor} from './fire-composite.mjs'

export function emittersAtBeach(land){
  // Original authored trees visible from the pinned Beach camera, not manual billboards.
  const pins=[
    {kind:'rim',index:1,x:-84.18636666873935,z:-274.9823085386306,preset:'hearth'},
    {kind:'manuka',index:14,x:-81.20569693734869,z:-283.1584289255552,preset:'smolder'}
  ]
  const anchors=pins.map(p=>{
    const tree=land.stands[p.kind]?.[p.index]
    if(!tree)throw Error('Missing authored Ridge fire-anchor tree '+p.kind)
    const [x,,z]=tree.transform
    if(Math.abs(x-p.x)>.001||Math.abs(z-p.z)>.001)throw Error('Authored Ridge fire anchor changed')
    const ground=Math.max(land.heights.Meadow(x,-z),land.heights.Headland(x,-z),land.heights.Harbour(x,-z))
    if(!Number.isFinite(ground)||ground<0)throw Error('Original Ridge fire anchor lacks ground')
    return {...p,position:[x,ground,z]}
  })
  const [a,b]=anchors
  if(Math.abs(a.x-b.x)<3&&Math.abs(a.z-b.z)<3)throw Error('Fire domains overlap; their independent optical composition is invalid')
  return anchors
}

export async function createRidgeFire({device,land},openSurface=null){
  if(qualityName!=='high'||NX!==64||NY!==128||NZ!==64||quality.pressure!==24||!quality.bloom)
    throw Error('World fire requires the full original High quality specialization (?quality=high)')
  const anchors=emittersAtBeach(land)
  const workerCanvas=document.createElement('canvas')
  workerCanvas.width=1;workerCanvas.height=1
  // For author compute only; the original Ridge window still owns the visible canvas.
  const renderer=new WebGPURenderer({device,canvas:workerCanvas,antialias:false,forceWebGL:false})
  await renderer.init()
  if(renderer.backend.device!==device||!renderer.backend.isWebGPUBackend)
    throw Error('Author simulation did not attach to the same Ridge WebGPU device')
  // Retain the author's independent original emitter presets from src/main.js.
  const smolder={fuel:.4,swirl:3,wind:.3,smoke:1.9,radius:.44}
  const sims=anchors.map(source=>{
    const sim=new FireSimulation(renderer)
    if(source.preset==='smolder')for(const [key,value] of Object.entries(smolder))sim[key].value=value
    return sim
  })
  const source=liftOriginalVolume(volumeFn)
  let compositor,surface
  try {
    surface=openSurface?await openSurface({device,land}):null
    compositor=await createWorldFireCompositor({device,wgsl:source.wgsl,anchors:anchors.map(a=>a.position),surface:!!surface})
  } catch(error){surface?.dispose();renderer.dispose();throw error;}
  const clock=createFireClock(sims,DT)
  let width=0,height=0,surfaceFields
  function getGpuBuffer(field){
    const h=renderer.backend.get(field.attribute).buffer
    if(!h)throw Error('Missing original GPU-resident fire field')
    return h
  }
  return {
    get surfaceDepth(){return surfaceFields?.depth??null},
    anchors,mudAnchor:surface?.anchor??null,profile:{quality:qualityName,grid:[NX,NY,NZ],pressure:quality.pressure,rayStep:quality.rayStep},
    resize(w,h){width=w;height=h;compositor.resize(w,h);surface?.configure(w,h)},
    async advance(seconds,tick,frame,progress,signal){
      const verify=()=>{if(signal?.aborted)throw new DOMException('Stopped','AbortError')}
      const worldTick=await clock.advanceBatched(seconds,tick,{
        check:verify,progress,synchronized:t=>surface?.advance(seconds,t),
        async between(){await device.queue.onSubmittedWorkDone();verify();await new Promise(resolve=>setTimeout(resolve,0));}
      })
      if(surface){surface.advance(seconds,worldTick);surfaceFields=surface.buffers(frame)}
    },
    encode({encoder,frame,color,depth}){
      if(!width||!height)throw Error('Missing fire compositor size')
      return compositor.encode({encoder,frame,color,depth,surfaceFields,fields:sims.map(sim=>({
        state:getGpuBuffer(sim.states[sim.front]),velocity:getGpuBuffer(sim.velocity),time:sim.time.value
      }))})
    },
    dispose(){compositor.dispose();surface?.dispose();renderer.dispose()}
  }
}
