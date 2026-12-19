import { fps,frames,flightFrame } from './route.js'
import route from './source-route.json' with {type:'json'}

export const checkpoints=[...route.poses.map(({name,tick})=>({name,tick})),{name:'Finish',tick:frames-1}]
export const protocols=Object.freeze({
  smokeSeconds:15, fullSeconds:93, warmupFrames:60, proofPrefix:4,
  order:Object.freeze(['stock','resident','resident','stock'])
})
export const sha=async (v)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',v)),b=>b.toString(16).padStart(2,'0')).join('')
const enc=new TextEncoder()
export const shaJSON=x=>sha(enc.encode(JSON.stringify(x)))
export async function describeWorkload({trace,uniforms}) {
  if(!trace?.length||uniforms?.length!==3||[160,160,80].some((n,i)=>uniforms[i].byteLength!==n))
    throw Error('Missing complete draw or uniform evidence')
  return {
    draws:await shaJSON(trace),
    uniforms:await Promise.all(uniforms.map(x=>sha(x))),
    drawCalls:trace.filter(x=>Array.isArray(x)&&['draw','drawIndexed','opaque-draw','reflection-mip'].includes(x[0])).length
  }
}
export async function describeCapture(capture) {
  const {pixels,format,width,height}=capture
  if(!ArrayBuffer.isView(pixels) || pixels.length!==width*height*4)
    throw Error('Missing complete pixel readback')
  // Reject a clean but empty render as well as a very uniform output.
  const unique=new Set()
  for(let i=0;i<pixels.length;i+=Math.max(1,Math.floor(pixels.length/16384))*4)
    unique.add((pixels[i]<<16)|(pixels[i+1]<<8)|pixels[i+2])
  if(unique.size<16)throw Error('Readback is unexpectedly blank or uniform')
  return {
    width,height,format,pixels:await sha(pixels),distinctSampleColors:unique.size,...await describeWorkload(capture)
  }
}
export function compareProof(A,B) {
  if(!A.length||!B.length||A.length!==B.length)return {passed:false,failures:['Incomplete checkpoint set']}
  const failures=[]
  for(let i=0;i<A.length;i++){
    const a=A[i],b=B[i]
    for(const key of ['name','tick','width','height','format','pixels','draws','uniforms','drawCalls'])
      if(JSON.stringify(a[key])!==JSON.stringify(b[key]))failures.push(a.name+': '+key)
  }
  return {passed:!failures.length,failures}
}
export async function schedule(seconds) {
  if(![15,30,60,93].includes(seconds))throw Error('Unknown flight duration')
  const count=seconds*fps
  const ticks=Array.from({length:count},(_,i)=>flightFrame(i,count))
  return {ticks,hash:await shaJSON(ticks)}
}
export function percentile(samples) {
  if(!samples.length||samples.some(x=>!Number.isFinite(x)||x<0))return null
  const sorted=[...samples].sort((a,b)=>a-b)
  const pick=q=>sorted[Math.ceil(q*sorted.length)-1]
  return {median:pick(.5),p95:pick(.95),p99:pick(.99),count:samples.length}
}
export function adjudicate(records,proof,seconds,adapterMatch=true) {
  const reasons=[]
  if(!proof?.passed||proof.kind!=='continuous'||proof.coverage!==frames||proof.schedule!==records[0]?.schedule)
    reasons.push('Continuous full-route workload and keyframe pixel proof absent or failed')
  if(seconds!==protocols.fullSeconds)reasons.push('Only the complete 93-second pose stream is eligible for a timing comparison')
  if(JSON.stringify(records.map(r=>r.mode))!==JSON.stringify(protocols.order))reasons.push('Expected four complete runs in stock/Residen3d/Residen3d/stock order')
  if(!adapterMatch||records.some(r=>JSON.stringify(r.adapter)!==JSON.stringify(records[0]?.adapter)))reasons.push('Adapter identity differs')
  if(records.some(r=>r.adapter.isFallbackAdapter!==false))reasons.push('Hardware adapter was not confirmed')
  for(const r of records)if(r.count!==fps*seconds||r.firstPose!==0||r.lastPose!==frames-1||r.schedule!==records[0].schedule)
    reasons.push('Mismatched or incomplete capture')
  return {
    eligible:reasons.length===0,reasons,
    rawGpuTimeAvailable:reasons.length===0&&records.every(r=>r.gpu?.statistics?.count===r.count)
  }
}
