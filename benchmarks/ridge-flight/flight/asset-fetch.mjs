// Keep transient browser fetch errors tied to the exact local launch
// resource. A stale dev tab may otherwise report merely "Failed to fetch".
const expectedAsset=/\.(wasm|webp|png|bin)(\?|$)/i
function locationOf(input){
  const raw=typeof input==='string'?input:(input.url??input.href)
  try{return new URL(raw,globalThis.location?.href??'http://localhost/')}catch{return null}
}
function requestLabel(input){
  const url=locationOf(input)
  if(!url)return String(input)
  return url.origin+url.pathname
}
function failure(locus,why,error){
  return new Error(locus+': '+why,{cause:error})
}
function recoverable(error,options){
  return error?.name==='TypeError'&&error?.name!=='AbortError'&&!options?.signal?.aborted
}
export async function fetchAsset(input,options={},send=(...args)=>fetch(...args)){
  const label=requestLabel(input)
  const url=locationOf(input),local=Boolean(url&&globalThis.location?.origin===url.origin)
  let response
  try{response=await send(input,options)}catch(error){
    if(options.signal?.aborted||error?.name==='AbortError')throw error
    if(local&&recoverable(error,options)){
      try{response=await send(input,{...options,cache:'reload'})}catch(retry){
        if(options.signal?.aborted||retry?.name==='AbortError')throw retry
        throw failure(label,'request failed twice. Check the URL and port printed by the running Cloudsurf launcher.',retry)
      }
    }else throw failure(label,error?.message??'request failed',error)
  }
  if(!response.ok)throw failure(label,'HTTP '+response.status+' '+response.statusText)
  if(url&&expectedAsset.test(url.pathname)&&response.headers.get('content-type')?.includes('text/html'))
    throw failure(label,'server returned a web page instead of the requested asset. Use the current Cloudsurf launcher port.')
  return response
}
export async function launchStage(label,fn){
  try{return await fn()}catch(error){
    if(error?.name==='AbortError')throw error
    throw failure(label,error?.message??String(error),error)
  }
}
