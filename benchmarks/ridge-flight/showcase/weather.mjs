import weather from './weather.wgsl?raw'
import surface from './ocean/surface.wgsl?raw'
import visibility from './ocean/visibility.wgsl?raw'
import solver from './ocean/height-solve.wgsl?raw'
import {contactWeather} from './lighting/contact-gpu.mjs'
import {withOpenOcean} from './ocean/weather-adapter.mjs'

export const oceanShader=surface+'\n'+solver
export const seaPass='FFT wave packing and visibility'

// Keep group 1 in the same order in Ridge and on the generated coast.
// Irradiance, contact and refraction retain all four MSAA samples.
export function weatherPipeline(gpu,headroom,shared,shore=false,shelf=false){
  const maps=5+Number(!!gpu.ocean)+Number(shared)+Number(shelf)
  const source=gpu.ocean?withOpenOcean(weather,shared,shore,shelf):weather
  return gpu.pipeline('weather',contactWeather(source,maps,headroom),[],maps+2)
}
export function bindWeather(weather,gpu,scene,reflection,clouds,contact,depth,sea,shelf=null){
  return weather.bind([scene,reflection,clouds.sky,clouds.sea,clouds.stop,
    ...(gpu.ocean?[clouds.shadow]:[]),...(sea?[sea.view]:[]),...(shelf?[shelf.createView()]:[]),contact.view,gpu.ambientFractions(),depth])
}

export async function createSeaVisibility(gpu,canvas,contact,depth,reuseWaves=false){
  const {device,ocean}=gpu,{width,height}=canvas
  const count=3*256*256
  if(!(ocean?.surface?.size>=count*16))throw Error('Expected three 256² FFT cascades')
  const module=device.createShaderModule({label:seaPass,code:visibility+'\n'+solver})
  const error=(await module.getCompilationInfo()).messages.find(m=>m.type==='error')
  if(error)throw Error(seaPass+' line '+error.lineNum+' '+error.message)
  const pipeline=entryPoint=>device.createComputePipelineAsync({label:entryPoint,layout:'auto',
    compute:{module,entryPoint}})
  const [pack,classify]=await Promise.all([pipeline('packWaves'),pipeline('classifySea')])
  const cells=device.createBuffer({label:'Periodic FFT height cells',size:count*16,usage:GPUBufferUsage.STORAGE})
  const peak=device.createBuffer({label:'FFT height bound',size:4,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST})
  const texture=device.createTexture({label:'FFT distance bytes',size:[width,height],format:'rgba8unorm',
    usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING})
  function dispose(){texture.destroy();cells.destroy();peak.destroy()}
  try{
    const view=texture.createView()
    const buffer=(binding,resource)=>({binding,resource:{buffer:resource}})
    const bind=(pipe,entries)=>device.createBindGroup({layout:pipe.getBindGroupLayout(0),entries})
    const fields=bind(pack,[buffer(3,peak),buffer(5,cells),buffer(7,ocean.surface)])
    const rays=bind(classify,[buffer(0,contact.cameraBuffer),{binding:1,resource:depth},
      {binding:2,resource:view},buffer(4,peak),buffer(6,cells)])
    // A 60 Hz wave surface often feeds two different camera poses. The
    // packed heights and max are immutable until the next ocean dispatch.
    // Never reuse the camera/depth classification or skip a visibility pass.
    let packedTick=null,pendingTick=null
    return {view,dispose,bytes:count*16+4+width*height*4,
      submitted(){packedTick=pendingTick},
      encode(encoder){
        const tick=ocean.surfaceTick
        pendingTick=reuseWaves&&Number.isSafeInteger(tick)&&tick>=0?tick:null
        const rebuild=pendingTick===null||pendingTick!==packedTick
        if(rebuild)encoder.clearBuffer(peak)
        const pass=encoder.beginComputePass({label:seaPass})
        if(rebuild){
          pass.setPipeline(pack);pass.setBindGroup(0,fields);pass.dispatchWorkgroups(256)
        }
        pass.setPipeline(classify);pass.setBindGroup(0,rays)
        pass.dispatchWorkgroups(Math.ceil(width/8),Math.ceil(height/8))
        pass.end()
      }}
  }catch(error){dispose();throw error}
}
