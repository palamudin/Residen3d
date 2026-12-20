import {cloudRatio,cloudSun} from '../cloud-field.mjs'
import {cooperate} from '../../flight/load-tasks.mjs'

// All distances, 256² FFT stages and 512² foam/caustics fields use the
// author's pinned kernel data and dispatch shape. No second sea solver.
const WAVE=[32,32,3],C2=65536
const float4=16
const profile=Object.freeze({name:'clearwater-fft/1',cascades:[4.6,37,293],grid:256,seed:7,
  fftAxes:2,foamCells:512,causticsCells:512,physicsHz:60,hydration:'continuous open-ocean FFT; no shoreline simulation'})
export async function initializeOpenOcean(device,preset,artifacts,runtimeFactory){
  let err=null
  const runtime=await runtimeFactory({device,backend:'webgpu',uniformCapacity:262144,onError:error=>{err=error}})
  try{
    const kernels={}
    for(const [name,data] of Object.entries(artifacts)){
      const kernel=await runtime.kernel(data),bindings=new Map()
      kernels[name]=(resources,scalars={})=>{
        const key=kernel.artifact.metadata.bindings.map(b=>resources[b.name].id).join(':')
        if(!bindings.has(key))bindings.set(key,kernel.bind(resources,scalars))
        else bindings.get(key).setScalars(scalars)
        return bindings.get(key)
      }
    }
    const fresh=n=>runtime.createBuffer(n)
    const fft=[fresh(3*C2*float4),fresh(3*C2*float4)],chop=[fresh(3*C2*float4),fresh(3*C2*float4)]
    const seed=fresh(3*C2*8),scales=fresh(3*4),rows=fresh(768*4)
    const spectralEnergy=fresh(new Float32Array(3*C2).fill(1))
    const linearSurface=fresh(3*C2*float4),surface=fresh(6*C2*float4),weather=fresh(2*float4)
    const foam=[fresh(3*262144*float4),fresh(3*262144*float4)]
    const photons=fresh(512*512*3*4),caustics=fresh(512*512*float4)
    const params=device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
    const dispatch=(batch,name,b,u,w)=>batch.dispatch(kernels[name](b,u),w)
    const boot=runtime.batch()
    dispatch(boot,'seed_spectrum',{seed},{seedValue:profile.seed},WAVE)
    dispatch(boot,'spectrum_rows',{seed,rows},{},[12,1,1])
    dispatch(boot,'spectrum_norm',{rows,scales},{},[1,1,1])
    boot.submit()
    let tick=-1,index=0,ready=false,closed=false
    const wind=9.5,depth=1.6,energy=1,cover=cloudRatio(preset).cover
    const [lightX,lightY,lightZ]=cloudSun()
    function transform(batch,output){
      let source=0
      for(let axis=0;axis<2;axis++)for(let p=1;p<256;p*=2){
        dispatch(batch,'fft_pass',{input:output[source],output:output[1-source]},{p,axis,sign:1},WAVE)
        source=1-source
      }
      return output[source]
    }
    function wave(time,x,z){
      const batch=runtime.batch()
      dispatch(batch,'weather_update',{weather},{age:-1,direction:.64,strength:1,wind,rain:0,clouds:cover,dt:1/60,camX:x,camZ:z},[1,1,1])
      dispatch(batch,'evolve_spectrum',{seed,scales,output:fft[0],weather,spectralEnergy},{time,sea:energy,depth,weatherDt:1/60},WAVE)
      dispatch(batch,'chop_spectrum',{input:fft[0],output:chop[0]},{sea:energy},WAVE)
      const chopImage=transform(batch,chop),heightImage=transform(batch,fft)
      dispatch(batch,'resolve_surface',{input:heightImage,surface:linearSurface},{},WAVE)
      dispatch(batch,'chop_surface',{input:linearSurface,displacement:chopImage,surface},{},WAVE)
      dispatch(batch,'ocean_foam',{surface,displacement:chopImage,previous:foam[index],next:foam[1-index],weather},{dt:1/60},[64,64,1])
      index=1-index
      batch.submit()
    }
    return {
      get surfaceTick(){return ready?tick:null},
      profile,params,surface:surface.gpuBuffer,foam:foam.map(b=>b.gpuBuffer),caustics:caustics.gpuBuffer,
      async advance(target,x,z,{signal,progress}={}){
        if(closed)throw Error('Ocean FFT session closed')
        if(err)throw err
        if(!Number.isSafeInteger(target)||target<0||target<tick)throw Error('Restart the replay for an earlier FFT ocean tick')
        const old=tick
        while(tick<target){
          if(closed)throw Error('Ocean FFT session closed')
          signal?.throwIfAborted()
          for(let limit=Math.min(target,tick+6);tick<limit;){wave(++tick/60,x,z)}
          if(tick<target){
            progress?.('Warming exact FFT and foam history: '+tick+' / '+target)
            await runtime.idle()
            await cooperate(signal)
          }
        }
        if(!ready||tick!==old){
          const batch=runtime.batch()
          dispatch(batch,'clear_caustics',{photons},{},[64,64,1])
          dispatch(batch,'trace_caustics',{surface,photons},{depth,lightX,lightY,lightZ},[128,128,1])
          dispatch(batch,'filter_caustics',{photons,caustics},{},[64,64,1])
          batch.submit()
          device.queue.writeBuffer(params,0,new Float32Array([tick/60,index,depth,1]))
          ready=true
        }
        return {profile:profile.name,tick,foamBuffer:index,prepared:tick-old,cascades:profile.cascades}
      },
      release(){closed=true;params.destroy();runtime.dispose()}
    }
  }catch(e){runtime.dispose();throw e}
}
