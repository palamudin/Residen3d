import {CLOUD,smooth} from './cloud-field.mjs'

// The bounded camera-distance integral in cloud-kernel.wgsl. Distances are
// metres. Terrain depth clips this fixed schedule; it cannot rephase the
// cells earlier on the same ray. Resolution/history are separate QA axes.
export const CLOUD_MARCH=Object.freeze({scale:1375,growth:.0167,count:200,billowTexel:1000/(56*.28125),poreTexel:1000/(56*1.09375)})
export function cloudSpan(y,dy,base,top,limit){
  if(Math.abs(dy)<1e-6)return y>=base&&y<=top?[0,limit]:null
  const a=(base-y)/dy,b=(top-y)/dy,lo=Math.max(0,Math.min(a,b)),hi=Math.min(limit,Math.max(a,b))
  return hi>lo?[lo,hi]:null
}
export function cloudIntervals(y,dy,range,flatness){
  const limit=Math.min(range,CLOUD.radius)
  if(limit<=0)return []
  const bounds=[[CLOUD.min,3480-1420*flatness],[3540,4780]]
  return bounds.map(([min,max])=>cloudSpan(y,dy,min,max,limit)).filter(Boolean).sort((a,b)=>a[0]-b[0])
}
export function cloudBins(y,dy,range,flatness){
  const bins=[]
  for(const [lo,hi] of cloudIntervals(y,dy,range,flatness)){
    const {scale,growth,count}=CLOUD_MARCH
    for(let i=Math.max(0,Math.floor(Math.log1p(lo/scale)/growth));i<count;i++){
      const a=scale*Math.expm1(i*growth),b=scale*Math.expm1((i+1)*growth)
      if(a>=hi)break
      const begin=Math.max(a,lo),end=Math.min(b,hi)
      if(end>begin)bins.push({i,begin,end})
    }
  }
  return bins
}
export function cloudLod(metres,step){
  const eye=smooth(7000,28000,metres)*2.4
  return [Math.max(eye,Math.log2(Math.max(1,step/CLOUD_MARCH.billowTexel))),
    Math.max(eye+.85,Math.log2(Math.max(1,step/CLOUD_MARCH.poreTexel)))]
}
export function cloudDiagnostics(search){
  const q=search instanceof URLSearchParams?search:new URLSearchParams(search)
  const variant=q.get('cloudbase')
  const baseVariant=['shape','light','both'].includes(variant)?variant:null
  return Object.freeze({baseline:q.get('cloudmarch')==='old',fullResolution:q.get('cloudres')==='full',
    separateSkyHistory:q.get('cloudhistory')==='off',...(baseVariant?{baseVariant}:{})})
}
export function noSkyHistory(source){
  const old='  if previousDepth>0. && all(pastUV>'
  if(source.split(old).length!==2)throw Error('Pinned cloud history gate changed')
  return source.replace(old,'  if depth<.999999 && previousDepth>0. && all(pastUV>')
}
