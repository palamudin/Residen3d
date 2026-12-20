// Based on the benchmark submission journal, but with small reusable async
// readback banks. Never maps on the render loop or labels timers occupancy.
export const GPU_TIMING_SCOPE='GPU render/compute pass timestamps; excludes uploads, copies, queue waits and display presentation'
const CAP=64, BATCH=12, BANKS=3
const align=n=>Math.ceil(n/256)*256
export function gpuPair(begin,end,seen=null){
  if(begin===undefined||end===undefined||begin===0n&&end===0n)return {status:'missing-pair',nanos:null}
  if(end<begin||end-begin>BigInt(Number.MAX_SAFE_INTEGER))return {status:'invalid',nanos:null}
  if(end===begin)return {status:'quantized-zero',nanos:0}
  const key=begin+':'+end
  if(seen?.has(key))return {status:'repeated',nanos:null}
  seen?.add(key)
  return {status:'valid',nanos:Number(end-begin)}
}

export function createLiveGpuMeter(device,{timestamps=false,reason=null,cap=CAP,batch=BATCH,banks=BANKS,now=()=>performance.now()}={}){
  if(!Number.isInteger(cap)||!Number.isInteger(batch)||!Number.isInteger(banks)||cap<1||batch<1||banks<1||
    cap*batch*2>4096||banks>4)throw Error('Invalid live GPU readback limit')
  const q=device.queue,rawEncoder=device.createCommandEncoder.bind(device),rawSubmit=q.submit.bind(q)
  const stride=align(cap*16),slots=[],undo=[],cmds=new WeakMap(),pending=new Set()
  let available=timestamps,why=reason??(available?null:'timestamp-query not exposed'),installed=false,closed=false
  let current=null,fill=null,submission=0,lastFrame=-1,resolve=null,readbacks=0,saturated=0,paired=0
  const recentPairs=new Set(),pairRing=new Array(8192)
  function remember(view,item,row){
    for(const p of row.passes){
      if(p.status!=='pending')continue
      const at=item.offset+p.slot*16
      let a,b
      if(view){a=view.getBigUint64(at,true);b=view.getBigUint64(at+8,true)}
      const result=gpuPair(a,b)
      if(result.status==='valid'){
        const key=a+':'+b
        if(recentPairs.has(key)){result.status='repeated';result.nanos=null}
        else{
          const index=paired%pairRing.length
          if(paired>=pairRing.length)recentPairs.delete(pairRing[index])
          recentPairs.add(key);pairRing[index]=key;paired++
        }
      }
      Object.assign(p,result)
    }
    row.readbackPending=false
  }
  function flush(){
    if(!fill||fill.used===0)return
    const bank=fill;fill=null;bank.state='mapping'
    try{
      const enc=rawEncoder({label:'Live timestamp journal copy (unprofiled)'})
      for(const item of bank.rows)enc.resolveQuerySet(bank.set,item.query,item.count,resolve,item.offset)
      enc.copyBufferToBuffer(resolve,0,bank.read,0,stride*bank.used)
      rawSubmit([enc.finish()])
      readbacks++
    }catch(e){
      available=false;why='Timestamp collection failed: '+e.message
      for(const item of bank.rows)remember(null,item,item.row)
      bank.state='free';bank.rows.length=0;bank.used=0
      return
    }
    const done=Promise.resolve().then(()=>bank.read.mapAsync(GPUMapMode.READ)).then(()=>{
      if(!closed)try{
        const view=new DataView(bank.read.getMappedRange())
        for(const item of bank.rows)remember(view,item,item.row)
      }finally{bank.read.unmap()}
    }).catch(e=>{
      if(!closed){available=false;why='Timestamp readback unavailable: '+e.message}
      for(const item of bank.rows)remember(null,item,item.row)
    }).finally(()=>{
      bank.state='free';bank.rows.length=0;bank.used=0;pending.delete(done)
    })
    pending.add(done)
  }
  function bankSlot(){
    if(!available)return null
    if(fill)return fill
    let bank=slots.find(x=>x.state==='free')
    if(!bank&&slots.length<banks){
      const i=slots.length
      let set,read
      try{
        resolve??=device.createBuffer({label:'Live pass timing resolve',size:stride*batch,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC})
        set=device.createQuerySet({label:'Live pass timings bank '+i,type:'timestamp',count:cap*batch*2})
        read=device.createBuffer({label:'Live pass readback bank '+i,size:stride*batch,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
        bank={i,set,read,state:'free',used:0,rows:[],epoch:0};slots.push(bank)
      }catch(e){set?.destroy();read?.destroy();available=false;why='Timestamp allocation unavailable: '+e.message;return null}
    }
    if(!bank){saturated++;return null}
    bank.state='filling';bank.epoch++
    return fill=bank
  }
  function bind(obj,key,fn){
    const before=Object.getOwnPropertyDescriptor(obj,key)
    Object.defineProperty(obj,key,{value:fn,writable:true,configurable:true})
    undo.push(()=>before?Object.defineProperty(obj,key,before):delete obj[key])
  }
  function unbind(){while(undo.length)undo.pop()();installed=false}
  function install(){
    if(installed||closed)return installed
    try {
      bind(device,'createCommandEncoder',(desc)=>{
        if(!current)return rawEncoder(desc)
        const owned=current,raw=rawEncoder(desc),passes=[]
        return new Proxy(raw,{get(target,key){
          const fn=Reflect.get(target,key,target)
          if(typeof fn!=='function')return fn
          if(key==='finish')return (...args)=>{
            const out=Reflect.apply(fn,target,args)
            cmds.set(out,{frame:owned.id,label:desc?.label??null,passes})
            return out
          }
          if(key==='beginComputePass'||key==='beginRenderPass')return (spec,...rest)=>{
            if(current!==owned)return Reflect.apply(fn,target,[spec,...rest])
            const status=(!available?'unavailable':!owned.bank?'readback-busy':spec?.timestampWrites?'conflict':owned.used>=cap?'capped':'pending')
            const slot=status==='pending'?owned.used++:null
            const p={id:owned.id+'/'+owned.passes.length,name:spec?.label??owned.phase,phase:owned.phase,
              kind:key==='beginComputePass'?'compute':'raster',submissionId:null,status,nanos:null,slot,query:null}
            let actual=spec
            if(slot!==null){
              const {bank}=owned,index=(bank.used*cap+slot)*2
              p.query=[bank.i,bank.epoch,index]
              actual={...spec,timestampWrites:{querySet:bank.set,beginningOfPassWriteIndex:index,endOfPassWriteIndex:index+1}}
            }
            const pass=Reflect.apply(fn,target,[actual,...rest]);owned.passes.push(p);passes.push(p)
            return pass
          }
          return fn.bind(target)
        }})
      })
      bind(q,'submit',items=>{
        if(!current)return rawSubmit(items)
        const commands=Array.from(items),out=rawSubmit(commands),id=++submission,at=now()
        const row={id,at,label:current.phase,commandBuffers:commands.length,foreign:0,passIds:[]}
        for(const command of commands){
          const meta=cmds.get(command)
          if(meta?.frame!==current.id){row.foreign++;continue}
          for(const p of meta.passes){
            if(p.submissionId!==null){p.status='repeated';continue}
            p.submissionId=id;row.passIds.push(p.id)
          }
        }
        current.submissions.push(row)
        return out
      })
      installed=true
    }catch(e){unbind();available=false;why='Live submission observer unavailable: '+e.message}
    return installed
  }
  return {
    open(id){
      if(closed||current||!Number.isSafeInteger(id)||id<=lastFrame)throw Error('Invalid or repeated live GPU frame ID')
      lastFrame=id
      const ok=install()
      current={id,used:0,bank:ok?bankSlot():null,phase:'Unclassified pass',passes:[],submissions:[]}
    },
    phase(name){if(current)current.phase=name},
    end(){
      if(!current)throw Error('No live GPU frame is open')
      const f=current;current=null
      // An encoded pass is not GPU work unless its own command buffer
      // reached queue.submit during this frame.
      for(const p of f.passes)if(p.submissionId===null)p.status='not-submitted'
      const row={id:f.id,passes:f.passes,submissions:f.submissions,readbackPending:false}
      if(f.bank&&f.used&&f.passes.some(p=>p.status==='pending')){
        const offset=f.bank.used*stride,query=f.bank.used*cap*2
        f.bank.used++;f.bank.rows.push({row,offset,query,count:f.used*2});row.readbackPending=true
        // Query and copy work is submitted once per bank, never once per
        // frame. The other banks accept new frames as this one maps.
        if(f.bank.used===batch)flush()
      }
      return row
    },
    disable(){
      if(current)return false
      flush();unbind();return true
    },
    async drain(maxMs=175){
      if(current)throw Error('Cannot drain active GPU sample')
      flush();unbind()
      if(pending.size){
        let timeout
        try{await Promise.race([Promise.allSettled([...pending]),new Promise(r=>{timeout=setTimeout(r,maxMs)})])}
        finally{clearTimeout(timeout)}
      }
    },
    status(){return {scope:GPU_TIMING_SCOPE,timestamps:available,reason:why,inFlightBanks:pending.size,
      readbackBatches:readbacks,readbackBusyFrames:saturated,positivePairs:paired,
      maxBanks:banks,framesPerBank:batch,maxPassesPerFrame:cap,hardwareOccupancy:'not exposed by WebGPU'}},
    close(){
      if(closed)return
      closed=true;current=null;unbind()
      for(const bank of slots){bank.set.destroy();bank.read.destroy()}
      resolve?.destroy()
    }
  }
}
