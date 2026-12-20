import {CLOUD,prepareCloudTextures,cloudRatio,cloudSun} from './cloud-field.mjs'
import {SUPPORT_SIZE,prepareCloudSupport} from './cloud-support.mjs'
import shader from './cloud-kernel.wgsl?raw'
import {cloudBaseProfile} from './cloud-underbase.mjs'
import {cooperate} from '../flight/load-tasks.mjs'

export async function createCloudLayer(device,region,width,height,preset,{baseline=false,fullResolution=false,separateSkyHistory=false,baseVariant=null,headroom=false,cloudSDF=false,signal}={}){
  const mode=cloudRatio(preset,baseline),sun=cloudSun(),baseProfile=cloudBaseProfile(baseVariant)
  const sh=device.createShaderModule({label:'Tarmac optical cloud transport',code:shader})
  const info=await sh.getCompilationInfo()
  const invalid=info.messages.find(x=>x.type==='error')
  if(invalid)throw Error('Tarmac cloud port line '+invalid.lineNum+': '+invalid.message)
  const [ray,sunPass]=await Promise.all(['rayField','sunMap'].map(entryPoint=>{
    const special=baseProfile.pipeline(entryPoint)
    const compute=headroom||cloudSDF?{module:sh,entryPoint,constants:{...special.constants,CLOUD_SKIP_EMPTY_SUPPORT:1,
      ...(cloudSDF?{CLOUD_SUPPORT_SDF:1}:null)}}:
      {module:sh,entryPoint,...special}
    return device.createComputePipelineAsync({
      label:entryPoint==='rayField'?'Tarmac supported volume ray and water reflection':'Tarmac cloud-to-ground transmission',
      layout:'auto',compute
    })
  }))
  const source=await prepareCloudTextures(cooperate,signal)
  const support=cloudSDF?await prepareCloudSupport(source,preset,{baseline,fold:baseProfile.description.baseRelief},cooperate,signal):null
  const create=(label,w,h=1,d=1,kind='2d',format='rgba8unorm',levels=1,storage=false)=>
    device.createTexture({label,dimension:kind,size:[w,h,d],format,mipLevelCount:levels,
      usage:GPUTextureUsage.TEXTURE_BINDING|(storage?GPUTextureUsage.STORAGE_BINDING:GPUTextureUsage.COPY_DST)})
  const v=create('Tarmac 3D billow & pore density',CLOUD.volumeSize,CLOUD.volumeSize,CLOUD.volumeSize,'3d','rgba8unorm',source.volume.length)
  const weatherSize=support?SUPPORT_SIZE:CLOUD.weatherSize
  const w=create('Tarmac 2D weather dispersion',weatherSize,weatherSize,1,'2d','rgba8unorm',support?2:1)
  for(const [m,level] of source.volume.entries())device.queue.writeTexture({texture:v,mipLevel:m},level.data,
    {bytesPerRow:level.size*4,rowsPerImage:level.size},[level.size,level.size,level.size])
  if(support)device.queue.writeTexture({texture:w},support,{bytesPerRow:SUPPORT_SIZE*4},[SUPPORT_SIZE,SUPPORT_SIZE])
  device.queue.writeTexture(support?{texture:w,mipLevel:1}:{texture:w},source.weather,{bytesPerRow:CLOUD.weatherSize*4},[CLOUD.weatherSize,CLOUD.weatherSize])
  const target=(label,w,h)=>create(label,w,h,1,'2d','rgba16float',1,true)
  const div=fullResolution?1:2,dw=Math.ceil(width/div),dh=Math.ceil(height/div),sn=CLOUD.shadowSize
  const sky=target('Cloud radiance + transmission to geometry',dw,dh)
  const sea=target('Cloud radiance from sea reflection',dw,dh)
  const shadow=target('Cloud transmitted sun',sn,sn)
  const stop=target('Cloud integration endpoint',dw,dh),stopView=stop.createView()
  const skyView=sky.createView(),seaView=sea.createView(),shadowView=shadow.createView()
  const data=new Float32Array(32),settings=device.createBuffer({size:data.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  const ground=device.createBuffer({size:sn*sn*4,usage:GPUBufferUsage.STORAGE,mappedAtCreation:true})
  const samples=new Float32Array(ground.getMappedRange()),step=region.size/sn
  try{
    for(let y=0;y<sn;y++){
      for(let x=0;x<sn;x++)samples[y*sn+x]=region.heightAt(region.x0+(x+.5)*step,region.z0+(y+.5)*step)
      if(y%16===15)await cooperate(signal)
    }
  }catch(error){
    ground.destroy()
    settings.destroy()
    for(const texture of [v,w,sky,sea,shadow,stop])texture.destroy()
    throw error
  }
  ground.unmap()
  const sampler=device.createSampler({addressModeU:'repeat',addressModeV:'repeat',addressModeW:'repeat',minFilter:'linear',magFilter:'linear',mipmapFilter:'linear'})
  const group=(pipeline,which,resources)=>device.createBindGroup({layout:pipeline.getBindGroupLayout(which),
    entries:resources.map((resource,binding)=>({resource,binding}))})
  const base=[{buffer:settings},sampler,w.createView(),v.createView()]
  const sunInput=group(sunPass,0,base)
  const sunOutput=group(sunPass,1,[shadowView,{buffer:ground}])
  let last=-1,rayGroup=null
  return {
    description:{id:(baseline?CLOUD.id+'/uniform-march':CLOUD.id)+baseProfile.suffix,preset:mode.name,lowBaseMeters:CLOUD.min,
      ...baseProfile.description,...(headroom||cloudSDF?{emptySupportEarlyOut:true}:null),
      ...(support?{cloudSDF:true,cloudSupportBytes:support.byteLength}:null),coverage:mode.cover,erosion:CLOUD.erosion,opticalAmbient:true,
      screen:[dw,dh],sunSteps:CLOUD.sunSteps,viewSteps:CLOUD.primarySteps,ambientSource:'Tarmac optical depth',shadowSteps:CLOUD.shadowSteps,
      integration:baseline?'uniform aligned midpoint':'fixed metre cells + footprint LOD',skyHistory:!separateSkyHistory},
    sky:skyView,sea:seaView,shadow:shadowView,stop:stopView,
    bindDepth(view){rayGroup=group(ray,0,[...base,skyView,seaView,view,stopView])},
    frame(uniforms){
      data.set(uniforms.subarray(16,36))
      const t=uniforms[35],shadowTick=Math.floor(t*8),old=shadowTick/8
      data.set(sun,20);data[23]=mode.cover
      data.set([mode.flatness,CLOUD.erosion,Number(preset===1&&!baseline),old,8.,-1.6,.5,Number(baseline)],24)
      device.queue.writeBuffer(settings,0,data)
      if(last!==shadowTick){
        last=shadowTick
        // This work deliberately precedes opaque rendering because the
        // terrain pass needs stable absolute-world sun transmittance.
        const enc=device.createCommandEncoder()
        const pass=enc.beginComputePass({label:'Cloud solar transmission'})
        pass.setPipeline(sunPass);pass.setBindGroup(0,sunInput);pass.setBindGroup(1,sunOutput)
        pass.dispatchWorkgroups(Math.ceil(sn/8),Math.ceil(sn/8));pass.end()
        device.queue.submit([enc.finish()])
      }
    },
    encode(encoder){
      if(!rayGroup)throw Error('Cloud transport has no opaque depth attachment')
      const pass=encoder.beginComputePass({label:'Cloud view and sea radiation'})
      pass.setPipeline(ray);pass.setBindGroup(0,rayGroup)
      pass.dispatchWorkgroups(Math.ceil(dw/8),Math.ceil(dh/8));pass.end()
    },
    dispose(){for(const item of [v,w,sky,sea,shadow,stop,settings,ground])item.destroy()}
  }
}
