// Up to six transfers, including those awaiting installation. A new
// position replaces obsolete plans. Prepared data is immutable and keyed by
// world coordinates, so reversing course cannot alias an unrelated page.
export function distanceStream(region,sources,{signal,failed,
  makeWorker=()=>new Worker(new URL('./distance-worker.mjs',import.meta.url),{type:'module'})}={}){
  const worker=makeWorker()
  const stats={requested:0,installed:0,discarded:0,preflight:0,peakJobs:0,plans:0,byKind:{}}
  const active=new Set(),jobs=[],inbox=[]
  let list=[],wanted=new Set(),waiting=null,fatal=null,closed=false
  let x=Infinity,y=Infinity,z=Infinity,dirty=false,live=false
  const check=()=>{
    if(fatal)throw fatal
    if(closed)throw new DOMException('Distance stream stopped','AbortError')
  }
  function stop(error){
    if(closed)return
    closed=true;signal?.removeEventListener('abort',abort)
    worker.terminate()
    waiting?.reject(error);waiting=null;inbox.length=jobs.length=list.length=0;active.clear();wanted.clear()
  }
  function fail(error){if(!closed){fatal=error;stop(error);failed(error)}}
  const abort=()=>stop(signal.reason)
  signal?.addEventListener('abort',abort,{once:true})
  if(signal?.aborted)abort()
  worker.onerror=e=>fail(Error(e.message||'Distance worker stopped'))
  worker.onmessageerror=()=>fail(Error('Distance worker transfer failed'))
  worker.onmessage=({data})=>{
    if(closed)return
    if(data.error){fail(Error(data.error));return}
    inbox.push(data);waiting?.resolve();waiting=null
  }
  const wait=()=>inbox.length?null:new Promise((resolve,reject)=>{waiting={resolve,reject}})
  function plan(pose){
    live=true;dirty=false
    ;[x,y,z]=pose
    list=[]
    for(const source of sources)source?.forecast?.(pose,list)
    list.sort((a,b)=>b.margin-a.margin)
    wanted=new Set(list.map(t=>t.key))
    stats.plans++;stats.peakJobs=Math.max(list.length,stats.peakJobs)
  }
  function pump(){
    check()
    if(inbox.length){
      const item=jobs.shift(),data=inbox.shift()
      active.delete(item.key)
      if(wanted.has(item.key)&&!item.ready()){
        item.install(data)
        const kind=item.payload.kind
        stats.byKind[kind]=(stats.byKind[kind]??0)+1;stats.installed++
      }else stats.discarded++
      return true
    }
    const old=jobs.length
    while(list.length&&jobs.length<6){
      const item=list.pop()
      if(item.ready()||active.has(item.key))continue
      jobs.push(item);active.add(item.key);stats.requested++
      worker.postMessage(item.payload)
    }
    return jobs.length>old
  }
  return {
    async prime(pose,note){
      check()
      if(!live){
        worker.postMessage({kind:'world',seed:region.seed,profile:region.profile})
        await wait();check()
        if(inbox.shift().ready!==region.id)throw Error('Distance worker opened a different world')
      }
      plan(pose)
      const first=stats.installed,total=list.length
      let next=0
      while(jobs.length||list.length){
        if(total-list.length>=next){
          note?.('Preparing nearby detail · '+(total-list.length)+' / '+total)
          next+=32
        }
        if(!pump()&&jobs.length){await wait();check()}
      }
      stats.preflight+=stats.installed-first
      return stats.preflight
    },
    pump(pose){
      if(!live||closed)return false
      if(dirty||Math.abs(x-pose[0])>=8||Math.abs(z-pose[2])>=8||Math.abs(y-pose[1])>=16){
        plan(pose);return true
      }
      return pump()
    },
    invalidate(){dirty=true},
    stats:()=>({...stats,byKind:{...stats.byKind},pending:list.length+jobs.length}),
    dispose:()=>stop(new DOMException('Distance stream stopped','AbortError'))
  }
}
