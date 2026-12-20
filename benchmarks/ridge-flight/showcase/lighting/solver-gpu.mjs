import {pageUpload} from '../page-upload.mjs'
import {GI_AXIS,GI_SKY,GI_SUN,LIGHT_GRID,lightOrigin} from './transport.mjs'
import shader from './solver.wgsl?raw'
import sampling from './sample.wgsl?raw'

export const worldIrradianceOptions=Object.freeze({side:LIGHT_GRID.side,source:sampling})
export async function createWorldIrradiance(gpu,region,cloud,flora,{prebuilt=null}={}){
  const {device,worldLighting}=gpu
  const shaderModule=device.createShaderModule({label:'terrain radiance 2 bounce',code:shader})
  const info=await shaderModule.getCompilationInfo()
  const errorMessage=info.messages.find(m=>m.type==='error')
  if(errorMessage)throw Error('Terrain irradiance line '+errorMessage.lineNum+': '+errorMessage.message)
  const passes=await Promise.all(['illuminate','gatherOnce','gatherTwice'].map(entryPoint=>device.createComputePipelineAsync({
    label:entryPoint,layout:'auto',compute:{entryPoint,module:shaderModule}
  })))
  const sampler=device.createSampler()
  const props=device.createBuffer({size:64,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
  const worker=prebuilt?null:new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'})
  if(worker&&region.ridgeGrid)worker.postMessage({ridgeGrid:region.ridgeGrid})
  const words=new Uint32Array(16),scalars=new Float32Array(words.buffer)
  scalars.set(GI_AXIS,4);scalars.set(GI_SUN,8);scalars.set(GI_SKY,12)
  let inbox=prebuilt,underway=null,ready=null,last=-1,err=null,finished=null,waiting=null,serial=0
  // This is a streamed CPU worker, not a measure of hardware occupancy.
  const journal=[]
  const clock=()=>performance.now()
  const notify=()=>{finished?.();finished=null;waiting=null}
  function request(want){
    const job=++serial
    underway={want,job,requestedAt:clock()};waiting=new Promise(resolve=>{finished=resolve})
    worker.postMessage({seed:region.seed,profile:region.profile,origin:want,flora:!!flora,job})
  }
  if(worker){
    worker.onmessage=({data})=>{
      if(data.error)err=Error(data.error)
      else{
        inbox=data
        if(underway?.job===data.job&&Number.isFinite(data.workerComputeMs)){
          journal.push({id:data.job,worker:'Ridge/terrain diffuse preparation',origin:data.origin,
            workerComputeMs:data.workerComputeMs,requestToResultMs:clock()-underway.requestedAt,sites:data.count})
          if(journal.length>1024)journal.shift()
        }
      }
      underway=null;notify()
    }
    worker.onerror=e=>{err=Error(e.message);underway=null;notify()}
  }
  function upload(p,transfer=null){
    if(p.side!==LIGHT_GRID.side||p.maxLinks!==LIGHT_GRID.maxLinks||p.count<p.base||
      p.site.length!==p.count*12||p.links.length!==p.count*LIGHT_GRID.maxLinks*2)throw Error('Incomplete two-bounce lighting page')
    const sites=transfer?.sites.buffer??gpu.buffer(p.site,GPUBufferUsage.STORAGE)
    const links=transfer?.links.buffer??gpu.buffer(p.links,GPUBufferUsage.STORAGE)
    const a=device.createBuffer({size:p.count*16,usage:GPUBufferUsage.STORAGE}),b=device.createBuffer({size:p.count*16,usage:GPUBufferUsage.STORAGE})
    const cfg={buffer:props},bs={buffer:sites},bl={buffer:links},oa={buffer:a},ob={buffer:b}
    const bindings=[
      [[0,cfg],[1,bs],[3,cloud.shadow],[4,sampler],[5,oa]],
      [[0,cfg],[2,bl],[5,oa],[6,ob]],
      [[0,cfg],[1,bs],[2,bl],[6,ob],[7,worldLighting.volume]]
    ]
    const groups=passes.map((pass,i)=>device.createBindGroup({layout:pass.getBindGroupLayout(0),
      entries:bindings[i].map(([binding,resource])=>({binding,resource}))}))
    ready?.dispose()
    ready={origin:p.origin,span:p.span,siteCount:p.count,grid:p.side,maxLinks:p.maxLinks,groups,firstTick:null,
      dispose(){[sites,links,a,b].forEach(v=>v.destroy())}}
    last=-1
  }
  let transfer=null,lastX=0,lastZ=0
  const stats={bytes:0,chunks:0,pages:0,discarded:0,maxOffset:0}
  const away=p=>Math.max(Math.abs(lastX-p[0]-LIGHT_GRID.span/2),Math.abs(lastZ-p[1]-LIGHT_GRID.span/2))
  function cancelTransfer(){
    transfer?.sites.buffer?.destroy();transfer?.links.buffer?.destroy();transfer=null
  }
  function pump(){
    if(err)throw err
    if(!inbox)return false
    if(away(inbox.origin)>=200){
      cancelTransfer();inbox=null;stats.discarded++;return true
    }
    transfer??={sites:pageUpload(device,[inbox.site],GPUBufferUsage.STORAGE),
      links:pageUpload(device,[inbox.links],GPUBufferUsage.STORAGE)}
    const next=transfer.sites.done?transfer.links:transfer.sites
    if(!next.done){stats.bytes+=next.step();stats.chunks++;return true}
    upload(inbox,transfer);transfer=null;inbox=null;stats.pages++
    return true
  }
  return {
    pump,streamStats:()=>({...stats}),
    waitFor(pose){
      cancelTransfer()
      if(err)throw err
      if(!worker)return null
      const target=lightOrigin(pose[0],pose[2]),same=v=>v?.origin[0]===target[0]&&v?.origin[1]===target[1]
      if(same(inbox)){upload(inbox);inbox=null}
      if(same(ready))return null
      if(!underway)request(target)
      return waiting
    },
    step(pose,t,stream=false){
      if(err)throw err
      const [x,,z]=pose,want=lightOrigin(x,z)
      lastX=x;lastZ=z
      if(inbox&&(!stream||!ready)){
        cancelTransfer()
        if(away(inbox.origin)<200)upload(inbox)
        inbox=null
      }
      if(worker&&!underway&&!inbox&&(!ready||away(ready.origin)>112)){
        request(want)
      }
      if(!ready)return {ready:false,profile:LIGHT_GRID.id}
      if(stream)stats.maxOffset=Math.max(stats.maxOffset,away(ready.origin))
      ready.firstTick??=Math.floor(t*120+1e-5)
      const tag=Math.floor(t*8)
      if(last!==tag){
        last=tag
        words.set([ready.siteCount,ready.grid,ready.maxLinks,0])
        device.queue.writeBuffer(props,0,words)
        const commands=device.createCommandEncoder()
        for(const [i,p] of passes.entries()){
          const pass=commands.beginComputePass({label:i===0?'Patch emitters':i===1?'Terrain diffuse bounce one':'Terrain diffuse bounce two'})
          pass.setPipeline(p);pass.setBindGroup(0,ready.groups[i])
          pass.dispatchWorkgroups(Math.ceil((i===2?ready.grid**2:ready.siteCount)/64));pass.end()
        }
        device.queue.submit([commands.finish()])
        device.queue.writeBuffer(worldLighting.params,0,new Float32Array([...ready.origin,ready.span,LIGHT_GRID.edge]))
      }
      return {ready:true,origin:ready.origin,siteCount:ready.siteCount,profile:LIGHT_GRID.id,ageTicks:Math.floor(t*120+1e-5)-ready.firstTick}
    },
    workerReceipt:()=>journal.slice(),
    dispose(){cancelTransfer();worker?.terminate();notify();ready?.dispose();props.destroy()}
  }
}
