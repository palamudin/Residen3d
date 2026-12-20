// Compare two saved Cloudsurf benchmark exports. Pair identical ticks, then
// count how many also submitted the same recorded geometry and stream work.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const weather='Sky + sea color (shared)',visibility='FFT wave packing and visibility'
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const seconds=new Map([['cloudsurf-integrated-ridge-performance/1',93],['cloudsurf-rocky-performance/1',90]])

function poses(data,shared){
  const {route,graphics,journal,summary,timing,kind}=data
  assert.ok(route.hz===60||route.hz===120,'Unknown flight sample rate')
  const n=seconds.get(kind)*route.hz,step=120/route.hz
  assert.ok(n&&timing.fullWorkload&&timing.gpuPassTimingsAvailable,'Need a full hardware run with GPU timestamps')
  assert.equal(data.adapter.isFallbackAdapter,false)
  assert.equal(graphics.sharedSea,shared,'Supply per-sample first, shared second')
  assert.equal(graphics.seaBytes,shared?11440132:0)
  assert.equal(graphics.ocean.name,'clearwater-fft/1')
  assert.deepEqual(data.viewport,[1920,1080])
  assert.equal(route.submitted,n)
  assert.equal(summary.accepted,n)
  if(kind==='cloudsurf-rocky-performance/1')assert.ok(data.functionality?.passed,'Rocky functionality failed')
  assert.equal(journal.schema,'cloudsurf-render-journal/1')
  const {frames,submissions,gpuPasses,names}=journal
  const rows=new Map()
  for(const f of frames)if(names[f[7]]==='submitted'){
    assert.equal(f[1],(rows.size+1)*step,'Out of sequence physics tick')
    rows.set(f[0],{work:[f[1],...f.slice(8)],valid:true,total:0,weather:null,visibility:shared?null:0})
  }
  assert.equal(rows.size,n)
  const result=[...rows.values()]
  assert.equal(digest(result.map(s=>s.work)),route.observedWorkSha256,'Submitted work checksum')
  for(const s of submissions)if(s[5]&&rows.has(s[0]))rows.get(s[0]).valid=false
  for(const p of gpuPasses){
    const row=rows.get(p[0])
    if(!row)continue
    const name=names[p[3]],status=names[p[6]],ns=p[7]
    if((status!=='valid'&&status!=='quantized-zero')||p[2]==null||!Number.isFinite(ns)||ns<0){
      row.valid=false
      continue
    }
    row.total+=ns
    if(name===weather||name===visibility){
      const key=name===weather?'weather':'visibility'
      assert.equal(row[key],null,'Repeated or unexpected '+name)
      row[key]=ns
    }
  }
  for(const row of result){
    row.valid&&=row.total>0
    if(row.valid)assert.ok(row.weather!==null&&row.visibility!==null,'Missing a measured FFT or weather pass')
  }
  assert.equal(result.filter(r=>r.valid).length,summary.gpu.complete,'Journal and query coverage disagree')
  return result
}

function means(pairs){
  if(!pairs.length)return null
  const mean=(side,key)=>pairs.reduce((sum,p)=>sum+p[side][key],0)/pairs.length/1e6
  const referenceMs=mean(0,'weather'),visibilityMs=mean(1,'visibility'),weatherMs=mean(1,'weather')
  const combinedMs=visibilityMs+weatherMs
  return {views:pairs.length,referenceMs,visibilityMs,weatherMs,combinedMs,
    savedPercent:referenceMs>0?100*(1-combinedMs/referenceMs):null,
    referenceAllPassesMs:mean(0,'total'),sharedAllPassesMs:mean(1,'total')}
}

function compare(a,b){
  assert.match(a.sourceSha256,/^[0-9a-f]{64}$/)
  for(const key of ['kind','protocol','sourceSha256','adapter','browser'])
    assert.deepEqual(a[key],b[key],'Different '+key)
  assert.equal(a.route.hz,b.route.hz,'Different flight sample rates')
  for(const key of ['controlsSha256','scheduleSha256','poseSha256']){
    assert.match(a.route[key],/^[0-9a-f]{64}$/)
    assert.equal(a.route[key],b.route[key],'Different '+key)
  }
  const profile=({sharedSea,seaBytes,optimization,...rest})=>rest
  assert.deepEqual(profile(a.graphics),profile(b.graphics),'Different graphics settings')
  assert.deepEqual(a.journal.columns,b.journal.columns)
  const reference=poses(a,false),shared=poses(b,true)
  const timed=[],matched=[]
  let equal=0
  for(const [i,old] of reference.entries()){
    const next=shared[i]
    const same=old.work.length===next.work.length&&old.work.every((v,k)=>v===next.work[k])
    if(same)equal++
    if(!old.valid||!next.valid)continue
    timed.push([old,next])
    if(same)matched.push([old,next])
  }
  assert.ok(timed.length,'No common complete GPU timings')
  const {controlsSha256,scheduleSha256,poseSha256}=a.route
  return {kind:a.kind,hz:a.route.hz,sourceSha256:a.sourceSha256,controlsSha256,scheduleSha256,poseSha256,
    adapter:a.adapter,browser:a.browser,viewport:a.viewport,submitted:reference.length,
    settings:[a,b].map(r=>r.graphics.optimization),
    observedWorkSha256:[a,b].map(r=>r.route.observedWorkSha256),equalWorkViews:equal,
    completeFrames:[a,b].map(r=>r.summary.gpu.complete),commonTimings:means(timed),matchingWork:means(matched)}
}

export function compareFlights(a,b){
  assert.equal(a.kind,b.kind,'Expected two exports of the same benchmark')
  const routes=a.kind==='cloudsurf-ridge-coast-performance/1'?
    [compare(a.ridge,b.ridge),compare(a.coast,b.coast)]:[compare(a,b)]
  return {kind:'residen3d-fft-flight-comparison/1',
    scope:'Paired complete GPU timings. The saving covers the sky and sea pass including FFT visibility. All-pass sums exclude uploads and presentation. Matching work requires identical recorded counters at that tick. Live streams can differ even on the same route.',
    routes}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [ref,shared,out]=process.argv.slice(2)
  if(!ref||!shared)throw Error('Usage: node visibility-pair.mjs reference.json shared.json [comparison.json]')
  const load=file=>JSON.parse(readFileSync(file,'utf8'))
  const result=JSON.stringify(compareFlights(load(ref),load(shared)),null,2)+'\n'
  if(out)writeFileSync(out,result,{flag:'wx'})
  process.stdout.write(result)
}
