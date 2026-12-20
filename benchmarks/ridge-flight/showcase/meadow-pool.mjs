import {meadowRows,MEADOW_MAX_SIDE} from './grass-patch.mjs'

import {MESH_SLOT} from './meadow-layout.mjs'
const F=MESH_SLOT
const errorOf=(error,fallback)=>new Error(error?.message??fallback)

export async function createMeadowPool(count,{makeWorker=browserRowsWorker,requireIsolation=true,timeout=30000}={}){
  if(![4,8].includes(count))throw Error('Expanded meadow needs 4 or 8 workers')
  if(typeof SharedArrayBuffer==='undefined'||requireIsolation&&!globalThis.crossOriginIsolated)
    throw Error('Expanded meadow workers require an isolated localhost tab (COOP/COEP and SharedArrayBuffer)')
  const slot=MEADOW_MAX_SIDE*8*Math.ceil(MEADOW_MAX_SIDE/count)
  const share=new SharedArrayBuffer(Float32Array.BYTES_PER_ELEMENT*slot*count)
  const mem=new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT*count*F.stride)
  const control=new Int32Array(mem),clients=[]
  let sequence=0,active=null,closed=false
  function close(){
    if(closed)return
    closed=true
    active?.reject(new DOMException('Meadow streamer closed','AbortError'));active=null
    for(const w of clients)w.close()
  }
  try{
    const open=[]
    for(let id=0;id<count;id++){
      const worker=makeWorker(id),base=id*F.stride;clients.push(worker)
      open.push(new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('Meadow worker '+id+' did not start')),timeout)
        const done=(error=null)=>{clearTimeout(timer);if(error)reject(error);else resolve()}
        worker.onError(e=>done(errorOf(e,'Meadow worker startup failed')))
        worker.onMessage(q=>{
          if(q.kind!=='ready'||q.id!==id||Atomics.load(control,base+F.owner)!==id+1||requireIsolation&&!q.isolated)
            done(Error('Could not verify meadow shared slot ownership'))
          else done()
        })
        worker.send({kind:'init',id,slot,share,mem})
      }))
    }
    await Promise.all(open)
  }catch(e){close();throw e}
  return {
    count,bytes:share.byteLength+mem.byteLength,close,
    async prepare(seed,anchor,profile='original',tiled=false){
      if(closed||active)throw Error('Expanded grass pool is busy or closed')
      const {rowStart,rowStop,columns}=meadowRows(...anchor,tiled),rows=rowStop-rowStart
      const job=++sequence,started=performance.now()
      const stats=await new Promise((resolve,reject)=>{
        const received=new Array(count)
        let pending=count
        const watchdog=setTimeout(()=>failed(Error('Timed out preparing expanded grass rows')),timeout)
        const failed=e=>{clearTimeout(watchdog);active=null;reject(e);close()}
        active={reject:e=>{clearTimeout(watchdog);reject(e)}}
        clients.forEach((w,id)=>{
          const base=id*F.stride
          const a=rowStart+Math.floor(rows*id/count),b=rowStart+Math.floor(rows*(id+1)/count)
          Atomics.store(control,base+F.job,job);Atomics.store(control,base+F.state,F.busy)
          w.onError(e=>failed(errorOf(e,'Meadow worker lost')))
          w.onMessage(q=>{
            try{
              if(q.kind==='error')throw Error(q.message)
              if(q.kind!=='done'||q.id!==id||q.job!==job||received[id]||closed||
                Atomics.load(control,base+F.owner)!==id+1||Atomics.load(control,base+F.state)!==F.done||
                Atomics.load(control,base+F.job)!==job||Atomics.load(control,base+F.jobs)!==job)
                throw Error('Mismatched expanded grass row completion')
              const floats=Atomics.load(control,base+F.floats),candidates=Atomics.load(control,base+F.candidates)
              if(floats<0||floats%8||floats>slot||candidates!==(b-a)*columns||!(q.heads instanceof Float32Array)||q.heads.length%8)
                throw Error('Malformed expanded grass packet')
              if(tiled&&(q.blocks?.length!==4||q.blocks.reduce((s,b)=>s+b.n,0)*8!==floats||
                 q.blocks.reduce((s,b)=>s+b.m,0)*8!==q.heads.length))throw Error('Incomplete grass blocks')
              received[id]={blocks:q.blocks,id:id+1,first:a,last:b,floats,candidates,heads:q.heads,computeMs:q.computeMs}
              if(--pending===0){clearTimeout(watchdog);active=null;resolve(received)}
            }catch(e){failed(e)}
          })
          w.send({kind:'run',job,seed,profile,anchor,tiled,rowStart:a,rowStop:b})
        })
      })
      const parts=stats.map((v,id)=>new Float32Array(share,id*slot*4,v.floats))
      const blocks=[]
      if(tiled){
        let blades=0,heads=0
        for(const v of stats){
          for(const b of v.blocks)blocks.push({...b,first:b.first+blades,head:b.head+heads})
          blades+=v.floats/8;heads+=v.heads.length/8
        }
      }
      return {anchor,parts,...(tiled?{blocks}:null),heads:stats.map(v=>v.heads),workerCount:count,sharedArrayBuffer:true,
        candidates:stats.reduce((n,v)=>n+v.candidates,0),blades:stats.reduce((n,v)=>n+v.floats/8,0),
        readUntilNextJob:true,cpuWallMs:performance.now()-started,
        rows:stats.map(({heads,computeMs,blocks,...v})=>({...v,heads:heads.length/8,computeMs}))}
    }
  }
}

export function browserRowsWorker(){
  const worker=new Worker(new URL('./meadow-worker.mjs',import.meta.url),{type:'module'})
  return {send:data=>worker.postMessage(data),onMessage:cb=>{worker.onmessage=e=>cb(e.data)},
    onError:cb=>{worker.onerror=e=>cb(e)},close:()=>worker.terminate()}
}
