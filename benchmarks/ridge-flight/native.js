import { Matrix4, PerspectiveCamera, WebGPUCoordinateSystem } from 'three'
import { openGPU } from './vendor/ridge/src/coast/gpu.js?resident-bench'
import { buildLand } from './vendor/ridge/src/coast/land.js'
import { forest } from './vendor/ridge/src/coast/forest.js'
import { sea } from './vendor/ridge/src/coast/sea.js'
import { meadow } from './vendor/ridge/src/coast/meadow.js'
import weatherShader from './vendor/ridge/src/coast/weather.wgsl?raw'
import { applyPose, near,far } from './route.js'
import {authorBeach} from './world/author-view.mjs'

export async function nativeBackend(canvas, options = {}) {
  const {width,height}=canvas
  const gpu=await openGPU(canvas, options)
  if(!gpu)throw new Error('Native Ridge needs WebGPU. Try Chrome/Edge with hardware acceleration enabled.')
  let gpuError
  gpu.device.addEventListener('uncapturederror',event=>{gpuError=event.error})
  gpu.device.lost.then(info=>{if(info.reason!=='destroyed')gpuError=new Error('WebGPU device lost: '+info.message)})
  let worldLayer
  try {
    const [land,weather]=await Promise.all([buildLand(gpu),gpu.pipeline('weather',weatherShader,[],2)])
    const waves=await sea(gpu,land.shore)
    const [trees,grass]=await Promise.all([forest(gpu,land.stands),meadow(gpu,land.heights)])
    const camera=new PerspectiveCamera(50,width/height,near,far)
    camera.coordinateSystem=WebGPUCoordinateSystem
    const clip=new Matrix4(),inverse=new Matrix4(),uniforms=new Float32Array(40)
    const [scenery,reflection]=gpu.resize()
    const material=weather.bind([scenery,trees.canopy,gpu.terrainDepth().createView()])
    waves.resize(reflection)
    if(options.worldEffect){
      worldLayer=await options.worldEffect({device:gpu.device,land,colorFormat:gpu.colorFormat})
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
      setWorldVisual:gpu.setWorldVisual,
      getAuthorBeach:()=>authorBeach(land),
      gpuSamples:gpu.gpuSamples,
      world:worldLayer ? {anchors:worldLayer.anchors,profile:worldLayer.profile} : null,
      async frame(pose,t,flags) {
        if(gpuError)throw gpuError
        applyPose(camera,pose)
        clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
        inverse.copy(camera.matrixWorld).setPosition(0,0,0).multiply(camera.projectionMatrixInverse)
        uniforms.set(clip.elements)
        uniforms.set(inverse.elements,16)
        camera.position.toArray(uniforms,32)
        uniforms.set([t,width,height,1,camera.projectionMatrix.elements[5]],35)
        const data=await gpu.draw(uniforms,[land.draw,trees.draw(clip),grass(camera)],[skyAndSea],flags)
        if(gpuError)throw gpuError
        return data
      },
      dispose(){worldLayer?.dispose();gpu.device.destroy()}
    }
  } catch(e) {worldLayer?.dispose();gpu.device.destroy();throw e}
}
