import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {flightGate,pauseControls,coveredAim,deskEscape} from './session.mjs'
import {cooperate,prepareLive,waitForVisible} from './load-tasks.mjs'
import {transformTreeBake,crownCaptureSources} from '../showcase/tree-bake-transform.mjs'
import {waitAtlasFence,readAuthorAtlas} from '../showcase/atlas-readback.mjs'

function frozenRaf(){
  let id=0
  const jobs=new Map()
  return {jobs,request(fn){jobs.set(++id,fn);return id},cancel(id){jobs.delete(id)},deliver(t){
    assert.equal(jobs.size,1);const [i,fn]=jobs.entries().next().value;jobs.delete(i);fn(t)
  }}
}
function runningClock(){
  const raf=frozenRaf(),gate=flightGate(raf),job=new AbortController()
  gate.ready()
  return async(timestamp,remaining=36000)=>{
    const frame=gate.next(job.signal)
    raf.deliver(timestamp)
    return gate.ticks(await frame,remaining)
  }
}
test('rounded 120 Hz callbacks deliver one fixed step each for a minute, and 60 Hz delivers two',async()=>{
  for(const hz of [120,60]){
    const at=runningClock()
    assert.equal(await at(0),0)
    for(let i=1;i<=60*hz;i++)assert.equal(await at(Math.round(i*10000/hz)/10),120/hz)
  }
})
test('callback rounding never accumulates extra time across other refresh rates or genuine stalls',async()=>{
  for(const hz of [59.94,75,90,119.88,120.05,144,240]){
    const at=runningClock()
    let ticks=0
    for(let i=0;i<=3600;i++){
      const ms=Math.round(i*10000/hz)/10
      const steps=await at(ms)
      if(i)assert.ok(steps>=Math.floor(120/hz)&&steps<=Math.ceil(120/hz))
      ticks+=steps
      const lead=ticks*1000/120-ms
      assert.ok(lead<=.200001&&lead> -1000/120)
    }
    // Integer refresh rates should end exactly on the due tick here.
    if(Number.isInteger(hz))assert.equal(ticks,3600*120/hz)
  }
  const early=runningClock()
  assert.equal(await early(0),0)
  assert.equal(await early(8),0)
  const at=runningClock()
  assert.equal(await at(0),0)
  assert.equal(await at(8.2),1)
  assert.equal(await at(16.4),0) // the 0.133 ms lead was carried
  assert.equal(await at(16.7),1)
  assert.equal(await at(216.7),12) // catch-up budget
  assert.equal(await at(216.7,3),3) // end of replay
})
test('resource preparation completes while a hidden page never releases a single animation frame',async()=>{
  const raf=frozenRaf(),gate=flightGate(raf),job=new AbortController(),progress=[]
  gate.setHidden(true)
  let simulationTicks=0,queued=false;const p=gate.next(job.signal).then(()=>{queued=true})
  const source={async prepareFlight(start){
    progress.push('workers');await cooperate(job.signal)
    progress.push('atlas');await cooperate(job.signal)
    progress.push('gpu-completion');await Promise.resolve()
    assert.deepEqual(start,{pose:[1,2,3],clock:7,worldTick:0,onProgress:undefined})
  }}
  const out=await prepareLive(async()=>{await cooperate(job.signal);return source},()=>{
    progress.push('loaded asset handles')
    return {pilot:{pose:()=>[1,2,3],tick:0,environment:{skyStart:7},advance(){simulationTicks++}}}
  },job.signal)
  assert.equal(out.backend,source)
  assert.deepEqual(progress,['loaded asset handles','workers','atlas','gpu-completion'])
  gate.ready();assert.equal(raf.jobs.size,0);assert.equal(queued,false);assert.equal(simulationTicks,0)
  gate.setHidden(false);raf.deliver(52000);await p;assert.equal(queued,true)
})

test('Escape and hidden intervals cancel a waiting RAF and cannot contribute a physics tick on resume',async()=>{
  const raf=frozenRaf(),gate=flightGate(raf),job=new AbortController()
  gate.ready()
  const step=async t=>{const f=gate.next(job.signal);raf.deliver(t);return gate.ticks(await f,120)}
  assert.equal(await step(100),0)
  assert.equal(await step(117),2)
  const before=gate.next(job.signal),stale=[...raf.jobs.values()][0]
  gate.pause();assert.equal(raf.jobs.size,0)
  stale(500000);assert.equal(raf.jobs.size,0)
  gate.setHidden(true);gate.resume();assert.equal(raf.jobs.size,0)
  gate.setHidden(false);raf.deliver(520000)
  const resume=await before
  assert.equal(gate.ticks(resume,120),0)
  assert.equal(await step(520017),2)
  gate.pause();assert.equal(gate.permit(resume.version),false)
  const w=gate.next(job.signal)
  job.abort()
  await assert.rejects(w,{name:'AbortError'})
})

test('pointer unlock and Escape are one irreversible pause until explicit Resume; hide routes do not become manual pauses',()=>{
  const doc={hidden:false,pointerLockElement:null,exitPointerLock(){this.pointerLockElement=null;escape.pointer()}}
  const raf=frozenRaf(),gate=flightGate(raf),canvas={},states=[]
  let opened=0,prevented=0
  gate.ready()
  const escape=pauseControls({gate,document:doc,canvas,controls:{setActive:x=>states.push(x)},onPause(){opened++}})
  const keyup={key:'Escape',preventDefault(){prevented++}}
  doc.pointerLockElement=canvas;escape.pointer()
  escape.key(keyup);escape.pointer();escape.key(keyup)
  assert.equal(opened,1);assert.equal(prevented,2);assert.equal(gate.running,false);assert.equal(gate.paused,true)
  assert.equal(doc.pointerLockElement,null);assert.deepEqual(states,[false])
  escape.resume();assert.equal(gate.running,true)
  doc.pointerLockElement=canvas;escape.pointer()
  doc.hidden=true;escape.visibility();assert.equal(gate.paused,false);assert.equal(gate.running,false)
  doc.hidden=false;escape.visibility();assert.equal(gate.running,true);assert.equal(opened,1)
  doc.pointerLockElement=canvas;escape.pointer();doc.pointerLockElement=null;escape.pointer()
  assert.equal(gate.paused,true);assert.equal(opened,2)
})

test('authored two-view bake adapter yields browser tasks while all stock draw batches and GL MRT copies stay exact',async()=>{
  const source=readFileSync(new URL('../node_modules/threejs-tree-gen/src/impostor.js',import.meta.url),'utf8')
  const a=transformTreeBake(source),b=transformTreeBake(source.replaceAll('\n','\r\n'))
  assert.equal(a,b);assert.throws(()=>transformTreeBake(''),/scheduler changed/)
  const begin=a.indexOf('export async function bakeImpostorAsync'),end=a.indexOf('// The same textures',begin)
  const actual=a.slice(begin,end).replace('export async function','async function')
  const draws=[],events=[]
  let cursor=0
  const raw=new Function('beginBake','requestAnimationFrame',actual+'return bakeImpostorAsync')(
    ()=>({views:25,draw(n){draws.push(n);cursor=Math.min(25,cursor+n);return cursor},
      finish(){events.push('finish');return 'exact author bake'},release(ok){events.push(ok)}}),
    ()=>assert.fail('Author bake consulted RAF while task scheduler was injected'))
  const signal=new AbortController().signal
  const out=await raw(null,null,{signal,yieldTask:s=>{assert.equal(s,signal);events.push('task');return cooperate(s)}})
  assert.equal(out,'exact author bake');assert.equal(draws.length,13);assert.ok(draws.every(n=>n===2))
  assert.equal(events.filter(x=>x==='task').length,12)
  assert.deepEqual(events.slice(-2),['finish',true])
  const gl={SYNC_GPU_COMMANDS_COMPLETE:1,ALREADY_SIGNALED:2,CONDITION_SATISFIED:3,TIMEOUT_EXPIRED:4,
    fenceSync(type,flags){assert.deepEqual([type,flags],[1,0]);return 'gpu fence'},flush(){events.push('flush')},
    clientWaitSync(fence,flags,wait){assert.deepEqual([fence,flags,wait],['gpu fence',0,0]);events.push('probe');return 4},
    deleteSync(sync){assert.equal(sync,'gpu fence');events.push('delete')}}
  assert.equal(await waitAtlasFence(gl,signal),false)
  assert.equal(events.filter(x=>x==='probe').length,8)
  const target={width:2,height:2,textures:[{},{}]},renderer={getContext:()=>gl,
    readRenderTargetPixels(d,x,y,w,h,buf,face,attachment){assert.equal(d,target);assert.deepEqual([x,y,w,h,face],[0,0,2,2,undefined]);events.push(attachment);buf.fill(attachment+41)}}
  const maps=await readAuthorAtlas(renderer,{target,size:2},signal)
  assert.deepEqual(events.slice(-2),[0,1])
  assert.deepEqual([...maps.color],Array(16).fill(41));assert.deepEqual([...maps.surface],Array(16).fill(42))
})

test('phone crop preserves a world-aim reticle rather than distorting the render',()=>{
  assert.deepEqual(coveredAim({x:.5,y:.5,edge:false},1920,1080,390,844),{x:.5,y:.5,edge:false})
  assert.deepEqual(coveredAim({x:.92,y:.5,edge:false},1920,1080,390,844),{x:.975,y:.5,edge:true})
})

test('the timed qualification waits on a visibility event after setup, while menu routes retain native controls',async()=>{
  const page=new EventTarget(),job=new AbortController()
  page.hidden=true
  let started=false
  const checkpoint=waitForVisible(page,job.signal).then(()=>{started=true})
  await cooperate(job.signal);assert.equal(started,false)
  page.hidden=false;page.dispatchEvent(new Event('visibilitychange'));await checkpoint
  assert.equal(started,true)
  page.hidden=true
  const abort=waitForVisible(page,job.signal)
  job.abort()
  await assert.rejects(abort,{name:'AbortError'})
  const html=readFileSync(new URL('../wingsuit.html',import.meta.url),'utf8'),src=readFileSync(new URL('./main.js',import.meta.url),'utf8')
  const ids=new Set()
  for(const m of html.matchAll(/ id="([^"]+)"/g)){assert.ok(!ids.has(m[1]),m[1]);ids.add(m[1])}
  for(const m of src.matchAll(/\$\('([a-z-]+)'\)/g))assert.ok(ids.has(m[1]),m[1])
  assert.match(html,/data-page="benchmark"[^>]*><span>Benchmark/)
  assert.match(html,/data-page="credits"[^>]*><span>Credits/)
  assert.doesNotMatch(html,/href="\.\/stock\.html"/)
  assert.match(src,/import\('\.\.\/showcase\/ridge\.mjs'\)/)
  assert.ok(html.includes('aria-keyshortcuts="Escape"')&&html.includes('aria-keyshortcuts="H"'))
})

test('initial canopy, grass, sky and sea must be submitted before opening is accepted',async()=>{
  const {openingWorld}=await import('../showcase/launch-check.mjs')
  const ready={stream:{ready:true,active:620},lighting:{ready:true},contact:{id:'native-depth-ambient/1'},cloudReady:'sky',
    water:{profile:'clearwater-fft/1',tick:0,cascades:[1,2,3]},shadow:{submitted:[{},{}]},
    flora:{worldTrees:830,readySpecies:8,readyWorldSpecies:7,missing:0,totalEligible:79,primaryExpected:62,primaryMesh:10,primaryImpostors:52,
      primaryFarPages:2,staticDraws:3,plannedDraws:14,mesh:[4,4,3],impostors:68},
    grass:{primaryBlades:310,heads:20,draws:2,waiting:false},openingPass:[{crowns:14,meadow:2},{crowns:14,meadow:2}]}
  const expect={flora:true,ocean:true,tick:0}
  assert.deepEqual(openingWorld(ready,expect).woodland,{placed:830,primaryEligible:62,near:10,impostors:52,farPages:2,viewDraws:14,grassBlades:310,seedHeads:20})
  assert.doesNotThrow(()=>openingWorld({...ready,flora:{...ready.flora,overlap:2,impostors:70}},expect))
  assert.throws(()=>openingWorld({...ready,openingPass:[{crowns:14,meadow:2},{crowns:0,meadow:2}]},expect),/not submitted/)
  assert.throws(()=>openingWorld({...ready,flora:{...ready.flora,missing:1}},expect),/incomplete/)
  assert.throws(()=>openingWorld({...ready,grass:{...ready.grass,waiting:true}},expect),/incomplete/)
  assert.throws(()=>openingWorld({...ready,water:{...ready.water,tick:1}},expect),/sea history/)
  assert.throws(()=>openingWorld({...ready,submitted:false},expect),/not ready/)
  const plain=openingWorld({...ready,flora:null,grass:null,openingPass:null}, {...expect,flora:false})
  assert.equal(plain.woodland,null)
  const job=new AbortController(),log=[],pilot={pose:()=>[1,2,3],tick:0,environment:{skyStart:4}}
  const open={
    async prepareFlight(start){assert.equal(start.worldTick,0);log.push('staging');await cooperate(job.signal)},
    async prepareOpeningView(start){assert.deepEqual(start.pose,[1,2,3]);assert.equal(start.clock,4);await cooperate(job.signal);log.push('scene submitted');return plain}
  }
  const complete=await prepareLive(async()=>open,()=>({pilot}),job.signal)
  assert.equal(complete.opening,plain);assert.deepEqual(log,['staging','scene submitted'])
})

test('the opt-in atlas material output and fenced readback carry intrinsic data without baking any live light',async()=>{
  const {captureFragment,resolveFragment}=await import('../node_modules/threejs-tree-gen/src/shaders.js')
  const extended=crownCaptureSources(captureFragment,resolveFragment)
  assert.match(extended.capture,/intrinsicOut=vec4\(float\(leaf\),prop.r,0.,1.\)/)
  assert.match(extended.capture,/baseOut=vec4\(sqrt\(max\(vec3\(0.\),c.rgb\*tint\)\),1.\)/)
  assert.ok(!extended.capture.includes('c.rgb*tint*mix'))
  assert.match(extended.resolve,/intrinsicOut\/=float\(SS\*SS\)/)
  assert.match(captureFragment,/mix\(1.,prop.r,occlusion\)/)
  assert.ok(!captureFragment.includes('intrinsicOut'))
  const signal=new AbortController().signal,events=[]
  const target={width:2,height:2,textures:[{},{},{}]}
  const gl={SYNC_GPU_COMMANDS_COMPLETE:1,ALREADY_SIGNALED:2,CONDITION_SATISFIED:3,TIMEOUT_EXPIRED:4,
    fenceSync(){return 'fence'},flush(){},clientWaitSync(){return 2},deleteSync(){}}
  const renderer={getContext:()=>gl,readRenderTargetPixels(d,x,y,w,h,out,face,i){
    assert.equal(d,target);events.push(i);out.fill(22+i)
  }}
  const result=await readAuthorAtlas(renderer,{target,size:2},signal,async()=>{},true)
  assert.deepEqual(events,[0,1,2]);assert.equal(result.material[0],24)
})

test('asset startup reports the local source on failure, rejects HTML masquerading as an asset and retries a transient local failure only once',async()=>{
  const {fetchAsset,launchStage}=await import('./asset-fetch.mjs')
  const original=globalThis.location
  globalThis.location={href:'http://127.0.0.1:8773/wingsuit.html',origin:'http://127.0.0.1:8773'}
  try{
    const seen=[]
    const res=await fetchAsset('./graph/graph.wasm',{},async(_u,o)=>{
      seen.push(o.cache);if(seen.length===1)throw TypeError('Failed to fetch')
      return new Response(new Uint8Array(4),{headers:{'content-type':'application/wasm'}})
    })
    assert.equal((await res.arrayBuffer()).byteLength,4)
    assert.deepEqual(seen,[undefined,'reload'])
    await assert.rejects(launchStage('Boot scene',()=>fetchAsset('./coast/coast.glb.bin',{},async()=>{
      throw TypeError('Failed to fetch')
    })),/Boot scene: http:\/\/127.0.0.1:8773\/coast\/coast.glb.bin: request failed twice/)
    await assert.rejects(()=>fetchAsset('./coast/sward.webp',{},async()=>new Response('<html>',{headers:{'content-type':'text/html'}})),/instead of the requested asset/)
    await assert.rejects(()=>fetchAsset('./graph/graph.wasm',{},async()=>new Response('',{status:404})),/HTTP 404/)
    await assert.rejects(()=>fetchAsset('./graph/graph.wasm',{},async()=>{throw new DOMException('cancelled','AbortError')}),{name:'AbortError'})
  }finally{globalThis.location=original}
})


test('Shared menu Escape returns through Settings and does not resume a paused flight',()=>{
  for(const page of ['flight','benchmark','tech','credits']){
    assert.equal(deskEscape('welcome',page,null),'desk-home')
    assert.equal(deskEscape('review',page,null),'desk-home')
    assert.equal(deskEscape('paused',page,{}),'pause-home')
  }
  assert.equal(deskEscape('welcome','home',null),'title')
  assert.equal(deskEscape('paused','home',{}),null)
  for(const mode of ['title','loading','warmup','benchmarking','flight'])assert.equal(deskEscape(mode,'tech',{}),null)
  const html=readFileSync(new URL('../wingsuit.html',import.meta.url),'utf8')
  const main=readFileSync(new URL('./main.js',import.meta.url),'utf8')
  assert.match(html,/<footer class="menu-footer">[\s\S]*?id="back-title"/)
  assert.ok(html.indexOf('id="resume"')<html.indexOf('id="menu-scroll"'))
  assert.match(main,/if\(exitDesk\(\)\)\{e.preventDefault\(\);return\}/)
  assert.doesNotMatch(main,/if\(e.target\?\.matches\?\.\('select,input'\)\)return/)
})
