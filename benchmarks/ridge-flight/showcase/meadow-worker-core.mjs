import {createRegion} from './region.mjs'
import {meadowPatch} from './grass-patch.mjs'
import {MESH_SLOT} from './meadow-layout.mjs'
const F=MESH_SLOT
export function meadowWorker(send){
  let id=-1,base=0,control=null,output=null,region=null
  return data=>{
    try{
      if(data.kind==='init'){
        if(control||!Number.isInteger(data.id)||data.id<0||!(data.mem instanceof SharedArrayBuffer)||
          !(data.share instanceof SharedArrayBuffer))throw Error('Invalid shared grass worker setup')
        id=data.id;base=id*F.stride
        control=new Int32Array(data.mem)
        output=new Float32Array(data.share,id*data.slot*4,data.slot)
        if(Atomics.compareExchange(control,base+F.owner,0,id+1)!==0)throw Error('Already owned grass span')
        send({kind:'ready',id,isolated:globalThis.crossOriginIsolated===true});return
      }
      if(id<0||data.kind!=='run'||Atomics.load(control,base+F.state)!==F.busy||Atomics.load(control,base+F.job)!==data.job)
        throw Error('Invalid expanded grass span job')
      if(!region||region.seed!==data.seed||region.profile!==data.profile)region=createRegion(data.seed,data.profile)
      const t=performance.now()
      const result=meadowPatch(region,...data.anchor,{rowStart:data.rowStart,rowStop:data.rowStop,out:output,tiled:data.tiled})
      Atomics.store(control,base+F.floats,result.blades.length)
      Atomics.store(control,base+F.candidates,result.candidates)
      Atomics.add(control,base+F.jobs,1)
      Atomics.store(control,base+F.state,F.done)
      send({kind:'done',id,job:data.job,computeMs:performance.now()-t,blocks:result.blocks,heads:result.heads},[result.heads.buffer])
    }catch(e){send({kind:'error',id,message:e.message})}
  }
}
