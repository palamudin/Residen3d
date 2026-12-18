import {buffersFor,HEIGHTS,INPUT_STRIDE,STRIDE,MAX_BLADES,MAX_FLOWERS,META,F,STATE} from './layout.mjs'
// Default mode insists on genuine browser-cross-origin isolation. Node accepts
// an explicit WorkerThreads endpoint only to test exactly the same queue ABI.
export async function createDensePool(n,bytes,{makeWorker,requireIsolation=true,timeout=12000}={}){
  if(requireIsolation&&(!globalThis.crossOriginIsolated||typeof SharedArrayBuffer==='undefined'))
    throw Error('Dense-stream workers need COOP same-origin, COEP require-corp and a usable SharedArrayBuffer.')
  const memory=buffersFor(n)
  const input=new Float32Array(memory.input),output=new Float32Array(memory.output),control=new Int32Array(memory.control)
  const workers=[],confirmed=[]
  let failed=false,disposed=false,active=false
  const stop=()=>{disposed=true;for(const w of workers)w.close()}
  try{
    for(let id=0;id<n;id++)workers.push(makeWorker(id))
    await Promise.all(workers.map((w,id)=>new Promise((resolve,reject)=>{
      const deadline=setTimeout(()=>reject(Error('Worker '+(id+1)+' did not initialize')),timeout)
      w.onError(e=>{clearTimeout(deadline);reject(e)})
      w.onMessage(msg=>{
        if(msg.kind==='error'){clearTimeout(deadline);reject(Error(msg.message));return}
        if(msg.kind!=='ready'||msg.id!==id||Atomics.load(control,id*META+F.OWNER)!==id+1||
          (requireIsolation&&msg.crossOriginIsolated!==true)){clearTimeout(deadline);reject(Error('Unverified worker slot '+id));return}
        confirmed[id]=msg;clearTimeout(deadline);resolve()
      })
      w.send({kind:'init',id,bytes,memory})
    })))
  }catch(error){stop();throw error}
  function telemetry(){return confirmed.map(({id,...confirm})=>{
    const base=id*META
    return {...confirm,worker:id+1,owner:Atomics.load(control,base+F.OWNER),jobs:Atomics.load(control,base+F.JOBS),
      items:Atomics.load(control,base+F.ITEMS),wasmCalls:Atomics.load(control,base+F.WASM_CALLS),
      maxSlotOccupancy:Atomics.load(control,base+F.MAX_QUEUE)}
  })}
  return Object.freeze({
    workers:n,close:stop,
    async run(jobs,{consume=()=>{},signal=null}={}){
      if(active||disposed||failed)throw Error('Dense worker pool unavailable')
      if(!Array.isArray(jobs)||jobs.length<n)throw Error('Not enough real tiles for the selected worker count')
      const keys=new Set()
      for(const job of jobs){
        if(!Number.isInteger(job.east)||!Number.isInteger(job.north)||!(job.grid instanceof Float32Array)||job.grid.length!==HEIGHTS)
          throw Error('Invalid author tile input')
        const key=job.east+','+job.north
        if(keys.has(key))throw Error('Dense scaling cannot duplicate a tile to fill a worker')
        keys.add(key)
      }
      active=true
      const before=telemetry(),results=new Array(jobs.length),rows=before.map(w=>({...w,ids:[],computeMs:0}))
      const started=performance.now()
      let cursor=0,finished=0,inUse=0,peakInUse=0,items=0
      try{
        await new Promise((resolve,reject)=>{
          let completed=false,watchdog=null
          const cleanup=()=>{clearTimeout(watchdog);signal?.removeEventListener('abort',abort)}
          const fail=e=>{if(!completed){completed=true;cleanup();reject(e)}}
          const abort=()=>fail(new DOMException('Stopped','AbortError'))
          function assign(id){
            if(completed||cursor===jobs.length)return
            if(signal?.aborted){abort();return}
            const job=jobs[cursor],sequence=cursor+1,base=id*META
            cursor++;inUse++;peakInUse=Math.max(peakInUse,inUse)
            input.set(job.grid,id*INPUT_STRIDE)
            Atomics.store(control,base+F.X,job.east);Atomics.store(control,base+F.Z,job.north)
            Atomics.store(control,base+F.SEQ,sequence);Atomics.store(control,base+F.MAX_QUEUE,1)
            Atomics.store(control,base+F.STATE,STATE.READY)
            workers[id].send({kind:'run',sequence})
          }
          watchdog=setTimeout(()=>fail(Error('Dense worker queue stalled or exceeded the run limit')),timeout)
          signal?.addEventListener('abort',abort,{once:true})
          if(signal?.aborted){abort();return}
          for(const [id,w] of workers.entries()){
            w.onError(fail)
            w.onMessage(async msg=>{
              if(completed)return
              try{
                if(msg.kind==='error')throw Error(msg.message)
                const base=id*META,sequence=msg.sequence,k=sequence-1
                if(msg.kind!=='done'||msg.id!==id||results[k]||!jobs[k]||Atomics.load(control,base+F.STATE)!==STATE.DONE||
                   Atomics.load(control,base+F.SEQ)!==sequence)throw Error('Invalid completion state for worker '+id)
                const b=Atomics.load(control,base+F.BLADES),f=Atomics.load(control,base+F.FLOWERS)
                if(b<0||f<0||b>MAX_BLADES||f>MAX_FLOWERS||b%8||f%8)throw Error('Invalid native output span')
                const pos=id*STRIDE,key=jobs[k].east+','+jobs[k].north
                const result={key,worker:id+1,blades:b/8,flowers:f/8}
                results[k]=result;rows[id].ids.push(key);rows[id].computeMs+=msg.ms
                items+=result.blades+result.flowers
                await consume(k,output.subarray(pos,pos+b),output.subarray(pos+MAX_BLADES,pos+MAX_BLADES+f),result)
                if(completed)return
                inUse--;finished++;Atomics.store(control,base+F.STATE,STATE.IDLE)
                if(finished===jobs.length){completed=true;cleanup();resolve()}
                else assign(id)
              }catch(error){fail(error)}
            })
          }
          for(let id=0;id<n;id++)assign(id)
        })
        const after=telemetry()
        const stats=after.map((w,id)=>({...rows[id],jobs:w.jobs-before[id].jobs,
          items:w.items-before[id].items,wasmCalls:w.wasmCalls-before[id].wasmCalls,maxSlotOccupancy:w.maxSlotOccupancy}))
        if(peakInUse!==n||stats.some(s=>s.jobs===0||s.items===0||s.wasmCalls!==s.jobs||s.ids.length!==s.jobs))
          throw Error('The reported worker count did not all perform distinct, non-empty native work')
        return {workerCount:n,sharedArrayBuffer:true,verified:true,peakInUse,items,tiles:jobs.length,cpuWallMs:performance.now()-started,stats,results}
      }catch(error){failed=true;stop();throw error}
      finally{active=false}
    }
  })
}
export function browserGrassEndpoint(){
  const worker=new Worker(new URL('./grass-worker.mjs',import.meta.url),{type:'module'})
  return {send:value=>worker.postMessage(value),onMessage:callback=>{worker.onmessage=e=>callback(e.data)},onError:callback=>{worker.onerror=e=>callback(Error(e.message))},close:()=>worker.terminate()}
}
