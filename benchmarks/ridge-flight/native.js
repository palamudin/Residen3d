import { openGPU } from './vendor/ridge/src/coast/gpu.js?resident-bench'
import { buildLand } from './vendor/ridge/src/coast/land.js'
import { forest } from './vendor/ridge/src/coast/forest.js?resident-bench'
import { createResidentForest } from './graph/forest-bridge.mjs'
import { sea } from './vendor/ridge/src/coast/sea.js'
import { meadow } from './vendor/ridge/src/coast/meadow.js?resident-bench'
import { createResidentGrass } from './graph/grass-bridge.mjs'
import weatherShader from './vendor/ridge/src/coast/weather.wgsl?raw'
import { createStockCamera } from './graph/camera-stock.mjs'
import { createResidentCamera } from './graph/camera-bridge.mjs'
import {depthAwareMudHistory} from './world/mud-history.mjs'
import {terrainHeight} from './flight/terrain.mjs'

export async function nativeBackend(canvas, options = {}) {
  const {width,height}=canvas
  const gpu=await openGPU(canvas,{...options,worldHistory:options.worldDeviceLimits?depthAwareMudHistory:null})
  if(!gpu)throw new Error('Native Ridge needs WebGPU. Try Chrome/Edge with hardware acceleration enabled.')
  let gpuError
  gpu.device.addEventListener('uncapturederror',event=>{gpuError=event.error})
  gpu.device.lost.then(info=>{if(info.reason!=='destroyed')gpuError=new Error('WebGPU device lost: '+info.message)})
  let worldLayer
  try {
    const [land,weather]=await Promise.all([buildLand(gpu),gpu.pipeline('weather',weatherShader,[],2)])
    const waves=await sea(gpu,land.shore)
    let director=null,grower=null,nativeView=null
    if(options.residentGraph){
      const readWasm=async url=>{
        const response=await fetch(url)
        if(!response.ok)throw Error('Native Residen3d module is missing: '+url)
        return response.arrayBuffer()
      }
      const modules=await Promise.all([
        readWasm(new URL('./graph/forest.wasm',import.meta.url)).then(createResidentForest),
        readWasm(new URL('./graph/grass.wasm',import.meta.url)).then(createResidentGrass),
        readWasm(new URL('./graph/camera.wasm',import.meta.url)).then(bytes=>createResidentCamera(bytes,width,height))
      ])
      director=modules[0];grower=modules[1];nativeView=modules[2]
    }
    const [trees,grass]=await Promise.all([forest(gpu,land.stands,director),meadow(gpu,land.heights,grower)])
    const stockView=createStockCamera(width,height)
    const [scenery,reflection]=gpu.resize()
    const material=weather.bind([scenery,trees.canopy,gpu.terrainDepth().createView()])
    waves.resize(reflection)
    if(options.worldEffect){
      worldLayer=await options.worldEffect({device:gpu.device,land})
      gpu.installWorldLayer(worldLayer)
    }
    function skyAndSea(pass) {
      pass.setPipeline(weather.program)
      pass.setBindGroup(1,material)
      pass.draw(3)
      waves.draw(pass)
    }
    return {
      driver:'Ridge WebGPU / WGSL',
      adapter:Object.fromEntries(['vendor','architecture','device','description','isFallbackAdapter'].map(k=>[k,gpu.adapterInfo?.[k]??null])),
      barrier:'GPUQueue.onSubmittedWorkDone; upstream may read back on fallback adapters',
      reset(){gpu.resetHistory()},
      setWorldGraph:gpu.setWorldGraph,
      setRenderLane:gpu.setRenderLane,
      heightAt:terrainHeight(land),
      interactiveSupported:gpu.interactiveSupported,
      liveMeter:gpu.liveMeter,
      gpuSamples:gpu.gpuSamples,
      world:worldLayer ? {anchors:worldLayer.anchors,mudAnchor:worldLayer.mudAnchor,profile:worldLayer.profile} : null,
      async prepareOpeningView({pose,clock,worldTick,onProgress}){
        onProgress?.('Submitting the authored Ridge opening view…')
        await this.frame(pose,clock)
        return {stage:'authored-ridge-opening/1',worldTick}
      },
      async frame(pose,t,flags) {
        if(gpuError)throw gpuError
        if(flags?.presentPermit&&!flags.presentPermit())return {submitted:false,paused:true,cpuEncodeMs:null,gpuMs:null}
        const interactive=Boolean(flags?.interactive),perf=flags?.perf,checkedDepth=perf?gpu.inFlightDepth():null
        if(interactive&&!gpu.canPresentInteractive())return {submitted:false,backpressure:gpu.interactiveSupported,queueDepth:gpu.inFlightDepth(),cpuEncodeMs:null,gpuMs:null}
        const nextFlags={...flags,...(interactive?{cpuStarted:performance.now()}:null),reportSubmit:Boolean(perf)}
        const view=nativeView&&gpu.residentActive()?nativeView:stockView
        const measure=(name,fn)=>perf?perf.span(name,fn):fn()
        const counters=perf?{}:null
        const {camera,clip,uniforms}=measure('Camera uniforms',()=>view.prepare(pose,t))
        const forestDraw=measure('Ridge forest visibility / packets',()=>trees.draw(clip,counters))
        const grassDraw=measure('Ridge meadow tile staging',()=>grass(camera,counters))
        const wrap=(name,draw)=>perf?pass=>perf.span(name,()=>draw(pass)):draw
        const encode=()=>gpu.draw(uniforms,[wrap('Terrain draw commands',land.draw),wrap('Forest draw commands',forestDraw),
          wrap('Meadow draw commands',grassDraw)],[skyAndSea],nextFlags)
        const data=await measure('Main draw encode + submit (includes child markers)',encode)
        if(gpuError)throw gpuError
        return perf?{...data,queueDepth:checkedDepth,perfCounters:counters}:data
      },
      dispose(){gpu.liveMeter?.close();worldLayer?.dispose();gpu.device.destroy()}
    }
  } catch(e) {gpu.liveMeter?.close();worldLayer?.dispose();gpu.device.destroy();throw e}
}
