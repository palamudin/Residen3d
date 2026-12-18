// Observed browser callbacks, GPU completion and display presentation are not
// interchangeable. We log neutral late intervals, not inferred VSync misses.
export const MAX_IN_FLIGHT=2
const median=values=>{
  if(!values.length)return null
  const t=[...values].sort((a,b)=>a-b),mid=Math.floor(t.length/2)
  return t.length%2?t[mid]:(t[mid-1]+t[mid])*.5
}
export function frameTrace(){
  const samples=[],late=[],clockMarkers=[]
  const reference=[]
  let prior=null
  return Object.freeze({
    discontinuity(kind,tick){
      prior=null;reference.length=0;clockMarkers.push({kind,tick})
    },
    record(now,{tick,position,renderer,submitted,backpressure,cpuEncodeMs=null,gpuMs=null,solver=null}){
      if(!Number.isFinite(now)||!Number.isInteger(tick))throw Error('Invalid flight sample')
      const interval=prior===null?null:now-prior
      prior=now
      const typical=reference.length>=12?median(reference):null
      const reasons=[]
      if(interval!==null&&interval>(typical===null?50:Math.max(typical*1.85,typical+5)))reasons.push('late browser frame interval')
      if(backpressure)reasons.push('GPU queue backpressure; no visual frame submitted')
      if(Number.isFinite(cpuEncodeMs)&&typical!==null&&cpuEncodeMs>typical)reasons.push('CPU preparation / encode longer than recent interval')
      if(interval!==null&&interval>0&&interval<50&&!reasons.length){
        reference.push(interval);if(reference.length>36)reference.shift()
      }
      const sample={tick,intervalMs:interval,cpuEncodeMs:Number.isFinite(cpuEncodeMs)?cpuEncodeMs:null,
        gpuMs:Number.isFinite(gpuMs)?gpuMs:null,renderer,submitted:!!submitted}
      samples.push(sample)
      if(reasons.length){
        const mark={...sample,position:[...position],reasons,recentIntervalMs:typical,solver,
          bookmark:{fromTick:Math.max(0,tick-360),toTick:tick+360}}
        late.push(mark)
        return mark
      }
      return null
    },
    get lateCount(){return late.length},
    export(lastTick){return {scope:'Browser frame intervals and measured synchronous CPU encode only; GPU time is absent without explicit valid timestamps. A submission is not measured display presentation.',
      samples,clockMarkers,late:late.map(m=>({...m,bookmark:{...m.bookmark,toTick:Math.min(lastTick,m.bookmark.toTick)}}))}}
  })
}
