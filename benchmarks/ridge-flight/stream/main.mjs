import {browserGrassEndpoint,createDensePool} from './pool.mjs'
import {originalHeights,routeTileCorpus,tileDigest} from './corpus.mjs'
import wasmUrl from '../graph/grass.wasm?url'
import routeUrl from '../ridge-route-1.f64le?url'
import pinned from '../upstream-pin.generated.json' with {type:'json'}

const by=id=>document.getElementById(id)
const controls={run:by('run'),stop:by('stop'),save:by('save'),blocks:by('blocks')}
const result=by('result'),status=by('status')
let latest=null,running=null,cached=null
const ms=x=>x.toFixed(1)+' ms'
const sha=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('')
const pause=()=>new Promise(resolve=>setTimeout(resolve,0))
const median=a=>{const b=[...a].sort((x,y)=>x-y),p=Math.floor(b.length/2);return b.length%2?b[p]:(b[p-1]+b[p])/2}
function set(message){status.textContent=message}
async function resources(signal){
  if(cached)return cached
  async function get(url){
    const res=await fetch(url,{signal})
    if(!res.ok)throw Error('Cannot load '+url+': HTTP '+res.status)
    return res
  }
  const [scene,route,native]=await Promise.all([get('./coast/coast.glb.bin'),get(routeUrl),get(wasmUrl)])
  const unpacked=new Response(scene.body.pipeThrough(new DecompressionStream('gzip')))
  const [heights,flight,wasm]=await Promise.all([originalHeights(await unpacked.arrayBuffer()),route.arrayBuffer(),native.arrayBuffer()])
  cached={...routeTileCorpus(heights,flight),wasm}
  return cached
}
async function compare(blocks,signal){
  if(!crossOriginIsolated||typeof SharedArrayBuffer==='undefined')throw Error('Cross-origin isolation unavailable. Start with the Residen3d launcher, not file:// or a normal static server.')
  const visible=()=>{signal.throwIfAborted();if(document.hidden)throw Error('The tab was hidden. Repeat with this tab in the foreground.')}
  visible();set('Reading original Ridge terrain and dense route…')
  const corpus=await resources(signal),expected=[],jobs=corpus.jobs
  for(let k=0;k<jobs.length;k++){
    visible()
    if(k%32===0)set('Checking original author blade and flower packets: '+k+' / '+jobs.length)
    const data=corpus.stock(jobs[k])
    expected.push(await tileDigest(data.blades,data.flowers))
  }
  async function withPool(n,fn){
    const a=performance.now()
    const pool=await createDensePool(n,corpus.wasm,{makeWorker:browserGrassEndpoint,timeout:30000})
    try{visible();return await fn(pool,performance.now()-a)}finally{pool.close()}
  }
  const verify=[]
  for(const n of [4,8]){
    set('Verifying full output and '+n+' distinct isolated browser workers…')
    verify.push(await withPool(n,pool=>pool.run(jobs,{signal,consume:async(k,b,f)=>{
      visible()
      if(await tileDigest(b,f)!==expected[k])throw Error('Placement mismatch at '+jobs[k].east+','+jobs[k].north)
    }})))
  }
  if(verify[0].items!==verify[1].items)throw Error('Verified instance totals differ')
  const runs=[],order=Array.from({length:blocks},(_,k)=>k%2?[8,4,4,8]:[4,8,8,4]).flat()
  for(const n of order){
    visible()
    set(n+' workers, '+(runs.length+1)+' of '+order.length+' (one full warm-up, then one timed batch)…')
    await pause()
    const row=await withPool(n,async(pool,startupMs)=>{
      await pool.run(jobs,{signal})
      visible()
      const measured=await pool.run(jobs,{signal})
      visible()
      if(measured.items!==verify[0].items)throw Error('Timed instance count changed')
      return {...measured,poolStartupMs:startupMs}
    })
    runs.push(row)
  }
  const data={version:'resident-dense-thread-scaling/1',scope:'Residen3d C/Wasm vegetation CPU packet throughput; no terrain lattice sampling, GPU upload, rasterization, game-frame timing or engine A/B',
    upstream:{ridge:pinned.revision,treeManifestSha256:pinned.gitTreeManifestSha256},code:pinned.benchFiles,
    runtime:{crossOriginIsolated,sharedArrayBuffer:typeof SharedArrayBuffer==='function',reportedLogicalCores:navigator.hardwareConcurrency,userAgent:navigator.userAgent},
    denseRoute:{id:corpus.id,cameraFrames:corpus.cameraFrames,bounds:corpus.bounds,newTiles:jobs.length,uniqueInstances:verify[0].items,outputBytesPerTrial:verify[0].items*32,
      cellsSha256:await sha(jobs.map(j=>[j.east,j.north,j.firstFrame].join(',')).join('\n')),payloadSha256:await sha(expected.join('\n'))},
    parity:verify.map(({cpuWallMs,results,...row})=>row),protocol:{order,warmupsBeforeEachTrial:1,distinctOnly:true,zeroCopy:false},runs}
  for(const n of [4,8])data[n+'WorkerMedianMs']=median(runs.filter(r=>r.workerCount===n).map(r=>r.cpuWallMs))
  return data
}
controls.run.onclick=async()=>{
  controls.run.disabled=controls.blocks.disabled=controls.save.disabled=true
  controls.stop.disabled=false;result.textContent='';latest=null
  running=new AbortController()
  const hidden=()=>{if(document.hidden)running?.abort(Error('The tab was hidden. Repeat in the foreground.'))}
  document.addEventListener('visibilitychange',hidden)
  try{
    latest=await compare(Number(controls.blocks.value),running.signal)
    set('Both worker counts matched the author’s packets byte for byte.')
    result.textContent=[
      'Actual terrain: '+latest.denseRoute.newTiles+' new tiles · '+latest.denseRoute.uniqueInstances.toLocaleString()+' blades and flowers',
      '4 workers (median): '+ms(latest['4WorkerMedianMs']),
      '8 workers (median): '+ms(latest['8WorkerMedianMs']),
      'CPU worker dispatch, placement and shared-slot packing only. No GPU or FPS estimate.',
      'Every worker processed real, non-overlapping tile IDs. Save JSON for per-worker ownership and all runs.'
    ].join('\n')
  }catch(error){set(running.signal.reason?.message??error.message)}
  finally{
    document.removeEventListener('visibilitychange',hidden);running=null
    controls.run.disabled=controls.blocks.disabled=false
    controls.stop.disabled=true;controls.save.disabled=!latest
  }
}
controls.stop.onclick=()=>running?.abort(Error('Stopped. No speed result saved.'))
controls.save.onclick=()=>{
  if(!latest)return
  const url=URL.createObjectURL(new Blob([JSON.stringify(latest,null,2)+'\n'],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download='residen3d-dense-4v8.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
