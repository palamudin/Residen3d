import { poses,flightFrame,fps,frames,width,height,routeId } from './route.js'
import { createWasmFlight } from './wasm-flight.mjs'
import { createResidentTreeFrustum } from './resident-tree-frustum.mjs'
import { summarize } from './timing.js'

const names={'ridge-js':'JavaScript + Ridge WebGPU','ridge-wasm':'Residen3d C/Wasm + Ridge WebGPU','three':'JavaScript + Three.js WebGL2'}
const $=id=>document.getElementById(id)
const controls=['system','duration','preview','run','both','compare']
const runModes={
  both:['ridge-js','ridge-wasm'],
  compare:['three','ridge-js']
}
let run=null,active=null,report=null,routeBuffer=null,routeHash=null
const expectedRouteHash='6bac0463d877bc9ff794fc8c820121e34363a5d73058fe5b51fc9a04750aa4e7'
const source='30f8c61b7792fc2c0132566a1474a122bf1fc036'

async function bytes(url) {
  const response=await fetch(url)
  if(!response.ok)throw Error('Asset could not load (HTTP '+response.status+'): '+url)
  return await response.arrayBuffer()
}
async function loadRoute() {
  if(routeBuffer)return routeBuffer
  const buffer=await bytes(new URL('./ridge-route-1.f64le',import.meta.url))
  const hash=await crypto.subtle.digest('SHA-256',buffer)
  const hex=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
  if(hex!==expectedRouteHash)throw Error('Ridge route checksum mismatch.')
  routeHash=hex
  return routeBuffer=buffer
}
function state(status,details) {
  $('status').textContent=status
  if(details)$('details').textContent=details
}
function release() {
  active?.dispose()
  active=null
  $('viewport').replaceChildren()
}
function stillLive(signal) {
  if(signal.aborted)throw new DOMException(signal.reason || 'Stopped','AbortError')
  if(document.hidden)throw new DOMException('Tab hidden; result discarded','AbortError')
}
async function open(mode,signal) {
  release()
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  $('viewport').append(canvas)
  state('Loading '+names[mode],'Loading original Ridge terrain and generating seeded details.')
  const route=await loadRoute()
  stillLive(signal)
  let draw,pose,frustum
  if(mode==='ridge-wasm'){
    const [flight,abi]=await Promise.all([createWasmFlight(route),bytes(new URL('../../dist/sim_st.wasm',import.meta.url))])
    pose=flight.viewForFrame
    frustum=await createResidentTreeFrustum(abi)
  } else pose=poses(route)
  stillLive(signal)
  if(mode==='three'){
    const {threeBackend}=await import('./three-backend.js')
    draw=await threeBackend(canvas)
  } else {
    const {nativeBackend}=await import('./native.js')
    draw=await nativeBackend(canvas,frustum)
  }
  active=draw
  stillLive(signal)
  return {draw,pose}
}
function nextPaint(signal) {
  return new Promise((resolve,reject)=>{
    if(signal.aborted){reject(new DOMException(signal.reason||'Stopped','AbortError'));return}
    const id=requestAnimationFrame(t=>{signal.removeEventListener('abort',abort);resolve(t)})
    function abort(){cancelAnimationFrame(id);reject(new DOMException(signal.reason||'Stopped','AbortError'))}
    signal.addEventListener('abort',abort,{once:true})
  })
}

async function benchmark(mode,seconds,signal,preview) {
  const {draw,pose}=await open(mode,signal)
  const n=seconds*fps
  if(preview){
    // Preview holds the frame at the selected system's full-path starting point.
    // The Run buttons are the only measured flights.
    await draw.frame(pose(0),0)
    stillLive(signal)
    state('Preview · '+names[mode],'Selected system is showing the first Ridge viewpoint.')
    return
  }
  for(let i=0;i<3;i++) {
    stillLive(signal)
    await draw.frame(pose(0),0)
  }
  draw.reset()
  await nextPaint(signal)
  state('Flying · '+names[mode],'Full map, '+n+' matched poses; keep this tab visible.')
  const start=performance.now(), samples=[]
  for(let i=0;i<n;i++){
    let now=await nextPaint(signal)
    while(now + .25 < start+1000*i/fps)now=await nextPaint(signal)
    stillLive(signal)
    const at=flightFrame(i,n)
    const t=performance.now()
    await draw.frame(pose(at),at/fps)
    samples.push(performance.now()-t)
  }
  stillLive(signal)
  return {mode,renderer:draw.driver,adapter:draw.adapter,wait:draw.barrier,poses:n,firstPose:0,lastPose:frames-1,
    nominalSeconds:seconds, ...summarize(samples,performance.now()-start)}
}
function showResults(records){
  $('records').replaceChildren(...records.map(r=>{
    const el=document.createElement('div'), name=document.createElement('b')
    el.className='record'
    name.textContent=names[r.mode]
    el.append(name,document.createTextNode(' · '+r.poses.toLocaleString()+' poses · '+r.wallSeconds.toFixed(2)+' s elapsed · median '+r.medianCompletionMs.toFixed(2)+' ms completion · p95 '+r.p95CompletionMs.toFixed(2)+' ms'))
    return el
  }))
}
async function start(kind) {
  if(run)return
  const grant=new AbortController()
  run=grant
  const mode=$('system').value,seconds=+$('duration').value
  const chosen=runModes[kind]||[mode]
  const records=[]
  report=null
  showResults(records)
  for(const id of controls)$(id).disabled=true
  $('stop').disabled=false
  $('save').disabled=true
  try {
    for(const system of chosen){
      const result=await benchmark(system,seconds,grant.signal,kind==='preview')
      if(result)records.push(result)
      showResults(records)
    }
    if(records.length){
      report={schema:'resident-ridge-flight/1',scope:kind==='both'?'Same Ridge renderer; Wasm replay and C frustum generation vs JS':kind==='compare'?'Different renderers and shading; functionality only':'Single run',source,routeId,routeHash,width,height,
        userAgent:navigator.userAgent, completedAt:new Date().toISOString(), records}
      $('save').disabled=false
      state('Complete',kind==='compare'?'Different shading workloads. Do not use this run to rank equivalent-work performance.':'Report ready. Timings include browser scheduling and serialized completion.')
    }
  } catch(e){
    release()
    state(e.name==='AbortError'?'Stopped':'Could not complete',e.message)
    console.error(e)
    showResults([])
  } finally {
    for(const id of controls)$(id).disabled=false
    $('stop').disabled=true
    run=null
  }
}
for(const id of ['preview','run','both','compare'])$(id).addEventListener('click',()=>start(id))
$('stop').addEventListener('click',()=>run?.abort('Stopped by user'))
document.addEventListener('visibilitychange',()=>{if(document.hidden)run?.abort('Tab hidden; result discarded')})
$('system').addEventListener('change',()=>start('preview'))
$('save').addEventListener('click',()=>{
  if(!report)return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}))
  a.download='residen3d-ridge-flight.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
})
