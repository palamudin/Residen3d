// Independent startup jobs only. The fixed-step solver, world builder
// and render thread already occupy three slots during this phase.
function decode(s){
 if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s)
 const bytes=atob(s),out=new Uint8Array(bytes.length)
 for(let i=0;i<out.length;i++)out[i]=bytes.charCodeAt(i)
 return out
}
async function bootJob({wind,asset}){
 if(wind!==undefined)return mlaskaSpectrum(wind).buffer
 let stream
 if(typeof asset==='string')stream=new Blob([decode(asset)]).stream()
 else{
   const r=await fetch(asset.src)
   if(!r.ok)throw Error('Could not load '+asset.src+' ('+r.status+')')
   stream=r.body
 }
 return new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
async function prepareMlaska(assets,spawn,sendBed,cores=navigator.hardwareConcurrency||4){
 const queue=[],raw=new Map(),bank=new Float32Array(4*81920*4)
 function load(name){
   let asset=assets[name]
   if(typeof asset!=='string'){
     if(location.protocol==='file:')throw Error('Open Start-Mlaska.cmd or run node serve.cjs for the repository edition. The portable Camp-Mlaska-15.html works directly.')
     // Blob workers have no document base URL.
     asset={src:new URL(asset.src,location.href).href}
   }
   queue.push({name,asset})
 }
 load('bed')
 for(const [index,wind] of [1.1,6.8,13,20].entries())queue.push({name:'wind '+wind,index,wind})
 for(const name of Object.keys(assets))if(name!=='bed'&&name!=='sim')load(name)
 const stats={logicalCpus:cores,jobs:queue.length,workers:0,workerJobs:0,localJobs:0,fallbacks:0}
 const width=Math.min(queue.length,Math.max(0,Math.floor(cores)-3))
 const code=decode+'\n'+mlaskaSpectrum+'\n'+bootJob+`
 self.onmessage=async({data})=>{
   try{
    const bytes=await bootJob(data)
    self.postMessage({bytes},[bytes])
   }catch(e){self.postMessage({error:e.message||String(e)})}
 }`
 let stopped=false
 async function lane(){
   let worker
   if(width){
     try{worker=spawn(code);stats.workers++}catch{stats.fallbacks++}
   }
   try{
     while(queue.length&&!stopped){
       const task=queue.shift()
       let bytes
       if(worker){
         const result=await new Promise(resolve=>{
           worker.onmessage=e=>resolve(e.data)
           worker.onerror=e=>{e.preventDefault?.();resolve(null)}
           worker.onmessageerror=()=>resolve(null)
           try{worker.postMessage(task)}catch{resolve(null)}
         })
         if(!result){
           // A resource-limited browser may refuse another worker. Complete
           // this job locally. Bad files are reported, never silently retried.
           worker.terminate();worker=null;stats.fallbacks++
         }else{
           if(result.error)throw Error(task.name+' · '+result.error)
           bytes=result.bytes;stats.workerJobs++
         }
       }
       if(!worker){bytes=await bootJob(task);stats.localJobs++}
       if(stopped)break
       if(task.wind!==undefined)bank.set(new Float32Array(bytes),task.index*81920*4)
       else if(task.name==='bed')sendBed(bytes)
       else raw.set(task.name,bytes)
     }
   }catch(e){stopped=true;throw e}
   finally{worker?.terminate()}
 }
 await Promise.all(Array.from({length:width||1},lane))
 async function unpack(name){
   const bytes=raw.get(name)
   if(!bytes)throw Error('Missing bank '+name)
   raw.delete(name)
   return bytes
 }
 return {bank,unpack,stats}
}
